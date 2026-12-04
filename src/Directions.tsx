import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft, ArrowUp, ArrowUpLeft, ArrowUpRight, CornerUpLeft, CornerUpRight, Flag, Footprints, LocateFixed,
  MapPin, Navigation, Play, Square, TrendingUp, X,
} from 'lucide-react'
import SearchBox from './SearchBox'
import type { SearchResult } from './search'
import type { FlyTarget } from './CampusMap'
import type { GeoState } from './useGeolocation'
import {
  findRoute, inCoverage, loadGraph, metres, nearestNode, progressOnRoute, walkMinutes,
  type Graph, type LngLat, type Route, type Step,
} from './routing'

export type Destination = { name: string; kind: 'building' | 'lot'; ref: string; center: LngLat }
type Origin = { type: 'gps' } | { type: 'place'; name: string; center: LngLat }

type Props = {
  destination: Destination
  geo: GeoState
  onRoute: (route: Route | null) => void
  onCamera: (t: FlyTarget) => void
  /** simulated walker position (Preview walk) — shown as the blue dot */
  onSimulatedPosition: (p: LngLat | null) => void
  onNavigatingChange: (on: boolean) => void
  onClose: () => void
}

// Handy starting points when GPS isn't available or you're away from campus
const QUICK_STARTS: { name: string; center: LngLat }[] = [
  { name: 'University Center', center: [-89.937315, 35.117686] },
  { name: 'McWherter Library', center: [-89.936108, 35.120856] },
  { name: 'Zach Curlin Garage', center: [-89.935466, 35.117785] },
  { name: 'Innovation Garage', center: [-89.938326, 35.121782] },
]

export const STEP_ICON: Record<Step['icon'], typeof ArrowUp> = {
  start: Navigation,
  straight: ArrowUp,
  'slight-left': ArrowUpLeft,
  'slight-right': ArrowUpRight,
  left: CornerUpLeft,
  right: CornerUpRight,
  'sharp-left': CornerUpLeft,
  'sharp-right': CornerUpRight,
  steps: TrendingUp,
  arrive: Flag,
}

const fmtDist = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 5) * 5} m`)
const fmtFeet = (m: number) => (m * 3.281 >= 1000 ? `${(m / 1609).toFixed(1)} mi` : `${Math.round((m * 3.281) / 10) * 10} ft`)

/** Point `d` metres along a line. */
function along(coords: LngLat[], d: number): LngLat {
  for (let i = 1; i < coords.length; i++) {
    const seg = metres(coords[i - 1], coords[i])
    if (d <= seg) {
      const t = seg ? d / seg : 0
      return [coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * t, coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * t]
    }
    d -= seg
  }
  return coords[coords.length - 1]
}

export default function Directions({ destination, geo, onRoute, onCamera, onSimulatedPosition, onNavigatingChange, onClose }: Props) {
  const [graph, setGraph] = useState<Graph | null>(null)
  const [origin, setOrigin] = useState<Origin>({ type: 'gps' })
  const [avoidSteps, setAvoidSteps] = useState(false)
  const [navigating, setNavigating] = useState(false)
  const [simulating, setSimulating] = useState(false)
  const [simPos, setSimPos] = useState<LngLat | null>(null)
  const [activeRoute, setActiveRoute] = useState<Route | null>(null)
  const [arrived, setArrived] = useState(false)

  useEffect(() => { loadGraph().then(setGraph) }, [])

  // Is GPS usable for campus directions?
  const gps = geo.position
  const gpsIssue = useMemo(() => {
    if (origin.type !== 'gps') return null
    if (geo.status === 'denied' || geo.status === 'unavailable') return geo.message
    if (!gps || !graph) return null
    if (!inCoverage(graph, gps) || nearestNode(graph, gps).metres > 400) {
      const km = metres(gps, destination.center) / 1000
      return `You’re about ${km < 10 ? km.toFixed(1) : Math.round(km)} km from campus. Walking directions work on campus — pick a starting point below, or try “Preview walk”.`
    }
    return null
  }, [origin, geo, gps, graph, destination])

  const start: LngLat | null = origin.type === 'place' ? origin.center : gpsIssue ? null : gps

  // Planned route (recomputed as GPS updates while planning)
  const planned = useMemo(() => {
    if (!graph || !start) return null
    return findRoute(graph, start, destination.center, { avoidSteps, destinationName: destination.name })
  }, [graph, start, destination, avoidSteps])

  const route = navigating ? activeRoute : planned
  useEffect(() => onRoute(route), [route, onRoute])
  useEffect(() => () => { onRoute(null); onSimulatedPosition(null); onNavigatingChange(false) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Fit the whole route on screen when the trip changes (not on every GPS tick)
  const tripKey = `${origin.type === 'place' ? origin.name : 'gps'}|${destination.kind}:${destination.ref}|${avoidSteps}|${!!planned}`
  const fitted = useRef('')
  useEffect(() => {
    if (!planned || navigating || fitted.current === tripKey) return
    fitted.current = tripKey
    onCamera({ fit: planned.coords, key: Date.now() })
  }, [planned, tripKey, navigating, onCamera])

  // ---- live navigation ----
  const here = simulating ? simPos : gps
  const progress = useMemo(() => (navigating && activeRoute && here ? progressOnRoute(activeRoute, here) : null), [navigating, activeRoute, here])

  // follow the walker
  useEffect(() => {
    if (navigating && here) onCamera({ center: here, key: Date.now(), follow: true, zoom: 18 })
  }, [navigating, here, onCamera])

  // re-route when you wander off (real GPS only)
  useEffect(() => {
    if (!navigating || simulating || !progress || !graph || !gps || progress.offRouteMetres < 35) return
    const r = findRoute(graph, gps, destination.center, { avoidSteps, destinationName: destination.name })
    if (r) setActiveRoute(r)
  }, [navigating, simulating, progress, graph, gps, destination, avoidSteps])

  useEffect(() => {
    if (progress?.arrived) {
      setArrived(true)
      setSimulating(false)
    }
  }, [progress])

  // "Preview walk": move a virtual walker along the route at ~6x walking speed
  useEffect(() => {
    if (!simulating || !activeRoute) return
    let d = 0
    const id = setInterval(() => {
      d += 1.4 * 6 * 0.25
      const p = along(activeRoute.coords, d)
      setSimPos(p)
      onSimulatedPosition(p)
      if (d >= activeRoute.metres) clearInterval(id)
    }, 250)
    return () => clearInterval(id)
  }, [simulating, activeRoute, onSimulatedPosition])

  const begin = (simulate: boolean) => {
    if (!planned) return
    setActiveRoute(planned)
    setArrived(false)
    setSimulating(simulate)
    setSimPos(simulate ? planned.coords[0] : null)
    setNavigating(true)
    onNavigatingChange(true)
  }
  const end = () => {
    setNavigating(false)
    setSimulating(false)
    setSimPos(null)
    onSimulatedPosition(null)
    onNavigatingChange(false)
    setArrived(false)
    if (planned) onCamera({ fit: planned.coords, key: Date.now() })
  }

  const pickOrigin = (r: SearchResult) => {
    if (r.entry.center) setOrigin({ type: 'place', name: r.entry.name, center: r.entry.center })
  }

  // ---------- navigation mode ----------
  if (navigating && activeRoute) {
    const i = progress?.stepIndex ?? 0
    const step = activeRoute.steps[i]
    const Icon = STEP_ICON[step.icon]
    const walked = progress ? activeRoute.metres - progress.remaining : 0
    const toManoeuvre = Math.max(0, activeRoute.steps.slice(0, i).reduce((s, x) => s + x.metres, 0) - walked)
    const remaining = progress?.remaining ?? activeRoute.metres
    return (
      <>
        <div className="nav-banner" role="status" aria-live="polite">
          <div className="nav-icon"><Icon size={34} strokeWidth={2.4} /></div>
          <div className="nav-text">
            {!arrived && step.icon !== 'arrive' && <span className="nav-dist">{fmtFeet(toManoeuvre)}</span>}
            <strong>{arrived ? `You’ve arrived at ${destination.name}` : step.instruction}</strong>
            {!here && !arrived && <small>Waiting for your location…</small>}
          </div>
        </div>
        <div className="nav-bottom">
          <div>
            <strong>{arrived ? 'Arrived' : `${walkMinutes(remaining)} min`}</strong>
            <span>{arrived ? destination.name : `${fmtFeet(remaining)} · ${simulating ? 'preview walk' : 'walking'}`}</span>
          </div>
          <button className="btn danger" onClick={end}><Square size={16} /> {arrived ? 'Done' : 'End'}</button>
        </div>
      </>
    )
  }

  // ---------- planning ----------
  return (
    <section className="directions" aria-label="Directions">
      <div className="sheet-head">
        <button className="icon-btn" onClick={onClose} aria-label="Back"><ArrowLeft size={20} /></button>
        <h2>Directions</h2>
        <button className="icon-btn" onClick={onClose} aria-label="Close directions"><X size={20} /></button>
      </div>

      <div className="od">
        <div className="od-row">
          <span className="od-dot from" aria-hidden />
          {origin.type === 'gps' ? (
            <div className="od-field">
              <LocateFixed size={16} /> <span>Your location</span>
              {geo.status === 'locating' && <span className="muted small"> · locating…</span>}
            </div>
          ) : (
            <div className="od-field">
              <MapPin size={16} /> <span>{origin.name}</span>
              <button className="link" onClick={() => setOrigin({ type: 'gps' })}>Use my location</button>
            </div>
          )}
        </div>
        <div className="od-line" aria-hidden />
        <div className="od-row">
          <span className="od-dot to" aria-hidden />
          <div className="od-field"><Flag size={16} /> <strong>{destination.name}</strong></div>
        </div>
      </div>

      {gpsIssue && <p className="notice">{gpsIssue}</p>}
      {(gpsIssue || origin.type === 'place') && (
        <div className="start-picker">
          <SearchBox onPick={pickOrigin} placeholder="Start from a building…" compact />
          <div className="quick-starts">
            {QUICK_STARTS.map((q) => (
              <button key={q.name} className={`pill ${origin.type === 'place' && origin.name === q.name ? 'on' : ''}`} onClick={() => setOrigin({ type: 'place', ...q })}>
                {q.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <label className="toggle">
        <input type="checkbox" checked={avoidSteps} onChange={(e) => setAvoidSteps(e.target.checked)} />
        <span>Avoid stairs (accessible route)</span>
      </label>

      {!graph && <p className="muted">Loading campus paths…</p>}
      {graph && start && !planned && <p className="notice">Couldn’t find a walking route between these points.</p>}

      {planned && (
        <>
          <div className="route-summary">
            <div>
              <strong>{planned.minutes} min</strong>
              <span>{fmtFeet(planned.metres)} · {fmtDist(planned.metres)} walk</span>
            </div>
            <div className="route-actions">
              {origin.type === 'gps' && !gpsIssue && (
                <button className="btn primary" onClick={() => begin(false)}><Navigation size={16} /> Start</button>
              )}
              <button className={`btn ${origin.type === 'gps' && !gpsIssue ? 'ghost' : 'primary'}`} onClick={() => begin(true)}>
                <Play size={16} /> Preview walk
              </button>
            </div>
          </div>
          <ol className="steps">
            {planned.steps.map((s, i) => {
              const Icon = STEP_ICON[s.icon]
              return (
                <li key={i}>
                  <span className="step-icon"><Icon size={18} /></span>
                  <span className="step-text">{s.instruction}</span>
                  {s.metres > 0 && <span className="step-dist">{fmtFeet(s.metres)}</span>}
                </li>
              )
            })}
          </ol>
          <p className="muted small"><Footprints size={12} /> Walking paths from OpenStreetMap. Use caution — paths may not reflect construction or closures.</p>
        </>
      )}
    </section>
  )
}
