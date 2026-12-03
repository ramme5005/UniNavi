// Combines scraped lot info (data/parking-lots.scraped.json) with hand-placed
// locations (data/parking-locations.json) into public/data/parking.json for the app.
// Run with: npm run build:parking
import { readFile, writeFile } from 'node:fs/promises'

const scraped = JSON.parse(await readFile('data/parking-lots.scraped.json', 'utf8'))
const places = JSON.parse(await readFile('data/parking-locations.json', 'utf8')).lots

const lots = scraped.lots.map((l) => {
  const p = places[l.id]
  // Main permit, used for the marker colour
  const primary = ['resident', 'priority', 'general', 'visitor'].find((t) => l.permits.includes(t))
  return {
    id: l.id,
    name: l.shortName.replace(/\s*\(\s*/, ' (').replace(/\s+\)/, ')'),
    permits: l.permits,
    primary,
    garage: l.garage,
    gated: l.gated,
    eveningGeneral: !!l.eveningGeneral,
    spaces: l.spaces,
    notes: l.notes,
    source: l.source,
    lngLat: p?.lngLat ?? null,
    confidence: p?.confidence ?? null,
  }
})

const out = {
  updated: scraped.scrapedAt,
  source: scraped.source,
  // From https://www.memphis.edu/parking/permit/visitor.php
  rates: {
    garageHourly: 3,
    garageDailyMax: 15,
    meterHourly: 2,
    visitorDayPermit: 3,
  },
  lots,
}
await writeFile('public/data/parking.json', JSON.stringify(out))
const placed = lots.filter((l) => l.lngLat)
console.log(`Saved ${lots.length} lots (${placed.length} on the map) to public/data/parking.json`)
const missing = lots.filter((l) => !l.lngLat).map((l) => `${l.id} ${l.name}`)
if (missing.length) console.log(`Not placed yet (${missing.length}): ${missing.join(' | ')}`)
