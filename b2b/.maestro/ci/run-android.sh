#!/usr/bin/env bash
# Runs the Maestro suite on the already-booted Android emulator (CI only).
set -u
ROOT="$(pwd)"
OUT="$ROOT/e2e-out"; mkdir -p "$OUT/screens"
APK="$ROOT/b2b/android/app/build/outputs/apk/release/app-release.apk"
APP_ID=com.goldapp.amrutkumargovinddasllp

adb wait-for-device
adb install -r "$APK"
adb logcat -c

cd "$OUT/screens"
maestro test "$ROOT/b2b/.maestro" -e APP_ID=$APP_ID \
  --format junit --output "$OUT/report.xml" \
  --test-output-dir "$OUT/maestro" 2>&1 | tee "$OUT/maestro-console.txt"
STATUS=${PIPESTATUS[0]}

# Crash / JS error log for the app.
adb logcat -d > "$OUT/logcat-full.txt" || true
grep -E "FATAL EXCEPTION|AndroidRuntime|ReactNativeJS|E/ReactNative|ANR in" "$OUT/logcat-full.txt" > "$OUT/app-errors.txt" || true
echo "Exit status: $STATUS"
exit $STATUS
