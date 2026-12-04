// In-browser walking directions over the OpenStreetMap path graph (public/data/paths.json).

export type LngLat = [number, number]

type RawGraph = {
  bbox: [number, number, number, number]
  coords: LngLat[]
  edges: [from: number, to: number, metres: number, way: number][]
  ways: [name: string | null, kind: 'f' | 's' | 'r'][]
}

export type Graph = {
  coords: LngLat[]
  ways: RawGraph['ways']
  /** adjacency: for node i, list of [neighbour, metres, way] */
  adj: [number, number, number][][]
  /** nodes in the largest connected piece (others are tiny fragments you can't route out of) */
  main: Uint8Array
  bbox: RawGraph['bbox']
}

export type Step = {
  instruction: string
  metres: number
  /** where the manoeuvre happens */
  at: LngLat
  icon: 'start' | 'straight' | 'slight-left' | 'slight-right' | 'left' | 'right' | 'sharp-left' | 'sharp-right' | 'steps' | 'arrive'
}

export type Route = {
  coords: LngLat[]
  metres: number
  minutes: number
  steps: Step[]
}

// ---------- geometry ----------
const RAD = Math.PI / 180
export function metres(a: LngLat, b: LngLat) {
  const x = (b[0] - a[0]) * RAD * Math.cos(((a[1] + b[1]) / 2) * RAD)
  const y = (b[1] - a[1]) * RAD
  return Math.hypot(x, y) * 6371000
}
function bearing(a: LngLat, b: LngLat) {
  const x = (b[0] - a[0]) * Math.cos(((a[1] + b[1]) / 2) * RAD)
  const y = b[1] - a[1]
  return (Math.atan2(x, y) / RAD + 360) % 360 // 0 = north, clockwise
}
const compass = (deg: number) => ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(deg / 45) % 8]

/** Walking speed ~4.8 km/h */
export const walkMinutes = (m: number) => Math.max(1, Math.round(m / 80))

// ---------- graph loading ----------
let graphPromise: Promise<Graph> | null = null
export function loadGraph(): Promise<Graph> {
  return (graphPromise ??= fetch('/data/paths.json')
    .then((r) => r.json() as Promise<RawGraph>)
    .then((raw) => {
      const adj: Graph['adj'] = raw.coords.map(() => [])
      for (const [a, b, m, w] of raw.edges) {
        adj[a].push([b, m, w])
        adj[b].push([a, m, w])
      }
      // find the largest connected component
      const comp = new Int32Array(raw.coords.length).fill(-1)
      let best = -1, bestSize = 0
      for (let s = 0, c = 0; s < comp.length; s++) {
        if (comp[s] !== -1) continue
        let size = 0
        const stack = [s]
        comp[s] = c
        while (stack.length) {
          const n = stack.pop()!
          size++
          for (const [m] of adj[n]) if (comp[m] === -1) { comp[m] = c; stack.push(m) }
        }
        if (size > bestSize) { bestSize = size; best = c }
        c++
      }
      const main = new Uint8Array(comp.length)
      for (let i = 0; i < comp.length; i++) main[i] = comp[i] === best ? 1 : 0
      return { coords: raw.coords, ways: raw.ways, adj, main, bbox: raw.bbox }
    }))
}

/** Is this point inside the area we have paths for? */
export function inCoverage(g: Graph, p: LngLat) {
  const [s, w, n, e] = g.bbox
  return p[1] >= s && p[1] <= n && p[0] >= w && p[0] <= e
}

export function nearestNode(g: Graph, p: LngLat) {
  let best = -1, bestD = Infinity
  for (let i = 0; i < g.coords.length; i++) {
    if (!g.main[i]) continue
    const d = metres(p, g.coords[i])
    if (d < bestD) { bestD = d; best = i }
  }
  return { node: best, metres: bestD }
}

// ---------- A* ----------
class MinHeap {
  private k: number[] = []
  private v: number[] = []
  get size() { return this.k.length }
  push(key: number, val: number) {
    const k = this.k, v = this.v
    let i = k.length
    k.push(key); v.push(val)
    while (i > 0) {
      const p = (i - 1) >> 1
      if (k[p] <= key) break
      k[i] = k[p]; v[i] = v[p]; i = p
    }
    k[i] = key; v[i] = val
  }
  pop(): number {
    const k = this.k, v = this.v
    const top = v[0]
    const lk = k.pop()!, lv = v.pop()!
    if (k.length) {
      let i = 0
      for (;;) {
        let c = 2 * i + 1
        if (c >= k.length) break
        if (c + 1 < k.length && k[c + 1] < k[c]) c++
        if (k[c] >= lk) break
        k[i] = k[c]; v[i] = v[c]; i = c
      }
      k[i] = lk; v[i] = lv
    }
    return top
  }
}

export type RouteOptions = { avoidSteps?: boolean; destinationName?: string }

export function findRoute(g: Graph, from: LngLat, to: LngLat, opts: RouteOptions = {}): Route | null {
  const a = nearestNode(g, from).node
  const b = nearestNode(g, to).node
  if (a < 0 || b < 0) return null

  const n = g.coords.length
  const dist = new Float64Array(n).fill(Infinity)
  const prev = new Int32Array(n).fill(-1)
  const prevWay = new Int32Array(n).fill(-1)
  const done = new Uint8Array(n)
  const heap = new MinHeap()
  dist[a] = 0
  heap.push(metres(g.coords[a], g.coords[b]), a)

  while (heap.size) {
    const u = heap.pop()
    if (done[u]) continue
    if (u === b) break
    done[u] = 1
    for (const [w, m, way] of g.adj[u]) {
      const kind = g.ways[way][1]
      if (opts.avoidSteps && kind === 's') continue
      // gently prefer footpaths over walking along roads
      const cost = m * (kind === 'r' ? 1.15 : 1)
      const nd = dist[u] + cost
      if (nd < dist[w]) {
        dist[w] = nd
        prev[w] = u
        prevWay[w] = way
        heap.push(nd + metres(g.coords[w], g.coords[b]), w)
      }
    }
  }
  if (a !== b && prev[b] === -1) return null

  // rebuild node list
  const nodes: number[] = []
  const wayOf: number[] = [] // way used to arrive at nodes[i] (i>0)
  for (let x = b; x !== -1; x = prev[x]) { nodes.push(x); wayOf.push(prevWay[x]) }
  nodes.reverse(); wayOf.reverse()

  const coords: LngLat[] = [from, ...nodes.map((i) => g.coords[i]), to]
  let total = 0
  for (let i = 1; i < coords.length; i++) total += metres(coords[i - 1], coords[i])

  return { coords, metres: total, minutes: walkMinutes(total), steps: buildSteps(g, nodes, wayOf, from, to, opts.destinationName) }
}

// ---------- turn-by-turn ----------
const WALKWAY = 'the walkway'
const CROSSING = 'crossing'
function wayLabel(g: Graph, way: number) {
  const [name, kind] = g.ways[way] ?? [null, 'f']
  if (kind === 's') return 'the steps'
  if (name === 'crosswalk') return CROSSING
  if (name === 'sidewalk' || (!name && kind === 'f')) return WALKWAY
  return name ?? 'the campus road'
}
const angle = (a: LngLat, b: LngLat, c: LngLat) => ((bearing(b, c) - bearing(a, b) + 540) % 360) - 180

function turnIcon(delta: number): Step['icon'] {
  const a = Math.abs(delta)
  if (a < 25) return 'straight'
  const side = delta < 0 ? 'left' : 'right'
  if (a < 60) return `slight-${side}` as Step['icon']
  if (a < 140) return side
  return `sharp-${side}` as Step['icon']
}

function buildSteps(g: Graph, nodes: number[], wayOf: number[], from: LngLat, to: LngLat, destName?: string): Step[] {
  const pt = (i: number) => g.coords[nodes[i]]
  const steps: Step[] = []
  if (nodes.length < 2) {
    return [
      { instruction: `Walk to ${destName ?? 'your destination'}`, metres: metres(from, to), at: from, icon: 'start' },
      { instruction: `Arrive at ${destName ?? 'your destination'}`, metres: 0, at: to, icon: 'arrive' },
    ]
  }

  // legs: consecutive segments on the same way label
  type Leg = { label: string; kind: string; startIdx: number; endIdx: number; metres: number }
  const legs: Leg[] = []
  for (let i = 1; i < nodes.length; i++) {
    const way = wayOf[i]
    const label = wayLabel(g, way)
    const kind = g.ways[way]?.[1] ?? 'f'
    const m = metres(pt(i - 1), pt(i))
    const last = legs[legs.length - 1]
    // unnamed walkways keep merging unless there's a real turn
    const turn = last && i >= 2 ? Math.abs(angle(pt(i - 2), pt(i - 1), pt(i))) : 0
    if (last && last.label === label && !(label === WALKWAY && turn > 45)) {
      last.endIdx = i
      last.metres += m
    } else {
      legs.push({ label, kind, startIdx: i - 1, endIdx: i, metres: m })
    }
  }

  // fold tiny legs (< 12 m) into the next one — but keep steps and street crossings
  for (let i = legs.length - 2; i >= 0; i--) {
    if (legs[i].metres < 12 && legs[i].kind !== 's' && legs[i].label !== CROSSING) {
      legs[i + 1].startIdx = legs[i].startIdx
      legs[i + 1].metres += legs[i].metres
      legs.splice(i, 1)
    }
  }

  const approach = metres(from, pt(0))
  legs.forEach((leg, li) => {
    const s = pt(leg.startIdx)
    const next = pt(Math.min(leg.startIdx + 1, nodes.length - 1))
    if (li === 0) {
      steps.push({
        instruction: `Head ${compass(bearing(s, next))} on ${leg.label}`,
        metres: leg.metres + approach,
        at: s,
        icon: 'start',
      })
      return
    }
    const before = pt(Math.max(leg.startIdx - 1, 0))
    const delta = ((bearing(s, next) - bearing(before, s) + 540) % 360) - 180
    let icon = turnIcon(delta)
    let instruction: string
    if (leg.kind === 's') {
      icon = 'steps'
      instruction = 'Take the steps'
    } else if (leg.label === CROSSING) {
      icon = 'straight'
      instruction = 'Cross the street at the crosswalk'
    } else if (icon === 'straight' && leg.label === WALKWAY && legs[li - 1].label === WALKWAY) {
      // nothing to do here — just keep walking; add the distance to the previous step
      steps[steps.length - 1].metres += leg.metres
      return
    } else if (icon === 'straight' && leg.label === WALKWAY) {
      instruction = 'Continue on the walkway'
    } else if (icon === 'straight') {
      instruction = `Continue onto ${leg.label}`
    } else {
      const words = { 'slight-left': 'Bear left', 'slight-right': 'Bear right', left: 'Turn left', right: 'Turn right', 'sharp-left': 'Turn sharp left', 'sharp-right': 'Turn sharp right' } as const
      instruction = `${words[icon as keyof typeof words]} onto ${leg.label}`
    }
    steps.push({ instruction, metres: leg.metres, at: s, icon })
  })

  // which side is the destination on?
  const end = pt(nodes.length - 1)
  const lastDir = bearing(pt(Math.max(nodes.length - 2, 0)), end)
  const side = ((bearing(end, to) - lastDir + 540) % 360) - 180
  const sideText = metres(end, to) < 8 ? '' : side < -20 ? ' — it’s on your left' : side > 20 ? ' — it’s on your right' : ' — straight ahead'
  steps.push({ instruction: `Arrive at ${destName ?? 'your destination'}${sideText}`, metres: 0, at: to, icon: 'arrive' })
  return steps
}

// ---------- live tracking helpers ----------
/** Distance from p to the segment a-b, and how far along a-b (0..1) the closest point is. */
function toSegment(p: LngLat, a: LngLat, b: LngLat) {
  const kx = Math.cos(p[1] * RAD) * 111320, ky = 110540
  const ax = (a[0] - p[0]) * kx, ay = (a[1] - p[1]) * ky
  const bx = (b[0] - p[0]) * kx, by = (b[1] - p[1]) * ky
  const dx = bx - ax, dy = by - ay
  const len2 = dx * dx + dy * dy
  const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0
  return { d: Math.hypot(ax + t * dx, ay + t * dy), t }
}

/** Where is the walker relative to the route? */
export function progressOnRoute(route: Route, p: LngLat) {
  let best = { d: Infinity, seg: 0, t: 0 }
  for (let i = 1; i < route.coords.length; i++) {
    const r = toSegment(p, route.coords[i - 1], route.coords[i])
    if (r.d < best.d) best = { d: r.d, seg: i - 1, t: r.t }
  }
  // metres remaining from the closest point
  let remaining = metres(route.coords[best.seg], route.coords[best.seg + 1]) * (1 - best.t)
  for (let i = best.seg + 2; i < route.coords.length; i++) remaining += metres(route.coords[i - 1], route.coords[i])
  // next step = first manoeuvre point still ahead of us
  const walked = route.metres - remaining
  let acc = 0, stepIndex = route.steps.length - 1
  for (let i = 0; i < route.steps.length; i++) {
    acc += route.steps[i].metres
    if (acc > walked + 5) { stepIndex = Math.min(i + 1, route.steps.length - 1); break }
  }
  return { offRouteMetres: best.d, remaining, stepIndex, arrived: remaining < 15 }
}
