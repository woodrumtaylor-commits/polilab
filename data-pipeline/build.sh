#!/usr/bin/env bash
# Rebuilds and checks both datasets. Usage: build.sh <python with requirements.txt installed>
set -euo pipefail
PY="${1:?usage: build.sh <python>}"
HERE="$(cd "$(dirname "$0")" && pwd)"
DATA="$HERE/../public/datasets"
RAW="$HERE/raw"
"$HERE/download.sh" "$RAW"
"$PY" -I -B "$HERE/build_cps2024.py" "$RAW/cps/nov24pub.csv" "$DATA/cps2024" "$HERE/cps2024-VARIABLES.md"
"$PY" -I -B "$HERE/build_states2024.py" "$RAW" "$DATA/cps2024" "$DATA/states2024" "$HERE/states2024-VARIABLES.md"
(cd "$HERE/.." && npx --no-install tsx data-pipeline/validate-packages.ts "$DATA" "$RAW/app-values.json" > /dev/null)
"$PY" -I -B "$HERE/qa.py" "$RAW" "$DATA" "$RAW/app-values.json" "$HERE/QA.md"
