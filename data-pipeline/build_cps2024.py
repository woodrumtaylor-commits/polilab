"""
Builds the "cps2024" dataset package: adult citizens in the CPS November 2024 Voting and Registration Supplement.

  python -I build_cps2024.py <nov24pub.csv> <output package dir> <output VARIABLES.md>

Codes, universes and question wording come from the technical documentation (cpsnov24.pdf, Attachments 6-8).
"""
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from polilab_package import read_package, write_package, write_variable_docs  # noqa: E402

STATES = {
    1: "Alabama", 2: "Alaska", 4: "Arizona", 5: "Arkansas", 6: "California", 8: "Colorado", 9: "Connecticut",
    10: "Delaware", 11: "District of Columbia", 12: "Florida", 13: "Georgia", 15: "Hawaii", 16: "Idaho",
    17: "Illinois", 18: "Indiana", 19: "Iowa", 20: "Kansas", 21: "Kentucky", 22: "Louisiana", 23: "Maine",
    24: "Maryland", 25: "Massachusetts", 26: "Michigan", 27: "Minnesota", 28: "Mississippi", 29: "Missouri",
    30: "Montana", 31: "Nebraska", 32: "Nevada", 33: "New Hampshire", 34: "New Jersey", 35: "New Mexico",
    36: "New York", 37: "North Carolina", 38: "North Dakota", 39: "Ohio", 40: "Oklahoma", 41: "Oregon",
    42: "Pennsylvania", 44: "Rhode Island", 45: "South Carolina", 46: "South Dakota", 47: "Tennessee",
    48: "Texas", 49: "Utah", 50: "Vermont", 51: "Virginia", 53: "Washington", 54: "West Virginia",
    55: "Wisconsin", 56: "Wyoming",
}
REGIONS = {1: "Northeast", 2: "Midwest", 3: "South", 4: "West"}
DIVISIONS = {
    1: "New England", 2: "Middle Atlantic", 3: "East North Central", 4: "West North Central", 5: "South Atlantic",
    6: "East South Central", 7: "West South Central", 8: "Mountain", 9: "Pacific",
}
NOT_INTERVIEWED = "people with no voting-supplement interview"

USED = """HRHHID HRHHID2 HRINTSTA HRMIS PRPERTYP PRTAGE PRCITSHP PRSUPINT PWSSWGT PES1 PES2 PES3 PES4 PES5 PES6 PES7 PRS8
PESCK4 PESEX PTDTRACE PEHSPNON PEAFEVER PRDISFLG PEEDUCA PESCHENR HEFAMINC HXFAMINC PEMLR PEIO1COW PEHRUSLT PEMARITL
PRNMCHLD HRNUMHOU HETENURE GTMETSTA GEREG GEDIV GESTFIPS""".split()


def load_universe(path):
    """
    Civilian U.S. citizens aged 18+ in interviewed households. This is the supplement's edited universe
    (PRTAGE >= 18 and PRCITSHP = 1-4) for people of type PRPERTYP = 2. The 330 adult citizens in the Armed Forces
    (PRPERTYP = 3) are dropped: they were not in the supplement (PRSUPINT = -1) and their weight is zero.
    """
    d = pd.read_csv(path, usecols=USED)
    keep = (d.HRINTSTA == 1) & (d.PRPERTYP == 2) & (d.PRTAGE >= 18) & d.PRCITSHP.isin([1, 2, 3, 4])
    d = d[keep].reset_index(drop=True)
    assert d.PRSUPINT.isin([1, 2]).all() and (d.PWSSWGT > 0).all()
    return d


def recode(series, mapping):
    """Maps source codes to new codes; every source code not listed becomes missing."""
    return series.map(mapping).to_numpy(dtype="float64")


def main(source, out_dir, docs):
    d = load_universe(source)
    n = len(d)
    variables = []

    def add(name, label, level, topic, values, source, categories=None, question=None, note=None, unit=None):
        meta = {"name": name, "label": label}
        if question:
            meta["question"] = question
        meta["level"] = level
        if categories:
            meta["values"] = [{"code": code, "label": text} for code, text in categories.items()]
        meta["topic"] = topic
        meta["source"] = source.split()
        if note:
            meta["note"] = note
        if unit:
            meta["unit"] = unit
        variables.append((meta, values))

    voted = d.PES1 == 1
    registered = voted | (d.PES2 == 1)
    asked = int(d.PES1.isin([1, 2, -2, -3]).sum())
    no_answer = int((~d.PES1.isin([1, 2])).sum())
    not_interviewed = int((d.PRSUPINT == 2).sum())
    q_vote = ("In any election, some people are not able to vote because they are sick or busy or have some other reason, "
              "and others do not want to vote. Did (you/name) vote in the election held on Tuesday, November 5, 2024?")
    q_reg = "(Were you/Was name) registered to vote in the November 5, 2024 election?"

    # ---------------------------------------------------------------- voting
    add("voted", "Voted in the November 2024 election", "nominal", "voting", recode(d.PES1, {1: 1, 2: 0}), "PES1",
        {0: "Did not vote", 1: "Voted"}, q_vote,
        f"People who answered yes or no. Missing for {no_answer:,} people: \"don't know\", refused, and {not_interviewed:,} "
        f"{NOT_INTERVIEWED}. Leaving them out makes turnout look higher than the Census Bureau's published rate: use "
        "voted_census for that. Answers are self-reports, or reports by another household member; they were not checked "
        "against voting records.")
    add("voted_census", "Voted (Census Bureau convention: no answer counts as not voting)", "nominal", "voting",
        voted.astype(float), "PES1", {0: "Did not vote or no answer", 1: "Voted"}, q_vote,
        "Everyone in the file. This is how the Census Bureau computes its published turnout rate of 65.3% of adult "
        "citizens: reported voters divided by all adult citizens, so people who did not know, refused or were not "
        "interviewed for the supplement stay in the denominator as if they had not voted.")
    add("vote_answer", "Answer to the voting question, including no answer", "nominal", "voting",
        recode(d.PES1, {1: 1, 2: 2, -2: 3, -3: 3, -1: 3}), "PES1 PRSUPINT",
        {1: "Yes, voted", 2: "No, did not vote", 3: "No answer"}, q_vote,
        f"\"No answer\" combines don't know ({int((d.PES1 == -2).sum()):,}), refused ({int((d.PES1 == -3).sum()):,}) and "
        f"{NOT_INTERVIEWED} ({not_interviewed:,}). Shows why voted and voted_census give different turnout rates.")
    method = np.select([(d.PES5 == 1) & (d.PES6 == 1), (d.PES5 == 1) & (d.PES6 == 2), d.PES5 == 2], [1, 2, 3], np.nan)
    q_mail = "Did (you/he/she) vote in person or did (you/he/she) vote by mail?"
    q_when = "Was that on election day or before election day?"
    add("vote_method", "How the ballot was cast", "nominal", "voting", method, "PES5 PES6",
        {1: "In person on Election Day", 2: "In person before Election Day", 3: "By mail"}, f"{q_mail} {q_when}",
        "Voters only. Same three groups as the Census Bureau's published Table 14: every mail ballot is in \"By mail\", "
        "whenever it was sent. In-person voters who did not say when they voted are missing.")
    add("voted_by_mail", "Voted by mail", "nominal", "voting", recode(d.PES5, {1: 0, 2: 1}), "PES5",
        {0: "In person", 1: "By mail"}, q_mail, "Voters only; don't know, refused and no response are missing.")
    add("voted_early", "Voted before Election Day", "nominal", "voting", recode(d.PES6, {1: 0, 2: 1}), "PES6",
        {0: "On Election Day", 1: "Before Election Day"}, q_when,
        "Voters only, in person and by mail together; don't know, refused and no response are missing.")
    add("why_not_voted", "Main reason for not voting", "nominal", "voting",
        recode(d.PES4, {1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 7: 6, 8: 7, 6: 8, 9: 8, 10: 8, 11: 9}), "PES4",
        {1: "Illness or disability", 2: "Out of town", 3: "Forgot", 4: "Not interested, vote wouldn't matter",
         5: "Too busy, schedule conflict", 6: "Didn't like candidates or issues", 7: "Registration problems",
         8: "Transportation, polling place or weather", 9: "Other reason"},
        "What was the main reason (you/name) did not vote?",
        "Asked only of people who said they were registered but did not vote; missing for everyone else. Category 8 combines three small "
        "answers: transportation problems, inconvenient hours or polling place or long lines, and bad weather.")
    add("self_report", "Answered the voting questions for themselves", "nominal", "voting",
        recode(d.PESCK4, {1: 1, 2: 0}), "PESCK4", {0: "Another household member answered", 1: "Answered for self"},
        "INTERVIEWER CHECK ITEM: Who reported for this person?",
        "One household member may answer for the others (a \"proxy\" report). Filled in by the interviewer, not asked. "
        f"Missing for {NOT_INTERVIEWED}.")

    # ---------------------------------------------------------- registration
    reg = np.select([registered, d.PES2 == 2], [1, 0], np.nan)
    add("registered", "Registered to vote in November 2024", "nominal", "registration", reg, "PES1 PES2",
        {0: "Not registered", 1: "Registered"}, q_reg,
        "Voters were not asked this question and are counted as registered. Missing for people who gave no yes/no answer or had no "
        "supplement interview. Use registered_census for the Census Bureau's published rate.")
    add("registered_census", "Registered (Census Bureau convention: no answer counts as not registered)", "nominal",
        "registration", registered.astype(float), "PES1 PES2",
        {0: "Not registered or no answer", 1: "Registered"}, q_reg,
        "Everyone in the file. This is how the Census Bureau computes its published registration rate of 73.6% of adult "
        "citizens: voters plus others who said they were registered, divided by all adult citizens.")
    add("how_registered", "How they last registered to vote", "nominal", "registration",
        recode(d.PES7, {1: 1, 6: 2, 3: 3, 4: 4, 8: 5, 5: 6, 7: 7, 2: 8, 9: 8}), "PES7",
        {1: "Motor vehicle office", 2: "Town, county or government office", 3: "By mail", 4: "Online",
         5: "At the polling place", 6: "School, hospital or campus", 7: "Registration drive", 8: "Other way"},
        "There are various places and ways people can register to vote. The last time (you/name) registered, how did "
        "(you/name) register to vote?",
        f"Registered people only. {int((d.PES7 == -2).sum()):,} registered people did not know and are missing, as are refusals. "
        f"\"Other way\" combines other ({int((d.PES7 == 9).sum()):,} people) and public assistance agencies "
        f"({int((d.PES7 == 2).sum()):,}).")
    add("why_not_registered", "Main reason for not being registered", "nominal", "registration",
        recode(d.PES3, {6: 1, 1: 2, 8: 3, 4: 4, 7: 5, 2: 6, 3: 7, 5: 8, 9: 8}), "PES3",
        {1: "Not interested in the election or politics", 2: "Missed the registration deadline", 3: "Not eligible to vote",
         4: "Permanent illness or disability", 5: "Vote would not make a difference",
         6: "Did not know where or how to register", 7: "Did not meet residency requirements", 8: "Other reason"},
        "Which of the following was the MAIN reason (you/name) (were/was) not registered to vote?",
        "Asked only of people who said they were not registered; missing for everyone else. \"Other reason\" "
        f"includes difficulty with English ({int((d.PES3 == 5).sum())} people).")

    # ---------------------------------------------------------- demographics
    add("age", "Age", "interval", "demographics", d.PRTAGE.astype(float), "PRTAGE", unit="years",
        note="Top-coded by the Census Bureau to protect privacy: 80 means 80 to 84, and 85 means 85 or older. The Bureau also masks some "
             "ages.")
    add("age4", "Age group (4 categories)", "ordinal", "demographics",
        pd.cut(d.PRTAGE, [17, 29, 44, 64, 99], labels=False) + 1.0, "PRTAGE",
        {1: "18-29", 2: "30-44", 3: "45-64", 4: "65 or older"}, note="Grouped from age.")
    add("age7", "Age group (7 categories)", "ordinal", "demographics",
        pd.cut(d.PRTAGE, [17, 24, 34, 44, 54, 64, 74, 99], labels=False) + 1.0, "PRTAGE",
        {1: "18-24", 2: "25-34", 3: "35-44", 4: "45-54", 5: "55-64", 6: "65-74", 7: "75 or older"},
        note="Grouped from age, using the age groups in the Census Bureau's published Table 1.")
    add("sex", "Sex", "nominal", "demographics", d.PESEX.astype(float), "PESEX", {1: "Male", 2: "Female"})
    race = np.select([d.PEHSPNON == 1, d.PTDTRACE == 1, d.PTDTRACE == 2, d.PTDTRACE == 4], [3, 1, 2, 4], 5)
    add("race", "Race and Hispanic origin", "nominal", "demographics", race.astype(float), "PEHSPNON PTDTRACE",
        {1: "White", 2: "Black", 3: "Hispanic", 4: "Asian", 5: "Other or multiracial"},
        note="Hispanic people of any race are in \"Hispanic\"; the other groups are non-Hispanic. White, Black and Asian "
             "mean that race only. \"Other or multiracial\" combines American Indian or Alaska Native, Native Hawaiian or "
             "Pacific Islander, and two or more races.")
    add("naturalized", "Became a citizen by naturalization", "nominal", "demographics",
        recode(d.PRCITSHP, {1: 0, 2: 0, 3: 0, 4: 1}), "PRCITSHP", {0: "Citizen from birth", 1: "Naturalized citizen"},
        note="Everyone in the file is a U.S. citizen. \"Citizen from birth\" combines people born in the United States, "
             "born in Puerto Rico or another U.S. island area, and born abroad to an American parent.")
    add("veteran", "Ever served on active duty", "nominal", "demographics", recode(d.PEAFEVER, {1: 1, 2: 0}), "PEAFEVER",
        {0: "No", 1: "Yes"}, "Did you ever serve on active duty in the U.S. Armed Forces?",
        "People serving in the Armed Forces now are not in the file.")
    add("disability", "Has a disability", "nominal", "demographics", recode(d.PRDISFLG, {1: 1, 2: 0}), "PRDISFLG",
        {0: "No", 1: "Yes"},
        note="Yes if any of six conditions was reported: serious difficulty hearing; seeing; concentrating, remembering "
             "or making decisions; walking or climbing stairs; or any difficulty dressing or bathing, or doing errands alone.")

    # ------------------------------------------------- education, income, work
    q_educ = "What is the highest level of school ... has completed or the highest degree ... has received?"
    educ = pd.cut(d.PEEDUCA, [30, 38, 39, 42, 43, 46], labels=False) + 1.0
    add("educ", "Education", "ordinal", "economic", educ, "PEEDUCA",
        {1: "Less than high school", 2: "High school graduate", 3: "Some college or associate degree",
         4: "Bachelor's degree", 5: "Advanced degree"}, q_educ,
        "Collapsed from 16 categories. High school graduate includes a GED. Advanced degree means a master's, professional "
        "or doctorate degree.")
    add("college", "Has a bachelor's degree or more", "nominal", "economic", (educ >= 4).astype(float), "PEEDUCA",
        {0: "No", 1: "Yes"}, q_educ, "Yes for the top two categories of educ.")
    years = {31: 0, 32: 2.5, 33: 5.5, 34: 7.5, 35: 9, 36: 10, 37: 11, 38: 12, 39: 12, 40: 13, 41: 14, 42: 14, 43: 16,
             44: 18, 45: 18, 46: 18}
    add("educ_years", "Years of schooling (approximate)", "interval", "economic", recode(d.PEEDUCA, years), "PEEDUCA",
        None, q_educ,
        "An approximation: the survey records the highest grade or degree, not years. Grades 9 to 12 keep their number and "
        "grouped lower grades take the midpoint (1st-4th = 2.5, 5th-6th = 5.5, 7th-8th = 7.5). High school graduate = 12, "
        "some college without a degree = 13, associate degree = 14, bachelor's = 16. All advanced degrees = 18, because "
        "their length varies.", "years")
    add("enrolled", "Enrolled in school (ages 18-54)", "nominal", "economic",
        np.where(d.PRTAGE <= 54, recode(d.PESCHENR, {1: 1, 2: 0}), np.nan), "PESCHENR", {0: "No", 1: "Yes"},
        "Last week, were you enrolled in a high school, college, or university?",
        "Asked only of people aged 16 to 54; missing for anyone 55 or older.")
    allocated = 100 * float((d.HXFAMINC != 0).mean())
    income_note = (
        "Total income of the family over the last 12 months. The Census Bureau filled in (\"allocated\") "
        f"this item for {allocated:.0f}% of people in this file whose family income was not reported, so treat it with caution.")
    add("income", "Family income", "ordinal", "economic",
        pd.cut(d.HEFAMINC, [0, 7, 11, 13, 14, 15, 16], labels=False) + 1.0, "HEFAMINC",
        {1: "Under $25,000", 2: "$25,000-$49,999", 3: "$50,000-$74,999", 4: "$75,000-$99,999", 5: "$100,000-$149,999",
         6: "$150,000 or more"}, note="Collapsed from 16 brackets. " + income_note)
    midpoints = {1: 2.5, 2: 6.25, 3: 8.75, 4: 11.25, 5: 13.75, 6: 17.5, 7: 22.5, 8: 27.5, 9: 32.5, 10: 37.5, 11: 45, 12: 55,
                 13: 67.5, 14: 87.5, 15: 125, 16: 150}
    top_share = 100 * d.PWSSWGT[d.HEFAMINC == 16].sum() / d.PWSSWGT.sum()
    add("income_k", "Family income (thousands of dollars, capped at 150)", "interval", "economic",
        recode(d.HEFAMINC, midpoints), "HEFAMINC", unit="thousand dollars",
        note="Midpoint of each of the 16 income brackets. The top bracket, \"$150,000 or more\", has no midpoint, so it is set "
             f"to 150, its lower limit. That is {top_share:.0f}% of adult citizens, so the mean understates true average income. " + income_note)
    add("employment", "Employment status", "nominal", "economic",
        recode(d.PEMLR, {1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 4, 7: 5}), "PEMLR",
        {1: "Employed", 2: "Unemployed", 3: "Retired", 4: "Disabled, not in labor force", 5: "Other, not in labor force"},
        note="Status in the week before the survey. Unemployed means on layoff or looking for work.")
    employed = d.PEMLR.isin([1, 2])
    add("work_class", "Type of employer", "nominal", "economic",
        np.where(employed, recode(d.PEIO1COW, {4: 1, 5: 2, 1: 3, 2: 3, 3: 3, 6: 4, 7: 4}), np.nan), "PEIO1COW PEMLR",
        {1: "Private company", 2: "Nonprofit", 3: "Government", 4: "Self-employed"},
        note="Main job of employed people; missing for everyone else and for the few unpaid family workers. Government "
             "combines federal, state and local. Self-employed includes people whose business is incorporated; the Census Bureau's published "
             "Table 6 counts those as private industry.")
    add("hours", "Usual hours worked per week, all jobs", "interval", "economic",
        np.where(employed & (d.PEHRUSLT >= 0), d.PEHRUSLT, np.nan), "PEHRUSLT",
        question="How many hours per week do you usually work at your main job? How many hours per week do you usually "
                 "work at your other (job/jobs)?",
        note=f"Employed people only. Missing for {int((employed & (d.PEHRUSLT == -4)).sum()):,} workers whose hours vary.", unit="hours")

    # -------------------------------------------------------------- household
    add("marital", "Marital status", "nominal", "household", recode(d.PEMARITL, {1: 1, 2: 1, 3: 2, 4: 3, 5: 3, 6: 4}),
        "PEMARITL", {1: "Married", 2: "Widowed", 3: "Divorced or separated", 4: "Never married"},
        note="Married includes people whose spouse lives elsewhere, unless they are separated.")
    add("married", "Married", "nominal", "household", recode(d.PEMARITL, {1: 1, 2: 1, 3: 0, 4: 0, 5: 0, 6: 0}), "PEMARITL",
        {0: "No", 1: "Yes"}, note="Yes for the first category of marital.")
    add("children", "Number of own children under 18 at home", "interval", "household", d.PRNMCHLD.astype(float), "PRNMCHLD",
        unit="children", note="The person's own children who live in the household. Other children living there are not counted.")
    add("parent", "Has own child under 18 at home", "nominal", "household", (d.PRNMCHLD > 0).astype(float), "PRNMCHLD",
        {0: "No", 1: "Yes"}, note="Yes if children is 1 or more. Parents whose children are grown or live elsewhere are \"No\".")
    add("household_size", "Number of people in the household", "interval", "household", d.HRNUMHOU.astype(float), "HRNUMHOU",
        unit="people")
    add("own_home", "Lives in an owned home", "nominal", "household", recode(d.HETENURE, {1: 1, 2: 0, 3: 0}), "HETENURE",
        {0: "Rented or rent-free", 1: "Owned"}, "Are your living quarters...",
        "Owned means owned or being bought by someone in the household, not necessarily this person. The other category "
        f"combines rented for cash and occupied without paying rent ({int((d.HETENURE == 3).sum())} people).")
    add("residence", "Time living at current address", "ordinal", "household", recode(d.PRS8, {1: 1, 2: 2, 3: 3, 4: 4}), "PRS8",
        {1: "Less than 1 year", 2: "1-2 years", 3: "3-4 years", 4: "5 years or longer"},
        "How long (have you/has name) lived at this address?",
        f"Asked at the end of the supplement. Missing for {NOT_INTERVIEWED} and {int(((d.PRS8 == -1) & (d.PRSUPINT == 1)).sum()):,} "
        "others with no recorded answer.")

    # ------------------------------------------------------------------ place
    add("metro", "Lives in a metropolitan area", "nominal", "place", recode(d.GTMETSTA, {1: 1, 2: 0}), "GTMETSTA",
        {0: "Nonmetropolitan", 1: "Metropolitan"},
        note=f"Missing for {int((d.GTMETSTA == 3).sum())} people whose area is not identified, to protect privacy.")
    add("region", "Census region", "nominal", "place", d.GEREG.astype(float), "GEREG", REGIONS)
    add("division", "Census division", "nominal", "place", d.GEDIV.astype(float), "GEDIV", DIVISIONS)
    per_state = d.groupby("GESTFIPS").size()
    add("state", "State", "nominal", "place", d.GESTFIPS.astype(float), "GESTFIPS", STATES,
        note=f"Coded with federal (FIPS) state codes. State samples run from {per_state.min():,} to {per_state.max():,} people, so "
             "estimates for small states are imprecise.")

    weight = d.PWSSWGT / d.PWSSWGT.mean()
    header = {
        "id": "cps2024",
        "title": "Who votes? Current Population Survey, November 2024 (teaching extract)",
        "shortTitle": "CPS 2024",
        "description": (
            f"{n:,} adult U.S. citizens from the Census Bureau's survey on the 2024 election: who registered, who voted, how and why "
            "not, with demographics, education, income, work, household and state. It does not ask about party or candidate choice. "
            "Confidence intervals and tests computed from this file use the weights but not the survey's clustered sample design, "
            "so they are too narrow: for national turnout, about two-thirds as wide as the Census Bureau's own margin of error."),
        "citation": (
            "Current Population Survey, November 2024: Voting and Registration Supplement [machine-readable data file] conducted "
            "by the Bureau of the Census for the Bureau of Labor Statistics. Washington: Bureau of the Census [producer and "
            "distributor], 2024."),
        "sourceUrl": "https://www.census.gov/data/datasets/time-series/demo/cps/cps-supp_cps-repwgt/cps-voting.html",
        "sourceVersion": "Public-use file nov24pub.csv; technical documentation cpsnov24.pdf",
        "license": (
            "U.S. government public-use data. The Census Bureau's catalog entry for this supplement (api.census.gov/data/2024/cps/"
            "voting/nov.json) says \"rights\": \"public\" and \"license\": \"https://creativecommons.org/publicdomain/zero/1.0/\". "
            "Recoded by PoliLab; per the Bureau, \"Conclusions drawn from any analysis of these data are the sole responsibility of the "
            "performing party.\""),
        "n": n,
        "rowLabels": None,
        "topics": [
            {"id": "voting", "label": "Voting"},
            {"id": "registration", "label": "Registration"},
            {"id": "demographics", "label": "Demographics"},
            {"id": "economic", "label": "Education, income and work"},
            {"id": "household", "label": "Household"},
            {"id": "place", "label": "Place"},
        ],
    }
    write_package(out_dir, header, variables, [(
        {"name": "weight", "label": "Person weight (Census final weight divided by its mean, so it averages 1)",
         "role": "default", "source": "PWSSWGT"}, weight.to_numpy())])
    meta, columns = read_package(out_dir)
    write_variable_docs(docs, meta, columns, [
        "Universe: civilian U.S. citizens aged 18 or older in interviewed households (`HRINTSTA` = 1, `PRPERTYP` = 2, "
        "`PRTAGE` >= 18, `PRCITSHP` = 1-4). Source names are the variable names in the Census Bureau's file. Any source code not "
        "mentioned (don't know, refused, no response, not in universe) is missing."])
    print(f"cps2024: {n:,} rows, {len(meta['variables'])} variables, supplement interviews {asked:,}")


if __name__ == "__main__":
    main(*sys.argv[1:4])
