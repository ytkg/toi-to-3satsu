#!/bin/sh
# Generate compact listing thumbnails from the approved source covers on macOS.
set -eu
cd "$(dirname "$0")/.."
mkdir -p covers/thumbs
for source in covers/*.*; do
  [ -f "$source" ] || continue
  file=${source##*/}
  target="covers/thumbs/${file%.*}.jpg"
  if [ ! -f "$target" ] || [ "$source" -nt "$target" ]; then
    sips -Z 128 -s format jpeg -s formatOptions 75 "$source" --out "$target" >/dev/null
  fi
done
