#!/usr/bin/env bash
# Boots an iPhone simulator, installs the Release simulator build and runs the
# Maestro suite (CI only).
set -u
ROOT="$(pwd)"
OUT="$ROOT/e2e-out"; mkdir -p "$OUT/screens"
APP="$ROOT/b2b/ios/build/Build/Products/Release-iphonesimulator/Amrut.app"
APP_ID=com.Amrutt
# CI Macs are slow to start the XCUITest driver; give it 4 minutes.
export MAESTRO_DRIVER_STARTUP_TIMEOUT=240000

UDID=$(xcrun simctl list devices available -j | python3 -c '
import json,sys
d=json.load(sys.stdin)["devices"]
c=[x for k,v in d.items() if "iOS" in k for x in v if x["name"].startswith("iPhone")]
pro=[x for x in c if "Pro" in x["name"] and "Max" not in x["name"]]
print((pro or c)[-1]["udid"])')
echo "Simulator: $UDID"
xcrun simctl boot "$UDID" || true
xcrun simctl bootstatus "$UDID" -b
xcrun simctl install "$UDID" "$APP"

# Capture the app's log (JS console + native errors) in the background.
xcrun simctl spawn "$UDID" log stream --style compact --level debug \
  --predicate 'process == "Amrut"' > "$OUT/app-log.txt" 2>&1 &
LOGPID=$!

# --- Launch diagnostics (printed into the job log) ---
echo "::group::Launch diagnostics"
xcrun simctl launch "$UDID" "$APP_ID" || true
sleep 25
xcrun simctl io "$UDID" screenshot "$OUT/launch-25s.png" || true
echo "--- on-screen text after 25s ---"
maestro --device "$UDID" hierarchy 2>/dev/null | grep -oE '"(accessibilityText|text|title)" *: *"[^"]+"' | sort -u | head -60 || true
xcrun simctl terminate "$UDID" "$APP_ID" || true
echo "--- app log so far (errors) ---"
grep -iE "error|exception|fatal|crash" "$OUT/app-log.txt" | head -60 || true
echo "::endgroup::"

cd "$OUT/screens"
maestro --device "$UDID" test "$ROOT/b2b/.maestro" -e APP_ID=$APP_ID \
  --format junit --output "$OUT/report.xml" \
  --test-output-dir "$OUT/maestro" 2>&1 | tee "$OUT/maestro-console.txt"
STATUS=${PIPESTATUS[0]}

kill $LOGPID 2>/dev/null || true
grep -iE "error|exception|fatal|crash" "$OUT/app-log.txt" > "$OUT/app-errors.txt" || true
mkdir -p "$OUT/crash-reports"
cp ~/Library/Logs/DiagnosticReports/Amrut* "$OUT/crash-reports/" 2>/dev/null || true
echo "::group::App errors during tests (first 150 lines)"
head -150 "$OUT/app-errors.txt" || true
ls "$OUT/crash-reports" || true
echo "::endgroup::"
# Failure screenshots, downscaled and base64-encoded into the job log so they
# can be read without downloading artifacts (decode between the markers).
echo "::group::Failure screenshots (base64)"
find "$OUT/maestro" "$OUT/screens" -name '*.png' \( -name '*❌*' -o -name '*fail*' -o -name 'dbg_*' \) 2>/dev/null | head -8 | while read -r f; do
  t=$(mktemp).jpg
  sips -Z 640 -s format jpeg -s formatOptions 50 "$f" --out "$t" >/dev/null 2>&1 || cp "$f" "$t"
  echo "=====IMG $(basename "$f")"; base64 -i "$t" | tr -d "\n"; echo; echo "=====END"
done
echo "::endgroup::"
echo "Exit status: $STATUS"
exit $STATUS
