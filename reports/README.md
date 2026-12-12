# Polling Place Access Count: method

Each folder here (`reports/<YYYY-MM>/`) is a dated snapshot made by `node scripts/access-count.mjs`.

## Files

| File | What it holds |
| --- | --- |
| `summary.json` | Citywide totals, code counts, wards with no FH site, retrieval time |
| `by-council-district.csv` | Division records, FH, not FH, FH %, and each building class, per 2024 Council district |
| `by-ward.csv` | The same columns per ward |
| `divisions.csv` | One row per ward-division: polling place, codes, class, Council district, and whether Disabled voters and voters 65+ there qualify for an Alternative Ballot |

## Method

1. Fetch every row of the City Commissioners' `polling_places` dataset (OpenDataPhilly, `phl.carto.com`).
2. Validate and classify with the app's own `js/core.js`. **FH** means building code `F` **and** parking code `H`. `F` alone is counted separately.
3. Place each division in a Council district: the centroid of its Political Divisions GIS polygon (as ArcGIS returns it) is tested against the 2024 `Council_Lookup24` district polygons with `core.councilByDivision`, the same function the app's Council comparison uses. In the December 2026 run all 1,703 divisions matched exactly one district. (For 64 divisions the polling place itself sits across a district line; the count follows where the voters live, not the building.)
4. Distinct buildings are estimated from normalized street address + ZIP.

## Alternative Ballot rule

Per [vote.phila.gov](https://vote.phila.gov/voting/voting-at-the-polls/polling-place-accessibility/), Disabled voters and voters 65 or older who are not assigned to an FH polling place qualify for an Alternative Ballot. The application must reach the County Board of Elections no later than 7 days before the election. Disabled voters can also use an Emergency Alternative Ballot in Room 142, City Hall, until polls close.

## Limits

- These are published administrative ratings, not inspections.
- Counts are division records, not voters. No claim is made about how many voters are affected.
- Polling places and codes change between elections. Always cite the snapshot date.

Data licensed CC BY 4.0. Code MIT.
