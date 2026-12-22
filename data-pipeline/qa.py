"""
Checks both packages and writes QA.md. Exits with an error if any check fails, except the listed known disagreements.

  python -I qa.py <raw dir> <public/datasets dir> <JSON from validate-packages.ts> <output QA.md>
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_cps2024 import STATES, load_universe  # noqa: E402
from build_states2024 import read_fec  # noqa: E402
from polilab_package import read_package  # noqa: E402

P20 = "https://www2.census.gov/programs-surveys/cps/tables/p20/587"
lines, failures, known_gaps, total_checks = [], [], [], 0


def section(title, text, *header):
    lines.extend(["", f"## {title}", "", text, ""])
    if header:
        lines.append("| " + " | ".join(header) + " |")
        lines.append("|" + "|".join("---" for _ in header) + "|")


def check(name, ours, published, tolerance, fmt="{:,.1f}", known=False):
    """One row: our figure, the published figure, and whether they agree within rounding."""
    global total_checks
    total_checks += 1
    ok = abs(ours - published) <= tolerance + 1e-9
    if not ok:
        (known_gaps if known else failures).append(f"{name}: {ours} vs {published}")
    cells = [name, fmt.format(ours), fmt.format(published), "yes" if ok else "NO"]
    lines.append("| " + " | ".join(cells) + " |")


def main(raw, datasets, app_json, output):
    raw = Path(raw)
    meta, columns = read_package(Path(datasets) / "cps2024")
    d = pd.DataFrame(columns)
    states_meta, states_columns = read_package(Path(datasets) / "states2024")
    s = pd.DataFrame(states_columns)
    s.index = list(STATES)
    source = load_universe(raw / "cps" / "nov24pub.csv")  # raw codes, same row order
    assert np.allclose(source.PWSSWGT / source.PWSSWGT.mean(), d.weight, rtol=1e-12, atol=0)
    persons = source.PWSSWGT / 1e7  # PWSSWGT has 4 implied decimals; now in thousands of people
    app = json.loads(Path(app_json).read_text())

    def sheet(name):
        return pd.read_excel(raw / "p20" / f"vote{name}_2024.xlsx" if "_" not in name else raw / "p20" / f"vote{name}.xlsx", header=None)

    def find(table, *path):
        """First row whose leading cells match (the estimates come before the margins of error)."""
        hit = table
        for i, text in enumerate(path):
            hit = hit[hit[i].astype(str).str.strip().str.lower() == text.lower()]
        return hit.iloc[0]

    def rate(mask, column):
        return 100 * d.weight[mask & (d[column] == 1)].sum() / d.weight[mask].sum()

    everyone = pd.Series(True, index=d.index)
    lines.extend([
        "# QA report", "",
        "Written by `qa.py`. \"Ours\" is computed from the finished packages in `public/datasets` (or from the raw source file where stated). "
        "\"Published\" is read from the official file named in each section. \"Agree\" means equal after rounding to the published precision."])

    # ---------------------------------------------------------------- national
    t1 = sheet("01")
    row = find(t1, "BOTH SEXES", "Total 18 years and over")
    section("cps2024: national totals (Census Bureau, Table 1)",
            f"Source: {P20}/vote01_2024.xlsx. Also stated in press release CB25-TPS.29 (April 30, 2025): 73.6% registered, 65.3% voted. "
            "Counts are in thousands, using the unscaled Census weight.", "Figure", "Ours", "Published", "Agree")
    voted, reg = d.voted_census == 1, d.registered_census == 1
    for name, mask, col in [
        ("Adult citizens", everyone, 3), ("Reported registered", reg, 4), ("Reported not registered", d.registered == 0, 6),
        ("No response to registration", d.registered.isna(), 8), ("Reported voted", voted, 10),
        ("Reported did not vote", d.voted == 0, 12), ("No response to voting", d.voted.isna(), 14)]:
        check(name + " (thousands)", persons[mask].sum(), row[col], 0.5, "{:,.0f}")
    check("Percent registered", rate(everyone, "registered_census"), row[5], 0.05)
    check("Percent voted", rate(everyone, "voted_census"), row[11], 0.05)

    # --------------------------------------------------------------- subgroups
    section("cps2024: published subgroup rates",
            "Percent of adult citizens, Census convention. Sources: Tables 1, 2, 3, 5, 6, 8, 9 and 11 in the same folder.",
            "Group (table)", "Ours", "Published", "Agree")
    t2, t5, t6, t8, t9, t11 = (sheet(x) for x in ("02_2024_1", "05_2024_1", "06", "08", "09", "11"))
    t3 = sheet("03")
    alone = {"02_2024_2": ("White alone", source.PTDTRACE == 1), "02_2024_4": ("Black alone", source.PTDTRACE == 2),
             "02_2024_5": ("Asian alone", source.PTDTRACE == 4)}
    groups = []
    for code, name in {1: "Male", 2: "Female"}.items():
        groups.append((f"{name} (2)", d.sex == code, find(t2, name, "Total 18 years and over"), 3))
    names = ["18 to 24 years", "25 to 34 years", "35 to 44 years", "45 to 54 years", "55 to 64 years", "65 to 74 years", "75 years and over"]
    for code, name in enumerate(names, 1):
        groups.append((f"{name} (1)", d.age7 == code, find(t1, "BOTH SEXES", name), 3))
    groups.append(("White, not Hispanic (2)", d.race == 1, find(sheet("02_2024_3"), "BOTH SEXES", "Total 18 years and over"), 3))
    groups.append(("Hispanic, any race (2)", d.race == 3, find(sheet("02_2024_6"), "BOTH SEXES", "Total 18 years and over"), 3))
    for file, (name, mask) in alone.items():
        groups.append((f"{name}, raw race code (2)", mask, find(sheet(file), "BOTH SEXES", "Total 18 years and over"), 3))
    for name, mask in [("High school graduate", d.educ == 2), ("Some college or associate's degree", d.educ == 3),
                       ("Bachelor's degree", d.educ == 4), ("Advanced degree", d.educ == 5)]:
        groups.append((f"{name} (5)", mask, find(t5, "BOTH SEXES", name), 3))
    groups.append(("Not in labor force (6)", d.employment >= 3, find(t6, "BOTH SEXES", "Not in labor force"), 3))
    groups.append(("Unemployed (6)", d.employment == 2, find(t6, "BOTH SEXES", "Unemployed"), 3))
    groups.append(("Government workers (6)", d.work_class == 3, find(t6, "BOTH SEXES", "Government workers"), 3))
    groups.append(("No disability (6)", d.disability == 0, find(t6, "DISABILITY STATUS3", "No Disability"), 3))
    groups.append(("Any disability (6)", d.disability == 1, find(t6, "DISABILITY STATUS3", "Any Disability"), 3))
    groups.append(("Owner-occupied home (8)", d.own_home == 1, find(t8, "OWNER-OCCUPIED UNITS", "All durations of residence"), 3))
    for code, name in enumerate(["Less than 1 year", "1 to 2 years", "3 to 4 years", "5 years or longer"], 1):
        groups.append((f"At address {name.lower()} (8)", d.residence == code, find(t8, "IN ALL OCCUPIED UNITS", name), 3))
    for k, (name, code) in enumerate({"NATIVE-BORN CITIZEN": 0, "NATURALIZED CITIZEN": 1}.items()):
        groups.append((f"{name.capitalize()} (11)", d.naturalized == code, find(t11, name, "All races"), 2))
    regions = t3[(t3[2] == "Total 18 years and over") & (t3[1].astype(str).str.upper() == "TOTAL")].iloc[:4]
    for code, (_, r) in enumerate(regions.iterrows(), 1):
        groups.append((f"{r[0].capitalize()} region (3)", d.region == code, r, 4))
    for name, mask, r, first in groups:
        # first = column of the citizen population; then registered n/%, not registered n/%, no response n/%, voted n/%
        check(f"{name}: % voted", rate(mask, "voted_census"), r[first + 8], 0.05)
        check(f"{name}: % registered", rate(mask, "registered_census"), r[first + 2], 0.05)

    # marital: published rows are finer, so combine published counts
    section("cps2024: marital status (Census Bureau, Table 9)", f"Source: {P20}/vote09_2024.xlsx. Published categories were combined to "
            "match ours by adding the published counts (thousands). Married and widowed do not match: the published table has about 82 thousand "
            "more widowed people and as many fewer in \"married, spouse absent\" (0.03% of adult citizens) than the public-use file. The file's two marital variables "
            "(PEMARITL and PRMARSTA) agree with each other and with our coding, so we kept the file's codes. We could not find the reason.", "Figure", "Ours", "Published", "Agree")
    total = t9[(t9[1] == "BOTH SEXES") & (t9[2] == "Total 18 years and over")]
    total = total.iloc[: len(total) // 2]
    published = {str(r[0]).upper(): r for _, r in total.iterrows()}
    print("Table 9 groups:", list(published))
    combos = {1: ("Married", lambda k: k.startswith("MARRIED")), 2: ("Widowed", lambda k: k.startswith("WIDOW")),
              3: ("Divorced or separated", lambda k: k.startswith(("DIVORCED", "SEPARATED"))), 4: ("Never married", lambda k: k.startswith("NEVER"))}
    for code, (name, match) in combos.items():
        rows = [r for k, r in published.items() if match(k)]
        assert rows, name
        for what, mask, col in [("citizens", everyone, 4), ("voted", voted, 11)]:
            check(f"{name}, {what} ({len(rows)} published rows)", persons[mask & (d.marital == code)].sum(), sum(r[col] for r in rows),
                  0.5 * len(rows) + 0.5, "{:,.0f}", known=code in (1, 2))

    # ----------------------------------------------------------------- reasons
    t10, t12, t14 = sheet("10"), sheet("12"), sheet("14")
    section("cps2024: reasons and methods (Census Bureau, Tables 10, 12 and 14)",
            "The published percentages keep \"don't know or refused\" in the denominator, while our variables treat those answers as missing. "
            "Here our categories are divided by the published denominator (all registered nonvoters, all registered, all voters), so they "
            "can be compared. In the app the same categories come out slightly larger because they add up to 100% without that group.",
            "Figure", "Ours", "Published", "Agree")

    def shares(prefix, variable, table, denominator, pairs, base_column=2):
        r = find(table, "Total")
        check(f"{prefix}: base (thousands)", persons[denominator].sum(), r[base_column], 0.5, "{:,.0f}")
        for code, cols in pairs.items():
            label = next(v["label"] for m in meta["variables"] if m["name"] == variable for v in m["values"] if v["code"] == code)
            ours = 100 * d.weight[denominator & (d[variable] == code)].sum() / d.weight[denominator].sum()
            check(f"{prefix}: {label}", ours, sum(r[c] for c in cols), 0.05 * len(cols))
    shares("Reason for not voting (10)", "why_not_voted", t10, (d.voted == 0) & reg,
           {1: [3], 2: [4], 3: [5], 4: [6], 5: [7], 6: [9], 7: [10], 8: [8, 11, 12], 9: [13]})
    shares("How registered (12)", "how_registered", t12, reg, {1: [3], 8: [4, 11], 3: [5], 4: [6], 6: [7], 2: [8], 7: [9], 5: [10]})
    shares("How voted (14)", "vote_method", t14, voted, {1: [3], 2: [4], 3: [5]})

    # ------------------------------------------------------------ unweighted
    section("cps2024: unweighted counts (technical documentation, Attachment 13)",
            "Source: https://www2.census.gov/programs-surveys/cps/techdocs/cpsnov24.pdf, pages 13-1 to 13-4.",
            "Count", "Ours", "Published", "Agree")
    tallies = [("Voted: yes", (d.voted == 1).sum(), 48387), ("Voted: no", (d.voted == 0).sum(), 14708),
               ("Registered, asked of nonvoters: no", (d.registered == 0).sum(), 8541),
               ("In person", (d.voted_by_mail == 0).sum(), 33886), ("By mail", (d.voted_by_mail == 1).sum(), 14283),
               ("On election day", (d.voted_early == 0).sum(), 20806), ("Before election day", (d.voted_early == 1).sum(), 27308),
               ("Not voted: illness or disability", (d.why_not_voted == 1).sum(), 770),
               ("Not registered: not interested", (d.why_not_registered == 1).sum(), 3681),
               ("Registered at a department of motor vehicles", (d.how_registered == 1).sum(), 15484),
               ("At address 5 years or longer", (d.residence == 4).sum(), 40676),
               ("Reported by self", (d.self_report == 1).sum(), 37991), ("Reported by other", (d.self_report == 0).sum(), 27020)]
    for name, ours, theirs in tallies:
        check(name, ours, theirs, 0, "{:,.0f}")

    # --------------------------------------------------------------- precision
    section("cps2024: size of the standard errors",
            "Information, not a pass/fail check. The app's standard errors use the weights only. The Census Bureau's also reflect the clustered "
            "sample design, so they are larger. Published standard error = published 90% margin of error / 1.645; margins are published "
            "to one decimal, so the ratio is approximate.", "Estimate", "App SE (points)", "Published SE (points)", "Published / app")
    t2_moe = t2[(t2[0] == "BOTH SEXES") & (t2[1] == "Total 18 years and over")].iloc[1]
    se = {r["variable"]: next(x["se"] for x in r["rows"] if x["code"] == 1) for r in app["analyses"]["describe"]}
    for name, variable, col in [("Percent voted", "voted_census", 11), ("Percent registered", "registered_census", 5)]:
        pub = t2_moe[col] / 1.645
        lines.append(f"| {name} | {se[variable]:.2f} | {pub:.2f} | {pub / se[variable]:.1f} |")

    # -------------------------------------------------------------- states: FEC
    votes = read_fec(raw / "fec" / "fec.txt")
    section("states2024: election results (Federal Election Commission)",
            "Source: https://www.fec.gov/resources/cms-content/documents/2024presgeresults.pdf. Our figures are sums over the 51 rows.",
            "Figure", "Ours", "Published", "Agree")
    check("Trump votes", votes.trump.sum(), 77302580, 0, "{:,.0f}")
    check("Harris votes", votes.harris.sum(), 75017613, 0, "{:,.0f}")
    check("Total votes, from total_votes", s.total_votes.sum() * 1e6, 155238302, 0.5, "{:,.0f}")
    check("Trump percent of all votes", (s.trump_pct * s.total_votes).sum() / s.total_votes.sum(), 49.80, 0.005, "{:.2f}")
    check("Harris percent of all votes", (s.harris_pct * s.total_votes).sum() / s.total_votes.sum(), 48.32, 0.005, "{:.2f}")
    check("Electoral votes, from electoral_votes", s.electoral_votes.sum(), 538, 0, "{:,.0f}")
    # Trump won Nebraska but 1 of its votes went to Harris; Harris won Maine but 1 of its votes went to Trump.
    won = s.electoral_votes.where(s.winner == 2, 0).sum() - votes.ev_harris[31] + votes.ev_trump[23]
    check("Trump electoral votes, from winner, adjusted for the Maine and Nebraska splits", won, 312, 0, "{:,.0f}")
    check("Harris electoral votes, same method", 538 - won, 226, 0, "{:,.0f}")
    whole = votes.drop([23, 31])
    check("States other than Maine and Nebraska whose electoral votes all went to the popular-vote winner",
          ((whole.trump > whole.harris) == (whole.ev_trump == whole.electoral)).sum(), 49, 0, "{:,.0f}")

    # --------------------------------------------------------------- states: CPS
    t4 = sheet("04a").iloc[6:57].reset_index(drop=True)
    assert [x.strip().upper() for x in t4[0]] == [x.upper() for x in STATES.values()]
    section("states2024: turnout and registration (Census Bureau, Table 4a)",
            f"Source: {P20}/vote04a_2024.xlsx. Percent of adult citizens. All 51 rows were compared.", "State", "Ours", "Published", "Agree")
    for column, col in (("turnout", 11), ("registration", 6)):
        for i, (code, name) in enumerate(STATES.items()):
            # s holds 2 decimals; recompute at full precision so rounding twice cannot matter
            check(f"{name}: {column}", rate(d.state == code, "voted_census" if column == "turnout" else "registered_census"), t4[col][i], 0.05)
    assert np.allclose(s.turnout, [round(rate(d.state == c, "voted_census"), 2) for c in STATES], atol=1e-9)

    # -------------------------------------------------------- states: pop and ACS
    section("states2024: population and ACS",
            "National figures rebuilt from our 51 rows, against the national row of the same official file. Percentages are averaged with "
            "population weights, which is exact for shares of residents.", "Figure", "Ours", "Published", "Agree")
    check("Population, sum of 51 rows (persons)", s.population.sum() * 1e6, 340110988, 0.5, "{:,.0f}")

    def national(table, *cols):
        t = pd.read_csv(raw / "acs" / f"acsdt1y2024-{table.lower()}.dat", sep="|", low_memory=False).set_index("GEO_ID").loc["0100000US"]
        return [float(t[f"{table}_E{c:03d}"]) for c in cols]
    acs = {c: pd.read_csv(raw / "acs" / f"acsdt1y2024-{c}.dat", sep="|", low_memory=False).set_index("GEO_ID")
           for c in ("b03002", "b05002", "b15003", "b17001", "b25003")}
    keys = [f"0400000US{c:02d}" for c in STATES]
    for column, table, parts in [("white_pct", "B03002", [3]), ("black_pct", "B03002", [4]), ("hispanic_pct", "B03002", [12]),
                                 ("foreign_born", "B05002", [13]), ("poverty", "B17001", [2]), ("college_pct", "B15003", [22, 23, 24, 25]),
                                 ("homeowner_pct", "B25003", [2])]:
        base = acs[table.lower()].loc[keys, f"{table}_E001"].astype(float).to_numpy()
        us = national(table, 1, *parts)
        check(f"{column}: United States ({table})", (s[column].to_numpy() * base).sum() / base.sum(), 100 * sum(us[1:]) / us[0], 0.005, "{:.2f}")

    lines.extend(["", "Median household income against the Census Bureau brief \"Household Income in States and Metropolitan Areas: 2024\" "
                  "(ACSBR-025, https://www2.census.gov/library/publications/2025/demo/acsbr-025.pdf), 2024 column of the state table:", "",
                  "| State | Ours | Published | Agree |", "|---|---|---|---|"])
    brief = {}
    for line in (raw / "acsbrief" / "income.txt").read_text(encoding="utf8").splitlines():
        for name in STATES.values():
            if line.strip().startswith(name + " ") and ". ." in line.replace("  ", " "):
                numbers = [x for x in line.replace("*", "").split() if x.replace(",", "").isdigit() and "," in x]
                if name not in brief:
                    big = [int(x.replace(",", "")) for x in numbers if int(x.replace(",", "")) > 30000]  # drops margins of error
                    if len(big) == 2:
                        brief[name] = big[1]
    print("income brief rows parsed:", len(brief), "missing:", [x for x in STATES.values() if x not in brief])
    for code, name in STATES.items():
        if name in brief:
            check(name, s.med_income[code] * 1000, brief[name], 0.5, "{:,.0f}")

    # ------------------------------------------------------------ loader, engine
    section("Package format: the app's loader against pandas",
            "`validate-packages.ts` loads each package with `loadDatasetFromDir` and reports the valid count and sum of every column. "
            "They are compared here with the same figures from an independent Python reader.", "Dataset", "Columns", "All counts equal", "All sums equal")
    for name, columns_, m in (("cps2024", columns, meta), ("states2024", states_columns, states_meta)):
        theirs = app["columns"][name]
        assert set(theirs) == set(columns_)
        counts = all(theirs[c]["validN"] == int((~np.isnan(x)).sum()) for c, x in columns_.items())
        meta_counts = all(v["validN"] == theirs[v["name"]]["validN"] for v in m["variables"])
        sums = all(np.isclose(theirs[c]["sum"], np.nansum(x), rtol=1e-12, atol=1e-9) for c, x in columns_.items())
        if not (counts and meta_counts and sums):
            failures.append(f"{name}: loader and pandas differ")
        lines.append(f"| {name} | {len(columns_)} | {'yes' if counts and meta_counts else 'NO'} | {'yes' if sums else 'NO'} |")

    results = []

    def compare(label, theirs, ours):
        gap = float(np.max(np.abs(np.asarray(theirs, float) - np.asarray(ours, float))))
        results.append((label, len(np.atleast_1d(theirs)), gap))
        if gap > 1e-6:
            failures.append(f"runAnalysis {label}: gap {gap}")
    a = app["analyses"]
    for r in a["describe"]:
        x = d[r["variable"]]
        w = d.weight[x.notna()]
        compare(f"Percents of {r['variable']}", [q["percent"] for q in r["rows"]], [100 * w[x == q["code"]].sum() / w.sum() for q in r["rows"]])
    for r in a["crosstab"]:
        compare(f"Percent voted_census by {r['col']}", r["votedPercent"], [rate(d[r["col"]] == c, "voted_census") for c in r["codes"]])
    for r in a["means"]:
        sub = d[[r["outcome"], r["group"], "weight"]].dropna()
        ours = [np.average(g[r["outcome"]], weights=g.weight) for g in (sub[sub[r["group"]] == c] for c in r["codes"])]
        compare(f"Mean {r['outcome']} by {r['group']}", [*r["means"], r["overall"]], [*ours, np.average(sub[r["outcome"]], weights=sub.weight)])
    for r in a["correlation"]:
        frame = d if r["dataset"] == "cps2024" else s.assign(weight=1.0)
        sub = frame[[r["x"], r["y"], "weight"]].dropna()
        cov = np.cov(sub[r["x"]], sub[r["y"]], aweights=sub.weight)
        compare(f"r and slope, {r['y']} on {r['x']} ({r['dataset']})", [r["r"], r["slope"]],
                [cov[0, 1] / np.sqrt(cov[0, 0] * cov[1, 1]), cov[0, 1] / cov[0, 0]])
        if r["dataset"] == "states2024" and r["labels"] != 51:
            failures.append("states2024: scatterplot points have no labels")
    r = a["logit"]
    sub = d[[r["outcome"], *r["predictors"], "weight"]].dropna()
    X, y, w = np.column_stack([np.ones(len(sub)), sub[r["predictors"]]]), sub[r["outcome"]].to_numpy(), sub.weight.to_numpy()
    beta = np.zeros(X.shape[1])
    for _ in range(30):  # Newton-Raphson
        p = 1 / (1 + np.exp(-X @ beta))
        beta += np.linalg.solve((X * (w * p * (1 - p))[:, None]).T @ X, X.T @ (w * (y - p)))
    compare("Logit coefficients, voted on age + educ_years + income_k", r["estimates"], beta)
    section("The app's engine against pandas/numpy", "Weighted results from `runAnalysis` against the same quantity computed independently in Python "
            "(states2024 is unweighted). Standard errors and tests are not covered here; the project checks those against R.",
            "Analysis", "Values compared", "Largest difference")
    lines.extend(f"| {label} | {k} | {gap:.1e} |" for label, k, gap in results)

    lines.extend([
        "", "## Not checked against a published figure", "",
        "- `veteran` turnout: the Bureau's Table 13 appears to use the file's separate veterans weight (PWVETWGT): its national totals differ slightly from "
        "every other table. We did not compare it.",
        "- `income`: published Table 7 covers family members only and shows unreported income separately, a different population from ours.",
        "- `work_class`: government workers match Table 6. The other categories differ from it by design (incorporated self-employed and nonprofit).",
        "- `why_not_registered`: no table compared. Its counts come from the same recoding code and one category was checked against the documentation.",
        "- `age`, `hours`, `children`, `household_size`, `metro`, `enrolled` and the approximate scales `educ_years` and `income_k`: no published "
        "figure for this population was compared.",
        "- `mail_pct` and `early_pct` by state: the Bureau publishes voting method nationally and by region in Table 14, not by state. The national figures "
        "match.",
        "- `pop_growth`, `median_age`: read directly from the official files; no second published source was compared."])
    lines.insert(3, "")
    lines.insert(4, f"Result: {total_checks} comparisons with published figures, {total_checks - len(failures) - len(known_gaps)} agree, "
                 f"{len(failures) + len(known_gaps)} do not (see marital status).")
    Path(output).write_text("\n".join(lines) + "\n", encoding="utf8")
    print(f"{total_checks} published-figure checks; known gaps: {len(known_gaps)}; failures: {failures or 'none'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main(*sys.argv[1:5])
