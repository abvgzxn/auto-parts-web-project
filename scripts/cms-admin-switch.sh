#!/usr/bin/env bash
set -Eeuo pipefail

TARGET_DIR="${1:?target admin directory is required}"
STAGING_DIR="${2:?staging admin directory is required}"
BACKUP_DIR="${3:?backup admin directory is required}"
MOVE_COMMAND="${CMS_ADMIN_MOVE_COMMAND:-mv}"

[[ -d "$TARGET_DIR" && ! -L "$TARGET_DIR" ]] || { printf 'Invalid target admin directory\n' >&2; exit 1; }
[[ -d "$STAGING_DIR" && ! -L "$STAGING_DIR" ]] || { printf 'Invalid staging admin directory\n' >&2; exit 1; }
[[ ! -e "$BACKUP_DIR" && ! -L "$BACKUP_DIR" ]] || { printf 'Backup directory already exists\n' >&2; exit 1; }

"$MOVE_COMMAND" -- "$TARGET_DIR" "$BACKUP_DIR"

if "$MOVE_COMMAND" -- "$STAGING_DIR" "$TARGET_DIR"; then
  printf 'Published admin directory; previous version: %s\n' "$BACKUP_DIR"
  exit 0
else
  switch_status=$?
fi

if [[ ! -e "$TARGET_DIR" && -d "$BACKUP_DIR" ]]; then
  if "$MOVE_COMMAND" -- "$BACKUP_DIR" "$TARGET_DIR"; then
    printf 'Second rename failed; previous admin directory restored\n' >&2
  else
    printf 'Second rename failed and automatic restore failed\n' >&2
    exit 1
  fi
else
  printf 'Second rename failed; target state is unexpected\n' >&2
  exit 1
fi
exit "$switch_status"
