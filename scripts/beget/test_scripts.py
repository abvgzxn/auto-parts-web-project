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

    def run_remote(self, action, release_id="", commit_sha="a" * 40, env=None):
        args = [str(REMOTE), str(self.web_root), str(self.home / ".wellcar"), action]
        if release_id:
            args.extend([release_id, commit_sha])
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
        self.activate()
        self.assertEqual((self.web_root / "index.html").read_text(), "new")
        rollback = subprocess.run(
            ["bash", str(REMOTE), str(self.web_root), str(self.home / ".wellcar"), "rollback", "release-1"],
            env=self.script_env,
            capture_output=True,
            text=True,
        )
        self.assertEqual(rollback.returncode, 0, rollback.stderr)
        self.assertEqual((self.web_root / "index.html").read_text(), "old")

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

    def test_workflow_preserves_and_validates_hidden_manifest(self):
        workflow = (ROOT / ".github/workflows/ci.yml").read_text()
        self.assertIn("include-hidden-files: true", workflow)
        self.assertIn("path: out/", workflow)
        self.assertIn("test -f out/.wellcar-manifest.sha256", workflow)
        self.assertIn("sha256sum -c .wellcar-manifest.sha256", workflow)
        self.assertIn("! -name '.wellcar-manifest.sha256'", workflow)


if __name__ == "__main__":
    unittest.main(verbosity=2)
