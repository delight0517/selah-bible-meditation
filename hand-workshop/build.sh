#!/bin/zsh
set -euo pipefail
root=${0:A:h}
repo=${root:h}
data_dir=${1:-${SELAH_HAND_WORKSHOP_DATA_DIR:-}}
if [[ -z "$data_dir" || ! -d "$data_dir" ]]; then
  print -u2 "Pass the existing Hand Workshop data directory as the first argument or SELAH_HAND_WORKSHOP_DATA_DIR."
  exit 2
fi
if pgrep -x HandWorkshop >/dev/null; then
  print -u2 "Close Selah Hand Workshop before replacing its app bundle."
  exit 2
fi
resources="$root/build-resources"
mkdir -p "$resources/modules"
for file in ApplicationIcon.icns baseline.js one-euro.js engine.js training-score.js learned-runtime.js; do
  cp -p "$root/$file" "$resources/$file"
done
for file in modules/decision-card.html modules/gesture-detector.js; do
  mkdir -p "$resources/${file:h}"
  cp -p "$root/$file" "$resources/$file"
done
for file in vendor/MediaPipe-LICENSE.txt vendor/OneEuroFilter.js vendor/gesture_recognizer.task; do
  cp -p "$root/$file" "$resources/$file:t"
done
xcodegen generate --spec "$root/project.yml" --project "$root" --project-root "$root"
xcodebuild -quiet -project "$root/SelahHandWorkshop.xcodeproj" -scheme SelahHandWorkshop -configuration Debug -destination 'platform=macOS' -derivedDataPath "$repo/work/hand-workshop-derived" build CODE_SIGNING_ALLOWED=YES DEVELOPMENT_TEAM=V3J8MR637G
product="$repo/work/hand-workshop-derived/Build/Products/Debug/Selah Hand Workshop.app"
destination="$data_dir/Selah Hand Workshop.app"
staging="$data_dir/.SelahHandWorkshop.stage.$$.app"
previous="$data_dir/.SelahHandWorkshop.previous.$$.app"
rollback="$data_dir/.codex-managed-selah-hand-workshop.rollback.app"
previous_valid=0
if [[ -d "$destination" ]] && codesign --verify --deep --strict "$destination" >/dev/null 2>&1; then
  previous_valid=1
fi
codesign --verify --deep --strict "$product"
ditto "$product" "$staging"
codesign --verify --deep --strict "$staging"
"$HOME/.codex/bin/workflow-control" verify-mac "$staging"
if [[ -d "$destination" ]]; then mv "$destination" "$previous"; fi
if ! mv "$staging" "$destination"; then
  if [[ -d "$previous" ]]; then mv "$previous" "$destination"; fi
  exit 1
fi
if ! codesign --verify --deep --strict "$destination" || ! "$HOME/.codex/bin/workflow-control" verify-mac "$destination"; then
  python3 -c 'import shutil,sys; shutil.rmtree(sys.argv[1],ignore_errors=True)' "$destination"
  if [[ -d "$previous" ]]; then mv "$previous" "$destination"; fi
  exit 1
fi
if [[ -d "$previous" ]]; then
  if (( previous_valid )) && [[ ! -e "$rollback" ]]; then
    mv "$previous" "$rollback"
  else
    python3 -c 'import shutil,sys; shutil.rmtree(sys.argv[1],ignore_errors=True)' "$previous"
  fi
fi
print "Built signed Debug app: $destination"
