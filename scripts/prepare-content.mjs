import { copyFile, lstat, mkdir, readdir, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { BANNER_FILES, BANNER_KEYS, BANNER_LIMITS } from "./content-schema.mjs";

const root = resolve(import.meta.dirname, "..");
const mode = process.env.WELLCAR_CONTENT_MODE ?? "baseline";
const baselineRoot = join(root, "content", "baseline", "hero");
const generatedRoot = join(root, "content", "generated", "hero");
const generatedImages = join(root, "public", "images", "hero", "cms");

async function assertRegularFile(path, label) {
  const info = await lstat(path).catch(() => { throw new Error(`${label} is missing`); });
  if (!info.isFile() || info.isSymbolicLink()) throw new Error(`${label} must be a regular file`);
}

function assertBanner(value, file) {
  const expected = [...BANNER_KEYS].sort();
  const actual = Object.keys(value).sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`${file} has an unexpected schema`);
  for (const field of ["title", "description", "imageAlt"]) {
    const [min, max] = BANNER_LIMITS[field];
    if (typeof value[field] !== "string" || value[field].length < min || value[field].length > max) {
      throw new Error(`${file}.${field} is invalid`);
    }
  }
  for (const field of ["desktopImage", "mobileImage"]) {
    if (!/^\/images\/hero\/(?:cms\/)?[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.(?:png|jpe?g|webp)$/i.test(value[field])) {
      throw new Error(`${file}.${field} has an invalid image path`);
    }
  }
}

async function copyBaseline() {
  await rm(generatedRoot, { recursive: true, force: true });
  await mkdir(generatedRoot, { recursive: true });
  for (const file of BANNER_FILES) await copyFile(join(baselineRoot, file), join(generatedRoot, file));
  await rm(generatedImages, { recursive: true, force: true });
}

async function validateCmsPayload() {
  const files = (await readdir(generatedRoot)).sort();
  const isSingle = files.length === 1 && files[0] === "banner.json";
  const isComplete = files.length === BANNER_FILES.length && BANNER_FILES.every((file) => files.includes(file));
  if (!isSingle && !isComplete) throw new Error("CMS generated content must contain one or all four banners");

  for (const file of files) {
    await assertRegularFile(join(generatedRoot, file), `generated ${file}`);
    const banner = JSON.parse(await readFile(join(generatedRoot, file), "utf8"));
    assertBanner(banner, file);
    for (const field of ["desktopImage", "mobileImage"]) {
      if (!banner[field].startsWith("/images/hero/cms/")) continue;
      await assertRegularFile(join(root, "public", banner[field]), `generated image ${field} in ${file}`);
    }
  }

  for (const file of BANNER_FILES.filter((entry) => !files.includes(entry))) {
    await copyFile(join(baselineRoot, file), join(generatedRoot, file));
  }
}

if (mode === "baseline") {
  await copyBaseline();
  console.log("Prepared baseline content");
} else if (mode === "cms") {
  await validateCmsPayload();
  console.log("Validated CMS content with trusted baseline fallback");
} else {
  throw new Error(`Unsupported WELLCAR_CONTENT_MODE: ${mode}`);
}
