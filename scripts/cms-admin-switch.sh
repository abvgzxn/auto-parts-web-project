#!/usr/bin/env bash
set -Eeuo pipefail

TARGET_DIR="${1:?target admin directory is required}"
STAGING_DIR="${2:?staging admin directory is required}"
BACKUP_DIR="${3:?backup admin directory is required}"
MOVE_COMMAND="${CMS_ADMIN_MOVE_COMMAND:-mv}"
PRODUCTION_TARGET="/home/c/cyntaxl9/admin.well-car.ru/public_html/admin"
PRODUCTION_STAGING_ROOT="/home/c/cyntaxl9/admin.well-car.ru/.cms-admin-staging"
PRODUCTION_BACKUP_ROOT="/home/c/cyntaxl9/admin.well-car.ru/.cms-admin-backups"

fail() { printf '%s\n' "$1" >&2; exit 1; }

if [[ "${CMS_ADMIN_LOCAL_TEST:-0}" == "1" ]]; then
  EXPECTED_TARGET="${CMS_ADMIN_EXPECTED_TARGET:?CMS_ADMIN_EXPECTED_TARGET is required in local test mode}"
  STAGING_ROOT="${CMS_ADMIN_STAGING_ROOT:?CMS_ADMIN_STAGING_ROOT is required in local test mode}"
  BACKUP_ROOT="${CMS_ADMIN_BACKUP_ROOT:?CMS_ADMIN_BACKUP_ROOT is required in local test mode}"
else
  [[ -z "${CMS_ADMIN_EXPECTED_TARGET:-}${CMS_ADMIN_STAGING_ROOT:-}${CMS_ADMIN_BACKUP_ROOT:-}${CMS_ADMIN_MOVE_COMMAND:-}" ]] || fail "Override variables are only allowed in local test mode"
  EXPECTED_TARGET="$PRODUCTION_TARGET"
  STAGING_ROOT="$PRODUCTION_STAGING_ROOT"
  BACKUP_ROOT="$PRODUCTION_BACKUP_ROOT"
fi

absolute_path() { [[ "$1" == /* ]] || fail "Paths must be absolute: $1"; }
no_symlink_chain() {
  local path="$1"
  while [[ "$path" != "/" ]]; do
    [[ ! -L "$path" ]] || fail "Path contains a symlink: $path"
    path="${path%/*}"
    [[ -n "$path" ]] || path="/"
  done
}
canonical_dir() {
  no_symlink_chain "$1"
  [[ -d "$1" && ! -L "$1" ]] || fail "Expected real directory: $1"
  (cd -- "$1" && pwd -P)
}
canonical_new_path() {
  local path="$1"
  no_symlink_chain "$path"
  [[ ! -e "$path" && ! -L "$path" ]] || fail "Destination already exists: $path"
  local parent="${path%/*}"
  [[ "$parent" != "$path" ]] || fail "Destination must have a parent: $path"
  printf '%s/%s\n' "$(canonical_dir "$parent")" "${path##*/}"
}
under_root() {
  local path="$1" root="$2"
  [[ "$path" == "$root"/* && "$path" != "$root" ]] || fail "Path is outside its allowed root: $path"
}
under_root_or_equal() {
  local path="$1" root="$2"
  [[ "$path" == "$root" || "$path" == "$root"/* ]] || fail "Path is outside its allowed root: $path"
}
overlaps() {
  local left="$1" right="$2"
  [[ "$left" != "$right" && "$left" != "$right"/* && "$right" != "$left"/* ]] || fail "Target, staging and backup paths must not coincide or nest"
}

absolute_path "$TARGET_DIR"
absolute_path "$STAGING_DIR"
absolute_path "$BACKUP_DIR"
absolute_path "$EXPECTED_TARGET"
absolute_path "$STAGING_ROOT"
absolute_path "$BACKUP_ROOT"

expected_target="$(canonical_dir "$EXPECTED_TARGET")"
target="$(canonical_dir "$TARGET_DIR")"
[[ "$target" == "$expected_target" ]] || fail "Production target must be exactly $expected_target"
staging="$(canonical_dir "$STAGING_DIR")"
backup="$(canonical_new_path "$BACKUP_DIR")"
staging_root="$(canonical_dir "$STAGING_ROOT")"
backup_root="$(canonical_dir "$BACKUP_ROOT")"
under_root "$staging" "$staging_root"
under_root_or_equal "${backup%/*}" "$backup_root"
overlaps "$target" "$staging"
overlaps "$target" "$backup"
overlaps "$staging" "$backup"

target_device="$(stat -c '%d' -- "$target")"
[[ "$target_device" == "$(stat -c '%d' -- "$staging")" ]] || fail "Target and staging must share a filesystem"
[[ "$target_device" == "$(stat -c '%d' -- "${backup%/*}")" ]] || fail "Target and backup must share a filesystem"

"$MOVE_COMMAND" -- "$target" "$backup"

if "$MOVE_COMMAND" -- "$staging" "$target"; then
  printf 'Published admin directory; previous version: %s\n' "$backup"
  exit 0
else
  switch_status=$?
fi

if [[ ! -e "$target" && -d "$backup" ]]; then
  if "$MOVE_COMMAND" -- "$backup" "$target"; then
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
