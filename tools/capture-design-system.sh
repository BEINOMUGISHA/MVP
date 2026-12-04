#!/usr/bin/env bash
#
# Captures the design system at three viewport widths using headless Chrome.
#
# Usage: bash tools/capture-design-system.sh
#
# Each shot is a viewport-sized capture (not a full-page strip) so the
# screenshots read like a specification sheet: one section per image.
#
# Two details make the captures deterministic:
#
#   • The gallery's `?only=<section>` parameter renders a single section with
#     the page chrome hidden, so the section starts at the top of the page and
#     no scrolling is involved.
#
#   • The app is rendered inside an iframe of an exact width
#     (`/__qa/capture-frame.html`). Chrome enforces a minimum window width of
#     around 500px on Windows, so a plain `--window-size=390,844` lays the
#     page out at the minimum and the screenshot ends up cropped instead of
#     rendered at 390px. The wrapper gives a true viewport.
#
# The raw captures are trimmed back to the viewport by tools/crop-captures.py.

set -u

CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
OUT_DIR="C:\\Users\\beino\\Desktop\\MVP\\docs\\screenshots"
BASE="http://localhost:3000"
SHOTS_DIR="/c/Users/beino/Desktop/MVP/docs/screenshots"
MANIFEST="C:/Users/beino/Desktop/MVP/.tmp/capture-manifest.json"

# The outer window has to stay above Chrome's minimum width.
PAD=60

export MSYS_NO_PATHCONV=1

mkdir -p "/c/Users/beino/Desktop/MVP/docs/screenshots"
mkdir -p "/c/Users/beino/Desktop/MVP/.tmp"
echo '[]' > "/c/Users/beino/Desktop/MVP/.tmp/capture-manifest.json"

capture() {
  local name="$1"
  local width="$2"
  local height="$3"
  local path="$4"

  # A fresh profile per capture. Sharing one profile leaves a stale
  # singleton lock behind if a run is interrupted, and the next Chrome start
  # then blocks forever.
  local profile="C:\\Users\\beino\\Desktop\\MVP\\.tmp\\chrome-${name}"
  local encoded
  encoded=$(printf '%s' "$path" | sed -e 's/?/%3F/g' -e 's/&/%26/g' -e 's/=/%3D/g')

  "$CHROME" \
    --headless=new \
    --disable-gpu \
    --no-sandbox \
    --hide-scrollbars \
    --force-device-scale-factor=1 \
    --user-data-dir="$profile" \
    --virtual-time-budget=12000 \
    --window-size="$((width + PAD)),$((height + PAD))" \
    --screenshot="${OUT_DIR}\\${name}.png" \
    "${BASE}/__qa/capture-frame.html?url=${encoded}&w=${width}&h=${height}" >/dev/null 2>&1

  rm -rf "/c/Users/beino/Desktop/MVP/.tmp/chrome-${name}" 2>/dev/null

  python - "$name" "$width" "$height" <<'PY'
import json, sys
name, width, height = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
path = "C:/Users/beino/Desktop/MVP/.tmp/capture-manifest.json"
with open(path, encoding="utf-8") as handle:
    manifest = json.load(handle)
manifest.append({"name": name, "width": width, "height": height})
with open(path, "w", encoding="utf-8") as handle:
    json.dump(manifest, handle, indent=2)
PY

  if [ -s "${SHOTS_DIR}/${name}.png" ]; then
    echo "OK   ${name}.png  (${width}x${height})"
  else
    echo "FAIL ${name}.png  (${width}x${height})"
  fi
}

# --- Desktop (1440 x 900) ---------------------------------------------------
capture "01-home-desktop"             1440 900 "/"
capture "02-design-system-brand"      1440 900 "/design-system?only=brand"
capture "03-design-system-colour"     1440 900 "/design-system?only=colour"
capture "04-design-system-typography" 1440 900 "/design-system?only=typography"
capture "05-design-system-spacing"    1440 900 "/design-system?only=spacing"
capture "06-design-system-radius"     1440 900 "/design-system?only=radius"
capture "07-design-system-shadows"    1440 900 "/design-system?only=shadows"
capture "08-design-system-buttons"    1440 900 "/design-system?only=buttons"
capture "09-design-system-forms"      1440 980 "/design-system?only=forms"
capture "10-design-system-dropdowns"  1440 900 "/design-system?only=dropdowns"
capture "11-design-system-cards"      1440 1000 "/design-system?only=cards"
capture "12-design-system-navigation" 1440 1000 "/design-system?only=navigation"
capture "13-design-system-dialogs"    1440 900 "/design-system?only=dialogs"
capture "14-design-system-notifications" 1440 900 "/design-system?only=notifications"
capture "15-design-system-loading"    1440 900 "/design-system?only=loading"
capture "16-design-system-states"     1440 1000 "/design-system?only=states"
capture "17-dashboard-desktop"        1440 1000 "/dashboard"

# --- Tablet (834 x 1112) ---------------------------------------------------
capture "18-home-tablet"              834 1112 "/"
capture "19-dashboard-tablet"         834 1112 "/dashboard"
capture "20-design-system-cards-tablet" 834 1112 "/design-system?only=cards"

# --- Mobile (390 x 844) ----------------------------------------------------
capture "21-home-mobile"               390 844 "/"
capture "22-dashboard-mobile"          390 844 "/dashboard"
capture "23-design-system-cards-mobile" 390 1000 "/design-system?only=cards"
capture "24-design-system-forms-mobile" 390 1200 "/design-system?only=forms"
capture "25-design-system-buttons-mobile" 390 900 "/design-system?only=buttons"
capture "26-design-system-states-mobile" 390 1100 "/design-system?only=states"

# --- Trim to the exact viewport -------------------------------------------
python "C:\\Users\\beino\\Desktop\\MVP\\tools\\crop-captures.py"

echo "--- done ---"
