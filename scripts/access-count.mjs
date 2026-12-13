// Polling Place Access Count: a dated, reproducible count of Philadelphia's
// published polling-place accessibility codes, by ward and by Council district.
//
// Why: a fully accessible ("FH") polling place is the line that decides who may
// use an Alternative Ballot (vote.phila.gov). The City publishes the codes for
// every division but not the totals, so this script does the arithmetic in the open.
//
// Run:   node scripts/access-count.mjs [outDir]
// Default outDir: reports/<YYYY-MM>   (needs network access; no dependencies)
//
// Uses the same validation and classification as the app (js/core.js), so the
// report and the map can never disagree about what "FH" means.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const core = require('../js/core.js');

const CARTO = 'https://phl.carto.com/api/v2/sql';
const DIVISIONS = 'https://services.arcgis.com/fLeGjb7u4uXqeF9q/ArcGIS/rest/services/Political_Divisions/FeatureServer/0/query';
const COUNCIL = 'https://services2.arcgis.com/1OML3Q9DZatjcY7Q/ArcGIS/rest/services/Council_Lookup24/FeatureServer/1/query';
const SQL = 'SELECT placename,street_address,zip_code,ward,division,accessibility_code,parking_code,ST_Y(the_geom) AS lat,ST_X(the_geom) AS lng FROM polling_places';

async function getJSON(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw Error(`${r.status} from ${new URL(url).host}`);
  return r.json();
}

const pct = (n, d) => (d ? Math.round((1000 * n) / d) / 10 : 0);

async function main() {
  const retrieved = new Date();
  const outDir = process.argv[2] || `reports/${retrieved.toISOString().slice(0, 7)}`;

  const carto = await getJSON(`${CARTO}?${new URLSearchParams({ q: SQL, format: 'json' })}`);
  const { clean: places, dupes, unknown } = core.validateRows(carto.rows);

  // Division -> Council district: each division's centroid inside a 2024 district polygon.
  // Same queries and the same core.councilByDivision() the app uses, so the page and this report agree.
  const dq = new URLSearchParams({ where: '1=1', outFields: 'DISTRICT', outSR: '4326', geometryPrecision: '5', maxAllowableOffset: '0.0002', f: 'json' });
  const vq = new URLSearchParams({ where: '1=1', outFields: 'division_num', returnGeometry: 'false', returnCentroid: 'true', outSR: '4326', resultRecordCount: '2000', f: 'json' });
  const [districts, divisions] = await Promise.all([getJSON(`${COUNCIL}?${dq}`), getJSON(`${DIVISIONS}?${vq}`)]);
  if (districts.features?.length !== 10) throw Error(`Expected 10 Council districts, got ${districts.features?.length}`);
  if (!(divisions.features?.length >= 1000) || divisions.exceededTransferLimit) throw Error('Incomplete division centroids');
  const councilOf = core.councilByDivision(divisions.features, districts.features);
  places.forEach(p => { p.council = councilOf.get(core.placeId(p)) ?? null; });
  const unmatched = places.filter(p => p.council === null).length;

  const total = places.length;
  const by = cls => places.filter(p => core.classify(p) === cls).length;
  const fh = by('full');
  const sitesAll = core.countSites(places);
  const sitesFH = core.countSites(places.filter(p => core.classify(p) === 'full'));
  const codeCounts = {};
  for (const p of places) codeCounts[p.ac + (p.pc || '')] = (codeCounts[p.ac + (p.pc || '')] || 0) + 1;

  const summary = {
    title: 'Polling Place Access Count, Philadelphia',
    retrieved: retrieved.toISOString(),
    source: 'City Commissioners polling_places dataset (OpenDataPhilly / phl.carto.com), Political Divisions GIS, Council_Lookup24 GIS',
    unit: 'division records (one per ward-division; several divisions can share a building)',
    divisions: total,
    duplicatesRemoved: dupes,
    unknownCodes: unknown,
    fh: { divisions: fh, percent: pct(fh, total) },
    notFH: { divisions: total - fh, percent: pct(total - fh, total), note: 'Disabled voters and voters 65+ assigned to a non-FH polling place qualify for an Alternative Ballot (vote.phila.gov).' },
    buildingF: { divisions: by('full') + by('building'), percent: pct(by('full') + by('building'), total), note: 'Building code F, with or without H parking.' },
    classes: { full: fh, building_F_without_H: by('building'), alternate_A: by('alternate'), substantial_B: by('substantial'), modified_R_or_M: by('modified'), barrier_N: by('barrier'), unknown },
    codeCounts,
    sites: { approxDistinct: sitesAll, approxDistinctFH: sitesFH, method: 'normalized street address + ZIP' },
    wardsWithNoFH: core.areaSummary(places, 'ward').filter(g => g.full === 0).map(g => g.area),
    council: { matched: total - unmatched, unmatched, method: 'division centroid (Political Divisions GIS) inside 2024 Council district polygon (Council_Lookup24)' }
  };

  const header = ['area', 'division_records', 'FH', 'not_FH', 'FH_percent', 'F_without_H', 'A', 'B', 'R_or_M', 'N', 'unknown'];
  const rowsFor = key => core.areaSummary(places, key).map(g =>
    [g.area, g.total, g.full, g.total - g.full, g.rate.toFixed(1), g.building, g.alternate, g.substantial, g.modified, g.barrier, g.unknown]);
  const divisionRows = places
    .slice().sort((a, b) => a.ward - b.ward || a.division - b.division)
    .map(p => [p.ward, p.division, p.council ?? '', p.name, p.address, p.zip, p.ac, p.pc, core.classify(p), core.classify(p) === 'full' ? 'no' : 'yes']);

  mkdirSync(outDir, { recursive: true });
  writeFileSync(`${outDir}/summary.json`, JSON.stringify(summary, null, 2) + '\n');
  writeFileSync(`${outDir}/by-ward.csv`, core.toCSV([header, ...rowsFor('ward')]));
  writeFileSync(`${outDir}/by-council-district.csv`, core.toCSV([header, ...rowsFor('council')]));
  writeFileSync(`${outDir}/divisions.csv`, core.toCSV([
    ['ward', 'division', 'council_district', 'polling_place', 'address', 'zip', 'building_code', 'parking_code', 'class', 'alternative_ballot_eligible_if_Disabled_or_65plus'],
    ...divisionRows]));
  console.log(JSON.stringify(summary, null, 2));
}

main().catch(e => { console.error('access-count failed:', e.message); process.exit(1); });
