# QA report

Written by `qa.py`. "Ours" is computed from the finished packages in `public/datasets` (or from the raw source file where stated). "Published" is read from the official file named in each section. "Agree" means equal after rounding to the published precision.

Result: 291 comparisons with published figures, 287 agree, 4 do not (see marital status).

## cps2024: national totals (Census Bureau, Table 1)

Source: https://www2.census.gov/programs-surveys/cps/tables/p20/587/vote01_2024.xlsx. Also stated in press release CB25-TPS.29 (April 30, 2025): 73.6% registered, 65.3% voted. Counts are in thousands, using the unscaled Census weight.

| Figure | Ours | Published | Agree |
|---|---|---|---|
| Adult citizens (thousands) | 236,138 | 236,138 | yes |
| Reported registered (thousands) | 173,854 | 173,854 | yes |
| Reported not registered (thousands) | 28,009 | 28,009 | yes |
| No response to registration (thousands) | 34,275 | 34,275 | yes |
| Reported voted (thousands) | 154,308 | 154,308 | yes |
| Reported did not vote (thousands) | 48,480 | 48,480 | yes |
| No response to voting (thousands) | 33,351 | 33,351 | yes |
| Percent registered | 73.6 | 73.6 | yes |
| Percent voted | 65.3 | 65.3 | yes |

## cps2024: published subgroup rates

Percent of adult citizens, Census convention. Sources: Tables 1, 2, 3, 5, 6, 8, 9 and 11 in the same folder.

| Group (table) | Ours | Published | Agree |
|---|---|---|---|
| Male (2): % voted | 63.7 | 63.7 | yes |
| Male (2): % registered | 72.2 | 72.2 | yes |
| Female (2): % voted | 66.9 | 66.9 | yes |
| Female (2): % registered | 74.9 | 74.9 | yes |
| 18 to 24 years (1): % voted | 47.7 | 47.7 | yes |
| 18 to 24 years (1): % registered | 58.3 | 58.3 | yes |
| 25 to 34 years (1): % voted | 56.8 | 56.8 | yes |
| 25 to 34 years (1): % registered | 68.4 | 68.4 | yes |
| 35 to 44 years (1): % voted | 63.7 | 63.7 | yes |
| 35 to 44 years (1): % registered | 73.0 | 73.0 | yes |
| 45 to 54 years (1): % voted | 68.7 | 68.7 | yes |
| 45 to 54 years (1): % registered | 76.5 | 76.5 | yes |
| 55 to 64 years (1): % voted | 71.1 | 71.1 | yes |
| 55 to 64 years (1): % registered | 77.9 | 77.9 | yes |
| 65 to 74 years (1): % voted | 75.2 | 75.2 | yes |
| 65 to 74 years (1): % registered | 80.5 | 80.5 | yes |
| 75 years and over (1): % voted | 74.0 | 74.0 | yes |
| 75 years and over (1): % registered | 80.1 | 80.1 | yes |
| White, not Hispanic (2): % voted | 70.5 | 70.5 | yes |
| White, not Hispanic (2): % registered | 77.7 | 77.7 | yes |
| Hispanic, any race (2): % voted | 50.6 | 50.6 | yes |
| Hispanic, any race (2): % registered | 61.5 | 61.5 | yes |
| White alone, raw race code (2): % voted | 67.3 | 67.3 | yes |
| White alone, raw race code (2): % registered | 75.1 | 75.1 | yes |
| Black alone, raw race code (2): % voted | 59.6 | 59.6 | yes |
| Black alone, raw race code (2): % registered | 70.1 | 70.1 | yes |
| Asian alone, raw race code (2): % voted | 57.1 | 57.1 | yes |
| Asian alone, raw race code (2): % registered | 65.3 | 65.3 | yes |
| High school graduate (5): % voted | 52.5 | 52.5 | yes |
| High school graduate (5): % registered | 63.4 | 63.4 | yes |
| Some college or associate's degree (5): % voted | 67.4 | 67.4 | yes |
| Some college or associate's degree (5): % registered | 76.7 | 76.7 | yes |
| Bachelor's degree (5): % voted | 77.2 | 77.2 | yes |
| Bachelor's degree (5): % registered | 82.9 | 82.9 | yes |
| Advanced degree (5): % voted | 82.5 | 82.5 | yes |
| Advanced degree (5): % registered | 86.3 | 86.3 | yes |
| Not in labor force (6): % voted | 62.9 | 62.9 | yes |
| Not in labor force (6): % registered | 70.6 | 70.6 | yes |
| Unemployed (6): % voted | 53.1 | 53.1 | yes |
| Unemployed (6): % registered | 66.6 | 66.6 | yes |
| Government workers (6): % voted | 75.7 | 75.7 | yes |
| Government workers (6): % registered | 82.3 | 82.3 | yes |
| No disability (6): % voted | 66.0 | 66.0 | yes |
| No disability (6): % registered | 73.9 | 73.9 | yes |
| Any disability (6): % voted | 61.1 | 61.1 | yes |
| Any disability (6): % registered | 71.8 | 71.8 | yes |
| Owner-occupied home (8): % voted | 70.3 | 70.3 | yes |
| Owner-occupied home (8): % registered | 77.4 | 77.4 | yes |
| At address less than 1 year (8): % voted | 60.0 | 60.0 | yes |
| At address less than 1 year (8): % registered | 73.4 | 73.4 | yes |
| At address 1 to 2 years (8): % voted | 67.1 | 67.1 | yes |
| At address 1 to 2 years (8): % registered | 78.1 | 78.1 | yes |
| At address 3 to 4 years (8): % voted | 72.8 | 72.8 | yes |
| At address 3 to 4 years (8): % registered | 82.7 | 82.7 | yes |
| At address 5 years or longer (8): % voted | 78.8 | 78.8 | yes |
| At address 5 years or longer (8): % registered | 87.1 | 87.1 | yes |
| Native-born citizen (11): % voted | 66.2 | 66.2 | yes |
| Native-born citizen (11): % registered | 74.4 | 74.4 | yes |
| Naturalized citizen (11): % voted | 58.0 | 58.0 | yes |
| Naturalized citizen (11): % registered | 67.1 | 67.1 | yes |
| Northeast region (3): % voted | 66.3 | 66.3 | yes |
| Northeast region (3): % registered | 73.3 | 73.3 | yes |
| Midwest region (3): % voted | 68.8 | 68.8 | yes |
| Midwest region (3): % registered | 77.7 | 77.7 | yes |
| South region (3): % voted | 62.5 | 62.5 | yes |
| South region (3): % registered | 71.4 | 71.4 | yes |
| West region (3): % voted | 66.2 | 66.2 | yes |
| West region (3): % registered | 73.7 | 73.7 | yes |

## cps2024: marital status (Census Bureau, Table 9)

Source: https://www2.census.gov/programs-surveys/cps/tables/p20/587/vote09_2024.xlsx. Published categories were combined to match ours by adding the published counts (thousands). Married and widowed do not match: the published table has about 82 thousand more widowed people and as many fewer in "married, spouse absent" (0.03% of adult citizens) than the public-use file. The file's two marital variables (PEMARITL and PRMARSTA) agree with each other and with our coding, so we kept the file's codes. We could not find the reason.

| Figure | Ours | Published | Agree |
|---|---|---|---|
| Married, citizens (2 published rows) | 120,790 | 120,708 | NO |
| Married, voted (2 published rows) | 88,446 | 88,410 | NO |
| Widowed, citizens (1 published rows) | 14,250 | 14,333 | NO |
| Widowed, voted (1 published rows) | 9,473 | 9,509 | NO |
| Divorced or separated, citizens (2 published rows) | 28,099 | 28,099 | yes |
| Divorced or separated, voted (2 published rows) | 17,843 | 17,843 | yes |
| Never married, citizens (1 published rows) | 72,999 | 72,999 | yes |
| Never married, voted (1 published rows) | 38,546 | 38,546 | yes |

## cps2024: reasons and methods (Census Bureau, Tables 10, 12 and 14)

The published percentages keep "don't know or refused" in the denominator, while our variables treat those answers as missing. Here our categories are divided by the published denominator (all registered nonvoters, all registered, all voters), so they can be compared. In the app the same categories come out slightly larger because they add up to 100% without that group.

| Figure | Ours | Published | Agree |
|---|---|---|---|
| Reason for not voting (10): base (thousands) | 18,161 | 18,161 | yes |
| Reason for not voting (10): Illness or disability | 12.4 | 12.4 | yes |
| Reason for not voting (10): Out of town | 7.4 | 7.4 | yes |
| Reason for not voting (10): Forgot | 4.1 | 4.1 | yes |
| Reason for not voting (10): Not interested, vote wouldn't matter | 19.7 | 19.7 | yes |
| Reason for not voting (10): Too busy, schedule conflict | 17.8 | 17.8 | yes |
| Reason for not voting (10): Didn't like candidates or issues | 14.7 | 14.7 | yes |
| Reason for not voting (10): Registration problems | 3.6 | 3.6 | yes |
| Reason for not voting (10): Transportation, polling place or weather | 4.9 | 4.9 | yes |
| Reason for not voting (10): Other reason | 12.2 | 12.2 | yes |
| How registered (12): base (thousands) | 173,854 | 173,854 | yes |
| How registered (12): Motor vehicle office | 31.2 | 31.2 | yes |
| How registered (12): Other way | 4.5 | 4.5 | yes |
| How registered (12): By mail | 10.6 | 10.6 | yes |
| How registered (12): Online | 10.4 | 10.4 | yes |
| How registered (12): School, hospital or campus | 3.4 | 3.4 | yes |
| How registered (12): Town, county or government office | 12.9 | 12.9 | yes |
| How registered (12): Registration drive | 2.8 | 2.8 | yes |
| How registered (12): At the polling place | 5.1 | 5.1 | yes |
| How voted (14): base (thousands) | 154,308 | 154,308 | yes |
| How voted (14): In person on Election Day | 39.6 | 39.6 | yes |
| How voted (14): In person before Election Day | 30.7 | 30.7 | yes |
| How voted (14): By mail | 29.0 | 29.0 | yes |

## cps2024: unweighted counts (technical documentation, Attachment 13)

Source: https://www2.census.gov/programs-surveys/cps/techdocs/cpsnov24.pdf, pages 13-1 to 13-4.

| Count | Ours | Published | Agree |
|---|---|---|---|
| Voted: yes | 48,387 | 48,387 | yes |
| Voted: no | 14,708 | 14,708 | yes |
| Registered, asked of nonvoters: no | 8,541 | 8,541 | yes |
| In person | 33,886 | 33,886 | yes |
| By mail | 14,283 | 14,283 | yes |
| On election day | 20,806 | 20,806 | yes |
| Before election day | 27,308 | 27,308 | yes |
| Not voted: illness or disability | 770 | 770 | yes |
| Not registered: not interested | 3,681 | 3,681 | yes |
| Registered at a department of motor vehicles | 15,484 | 15,484 | yes |
| At address 5 years or longer | 40,676 | 40,676 | yes |
| Reported by self | 37,991 | 37,991 | yes |
| Reported by other | 27,020 | 27,020 | yes |

## cps2024: size of the standard errors

Information, not a pass/fail check. The app's standard errors use the weights only. The Census Bureau's also reflect the clustered sample design, so they are larger. Published standard error = published 90% margin of error / 1.645; margins are published to one decimal, so the ratio is approximate.

| Estimate | App SE (points) | Published SE (points) | Published / app |
|---|---|---|---|
| Percent voted | 0.21 | 0.30 | 1.5 |
| Percent registered | 0.19 | 0.30 | 1.6 |

## states2024: election results (Federal Election Commission)

Source: https://www.fec.gov/resources/cms-content/documents/2024presgeresults.pdf. Our figures are sums over the 51 rows.

| Figure | Ours | Published | Agree |
|---|---|---|---|
| Trump votes | 77,302,580 | 77,302,580 | yes |
| Harris votes | 75,017,613 | 75,017,613 | yes |
| Total votes, from total_votes | 155,238,302 | 155,238,302 | yes |
| Trump percent of all votes | 49.80 | 49.80 | yes |
| Harris percent of all votes | 48.32 | 48.32 | yes |
| Electoral votes, from electoral_votes | 538 | 538 | yes |
| Trump electoral votes, from winner, adjusted for the Maine and Nebraska splits | 312 | 312 | yes |
| Harris electoral votes, same method | 226 | 226 | yes |
| States other than Maine and Nebraska whose electoral votes all went to the popular-vote winner | 49 | 49 | yes |

## states2024: turnout and registration (Census Bureau, Table 4a)

Source: https://www2.census.gov/programs-surveys/cps/tables/p20/587/vote04a_2024.xlsx. Percent of adult citizens. All 51 rows were compared.

| State | Ours | Published | Agree |
|---|---|---|---|
| Alabama: turnout | 58.7 | 58.7 | yes |
| Alaska: turnout | 62.1 | 62.1 | yes |
| Arizona: turnout | 61.7 | 61.7 | yes |
| Arkansas: turnout | 52.8 | 52.8 | yes |
| California: turnout | 64.7 | 64.7 | yes |
| Colorado: turnout | 70.1 | 70.1 | yes |
| Connecticut: turnout | 66.3 | 66.3 | yes |
| Delaware: turnout | 69.8 | 69.8 | yes |
| District of Columbia: turnout | 79.5 | 79.5 | yes |
| Florida: turnout | 60.3 | 60.3 | yes |
| Georgia: turnout | 64.4 | 64.4 | yes |
| Hawaii: turnout | 58.5 | 58.5 | yes |
| Idaho: turnout | 65.2 | 65.2 | yes |
| Illinois: turnout | 65.9 | 65.9 | yes |
| Indiana: turnout | 60.7 | 60.7 | yes |
| Iowa: turnout | 71.8 | 71.8 | yes |
| Kansas: turnout | 70.7 | 70.7 | yes |
| Kentucky: turnout | 67.7 | 67.7 | yes |
| Louisiana: turnout | 58.0 | 58.0 | yes |
| Maine: turnout | 67.1 | 67.1 | yes |
| Maryland: turnout | 71.1 | 71.1 | yes |
| Massachusetts: turnout | 68.9 | 68.9 | yes |
| Michigan: turnout | 72.3 | 72.3 | yes |
| Minnesota: turnout | 75.9 | 75.9 | yes |
| Mississippi: turnout | 68.9 | 68.9 | yes |
| Missouri: turnout | 69.5 | 69.5 | yes |
| Montana: turnout | 69.2 | 69.2 | yes |
| Nebraska: turnout | 67.4 | 67.4 | yes |
| Nevada: turnout | 66.9 | 66.9 | yes |
| New Hampshire: turnout | 71.9 | 71.9 | yes |
| New Jersey: turnout | 72.5 | 72.5 | yes |
| New Mexico: turnout | 66.0 | 66.0 | yes |
| New York: turnout | 59.2 | 59.2 | yes |
| North Carolina: turnout | 64.6 | 64.6 | yes |
| North Dakota: turnout | 71.2 | 71.2 | yes |
| Ohio: turnout | 67.4 | 67.4 | yes |
| Oklahoma: turnout | 59.7 | 59.7 | yes |
| Oregon: turnout | 75.3 | 75.3 | yes |
| Pennsylvania: turnout | 69.7 | 69.7 | yes |
| Rhode Island: turnout | 70.0 | 70.0 | yes |
| South Carolina: turnout | 62.7 | 62.7 | yes |
| South Dakota: turnout | 58.9 | 58.9 | yes |
| Tennessee: turnout | 64.8 | 64.8 | yes |
| Texas: turnout | 57.9 | 57.9 | yes |
| Utah: turnout | 66.9 | 66.9 | yes |
| Vermont: turnout | 71.7 | 71.7 | yes |
| Virginia: turnout | 72.9 | 72.9 | yes |
| Washington: turnout | 70.0 | 70.0 | yes |
| West Virginia: turnout | 59.5 | 59.5 | yes |
| Wisconsin: turnout | 72.2 | 72.2 | yes |
| Wyoming: turnout | 63.8 | 63.8 | yes |
| Alabama: registration | 68.9 | 68.9 | yes |
| Alaska: registration | 78.3 | 78.3 | yes |
| Arizona: registration | 69.0 | 69.0 | yes |
| Arkansas: registration | 64.7 | 64.7 | yes |
| California: registration | 72.9 | 72.9 | yes |
| Colorado: registration | 73.8 | 73.8 | yes |
| Connecticut: registration | 72.2 | 72.2 | yes |
| Delaware: registration | 77.4 | 77.4 | yes |
| District of Columbia: registration | 85.1 | 85.1 | yes |
| Florida: registration | 67.0 | 67.0 | yes |
| Georgia: registration | 70.8 | 70.8 | yes |
| Hawaii: registration | 67.6 | 67.6 | yes |
| Idaho: registration | 71.2 | 71.2 | yes |
| Illinois: registration | 76.8 | 76.8 | yes |
| Indiana: registration | 73.7 | 73.7 | yes |
| Iowa: registration | 80.6 | 80.6 | yes |
| Kansas: registration | 79.8 | 79.8 | yes |
| Kentucky: registration | 80.5 | 80.5 | yes |
| Louisiana: registration | 66.0 | 66.0 | yes |
| Maine: registration | 74.0 | 74.0 | yes |
| Maryland: registration | 80.4 | 80.4 | yes |
| Massachusetts: registration | 75.4 | 75.4 | yes |
| Michigan: registration | 80.8 | 80.8 | yes |
| Minnesota: registration | 83.6 | 83.6 | yes |
| Mississippi: registration | 81.0 | 81.0 | yes |
| Missouri: registration | 79.5 | 79.5 | yes |
| Montana: registration | 73.8 | 73.8 | yes |
| Nebraska: registration | 73.8 | 73.8 | yes |
| Nevada: registration | 73.5 | 73.5 | yes |
| New Hampshire: registration | 78.1 | 78.1 | yes |
| New Jersey: registration | 81.9 | 81.9 | yes |
| New Mexico: registration | 76.1 | 76.1 | yes |
| New York: registration | 66.2 | 66.2 | yes |
| North Carolina: registration | 69.8 | 69.8 | yes |
| North Dakota: registration | 78.6 | 78.6 | yes |
| Ohio: registration | 75.1 | 75.1 | yes |
| Oklahoma: registration | 70.5 | 70.5 | yes |
| Oregon: registration | 83.0 | 83.0 | yes |
| Pennsylvania: registration | 75.7 | 75.7 | yes |
| Rhode Island: registration | 79.5 | 79.5 | yes |
| South Carolina: registration | 73.3 | 73.3 | yes |
| South Dakota: registration | 70.7 | 70.7 | yes |
| Tennessee: registration | 75.1 | 75.1 | yes |
| Texas: registration | 69.1 | 69.1 | yes |
| Utah: registration | 74.7 | 74.7 | yes |
| Vermont: registration | 77.2 | 77.2 | yes |
| Virginia: registration | 79.6 | 79.6 | yes |
| Washington: registration | 77.1 | 77.1 | yes |
| West Virginia: registration | 73.8 | 73.8 | yes |
| Wisconsin: registration | 76.3 | 76.3 | yes |
| Wyoming: registration | 69.3 | 69.3 | yes |

## states2024: population and ACS

National figures rebuilt from our 51 rows, against the national row of the same official file. Percentages are averaged with population weights, which is exact for shares of residents.

| Figure | Ours | Published | Agree |
|---|---|---|---|
| Population, sum of 51 rows (persons) | 340,110,988 | 340,110,988 | yes |
| white_pct: United States (B03002) | 56.27 | 56.27 | yes |
| black_pct: United States (B03002) | 11.75 | 11.75 | yes |
| hispanic_pct: United States (B03002) | 20.00 | 20.00 | yes |
| foreign_born: United States (B05002) | 14.77 | 14.77 | yes |
| poverty: United States (B17001) | 12.15 | 12.15 | yes |
| college_pct: United States (B15003) | 36.85 | 36.85 | yes |
| homeowner_pct: United States (B25003) | 65.27 | 65.27 | yes |

Median household income against the Census Bureau brief "Household Income in States and Metropolitan Areas: 2024" (ACSBR-025, https://www2.census.gov/library/publications/2025/demo/acsbr-025.pdf), 2024 column of the state table:

| State | Ours | Published | Agree |
|---|---|---|---|
| Alabama | 66,659 | 66,659 | yes |
| Alaska | 95,665 | 95,665 | yes |
| Arizona | 81,486 | 81,486 | yes |
| Arkansas | 62,106 | 62,106 | yes |
| California | 100,149 | 100,149 | yes |
| Colorado | 97,113 | 97,113 | yes |
| Connecticut | 96,049 | 96,049 | yes |
| Delaware | 87,534 | 87,534 | yes |
| District of Columbia | 109,707 | 109,707 | yes |
| Florida | 77,735 | 77,735 | yes |
| Georgia | 79,991 | 79,991 | yes |
| Hawaii | 100,745 | 100,745 | yes |
| Idaho | 81,166 | 81,166 | yes |
| Illinois | 83,211 | 83,211 | yes |
| Indiana | 71,959 | 71,959 | yes |
| Iowa | 75,501 | 75,501 | yes |
| Kansas | 75,514 | 75,514 | yes |
| Kentucky | 64,526 | 64,526 | yes |
| Louisiana | 60,986 | 60,986 | yes |
| Maine | 76,442 | 76,442 | yes |
| Maryland | 102,905 | 102,905 | yes |
| Massachusetts | 104,828 | 104,828 | yes |
| Michigan | 72,389 | 72,389 | yes |
| Minnesota | 87,117 | 87,117 | yes |
| Mississippi | 59,127 | 59,127 | yes |
| Missouri | 71,589 | 71,589 | yes |
| Montana | 75,340 | 75,340 | yes |
| Nebraska | 76,376 | 76,376 | yes |
| Nevada | 81,134 | 81,134 | yes |
| New Hampshire | 99,782 | 99,782 | yes |
| New Jersey | 104,294 | 104,294 | yes |
| New Mexico | 67,816 | 67,816 | yes |
| New York | 85,820 | 85,820 | yes |
| North Carolina | 73,958 | 73,958 | yes |
| North Dakota | 77,871 | 77,871 | yes |
| Ohio | 72,212 | 72,212 | yes |
| Oklahoma | 66,148 | 66,148 | yes |
| Oregon | 85,220 | 85,220 | yes |
| Pennsylvania | 77,545 | 77,545 | yes |
| Rhode Island | 83,504 | 83,504 | yes |
| South Carolina | 72,350 | 72,350 | yes |
| South Dakota | 76,881 | 76,881 | yes |
| Tennessee | 71,997 | 71,997 | yes |
| Texas | 79,721 | 79,721 | yes |
| Utah | 96,658 | 96,658 | yes |
| Vermont | 82,730 | 82,730 | yes |
| Virginia | 92,090 | 92,090 | yes |
| Washington | 99,389 | 99,389 | yes |
| West Virginia | 60,798 | 60,798 | yes |
| Wisconsin | 77,488 | 77,488 | yes |
| Wyoming | 75,532 | 75,532 | yes |

## Package format: the app's loader against pandas

`validate-packages.ts` loads each package with `loadDatasetFromDir` and reports the valid count and sum of every column. They are compared here with the same figures from an independent Python reader.

| Dataset | Columns | All counts equal | All sums equal |
|---|---|---|---|
| cps2024 | 41 | yes | yes |
| states2024 | 25 | yes | yes |

## The app's engine against pandas/numpy

Weighted results from `runAnalysis` against the same quantity computed independently in Python (states2024 is unweighted). Standard errors and tests are not covered here; the project checks those against R.

| Analysis | Values compared | Largest difference |
|---|---|---|
| Percents of voted | 2 | 3.6e-13 |
| Percents of voted_census | 2 | 5.7e-13 |
| Percents of registered_census | 2 | 4.8e-13 |
| Percents of vote_method | 3 | 2.1e-13 |
| Percents of why_not_voted | 9 | 2.8e-14 |
| Percent voted_census by sex | 2 | 2.4e-13 |
| Percent voted_census by age7 | 7 | 1.6e-13 |
| Percent voted_census by educ | 5 | 7.8e-14 |
| Percent voted_census by race | 5 | 2.7e-13 |
| Percent voted_census by state | 51 | 1.4e-13 |
| Mean age by voted | 3 | 2.1e-14 |
| Mean educ_years by race | 6 | 1.8e-15 |
| Mean income_k by educ | 6 | 1.4e-14 |
| Mean hours by sex | 3 | 7.1e-15 |
| Mean household_size by region | 5 | 8.9e-16 |
| r and slope, educ_years on age (cps2024) | 2 | 1.2e-16 |
| r and slope, educ_years on income_k (cps2024) | 2 | 2.3e-15 |
| r and slope, margin on college_pct (states2024) | 2 | 1.8e-15 |
| r and slope, margin on med_income (states2024) | 2 | 4.4e-16 |
| r and slope, margin on white_pct (states2024) | 2 | 1.1e-16 |
| Logit coefficients, voted on age + educ_years + income_k | 4 | 2.1e-07 |

## Not checked against a published figure

- `veteran` turnout: the Bureau's Table 13 appears to use the file's separate veterans weight (PWVETWGT): its national totals differ slightly from every other table. We did not compare it.
- `income`: published Table 7 covers family members only and shows unreported income separately, a different population from ours.
- `work_class`: government workers match Table 6. The other categories differ from it by design (incorporated self-employed and nonprofit).
- `why_not_registered`: no table compared. Its counts come from the same recoding code and one category was checked against the documentation.
- `age`, `hours`, `children`, `household_size`, `metro`, `enrolled` and the approximate scales `educ_years` and `income_k`: no published figure for this population was compared.
- `mail_pct` and `early_pct` by state: the Bureau publishes voting method nationally and by region in Table 14, not by state. The national figures match.
- `pop_growth`, `median_age`: read directly from the official files; no second published source was compared.
