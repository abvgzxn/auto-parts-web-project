# Beget deployment scripts

`deploy.sh` publishes an already-built `out/` directory containing
`.wellcar-manifest.sha256`. It does not build the project and it never uses the
personal SSH alias/key. CI downloads the checked artifact and calls this script
with a dedicated deploy key.

The remote state is stored in `$HOME/.wellcar`, outside
`/home/c/cyntaxl9/well-car.ru/public_html/`. Before each publish, the current
site is copied to a backup with a unique release ID. The manifest is verified
before publication. Resources are synced first, then HTML/XML/Next.js payloads;
old files are cleaned only after both phases. The final sync uses
`--delete-delay` only with an absolute, validated `public_html` root and keeps
`.well-known/`, `.htaccess`, `.user.ini`, and `php.ini`. No document-root
symlink is used or assumed.

## Release identity

`deploy.sh` keeps the existing `COMMIT_SHA` contract and accepts
`SOURCE_COMMIT_SHA` plus `CONTENT_COMMIT_SHA` for CMS releases. Active release
and backup metadata record both identities. Existing releases without a content
field are treated as `content_commit_sha=none`.

Before staging, the remote check holds the deployment lock and skips an
already-published source/content pair. The lock is checked again during
activation, so a concurrent release cannot be overwritten by a stale one. The
final GitHub content-ref check and activation are not one atomic operation: a
new commit can still land in the private repository during the small window
between the check and remote publication. The next controlled run will publish
that newer commit.

Keep five backups and five staged releases. A failed final sync attempts to
restore the just-created backup. `rollback.sh BACKUP_ID` restores a selected
backup while holding the same lock, so it cannot overlap a deployment. The
automatic CI rollback additionally supplies the expected active release and
source commit and, for CMS releases, content commit, preventing rollback over a
newer deployment. A failed publish before active metadata is updated restores
the backup before returning a failed status.

Local shell checks:

```bash
bash -n scripts/beget/deploy.sh scripts/beget/rollback.sh scripts/beget/remote-release.sh
python3 scripts/beget/test_scripts.py
```

CI runs the Python tests with `PYTHONDONTWRITEBYTECODE=1` so local bytecode
files are not added to the working tree.
