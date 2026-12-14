#!/usr/bin/env bash
# Runs the Maestro suite on the already-booted Android emulator (CI only).
set -u
ROOT="$(pwd)"
OUT="$ROOT/e2e-out"; mkdir -p "$OUT/screens"
APK="$ROOT/b2b/android/app/build/outputs/apk/release/app-release.apk"
APP_ID=com.goldapp.amrutkumargovinddasllp
export MAESTRO_DRIVER_STARTUP_TIMEOUT=180000

adb wait-for-device
# Let the emulator settle, then clear any system "isn't responding" dialogs.
sleep 20
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1 || true
adb shell input keyevent KEYCODE_HOME || true
adb install -r "$APK"
adb logcat -c

# --- Launch diagnostics (printed into the job log) ---
echo "::group::Launch diagnostics"
adb shell am start -W -n $APP_ID/.MainActivity || true
sleep 25
echo "--- current focus ---"; adb shell dumpsys window | grep -E "mCurrentFocus|mFocusedApp" || true
echo "--- on-screen text after 25s ---"
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb shell cat /sdcard/ui.xml | grep -oE '(text|content-desc)="[^"]+"' | sort -u | head -60 || true
adb exec-out screencap -p > "$OUT/launch-25s.png" || true
echo "--- app errors so far ---"
adb logcat -d | grep -E "FATAL EXCEPTION|AndroidRuntime|ReactNativeJS|E/ReactNative|ANR in|SoLoader|UnsatisfiedLink" | head -80 || true
adb shell am force-stop $APP_ID || true
echo "::endgroup::"

cd "$OUT/screens"
maestro test "$ROOT/b2b/.maestro" -e APP_ID=$APP_ID \
  --format junit --output "$OUT/report.xml" \
  --test-output-dir "$OUT/maestro" 2>&1 | tee "$OUT/maestro-console.txt"
STATUS=${PIPESTATUS[0]}

# Crash / JS error log for the app.
adb logcat -d > "$OUT/logcat-full.txt" || true
grep -E "FATAL EXCEPTION|AndroidRuntime|ReactNativeJS|E/ReactNative|ANR in" "$OUT/logcat-full.txt" > "$OUT/app-errors.txt" || true
echo "::group::App errors during tests (first 150 lines)"
head -150 "$OUT/app-errors.txt" || true
echo "::endgroup::"
echo "Exit status: $STATUS"
exit $STATUS
