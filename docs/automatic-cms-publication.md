# Automatic CMS Publication

## Mode Selection

- Pull requests use the baseline build and never deploy.
- Feature branch pushes use the baseline build and never deploy.
- Pushes to `main` use the trusted CMS ingestion path and publish the current
  source commit with the current `wellcar-content/main` commit.
- Scheduled runs use the trusted CMS path only when both source and content
  commits differ from the published `wellcar-build.json`.
- Manual `workflow_dispatch` with `cms_mode: baseline` is the explicit baseline
  recovery path.
- Manual `workflow_dispatch` with `cms_mode: cms` keeps the approved SHA flow.

Automatic CMS runs resolve the private content branch through the existing
read-only Environment token, check out the exact SHA, and pass the repository
through the existing validator and ingestion code. Content is data only; no
code from `wellcar-content` is executed.

The CMS validator version is `4.0.0` and requires exactly the four known hero
JSON files. Incomplete packages fail closed before generated content or CMS
images are replaced. Media values may be repository-relative
`images/hero/<filename>` or legacy `/images/hero/<filename>`; the trusted
validator normalizes both forms before ingestion. Baseline recovery remains a
separate build mode.

## Schedule

The production workflow polls every ten minutes:

```text
3,13,23,33,43,53 * * * *
```

A scheduled run first validates the public production build metadata. Missing,
unavailable, malformed, or unverified metadata is an error, never a successful
no-op. When both published SHAs match the current `main` source and content
SHAs, the run stops before `npm ci`, build, E2E, artifact upload, SSH, backup,
or deployment.

When either SHA differs, the full CMS build and deployment path runs. The
content SHA is checked again before deployment, after the production approval
wait. The existing concurrency group, remote duplicate check, stale-release
check, backup, smoke tests, and rollback remain active.

A manual baseline recovery writes a verified metadata marker with
`contentState: baseline` and a zero content SHA. The next scheduled poll treats
that marker as a change and starts the CMS path, so baseline recovery is a
temporary restoration until the next polling cycle and cannot suppress the
pending CMS publication.

GitHub Actions schedules can be delayed. Scheduled workflows in public
repositories can also be disabled by GitHub after 60 days without repository
activity. This limitation must be addressed with a separate operational
decision before handing the automation to the customer.

## Safety Rules

- Invalid content fails CMS checks before an artifact can be deployed.
- A content or source change during the approval wait fails closed.
- Baseline is never an automatic fallback for CMS failures.
- Production SSH secrets remain in the production Environment.
- The existing read-only `WELLCAR_CONTENT_READ_TOKEN` must also be available to
  the production deployment job for the post-approval content freshness check;
  no new credential is required.
- Required reviewers and Environment branch protection remain enabled.
- No credentials are stored in `wellcar-content`.
- The existing manifest, backup, and rollback contracts are unchanged.

## Recovery

Use the manual workflow dispatch with `cms_mode: baseline` for an explicit
baseline restoration. It remains subject to the existing production approval.
The next scheduled poll will intentionally detect the baseline marker and
resume CMS publication if the current content branch is available.
Rollback remains available through the existing Beget rollback path.

Fully unattended production publication is not enabled by this design. While
Required reviewers remain enabled, automatic runs can detect, validate, build,
and wait for approval, but cannot complete production publication without a
reviewer. Disabling production approval requires a separate controlled review
after schedule and rollback behavior have been verified.
