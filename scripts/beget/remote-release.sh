#!/usr/bin/env bash
set -Eeuo pipefail

WEB_ROOT="${1:-}"
STATE_DIR="${2:-}"
ACTION="${3:-}"
RELEASE_ID="${4:-}"
COMMIT_SHA="${5:-}"
EXPECTED_ACTIVE_ID="${6:-}"
EXPECTED_ACTIVE_SHA="${7:-}"
MAX_BACKUPS=5
MANIFEST=.wellcar-manifest.sha256

die() { printf 'Beget release error: %s\n' "$1" >&2; exit 1; }
valid_id() { [[ "$1" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$ ]]; }
valid_sha() { [[ "$1" =~ ^[0-9a-f]{40}$ ]]; }

[[ "$WEB_ROOT" =~ ^/home/[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+){0,2}/well-car\.ru/public_html$ ]] || die "invalid public root"
[[ "$STATE_DIR" == "$HOME/.wellcar" ]] || die "invalid state directory"
[[ "$ACTION" == preflight || "$ACTION" == prepare || "$ACTION" == activate || "$ACTION" == status || "$ACTION" == rollback ]] || die "unknown action"

if [[ "$ACTION" != preflight ]]; then
  valid_id "$RELEASE_ID" || die "invalid release id"
fi
if [[ "$ACTION" == prepare || "$ACTION" == activate || "$ACTION" == status ]]; then
  valid_sha "$COMMIT_SHA" || die "invalid commit sha"
fi
if [[ -n "$EXPECTED_ACTIVE_ID" ]]; then valid_id "$EXPECTED_ACTIVE_ID" || die "invalid expected active id"; fi
if [[ -n "$EXPECTED_ACTIVE_SHA" ]]; then valid_sha "$EXPECTED_ACTIVE_SHA" || die "invalid expected active sha"; fi

if [[ -d "$WEB_ROOT" ]]; then
  [[ ! -L "$WEB_ROOT" ]] || die "web root must be a real directory"
  [[ "$(cd -- "$WEB_ROOT" && pwd -P)" == "$WEB_ROOT" ]] || die "web root contains a symlink"
fi

STATE_PARENT="${STATE_DIR%/.wellcar}"
[[ -d "$STATE_PARENT" && ! -L "$STATE_PARENT" ]] || die "state parent must be a real directory"
[[ "$(cd -- "$STATE_PARENT" && pwd -P)" == "$STATE_PARENT" ]] || die "state parent contains a symlink"

if [[ "$ACTION" == preflight ]]; then
  [[ -d "$WEB_ROOT" ]] || die "web root does not exist"
  for command_name in rsync flock find sort tail cut rm sha256sum cmp mktemp sed grep cat; do
    command -v "$command_name" >/dev/null 2>&1 || die "missing remote utility: $command_name"
  done
  rsync --version | sed -n '1p'
  exit 0
fi

[[ -d "$WEB_ROOT" ]] || die "web root does not exist"
[[ ! -L "$STATE_DIR" && ! -L "$STATE_DIR/releases" && ! -L "$STATE_DIR/backups" ]] || die "state path must not contain symlinks"
[[ -e "$STATE_DIR" || -n "$(mkdir "$STATE_DIR" 2>/dev/null && printf created)" ]] || die "cannot create state directory"
[[ -d "$STATE_DIR" && ! -L "$STATE_DIR" ]] || die "state directory must be a real directory"
[[ -e "$STATE_DIR/releases" || -n "$(mkdir "$STATE_DIR/releases" 2>/dev/null && printf created)" ]] || die "cannot create releases directory"
[[ -e "$STATE_DIR/backups" || -n "$(mkdir "$STATE_DIR/backups" 2>/dev/null && printf created)" ]] || die "cannot create backups directory"
[[ -d "$STATE_DIR/releases" && ! -L "$STATE_DIR/releases" && -d "$STATE_DIR/backups" && ! -L "$STATE_DIR/backups" ]] || die "state path must not contain symlinks"

STAGING="$STATE_DIR/releases/$RELEASE_ID"
RELEASE_META="$STATE_DIR/releases/$RELEASE_ID.meta"
BACKUP="$STATE_DIR/backups/$RELEASE_ID"
BACKUP_META="$STATE_DIR/backups/$RELEASE_ID.meta"
ACTIVE_FILE="$STATE_DIR/active-release"
LOCK="$STATE_DIR/deploy.lock"

safe_sync() {
  rsync -a --checksum --safe-links --delete-delay \
    --exclude=.well-known/ --exclude=.htaccess --exclude=.user.ini --exclude=php.ini \
    --exclude=_next/static/ \
    --exclude="$MANIFEST" --exclude=.wellcar-release --exclude=.wellcar-backup --exclude=.wellcar-next-resources "$1" "$2"
}

verify_stage() {
  [[ -d "$STAGING" && ! -L "$STAGING" && -f "$STAGING/index.html" && -f "$STAGING/$MANIFEST" ]] || die "invalid staging release"
  [[ -z "$(find "$STAGING" \( ! -type f ! -type d \) -print -quit)" ]] || die "staging contains a symlink or special file"
  local expected actual
  expected=$(mktemp)
  actual=$(mktemp)
  (cd -- "$STAGING" && find . -type f ! -name "$MANIFEST" -print | sort) > "$expected"
  while IFS= read -r line; do
    [[ "$line" =~ ^[0-9a-f]{64}[[:space:]]{2}\./[^[:space:]]+$ ]] || die "invalid manifest entry"
    manifest_path="${line:66}"
    [[ "$manifest_path" != *..* && "$manifest_path" != *'//'* ]] || die "manifest contains path traversal"
  done < "$STAGING/$MANIFEST"
  cut -c 67- "$STAGING/$MANIFEST" | sort > "$actual"
  cmp -s "$expected" "$actual" || die "staging contains unexpected or missing files"
  (cd -- "$STAGING" && sha256sum -c "$MANIFEST") >/dev/null || die "staging manifest mismatch"
  rm -f -- "$expected" "$actual"
}

active_value() {
  local key="$1"
  [[ ! -L "$ACTIVE_FILE" ]] || die "active release file must not be a symlink"
  [[ -f "$ACTIVE_FILE" ]] || return 0
  sed -n "s/^${key}=//p" "$ACTIVE_FILE"
}

write_active() {
  local temp="$ACTIVE_FILE.tmp.$$"
  [[ ! -L "$ACTIVE_FILE" ]] || die "active release file must not be a symlink"
  printf 'deploy_id=%s\ncommit_sha=%s\n' "$1" "$2" > "$temp"
  chmod 600 "$temp"
  mv -f -- "$temp" "$ACTIVE_FILE"
}

restore_backup() {
  [[ -d "$BACKUP" && ! -L "$BACKUP" && -f "$BACKUP_META" && ! -L "$BACKUP_META" ]] || return 1
  grep -qx "deploy_id=$RELEASE_ID" "$BACKUP_META" || return 1
  safe_sync "$BACKUP/" "$WEB_ROOT/"
  local previous_id previous_sha
  previous_id=$(sed -n 's/^previous_deploy_id=//p' "$BACKUP_META")
  previous_sha=$(sed -n 's/^previous_commit_sha=//p' "$BACKUP_META")
  if [[ "$previous_id" == none ]]; then
    rm -f -- "$ACTIVE_FILE"
  else
    write_active "$previous_id" "$previous_sha"
  fi
}

if [[ "$ACTION" == prepare ]]; then
  [[ ! -e "$STAGING" && ! -L "$STAGING" && ! -e "$RELEASE_META" && ! -L "$RELEASE_META" ]] || die "release already exists"
  (umask 077 && mkdir "$STAGING")
  exit 0
fi

if [[ "$ACTION" == status ]]; then
  [[ "$(active_value deploy_id)" == "$RELEASE_ID" && "$(active_value commit_sha)" == "$COMMIT_SHA" ]] || die "release is not active"
  [[ -f "$BACKUP_META" && ! -L "$BACKUP_META" ]] || die "backup metadata is missing"
  [[ -d "$BACKUP" && ! -L "$BACKUP" ]] || die "backup directory is missing"
  grep -qx "deploy_id=$RELEASE_ID" "$BACKUP_META" || die "backup does not belong to release"
  printf 'Published release %s with backup %s\n' "$RELEASE_ID" "$RELEASE_ID"
  exit 0
fi

if [[ "$ACTION" == rollback ]]; then
  exec 9>"$LOCK"
  flock -n 9 || die "another production deployment is running"
  if [[ -n "$EXPECTED_ACTIVE_ID" ]]; then
    [[ "$(active_value deploy_id)" == "$EXPECTED_ACTIVE_ID" ]] || die "active release changed; refusing rollback"
    [[ "$(active_value commit_sha)" == "$EXPECTED_ACTIVE_SHA" ]] || die "active commit changed; refusing rollback"
  fi
  restore_backup || die "backup not found or metadata mismatch: $RELEASE_ID"
  printf 'Rolled back release %s\n' "$RELEASE_ID"
  exit 0
fi

verify_stage
exec 9>"$LOCK"
flock -n 9 || die "another production deployment is running"
[[ ! -e "$BACKUP" && ! -L "$BACKUP" && ! -e "$BACKUP_META" && ! -L "$BACKUP_META" ]] || die "backup already exists"
(umask 077 && mkdir "$BACKUP")
safe_sync "$WEB_ROOT/" "$BACKUP/"
if [[ -d "$WEB_ROOT/_next/static" ]]; then
  (cd -- "$WEB_ROOT" && find ./_next/static -type f -print | sort) > "$BACKUP/.wellcar-next-resources"
fi
previous_id=$(active_value deploy_id)
previous_sha=$(active_value commit_sha)
previous_id="${previous_id:-none}"
previous_sha="${previous_sha:-none}"
printf 'deploy_id=%s\ncommit_sha=%s\nprevious_deploy_id=%s\nprevious_commit_sha=%s\n' \
  "$RELEASE_ID" "$COMMIT_SHA" "$previous_id" "$previous_sha" > "$BACKUP_META"
chmod 600 "$BACKUP_META"

publish_resources() {
  rsync -a --checksum --safe-links \
    --exclude='*.html' --exclude='*.xml' --exclude='*.txt' \
    --exclude=.well-known/ --exclude=.htaccess --exclude=.user.ini --exclude=php.ini \
    --exclude="$MANIFEST" --exclude=.wellcar-release --exclude=.wellcar-backup --exclude=.wellcar-next-resources \
    "$STAGING/" "$WEB_ROOT/"
}

publish_documents() {
  local list
  list=$(mktemp)
  (cd -- "$STAGING" && find . -type f \( -name '*.html' -o -name '*.xml' -o -name '*.txt' \) -print | sort) > "$list"
  rsync -a --checksum --safe-links --files-from="$list" "$STAGING/" "$WEB_ROOT/"
  rm -f -- "$list"
}

if ! publish_resources || ! publish_documents || ! safe_sync "$STAGING/" "$WEB_ROOT/"; then
  printf 'Publish failed; restoring backup %s\n' "$RELEASE_ID" >&2
  restore_backup || printf 'Backup restore failed; manual intervention required\n' >&2
  exit 1
fi

[[ ! -L "$RELEASE_META" ]] || die "release metadata must not be a symlink"
printf 'deploy_id=%s\ncommit_sha=%s\n' "$RELEASE_ID" "$COMMIT_SHA" > "$RELEASE_META"
chmod 600 "$RELEASE_META"
write_active "$RELEASE_ID" "$COMMIT_SHA"

find "$STATE_DIR/backups" -mindepth 1 -maxdepth 1 -type d -printf '%T@ %p\n' |
  sort -nr | tail -n +$((MAX_BACKUPS + 1)) | cut -d' ' -f2- |
  while IFS= read -r old; do rm -rf --one-file-system -- "$old" "$old.meta"; done
find "$STATE_DIR/releases" -mindepth 1 -maxdepth 1 -type d -printf '%T@ %p\n' |
  sort -nr | tail -n +$((MAX_BACKUPS + 1)) | cut -d' ' -f2- |
  while IFS= read -r old; do rm -rf --one-file-system -- "$old" "$old.meta"; done

prune_old_next_resources() {
  local keep actual
  keep=$(mktemp)
  actual=$(mktemp)
  for manifest in "$STATE_DIR/releases"/*/.wellcar-manifest.sha256; do
    [[ -f "$manifest" ]] || continue
    cut -c 67- "$manifest" | grep '^\./_next/static/' || true
  done | sort -u > "$keep"
  for resource_list in "$STATE_DIR/backups"/*/.wellcar-next-resources; do
    [[ -f "$resource_list" ]] || continue
    cat "$resource_list"
  done | sort -u >> "$keep"
  [[ -d "$WEB_ROOT/_next/static" ]] || { rm -f -- "$keep" "$actual"; return 0; }
  (cd -- "$WEB_ROOT" && find ./_next/static -type f -print | sort) > "$actual"
  while IFS= read -r old; do
    grep -Fxq "$old" "$keep" || rm -f -- "$WEB_ROOT/${old#./}"
  done < "$actual"
  rm -f -- "$keep" "$actual"
}

prune_old_next_resources
printf 'Published release %s\n' "$RELEASE_ID"
