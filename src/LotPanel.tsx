import { Bookmark, BookmarkCheck, Navigation, X } from 'lucide-react'
import { PERMITS, canUse, totalSpaces, type Lot, type ParkingData, type PermitFilter } from './parking'

type Props = {
  lot: Lot
  data: ParkingData
  permit: PermitFilter
  evening: boolean
  onClose: () => void
  onDirections: (() => void) | null
  saved: boolean
  onToggleSave: () => void
}

const SPACE_LABELS: Record<string, string> = {
  general: 'General',
  priority: 'Priority',
  resident: 'Resident',
  visitor: 'Visitor / metered',
  parking: 'Permit & hourly',
  accessible: 'Accessible ♿',
  loading: 'Loading zone',
  reserved: 'Reserved',
}

export default function LotPanel({ lot, data, permit, evening, onClose, onDirections, saved, onToggleSave }: Props) {
  const usable = canUse(lot, permit, evening)
  const { rates } = data
  const visitorInfo = lot.garage
    ? `$${rates.garageHourly}/hour, $${rates.garageDailyMax}/day max for visitors`
    : lot.permits.includes('visitor') && (lot.spaces.visitor ?? 0) > 0
      ? `Metered visitor spaces: $${rates.meterHourly}/hour, no time limit`
      : lot.permits.includes('general')
        ? `Visitors: buy a $${rates.visitorDayPermit} day permit online (TigerPark)`
        : null

  return (
    <aside className="panel" aria-label={`${lot.name} details`}>
      <button className="close" onClick={onClose} aria-label="Close"><X size={18} /></button>
      <div className="lot-head">
        <span className="lot-num" style={{ background: PERMITS[lot.primary].color }}>{lot.id}</span>
        <div>
          <h2>{lot.name}</h2>
          <p className="muted">
            {lot.garage ? 'Parking garage' : 'Surface lot'}
            {lot.gated != null && ` · ${lot.gated ? 'Gated' : 'Not gated'}`}
          </p>
        </div>
      </div>

      <div className="actions">
        <button className="btn primary" disabled={!onDirections} onClick={onDirections ?? undefined}><Navigation size={16} /> Directions</button>
        <button className={`btn ghost ${saved ? 'on' : ''}`} aria-pressed={saved} onClick={onToggleSave}>
          {saved ? <BookmarkCheck size={16} /> : <Bookmark size={16} />} {saved ? 'Saved' : 'Save'}
        </button>
      </div>

      <div className="permit-badges">
        {lot.permits.map((p) => (
          <span key={p} className="permit-badge" style={{ borderColor: PERMITS[p].color, color: PERMITS[p].color }}>
            {PERMITS[p].label}
          </span>
        ))}
        {lot.eveningGeneral && <span className="permit-badge evening">General after 4:30 pm</span>}
      </div>

      {permit !== 'all' && (
        <p className={`verdict ${usable ? 'yes' : 'no'}`}>
          {usable ? '✓ You can park here' : '✗ Not valid for your permit'}
          {permit === 'general' && lot.eveningGeneral && !lot.permits.includes('general') && (usable ? ' (evening access)' : ' before 4:30 pm')}
        </p>
      )}

      <h3>Spaces <span className="muted">({totalSpaces(lot)})</span></h3>
      <table className="spaces">
        <tbody>
          {Object.entries(lot.spaces).map(([k, v]) => (
            <tr key={k}><td>{SPACE_LABELS[k] ?? k}</td><td>{v}</td></tr>
          ))}
        </tbody>
      </table>
      {lot.notes.map((n) => <p key={n} className="muted small">{n}</p>)}
      {visitorInfo && <p className="small">{visitorInfo}</p>}

      {lot.confidence && lot.confidence !== 'confirmed' && (
        <p className="notice">
          Map position is {lot.confidence === 'likely' ? 'probable' : 'approximate'}. UofM doesn’t publish lot locations, so it was placed using the official campus map.
        </p>
      )}
      {!lot.lngLat && <p className="notice">This lot isn’t placed on the map yet.</p>}

      <p className="muted small">
        Source: <a href={lot.source} target="_blank" rel="noreferrer">UofM Parking & Transportation</a> · updated {data.updated}
      </p>
    </aside>
  )
}
