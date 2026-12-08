import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, lstat, mkdir, readFile, readdir, realpath, rename, rm, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { BANNER_FILES, BANNER_KEYS, BANNER_LIMITS, CONTENT_VALIDATOR_VERSION, IMAGE_LIMITS, PAYLOAD_LIMITS, imageFileName, isAllowedImagePath } from "./content-schema.mjs";

const BANNER_SOURCE = join("content", "hero");
const IMAGE_SOURCE = join("public", "images", "hero");

function fail(message) {
  throw new Error(`Content validation failed: ${message}`);
}

async function assertRealPath(path, label) {
  const info = await lstat(path).catch(() => fail(`${label} is missing`));
  if (info.isSymbolicLink()) fail(`${label} must not be a symlink`);
  if (!info.isFile() && !info.isDirectory()) fail(`${label} must be a regular file or directory`);
  return info;
}

export async function assertSafePathChain(root, path, label) {
  const resolvedRoot = await realpath(root).catch(() => fail(`${label} root is missing`));
  const resolvedPath = resolve(path);
  const relative = relativePath(resolvedRoot, resolvedPath);
  if (relative === null) fail(`${label} escapes its root`);
  let current = resolvedRoot;
  for (const part of relative ? relative.split(sep) : []) {
    current = join(current, part);
    const info = await lstat(current).catch(() => null);
    if (!info) break;
    if (info.isSymbolicLink()) fail(`${label} contains a symlink: ${current}`);
    const actual = await realpath(current);
    if (relativePath(resolvedRoot, actual) === null) fail(`${label} escapes its root: ${current}`);
  }
}

const sep = process.platform === "win32" ? "\\" : "/";
function relativePath(root, path) {
  const value = resolve(path).slice(resolve(root).length);
  if (value === "") return "";
  if (!value.startsWith(sep)) return null;
  const relative = value.slice(1);
  return relative.split(sep).includes("..") ? null : relative;
}

function assertText(value, field, [min, max]) {
  if (typeof value !== "string") fail(`${field} must be a string`);
  if (value.length < min || value.length > max) fail(`${field} length must be between ${min} and ${max}`);
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value)) {
    fail(`${field} contains a disallowed control character`);
  }
}

function parseBanner(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) fail("banner must be an object");
  const keys = Object.keys(value).sort();
  const expected = [...BANNER_KEYS].sort();
  const unknown = keys.filter((key) => !expected.includes(key));
  const missing = expected.filter((key) => !keys.includes(key));
  if (unknown.length) fail(`unknown field(s): ${unknown.join(", ")}`);
  if (missing.length) fail(`missing field(s): ${missing.join(", ")}`);

  assertText(value.title, "title", BANNER_LIMITS.title);
  assertText(value.description, "description", BANNER_LIMITS.description);
  assertText(value.imageAlt, "imageAlt", BANNER_LIMITS.imageAlt);
  for (const field of ["desktopImage", "mobileImage"]) {
    if (typeof value[field] !== "string") fail(`${field} must be a string`);
    if (!isAllowedImagePath(value[field])) fail(`${field} must be a relative /images/hero/*.png|*.jpg|*.jpeg|*.webp URL`);
  }
  const imagePaths = [value.desktopImage, value.mobileImage];
  if (new Set(imagePaths).size > IMAGE_LIMITS.maxCount) fail(`at most ${IMAGE_LIMITS.maxCount} images are allowed`);
  return value;
}

function expectedMime(extension) {
  const ext = extension.toLowerCase();
  return ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
}

function expectedFormat(extension) {
  return extension === ".jpg" || extension === ".jpeg" ? "jpeg" : extension.slice(1);
}

async function inspectImage(path) {
  const extension = path.slice(path.lastIndexOf(".")).toLowerCase();
  const buffer = requireBuffer(path);
  const mime = execFileSync("file", ["--brief", "--mime-type", path], { encoding: "utf8" }).trim();
  if (mime !== expectedMime(extension)) fail(`${path} MIME ${mime} does not match ${extension}`);
  const metadata = await sharp(buffer, { failOn: "error", limitInputPixels: IMAGE_LIMITS.maxPixels }).metadata().catch(() => null);
  const dimensions = metadata && metadata.format === expectedFormat(extension) ? { width: metadata.width, height: metadata.height } : null;
  if (!dimensions || !Number.isInteger(dimensions.width) || !Number.isInteger(dimensions.height)) fail(`${path} is not a decodable ${extension} image`);
  if (dimensions.width < IMAGE_LIMITS.minWidth || dimensions.height < IMAGE_LIMITS.minHeight || dimensions.width > IMAGE_LIMITS.maxWidth || dimensions.height > IMAGE_LIMITS.maxHeight) {
    fail(`${path} dimensions are outside the allowed range`);
  }
  if (dimensions.width * dimensions.height > IMAGE_LIMITS.maxPixels) fail(`${path} exceeds the pixel limit`);
  await sharp(buffer, { failOn: "error", limitInputPixels: IMAGE_LIMITS.maxPixels }).raw().toBuffer().catch(() => fail(`${path} failed full image decoding`));
  return { bytes: buffer.length, width: dimensions.width, height: dimensions.height, sha256: createHash("sha256").update(buffer).digest("hex") };
}

function requireBuffer(path) {
  try {
    return readFileSync(path);
  } catch (error) {
    fail(`cannot read ${path}: ${error.message}`);
  }
}

async function inspectUnsafeEntries(directory, allowedFileNames) {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const path = join(directory, entry.name);
    const info = await lstat(path);
    if (info.isSymbolicLink()) fail(`${path} must not be a symlink`);
    if (entry.isDirectory()) fail(`unexpected directory: ${path}`);
    if (!entry.isFile()) fail(`${path} is not a regular file`);
    const executable = (info.mode & 0o111) !== 0;
    const extension = entry.name.slice(entry.name.lastIndexOf(".")).toLowerCase();
    if (executable || (![...allowedFileNames].includes(entry.name) && ![".png", ".jpg", ".jpeg", ".webp"].includes(extension))) {
      fail(`unexpected executable or unsupported file: ${path}`);
    }
  }
}

async function inspectPayload(directory, depth = 0, state = { files: 0, bytes: 0 }) {
  if (depth > PAYLOAD_LIMITS.maxDepth) fail(`content tree exceeds depth limit of ${PAYLOAD_LIMITS.maxDepth}`);
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const path = join(directory, entry.name);
    const info = await lstat(path);
    if (info.isSymbolicLink()) fail(`${path} must not be a symlink`);
    if (entry.name === ".git") {
      if (!entry.isDirectory()) fail(`${path} must be a regular directory`);
      continue;
    }
    if (entry.isDirectory()) {
      await inspectPayload(path, depth + 1, state);
    } else if (entry.isFile()) {
      state.files += 1;
      state.bytes += info.size;
      if (state.files > PAYLOAD_LIMITS.maxFiles) fail(`content payload exceeds ${PAYLOAD_LIMITS.maxFiles} files`);
      if (state.bytes > PAYLOAD_LIMITS.maxBytes) fail(`content payload exceeds ${PAYLOAD_LIMITS.maxBytes} bytes`);
    } else {
      fail(`${path} is not a regular file or directory`);
    }
  }
  return state;
}

export async function readAndValidate(sourceRoot) {
  await assertSafePathChain(sourceRoot, sourceRoot, "source repository");
  await inspectPayload(sourceRoot);
  const imageRoot = join(sourceRoot, IMAGE_SOURCE);
  await assertSafePathChain(sourceRoot, join(sourceRoot, "content"), "content directory");
  await assertSafePathChain(sourceRoot, join(sourceRoot, "content", "hero"), "content/hero directory");
  await assertSafePathChain(sourceRoot, join(sourceRoot, "public"), "public directory");
  await assertSafePathChain(sourceRoot, join(sourceRoot, "public", "images"), "public/images directory");
  await assertSafePathChain(sourceRoot, imageRoot, "public/images/hero directory");
  await assertRealPath(join(sourceRoot, BANNER_SOURCE), BANNER_SOURCE);
  await assertRealPath(imageRoot, IMAGE_SOURCE);
  await inspectUnsafeEntries(join(sourceRoot, BANNER_SOURCE), new Set(BANNER_FILES));
  await inspectUnsafeEntries(imageRoot, new Set());

  const entries = (await readdir(join(sourceRoot, BANNER_SOURCE))).sort();
  const isSingle = entries.length === 1 && entries[0] === "banner.json";
  const isComplete = BANNER_FILES.every((file) => entries.includes(file)) && entries.length === BANNER_FILES.length;
  if (!isSingle && !isComplete) {
    fail(`content/hero must contain banner.json alone or all ${BANNER_FILES.join(", ")}`);
  }

  const banners = {};
  for (const file of entries) {
    try {
      banners[file] = parseBanner(JSON.parse(await readFile(join(sourceRoot, BANNER_SOURCE, file), "utf8")));
    } catch (error) {
      if (error instanceof SyntaxError) fail(`${file} is not valid JSON: ${error.message}`);
      throw error;
    }
  }

  const imageNames = [...new Set(Object.values(banners).flatMap((banner) => [banner.desktopImage, banner.mobileImage]).map(imageFileName))];
  if (imageNames.length > IMAGE_LIMITS.maxCount) fail(`at most ${IMAGE_LIMITS.maxCount} images are allowed`);
  let totalBytes = 0;
  const images = [];
  for (const name of imageNames) {
    const path = join(imageRoot, name);
    const info = await assertRealPath(path, `referenced image ${name}`);
    if (info.size > IMAGE_LIMITS.maxFileBytes) fail(`${name} exceeds the per-file size limit`);
    const details = await inspectImage(path);
    totalBytes += details.bytes;
    images.push({ name, path, ...details });
  }
  if (totalBytes > IMAGE_LIMITS.maxTotalBytes) fail("referenced images exceed the total size limit");
  return { banners, images };
}

async function replacePayload(stagedBannerRoot, stagedImages, generatedRoot, generatedImages, failAfterFirstReplacement) {
  const backups = [generatedRoot, generatedImages].map((path) => `${path}.previous-${process.pid}`);
  const targets = [generatedRoot, generatedImages];
  const staged = [stagedBannerRoot, stagedImages];
  const movedBackups = [];
  const installed = [];
  try {
    for (const [index, target] of targets.entries()) {
      if (await lstat(target).then(() => true).catch(() => false)) {
        await rename(target, backups[index]);
        movedBackups.push(index);
      }
    }
    for (const [index, path] of staged.entries()) {
      await rename(path, targets[index]);
      installed.push(index);
      if (failAfterFirstReplacement && index === 0) throw new Error("forced second replacement failure");
    }
    await Promise.all(backups.map((path) => rm(path, { recursive: true, force: true })));
  } catch (error) {
    for (const index of installed) await rm(targets[index], { recursive: true, force: true });
    for (const index of movedBackups.reverse()) await rename(backups[index], targets[index]);
    throw error;
  }
}

export async function ingestContent(sourceRoot, targetRoot, options = {}) {
  const source = resolve(sourceRoot);
  const target = resolve(targetRoot);
  const { banners, images } = await readAndValidate(source);
  const generatedRoot = join(target, "content", "generated", "hero");
  const generatedImages = join(target, "public", "images", "hero", "cms");
  const tempBase = join(target, `.content-ingest-${process.pid}`);
  const tempBannerRoot = join(tempBase, "content", "generated", "hero");
  const tempImages = join(tempBase, "public", "images", "hero", "cms");
  await rm(tempBase, { recursive: true, force: true });
  await assertSafePathChain(target, target, "target repository");
  await assertSafePathChain(target, join(target, "content"), "target content directory");
  await assertSafePathChain(target, join(target, "content", "generated"), "target generated directory");
  await assertSafePathChain(target, generatedRoot, "target generated hero directory");
  await assertSafePathChain(target, join(target, "public"), "target public directory");
  await assertSafePathChain(target, join(target, "public", "images"), "target public/images directory");
  await assertSafePathChain(target, join(target, "public", "images", "hero"), "target public/images/hero directory");
  await assertSafePathChain(target, generatedImages, "target CMS images directory");
  await mkdir(join(target, "content", "generated"), { recursive: true });
  await mkdir(join(target, "public", "images", "hero"), { recursive: true });
  await mkdir(tempBannerRoot, { recursive: true });
  await mkdir(tempImages, { recursive: true });
  try {
    for (const [file, banner] of Object.entries(banners)) {
      const generatedBanner = {
        ...banner,
        desktopImage: `/images/hero/cms/${imageFileName(banner.desktopImage)}`,
        mobileImage: `/images/hero/cms/${imageFileName(banner.mobileImage)}`,
      };
      await writeFile(join(tempBannerRoot, file), `${JSON.stringify(generatedBanner, null, 2)}\n`, "utf8");
    }
    for (const image of images) await copyFile(image.path, join(tempImages, image.name));
    await replacePayload(tempBannerRoot, tempImages, generatedRoot, generatedImages, options.failAfterFirstReplacement);
  } finally {
    await rm(tempBase, { recursive: true, force: true });
  }
  return { validatorVersion: CONTENT_VALIDATOR_VERSION, banners: Object.keys(banners), images: images.map((image) => image.name) };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const sourceRoot = process.argv[2] ?? resolve(import.meta.dirname, "..", "..", "wellcar-content-poc");
  const targetRoot = process.argv[3] ?? resolve(import.meta.dirname, "..");
  ingestContent(sourceRoot, targetRoot)
    .then((result) => console.log(JSON.stringify(result, null, 2)))
    .catch((error) => { console.error(error.message); process.exitCode = 1; });
}
