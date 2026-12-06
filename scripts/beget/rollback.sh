#!/usr/bin/env bash
set -Eeuo pipefail

: "${BEGET_HOST:?BEGET_HOST is required}"
: "${BEGET_USER:?BEGET_USER is required}"
: "${BEGET_WEB_ROOT:?BEGET_WEB_ROOT is required}"
SSH_KEY="${SSH_KEY:-$HOME/.ssh/wellcar-beget}"
BACKUP_ID="${1:-}"
EXPECTED_ACTIVE_ID="${2:-}"
EXPECTED_ACTIVE_SHA="${3:-}"
EXPECTED_ACTIVE_CONTENT_SHA="${4:-}"

[[ "$BEGET_HOST" =~ ^[A-Za-z0-9][A-Za-z0-9.-]*$ ]] || { echo "Invalid BEGET_HOST" >&2; exit 1; }
[[ "$BEGET_USER" =~ ^[A-Za-z0-9._-]+$ ]] || { echo "Invalid BEGET_USER" >&2; exit 1; }
[[ "$BEGET_WEB_ROOT" =~ ^/home/[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+){0,2}/well-car\.ru/public_html$ ]] || { echo "Invalid BEGET_WEB_ROOT" >&2; exit 1; }
[[ "$BACKUP_ID" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$ ]] || { echo "Usage: rollback.sh BACKUP_ID [EXPECTED_ACTIVE_ID EXPECTED_ACTIVE_SHA]" >&2; exit 1; }
if [[ -n "$EXPECTED_ACTIVE_ID" ]]; then [[ "$EXPECTED_ACTIVE_ID" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$ ]] || { echo "Invalid expected active id" >&2; exit 1; }; fi
if [[ -n "$EXPECTED_ACTIVE_SHA" ]]; then [[ "$EXPECTED_ACTIVE_SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid expected active sha" >&2; exit 1; }; fi
if [[ -n "$EXPECTED_ACTIVE_CONTENT_SHA" ]]; then [[ "$EXPECTED_ACTIVE_CONTENT_SHA" == none || "$EXPECTED_ACTIVE_CONTENT_SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid expected active content sha" >&2; exit 1; }; fi
[[ -z "$EXPECTED_ACTIVE_ID" || -n "$EXPECTED_ACTIVE_SHA" ]] || { echo "Expected active SHA is required" >&2; exit 1; }

SSH_OPTS=(-i "$SSH_KEY" -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o BatchMode=yes -o ConnectTimeout=15)
TARGET="$BEGET_USER@$BEGET_HOST"
STATE_DIR="${BEGET_WEB_ROOT%/well-car.ru/public_html}/.wellcar"
ssh "${SSH_OPTS[@]}" "$TARGET" bash -s -- "$BEGET_WEB_ROOT" "$STATE_DIR" rollback "$BACKUP_ID" "" "$EXPECTED_ACTIVE_ID" "$EXPECTED_ACTIVE_SHA" "" "" "$EXPECTED_ACTIVE_CONTENT_SHA" < scripts/beget/remote-release.sh
