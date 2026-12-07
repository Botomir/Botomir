#!/usr/bin/env bash
# Download the word list used by the `missing-letters` command.
#
# Usage: scripts/fetch-dictionary.sh [destination]
#   destination defaults to $DICTIONARY_FILE, then ./words.txt
#
# gwicks.net only serves this file over plain HTTP, so the archive is pinned
# by SHA-256 and the script fails if the download does not match.
set -euo pipefail

URL='http://www.gwicks.net/textlists/english3.zip'
SHA256='30ae5714a14533bd1098a4fd86e0de86a8f1a16c1fb699cf7ca9b447dba7628c'
DEST="${1:-${DICTIONARY_FILE:-words.txt}}"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

curl -fsSL --retry 3 -o "$tmp/english3.zip" "$URL"

if command -v sha256sum >/dev/null 2>&1; then
    echo "$SHA256  $tmp/english3.zip" | sha256sum -c -
else
    echo "$SHA256  $tmp/english3.zip" | shasum -a 256 -c -
fi

mkdir -p "$(dirname "$DEST")"
unzip -p "$tmp/english3.zip" english3.txt > "$DEST"
echo "dictionary written to $DEST"
