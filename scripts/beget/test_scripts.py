import hashlib
import os
import shutil
import subprocess
import tempfile
import textwrap
import unittest
from pathlib import Path


ROOT = Path(__file__).parents[2]
REMOTE = ROOT / "scripts/beget/remote-release.sh"
DEPLOY = ROOT / "scripts/beget/deploy.sh"
ROLLBACK = ROOT / "scripts/beget/rollback.sh"


class BegetScriptTests(unittest.TestCase):
    def setUp(self):
        self.home = Path(tempfile.mkdtemp(prefix="wellcar-home-", dir=ROOT.parent))
        self.web_root = Path("/home") / Path.home().name / "well-car.ru" / "public_html"
        self.owns_web_root = False
        if self.web_root.parent.exists():
            shutil.rmtree(self.home, ignore_errors=True)
            self.skipTest(f"test path already exists: {self.web_root.parent}")
        self.web_root.mkdir(parents=True, exist_ok=True)
        self.owns_web_root = True
        self.script_env = dict(os.environ, HOME=str(self.home))

    def tearDown(self):
        shutil.rmtree(self.home, ignore_errors=True)
        if self.owns_web_root:
            shutil.rmtree(self.web_root.parent, ignore_errors=True)
        integration_web_root = getattr(self, "integration_web_root", None)
        if integration_web_root is not None:
            shutil.rmtree(integration_web_root.parent.parent, ignore_errors=True)

    def run_remote(self, action, release_id="", commit_sha="a" * 40, env=None):
        args = [str(REMOTE), str(self.web_root), str(self.home / ".wellcar"), action]
        if release_id:
            args.extend([release_id, commit_sha])
        return subprocess.run(["bash", *args], env=env or self.script_env, capture_output=True, text=True)

    def run_remote_identity(self, action, release_id, source_sha, content_sha="none", expected_id="", expected_sha="", expected_content_sha="", env=None):
        args = [
            str(REMOTE), str(self.web_root), str(self.home / ".wellcar"), action,
            release_id, source_sha, expected_id, expected_sha, source_sha, content_sha, expected_content_sha,
        ]
        return subprocess.run(["bash", *args], env=env or self.script_env, capture_output=True, text=True)

    def prepare_release(self, release_id, content="new", commit_sha=None):
        commit_sha = commit_sha or hashlib.sha1(release_id.encode()).hexdigest()
        stage = self.home / ".wellcar" / "releases" / release_id
        stage.mkdir(parents=True)
        (stage / "index.html").write_text(content)
        (stage / "_next/static").mkdir(parents=True)
        (stage / "_next/static/chunk.js").write_text("resource-" + content)
        (stage / "robots.txt").write_text("User-agent: *")
        lines = []
        for path in sorted(stage.rglob("*")):
            if path.is_file():
                relative = "./" + path.relative_to(stage).as_posix()
                lines.append(hashlib.sha256(path.read_bytes()).hexdigest() + "  " + relative)
        (stage / ".wellcar-manifest.sha256").write_text("\n".join(lines) + "\n")
        return commit_sha

    def activate(self, release_id="release-1", content="new", env=None):
        sha = self.prepare_release(release_id, content)
        result = self.run_remote("activate", release_id, sha, env)
        self.assertEqual(result.returncode, 0, result.stderr)
        return sha

    def test_successful_publication_and_rollback(self):
        (self.web_root / "index.html").write_text("old")
        (self.web_root / ".wellcar-manifest.sha256").write_text("old-manifest\n")
        self.activate()
        self.assertEqual((self.web_root / "index.html").read_text(), "new")
        self.assertNotEqual((self.web_root / ".wellcar-manifest.sha256").read_text(), "old-manifest\n")
        rollback = subprocess.run(
            ["bash", str(REMOTE), str(self.web_root), str(self.home / ".wellcar"), "rollback", "release-1"],
            env=self.script_env,
            capture_output=True,
            text=True,
        )
        self.assertEqual(rollback.returncode, 0, rollback.stderr)
        self.assertEqual((self.web_root / "index.html").read_text(), "old")
        self.assertEqual((self.web_root / ".wellcar-manifest.sha256").read_text(), "old-manifest\n")

    def test_staging_manifest_rejects_missing_or_corrupt_file(self):
        self.prepare_release("release-1")
        stage = self.home / ".wellcar/releases/release-1"
        (stage / "_next.js").write_text("tampered")
        result = self.run_remote("activate", "release-1", "a" * 40)
        self.assertNotEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("staging contains", result.stderr.lower())

    def test_reusing_deploy_id_is_rejected(self):
        self.run_remote("prepare", "release-1", "a" * 40)
        result = self.run_remote("prepare", "release-1", "a" * 40)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("already exists", result.stderr)

    def test_release_identity_supports_duplicate_check_and_metadata(self):
        source_sha = "a" * 40
        content_sha = "b" * 40
        self.prepare_release("release-1")
        result = self.run_remote_identity("activate", "release-1", source_sha, content_sha)
        self.assertEqual(result.returncode, 0, result.stderr)
        active = (self.home / ".wellcar/active-release").read_text()
        self.assertIn(f"source_commit_sha={source_sha}", active)
        self.assertIn(f"content_commit_sha={content_sha}", active)

        duplicate = subprocess.run(
            ["bash", str(REMOTE), str(self.web_root), str(self.home / ".wellcar"), "check", source_sha, content_sha],
            env=self.script_env,
            capture_output=True,
            text=True,
        )
        self.assertEqual(duplicate.returncode, 10)
        self.assertIn("already_published=true", duplicate.stdout)

    def test_stale_publish_cannot_replace_newer_active_release(self):
        first_source = "a" * 40
        first_content = "b" * 40
        self.prepare_release("release-1")
        result = self.run_remote_identity("activate", "release-1", first_source, first_content)
        self.assertEqual(result.returncode, 0, result.stderr)

        self.prepare_release("release-2", "newer")
        result = self.run_remote_identity("activate", "release-2", "c" * 40, "d" * 40, "release-1", first_source, first_content)
        self.assertEqual(result.returncode, 0, result.stderr)

        self.prepare_release("release-3", "stale")
        stale = self.run_remote_identity("activate", "release-3", "e" * 40, "f" * 40, "release-1", first_source, first_content)
        self.assertNotEqual(stale.returncode, 0)
        self.assertIn("stale publish", stale.stderr)
        self.assertEqual((self.web_root / "index.html").read_text(), "newer")

    def test_old_release_metadata_defaults_to_no_content_sha(self):
        state = self.home / ".wellcar"
        state.mkdir(parents=True)
        (state / "active-release").write_text("deploy_id=old\ncommit_sha=a" + "a" * 39 + "\n")
        result = subprocess.run(
            ["bash", str(REMOTE), str(self.web_root), str(state), "check", "a" * 40, "none"],
            env=self.script_env,
            capture_output=True,
            text=True,
        )
        self.assertEqual(result.returncode, 10)
        self.assertIn("active_content_commit_sha=none", result.stdout)

    def test_partial_publish_restores_backup(self):
        (self.web_root / "index.html").write_text("old")
        self.prepare_release("release-1")
        counter = self.home / "rsync-count"
        bin_dir = self.home / "bin"
        bin_dir.mkdir()
        real_rsync = shutil.which("rsync")
        (bin_dir / "rsync").write_text(textwrap.dedent(f"""\
            #!/usr/bin/env bash
            destination="${{@: -1}}"
            [[ "$destination" == */public_html/ ]] && exit 23
            exec {real_rsync} "$@"
        """))
        (bin_dir / "rsync").chmod(0o755)
        env = dict(self.script_env, PATH=f"{bin_dir}:{os.environ['PATH']}", RSYNC_COUNT=str(counter))
        result = self.run_remote("activate", "release-1", "a" * 40, env)
        self.assertNotEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual((self.web_root / "index.html").read_text(), "old")

    def test_metadata_failure_restores_backup_before_active_release_update(self):
        (self.web_root / "index.html").write_text("old")
        self.prepare_release("release-1")
        bin_dir = self.home / "bin"
        bin_dir.mkdir()
        real_mv = shutil.which("mv")
        counter = self.home / "mv-count"
        (bin_dir / "mv").write_text(textwrap.dedent(f"""\
            #!/usr/bin/env bash
            count=0
            [[ -f {str(counter)!r} ]] && count=$(< {str(counter)!r})
            count=$((count + 1))
            printf '%s' "$count" > {str(counter)!r}
            if [[ "$count" -eq 1 ]]; then exit 23; fi
            exec {real_mv!r} "$@"
        """))
        (bin_dir / "mv").chmod(0o755)
        env = dict(self.script_env, PATH=f"{bin_dir}:{os.environ['PATH']}")
        result = self.run_remote("activate", "release-1", "a" * 40, env)
        self.assertNotEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual((self.web_root / "index.html").read_text(), "old")
        self.assertFalse((self.home / ".wellcar/active-release").exists())

    def test_failed_rollback_is_reported(self):
        self.activate()
        shutil.rmtree(self.home / ".wellcar/backups/release-1")
        result = subprocess.run(
            ["bash", str(REMOTE), str(self.web_root), str(self.home / ".wellcar"), "rollback", "release-1"],
            env=self.script_env,
            capture_output=True,
            text=True,
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("backup not found", result.stderr)

    def test_lock_blocks_concurrent_publish_and_rollback(self):
        self.prepare_release("release-1")
        lock_path = self.home / ".wellcar/deploy.lock"
        lock_path.parent.mkdir(parents=True, exist_ok=True)
        holder = subprocess.Popen(["flock", "-n", str(lock_path), "sleep", "2"])
        try:
            result = self.run_remote("activate", "release-1", "a" * 40)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("another production deployment", result.stderr)
        finally:
            holder.wait()

    def test_service_files_are_preserved(self):
        (self.web_root / "index.html").write_text("old")
        (self.web_root / ".htaccess").write_text("beget")
        (self.web_root / ".well-known").mkdir(exist_ok=True)
        (self.web_root / ".well-known/acme.txt").write_text("acme")
        self.activate()
        self.assertEqual((self.web_root / ".htaccess").read_text(), "beget")
        self.assertEqual((self.web_root / ".well-known/acme.txt").read_text(), "acme")

    def test_previous_next_resources_are_retained(self):
        old_resource = self.web_root / "_next/static/old.js"
        old_resource.parent.mkdir(parents=True)
        old_resource.write_text("old resource")
        self.activate()
        self.assertTrue(old_resource.exists())

    def test_publication_order_is_resources_then_documents(self):
        (self.web_root / "index.html").write_text("old")
        self.prepare_release("release-1")
        log = self.home / "rsync.log"
        bin_dir = self.home / "bin"
        bin_dir.mkdir()
        real_rsync = shutil.which("rsync")
        (bin_dir / "rsync").write_text(textwrap.dedent(f"""\
            #!/usr/bin/env bash
            printf '%s\\n' "$*" >> "$RSYNC_LOG"
            exec {real_rsync} "$@"
        """))
        (bin_dir / "rsync").chmod(0o755)
        env = dict(self.script_env, PATH=f"{bin_dir}:{os.environ['PATH']}", RSYNC_LOG=str(log))
        result = self.run_remote("activate", "release-1", "a" * 40, env)
        self.assertEqual(result.returncode, 0, result.stderr)
        calls = log.read_text().splitlines()
        self.assertGreaterEqual(len(calls), 4)
        self.assertIn("--files-from=", calls[2])

    def test_backup_retention_is_limited(self):
        (self.web_root / "index.html").write_text("old")
        for number in range(1, 7):
            self.activate(f"release-{number}", str(number))
        backups = [path for path in (self.home / ".wellcar/backups").glob("release-*") if path.is_dir()]
        self.assertLessEqual(len(backups), 5)

    def test_shell_metacharacters_and_bad_paths_are_rejected(self):
        env = dict(self.script_env, BEGET_HOST="host;touch /tmp/pwned", BEGET_USER="user", BEGET_WEB_ROOT="/home/user/well-car.ru/public_html", COMMIT_SHA="a" * 40)
        result = subprocess.run(["bash", str(DEPLOY), "/missing"], env=env, capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Invalid BEGET_HOST", result.stderr)

        result = subprocess.run(["bash", str(REMOTE), "/home/user/well-car.ru/public_html;touch /tmp/pwned", str(self.home / ".wellcar"), "preflight"], env=self.script_env, capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)

    def test_rollback_refuses_changed_active_release(self):
        (self.web_root / "index.html").write_text("old")
        self.activate("release-1")
        self.prepare_release("release-2", "newer")
        sha = "b" * 40
        result = self.run_remote("activate", "release-2", sha)
        self.assertEqual(result.returncode, 0, result.stderr)
        rollback = subprocess.run(
            ["bash", str(REMOTE), str(self.web_root), str(self.home / ".wellcar"), "rollback", "release-1", "", "release-1", "a" * 40],
            env=self.script_env,
            capture_output=True,
            text=True,
        )
        self.assertNotEqual(rollback.returncode, 0)
        self.assertIn("active release changed", rollback.stderr)

    def test_workflow_guards_automatic_rollback_and_stale_commits(self):
        workflow = (ROOT / ".github/workflows/ci.yml").read_text()
        self.assertIn("steps.publish.outputs.published == 'true'", workflow)
        self.assertIn("steps.smoke.outcome == 'failure'", workflow)
        self.assertIn("steps.auto_rollback.outcome == 'success'", workflow)
        self.assertIn("git ls-remote origin refs/heads/main", workflow)
        self.assertIn("DEPLOY_ID: run-${{ github.run_id }}-${{ github.run_attempt }}", workflow)
        self.assertIn("CONTENT_COMMIT_SHA", workflow)
        self.assertIn("content-ingestion-production", workflow)
        self.assertIn("approved_content_sha", workflow)
        self.assertIn("Skipped already-published", workflow)
        self.assertIn('echo "published=false" >> "$GITHUB_OUTPUT"', workflow)

    def test_workflow_preserves_and_validates_hidden_manifest(self):
        workflow = (ROOT / ".github/workflows/ci.yml").read_text()
        self.assertIn("include-hidden-files: true", workflow)
        self.assertIn("path: out/", workflow)
        self.assertIn("test -f out/.wellcar-manifest.sha256", workflow)
        self.assertIn("sha256sum -c .wellcar-manifest.sha256", workflow)
        self.assertIn("! -name '.wellcar-manifest.sha256'", workflow)

    def test_workflow_uses_default_ssh_key_and_validates_host_configuration(self):
        workflow = (ROOT / ".github/workflows/ci.yml").read_text()
        self.assertNotIn("SSH_KEY: ~/.ssh/wellcar-beget", workflow)
        self.assertIn("test -f ~/.ssh/wellcar-beget", workflow)
        self.assertIn("ssh-keygen -y -f ~/.ssh/wellcar-beget >/dev/null", workflow)
        self.assertIn("test -f ~/.ssh/known_hosts", workflow)
        self.assertIn('ssh-keygen -F "$BEGET_HOST" -f ~/.ssh/known_hosts', workflow)

    def test_workflow_environment_matches_deploy_and_rollback_contract(self):
        workflow = (ROOT / ".github/workflows/ci.yml").read_text()
        self.assertIn('bash scripts/beget/deploy.sh out', workflow)
        self.assertIn('bash scripts/beget/rollback.sh "$BACKUP_ID" "$EXPECTED_ACTIVE_ID" "$EXPECTED_ACTIVE_SHA" "$EXPECTED_ACTIVE_CONTENT_SHA"', workflow)
        self.assertIn('DEPLOY_ID: run-${{ github.run_id }}-${{ github.run_attempt }}', workflow)
        self.assertIn('COMMIT_SHA: ${{ github.sha }}', workflow)
        self.assertIn('BACKUP_ID: ${{ steps.publish.outputs.backup_id }}', workflow)
        self.assertIn('EXPECTED_ACTIVE_ID: ${{ steps.publish.outputs.backup_id }}', workflow)
        self.assertIn('EXPECTED_ACTIVE_SHA: ${{ github.sha }}', workflow)
        self.assertIn('EXPECTED_ACTIVE_CONTENT_SHA: ${{ needs.cms-freshness.outputs.content_sha || \'none\' }}', workflow)

    def test_cms_mode_matrix_preserves_baseline_and_enables_automatic_main_runs(self):
        workflow = (ROOT / ".github/workflows/ci.yml").read_text()
        self.assertIn("default: baseline", workflow)
        self.assertIn("github.event_name == 'workflow_dispatch' && inputs.cms_mode == 'cms'", workflow)
        self.assertIn('github.event_name == \'push\'', workflow)
        self.assertIn('github.event_name == \'schedule\'', workflow)
        self.assertIn("github.ref == 'refs/heads/main'", workflow)
        self.assertIn("persist-credentials: false", workflow)
        self.assertIn("cron: '3,13,23,33,43,53 * * * *'", workflow)
        self.assertIn("publish_required", workflow)
        self.assertIn("curl --fail --silent --show-error https://well-car.ru/wellcar-build.json", workflow)
        self.assertIn("invalid production build metadata", workflow)
        self.assertIn('metadata.get("contentState") == "baseline"', workflow)
        self.assertIn("Mark baseline recovery for the next CMS poll", workflow)
        self.assertIn('contentState: "baseline"', workflow)
        self.assertIn("Verify CMS source and content are still current", workflow)
        self.assertIn("needs.cms-checks.outputs.publish_required == 'true'", workflow)
        self.assertIn("cancel-in-progress: false", workflow)

    def test_github_actions_environment_deploy_and_rollback_integration(self):
        key_path = self.home / ".ssh/wellcar-beget"
        key_path.parent.mkdir(mode=0o700)
        subprocess.run(
            ["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", str(key_path)],
            check=True,
            capture_output=True,
            text=True,
        )

        remote_base = Path("/home") / Path.home().name / f"wellcar-ci-test-{os.getpid()}"
        self.integration_web_root = remote_base / "well-car.ru" / "public_html"
        self.integration_web_root.mkdir(parents=True)
        artifact = self.home / "out"
        artifact.mkdir()
        (self.integration_web_root / "index.html").write_text("old")
        (artifact / "index.html").write_text("new")
        (artifact / "robots.txt").write_text("User-agent: *")
        manifest = []
        for path in sorted(artifact.iterdir()):
            manifest.append(f"{hashlib.sha256(path.read_bytes()).hexdigest()}  ./{path.name}")
        (artifact / ".wellcar-manifest.sha256").write_text("\n".join(manifest) + "\n")

        bin_dir = self.home / "bin"
        bin_dir.mkdir()
        log = self.home / "mock-ssh.log"
        real_rsync = shutil.which("rsync")
        self.assertIsNotNone(real_rsync)
        (bin_dir / "ssh").write_text(textwrap.dedent(f"""\
            #!/usr/bin/env bash
            set -Eeuo pipefail
            printf 'ssh' >> {str(log)!r}
            printf ' %q' "$@" >> {str(log)!r}
            printf '\\n' >> {str(log)!r}
            args=("$@")
            for index in "${{!args[@]}}"; do
              if [[ "${{args[index]}}" == bash ]]; then
                remote_home="${{args[index+4]%/.wellcar}}"
                HOME="$remote_home" exec "${{args[index]}}" "${{args[@]:index+1}}"
              fi
            done
            exit 2
        """))
        (bin_dir / "rsync").write_text(textwrap.dedent(f"""\
            #!/usr/bin/env bash
            set -Eeuo pipefail
            args=("$@")
            destination_index=$((${{#args[@]}} - 1))
            destination="${{args[destination_index]}}"
            args[destination_index]="${{destination#*:}}"
            printf 'rsync' >> {str(log)!r}
            printf ' %q' "${{args[@]}}" >> {str(log)!r}
            printf '\\n' >> {str(log)!r}
            exec {real_rsync!r} "${{args[@]}}"
        """))
        (bin_dir / "ssh").chmod(0o755)
        (bin_dir / "rsync").chmod(0o755)

        env = dict(self.script_env, PATH=f"{bin_dir}:{os.environ['PATH']}")
        env.pop("SSH_KEY", None)
        env.update(
            BEGET_HOST="beget.example",
            BEGET_USER=self.integration_web_root.parts[2],
            BEGET_WEB_ROOT=str(self.integration_web_root),
            DEPLOY_ID="run-123-1",
            COMMIT_SHA="c" * 40,
        )
        tilde_env = dict(env, SSH_KEY="~/.ssh/wellcar-beget")
        tilde_result = subprocess.run(
            ["bash", str(DEPLOY), str(artifact)],
            env=tilde_env,
            capture_output=True,
            text=True,
        )
        self.assertNotEqual(tilde_result.returncode, 0)
        self.assertIn("SSH key file not found", tilde_result.stderr)

        deploy = subprocess.run(
            ["bash", str(DEPLOY), str(artifact)],
            env=env,
            capture_output=True,
            text=True,
        )
        self.assertEqual(deploy.returncode, 0, deploy.stdout + deploy.stderr)
        self.assertEqual((self.integration_web_root / "index.html").read_text(), "new")

        rollback_env = dict(env)
        rollback_env.pop("DEPLOY_ID", None)
        rollback_env.pop("COMMIT_SHA", None)
        rollback = subprocess.run(
            ["bash", str(ROLLBACK), "run-123-1", "run-123-1", "c" * 40],
            env=rollback_env,
            capture_output=True,
            text=True,
        )
        self.assertEqual(rollback.returncode, 0, rollback.stdout + rollback.stderr)
        self.assertEqual((self.integration_web_root / "index.html").read_text(), "old")
        log_text = log.read_text()
        self.assertIn(str(key_path), log_text)
        self.assertNotIn("~/.ssh/wellcar-beget", log_text)
        self.assertIn("beget.example", log_text)
        self.assertIn(str(remote_base / ".wellcar"), log_text)
        self.assertIn("run-123-1", log_text)
        self.assertIn("c" * 40, log_text)


if __name__ == "__main__":
    unittest.main(verbosity=2)
