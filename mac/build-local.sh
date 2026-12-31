#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
dest="${1:-$PWD/build/CloudLab Works Access.app}"
if [ -e "$dest" ]; then echo "Choose a new output path." >&2; exit 1; fi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
exe="CloudLab Works Access"
app="$work/$exe.app/Contents"
mkdir -p "$app/MacOS" "$app/Resources/ui" "$work/AppIcon.iconset"
swiftc -O -swift-version 5 -target "$(uname -m)-apple-macos14.0" mac/main.swift mac/App.swift -o "$app/MacOS/$exe"
cp mac/Assets.xcassets/AppIcon.appiconset/*.png "$work/AppIcon.iconset/"
iconutil -c icns "$work/AppIcon.iconset" -o "$app/Resources/AppIcon.icns"
cp mac/Info.plist "$app/"
cp mac/PrivacyInfo.xcprivacy "$app/Resources/"
cp ui/index.html ui/style.css ui/mark.svg ui/model.js ui/app.js "$app/Resources/ui/"
codesign --force --sign - --options runtime --entitlements mac/Access.entitlements --timestamp=none "$work/$exe.app"
codesign --verify --deep --strict "$work/$exe.app"
mkdir -p "$(dirname "$dest")"
mv "$work/$exe.app" "$dest"
printf '%s\n' "$dest"
