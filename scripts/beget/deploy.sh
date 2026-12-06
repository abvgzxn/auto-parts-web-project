#!/usr/bin/env bash
set -Eeuo pipefail

ARTIFACT_DIR="${1:-out}"
: "${BEGET_HOST:?BEGET_HOST is required}"
: "${BEGET_USER:?BEGET_USER is required}"
: "${BEGET_WEB_ROOT:?BEGET_WEB_ROOT is required}"
: "${COMMIT_SHA:?COMMIT_SHA is required}"
SOURCE_COMMIT_SHA="${SOURCE_COMMIT_SHA:-$COMMIT_SHA}"
CONTENT_COMMIT_SHA="${CONTENT_COMMIT_SHA:-none}"
SSH_KEY="${SSH_KEY:-$HOME/.ssh/wellcar-beget}"
DEPLOY_ID="${DEPLOY_ID:-manual-$(date -u +%Y%m%d-%H%M%S)-$$}"

[[ "$BEGET_HOST" =~ ^[A-Za-z0-9][A-Za-z0-9.-]*$ ]] || { echo "Invalid BEGET_HOST" >&2; exit 1; }
[[ "$BEGET_USER" =~ ^[A-Za-z0-9._-]+$ ]] || { echo "Invalid BEGET_USER" >&2; exit 1; }
[[ "$BEGET_WEB_ROOT" =~ ^/home/[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+){0,2}/well-car\.ru/public_html$ ]] || { echo "Invalid BEGET_WEB_ROOT" >&2; exit 1; }
[[ "$COMMIT_SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid COMMIT_SHA" >&2; exit 1; }
[[ "$SOURCE_COMMIT_SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid SOURCE_COMMIT_SHA" >&2; exit 1; }
[[ "$CONTENT_COMMIT_SHA" == none || "$CONTENT_COMMIT_SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid CONTENT_COMMIT_SHA" >&2; exit 1; }
[[ "$COMMIT_SHA" == "$SOURCE_COMMIT_SHA" ]] || { echo "COMMIT_SHA and SOURCE_COMMIT_SHA differ" >&2; exit 1; }
[[ "$DEPLOY_ID" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$ ]] || { echo "Invalid DEPLOY_ID" >&2; exit 1; }
[[ -d "$ARTIFACT_DIR" && -f "$ARTIFACT_DIR/index.html" && -f "$ARTIFACT_DIR/.wellcar-manifest.sha256" ]] || { echo "Invalid static artifact" >&2; exit 1; }
[[ -f "$SSH_KEY" ]] || { echo "SSH key file not found" >&2; exit 1; }
(cd -- "$ARTIFACT_DIR" && sha256sum -c .wellcar-manifest.sha256) >/dev/null || { echo "Local artifact manifest mismatch" >&2; exit 1; }

SSH_OPTS=(-i "$SSH_KEY" -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o BatchMode=yes -o ConnectTimeout=15)
TARGET="$BEGET_USER@$BEGET_HOST"
STATE_DIR="${BEGET_WEB_ROOT%/well-car.ru/public_html}/.wellcar"
REMOTE_SCRIPT="scripts/beget/remote-release.sh"

ssh "${SSH_OPTS[@]}" "$TARGET" bash -s -- "$BEGET_WEB_ROOT" "$STATE_DIR" preflight < "$REMOTE_SCRIPT" >/dev/null
set +e
CHECK_OUTPUT=$(ssh "${SSH_OPTS[@]}" "$TARGET" bash -s -- "$BEGET_WEB_ROOT" "$STATE_DIR" check "$SOURCE_COMMIT_SHA" "$CONTENT_COMMIT_SHA" < "$REMOTE_SCRIPT")
CHECK_STATUS=$?
set -e
if [[ "$CHECK_STATUS" -eq 10 ]]; then
  printf 'Skipped already-published SOURCE_COMMIT_SHA=%s CONTENT_COMMIT_SHA=%s\n' "$SOURCE_COMMIT_SHA" "$CONTENT_COMMIT_SHA"
  exit 0
fi
[[ "$CHECK_STATUS" -eq 0 ]] || { printf '%s\n' "$CHECK_OUTPUT" >&2; exit "$CHECK_STATUS"; }
EXPECTED_ACTIVE_ID=$(printf '%s\n' "$CHECK_OUTPUT" | sed -n 's/^active_deploy_id=//p')
EXPECTED_ACTIVE_SHA=$(printf '%s\n' "$CHECK_OUTPUT" | sed -n 's/^active_source_commit_sha=//p')
EXPECTED_ACTIVE_CONTENT_SHA=$(printf '%s\n' "$CHECK_OUTPUT" | sed -n 's/^active_content_commit_sha=//p')
ssh "${SSH_OPTS[@]}" "$TARGET" bash -s -- "$BEGET_WEB_ROOT" "$STATE_DIR" prepare "$DEPLOY_ID" "$SOURCE_COMMIT_SHA" < "$REMOTE_SCRIPT"
rsync -az --safe-links --delete-delay --delete -e "ssh ${SSH_OPTS[*]}" "$ARTIFACT_DIR/" "$TARGET:$STATE_DIR/releases/$DEPLOY_ID/"
set +e
ssh "${SSH_OPTS[@]}" "$TARGET" bash -s -- "$BEGET_WEB_ROOT" "$STATE_DIR" activate "$DEPLOY_ID" "$SOURCE_COMMIT_SHA" "$EXPECTED_ACTIVE_ID" "$EXPECTED_ACTIVE_SHA" "$SOURCE_COMMIT_SHA" "$CONTENT_COMMIT_SHA" "$EXPECTED_ACTIVE_CONTENT_SHA" < "$REMOTE_SCRIPT"
ACTIVATE_STATUS=$?
set -e
if [[ "$ACTIVATE_STATUS" -eq 10 ]]; then
  printf 'Skipped already-published SOURCE_COMMIT_SHA=%s CONTENT_COMMIT_SHA=%s\n' "$SOURCE_COMMIT_SHA" "$CONTENT_COMMIT_SHA"
  exit 0
fi
[[ "$ACTIVATE_STATUS" -eq 0 ]] || exit "$ACTIVATE_STATUS"
ssh "${SSH_OPTS[@]}" "$TARGET" bash -s -- "$BEGET_WEB_ROOT" "$STATE_DIR" status "$DEPLOY_ID" "$SOURCE_COMMIT_SHA" "$EXPECTED_ACTIVE_ID" "$EXPECTED_ACTIVE_SHA" "$SOURCE_COMMIT_SHA" "$CONTENT_COMMIT_SHA" "$EXPECTED_ACTIVE_CONTENT_SHA" < "$REMOTE_SCRIPT" >/dev/null
printf 'Published DEPLOY_ID=%s BACKUP_ID=%s SOURCE_COMMIT_SHA=%s CONTENT_COMMIT_SHA=%s\n' "$DEPLOY_ID" "$DEPLOY_ID" "$SOURCE_COMMIT_SHA" "$CONTENT_COMMIT_SHA"
