# CMS Admin Publication

## Artifact

The reproducible source is `cms-admin/`. It is outside `public/`, so the
Next.js static export does not include or publish the CMS admin.

The static admin files are copied to:

```text
/home/c/cyntaxl9/admin.well-car.ru/public_html/admin/
```

The existing OAuth runtime is separate:

```text
/home/c/cyntaxl9/admin.well-car.ru/public_html/oauth/
/home/c/cyntaxl9/admin.well-car.ru/private/config.php
/home/c/cyntaxl9/admin.well-car.ru/private/vendor/
```

Do not copy, replace, or commit the OAuth runtime, private config, Composer
vendor directory, GitHub client secret, allowlist, or session state as part of
an admin UI publication.

## Local Checks

Run the configuration contract test before staging:

```bash
node scripts/test-cms-admin-config.mjs
```

Run the local manifest and switch/restore tests as well:

```bash
npm run cms:manifest:test
npm run cms:switch:test
```

The test checks the GitHub backend, OAuth endpoint, repository-relative media
paths, WebP processing, validator-aligned field limits, four fixed file entries, absence of
PoC/local-backend settings, and absence of secret-like values.

The committed `cms-admin/admin-manifest.sha256` is the source artifact
contract. `cms:admin:stage` verifies every source and staged file against that
manifest and fails on a missing, extra, or changed file. It writes a second
manifest for the staged directory only after both checks pass.

The installed Decap source used for the vendored bundle is `decap-cms@3.19.0`.
The configuration intentionally uses only options already present in the
working production configuration and the installed Decap 3.19.0 flow. In
particular, `delete: false` is a supported Decap 3.19.0 collection option and is
required here to prevent deletion. `create` is not configured because this is a
fixed `files` collection; Decap supports `create` only for folder collections.
The hero media contract keeps `media_folder: public/images/hero` for repository
uploads and uses the repository-relative `public_folder: images/hero` for
stored media values.

The vendored `decap-cms.js` is a code-split bundle. Its runtime requests the
matching `*.cms.js` chunks and WebAssembly modules on demand, including while
processing uploaded images. Keep every file from the exact Decap 3.19.0
distribution in `cms-admin/admin/` and in `admin-manifest.sha256`; copying only
the entry bundle (or only chunks with another suffix) causes `ChunkLoadError`
and can make image processing fall back to the original upload. The parallel
`*.decap-cms.js` assets are retained as part of the current vendored artifact,
but they do not replace the runtime-requested `*.cms.js` chunks.

The `slug` settings normalize media upload filenames to ASCII, strip accents,
and replace disallowed characters with `-`. For example, `640х360.webp` (with
Cyrillic U+0445) becomes `640-360.webp`. Normalization can make distinct source
names collide, so verify the final name and resolve collisions in the CMS before
saving content; these settings do not make a filename collision safe by
themselves.

## Staging and Publication

1. Run the local configuration test.
2. Build a temporary staging directory containing only `cms-admin/admin/`.
3. Verify that staging contains no `oauth/`, `private/`, `.env`, key, token, or
   content repository files.
4. Record a recursive SHA-256 manifest for the staging files.
5. On Beget, back up the current `public_html/admin/` directory outside the
   public root under `/home/c/cyntaxl9/admin.well-car.ru/.cms-admin-backups/`
   with a timestamped identifier. Place temporary staged releases under
   `/home/c/cyntaxl9/admin.well-car.ru/.cms-admin-staging/`.
6. Copy the staged admin directory to a temporary sibling directory on the
   admin host.
7. Verify `index.html`, `config.yml`, `cms.css`, `decap-cms.js`, and the staged
   manifest before activation.
8. Run `scripts/cms-admin-switch.sh` on the admin host with the exact target
   `/home/c/cyntaxl9/admin.well-car.ru/public_html/admin`, a staged directory
   under `.cms-admin-staging/`, and a new backup path under
   `.cms-admin-backups/`. The script validates canonical paths, parent
   symlinks, non-overlap, and a shared filesystem before any move. It first
   moves the current directory to backup, then moves staging into `/admin/`;
   if the second move fails, it automatically moves the backup back to
   `/admin/`.
9. Check `/admin/`, `/admin/config.yml`, `/oauth/auth`, and `/oauth/callback`
   without changing OAuth settings.
10. Keep the previous admin directory until authenticated Decap verification
    succeeds.

The two moves are individually filesystem-atomic only when the paths share a
filesystem; the sequence is not a crash-atomic transaction. The switch script
handles the expected second-move failure, but a process or host failure between
the moves can still require manual recovery.

This is a manual publication procedure. It must not be added as a CI/CD
workflow and it does not invoke the main-site Beget deploy script.

## Rollback

If the admin UI fails after a successful switch, restore the previous `admin/`
directory from the retained backup using the same switch script with a prepared
rollback staging directory. If the second move fails, the script restores the
currently active admin directory automatically. Do not roll back `/oauth/`
unless the OAuth runtime itself was explicitly changed, which is outside this
phase.

After rollback, verify the existing OAuth redirect, allowlist behavior, and
GitHub backend configuration. Keep the failed artifact and its manifest for
diagnosis, but do not expose it under `/admin/`.
