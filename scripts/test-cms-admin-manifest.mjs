import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { readAdminManifest, verifyAdminManifest } from "./cms-admin-manifest.mjs";

const root = await mkdtemp(join(tmpdir(), "wellcar-cms-manifest-"));
const repositoryRoot = resolve(import.meta.dirname, "..");
const sourceArtifact = join(repositoryRoot, "cms-admin", "admin");
const sourceManifest = join(repositoryRoot, "cms-admin", "admin-manifest.sha256");
try {
  const expected = await readAdminManifest(sourceManifest);
  await verifyCopy(expected, "valid artifact");
  await verifyCopy(expected, "tampered artifact", async (artifact) => {
    await writeFile(join(artifact, "config.yml"), "tampered");
  }, "hash mismatch");
  await verifyCopy(expected, "extra-file artifact", async (artifact) => {
    await writeFile(join(artifact, "extra.js"), "extra");
  }, "file set differs");
  await verifyCopy(expected, "missing-file artifact", async (artifact) => {
    await rm(join(artifact, "index.html"));
  }, "file set differs");
  console.log("CMS manifest checks passed, including negative cases");
} finally {
  await rm(root, { recursive: true, force: true });
}

async function verifyCopy(expected, label, mutate, expectedError) {
  const artifact = join(root, label.replaceAll(" ", "-"));
  await cp(sourceArtifact, artifact, { recursive: true });
  if (mutate) {
    await mutate(artifact);
    await assertRejects(() => verifyAdminManifest(artifact, expected, label), expectedError);
  } else {
    await verifyAdminManifest(artifact, expected, label);
  }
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
