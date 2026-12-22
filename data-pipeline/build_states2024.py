"""
Builds the "states2024" dataset package: 50 states and DC, one row each.

  python -I build_states2024.py <raw dir> <cps2024 package dir> <output package dir> <output VARIABLES.md>

Survey-based columns are computed from the finished cps2024 package, so the two datasets always agree.
"""
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_cps2024 import DIVISIONS, REGIONS, STATES  # noqa: E402
from polilab_package import read_package, write_package, write_variable_docs  # noqa: E402

POSTAL = dict(zip(
    "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC "
    "SD TN TX UT VT VA WA WV WI WY".split(), STATES))


def read_fec(path):
    """
    Popular and electoral votes by state from the text of the FEC results PDF (pdftotext -layout).
    Columns are located by the position of the candidate's name in each page header; every column is checked
    against the total printed at the foot of the page.
    """
    pages = Path(path).read_text(encoding="utf8").split("\f")
    electoral = {}
    for line in pages[0].splitlines():
        m = re.match(r"^([A-Z]{2})\s+(\d+)\s", line)
        if m:
            electoral[m[1]] = [int(m[2])] + [(int(x[0]), x.start()) for x in re.finditer(r"\d+", line)][1:]
    total = [int(x) for x in re.findall(r"\d+", next(x for x in pages[0].splitlines() if x.startswith("Total:")))]
    # The Trump column is left of the Harris column; the state rows show which one a lone number belongs to.
    header = next(x for x in pages[0].splitlines() if "DONALD J. TRUMP" in x)
    split = (header.index("DONALD J. TRUMP") + header.index("KAMALA D. HARRIS") + 16) // 2
    ev = pd.DataFrame({
        "electoral": {s: v[0] for s, v in electoral.items()},
        "ev_trump": {s: sum(x for x, at in v[1:] if at < split) for s, v in electoral.items()},
        "ev_harris": {s: sum(x for x, at in v[1:] if at >= split) for s, v in electoral.items()},
    })
    assert ev.sum().tolist() == total == [538, 312, 226] and (ev.electoral == ev.ev_trump + ev.ev_harris).all()

    def column(name):
        for page in pages[1:]:
            lines = page.splitlines()
            head = next((x for x in lines if x.startswith("STATE") and re.search(rf"\b{name}\b", x)), None)
            if head is None:
                continue
            center = head.index(name) + len(name) / 2

            def nearest(line):
                numbers = [(abs((m.start() + m.end()) / 2 - center), int(m[0].replace(",", "")))
                           for m in re.finditer(r"\d[\d,]*", line)]
                return min(numbers)[1]
            rows = {x[:2]: nearest(x) for x in lines if re.match(r"^[A-Z]{2}\s", x)}
            printed = nearest(next(x for x in lines if x.startswith("Total:")))
            assert len(rows) == 51 and sum(rows.values()) == printed, (name, len(rows), sum(rows.values()), printed)
            return pd.Series(rows)
        raise ValueError(f"no column {name}")

    votes = ev.assign(trump=column("TRUMP"), harris=column("HARRIS"), total=column("TOTAL VOTES"))
    votes.index = votes.index.map(POSTAL)
    return votes.sort_index()


def read_acs(raw, table):
    """State rows of one ACS 2024 1-year detailed table, estimates only, indexed by FIPS code."""
    d = pd.read_csv(raw / "acs" / f"acsdt1y2024-{table.lower()}.dat", sep="|", dtype={"GEO_ID": str}, low_memory=False)
    d = d[d.GEO_ID.str.fullmatch(r"0400000US\d\d")]
    d.index = d.GEO_ID.str[-2:].astype(int)
    d = d.loc[list(STATES), [c for c in d.columns if "_E" in c]].astype(float)
    assert (d.iloc[:, 0] > 0).all()
    return d


def main(raw, cps_dir, out_dir, docs):
    raw = Path(raw)
    fips = list(STATES)
    votes = read_fec(raw / "fec" / "fec.txt")
    assert list(votes.index) == fips

    pop = pd.read_csv(raw / "popest" / "NST-EST2024-ALLDATA.csv", dtype={"REGION": str, "DIVISION": str})
    pop = pop[(pop.SUMLEV == 40) & pop.STATE.isin(fips)].set_index("STATE").loc[fips]
    assert pop.NAME.tolist() == list(STATES.values())

    _, cps = read_package(cps_dir)
    cps = pd.DataFrame(cps)

    def survey(variable):
        """Weighted percent coded 1 among people with a value, by state, and the unweighted number of people."""
        d = cps[cps[variable].notna()]
        share = 100 * (d[variable] * d.weight).groupby(d.state).sum() / d.weight.groupby(d.state).sum()
        return share.loc[fips], d.groupby("state").size().loc[fips]

    place = cps.groupby("state")[["region", "division"]].agg(["min", "max"]).loc[fips]
    region, division = place[("region", "min")], place[("division", "min")]
    assert (region == place[("region", "max")]).all() and (division == place[("division", "max")]).all()
    assert (region == pop.REGION.astype(int)).all() and (division == pop.DIVISION.astype(int)).all()

    published = pd.read_excel(raw / "p20" / "vote04a_2024.xlsx", header=None).iloc[6:57]
    moe_reg, moe_vote = published[7].astype(float), published[12].astype(float)

    variables = []

    def add(name, label, level, topic, values, source, note=None, unit=None, categories=None):
        meta = {"name": name, "label": label, "level": level}
        if categories:
            meta["values"] = categories
        meta["topic"] = topic
        meta["source"] = source
        if note:
            meta["note"] = note
        if unit:
            meta["unit"] = unit
        variables.append((meta, np.asarray(values, dtype="float64")))

    def labels(mapping):
        return [{"code": code, "label": text} for code, text in mapping.items()]

    # --------------------------------------------------------- election results
    fec = ["FEC, Official 2024 Presidential General Election Results (2024presgeresults.pdf)"]
    pct = lambda count: (100 * count / votes.total).round(2)  # noqa: E731
    share_note = "Share of all votes cast for president in the state, including minor candidates and write-ins. Rounded to 2 decimals."
    add("trump_pct", "Vote for Trump (%)", "interval", "results", pct(votes.trump), fec, share_note, "percent")
    add("harris_pct", "Vote for Harris (%)", "interval", "results", pct(votes.harris), fec, share_note, "percent")
    add("other_pct", "Vote for all other candidates (%)", "interval", "results", pct(votes.total - votes.trump - votes.harris), fec,
        "Everything not cast for Trump or Harris: minor candidates, scattered write-ins and Nevada's \"None of these candidates\". "
        "Rounded to 2 decimals.", "percent")
    add("margin", "Trump margin over Harris (percentage points)", "interval", "results", pct(votes.trump - votes.harris), fec,
        "Trump's percent minus Harris's percent. Positive where Trump led, negative where Harris led. Rounded after subtracting, so "
        "it can differ by 0.01 from the two rounded percents.", "percentage points")
    add("winner", "Candidate who won the state", "nominal", "results", np.where(votes.trump > votes.harris, 2, 1), fec,
        "Winner of the statewide popular vote.",
        categories=[{"code": 1, "label": "Harris", "tone": "dem"}, {"code": 2, "label": "Trump", "tone": "rep"}])
    add("total_votes", "Votes cast for president (millions)", "interval", "results", (votes.total / 1e6).round(6), fec, None, "million votes")
    split = votes[(votes.ev_trump > 0) & (votes.ev_harris > 0)]
    add("electoral_votes", "Electoral votes", "interval", "results", votes.electoral, fec,
        "Number the state casts. Two states split theirs: " + " and ".join(
            f"{STATES[i]} ({r.ev_trump} Trump, {r.ev_harris} Harris)" for i, r in split.iterrows())
        + ". All others gave every electoral vote to the statewide winner.", "electoral votes")

    # ------------------------------------------------------- turnout (survey)
    turnout, people = survey("voted_census")
    registered, _ = survey("registered_census")
    mail, mail_n = survey("voted_by_mail")
    early, early_n = survey("voted_early")

    def smallest(counts):
        return f"{counts.min():,} ({STATES[counts.idxmin()]})"
    sampling = "A survey estimate with sampling error, not an official count. "
    base = ("Weighted percent of adult citizens, with people who gave no answer counted as {}, the Census Bureau's convention. The "
            f"smallest state sample is {smallest(people)}. " "The Bureau's published 90% margins of error run from {} to {} points.")
    add("turnout", "Turnout (% of adult citizens who voted)", "interval", "turnout", turnout.round(2),
        ["cps2024: voted_census (PES1)"], sampling + base.format("not voting", moe_vote.min(), moe_vote.max()), "percent")
    add("registration", "Registered to vote (% of adult citizens)", "interval", "turnout", registered.round(2),
        ["cps2024: registered_census (PES1, PES2)"], sampling + base.format("not registered", moe_reg.min(), moe_reg.max()), "percent")
    voters = "Weighted percent of voters who answered. The smallest state sample of voters is {}."
    add("mail_pct", "Voted by mail (% of voters)", "interval", "turnout", mail.round(2), ["cps2024: voted_by_mail (PES5)"],
        sampling + voters.format(smallest(mail_n)), "percent")
    add("early_pct", "Voted before Election Day (% of voters)", "interval", "turnout", early.round(2),
        ["cps2024: voted_early (PES6)"],
        sampling + "Counts early in-person and early mail votes. " + voters.format(smallest(early_n)), "percent")

    # -------------------------------------------------------------- population
    popest = ["Census Bureau, Vintage 2024 population estimates (NST-EST2024-ALLDATA.csv)"]
    add("population", "Population, 2024 (millions)", "interval", "people", pop.POPESTIMATE2024 / 1e6, popest,
        "Resident population on July 1, 2024 (POPESTIMATE2024).", "million people")
    add("pop_growth", "Population growth, 2020-2024 (%)", "interval", "people",
        (100 * (pop.POPESTIMATE2024 / pop.ESTIMATESBASE2020 - 1)).round(2), popest,
        "Percent change from the April 1, 2020 estimates base (ESTIMATESBASE2020) to July 1, 2024.", "percent")

    def acs(table, what):
        return [f"Census Bureau, American Community Survey 2024 1-year estimates, table {table} ({what})"]
    survey_note = " An American Community Survey estimate with sampling error."
    race = read_acs(raw, "B03002")
    race_note = "Percent of all residents, including children and noncitizens." + survey_note
    race_source = acs("B03002", "Hispanic or Latino Origin by Race")
    add("median_age", "Median age (years)", "interval", "people", read_acs(raw, "B01002").B01002_E001,
        acs("B01002", "Median Age by Sex"), "All residents, including children." + survey_note, "years")
    total = race.B03002_E001
    add("white_pct", "White, not Hispanic (%)", "interval", "people", (100 * race.B03002_E003 / total).round(2), race_source, race_note, "percent")
    add("black_pct", "Black, not Hispanic (%)", "interval", "people", (100 * race.B03002_E004 / total).round(2), race_source, race_note, "percent")
    add("hispanic_pct", "Hispanic, any race (%)", "interval", "people", (100 * race.B03002_E012 / total).round(2), race_source, race_note, "percent")
    born = read_acs(raw, "B05002")
    add("foreign_born", "Foreign-born (%)", "interval", "people", (100 * born.B05002_E013 / born.B05002_E001).round(2),
        acs("B05002", "Place of Birth by Nativity and Citizenship Status"), "Percent of all residents, citizens or not." + survey_note, "percent")

    # ----------------------------------------------------------------- economy
    add("med_income", "Median household income (thousands of dollars)", "interval", "economy",
        read_acs(raw, "B19013").B19013_E001 / 1000, acs("B19013", "Median Household Income in the Past 12 Months"),
        "In 2024 dollars." + survey_note, "thousand dollars")
    poor = read_acs(raw, "B17001")
    add("poverty", "People in poverty (%)", "interval", "economy", (100 * poor.B17001_E002 / poor.B17001_E001).round(2),
        acs("B17001", "Poverty Status in the Past 12 Months by Sex by Age"),
        "Percent of people for whom poverty status is determined." + survey_note, "percent")
    school = read_acs(raw, "B15003")
    degree = school[[f"B15003_E0{k}" for k in (22, 23, 24, 25)]].sum(axis=1)
    add("college_pct", "Bachelor's degree or more (% of people 25+)", "interval", "economy",
        (100 * degree / school.B15003_E001).round(2), acs("B15003", "Educational Attainment for the Population 25 Years and Over"),
        "Bachelor's, master's, professional and doctorate degrees." + survey_note, "percent")
    home = read_acs(raw, "B25003")
    add("homeowner_pct", "Owner-occupied homes (% of occupied homes)", "interval", "economy",
        (100 * home.B25003_E002 / home.B25003_E001).round(2), acs("B25003", "Tenure"), survey_note.strip(), "percent")

    # --------------------------------------------------------------- geography
    geo = ["Census Bureau regions and divisions (REGION and DIVISION in NST-EST2024-ALLDATA.csv)"]
    add("region", "Census region", "nominal", "geography", region, geo, categories=labels(REGIONS))
    add("division", "Census division", "nominal", "geography", division, geo, categories=labels(DIVISIONS))
    south = (region == 3).astype(float)
    outside = {10: "Delaware", 11: "the District of Columbia", 24: "Maryland", 54: "West Virginia"}
    assert all(south[i] == 1 for i in outside)
    add("south", "In the South", "nominal", "geography", south, geo,
        f"The Census Bureau's South region, {int(south.sum())} of the 51 rows. It is wider than many political definitions: it includes "
        + ", ".join(list(outside.values())[:-1]) + " and West Virginia.", categories=labels({0: "No", 1: "Yes"}))

    header = {
        "id": "states2024",
        "title": "The 50 states and DC in the 2024 election",
        "shortTitle": "States 2024",
        "description": (
            "One row for each state and the District of Columbia: official 2024 presidential results, turnout and voting methods "
            "from the Census Bureau's voting survey, and population, income and education. Rows are places, not people, so relationships here "
            "describe states and may not hold for individuals. Every state counts equally, whatever its size."),
        "citation": (
            "Federal Election Commission, \"Official 2024 Presidential General Election Results,\" January 16, 2025. "
            "U.S. Census Bureau, Current Population Survey, November 2024: Voting and Registration Supplement. "
            "U.S. Census Bureau, American Community Survey 1-Year Estimates, 2024. "
            "U.S. Census Bureau, State Population Estimates, Vintage 2024."),
        "sourceUrl": "https://www.fec.gov/resources/cms-content/documents/2024presgeresults.pdf",
        "sourceVersion": "FEC results dated January 16, 2025; CPS nov24pub.csv; ACS 2024 1-year; population estimates Vintage 2024",
        "license": (
            "Compiled from U.S. government publications. 17 U.S.C. 105(a): \"Copyright protection under this title is not available for any "
            "work of the United States Government\". The Census Bureau's catalog entries for the CPS voting supplement and the 2024 ACS "
            "detailed tables list the license https://creativecommons.org/publicdomain/zero/1.0/."),
        "n": len(fips),
        "rowLabels": list(STATES.values()),
        "topics": [
            {"id": "results", "label": "Election results"},
            {"id": "turnout", "label": "Turnout and voting methods"},
            {"id": "people", "label": "Population"},
            {"id": "economy", "label": "Income, education and housing"},
            {"id": "geography", "label": "Geography"},
        ],
    }
    write_package(out_dir, header, variables, [])
    meta, columns = read_package(out_dir)
    write_variable_docs(docs, meta, columns, [
        "One row per state plus the District of Columbia. No weights and no missing values. Download URLs for every source are in "
        "`download.sh` and README.md."])
    print(f"states2024: {meta['n']} rows, {len(meta['variables'])} variables")


if __name__ == "__main__":
    main(*sys.argv[1:5])
