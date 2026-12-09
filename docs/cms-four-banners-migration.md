# CMS Migration: Four Hero Banners

## Current State

Phase 1 is implemented in branch `feat/cms-four-banners`.

Validator 4.0.0 accepts both repository-relative
`images/hero/<filename>` and legacy `/images/hero/<filename>` media values. Raw
values are validated before normalization to one internal
`/images/hero/<filename>` representation; generated CMS output remains
`/images/hero/cms/<filename>`.

The trusted content pipeline requires the complete four-file CMS package:
`banner.json`, `wiper-blades.json`, `bulk-motor-oil.json`, and
`winter-fluid.json`. A CMS payload with one, two, or three banner files is
rejected. Baseline mode remains independent and continues to generate all four
tracked baseline banners without reading CMS content.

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

- expand the validator to the complete four-banner package;
- keep strict schema, path, MIME, decode, size, pixel, symlink, and payload
  checks;
- add tracked baseline content for the three newly editable slides;
- remove the temporary single-banner CMS fallback;
- update build provenance to validator version `4.0.0`;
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

Strict validation for controlled publication is implemented in this branch:

- CMS ingestion and CMS preparation require exactly the four known JSON files;
- the validator and all provenance checks use version `4.0.0`;
- baseline preparation remains a separate, deterministic recovery build;
- incomplete CMS packages fail before generated content or CMS images are
  replaced.

#### Safe rollback order

1. Stop or disable the content publication trigger before starting recovery.
2. Use the existing protected `cms_mode=baseline` workflow from `main` and wait
   for its production approval. This restores the tracked four-banner baseline;
   it does not make an incomplete CMS package valid.
3. If the deployed artifact must be restored instead, use
   `scripts/beget/rollback.sh` with the exact backup ID from the successful
   deployment. Do not copy CMS files manually or alter `wellcar-content`.
4. Run the normal production smoke and manifest checks, then resume CMS
   publication only with a newly approved complete four-banner content SHA.

## Verification

The already completed verification for this phase was:

- content ingestion: 32/32 assertions passed;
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
- CMS publication now rejects incomplete packages rather than supplying missing
  banners from baseline.
