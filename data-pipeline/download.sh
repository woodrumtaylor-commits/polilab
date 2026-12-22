#!/usr/bin/env bash
# Downloads every source file used by the two teaching datasets (read-only GETs, one per file).
# Usage: download.sh <raw-dir>      Existing files are kept, so re-running only fetches what is missing.
set -euo pipefail
RAW="${1:?usage: download.sh <raw-dir>}"
CPS=https://www2.census.gov/programs-surveys/cps
ACS=https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF

get() { # <subdirectory/file> <url>
  local out="$RAW/$1"
  mkdir -p "$(dirname "$out")"
  [ -s "$out" ] && return 0
  echo "GET $2"
  curl -sSf -L -A "Mozilla/5.0 (compatible; dataset-build)" -o "$out.part" "$2"
  mv "$out.part" "$out"
}

# CPS November 2024 Voting and Registration Supplement, documentation and published tables (P20 table package 587)
get cps/nov24pub.csv    "$CPS/datasets/2024/supp/nov24pub.csv"
get cpsdoc/cpsnov24.pdf "$CPS/techdocs/cpsnov24.pdf"
for t in 01_2024 02_2024_1 02_2024_2 02_2024_3 02_2024_4 02_2024_5 02_2024_6 03_2024 04a_2024 05_2024_1 \
         06_2024 08_2024 09_2024 10_2024 11_2024 12_2024 13_2024 14_2024; do
  get "p20/vote$t.xlsx" "$CPS/tables/p20/587/vote$t.xlsx"
done
# FEC official 2024 presidential results
get fec/2024presgeresults.pdf https://www.fec.gov/resources/cms-content/documents/2024presgeresults.pdf
# Census population estimates, Vintage 2024
get popest/NST-EST2024-ALLDATA.csv \
  https://www2.census.gov/programs-surveys/popest/datasets/2020-2024/state/totals/NST-EST2024-ALLDATA.csv
# American Community Survey 2024 1-year detailed tables (bulk summary files; the API needs a key, these do not)
for t in b01002 b03002 b05002 b15003 b17001 b19013 b25003; do
  get "acs/acsdt1y2024-$t.dat" "$ACS/data/1YRData/acsdt1y2024-$t.dat"
done
get acsdoc/shells.txt "$ACS/documentation/ACS20241YR_Table_Shells.txt"
get acsdoc/geos.txt   "$ACS/documentation/Geos20241YR.txt"
# Published ACS brief used only to check the income column
get acsbrief/income.pdf https://www2.census.gov/library/publications/2025/demo/acsbr-025.pdf

command -v pdftotext >/dev/null || { echo "pdftotext (poppler-utils) is required" >&2; exit 1; }
pdftotext -layout "$RAW/fec/2024presgeresults.pdf" "$RAW/fec/fec.txt" 2>/dev/null
pdftotext -layout "$RAW/acsbrief/income.pdf" "$RAW/acsbrief/income.txt" 2>/dev/null
