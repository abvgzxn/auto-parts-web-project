import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { access, readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import yaml from "js-yaml";
import { chromium } from "@playwright/test";

const root = resolve(import.meta.dirname, "..");
const adminRoot = resolve(root, "cms-admin/admin");
const expectedContentSha = "3476292da6dd725d974b0a1607b25760774d7e37";
const contentRootArgument = process.argv[2] ?? process.env.CMS_MEDIA_CONTENT_ROOT;
const mode = contentRootArgument ? "real-content" : "fixture";
const contentRoot = contentRootArgument ? resolve(contentRootArgument) : root;
const entryFiles = [
  ["banner.json", "batteries"],
  ["wiper-blades.json", "wiper_blades"],
  ["bulk-motor-oil.json", "motor_oil"],
  ["winter-fluid.json", "winter_fluid"],
];
const entries = Object.fromEntries(await Promise.all(entryFiles.map(async ([file, name]) => {
  const entry = JSON.parse(await readFile(resolve(contentRoot, contentRootArgument ? "content/hero" : "content/baseline/hero", file), "utf8"));
  if (!contentRootArgument) {
    for (const field of ["desktopImage", "mobileImage"]) entry[field] = entry[field].slice(1);
  }
  return [file, { name, entry }];
})));
const imageRecords = new Map();
for (const { entry } of Object.values(entries)) {
  for (const field of ["desktopImage", "mobileImage"]) {
    const publicPath = entry[field];
    assert.match(publicPath, /^images\/hero\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.webp$/i, `${field} must use the migrated relative media contract`);
    const name = publicPath.slice("images/hero/".length);
    const imagePath = resolve(contentRoot, "public/images/hero", name);
    const bytes = await readFile(imagePath);
    const actualHash = createHash("sha256").update(bytes).digest("hex");
    imageRecords.set(name, { bytes, sha256: actualHash });
  }
}
const imageNames = [...imageRecords.keys()];
if (contentRootArgument) {
  const actualSha = execFileSync("git", ["-C", contentRoot, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  assert.equal(actualSha, expectedContentSha, `real content checkout must be ${expectedContentSha}`);
  assert.equal(execFileSync("git", ["-C", contentRoot, "status", "--porcelain", "--untracked-files=all"], { encoding: "utf8" }), "", "real content checkout must be clean");
} else {
  await stat(resolve(root, "content/baseline/hero"));
}
for (const file of ["config.yml", "decap-cms.js", "cms.js", "cms.css"]) {
  await access(resolve(adminRoot, file)).catch(() => { throw new Error(`CMS regression fixture is missing: cms-admin/admin/${file}`); });
}

const productionConfig = yaml.load(await readFile(resolve(adminRoot, "config.yml"), "utf8"));
const config = structuredClone(productionConfig);
config.backend = { name: "test-repo", repo: "mock/repo", branch: "main" };
assert.equal(config.media_folder, "public/images/hero");
assert.equal(config.public_folder, "images/hero");
const repoFiles = {
  content: { hero: Object.fromEntries(Object.entries(entries).map(([file, { entry }]) => [file, { content: JSON.stringify(entry) }])) },
  public: { images: { hero: {} } },
};
const configYaml = yaml.dump(config);
const html = `<!doctype html><html><head><link rel="cms-config-url" type="text/yaml" href="/admin/config.yml"></head><body><script>
window.repoFiles=${JSON.stringify(repoFiles)};window.repoFilesUnpublished={};window.repoNotes={};
(async()=>{for(const name of ${JSON.stringify(imageNames)}){const blob=await fetch('/asset/'+name).then(r=>r.blob());const fileObj=new File([blob],name,{type:'image/webp'});window.repoFiles.public.images.hero[name]={content:{path:'public/images/hero/'+name,fileObj,toString(){return '/asset/'+name;}}};}const script=document.createElement('script');script.src='/admin/decap-cms.js';document.body.append(script);})();
</script></body></html>`;

const server = createServer(async (request, response) => {
  const path = new URL(request.url, "http://127.0.0.1").pathname;
  if (path === "/admin/" || path === "/admin/index.html") {
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(html);
    return;
  }
  if (path === "/admin/config.yml") {
    response.writeHead(200, { "Content-Type": "text/yaml; charset=utf-8" });
    response.end(configYaml);
    return;
  }
  if (path === "/admin/decap-cms.js" || path === "/admin/cms.js" || path === "/admin/cms.css") {
    const file = path.endsWith(".css") ? "cms.css" : path.endsWith("cms.js") ? "cms.js" : "decap-cms.js";
    response.writeHead(200, { "Content-Type": path.endsWith(".css") ? "text/css" : "text/javascript" });
    response.end(await readFile(resolve(adminRoot, file)));
    return;
  }
  if (path.startsWith("/admin/") && /^[\w.-]+\.js$/.test(path.slice("/admin/".length))) {
    try {
      const content = await readFile(resolve(adminRoot, path.slice("/admin/".length)));
      response.writeHead(200, { "Content-Type": "text/javascript" });
      response.end(content);
      return;
    } catch {}
  }
  if (path.startsWith("/admin/") && /^[\w.-]+\.wasm$/.test(path.slice("/admin/".length))) {
    try {
      const content = await readFile(resolve(adminRoot, path.slice("/admin/".length)));
      response.writeHead(200, { "Content-Type": "application/wasm" });
      response.end(content);
      return;
    } catch {}
  }
  if (path.startsWith("/asset/")) {
    const image = imageRecords.get(path.slice("/asset/".length));
    if (!image) {
      response.writeHead(404);
      response.end();
      return;
    }
    response.writeHead(200, { "Content-Type": "image/webp" });
    response.end(image.bytes);
    return;
  }
  response.writeHead(404);
  response.end();
});

const address = await new Promise((done) => server.listen(0, "127.0.0.1", () => done(server.address())));
const browser = await chromium.launch();
const page = await browser.newPage();
const fallbackRequests = [];
const adminOrigin = `http://127.0.0.1:${address.port}`;
page.on("request", (request) => {
  const url = new URL(request.url());
  let path = url.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {}
  if (url.origin === adminOrigin && path.includes("/images/hero/")) fallbackRequests.push(request.url());
});

function card(name) {
  return page.locator('div[tabindex="0"]').filter({ hasText: name }).last();
}

async function waitForPreview() {
  await page.waitForFunction(() => [...document.images].filter((image) => image.src.startsWith("blob:")).length >= 2 && [...document.images].filter((image) => image.src.startsWith("blob:")).every((image) => image.complete && image.naturalWidth > 0));
  return page.locator("img").evaluateAll(async (images) => Promise.all(images.filter((image) => image.src.startsWith("blob:")).map(async (image) => {
    const bytes = await fetch(image.src).then((response) => response.arrayBuffer());
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return {
      naturalWidth: image.naturalWidth,
      sha256: [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join(""),
    };
  })));
}

function assertPreviewMatchesExpected(preview, expectedHashes, label) {
  assert.equal(preview.length, expectedHashes.length, `${label} preview count mismatch`);
  assert.ok(preview.every(({ naturalWidth }) => naturalWidth > 0), `${label} preview has zero naturalWidth`);
  assert.deepEqual(preview.map(({ sha256 }) => sha256).sort(), [...expectedHashes].sort(), `${label} preview image content mismatch`);
}

function assertNoAdminHeroMediaRequests(requests) {
  const invalid = requests.filter((request) => {
    const url = new URL(request);
    let path = url.pathname;
    try {
      path = decodeURIComponent(path);
    } catch {}
    return url.origin === adminOrigin && path.includes("/images/hero/");
  });
  assert.deepEqual(invalid, [], `unexpected admin-origin hero media requests: ${invalid.join(", ")}`);
}

assert.throws(
  () => assertNoAdminHeroMediaRequests([`${adminOrigin}/admin/images/hero/substituted.webp`]),
  /unexpected admin-origin hero media requests/,
  "admin-origin hero media regression must fail",
);

try {
  const entryUrl = `http://127.0.0.1:${address.port}/admin/#/collections/homepage_banners/entries/batteries`;
  await page.goto(`http://127.0.0.1:${address.port}/admin/`);
  await page.getByRole("button", { name: "Войти" }).click();
  const previews = {};
  for (const { name, entry } of Object.values(entries)) {
    await page.goto(`http://127.0.0.1:${address.port}/admin/#/collections/homepage_banners/entries/${name}`);
    previews[name] = await waitForPreview();
    const expectedHashes = [entry.desktopImage, entry.mobileImage].map((path) => imageRecords.get(path.slice("images/hero/".length)).sha256);
    assertPreviewMatchesExpected(previews[name], expectedHashes, name);
  }

  const initialImages = previews.batteries;
  await page.goto(entryUrl);
  await waitForPreview();

  await page.getByRole("button", { name: "Выберите другое изображение" }).first().click();
  await page.getByText("batteries-banner.webp", { exact: true }).waitFor();
  await card("batteries-banner.webp").click();
  await page.getByText("Выбрать помеченные", { exact: true }).click({ force: true });
  await page.waitForTimeout(300);

  const saved = await page.evaluate(() => JSON.parse(window.repoFiles.content.hero["banner.json"].content));
  assert.equal(saved.desktopImage, "images/hero/batteries-banner.webp");
  assert.equal(saved.mobileImage, entries["banner.json"].entry.mobileImage);
  assert.deepEqual(Object.keys(saved).sort(), Object.keys(entries["banner.json"].entry).sort());
  assert.ok(Object.values(saved).every((value) => typeof value !== "string" || !value.startsWith("/")));

  await page.goto(entryUrl);
  const reopened = await waitForPreview();
  assertPreviewMatchesExpected(reopened, [entries["banner.json"].entry.desktopImage, entries["banner.json"].entry.mobileImage].map((path) => imageRecords.get(path.slice("images/hero/".length)).sha256), "batteries reopened");
  assertNoAdminHeroMediaRequests(fallbackRequests);
  assert.throws(
    () => assertPreviewMatchesExpected(reopened, [reopened[0].sha256, "0".repeat(64)], "substituted image"),
    /preview image content mismatch/,
    "image substitution regression must fail",
  );
  console.log(`CMS existing-media regression PASS: mode=${mode}, entries=${Object.keys(previews).length}, images=${Object.values(previews).reduce((count, preview) => count + preview.length, 0)}, initial=${initialImages.map(({ naturalWidth }) => naturalWidth).join(",")}, reopened=${reopened.map(({ naturalWidth }) => naturalWidth).join(",")}`);

  await page.getByRole("button", { name: "Выберите другое изображение" }).first().click();
  await page.locator('input[type="file"]').setInputFiles({ name: "new-test.webp", mimeType: "image/webp", buffer: imageRecords.get("batteries-mobile-v2.webp").bytes });
  await page.getByText("new-test.webp", { exact: true }).waitFor();
  await card("new-test.webp").locator("img").waitFor();
  console.log("CMS upload -> select -> save SKIP: test-repo exposes the uploaded asset as draft media and does not enable selection.");
} finally {
  await browser.close();
  await new Promise((done) => server.close(done));
}
