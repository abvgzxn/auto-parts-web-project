import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import yaml from "js-yaml";

const root = resolve(import.meta.dirname, "..");
const configPath = resolve(root, "cms-admin/admin/config.yml");
const config = yaml.load(await readFile(configPath, "utf8"));

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

assert(config.backend?.name === "github", "GitHub backend is required");
assert(JSON.stringify(Object.keys(config.backend).sort()) === JSON.stringify(["auth_endpoint", "base_url", "branch", "name", "repo"]), "Unexpected backend keys");
assert(config.backend.repo === "abvgzxn/wellcar-content", "Unexpected content repository");
assert(config.backend.branch === "main", "Unexpected content branch");
assert(config.backend.base_url === "https://admin.well-car.ru", "Unexpected OAuth base URL");
assert(config.backend.auth_endpoint === "oauth/auth", "Unexpected OAuth endpoint");
assert(config.slug?.encoding === "ascii", "Media and entry filenames must use ASCII slugs");
assert(config.slug.clean_accents === true, "Slug normalization must strip accents");
assert(config.slug.sanitize_replacement === "-", "Unsupported filename characters must become hyphens");
assert(config.media_folder === "public/images/hero", "Unexpected media_folder");
assert(config.public_folder === "images/hero", "Unexpected public_folder");
assert(config.media_processing?.enabled === true, "Media processing must be enabled");
assert(config.media_processing.format?.default === "webp", "WebP processing is required");
assert(config.media_processing.quality === 85, "Unexpected media quality");
assert(config.media_processing.strip_metadata === true, "Metadata stripping is required");
const serializedConfig = JSON.stringify(config);
assert(!Object.hasOwn(config, "local_backend"), "local_backend must not be configured");
assert(!/(git-gateway|hero_poc|config\.github-poc|poc\/)/i.test(serializedConfig), "PoC or local-backend configuration remains");
assert(!/(client_secret|access_token|private_key|BEGIN .*PRIVATE KEY|ghp_[A-Za-z0-9]|github_pat_[A-Za-z0-9])/i.test(serializedConfig), "Secret-like value found in CMS config");

const collection = config.collections?.[0];
assert(config.collections?.length === 1 && collection.name === "homepage_banners", "Expected homepage_banners collection");
assert(collection.delete === false, "Deleting fixed entries must be disabled");
assert(!Object.hasOwn(collection, "create"), "create is not supported for this files collection");

const expectedEntries = [
  ["Аккумуляторы", "content/hero/banner.json", "batteries"],
  ["Стеклоочистители", "content/hero/wiper-blades.json", "wiper_blades"],
  ["Моторные масла", "content/hero/bulk-motor-oil.json", "motor_oil"],
  ["Стеклоомывающая жидкость", "content/hero/winter-fluid.json", "winter_fluid"],
];
assert(collection.files?.length === expectedEntries.length, "Expected exactly four file entries");

const expectedFields = ["title", "description", "imageAlt", "desktopImage", "mobileImage"];
const textLimits = {
  title: [5, 120],
  description: [20, 300],
  imageAlt: [5, 160],
};
const forbiddenControls = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u;

for (const [index, [label, file, name]] of expectedEntries.entries()) {
  const entry = collection.files[index];
  assert(entry.label === label && entry.file === file && entry.name === name, `Unexpected fixed entry at index ${index}`);
  assert(entry.editor?.preview === true, `Preview must remain enabled for ${name}`);
  assert(entry.fields?.map(({ name: fieldName }) => fieldName).join(",") === expectedFields.join(","), `Unexpected fields for ${name}`);

  for (const field of entry.fields) {
    assert(field.required === true, `${name}.${field.name} must be required`);
    if (textLimits[field.name]) {
      const [min, max] = textLimits[field.name];
      const pattern = new RegExp(field.pattern?.[0] ?? "");
      assert(pattern.test("a".repeat(min)), `${name}.${field.name} minimum pattern is invalid`);
      assert(!pattern.test("a".repeat(max + 1)), `${name}.${field.name} maximum pattern is invalid`);
      assert(!pattern.test(`${"a".repeat(min)}\u0001`), `${name}.${field.name} accepts a forbidden control character`);
      assert(forbiddenControls.test(`${"a".repeat(min)}\u0001`), "Control-character test fixture is invalid");
    }
  }

  for (const fieldName of ["desktopImage", "mobileImage"]) {
    const field = entry.fields.find(({ name: currentName }) => currentName === fieldName);
    assert(field.widget === "image" && field.choose_url === false, `${name}.${fieldName} must use a restricted image widget`);
    assert(/уникальное имя из латинских букв, цифр и дефисов/.test(field.hint), `${name}.${fieldName} must explain the ASCII filename convention`);
    assert(/через это поле/.test(field.hint), `${name}.${fieldName} must direct uploads through the matching banner field`);
    assert(/общая медиатека размеры не меняет/.test(field.hint), `${name}.${fieldName} must explain shared library sizing`);
    assert(/не подтверждайте замену существующего файла/i.test(field.hint), `${name}.${fieldName} must warn against unnecessary overwrite confirmation`);
    assert(field.media_library?.config?.max_file_size === 5 * 1024 * 1024, `${name}.${fieldName} must have a 5 MiB limit`);
    assert(field.media_processing?.format?.default === "webp", `${name}.${fieldName} must preserve WebP processing`);
    assert(field.media_processing.width === (fieldName === "desktopImage" ? 1100 : 640), `${name}.${fieldName} has the wrong processing width`);
    assert(field.media_processing.height === (fieldName === "desktopImage" ? 900 : 360), `${name}.${fieldName} has the wrong processing height`);
    assert(field.media_processing.aspect_ratio === (fieldName === "desktopImage" ? "11x9" : "16x9"), `${name}.${fieldName} has the wrong processing aspect ratio`);
  }
}

console.log(`CMS config structural checks passed: ${configPath}`);
