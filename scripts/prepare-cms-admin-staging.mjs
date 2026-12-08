import { cp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const source = resolve(root, "cms-admin/admin");
const staging = resolve(root, "staging/cms-admin/admin");

await rm(resolve(root, "staging/cms-admin"), { recursive: true, force: true });
await mkdir(staging, { recursive: true });

const files = await readdir(source);
if (files.some((file) => file === ".env" || file.includes("private") || file.includes("secret"))) {
  throw new Error("Refusing to stage a secret-like admin file");
}

for (const file of files) {
  await cp(resolve(source, file), resolve(staging, file), { recursive: true });
}

const stagedFiles = (await readdir(staging)).sort();
const manifest = [];
for (const file of stagedFiles) {
  const hash = createHash("sha256");
  await new Promise((resolvePromise, reject) => {
    const stream = createReadStream(resolve(staging, file));
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", resolvePromise);
  });
  manifest.push(`${hash.digest("hex")}  admin/${file}`);
}

await writeFile(resolve(root, "staging/cms-admin/SHA256SUMS"), `${manifest.join("\n")}\n`);
console.log(`Prepared ${resolve(root, "staging/cms-admin")}`);
