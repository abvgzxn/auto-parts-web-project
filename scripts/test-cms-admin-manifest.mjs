import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readAdminManifest, sha256, verifyAdminManifest } from "./cms-admin-manifest.mjs";

const root = await mkdtemp(join(tmpdir(), "wellcar-cms-manifest-"));
try {
  const artifact = join(root, "admin");
  await mkdir(artifact, { recursive: true });
  await writeFile(join(artifact, "config.yml"), "config");
  await writeFile(join(artifact, "index.html"), "index");
  const manifestPath = join(root, "admin-manifest.sha256");
  const configHash = await sha256(join(artifact, "config.yml"));
  const indexHash = await sha256(join(artifact, "index.html"));
  await writeFile(manifestPath, `${configHash}  cms-admin/admin/config.yml\n${indexHash}  cms-admin/admin/index.html\n`);
  const expected = await readAdminManifest(manifestPath);

  await verifyAdminManifest(artifact, expected, "valid artifact");
  await writeFile(join(artifact, "config.yml"), "tampered");
  await assertRejects(() => verifyAdminManifest(artifact, expected, "tampered artifact"), "hash mismatch");
  await writeFile(join(artifact, "config.yml"), "config");
  await writeFile(join(artifact, "extra.js"), "extra");
  await assertRejects(() => verifyAdminManifest(artifact, expected, "extra-file artifact"), "file set differs");
  await rm(join(artifact, "extra.js"));
  await rm(join(artifact, "index.html"));
  await assertRejects(() => verifyAdminManifest(artifact, expected, "missing-file artifact"), "file set differs");
  console.log("CMS manifest checks passed, including negative cases");
} finally {
  await rm(root, { recursive: true, force: true });
}

async function assertRejects(callback, expectedText) {
  try {
    await callback();
  } catch (error) {
    if (String(error.message).includes(expectedText)) return;
    throw new Error(`Unexpected error: ${error.message}`);
  }
  throw new Error(`Expected failure containing: ${expectedText}`);
}
