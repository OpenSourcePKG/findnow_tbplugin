#!/usr/bin/env bash
#
# smoke-test.sh — run the FindNow save flow in a headless Thunderbird (Docker).
#
# Builds the add-on, replaces its background script with src/test/smoke.ts,
# starts Thunderbird with a fresh profile (Local Folders only), imports
# test/fixtures/message.eml into a new folder and checks:
#   - the checks reported by the smoke test (settings, displayed message,
#     subject, save flow, subfolder, last used directory, trash,
#     multiple messages, counters for common names and existing files),
#   - that umlauts in the subject are kept in the file name (#37), and
#   - that the written .eml matches the test message byte for byte.
#
# KEEP=1 keeps the temporary directory (profile, output) for debugging.
#
# Usage: test/smoke-test.sh            (TB_IMAGE=<image> to override the image)
set -euo pipefail

cd "$(dirname "$0")/.."

IMAGE="${TB_IMAGE:-thunderbird_findnow_addon_153_4_0esr}"
WORK="$(mktemp -d)"
[ -n "${KEEP:-}" ] && echo "==> Keeping $WORK" || trap 'rm -rf "$WORK"' EXIT

if ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
    echo "==> Building the Thunderbird image ..."
    docker compose build thunderbird
fi

echo "==> Building the add-on ..."
npx grunt >/dev/null

echo "==> Building the test add-on ..."
mkdir -p "$WORK/addon" "$WORK/profile/extensions" "$WORK/out/sub" "$WORK/out/multi"
cp -r dist/. "$WORK/addon/"
SMOKE_OUT="$WORK/addon/chrome" npx webpack --config test/webpack.smoke.js >/dev/null
node -e '
const fs = require("fs");
const file = process.argv[1];
const manifest = JSON.parse(fs.readFileSync(file));
manifest.background.scripts = ["chrome/smoke.js"];
manifest.permissions.push("accountsRead", "accountsFolders", "messagesImport");
fs.writeFileSync(file, JSON.stringify(manifest, null, 2));
' "$WORK/addon/manifest.json"
cp test/fixtures/message*.eml "$WORK/addon/"
(cd "$WORK/addon" && zip -qr "$WORK/profile/extensions/findnow@pegenau.de.xpi" .)

echo "==> Preparing the profile ..."
cp test/fixtures/message.eml "$WORK/message.eml"
cp test/fixtures/user.js "$WORK/profile/user.js"
chmod -R a+rwX "$WORK"

echo "==> Running Thunderbird ..."
docker run --rm -u 1000:1000 -e HOME=/tmp \
    -v "$WORK/profile:/profile" -v "$WORK/out:/out" "$IMAGE" \
    sh -c 'timeout 90 /opt/thunderbird/thunderbird --headless -profile /profile >/profile/tb.log 2>&1 &
           for i in $(seq 1 90); do [ -f /out/report.json ] && sleep 2 && break; sleep 1; done; true'

if [ ! -f "$WORK/out/report.json" ]; then
    echo "!! No report written. Thunderbird log (filtered):" >&2
    grep -v gtk_icon_theme "$WORK/profile/tb.log" | grep -iE "findnow|smoke|error" | head -40 >&2 || true
    exit 1
fi

echo "==> Results"
status=0
node -e '
const report = require(process.argv[1]);
let failed = 0;
for (const c of report.checks) {
    console.log(`${c.ok ? "PASS" : "FAIL"} ${c.name}${c.ok ? "" : ` -> ${JSON.stringify(c.detail)}`}`);
    if (!c.ok) failed++;
}
process.exit(failed ? 1 : 0);
' "$WORK/out/report.json" || status=1

eml="$(ls "$WORK/out/sub/"*.eml 2>/dev/null | head -n1 || true)"
if [ -z "$eml" ]; then
    echo "FAIL .eml written into the subfolder"; status=1
else
    echo "PASS .eml written into the subfolder: $(basename "$eml")"
    # Umlauts are valid in file names on Windows, Linux and macOS and must
    # not be replaced (#37).
    if [[ "$(basename "$eml")" == *"äöü"* ]]; then
        echo "PASS umlauts kept in the file name"
    else
        echo "FAIL umlauts kept in the file name"; status=1
    fi
    # Thunderbird adds X-Mozilla-* headers when it stores a message locally
    # and may normalize line endings; everything else must be byte-identical
    # (proves the raw source, incl. UTF-8, is written unchanged).
    grep -v '^X-Mozilla-' "$eml" | tr -d '\r' > "$WORK/saved.norm"
    tr -d '\r' < "$WORK/message.eml" > "$WORK/fixture.norm"
    if cmp -s "$WORK/saved.norm" "$WORK/fixture.norm"; then
        echo "PASS .eml matches the test message byte for byte (except X-Mozilla-* headers, line endings)"
    else
        echo "FAIL .eml differs from the test message"; status=1
        cmp "$WORK/saved.norm" "$WORK/fixture.norm" | head -3 || true
    fi
fi

exit "$status"
