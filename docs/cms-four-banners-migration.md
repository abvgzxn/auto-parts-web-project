# CMS Migration: Four Hero Banners

## Current State

Phase 1 is implemented in branch `feat/cms-four-banners`.

The trusted content pipeline now accepts either:

- `content/hero/banner.json` alone, with the other three banners supplied from
  tracked baseline files;
- the complete four-file package: `banner.json`, `wiper-blades.json`,
  `bulk-motor-oil.json`, and `winter-fluid.json`.

All accepted JSON files use the existing five-field schema. Referenced images
are validated together, copied into the isolated CMS image namespace, and the
generated JSON is written with `/images/hero/cms/` paths. Baseline mode remains
the default for normal local and production-like builds.

The replacement of generated JSON and CMS images has paired backup/rollback
handling. If the second replacement fails, both previous namespaces are
restored. This protects the process from a partial replacement error, but it is
not a crash-atomic filesystem transaction.

The four carousel slides now read their editable title, description, image, and
alt text from generated content. Existing eyebrow text, CTA labels, CTA URLs,
order, and layout remain trusted application code.

## Migration Plan

### Phase 1: Trusted ingestion

Completed in this branch:

- expand the validator from one banner to one-or-four accepted banner files;
- keep strict schema, path, MIME, decode, size, pixel, symlink, and payload
  checks;
- add tracked baseline content for the three newly editable slides;
- add CMS fallback behavior for a single-banner payload;
- update build provenance to validator version `2.0.0`;
- cover complete packages, incomplete packages, invalid fourth banners, and
  rollback behavior with automated tests.

### Phase 2: Decap CMS configuration

Not included in this branch:

- add four fixed Decap CMS collections/forms with stable filenames;
- configure and verify the corresponding private media paths;
- test authenticated editing and media reopening in the admin UI;
- keep CMS publishing disabled until the private repository and Environment
  secret are confirmed.

### Phase 3: Controlled publication

After Phase 2 is verified:

- run the ingestion workflow against a read-only checkout of the private
  content repository;
- verify content SHA, generated artifact, build identity, and E2E checks;
- enable the agreed publication trigger only after a manual/rollback drill;
- keep the existing baseline and Beget rollback path available.

## Verification

The already completed verification for this phase was:

- content ingestion: 30 assertions passed;
- lint, TypeScript check, static build: passed;
- full Playwright E2E: 78 passed, 2 skipped.

The two skipped E2E cases are the desktop executions of the mobile-menu tests
at `tests/e2e/home.spec.ts:66` and `tests/e2e/home.spec.ts:78`. Both explicitly
call `test.skip(!isMobile, "Проверяется в мобильном профиле")`; the same tests
run in the mobile profile.

## Remaining Limitations

- Decap CMS configuration and authenticated admin/media verification are still
  separate Phase 2 work.
- The canonical Decap config is not versioned in the trusted `main` branch;
  the live admin config was not changed.
- Production, `wellcar-content`, Beget Poller, deployment, and rollback scripts
  were not changed by Phase 1.
- A process crash between the paired directory renames can expose an
  intermediate state; a pointer-based or deployment-level atomic boundary is
  still a future improvement.
- The implementation supports a single CMS banner with baseline fallback, but
  publication of all four CMS-managed banners requires the complete package.
