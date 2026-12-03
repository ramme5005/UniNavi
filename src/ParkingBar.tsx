import { PERMITS, type PermitFilter, type PermitType } from './parking'

type Props = {
  on: boolean
  onToggle: () => void
  permit: PermitFilter
  onPermit: (p: PermitFilter) => void
  evening: boolean
  onEvening: (v: boolean) => void
  accessibleOnly: boolean
  onAccessible: (v: boolean) => void
}

/** Chip row under the search box: Parking on/off, "I have a … permit", evening and accessible filters. */
export default function ParkingBar({ on, onToggle, permit, onPermit, evening, onEvening, accessibleOnly, onAccessible }: Props) {
  return (
    <div className="chipbar" role="toolbar" aria-label="Parking filters">
      <button className={`chip-btn ${on ? 'on' : ''}`} aria-pressed={on} onClick={onToggle}>
        <span className="p-badge">P</span> Parking
      </button>
      {on && (
        <>
          <label className="permit-select">
            <span>My permit</span>
            <select value={permit} onChange={(e) => onPermit(e.target.value as PermitFilter)}>
              <option value="all">Show all lots</option>
              {(Object.keys(PERMITS) as PermitType[]).map((p) => (
                <option key={p} value={p}>{p === 'visitor' ? 'Visitor (no permit)' : PERMITS[p].label}</option>
              ))}
            </select>
          </label>
          <button className={`chip-btn ${evening ? 'on' : ''}`} aria-pressed={evening} onClick={() => onEvening(!evening)} title="General permits may use some Priority lots from 4:30 pm to midnight">
            🌙 After 4:30 pm
          </button>
          <button className={`chip-btn ${accessibleOnly ? 'on' : ''}`} aria-pressed={accessibleOnly} onClick={() => onAccessible(!accessibleOnly)}>
            ♿ Accessible
          </button>
        </>
      )}
    </div>
  )
}

export function ParkingLegend() {
  return (
    <div className="legend" aria-label="Parking legend">
      {(Object.keys(PERMITS) as PermitType[]).map((p) => (
        <span key={p}><i style={{ background: PERMITS[p].color }} />{PERMITS[p].label}</span>
      ))}
    </div>
  )
}
