import { createHash } from "node:crypto";
import { lstat, readFile, readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";

function normalizedRelative(root, path) {
  return relative(root, path).split(sep).join("/");
}

export async function readAdminManifest(path, prefix = "cms-admin/admin/") {
  const entries = new Map();
  const lines = (await readFile(path, "utf8")).split(/\r?\n/).filter(Boolean);
  for (const line of lines) {
    const match = /^(?<hash>[0-9a-f]{64})  (?<path>.+)$/.exec(line);
    if (!match || !match.groups.path.startsWith(prefix)) {
      throw new Error(`Invalid admin manifest entry: ${line}`);
    }
    const file = match.groups.path.slice(prefix.length);
    if (!file || file.includes("..") || file.startsWith("/")) {
      throw new Error(`Unsafe admin manifest path: ${file}`);
    }
    if (entries.has(file)) throw new Error(`Duplicate admin manifest path: ${file}`);
    entries.set(file, match.groups.hash);
  }
  if (!entries.size) throw new Error("Admin manifest is empty");
  return entries;
}

export async function listRegularFiles(root, directory = root) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    const info = await lstat(path);
    if (info.isSymbolicLink()) throw new Error(`Admin artifact contains a symlink: ${path}`);
    if (entry.isDirectory()) {
      files.push(...await listRegularFiles(root, path));
    } else if (entry.isFile()) {
      files.push(normalizedRelative(root, path));
    } else {
      throw new Error(`Admin artifact contains a special file: ${path}`);
    }
  }
  return files.sort();
}

export async function sha256(path) {
  return createHash("sha256").update(await readFile(path)).digest("hex");
}

export async function verifyAdminManifest(root, expected, label = root) {
  const actualFiles = await listRegularFiles(root);
  const expectedFiles = [...expected.keys()].sort();
  const missing = expectedFiles.filter((file) => !actualFiles.includes(file));
  const extra = actualFiles.filter((file) => !expected.has(file));
  if (missing.length || extra.length) {
    throw new Error(`${label} file set differs; missing=${missing.join(",") || "none"}; extra=${extra.join(",") || "none"}`);
  }
  const mismatches = [];
  for (const file of expectedFiles) {
    if (await sha256(join(root, file)) !== expected.get(file)) mismatches.push(file);
  }
  if (mismatches.length) throw new Error(`${label} hash mismatch: ${mismatches.join(",")}`);
}
