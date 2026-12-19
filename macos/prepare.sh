#!/bin/sh
set -eu
cd "$(dirname "$0")"

# Reuse the phone artwork. Keep generated icons and game assets out of git.
icon="../ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png"
icons="Generated/MonsterCross.iconset"
mkdir -p "$icons"
for size in 16 32 128 256 512; do
  sips -z "$size" "$size" "$icon" --out "$icons/icon_${size}x${size}.png" >/dev/null
  double=$((size * 2))
  sips -z "$double" "$double" "$icon" --out "$icons/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$icons" -o Generated/MonsterCross.icns
xcodegen generate
