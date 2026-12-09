#!/usr/bin/env bash
set -euo pipefail

# Load environment variables
if [[ ! -f .env ]]; then
  echo "Error: .env file not found" >&2
  exit 1
fi
while IFS= read -r line || [[ -n "$line" ]]; do
  [[ -z "$line" || "$line" == \#* ]] && continue
  key="${line%%=*}"
  value="${line#*=}"
  value="${value#\"}" ; value="${value%\"}"
  value="${value#\'}" ; value="${value%\'}"
  export "$key=$value"
done < .env

if [[ -z "${FTP_USER:-}" || -z "${FTP_PASS:-}" || -z "${FTP_HOST:-}" ]]; then
  echo "Error: FTP_USER, FTP_PASS, and FTP_HOST must be set in .env" >&2
  exit 1
fi

FTP_DIR="${FTP_DIR:-/}"

# Create a temporary .netrc file for curl authentication
NETRC_FILE=$(mktemp)
trap 'rm -f "$NETRC_FILE"' EXIT
printf 'machine %s login %s password %s\n' "$FTP_HOST" "$FTP_USER" "$FTP_PASS" > "$NETRC_FILE"
chmod 600 "$NETRC_FILE"

echo "Uploading dist/ to ${FTP_HOST}${FTP_DIR} ..."

if [[ ! -f dist/sw.js || ! -f dist/index.html ]]; then
  echo "Error: dist/ is incomplete, run 'pnpm build' first" >&2
  exit 1
fi

# Upload order matters: index.html and sw.js must never point to files that aren't on the server yet.
# 1. everything else (hashed assets, icons, workbox runtime, push-sw.js), 2. index.html + manifest, 3. sw.js last.
LAST_FILES=(dist/manifest.webmanifest dist/index.html dist/sw.js)

{
  find dist -type f ! -path dist/manifest.webmanifest ! -path dist/index.html ! -path dist/sw.js | sort
  for file in "${LAST_FILES[@]}"; do
    [[ -f "$file" ]] && echo "$file"
  done
} | while read -r file; do
  remote_path="${FTP_DIR}${file#dist}"
  remote_dir="$(dirname "$remote_path")/"

  # Create remote directory
  curl -sSf --ftp-create-dirs --netrc-file "$NETRC_FILE" "ftp://${FTP_HOST}${remote_dir}" -Q "MKD ${remote_dir}" 2>/dev/null || true

  # Upload file
  echo "  ${file} -> ${remote_path}"
  curl -sS -T "$file" --netrc-file "$NETRC_FILE" "ftp://${FTP_HOST}${remote_path}"
done

echo "Deploy complete."
