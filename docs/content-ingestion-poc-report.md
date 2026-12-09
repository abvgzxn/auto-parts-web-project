# Local Content Ingestion PoC

> Historical note: this report records the original PoC state and results. Its
> `24 passed` test count and production `NO-GO` verdict predate strict
> four-banner validation and the controlled CMS publication work. The current
> contract and verification status are maintained in
> [CMS Migration: Four Hero Banners](cms-four-banners-migration.md).

## Verdict

**GO for a limited PoC workflow after the Environment secret and branch rule are
created. NO-GO for production CMS integration.**

The trusted validator, isolated asset copy, static builds, and full browser
checks work locally. The existing production workflow was not changed. Before
enabling a scheduled workflow, the ingestion commands should be wired into a
separate workflow branch and tested with a read-only checkout of the private
content repository.

## Structure

- `scripts/content-schema.mjs` contains the trusted banner schema and limits.
- `content/baseline/hero/banner.json` is the tracked production baseline.
- `scripts/prepare-content.mjs` selects baseline by default and requires a
  validated generated payload for explicit `WELLCAR_CONTENT_MODE=cms` builds.
- `scripts/ingest-content.mjs` validates the external payload, then replaces
  only `content/generated/hero/` and `public/images/hero/cms/` with paired
  backup/rollback handling.
- `scripts/test-content-ingestion.mjs` contains positive and negative fixtures.
- `scripts/write-build-identity.mjs` generates `public/wellcar-build.json`.
- `content/fixtures/` contains trusted local build fixtures.
- `src/lib/hero-slides.ts` imports all four generated banner files. Baseline
  mode supplies the tracked four-banner set; CMS mode requires the complete
  validated four-banner payload.

The generated CMS image namespace is isolated after validation. It cannot remove
project images outside `public/images/hero/cms/`. The JSON and image directories
are replaced with paired backups and restored together when the second rename
fails. This is not a single filesystem-atomic transaction: a process crash
between the two renames can expose an intermediate state. A future single
payload pointer or filesystem-level deployment boundary would be needed for
crash-atomic publication.

## Limits

- Exact fields: `title`, `description`, `desktopImage`, `mobileImage`, `imageAlt`.
- Text limits: title 5–120, description 20–300, alt text 5–160 characters.
- Control characters are rejected, while ordinary punctuation and whitespace
  remain allowed.
- Image URLs must be `images/hero/<filename>` or `/images/hero/<filename>` with a
  safe filename; raw values are validated before normalization.
- Allowed formats: PNG, JPEG, and WebP.
- Maximum two referenced images, 5 MiB per file, 8 MiB total.
- Dimensions must be between 100×100 and 3000×3000 pixels and no more than
  4,000,000 pixels. These limits exceed the current Wellcar hero baseline
  (1387×1134 desktop and 640×360 mobile) while bounding decoder memory.
- Each image is limited to 5 MiB, referenced images to two, and the total to
  8 MiB. The checked-out content payload is limited separately to 64 files,
  depth six, and 16 MiB, excluding `.git` metadata.
- `sharp` performs metadata validation and full decoding after OS MIME
  identification; malformed images that pass header checks are rejected.
- Symlink checks use `lstat`, `realpath`, and root containment for source and
  destination path chains before reads or directory traversal.
- Unreferenced ordinary images are ignored; unsupported or executable files are
  rejected.

## Historical Tests

`npm run content:test`: **24 passed**.

The strict-validation branch updates the package contract: one, two, and three
banner CMS payloads are rejected, while the complete four-banner package is
accepted. The rollback, path, MIME, decode, size, pixel, symlink, and payload
limits remain unchanged.

Covered negative cases include malformed JSON, missing and unknown fields,
wrong types, text limits, control characters, path traversal, absolute paths,
missing images, symlinks in every relevant intermediate directory, MIME
mismatch, corrupted and truncated images, executable files, oversized files,
forced second-replacement failure, and preservation of both generated
namespaces after rollback.

## Builds

Build A used the current private content commit:

- content SHA: `38cdb0ecbecb8a47ffc264e7fce4ff3f8cc17de7`
- banner title: `Тест CMS`
- static pages: 18 generated, including all 11 SEO routes
- manifest: SHA-256 verification passed
- full E2E: **78 passed, 2 skipped**

Build B used `content/fixtures/changed-banner.json` and fixture images:

- banner title: `Новый баннер CMS`
- static pages: 18 generated, including all 11 SEO routes
- manifest: SHA-256 verification passed
- full E2E: **78 passed, 2 skipped**

Both builds retained the four-slide carousel, accessibility checks, responsive
checks, metadata, canonical, sitemap, robots, JSON-LD, contact data, and all
existing internal links.

Screenshots:

- Build A: `reviews/content-ingestion-poc/A/hero-390-slide-1.png`,
  `reviews/content-ingestion-poc/A/hero-1440-slide-1.png`
- Build B: `reviews/content-ingestion-poc/B/hero-390-slide-1.png`,
  `reviews/content-ingestion-poc/B/hero-1440-slide-1.png`

## Build Identity

`wellcar-build.json` includes validator version, source SHA, content SHA, build
timestamp, and provenance. Only GitHub Actions can provide declared clean SHA
values, and the workflow verifies the trusted checkout before and after
ingestion. Its production-like state is
`clean-at-checkout-plus-validated-generated-content`. Local builds remain
`local-uncommitted-or-fixture` even when the local repository happens to be
clean.

## Media Recommendation

Keep Decap's standard GitHub backend and private media paths. The current
reopening problem should first be investigated as a Decap GitHub backend media
path/configuration issue, using repository-relative `media_folder` and
`public_folder` values and a fresh authenticated browser session. Do not copy
images manually after each edit, expose the private repository, or put OAuth
tokens in public URLs. A media proxy can be considered later only if the
standard backend cannot resolve private media correctly; it is not part of this
PoC.

## Remaining Limits

- The workflow is push/manual only, has a job-level branch gate and the
  `content-ingestion-poc` Environment, and has no schedule, deploy, or artifact
  upload.
- The Environment secret still must be created manually; a repository secret is
  not an accepted fallback.
- Production CI/CD, Beget, admin hosting, credentials, DNS, SSL, and deploy
  behavior were not changed.
- GitHub Actions checkout download size is not bounded by the validator; the
  payload limits apply only after checkout. The job timeout remains the first
  protection for the workflow.
- `public/admin/` is ignored as local admin staging, so local `local_backend`
  configuration and Decap bundles cannot enter the main-site export by an
  accidental broad add. The main-site export remains independent from admin
  staging.
- P2-04 classic OAuth repository scope remains a separate production task.
