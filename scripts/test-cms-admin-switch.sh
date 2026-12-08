#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(mktemp -d "${TMPDIR:-/tmp}/wellcar-cms-switch.XXXXXX")"
trap 'rm -rf "$ROOT"' EXIT
SWITCH="$(cd "$(dirname "$0")" && pwd)/cms-admin-switch.sh"

mkdir -p "$ROOT/success/target" "$ROOT/success/staging"
printf 'old' > "$ROOT/success/target/version"
printf 'new' > "$ROOT/success/staging/version"
"$SWITCH" "$ROOT/success/target" "$ROOT/success/staging" "$ROOT/success/backup" >/dev/null
[[ "$(<"$ROOT/success/target/version")" == new ]]
[[ "$(<"$ROOT/success/backup/version")" == old ]]
[[ ! -e "$ROOT/success/staging" ]]

mkdir -p "$ROOT/failure/target" "$ROOT/failure/staging"
printf 'old' > "$ROOT/failure/target/version"
printf 'new' > "$ROOT/failure/staging/version"
cat > "$ROOT/failure/mv" <<'HELPER'
#!/usr/bin/env bash
set -Eeuo pipefail
count_file="${CMS_ADMIN_MOVE_COUNT:?}"
count=0
[[ -f "$count_file" ]] && count="$(<"$count_file")"
count=$((count + 1))
printf '%s' "$count" > "$count_file"
if [[ "$count" -eq 2 ]]; then exit 42; fi
exec mv "$@"
HELPER
chmod +x "$ROOT/failure/mv"
set +e
CMS_ADMIN_MOVE_COMMAND="$ROOT/failure/mv" CMS_ADMIN_MOVE_COUNT="$ROOT/failure/count" \
  "$SWITCH" "$ROOT/failure/target" "$ROOT/failure/staging" "$ROOT/failure/backup" >/dev/null 2>&1
status=$?
set -e
[[ "$status" -eq 42 ]]
[[ "$(<"$ROOT/failure/target/version")" == old ]]
[[ ! -e "$ROOT/failure/backup" ]]
[[ -d "$ROOT/failure/staging" ]]

printf 'CMS admin switch checks passed, including automatic restore\n'
