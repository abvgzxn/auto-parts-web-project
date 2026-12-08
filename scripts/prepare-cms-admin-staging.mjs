import { cp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { readAdminManifest, verifyAdminManifest } from "./cms-admin-manifest.mjs";

const root = resolve(import.meta.dirname, "..");
const source = resolve(root, "cms-admin/admin");
const staging = resolve(root, "staging/cms-admin/admin");
const manifestPath = resolve(root, "cms-admin/admin-manifest.sha256");
const expected = await readAdminManifest(manifestPath);

await rm(resolve(root, "staging/cms-admin"), { recursive: true, force: true });
await mkdir(staging, { recursive: true });

const files = await readdir(source);
if (files.some((file) => file === ".env" || file.includes("private") || file.includes("secret"))) {
  throw new Error("Refusing to stage a secret-like admin file");
}

for (const file of files) {
  await cp(resolve(source, file), resolve(staging, file), { recursive: true });
}

await verifyAdminManifest(source, expected, "cms-admin/admin");
await verifyAdminManifest(staging, expected, "staging/cms-admin/admin");
const manifest = [...expected.entries()]
  .sort(([left], [right]) => left.localeCompare(right))
  .map(([file, hash]) => `${hash}  admin/${file}`);

await writeFile(resolve(root, "staging/cms-admin/SHA256SUMS"), `${manifest.join("\n")}\n`);
console.log(`Prepared ${resolve(root, "staging/cms-admin")}`);
