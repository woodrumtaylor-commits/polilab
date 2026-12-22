# Data pipeline

Builds the two teaching datasets that ship with PoliLab, from U.S. government files only:

| Dataset | Rows | What it is |
|---|---|---|
| `cps2024` | 72,590 people | Adult U.S. citizens in the Census Bureau's November 2024 voting survey |
| `states2024` | 50 states and DC | Official 2024 presidential results, turnout, population, income, education |

Codebooks: [cps2024-VARIABLES.md](cps2024-VARIABLES.md), [states2024-VARIABLES.md](states2024-VARIABLES.md).
Checks against published figures: [QA.md](QA.md).

## Rebuild from scratch

Needs Python 3, Node (with `npm install` done), `curl` and `pdftotext` (poppler-utils). Downloads about 160 MB into `raw/`, which git ignores.

```
python3 -m venv data-pipeline/venv
data-pipeline/venv/bin/pip install -r data-pipeline/requirements.txt
data-pipeline/build.sh "$PWD/data-pipeline/venv/bin/python"
```

`build.sh` runs these steps and stops at the first error:

```
data-pipeline/download.sh data-pipeline/raw
PY="data-pipeline/venv/bin/python -I -B"
$PY data-pipeline/build_cps2024.py data-pipeline/raw/cps/nov24pub.csv public/datasets/cps2024 data-pipeline/cps2024-VARIABLES.md
$PY data-pipeline/build_states2024.py data-pipeline/raw public/datasets/cps2024 public/datasets/states2024 data-pipeline/states2024-VARIABLES.md
npx tsx data-pipeline/validate-packages.ts public/datasets data-pipeline/raw/app-values.json
$PY data-pipeline/qa.py data-pipeline/raw public/datasets data-pipeline/raw/app-values.json data-pipeline/QA.md
```

| File | Does |
|---|---|
| `download.sh` | One GET per source file. Every URL is in this script. |
| `polilab_package.py` | Reads and writes the package format in `src/lib/data/types.ts`; writes the codebooks |
| `build_cps2024.py`, `build_states2024.py` | Build the packages. All labels, recodes and notes are here. |
| `validate-packages.ts` | Loads the packages with the app's loader and runs analyses with the app's engine |
| `qa.py` | Compares everything with pandas and with published figures; writes `QA.md` |

## Sources

- **CPS November 2024 Voting and Registration Supplement**, public-use microdata:
  https://www2.census.gov/programs-surveys/cps/datasets/2024/supp/nov24pub.csv.
  Documentation: https://www2.census.gov/programs-surveys/cps/techdocs/cpsnov24.pdf
- **Published voting tables** (checks only): https://www2.census.gov/programs-surveys/cps/tables/p20/587/
- **FEC official 2024 presidential results**: https://www.fec.gov/resources/cms-content/documents/2024presgeresults.pdf
- **Census population estimates, Vintage 2024**:
  https://www2.census.gov/programs-surveys/popest/datasets/2020-2024/state/totals/NST-EST2024-ALLDATA.csv
- **American Community Survey 2024 1-year detailed tables**:
  https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/1YRData/.
  The Census API needs a key; these bulk files hold the same tables and do not.

## Decisions that affect the numbers

**Who is in `cps2024`.** Civilian U.S. citizens aged 18 or older in interviewed households. This includes 7,398 people whose household took part in the
main survey but who have no voting-supplement interview, because the Census Bureau keeps them in the denominator of its turnout rate. The 330 adult
citizens serving in the Armed Forces are left out: they were not in the supplement and their weight is zero.

**Two turnout rates.** Among people who gave a yes or no answer, 76.1% said they voted (`voted`). The Census Bureau's published figure is 65.3%
(`voted_census`), because it counts the 14.1% of adult citizens with no answer as if they had not voted. Registration works the same way: 86.1%
(`registered`) against 73.6% (`registered_census`). Use the `_census` versions to match published figures.

**Weight.** The documentation (page 3-1) says: "There is no supplement weight associated with the November 2024 Voting and Registration supplement. Use the
basic CPS weight, PWSSWGT (located in positions 613-622), for tallying the supplement items." `weight` is `PWSSWGT` divided by its mean over the rows kept.

**Standard errors are too small for `cps2024`.** The app uses the weights but not the survey's clustered sample design. For national turnout the Bureau's
published standard error is about 1.5 times the app's. Design-based errors would need the Bureau's replicate weights (nov24rep.csv), which are not included.

**Filled-in answers.** The Census Bureau fills in missing demographic items before release. We keep its values. This matters most for family income, filled in
for 20% of people here.

**Approximate scales.** `educ_years` and `income_k` turn categories into numbers for regression labs. Their notes give the mapping. `income_k` is capped at 150
because the top bracket is open-ended; no average was invented for it.

**One known mismatch.** Published Table 9 has about 82 thousand more widowed people, and as many fewer "married, spouse absent", than the public-use file. We
kept the file's codes. See QA.md.

## Public-use terms

- **CPS supplement.** The Census Bureau's own catalog entry, https://api.census.gov/data/2024/cps/voting/nov.json, says `"rights": "public"` and
  `"license": "https://creativecommons.org/publicdomain/zero/1.0/"`. The entry describes the API version of the supplement. The technical documentation has no
  separate licence statement; it says the Bureau "has reviewed this data product to ensure appropriate access, use, and disclosure avoidance protection of the
  confidential source data used to produce this product".
- **ACS detailed tables.** The catalog entry https://api.census.gov/data/2024/acs/acs1.json lists the same licence.
- **All federal sources**, including the FEC compilation. 17 U.S.C. 105(a), https://www.copyright.gov/title17/92chap1.html#105: "Copyright protection under this
  title is not available for any work of the United States Government". We found no separate licence statement for the FEC file.
- **Citing.** https://www.census.gov/about/policies/citation.html: "Data users who create their own estimates using data from disseminated tables and other data
  should cite the Census Bureau as the source of the original data only. Conclusions drawn from any analysis of these data are the sole responsibility of the
  performing party."
