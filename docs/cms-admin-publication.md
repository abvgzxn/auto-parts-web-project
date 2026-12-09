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
npm run cms:media:test
```

Run the local manifest and switch/restore tests as well:

```bash
npm run cms:manifest:test
npm run cms:admin:stage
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

### Runtime assets and image processing

`index.html` loads `decap-cms.js`. In Decap 3.19.0 this entry bundle requests
`*.decap-cms.js` chunks, not `*.cms.js`. `cms.js` is a separate legacy entry
whose chunks use the `*.cms.js` suffix. Keep the chunks matching the entry point
actually referenced by `index.html`; adding the other chunk family does not fix
the deployed runtime. The production artifact already contains the
`*.decap-cms.js` files and both WebP encoder WASM modules. The browser regression
serves the exact production entry, verifies its SHA-256, and deliberately makes
the unrelated `*.cms.js` family unavailable.

Image fields and the standalone shared media library use different processing
contexts. When an image is uploaded from a desktop/mobile widget, Decap passes
that field's `media_processing`: desktop produces 1100×900 and mobile 640×360.
When uploaded from the top-level shared media library there is no field
context, so Decap uses only root `media_processing`. The root config selects
WebP and quality but defines no dimensions; the shared library therefore
preserves the uploaded image's dimensions. Choose the appropriate banner field
when a resized banner asset is needed.

The production admin host currently serves the WebP WASM files without a
`Content-Type` header. The encoder's `WebAssembly.instantiateStreaming` attempt
then warns and falls back to ArrayBuffer instantiation; the browser regression
reproduces this header behavior and verifies that the output is still processed
WebP rather than the original upload. Serving these files as
`application/wasm` avoids the warning and streaming fallback, but changing the
production host is a separate operational change.

### Filename guidance and limits

Use a unique basename made from Latin letters, digits, and hyphens, and upload
desktop/mobile assets through their corresponding fields. The `slug` settings
are supported Decap normalization, not an allowlist or validator: they lowercase
names, remove supported diacritics, and replace unsupported characters with
hyphens. Decap 3.19.0 has no stock config option for rejecting a filename before
upload or for enforcing the validator's basename length/first-character regex.
The image widget schema has no filename-pattern option. Hints in `config.yml`
guide editors but do not enforce the rule; the trusted validator remains the
final check.

The normalized basename is what matters to the validator. Examples verified
against the Decap 3.19.0 upload flow and the validator predicate include:

| Source filename | Decap processed filename | Validator |
| --- | --- | --- |
| `640х360.png` (Cyrillic U+0445) | `640-360.webp` | accepted |
| `résumé.png` | `resume.webp` | accepted |
| `wide banner 01.png` | `wide-banner-01.webp` | accepted |
| `wide@banner!.png` | `wide-banner-.webp` | accepted |
| `é.png` (combining accent) | `e-.webp` | accepted |
| `Картинка.png` | `.png.webp` | rejected (leading dot) |
| `_lead.png` | `_lead.webp` | rejected (first character) |
| `~lead.png` | `~lead.webp` | rejected (`~` is outside validator set) |
| 128 ASCII stem characters + `.png` | 128 stem characters + `.webp` | accepted |
| 129 ASCII stem characters + `.png` | 129 stem characters + `.webp` | rejected (too long) |

Some names that are syntactically accepted are still poor editorial names:
combining accents may leave a replacement hyphen, while fully Cyrillic names
may lose the entire stem. Inspect the final filename before saving; do not assume
ASCII mode transcribes Cyrillic.

Normalization is many-to-one: for example, `640х360.png` and `640-360.png`
both become `640-360.webp`. For Git-backed media, Decap checks the currently
loaded media list and asks for confirmation if the resulting name already
exists. Confirming replacement deletes the old media before the new upload is
persisted. An upload failure after deletion can leave the old asset missing;
concurrent or stale listings can also defeat the collision check. Prefer unique
names and cancel a replacement prompt unless replacement is intentional. The
test-repo backend can verify that distinct source names normalize alike, but it
cannot verify the real GitHub backend's delete/upload transaction or persistence.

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
