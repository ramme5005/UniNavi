import { useState } from 'react'
import CampusMap, { type FlyTarget } from './CampusMap'
import BuildingPanel, { kindLabel } from './BuildingPanel'
import SearchBox from './SearchBox'
import type { SearchResult } from './search'
import type { BuildingProps, HoverInfo } from './types'

type Selection = { building: BuildingProps; filter?: string; key: number }

export default function App() {
  const [hover, setHover] = useState<HoverInfo | null>(null)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [flyTo, setFlyTo] = useState<FlyTarget | null>(null)

  const select = (building: BuildingProps | null, filter?: string) =>
    setSelection(building ? { building, filter, key: Date.now() } : null)

  const onPick = ({ entry, filter }: SearchResult) => {
    select(
      {
        osmId: entry.osmId ?? '',
        name: entry.name,
        shortName: null,
        kind: entry.kind,
        address: entry.address,
        levels: null,
        website: null,
        uofmId: entry.uofmId,
        abbr: entry.abbr,
        photo: entry.photo,
        departmentCount: entry.departmentCount,
        featureId: entry.featureId ?? undefined,
      },
      filter,
    )
    if (entry.center) setFlyTo({ center: entry.center, key: Date.now() })
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo">U</span>
          <span>
            <strong>UniNav</strong>
            <small>University of Memphis</small>
          </span>
        </div>
        <SearchBox onPick={onPick} />
      </header>

      <CampusMap
        onHover={setHover}
        onSelect={(b) => select(b)}
        selectedFeatureId={selection?.building.featureId ?? null}
        flyTo={flyTo}
      />

      {hover && !selection && (
        <div className="hover-card" style={{ left: hover.x + 14, top: hover.y + 14 }}>
          <strong>
            {hover.building.name}
            {hover.building.abbr && <span className="abbr">{hover.building.abbr}</span>}
          </strong>
          <span>{kindLabel(hover.building)}</span>
          {hover.building.address && <span className="muted">{hover.building.address}</span>}
          {!!hover.building.departmentCount && (
            <span className="muted">{hover.building.departmentCount} departments & offices</span>
          )}
          <span className="hint">Click for details</span>
        </div>
      )}

      {selection && (
        <BuildingPanel
          key={selection.key}
          building={selection.building}
          initialFilter={selection.filter}
          onClose={() => setSelection(null)}
        />
      )}
    </div>
  )
}
