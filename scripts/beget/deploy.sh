#!/usr/bin/env bash
set -Eeuo pipefail

ARTIFACT_DIR="${1:-out}"
: "${BEGET_HOST:?BEGET_HOST is required}"
: "${BEGET_USER:?BEGET_USER is required}"
: "${BEGET_WEB_ROOT:?BEGET_WEB_ROOT is required}"
: "${COMMIT_SHA:?COMMIT_SHA is required}"
SSH_KEY="${SSH_KEY:-$HOME/.ssh/wellcar-beget}"
DEPLOY_ID="${DEPLOY_ID:-manual-$(date -u +%Y%m%d-%H%M%S)-$$}"

[[ "$BEGET_HOST" =~ ^[A-Za-z0-9][A-Za-z0-9.-]*$ ]] || { echo "Invalid BEGET_HOST" >&2; exit 1; }
[[ "$BEGET_USER" =~ ^[A-Za-z0-9._-]+$ ]] || { echo "Invalid BEGET_USER" >&2; exit 1; }
[[ "$BEGET_WEB_ROOT" =~ ^/home/[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+){0,2}/well-car\.ru/public_html$ ]] || { echo "Invalid BEGET_WEB_ROOT" >&2; exit 1; }
[[ "$COMMIT_SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid COMMIT_SHA" >&2; exit 1; }
[[ "$DEPLOY_ID" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$ ]] || { echo "Invalid DEPLOY_ID" >&2; exit 1; }
[[ -d "$ARTIFACT_DIR" && -f "$ARTIFACT_DIR/index.html" && -f "$ARTIFACT_DIR/.wellcar-manifest.sha256" ]] || { echo "Invalid static artifact" >&2; exit 1; }
[[ -f "$SSH_KEY" ]] || { echo "SSH key file not found" >&2; exit 1; }
(cd -- "$ARTIFACT_DIR" && sha256sum -c .wellcar-manifest.sha256) >/dev/null || { echo "Local artifact manifest mismatch" >&2; exit 1; }

SSH_OPTS=(-i "$SSH_KEY" -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o BatchMode=yes -o ConnectTimeout=15)
TARGET="$BEGET_USER@$BEGET_HOST"
STATE_DIR="${BEGET_WEB_ROOT%/well-car.ru/public_html}/.wellcar"
REMOTE_SCRIPT="scripts/beget/remote-release.sh"

ssh "${SSH_OPTS[@]}" "$TARGET" bash -s -- "$BEGET_WEB_ROOT" "$STATE_DIR" preflight < "$REMOTE_SCRIPT" >/dev/null
ssh "${SSH_OPTS[@]}" "$TARGET" bash -s -- "$BEGET_WEB_ROOT" "$STATE_DIR" prepare "$DEPLOY_ID" "$COMMIT_SHA" < "$REMOTE_SCRIPT"
rsync -az --safe-links --delete-delay --delete -e "ssh ${SSH_OPTS[*]}" "$ARTIFACT_DIR/" "$TARGET:$STATE_DIR/releases/$DEPLOY_ID/"
ssh "${SSH_OPTS[@]}" "$TARGET" bash -s -- "$BEGET_WEB_ROOT" "$STATE_DIR" activate "$DEPLOY_ID" "$COMMIT_SHA" < "$REMOTE_SCRIPT"
ssh "${SSH_OPTS[@]}" "$TARGET" bash -s -- "$BEGET_WEB_ROOT" "$STATE_DIR" status "$DEPLOY_ID" "$COMMIT_SHA" < "$REMOTE_SCRIPT" >/dev/null
printf 'Published DEPLOY_ID=%s BACKUP_ID=%s COMMIT_SHA=%s\n' "$DEPLOY_ID" "$DEPLOY_ID" "$COMMIT_SHA"
