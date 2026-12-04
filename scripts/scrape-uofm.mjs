// Scrapes PUBLIC building details from the University of Memphis campus map
// (https://umwa.memphis.edu/campusmap/) — robots.txt allows these pages.
// Polite: one request every 1.5 s, results cached in .cache/ so re-runs don't hit the site.
// Run with: npm run scrape:uofm   (add --fresh to ignore the cache)
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import * as cheerio from 'cheerio'

const BASE = 'https://umwa.memphis.edu/campusmap/index.php'
const UA = 'UniNav/0.1 (open-source student portfolio campus map)'
const CACHE = '.cache/uofm'
const FRESH = process.argv.includes('--fresh')
const DELAY_MS = 1500

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const clean = (s) => s.replace(/\s+/g, ' ').trim()

async function get(url, cacheName) {
  const file = `${CACHE}/${cacheName}.html`
  if (!FRESH && existsSync(file)) return readFile(file, 'utf8')
  await sleep(DELAY_MS)
  const res = await fetch(url, { headers: { 'User-Agent': UA } })
  if (!res.ok) throw new Error(`${res.status} for ${url}`)
  const html = await res.text()
  await writeFile(file, html)
  return html
}

await mkdir(CACHE, { recursive: true })

// 1) List of main-campus buildings
const $index = cheerio.load(await get(`${BASE}/welcome/index/main`, 'index-main'))
const ids = new Map()
$index('a[href*="/welcome/building/"]').each((_, a) => {
  const m = $index(a).attr('href').match(/\/welcome\/building\/(\d+)/)
  const label = clean($index(a).text())
  if (m && label && !/^\d+$/.test(label) && !ids.has(m[1])) ids.set(m[1], label)
})
console.log(`Found ${ids.size} main-campus buildings`)

// 2) Each building page
const buildings = []
let i = 0
for (const [id, listName] of ids) {
  i++
  try {
    const $ = cheerio.load(await get(`${BASE}/welcome/building/${id}/int`, `building-${id}`))
    const name = clean($('h3.h1').first().text()) || listName
    const addrLines = ($('h3.h4').first().html() ?? '')
      .split(/<br\s*\/?>/i).map((s) => clean(cheerio.load(s).text())).filter(Boolean)
    const photo = $('.container img').filter((_, el) => /campusmap\/assets\/images/.test($(el).attr('src') ?? '')).first().attr('src') ?? null
    const floorPlans = $('a[href*="/floor_plans/"]').first().attr('href') ?? null

    const departments = []
    $('table tbody tr').each((_, tr) => {
      const td = $(tr).find('td').map((_, c) => clean($(c).text())).get()
      if (!td[0]) return
      departments.push({
        name: td[0],
        room: td[3] && td[3] !== 'N/A' ? td[3] : null,
        phone: td[4] || null,
      })
    })
    const abbr = $('table tbody tr td:nth-child(3)').first().text().trim() || null

    buildings.push({
      id: Number(id),
      name,
      listName, // e.g. "McWherter Library, Ned R." — useful for matching
      abbr,
      address: addrLines[0] ?? null,
      cityLine: addrLines[1] ?? null,
      photo,
      floorPlans,
      sourceUrl: `${BASE}/welcome/building/${id}/int`,
      departments,
    })
    process.stdout.write(`\r${i}/${ids.size} ${name.padEnd(50).slice(0, 50)}`)
  } catch (e) {
    console.warn(`\n! building ${id} (${listName}): ${e.message}`)
  }
}

await writeFile('public/data/uofm-buildings.json', JSON.stringify(buildings, null, 1))
console.log(`\nSaved ${buildings.length} buildings to public/data/uofm-buildings.json`)

// 3) The campus map's "Dining" and "Housing" pages — used for category filters
const special = {}
for (const page of ['dining', 'housing']) {
  const $ = cheerio.load(await get(`${BASE}/welcome/special/${page}`, `special-${page}`))
  const set = new Set()
  $('a[href*="/welcome/bldg_dept/"], a[href*="/welcome/building/"]').each((_, a) => {
    const m = $(a).attr('href').match(/\/welcome\/(?:bldg_dept|building)\/(\d+)/)
    if (m) set.add(Number(m[1]))
  })
  special[page] = [...set]
}
await writeFile('data/uofm-special.json', JSON.stringify(special, null, 1))
console.log(`Dining buildings: ${special.dining.join(', ')} · Housing buildings: ${special.housing.join(', ')}`)
