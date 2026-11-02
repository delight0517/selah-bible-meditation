#!/bin/zsh
set -euo pipefail
root=${0:A:h}
repo=${root:h}
data_dir=${SELAH_HAND_WORKSHOP_DATA_DIR:-$HOME/Documents/Codex/2026-10-23/ai/outputs/HandWorkshop}
app="$data_dir/Selah Hand Workshop.app"
injection="$HOME/Applications/InjectionNext.app"
if [[ ! -d "$app" ]]; then
  print -u2 "Build once with: $root/build.sh '$data_dir'"
  exit 2
fi
"$HOME/.codex/bin/workflow-control" verify-mac "$injection"
"$HOME/.codex/bin/workflow-control" verify-mac "$app"
if ! /usr/bin/nc -z 127.0.0.1 8887 >/dev/null 2>&1; then
  open -a "$injection"
  for _ in {1..40}; do
    /usr/bin/nc -z 127.0.0.1 8887 >/dev/null 2>&1 && break
    sleep 0.25
  done
fi
if ! /usr/bin/nc -z 127.0.0.1 8887 >/dev/null 2>&1; then
  print -u2 "InjectionNext is not listening on 127.0.0.1:8887."
  exit 1
fi
node "$root/dev-sync.cjs" --target "$data_dir" --watch &
sync_pid=$!
trap 'kill "$sync_pid" 2>/dev/null || true' EXIT INT TERM
executable=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$app/Contents/Info.plist")
SELAH_HAND_WORKSHOP_DATA_DIR="$data_dir" INJECTION_PROJECT_ROOT="$root" "$app/Contents/MacOS/$executable"
