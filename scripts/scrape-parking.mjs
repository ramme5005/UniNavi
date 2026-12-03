// Scrapes PUBLIC lot information from UofM Parking & Transportation Services
// (https://www.memphis.edu/parking/permit/...). Lot locations are NOT published there;
// they live in data/parking-locations.json (hand-placed).
// Run with: npm run scrape:parking   (add --fresh to ignore the cache)
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import * as cheerio from 'cheerio'

const UA = 'UniNav/0.1 (open-source student portfolio campus map)'
const CACHE = '.cache/parking'
const FRESH = process.argv.includes('--fresh')
const BASE = 'https://www.memphis.edu/parking/permit'
const PAGES = ['general', 'priority', 'resident', 'visitor']

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const clean = (s) => s.replace(/\s+/g, ' ').trim()

async function get(page) {
  const file = `${CACHE}/${page}.html`
  if (!FRESH && existsSync(file)) return readFile(file, 'utf8')
  await sleep(1500)
  const res = await fetch(`${BASE}/${page}.php`, { headers: { 'User-Agent': UA } })
  if (!res.ok) throw new Error(`${res.status} for ${page}`)
  const html = await res.text()
  await writeFile(file, html)
  return html
}

// "164 General Parking Spaces" -> ['general', 164]
function spaceLine(line) {
  const m = line.match(/^(\d+)\s+(.*)$/)
  if (!m) return null
  const n = Number(m[1])
  const t = m[2].toLowerCase()
  const key =
    t.includes('accessible') ? 'accessible'
    : t.includes('visitor') ? 'visitor'
    : t.includes('loading') ? 'loading'
    : t.includes('reserved') ? 'reserved'
    : t.includes('resident') ? 'resident'
    : t.includes('priority') ? 'priority'
    : t.includes('general') ? 'general'
    : 'parking'
  return [key, n]
}

await mkdir(CACHE, { recursive: true })
const lots = new Map()
let eveningGeneral = []
const lotNames = {} // names found in running text for lots whose table label is just "Lot N"

for (const page of PAGES) {
  const $ = cheerio.load(await get(page))
  $('table tbody tr').each((_, tr) => {
    const tds = $(tr).find('td')
    const label = clean($(tds[0]).text())
    // lot number from the label (page anchors don't always match, e.g. Lot 9 has id="92")
    const num = label.match(/Lot\s+0*(\d+(?:\/\d+)?)/i)?.[1]
    if (!num || /Park Ave/i.test(label)) return // main campus only
    const id = num
    const lot = lots.get(id) ?? {
      id,
      name: label,
      permits: [],
      gated: null,
      garage: false,
      spaces: {},
      notes: [],
      source: `${BASE}/${page}.php#${id}`,
    }
    if (!lot.permits.includes(page)) lot.permits.push(page)
    if (/gate/i.test(label)) lot.gated = !/un-?gated/i.test(label)
    if (/garage/i.test(label)) lot.garage = true
    // Prefer the plainest name ("Alumni Center Lot 13" over "Priority Gated Access Lot 3 (ZC Garage)")
    if (label.length < lot.name.length && !/access/i.test(label)) lot.name = label

    const lines = ($(tds[1]).html() ?? '').split(/<br\s*\/?>/i).map((s) => clean(cheerio.load(s).text())).filter(Boolean)
    for (const line of lines) {
      const sl = spaceLine(line)
      if (sl) lot.spaces[sl[0]] = Math.max(lot.spaces[sl[0]] ?? 0, sl[1])
      else if (!lot.notes.includes(line)) lot.notes.push(line.replace(/^\*+|\*+$/g, ''))
    }
    lots.set(id, lot)
  })

  // Priority lots that General permits may use after 4:30 pm (listed on the General page)
  if (page === 'general') {
    const text = $('body').text()
    const block = text.split(/Included in General Parking access after 4:30\s*pm:?/i)[1] ?? ''
    // e.g. "Crews Lot 10 Patterson Lot 19 ..." — also gives us names for priority lots
    for (const m of block.split(/The faculty|Notice|Continuing/i)[0].matchAll(/([A-Z][A-Za-z]+)\s+Lot\s+(\d+)/g)) {
      eveningGeneral.push(m[2])
      lotNames[m[2]] = `${m[1]} Lot ${m[2]}`
    }
  }
}

for (const lot of lots.values()) {
  if (eveningGeneral.includes(lot.id)) lot.eveningGeneral = true
  if (lotNames[lot.id]) lot.name = lotNames[lot.id]
  // A display name without the access wording
  lot.shortName = lot.name.replace(/\b(Priority|Resident|General)?\s*(Un-?gated|Gated|Gate|Permit)?\s*Access\s*/i, '').trim()
}

const out = {
  scrapedAt: new Date().toISOString().slice(0, 10),
  source: `${BASE}/`,
  eveningGeneral,
  lots: [...lots.values()].sort((a, b) => parseInt(a.id) - parseInt(b.id)),
}
await writeFile('data/parking-lots.scraped.json', JSON.stringify(out, null, 1))
console.log(`Saved ${out.lots.length} lots; evening General access: ${eveningGeneral.join(', ')}`)
for (const l of out.lots) console.log(`  ${l.id.padEnd(6)} ${l.shortName.padEnd(38)} ${l.permits.join('+').padEnd(16)} ${JSON.stringify(l.spaces)}`)
