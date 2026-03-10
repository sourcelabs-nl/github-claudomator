#!/usr/bin/env bash
# Extract markdown image URLs from text and download them to a temp directory.
# Outputs the directory path. Each image is saved as img-1.png, img-2.png, etc.
#
# Usage: IMAGE_DIR=$(echo "$MARKDOWN_TEXT" | ./download-images.sh)
# Returns empty string if no images found.
set -euo pipefail

TEXT=$(cat)

# Extract image URLs from markdown syntax: ![...](url) and HTML img tags: <img ... src="url" ...>
MD_URLS=$(echo "$TEXT" | grep -oE '!\[[^]]*\]\((https?://[^)]+)\)' | grep -oE 'https?://[^)]+' || true)
IMG_URLS=$(echo "$TEXT" | grep -oE '<img[^>]+src="(https?://[^"]+)"' | grep -oE 'https?://[^"]+' || true)
URLS=$(printf '%s\n%s' "$MD_URLS" "$IMG_URLS" | sort -u | grep -v '^$' || true)

if [ -z "$URLS" ]; then
  exit 0
fi

IMAGE_DIR=$(mktemp -d "${TMPDIR:-/tmp}/claude-images-XXXXXX")
INDEX=0

while IFS= read -r url; do
  [ -z "$url" ] && continue
  INDEX=$((INDEX + 1))

  # Determine extension from URL or default to png
  EXT="png"
  case "$url" in
    *.jpg|*.jpeg) EXT="jpg" ;;
    *.gif) EXT="gif" ;;
    *.webp) EXT="webp" ;;
    *.svg) EXT="svg" ;;
  esac

  DEST="$IMAGE_DIR/img-${INDEX}.${EXT}"
  curl -sL --max-time 10 -o "$DEST" "$url" 2>/dev/null || {
    rm -f "$DEST"
    continue
  }

  # Verify it's actually an image (check file has content)
  if [ ! -s "$DEST" ]; then
    rm -f "$DEST"
  fi
done <<< "$URLS"

# Only output dir if we downloaded at least one image
if ls "$IMAGE_DIR"/img-* >/dev/null 2>&1; then
  echo "$IMAGE_DIR"
else
  rm -rf "$IMAGE_DIR"
fi
