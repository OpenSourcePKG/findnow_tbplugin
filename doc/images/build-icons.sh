#!/usr/bin/env bash
#
# build-icons.sh — render the add-on icons from doc/images/findnow-icon.svg.
#
# Writes assets/chrome/content/images/findnow-<size>.png for every size listed in
# "icons" in assets/manifest.json. The PNGs are committed, so the add-on build
# does not need rsvg-convert. Run this only after changing the SVG source.
set -euo pipefail

cd "$(dirname "$0")/../.."

for size in 16 32 48 64 96 128; do
    rsvg-convert -w "$size" -h "$size" doc/images/findnow-icon.svg \
        -o "assets/chrome/content/images/findnow-$size.png"
done
