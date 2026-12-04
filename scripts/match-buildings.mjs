// Links UofM campus-map records (public/data/uofm-buildings.json) to OpenStreetMap
// building shapes (public/data/buildings.geojson) and writes public/data/campus.geojson.
// Order: manual overrides (data/manual-matches.json) → OSM website link → name similarity.
// Run with: npm run match
import { readFile, writeFile } from 'node:fs/promises'

const osm = JSON.parse(await readFile('public/data/buildings.geojson', 'utf8'))
const uofm = JSON.parse(await readFile('public/data/uofm-buildings.json', 'utf8'))
const manual = JSON.parse(await readFile('data/manual-matches.json', 'utf8').catch(() => '{}'))

const STOP = new Set(['the', 'of', 'and', 'building', 'bldg', 'hall', 'center', 'centre', 'for', 'a', 'at'])
const ABBREV = { bus: 'business', econ: 'economics', mgt: 'management', res: 'research', inst: 'institute' }
const tokens = (s) => {
  if (!s) return new Set()
  // "McWherter Library, Ned R." → "Ned R. McWherter Library"
  const flipped = s.includes(',') && !/^CERI/.test(s) ? s.split(',').reverse().join(' ') : s
  return new Set(
    flipped.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/)
      .map((t) => ABBREV[t] ?? t).map((t) => (t.length > 4 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t)).filter((t) => t.length > 1 && !STOP.has(t)),
  )
}
const hallWord = (s) => /\bhall\b/i.test(s ?? '')
const score = (a, b) => {
  const A = tokens(a), B = tokens(b)
  if (!A.size || !B.size) return 0
  let hit = 0
  for (const t of A) if (B.has(t)) hit++
  // overlap of the shorter name, plus a small bonus for covering the longer one (prefers exact matches)
  return hit / Math.min(A.size, B.size) + 0.2 * (hit / Math.max(A.size, B.size)) - (hallWord(a) !== hallWord(b) ? 0.3 : 0)
}

const byId = new Map(uofm.map((b) => [b.id, b]))
const match = new Map() // osmId -> { uofmId, how }
const used = new Set()
const take = (osmId, uofmId, how) => {
  if (match.has(osmId) || used.has(uofmId) || !byId.has(uofmId)) return
  match.set(osmId, { uofmId, how })
  used.add(uofmId)
}

// 1) manual
for (const [osmId, uofmId] of Object.entries(manual)) if (!osmId.startsWith('_')) take(osmId, Number(uofmId), 'manual')
// 2) OSM website points at the campus map page
for (const f of osm.features) {
  const m = f.properties.website?.match(/campusmap\/index\.php\/welcome\/building\/(\d+)/)
  if (m) take(f.properties.osmId, Number(m[1]), 'website')
}
// 3) best name similarity (greedy, highest scores first)
const pairs = []
for (const f of osm.features) {
  if (!f.properties.name || match.has(f.properties.osmId)) continue
  for (const b of uofm) {
    const s = Math.max(score(f.properties.name, b.name), score(f.properties.name, b.listName))
    if (s >= 0.9) pairs.push([s, f.properties.osmId, b.id, f.properties.name, b.name])
  }
}
pairs.sort((a, b) => b[0] - a[0])
for (const [, osmId, id] of pairs) take(osmId, id, 'name')

// Categories for the Explore filters, from the campus map's Dining/Housing pages + simple name rules
const special = JSON.parse(await readFile('data/uofm-special.json', 'utf8').catch(() => '{"dining":[],"housing":[]}'))
const NOT_DINING = new Set([107, 12]) // Residence Life & Dining *office*; Campus School's cafeteria is for its pupils
const NOT_HOUSING = new Set([37]) // Fogelman Executive Conference Center
function categories(b) {
  const depts = b.departments.map((d) => d.name).join(' | ')
  const cats = []
  if (/library/i.test(b.name)) cats.push('library')
  if (!NOT_DINING.has(b.id) && (
    special.dining.includes(b.id) ||
    /\b(caf[eé]|cafeteria|bistro|bagels|subway|starbucks|chick-fil-a|food court|dining hall)\b/i.test(depts.replace(/Director[^|]*|[^|]*Office[^|]*|[^|]*Catering[^|]*/gi, ''))
  )) cats.push('dining')
  if (
    (special.housing.includes(b.id) && !NOT_HOUSING.has(b.id)) ||
    /residence|housing|centennial place|carpenter/i.test(b.name) ||
    /front desk/i.test(depts)
  ) cats.push('housing')
  if (!/parking garage/i.test(b.name) && /\b(department|school|college|classroom|lab|chair|dean|program|institute)\b/i.test(depts)) cats.push('academic')
  return cats
}

// Write merged GeoJSON: matched shapes get UofM's official name + summary fields
const features = osm.features.map((f) => {
  const m = match.get(f.properties.osmId)
  if (!m) return f
  const b = byId.get(m.uofmId)
  return {
    ...f,
    properties: {
      ...f.properties,
      osmName: f.properties.name,
      name: b.name,
      uofmId: b.id,
      abbr: b.abbr,
      address: b.address,
      photo: b.photo,
      departmentCount: b.departments.length,
      cats: categories(b).join(','),
    },
  }
})
await writeFile('public/data/campus.geojson', JSON.stringify({ type: 'FeatureCollection', features }))

// Small search index: every UofM building (map location when linked) + its departments/rooms
const centroid = (geometry) => {
  const rings = geometry.type === 'Polygon' ? [geometry.coordinates[0]] : geometry.coordinates.map((p) => p[0])
  let A = 0, X = 0, Y = 0
  for (const r of rings) {
    for (let i = 0; i < r.length - 1; i++) {
      const [x0, y0] = r[i], [x1, y1] = r[i + 1]
      const k = x0 * y1 - x1 * y0
      A += k; X += (x0 + x1) * k; Y += (y0 + y1) * k
    }
  }
  return [+(X / (3 * A)).toFixed(6), +(Y / (3 * A)).toFixed(6)]
}
const featureByUofm = new Map()
for (const f of features) if (f.properties.uofmId != null) featureByUofm.set(f.properties.uofmId, f)
const index = uofm.map((b) => {
  const f = featureByUofm.get(b.id)
  return {
    uofmId: b.id,
    name: b.name,
    listName: b.listName,
    osmName: f?.properties.osmName ?? null,
    abbr: b.abbr,
    address: b.address,
    photo: b.photo,
    kind: f?.properties.kind ?? null,
    departmentCount: b.departments.length,
    featureId: f?.id ?? null,
    osmId: f?.properties.osmId ?? null,
    center: f ? centroid(f.geometry) : null,
    departments: b.departments.map((d) => [d.name, d.room]),
    cats: categories(b),
  }
})
await writeFile('public/data/search-index.json', JSON.stringify(index))

const how = {}
for (const { how: h } of match.values()) how[h] = (how[h] ?? 0) + 1
console.log(`Matched ${match.size}/${uofm.length} UofM buildings`, how)
if (process.argv.includes('--verbose')) {
  for (const [osmId, { uofmId, how: h }] of match) {
    const f = osm.features.find((x) => x.properties.osmId === osmId)
    console.log(`  ${h.padEnd(7)} ${String(f.properties.name).padEnd(45)} -> ${byId.get(uofmId).name}`)
  }
}
const missing = uofm.filter((b) => !used.has(b.id)).map((b) => `${b.id} ${b.name}`)
console.log(`Unmatched UofM (${missing.length}):\n  ` + missing.join('\n  '))
const namedUnmatched = osm.features.filter((f) => f.properties.name && !match.has(f.properties.osmId)).map((f) => f.properties.name)
console.log(`Named OSM shapes without a match (${namedUnmatched.length}): ${namedUnmatched.join(' | ')}`)
