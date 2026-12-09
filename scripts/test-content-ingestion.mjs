import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmod, cp, mkdir, readFile, readdir, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { ingestContent } from "./ingest-content.mjs";

const root = resolve(import.meta.dirname, "..");
const fixtures = join(root, "content", "fixtures");
const imageSource = join(root, "public", "images", "hero", "batteries-banner.webp");
const mobileImageSource = join(root, "public", "images", "hero", "batteries-mobile-v2.webp");
const maxImageBytes = 5 * 1024 * 1024 + 1;
const completeBannerFiles = ["banner.json", "wiper-blades.json", "bulk-motor-oil.json", "winter-fluid.json"];

async function makePayload(name = "valid-banner.json", bannerFiles = completeBannerFiles, pathStyle = "legacy") {
  const base = await mkdir(join(tmpdir(), `wellcar-content-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`), { recursive: true });
  await mkdir(join(base, "content", "hero"), { recursive: true });
  await mkdir(join(base, "public", "images", "hero"), { recursive: true });
  for (const file of bannerFiles) {
    const suffix = file === "banner.json" ? "fixture" : file.replace(".json", "");
    const value = JSON.parse(await readFile(join(fixtures, name), "utf8"));
    const prefix = pathStyle === "new" ? "images/hero" : "/images/hero";
    value.desktopImage = `${prefix}/${suffix}-desktop.webp`;
    value.mobileImage = `${prefix}/${suffix}-mobile.webp`;
    await writeFile(join(base, "content", "hero", file), JSON.stringify(value));
    await cp(imageSource, join(base, "public", "images", "hero", `${suffix}-desktop.webp`));
    await cp(mobileImageSource, join(base, "public", "images", "hero", `${suffix}-mobile.webp`));
  }
  return base;
}

async function makeTarget() {
  const target = await mkdir(join(tmpdir(), `wellcar-target-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`), { recursive: true });
  const generated = join(target, "content", "generated", "hero");
  const images = join(target, "public", "images", "hero", "cms");
  await mkdir(generated, { recursive: true });
  await mkdir(images, { recursive: true });
  await writeFile(join(generated, "banner.json"), "previous\n");
  await writeFile(join(images, "old.webp"), "old\n");
  return target;
}

async function snapshotDirectory(directory, prefix = "") {
  const snapshot = {};
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    const name = join(prefix, entry.name);
    if (entry.isDirectory()) {
      Object.assign(snapshot, await snapshotDirectory(path, name));
    } else {
      snapshot[name] = await readFile(path);
    }
  }
  return snapshot;
}

async function makePrepareFixture() {
  const fixtureRoot = await mkdir(join(tmpdir(), `wellcar-prepare-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`), { recursive: true });
  await mkdir(join(fixtureRoot, "scripts"), { recursive: true });
  await mkdir(join(fixtureRoot, "content", "baseline", "hero"), { recursive: true });
  await mkdir(join(fixtureRoot, "content", "generated", "hero"), { recursive: true });
  await mkdir(join(fixtureRoot, "public", "images", "hero", "cms"), { recursive: true });
  await cp(join(root, "scripts", "prepare-content.mjs"), join(fixtureRoot, "scripts", "prepare-content.mjs"));
  await cp(join(root, "scripts", "content-schema.mjs"), join(fixtureRoot, "scripts", "content-schema.mjs"));

  const baselineFiles = ["banner.json", "wiper-blades.json", "bulk-motor-oil.json", "winter-fluid.json"];
  for (const file of baselineFiles) {
    const source = join(root, "content", "baseline", "hero", file);
    await cp(source, join(fixtureRoot, "content", "baseline", "hero", file));
    const banner = JSON.parse(await readFile(source, "utf8"));
    for (const imagePath of [banner.desktopImage, banner.mobileImage]) {
      await cp(join(root, "public", imagePath), join(fixtureRoot, "public", imagePath));
    }
  }

  const cmsBanner = JSON.parse(await readFile(join(root, "content", "fixtures", "changed-banner.json"), "utf8"));
  cmsBanner.desktopImage = "/images/hero/cms/cms-desktop.webp";
  cmsBanner.mobileImage = "/images/hero/cms/cms-mobile.webp";
  await writeFile(join(fixtureRoot, "content", "generated", "hero", "banner.json"), `${JSON.stringify(cmsBanner, null, 2)}\n`);
  await cp(join(root, "public", "images", "hero", "batteries-banner.webp"), join(fixtureRoot, "public", "images", "hero", "cms", "cms-desktop.webp"));
  await cp(join(root, "public", "images", "hero", "batteries-mobile-v2.webp"), join(fixtureRoot, "public", "images", "hero", "cms", "cms-mobile.webp"));
  return { fixtureRoot, cmsBanner };
}

async function expectInvalid(mutator, message) {
  const source = await makePayload();
  const target = await makeTarget();
  const before = await readFile(join(target, "content", "generated", "hero", "banner.json"), "utf8");
  await mutator(source);
  await assert.rejects(() => ingestContent(source, target), new RegExp(message));
  assert.equal(await readFile(join(target, "content", "generated", "hero", "banner.json"), "utf8"), before);
  await rm(source, { recursive: true, force: true });
  await rm(target, { recursive: true, force: true });
}

test("accepts a complete CMS package and replaces only the CMS namespace", async () => {
  const source = await makePayload();
  const target = await makeTarget();
  const result = await ingestContent(source, target);
  const banner = JSON.parse(await readFile(join(target, "content", "generated", "hero", "banner.json"), "utf8"));
  assert.equal(banner.title, "Тестовый баннер");
  assert.equal(banner.desktopImage, "/images/hero/cms/fixture-desktop.webp");
  assert.equal(banner.mobileImage, "/images/hero/cms/fixture-mobile.webp");
  assert.equal(result.images.length, 8);
  assert.ok(result.images.includes("fixture-desktop.webp"));
  assert.ok(result.images.includes("fixture-mobile.webp"));
  await assert.rejects(() => readFile(join(target, "public", "images", "hero", "cms", "old.webp")));
  await rm(source, { recursive: true, force: true });
  await rm(target, { recursive: true, force: true });
});

test("accepts changed fixture data", async () => {
  const source = await makePayload("changed-banner.json");
  const target = await makeTarget();
  await ingestContent(source, target);
  const banner = JSON.parse(await readFile(join(target, "content", "generated", "hero", "banner.json"), "utf8"));
  assert.equal(banner.title, "Новый баннер CMS");
  await rm(source, { recursive: true, force: true });
  await rm(target, { recursive: true, force: true });
});

test("accepts legacy, new, and mixed media path contracts", async (t) => {
  for (const [label, pathStyle] of [["legacy", "legacy"], ["new", "new"]]) {
    await t.test(`fully ${label} payload`, async () => {
      const source = await makePayload("valid-banner.json", completeBannerFiles, pathStyle);
      const target = await makeTarget();
      await ingestContent(source, target);
      const banner = JSON.parse(await readFile(join(target, "content", "generated", "hero", "banner.json"), "utf8"));
      assert.equal(banner.desktopImage, "/images/hero/cms/fixture-desktop.webp");
      assert.equal(banner.mobileImage, "/images/hero/cms/fixture-mobile.webp");
      await rm(source, { recursive: true, force: true });
      await rm(target, { recursive: true, force: true });
    });
  }

  await t.test("mixed payload", async () => {
    const source = await makePayload("valid-banner.json", completeBannerFiles, "new");
    const path = join(source, "content", "hero", "banner.json");
    const value = JSON.parse(await readFile(path));
    value.mobileImage = "/images/hero/fixture-mobile.webp";
    await writeFile(path, JSON.stringify(value));
    const target = await makeTarget();
    await ingestContent(source, target);
    const banner = JSON.parse(await readFile(join(target, "content", "generated", "hero", "banner.json"), "utf8"));
    assert.equal(banner.desktopImage, "/images/hero/cms/fixture-desktop.webp");
    assert.equal(banner.mobileImage, "/images/hero/cms/fixture-mobile.webp");
    await rm(source, { recursive: true, force: true });
    await rm(target, { recursive: true, force: true });
  });
});

test("legacy and new media contracts produce identical generated output", async () => {
  const legacySource = await makePayload("valid-banner.json", completeBannerFiles, "legacy");
  const newSource = await makePayload("valid-banner.json", completeBannerFiles, "new");
  const legacyTarget = await makeTarget();
  const newTarget = await makeTarget();
  await ingestContent(legacySource, legacyTarget);
  await ingestContent(newSource, newTarget);
  assert.deepEqual(
    await snapshotDirectory(join(legacyTarget, "content", "generated", "hero")),
    await snapshotDirectory(join(newTarget, "content", "generated", "hero")),
  );
  assert.deepEqual(
    await snapshotDirectory(join(legacyTarget, "public", "images", "hero", "cms")),
    await snapshotDirectory(join(newTarget, "public", "images", "hero", "cms")),
  );
  await rm(legacySource, { recursive: true, force: true });
  await rm(newSource, { recursive: true, force: true });
  await rm(legacyTarget, { recursive: true, force: true });
  await rm(newTarget, { recursive: true, force: true });
});

test("accepts the complete four-banner package and validates all eight images", async () => {
  const files = ["banner.json", "wiper-blades.json", "bulk-motor-oil.json", "winter-fluid.json"];
  const source = await makePayload("valid-banner.json", files);
  const target = await makeTarget();
  const result = await ingestContent(source, target);
  assert.deepEqual(result.banners, [...files].sort());
  assert.equal(result.images.length, 8);
  for (const file of files) {
    const banner = JSON.parse(await readFile(join(target, "content", "generated", "hero", file), "utf8"));
    assert.match(banner.desktopImage, /\/images\/hero\/cms\//);
    assert.match(banner.mobileImage, /\/images\/hero\/cms\//);
  }
  await rm(source, { recursive: true, force: true });
  await rm(target, { recursive: true, force: true });
});

test("rejects one, two, and three-banner packages", async (t) => {
  for (const files of [
    ["banner.json"],
    ["banner.json", "wiper-blades.json"],
    ["banner.json", "wiper-blades.json", "bulk-motor-oil.json"],
  ]) {
    await t.test(`${files.length} banners`, async () => {
      const source = await makePayload("valid-banner.json", files);
      const target = await makeTarget();
      await assert.rejects(() => ingestContent(source, target), /must contain exactly/);
      await rm(source, { recursive: true, force: true });
      await rm(target, { recursive: true, force: true });
    });
  }
  await t.test("unknown JSON", () => expectInvalid(async (source) => {
    await writeFile(join(source, "content", "hero", "unknown.json"), "{}");
  }, "unexpected executable or unsupported file"));
});

test("a validation error in the fourth banner preserves the previous result", async () => {
  const files = ["banner.json", "wiper-blades.json", "bulk-motor-oil.json", "winter-fluid.json"];
  const source = await makePayload("valid-banner.json", files);
  const target = await makeTarget();
  const before = await readFile(join(target, "content", "generated", "hero", "banner.json"), "utf8");
  const invalid = join(source, "content", "hero", "winter-fluid.json");
  const value = JSON.parse(await readFile(invalid, "utf8"));
  value.desktopImage = "/images/hero/missing.webp";
  await writeFile(invalid, JSON.stringify(value));
  await assert.rejects(() => ingestContent(source, target), /referenced image/);
  assert.equal(await readFile(join(target, "content", "generated", "hero", "banner.json"), "utf8"), before);
  assert.equal(await readFile(join(target, "public", "images", "hero", "cms", "old.webp"), "utf8"), "old\n");
  await rm(source, { recursive: true, force: true });
  await rm(target, { recursive: true, force: true });
});

test("rejects a single-banner CMS build without baseline fallback", async () => {
  const { fixtureRoot } = await makePrepareFixture();
  try {
    assert.throws(() => execFileSync(process.execPath, ["scripts/prepare-content.mjs"], {
      cwd: fixtureRoot,
      env: { ...process.env, WELLCAR_CONTENT_MODE: "cms" },
      stdio: "pipe",
    }), /exactly/);
  } finally {
    await rm(fixtureRoot, { recursive: true, force: true });
  }
});

test("rejects malformed JSON", () => expectInvalid(async (source) => {
  await writeFile(join(source, "content", "hero", "banner.json"), "{broken");
}, "not valid JSON"));

test("rejects missing, unknown, and incorrectly typed fields", async (t) => {
  await t.test("missing field", () => expectInvalid(async (source) => {
    const path = join(source, "content", "hero", "banner.json");
    const value = JSON.parse(await readFile(path));
    delete value.imageAlt;
    await writeFile(path, JSON.stringify(value));
  }, "missing field"));
  await t.test("unknown field", () => expectInvalid(async (source) => {
    const path = join(source, "content", "hero", "banner.json");
    const value = JSON.parse(await readFile(path));
    value.script = "no";
    await writeFile(path, JSON.stringify(value));
  }, "unknown field"));
  await t.test("wrong type", () => expectInvalid(async (source) => {
    const path = join(source, "content", "hero", "banner.json");
    const value = JSON.parse(await readFile(path));
    value.title = 42;
    await writeFile(path, JSON.stringify(value));
  }, "title must be a string"));
});

test("rejects text limits and control characters", async (t) => {
  await t.test("too long", () => expectInvalid(async (source) => {
    const path = join(source, "content", "hero", "banner.json");
    const value = JSON.parse(await readFile(path));
    value.title = "x".repeat(121);
    await writeFile(path, JSON.stringify(value));
  }, "title length"));
  await t.test("control character", () => expectInvalid(async (source) => {
    const path = join(source, "content", "hero", "banner.json");
    const value = JSON.parse(await readFile(path));
    value.description = "valid description with enough text\u0000";
    await writeFile(path, JSON.stringify(value));
  }, "control character"));
});

test("rejects unsafe paths and missing images", async (t) => {
  await t.test("path traversal", () => expectInvalid(async (source) => {
    const path = join(source, "content", "hero", "banner.json");
    const value = JSON.parse(await readFile(path));
    value.desktopImage = "/images/hero/../secret.webp";
    await writeFile(path, JSON.stringify(value));
  }, "images/hero/<filename>"));
  await t.test("absolute filesystem path", () => expectInvalid(async (source) => {
    const path = join(source, "content", "hero", "banner.json");
    const value = JSON.parse(await readFile(path));
    value.desktopImage = "/etc/passwd";
    await writeFile(path, JSON.stringify(value));
  }, "images/hero/<filename>"));
  for (const [label, invalidPath] of [
    ["absolute URL", "https://example.com/images/hero/fixture-desktop.webp"],
    ["double slash", "/images//hero/fixture-desktop.webp"],
    ["backslash", "\\images\\hero\\fixture-desktop.webp"],
    ["encoded traversal", "/images/hero/%2e%2e/secret.webp"],
    ["query string", "/images/hero/fixture-desktop.webp?x=1"],
    ["fragment", "/images/hero/fixture-desktop.webp#x"],
  ]) {
    await t.test(label, () => expectInvalid(async (source) => {
      const path = join(source, "content", "hero", "banner.json");
      const value = JSON.parse(await readFile(path));
      value.desktopImage = invalidPath;
      await writeFile(path, JSON.stringify(value));
    }, "images/hero/<filename>"));
  }
  await t.test("missing image", () => expectInvalid(async (source) => {
    await rm(join(source, "public", "images", "hero", "fixture-desktop.webp"));
  }, "referenced image"));
  await t.test("symlink image", () => expectInvalid(async (source) => {
    await rm(join(source, "public", "images", "hero", "fixture-desktop.webp"));
    await symlink(mobileImageSource, join(source, "public", "images", "hero", "fixture-desktop.webp"));
  }, "symlink"));
});

test("rejects symlinks in every source intermediate directory", async () => {
  for (const relativePath of ["content", "content/hero", "public", "public/images", "public/images/hero"]) {
    const source = await makePayload();
    const path = join(source, relativePath);
    const realPath = `${path}-real`;
    await rename(path, realPath);
    await symlink(realPath, path);
    const target = await makeTarget();
    await assert.rejects(() => ingestContent(source, target), /symlink/);
    await rm(source, { recursive: true, force: true });
    await rm(target, { recursive: true, force: true });
  }
});

test("rejects symlinks in every destination intermediate directory", async () => {
  for (const relativePath of ["content", "content/generated", "public", "public/images", "public/images/hero"]) {
    const source = await makePayload();
    const target = await makeTarget();
    const path = join(target, relativePath);
    const realPath = `${path}-real`;
    await rename(path, realPath);
    await symlink(realPath, path);
    await assert.rejects(() => ingestContent(source, target), /symlink/);
    await rm(source, { recursive: true, force: true });
    await rm(target, { recursive: true, force: true });
  }
});

test("rejects format, corruption, executable payload, and size limits", async (t) => {
  await t.test("MIME mismatch", () => expectInvalid(async (source) => {
    const path = join(source, "content", "hero", "banner.json");
    const value = JSON.parse(await readFile(path));
    value.desktopImage = "/images/hero/fixture-desktop.png";
    await writeFile(path, JSON.stringify(value));
    await cp(imageSource, join(source, "public", "images", "hero", "fixture-desktop.png"));
  }, "MIME"));
  await t.test("corrupt image", () => expectInvalid(async (source) => {
    await writeFile(join(source, "public", "images", "hero", "fixture-desktop.webp"), "not an image");
  }, "MIME|not a decodable"));
  await t.test("header-valid but truncated image", () => expectInvalid(async (source) => {
    const image = await readFile(join(source, "public", "images", "hero", "fixture-desktop.webp"));
    await writeFile(join(source, "public", "images", "hero", "fixture-desktop.webp"), image.subarray(0, image.length - 10));
  }, "not a decodable|full image decoding"));
  await t.test("unexpected executable", () => expectInvalid(async (source) => {
    const path = join(source, "public", "images", "hero", "run.sh");
    await writeFile(path, "#!/bin/sh\n");
    await chmod(path, 0o700);
  }, "executable"));
  await t.test("file size", () => expectInvalid(async (source) => {
    await writeFile(join(source, "public", "images", "hero", "fixture-desktop.webp"), Buffer.alloc(maxImageBytes));
  }, "per-file size"));
});

test("restores both generated namespaces when the second replacement fails", async () => {
  const source = await makePayload();
  const target = await makeTarget();
  await writeFile(join(target, "content", "generated", "hero", "wiper-blades.json"), "previous wipers\n");
  await writeFile(join(target, "public", "images", "hero", "cms", "old-mobile.webp"), "old mobile\n");
  const generatedBefore = await snapshotDirectory(join(target, "content", "generated", "hero"));
  const imagesBefore = await snapshotDirectory(join(target, "public", "images", "hero", "cms"));
  await assert.rejects(() => ingestContent(source, target, { failAfterFirstReplacement: true }), /forced second replacement failure/);
  assert.deepEqual(await snapshotDirectory(join(target, "content", "generated", "hero")), generatedBefore);
  assert.deepEqual(await snapshotDirectory(join(target, "public", "images", "hero", "cms")), imagesBefore);
  await rm(source, { recursive: true, force: true });
  await rm(target, { recursive: true, force: true });
});
