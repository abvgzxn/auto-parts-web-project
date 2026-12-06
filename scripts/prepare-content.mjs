import { copyFile, lstat, mkdir, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const mode = process.env.WELLCAR_CONTENT_MODE ?? "baseline";
const baseline = join(root, "content", "baseline", "hero", "banner.json");
const generated = join(root, "content", "generated", "hero", "banner.json");
const generatedImages = join(root, "public", "images", "hero", "cms");

async function assertRegularFile(path, label) {
  const info = await lstat(path).catch(() => { throw new Error(`${label} is missing`); });
  if (!info.isFile() || info.isSymbolicLink()) throw new Error(`${label} must be a regular file`);
}

async function validateCmsPayload() {
  await assertRegularFile(generated, "generated banner");
  const banner = JSON.parse(await readFile(generated, "utf8"));
  const expectedKeys = ["title", "description", "desktopImage", "mobileImage", "imageAlt"].sort();
  if (JSON.stringify(Object.keys(banner).sort()) !== JSON.stringify(expectedKeys)) {
    throw new Error("generated banner has an unexpected schema");
  }
  for (const field of ["title", "description", "imageAlt"]) {
    if (typeof banner[field] !== "string" || banner[field].length === 0) throw new Error(`generated ${field} is invalid`);
  }
  for (const field of ["desktopImage", "mobileImage"]) {
    if (!/^\/images\/hero\/cms\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.(?:png|jpe?g|webp)$/i.test(banner[field])) {
      throw new Error(`generated ${field} must reference the CMS namespace`);
    }
    const image = join(root, "public", banner[field]);
    await assertRegularFile(image, `generated image ${field}`);
  }
}

if (mode === "baseline") {
  await mkdir(join(root, "content", "generated", "hero"), { recursive: true });
  await copyFile(baseline, generated);
  await rm(generatedImages, { recursive: true, force: true });
  console.log("Prepared baseline content");
} else if (mode === "cms") {
  await validateCmsPayload();
  console.log("Validated generated CMS content");
} else {
  throw new Error(`Unsupported WELLCAR_CONTENT_MODE: ${mode}`);
}
