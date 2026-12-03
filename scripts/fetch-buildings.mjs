// Downloads University of Memphis main-campus building footprints from
// OpenStreetMap (Overpass API) and saves them as GeoJSON.
// Run with: npm run fetch:buildings
import { writeFile } from 'node:fs/promises'

// south, west, north, east — main campus area
const BBOX = [35.1105, -89.9455, 35.1255, -89.9265]

const query = `
[out:json][timeout:60];
(
  way["building"](${BBOX.join(',')});
  relation["building"](${BBOX.join(',')});
);
out geom;
`

// Public Overpass servers are shared and sometimes busy: retry, then try a mirror.
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
async function overpass(q) {
  let lastError
  for (let attempt = 0; attempt < 4; attempt++) {
    const url = SERVERS[attempt % SERVERS.length]
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'UniNav/0.1 (open-source campus map)' },
        body: 'data=' + encodeURIComponent(q),
      })
      if (r.ok) return await r.json()
      lastError = new Error(`Overpass ${r.status} from ${url}`)
    } catch (e) {
      lastError = e
    }
    console.warn(`${lastError.message} — retrying…`)
    await new Promise((res) => setTimeout(res, 5000 * (attempt + 1)))
  }
  throw lastError
}

const data = await overpass(query)

const ring = (geom) => {
  const coords = geom.map((p) => [p.lon, p.lat])
  const [f, l] = [coords[0], coords[coords.length - 1]]
  if (f[0] !== l[0] || f[1] !== l[1]) coords.push(f)
  return coords
}

const features = []
for (const el of data.elements) {
  const tags = el.tags ?? {}
  let geometry
  if (el.type === 'way' && el.geometry?.length >= 3) {
    geometry = { type: 'Polygon', coordinates: [ring(el.geometry)] }
  } else if (el.type === 'relation') {
    const outers = (el.members ?? []).filter((m) => m.role === 'outer' && m.geometry?.length >= 3)
    if (!outers.length) continue
    geometry = { type: 'MultiPolygon', coordinates: outers.map((m) => [ring(m.geometry)]) }
  } else continue

  features.push({
    type: 'Feature',
    id: features.length + 1,
    properties: {
      osmId: `${el.type}/${el.id}`,
      name: tags.name ?? null,
      shortName: tags.short_name ?? tags.alt_name ?? null,
      kind: tags.building === 'yes' ? (tags.amenity ?? null) : tags.building,
      address: [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ') || null,
      levels: tags['building:levels'] ? Number(tags['building:levels']) : null,
      operator: tags.operator ?? null,
      website: tags.website ?? null,
    },
    geometry,
  })
}

// Some campus buildings are unnamed shapes, with the name on a separate point or
// relation (e.g. Dunn Hall). Copy those names onto the shape that contains them.
const placesQuery = `
[out:json][timeout:60];
(
  node["name"][!"highway"](${BBOX.join(',')});
  relation["name"][!"building"][!"route"][!"highway"][!"boundary"](${BBOX.join(',')});
);
out center tags;
`
const places = (await overpass(placesQuery)).elements

const inRing = ([x, y], ring) => {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
const contains = (geom, pt) =>
  geom.type === 'Polygon' ? inRing(pt, geom.coordinates[0]) : geom.coordinates.some((p) => inRing(pt, p[0]))

let borrowed = 0
for (const p of places) {
  const c = p.center ?? p
  if (c.lat == null) continue
  const pt = [c.lon, c.lat]
  const target = features.find((f) => !f.properties.name && contains(f.geometry, pt))
  if (!target) continue
  target.properties.name = p.tags.name
  target.properties.nameSource = `${p.type}/${p.id}`
  target.properties.kind ??= p.tags.amenity ?? p.tags.building ?? null
  target.properties.website ??= p.tags.website ?? null
  borrowed++
}

await writeFile('public/data/buildings.geojson', JSON.stringify({ type: 'FeatureCollection', features }))
const named = features.filter((f) => f.properties.name).length
console.log(`Saved ${features.length} buildings (${named} named, ${borrowed} names taken from points) to public/data/buildings.geojson`)
