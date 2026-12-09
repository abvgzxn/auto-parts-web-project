import assert from "node:assert/strict";
import { createServer } from "node:http";
import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import yaml from "js-yaml";
import { chromium } from "@playwright/test";

const root = resolve(import.meta.dirname, "..");
const adminRoot = resolve(root, "cms-admin/admin");
const sourceImage = await readFile(resolve(root, "public/images/hero/batteries-mobile-v2.webp"));
const entryFiles = [
  ["banner.json", "batteries"],
  ["wiper-blades.json", "wiper_blades"],
  ["bulk-motor-oil.json", "motor_oil"],
  ["winter-fluid.json", "winter_fluid"],
];
const entries = Object.fromEntries(await Promise.all(entryFiles.map(async ([file, name]) => {
  const entry = JSON.parse(await readFile(resolve(root, "content/baseline/hero", file), "utf8"));
  for (const field of ["desktopImage", "mobileImage"]) entry[field] = entry[field].slice(1);
  return [file, { name, entry }];
})));
const imageNames = Object.values(entries).flatMap(({ entry }) => [entry.desktopImage, entry.mobileImage].map((path) => path.slice("images/hero/".length)));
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
    response.writeHead(200, { "Content-Type": "image/webp" });
    response.end(sourceImage);
    return;
  }
  response.writeHead(404);
  response.end();
});

const address = await new Promise((done) => server.listen(0, "127.0.0.1", () => done(server.address())));
const browser = await chromium.launch();
const page = await browser.newPage();
const fallbackRequests = [];
page.on("request", (request) => {
  const path = new URL(request.url()).pathname;
  if (path.startsWith("/images/hero/") || path.startsWith("/public/images/hero/")) fallbackRequests.push(request.url());
});

function card(name) {
  return page.locator('div[tabindex="0"]').filter({ hasText: name }).last();
}

async function waitForPreview() {
  await page.waitForFunction(() => [...document.images].filter((image) => image.src.startsWith("blob:")).length >= 2 && [...document.images].filter((image) => image.src.startsWith("blob:")).every((image) => image.complete && image.naturalWidth > 0));
  return page.locator("img").evaluateAll((images) => images.filter((image) => image.src.startsWith("blob:")).map((image) => image.naturalWidth));
}

try {
  const entryUrl = `http://127.0.0.1:${address.port}/admin/#/collections/homepage_banners/entries/batteries`;
  await page.goto(`http://127.0.0.1:${address.port}/admin/`);
  await page.getByRole("button", { name: "Войти" }).click();
  const previews = {};
  for (const { name } of Object.values(entries)) {
    await page.goto(`http://127.0.0.1:${address.port}/admin/#/collections/homepage_banners/entries/${name}`);
    previews[name] = await waitForPreview();
    assert.equal(previews[name].length, 2);
    assert.ok(previews[name].every((width) => width > 0));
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
  assert.equal(reopened.length, 2);
  assert.ok(reopened.every((width) => width > 0));
  assert.deepEqual(fallbackRequests, []);
  console.log(`CMS existing-media regression PASS: initial=${initialImages.join(",")}, reopened=${reopened.join(",")}`);

  await page.getByRole("button", { name: "Выберите другое изображение" }).first().click();
  await page.locator('input[type="file"]').setInputFiles({ name: "new-test.webp", mimeType: "image/webp", buffer: sourceImage });
  await page.getByText("new-test.webp", { exact: true }).waitFor();
  await card("new-test.webp").locator("img").waitFor();
  console.log("CMS upload -> select -> save SKIP: test-repo exposes the uploaded asset as draft media and does not enable selection.");
} finally {
  await browser.close();
  await new Promise((done) => server.close(done));
}
