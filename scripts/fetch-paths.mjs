// Downloads walkable ways around the main campus from OpenStreetMap and builds a
// compact routing graph (public/data/paths.json) for in-browser walking directions.
// Run with: npm run fetch:paths
import { writeFile } from 'node:fs/promises'

// south, west, north, east — campus plus ~400 m around it so people can walk in
const BBOX = [35.1065, -89.9500, 35.1295, -89.9220]

const WALKABLE = [
  'footway', 'path', 'pedestrian', 'steps', 'living_street', 'service', 'residential',
  'unclassified', 'tertiary', 'secondary', 'primary', 'cycleway', 'track', 'corridor',
  'tertiary_link', 'secondary_link', 'primary_link',
].join('|')

const query = `
[out:json][timeout:90];
way["highway"~"^(${WALKABLE})$"]["foot"!~"no"]["access"!~"^(no)$"](${BBOX.join(',')});
out geom;
`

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

// Ways come with node ids (`nodes`) and coordinates (`geometry`) in the same order.
const index = new Map() // osm node id -> graph index
const coords = [] // [lng, lat] with 6 decimals
const edges = [] // [from, to, metres, wayIndex]
const ways = [] // [name, kind]  kind: f=footway/path, s=steps, r=road

const metres = ([lng1, lat1], [lng2, lat2]) => {
  const k = Math.PI / 180
  const x = (lng2 - lng1) * k * Math.cos(((lat1 + lat2) / 2) * k)
  return Math.hypot(x, (lat2 - lat1) * k) * 6371000
}
const nodeIndex = (id, lon, lat) => {
  let i = index.get(id)
  if (i === undefined) {
    i = coords.length
    index.set(id, i)
    coords.push([+lon.toFixed(6), +lat.toFixed(6)])
  }
  return i
}

for (const w of data.elements) {
  if (w.type !== 'way' || !w.geometry || !w.nodes) continue
  const t = w.tags ?? {}
  const kind = t.highway === 'steps' ? 's' : /^(footway|path|pedestrian|cycleway|track|corridor|living_street)$/.test(t.highway) ? 'f' : 'r'
  // Name for directions: street name, or "footpath"/"sidewalk" style label
  const name = t.name ?? (t.footway === 'sidewalk' ? 'sidewalk' : t.footway === 'crossing' ? 'crosswalk' : null)
  const wi = ways.push([name, kind]) - 1
  for (let k = 0; k < w.nodes.length - 1; k++) {
    const a = nodeIndex(w.nodes[k], w.geometry[k].lon, w.geometry[k].lat)
    const b = nodeIndex(w.nodes[k + 1], w.geometry[k + 1].lon, w.geometry[k + 1].lat)
    if (a === b) continue
    edges.push([a, b, +metres(coords[a], coords[b]).toFixed(1), wi])
  }
}

await writeFile('public/data/paths.json', JSON.stringify({ bbox: BBOX, coords, edges, ways }))
console.log(`Saved walking graph: ${coords.length} points, ${edges.length} segments, ${ways.length} ways -> public/data/paths.json`)
