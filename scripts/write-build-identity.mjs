import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { CONTENT_VALIDATOR_VERSION } from "./content-schema.mjs";

const root = resolve(import.meta.dirname, "..");

function git(args, cwd = root) {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

function repositoryIdentity(cwd) {
  const commitSha = git(["rev-parse", "HEAD"], cwd);
  const dirty = Boolean(git(["status", "--porcelain", "--untracked-files=all"], cwd));
  return {
    commitSha: dirty ? null : commitSha,
    state: dirty ? "uncommitted" : commitSha ? "clean" : "unknown",
  };
}

function verifiedRepositoryIdentity(cwd, declaredShaEnv) {
  const declaredSha = process.env[declaredShaEnv];
  if (!declaredSha) return repositoryIdentity(cwd);
  if (process.env.GITHUB_ACTIONS !== "true") throw new Error(`${declaredShaEnv} is reserved for GitHub Actions provenance`);
  if (!/^[0-9a-f]{40}$/.test(declaredSha)) throw new Error(`${declaredShaEnv} must be a 40-character lowercase Git SHA`);
  const actualSha = git(["rev-parse", "HEAD"], cwd);
  if (actualSha !== declaredSha) throw new Error(`${declaredShaEnv} does not match the checked out repository`);
  if (git(["status", "--porcelain", "--untracked-files=all"], cwd)) throw new Error(`${declaredShaEnv} checkout is not clean`);
  return { commitSha: declaredSha, state: "clean-at-checkout" };
}

const source = verifiedRepositoryIdentity(root, "SOURCE_COMMIT_SHA");
const contentRoot = process.env.CONTENT_SOURCE_ROOT ?? resolve(root, "..", "wellcar-content-poc");
const content = verifiedRepositoryIdentity(contentRoot, "CONTENT_COMMIT_SHA");
const sourceState = process.env.SOURCE_STATE ?? source.state;
const verifiedBuild = process.env.GITHUB_ACTIONS === "true" && sourceState === "clean-at-checkout-plus-validated-generated-content";

const identity = {
  formatVersion: 1,
  validatorVersion: CONTENT_VALIDATOR_VERSION,
  sourceCommitSha: source.commitSha,
  sourceState,
  contentCommitSha: process.env.CONTENT_COMMIT_SHA ?? content.commitSha,
  contentState: content.state,
  buildTimestamp: new Date().toISOString(),
  provenance: verifiedBuild && source.commitSha && (content.commitSha || process.env.CONTENT_COMMIT_SHA) ? "verified" : "local-uncommitted-or-fixture",
};

await writeFile(resolve(root, "public", "wellcar-build.json"), `${JSON.stringify(identity, null, 2)}\n`, "utf8");
console.log(JSON.stringify(identity, null, 2));
