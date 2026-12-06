import assert from "node:assert/strict";
import { chmod, cp, mkdir, readFile, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { ingestContent } from "./ingest-content.mjs";

const root = resolve(import.meta.dirname, "..");
const fixtures = join(root, "content", "fixtures");
const imageSource = join(root, "public", "images", "hero", "batteries-banner.webp");
const mobileImageSource = join(root, "public", "images", "hero", "batteries-mobile-v2.webp");
const maxImageBytes = 5 * 1024 * 1024 + 1;

async function makePayload(name = "valid-banner.json") {
  const base = await mkdir(join(tmpdir(), `wellcar-content-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`), { recursive: true });
  await mkdir(join(base, "content", "hero"), { recursive: true });
  await mkdir(join(base, "public", "images", "hero"), { recursive: true });
  await cp(join(fixtures, name), join(base, "content", "hero", "banner.json"));
  await cp(imageSource, join(base, "public", "images", "hero", "fixture-desktop.webp"));
  await cp(mobileImageSource, join(base, "public", "images", "hero", "fixture-mobile.webp"));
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

test("accepts a valid banner and replaces only the CMS namespace", async () => {
  const source = await makePayload();
  const target = await makeTarget();
  const result = await ingestContent(source, target);
  const banner = JSON.parse(await readFile(join(target, "content", "generated", "hero", "banner.json"), "utf8"));
  assert.equal(banner.title, "Тестовый баннер");
  assert.equal(banner.desktopImage, "/images/hero/cms/fixture-desktop.webp");
  assert.equal(banner.mobileImage, "/images/hero/cms/fixture-mobile.webp");
  assert.deepEqual(result.images.sort(), ["fixture-desktop.webp", "fixture-mobile.webp"]);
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
  }, "relative /images/hero"));
  await t.test("absolute filesystem path", () => expectInvalid(async (source) => {
    const path = join(source, "content", "hero", "banner.json");
    const value = JSON.parse(await readFile(path));
    value.desktopImage = "/etc/passwd";
    await writeFile(path, JSON.stringify(value));
  }, "relative /images/hero"));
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
  await assert.rejects(() => ingestContent(source, target, { failAfterFirstReplacement: true }), /forced second replacement failure/);
  assert.equal(await readFile(join(target, "content", "generated", "hero", "banner.json"), "utf8"), "previous\n");
  assert.equal(await readFile(join(target, "public", "images", "hero", "cms", "old.webp"), "utf8"), "old\n");
  await rm(source, { recursive: true, force: true });
  await rm(target, { recursive: true, force: true });
});
