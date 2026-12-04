import { useMemo, useState } from 'react'
import { Bookmark, BookmarkCheck, Navigation, X } from 'lucide-react'
import { KIND_LABELS } from './campus'
import type { BuildingProps } from './types'
import { PERMITS, walkMinutes, type Lot, type PermitFilter } from './parking'
import { useUofMBuilding } from './useUofMBuildings'

export const kindLabel = (b: BuildingProps) =>
  b.kind ? KIND_LABELS[b.kind] ?? b.kind : b.uofmId ? 'University building' : 'Building'

type Props = {
  building: BuildingProps
  initialFilter?: string
  onClose: () => void
  /** closest lots the viewer's permit allows (null while loading / no location) */
  nearby: { lot: Lot; m: number }[] | null
  permit: PermitFilter
  onPickLot: (lot: Lot) => void
  /** null when the building has no map position */
  onDirections: (() => void) | null
  saved: boolean
  onToggleSave: () => void
}

export default function BuildingPanel({ building, initialFilter = '', onClose, nearby, permit, onPickLot, onDirections, saved, onToggleSave }: Props) {
  const details = useUofMBuilding(building.uofmId)
  const [filter, setFilter] = useState(initialFilter)
  const [photoOk, setPhotoOk] = useState(true)

  const departments = useMemo(() => {
    const list = details?.departments ?? []
    const q = filter.trim().toLowerCase()
    return q ? list.filter((d) => `${d.name} ${d.room ?? ''}`.toLowerCase().includes(q)) : list
  }, [details, filter])

  const photo = details?.photo ?? building.photo
  const address = details?.address ?? building.address

  return (
    <aside className="panel" aria-label={`${building.name} details`}>
      <button className="close" onClick={onClose} aria-label="Close"><X size={18} /></button>

      {photo && photoOk && (
        <figure className="photo">
          <img src={photo} alt={building.name ?? ''} onError={() => setPhotoOk(false)} />
          <figcaption>Photo: University of Memphis</figcaption>
        </figure>
      )}

      <h2>
        {details?.name ?? building.name}
        {(details?.abbr ?? building.abbr) && <span className="abbr">{details?.abbr ?? building.abbr}</span>}
      </h2>
      <p className="muted">{kindLabel(building)}</p>
      {building.featureId == null && building.uofmId != null && (
        <p className="notice">This building isn’t drawn on the map yet.</p>
      )}

      <dl>
        {address && (<><dt>Address</dt><dd>{address}{details?.cityLine ? `, ${details.cityLine}` : ', Memphis, TN 38152'}</dd></>)}
        {building.levels && (<><dt>Floors</dt><dd>{building.levels}</dd></>)}
      </dl>

      <div className="actions">
        <button className="btn primary" disabled={!onDirections} onClick={onDirections ?? undefined}><Navigation size={16} /> Directions</button>
        <button className={`btn ghost ${saved ? 'on' : ''}`} aria-pressed={saved} onClick={onToggleSave}>
          {saved ? <BookmarkCheck size={16} /> : <Bookmark size={16} />} {saved ? 'Saved' : 'Save'}
        </button>
        {details?.floorPlans && <a className="chip" href={details.floorPlans} target="_blank" rel="noreferrer">Floor plans ↗</a>}
      </div>

      {nearby && nearby.length > 0 && (
        <section>
          <h3>
            Parking nearby{' '}
            <span className="muted">
              {permit === 'all' ? '(any permit)' : `(${permit === 'visitor' ? 'visitor' : PERMITS[permit].label + ' permit'})`}
            </span>
          </h3>
          <ul className="nearby">
            {nearby.map(({ lot, m }) => (
              <li key={lot.id}>
                <button onClick={() => onPickLot(lot)}>
                  <span className="lot-num small" style={{ background: PERMITS[lot.primary].color }}>{lot.id}</span>
                  <span className="nearby-text">
                    <strong>{lot.name}</strong>
                    <small>{PERMITS[lot.primary].label}{lot.garage ? ' garage' : ' lot'}{lot.confidence === 'approximate' ? ' · approx. location' : ''}</small>
                  </span>
                  <span className="walk">🚶 {walkMinutes(m)} min</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {details && details.departments.length > 0 && (
        <section>
          <h3>Departments & offices <span className="muted">({details.departments.length})</span></h3>
          {(details.departments.length > 6 || filter) && (
            <input
              className="filter"
              placeholder="Filter departments or rooms…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          )}
          <ul className="depts">
            {departments.map((d, i) => (
              // the UofM data has some exact duplicates (same name + room), so include the index
              <li key={`${d.name}-${d.room}-${i}`}>
                <span className="dept-name">{d.name}</span>
                <span className="dept-meta">
                  {d.room && <span>Room {d.room}</span>}
                  {d.phone && <a href={`tel:${d.phone}`}>{d.phone}</a>}
                </span>
              </li>
            ))}
            {departments.length === 0 && <li className="muted">No matches</li>}
          </ul>
        </section>
      )}

      {details ? (
        <p className="muted small">
          Source: <a href={details.sourceUrl} target="_blank" rel="noreferrer">UofM Campus Map</a>
        </p>
      ) : building.uofmId == null ? (
        <p className="muted small">No official UofM details for this building.</p>
      ) : null}
    </aside>
  )
}
