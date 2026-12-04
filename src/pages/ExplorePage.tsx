import { useEffect, useMemo, useState } from 'react'
import { Building2, ChevronRight } from 'lucide-react'
import { loadIndex } from '../SearchBox'
import type { IndexEntry } from '../search'
import { CATEGORIES, type CategoryKey } from '../Shell'
import { PERMITS, totalSpaces, type Lot, type ParkingData } from '../parking'

type Props = {
  category: CategoryKey | null
  onCategory: (c: CategoryKey | null) => void
  parking: ParkingData | null
  onOpenBuilding: (e: IndexEntry) => void
  onOpenLot: (l: Lot) => void
}

// Hand-picked highlights shown first
const POPULAR = ['UC', 'ML', 'REC', 'FIT', 'DH', 'AD', 'CFA', 'FH']
const CAT_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]))

export function Thumb({ src, alt }: { src: string | null; alt: string }) {
  const [ok, setOk] = useState(true)
  return src && ok ? <img className="thumb" src={src} alt={alt} loading="lazy" onError={() => setOk(false)} /> : <span className="thumb placeholder"><Building2 size={22} /></span>
}

export default function ExplorePage({ category, onCategory, parking, onOpenBuilding, onOpenLot }: Props) {
  const [index, setIndex] = useState<IndexEntry[] | null>(null)
  useEffect(() => { loadIndex().then(setIndex) }, [])

  const buildings = useMemo(() => {
    if (!index) return []
    const list = category && category !== 'parking' ? index.filter((e) => e.cats.includes(category)) : index
    return [...list].sort((a, b) => a.name.localeCompare(b.name))
  }, [index, category])

  const popular = useMemo(() => (index ? POPULAR.map((a) => index.find((e) => e.abbr === a)).filter((e): e is IndexEntry => !!e) : []), [index])

  return (
    <div className="page">
      <h2 className="page-title">Explore</h2>
      <div className="pills" role="tablist" aria-label="Filter by category">
        <button className={`pill ${!category ? 'on' : ''}`} onClick={() => onCategory(null)}>All</button>
        {CATEGORIES.map((c) => (
          <button key={c.key} className={`pill ${category === c.key ? 'on' : ''}`} onClick={() => onCategory(c.key)}>{c.label}</button>
        ))}
      </div>

      {category === 'parking' ? (
        <section>
          <h3 className="section-title">Parking lots & garages</h3>
          <ul className="list">
            {(parking?.lots ?? []).map((l) => (
              <li key={l.id}>
                <button className="row" onClick={() => onOpenLot(l)}>
                  <span className="lot-num" style={{ background: PERMITS[l.primary].color }}>{l.id}</span>
                  <span className="row-text">
                    <strong>{l.name}</strong>
                    <small>{l.permits.map((p) => PERMITS[p].label).join(' · ')} · {totalSpaces(l)} spaces{!l.lngLat ? ' · not on map yet' : ''}</small>
                  </span>
                  <ChevronRight size={18} className="chev" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <>
          {!category && popular.length > 0 && (
            <section>
              <h3 className="section-title">Popular destinations</h3>
              <div className="cards">
                {popular.map((e) => (
                  <button key={e.uofmId} className="card" onClick={() => onOpenBuilding(e)}>
                    <Thumb src={e.photo} alt={e.name} />
                    <strong>{e.name}</strong>
                    <small>{e.abbr}{e.cats[0] ? ` · ${CAT_LABEL[e.cats[0]]}` : ''}</small>
                  </button>
                ))}
              </div>
            </section>
          )}
          <section>
            <h3 className="section-title">{category ? `${CAT_LABEL[category]} buildings` : 'All buildings'} <span className="muted">({buildings.length})</span></h3>
            {!index && <p className="muted">Loading…</p>}
            <ul className="list">
              {buildings.map((e) => (
                <li key={e.uofmId}>
                  <button className="row" onClick={() => onOpenBuilding(e)}>
                    <Thumb src={e.photo} alt="" />
                    <span className="row-text">
                      <strong>{e.name}</strong>
                      <small>
                        {[e.abbr, e.cats.map((c) => CAT_LABEL[c]).join(', ') || null, e.center ? null : 'not on map yet'].filter(Boolean).join(' · ')}
                      </small>
                    </span>
                    <ChevronRight size={18} className="chev" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  )
}
