import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const configPath = resolve(root, "cms-admin/admin/config.yml");
const config = await readFile(configPath, "utf8");

const required = [
  ["backend.name", /name: github/],
  ["backend.repo", /repo: abvgzxn\/wellcar-content/],
  ["backend.branch", /branch: main/],
  ["OAuth base URL", /base_url: https:\/\/admin\.well-car\.ru/],
  ["OAuth endpoint", /auth_endpoint: oauth\/auth/],
  ["media folder", /media_folder: public\/images\/hero/],
  ["public folder", /public_folder: \/images\/hero/],
  ["WebP processing", /default: webp/],
  ["validator title limit", /\^\.\{5,120\}\$/],
  ["validator description limit", /\^\.\{20,300\}\$/],
  ["validator alt limit", /\^\.\{5,160\}\$/],
  ["per-file image limit", /max_file_size: 5242880/],
];

for (const [label, pattern] of required) {
  if (!pattern.test(config)) throw new Error(`Missing ${label}`);
}

const files = [
  ["Аккумуляторы", "content/hero/banner.json", "batteries"],
  ["Стеклоочистители", "content/hero/wiper-blades.json", "wiper_blades"],
  ["Моторные масла", "content/hero/bulk-motor-oil.json", "motor_oil"],
  ["Стеклоомывающая жидкость", "content/hero/winter-fluid.json", "winter_fluid"],
];

for (const [label, file, name] of files) {
  if (!config.includes(`label: ${label}`) || !config.includes(`file: ${file}`) || !config.includes(`name: ${name}`)) {
    throw new Error(`Missing fixed entry ${label}`);
  }
}

for (const field of ["title", "description", "imageAlt", "desktopImage", "mobileImage"]) {
  if ((config.match(new RegExp(`name: ${field}`, "g")) ?? []).length !== 1) {
    throw new Error(`Expected one shared definition for ${field}`);
  }
}

if ((config.match(/^\s+- file:/gm) ?? []).length !== 4) throw new Error("Expected four fixed files");
if ((config.match(/fields: \*banner_fields/g) ?? []).length !== 3) throw new Error("Expected shared fields on all four files");

if (/^\s+(create|delete):/m.test(config)) throw new Error("Unsupported create/delete option found");
if (/local_backend|git-gateway|config\.github-poc|hero_poc|poc\//.test(config)) {
  throw new Error("PoC or local-backend configuration remains");
}
if (/client_secret|private\/config|BEGIN .*PRIVATE KEY|ghp_[A-Za-z0-9]/i.test(config)) {
  throw new Error("Secret-like content found in CMS config");
}

console.log(`CMS config checks passed: ${configPath}`);
