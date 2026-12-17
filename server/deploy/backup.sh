#!/bin/sh
set -eu
umask 077
: "${DATA_DIR:?Missing DATA_DIR}"
folder=$(node server/dist/backup.js)
printf 'Local snapshot %s\n' "$folder"
if [ -n "${RESTIC_REPOSITORY:-}" ]; then
  : "${RESTIC_PASSWORD_FILE:?Missing RESTIC_PASSWORD_FILE}"
  (cd "$folder" && restic backup --tag sishi .)
  date -u '+%Y-%m-%d %H:%M UTC' > "$DATA_DIR/last-offsite"
fi
