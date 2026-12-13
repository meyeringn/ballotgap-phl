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

async function arcgisGeoJSON(base, outFields) {
  const features = [];
  for (let offset = 0, page = 0; page < 10; page++) {
    const q = new URLSearchParams({ where: '1=1', outFields, outSR: '4326', f: 'geojson', resultOffset: String(offset), resultRecordCount: '2000', orderByFields: 'objectid' });
    const j = await getJSON(`${base}?${q}`);
    features.push(...(j.features || []));
    if (!j.features?.length || (!j.exceededTransferLimit && !j.properties?.exceededTransferLimit)) break;
    offset += j.features.length;
  }
  return features;
}

// Ray-casting point-in-polygon for GeoJSON Polygon / MultiPolygon (holes respected).
function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function inGeometry(x, y, g) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  return polys.some(([outer, ...holes]) => inRing(x, y, outer) && !holes.some(h => inRing(x, y, h)));
}

// Area-weighted centroid of the largest outer ring; falls back to a vertex
// average. Used only to place a division inside a Council district.
function centroid(g) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  let best = null, bestArea = -1;
  for (const [ring] of polys) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
      a += f; cx += (ring[j][0] + ring[i][0]) * f; cy += (ring[j][1] + ring[i][1]) * f;
    }
    if (Math.abs(a) > bestArea) { bestArea = Math.abs(a); best = a ? [cx / (3 * a), cy / (3 * a)] : ring[0]; }
  }
  return best;
}

const pct = (n, d) => (d ? Math.round((1000 * n) / d) / 10 : 0);

async function main() {
  const retrieved = new Date();
  const outDir = process.argv[2] || `reports/${retrieved.toISOString().slice(0, 7)}`;

  const carto = await getJSON(`${CARTO}?${new URLSearchParams({ q: SQL, format: 'json' })}`);
  const { clean: places, dupes, unknown } = core.validateRows(carto.rows);

  // Division -> Council district, by testing each division's centroid against the 2024 district map.
  const districts = await arcgisGeoJSON(COUNCIL, 'DISTRICT');
  if (districts.length !== 10) throw Error(`Expected 10 Council districts, got ${districts.length}`);
  const divisions = await arcgisGeoJSON(DIVISIONS, 'division_num,short_div_num');
  const councilOf = new Map();
  for (const f of divisions) {
    const raw = String(f.properties.division_num || '').replace(/\D/g, '');
    if (raw.length < 3 || !f.geometry) continue;
    const [x, y] = centroid(f.geometry);
    const hits = districts.filter(d => inGeometry(x, y, d.geometry)).map(d => Number(d.properties.DISTRICT));
    councilOf.set(Number(raw.slice(0, -2)) + '-' + Number(raw.slice(-2)), hits.length === 1 ? hits[0] : null);
  }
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
    council: { matched: total - unmatched, unmatched, method: 'division centroid inside 2024 Council district polygon' }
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
