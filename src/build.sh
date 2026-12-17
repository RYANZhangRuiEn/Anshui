#!/bin/bash
set -eu
cd "$(dirname "$0")"
mkdir -p ../build
B="$(cd ../build && pwd)"
APP="$B/安睡.app"
C="$APP/Contents"
mkdir -p "$C/MacOS" "$C/Resources"
cat > "$B/page.swift" <<'PAGE'
let page = ####"""
<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';script-src 'unsafe-inline'">
<style>
PAGE
cat style.css >> "$B/page.swift"
cat >> "$B/page.swift" <<'PAGE'
</style><body><aside></aside><main><header class="space"></header><div id="content"></div></main><dialog></dialog><div id="tip" hidden></div><div id="toast" hidden></div><script>
PAGE
cat core.js ui.js >> "$B/page.swift"
cat >> "$B/page.swift" <<'PAGE'
</script></body></html>
"""####
PAGE
FLAGS=(-target arm64-apple-macosx14.0 -swift-version 5 -module-cache-path "$B/cache")
if [[ "${1:-}" = qa ]]; then
    swiftc "${FLAGS[@]}" -D QA main.swift "$B/page.swift" -o "$B/qa"
    exit
fi
swiftc "${FLAGS[@]}" -O main.swift "$B/page.swift" -o "$C/MacOS/Anshui"
cp Info.plist "$C/"
swiftc "${FLAGS[@]}" Icon.swift -o "$B/icon"
mkdir -p "$B/AppIcon.iconset"
"$B/icon" "$B/AppIcon.iconset"
iconutil -c icns "$B/AppIcon.iconset" -o "$C/Resources/AppIcon.icns"
codesign -s - --force --identifier cn.anshui.sleepreport "$APP"
codesign --verify --strict --deep "$APP"

