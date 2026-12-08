# npm Audit Follow-Up

## Status

Open security task. Dependencies are intentionally unchanged by the CMS phase 3
integration. Remediation requires a separate dependency update, review, and
regression verification.

## Current Report

The audit report contains 10 package-level advisories:

- 2 critical: direct production dependency `next@16.4.0`, and dev-only
  `cross-spawn` through ESLint.
- 1 high: dev-only `zod` through `eslint-config-next`.
- 7 moderate: `next` plus dev-only `minimatch`, `typescript-eslint`, and related
  `@typescript-eslint/*` packages.

The project is deployed as a static export, so Next.js server/runtime advisories
have reduced direct exposure on the Beget host. They still affect the build
toolchain and must not be dismissed. Dev-only advisories do not enter the
production artifact, but remain relevant to CI and developer workstations.

## Required Follow-Up

1. Review the available non-breaking fixes, starting with the direct `next`
   dependency.
2. Update dependencies in a dedicated change without mixing CMS behavior or
   content changes.
3. Run the full lint, typecheck, build, manifest, and E2E verification after
   the update.
4. Re-run `npm audit` and record the remaining advisories and applicability.
