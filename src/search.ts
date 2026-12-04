// Campus search: building names, abbreviations ("FIT"), departments ("computer science")
// and room codes ("DH 214", "dh214"). Small typos are tolerated ("mcwherter libary").

export type IndexEntry = {
  uofmId: number
  name: string
  listName: string
  osmName: string | null
  abbr: string | null
  address: string | null
  photo: string | null
  kind: string | null
  departmentCount: number
  featureId: number | null
  osmId: string | null
  center: [number, number] | null
  departments: [name: string, room: string | null][]
  cats: string[]
}

export type SearchResult = {
  kind: 'building' | 'department' | 'room'
  entry: IndexEntry
  title: string
  subtitle: string
  /** pre-fills the department filter when the panel opens */
  filter?: string
  score: number
}

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
const words = (s: string) => norm(s).split(' ').filter(Boolean)

// Levenshtein distance capped at 2 (enough for typo tolerance)
function close(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length] <= 1
}

/** How well query words match a text (0 = no match). Every query word must match some word. */
function matchText(queryWords: string[], text: string | null): number {
  if (!text) return 0
  const t = norm(text)
  const tw = t.split(' ')
  const q = queryWords.join(' ')
  if (t === q) return 100
  if (t.startsWith(q)) return 85
  let total = 0
  for (const w of queryWords) {
    if (tw.some((x) => x === w)) total += 3
    else if (tw.some((x) => x.startsWith(w))) total += 2
    else if (w.length >= 4 && tw.some((x) => x.length >= 4 && close(w, x))) total += 1
    else return 0
  }
  return 40 + (total / (queryWords.length * 3)) * 30
}

const ROOM = /^([a-z]{1,4})\s*-?\s*(\d{1,4}[a-z]?)$/i

export function search(index: IndexEntry[], query: string, limit = 8): SearchResult[] {
  const q = query.trim()
  if (!q) return []
  const qw = words(q)
  if (!qw.length) return []
  const results: SearchResult[] = []

  // 1) Room code, e.g. "DH 214"
  const room = q.match(ROOM)
  if (room) {
    const [, abbr, num] = room
    const b = index.find((e) => e.abbr?.toLowerCase() === abbr.toLowerCase())
    if (b) {
      const inRoom = b.departments.filter(([, r]) => r?.toLowerCase() === num.toLowerCase()).map(([n]) => n)
      results.push({
        kind: 'room',
        entry: b,
        title: `${b.abbr} ${num.toUpperCase()}`,
        subtitle: `${b.name} · Room ${num.toUpperCase()}${inRoom.length ? ` · ${inRoom.slice(0, 2).join(', ')}` : ''}`,
        filter: inRoom.length ? num : undefined,
        score: 200,
      })
    }
  }

  // 2) Buildings
  for (const e of index) {
    let s = Math.max(matchText(qw, e.name), matchText(qw, e.listName) - 2, matchText(qw, e.osmName) - 2)
    if (e.abbr && e.abbr.toLowerCase() === norm(q).replace(/ /g, '')) s = Math.max(s, 120)
    if (s > 0) {
      results.push({
        kind: 'building',
        entry: e,
        title: e.name,
        subtitle: [e.abbr, e.address, e.center ? null : 'not on map yet'].filter(Boolean).join(' · '),
        score: s + (e.center ? 1 : 0),
      })
    }
  }

  // 3) Departments & offices (only words of 2+ letters, to avoid noise)
  if (q.length >= 3) {
    for (const e of index) {
      for (const [name, r] of e.departments) {
        const s = matchText(qw, name)
        if (s > 0) {
          results.push({
            kind: 'department',
            entry: e,
            title: name,
            subtitle: `${e.name}${r ? ` · Room ${r}` : ''}`,
            filter: name,
            score: s - 20,
          })
        }
      }
    }
  }

  // Best first; keep at most one department row per (department, building)
  const seen = new Set<string>()
  return results
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .filter((r) => {
      const key = `${r.kind}|${r.entry.uofmId}|${r.title}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, limit)
}
