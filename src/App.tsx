import { useEffect, useMemo, useState } from 'react'
import type * as maplibregl from 'maplibre-gl'
import CampusMap, { type FlyTarget } from './CampusMap'
import BuildingPanel, { kindLabel } from './BuildingPanel'
import LotPanel from './LotPanel'
import ParkingBar, { ParkingLegend } from './ParkingBar'
import ParkingLayer from './ParkingLayer'
import SearchBox from './SearchBox'
import { isEvening, loadParking, nearestLots, type Lot, type ParkingData, type PermitFilter } from './parking'
import type { SearchResult } from './search'
import type { BuildingProps, HoverInfo } from './types'

type Selection =
  | { kind: 'building'; building: BuildingProps; filter?: string; key: number }
  | { kind: 'lot'; lot: Lot; key: number }

// Remember the viewer's permit between visits (no login needed)
const PERMIT_KEY = 'uninav.permit'
const savedPermit = (localStorage.getItem(PERMIT_KEY) as PermitFilter | null) ?? 'all'

export default function App() {
  const [hover, setHover] = useState<HoverInfo | null>(null)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [flyTo, setFlyTo] = useState<FlyTarget | null>(null)
  const [map, setMap] = useState<maplibregl.Map | null>(null)

  // Parking
  const [parking, setParking] = useState<ParkingData | null>(null)
  const [parkingOn, setParkingOn] = useState(false)
  const [permit, setPermit] = useState<PermitFilter>(savedPermit)
  const [evening, setEvening] = useState(isEvening())
  const [accessibleOnly, setAccessibleOnly] = useState(false)
  useEffect(() => { loadParking().then(setParking) }, [])
  useEffect(() => localStorage.setItem(PERMIT_KEY, permit), [permit])

  const selectBuilding = (building: BuildingProps | null, filter?: string) =>
    setSelection(building ? { kind: 'building', building, filter, key: Date.now() } : null)

  const selectLot = (lot: Lot) => {
    setParkingOn(true)
    setSelection({ kind: 'lot', lot, key: Date.now() })
    if (lot.lngLat) setFlyTo({ center: lot.lngLat, key: Date.now() })
  }

  const onPick = ({ entry, filter }: SearchResult) => {
    selectBuilding(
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
        center: entry.center ?? undefined,
      },
      filter,
    )
    if (entry.center) setFlyTo({ center: entry.center, key: Date.now() })
  }

  const nearby = useMemo(() => {
    if (selection?.kind !== 'building' || !parking || !selection.building.center) return null
    return nearestLots(parking, selection.building.center, permit, evening, 3)
  }, [selection, parking, permit, evening])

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

      <ParkingBar
        on={parkingOn}
        onToggle={() => setParkingOn((v) => !v)}
        permit={permit}
        onPermit={setPermit}
        evening={evening}
        onEvening={setEvening}
        accessibleOnly={accessibleOnly}
        onAccessible={setAccessibleOnly}
      />
      {parkingOn && <ParkingLegend />}

      <CampusMap
        onHover={setHover}
        onSelect={(b) => selectBuilding(b)}
        selectedFeatureId={selection?.kind === 'building' ? selection.building.featureId ?? null : null}
        flyTo={flyTo}
        onMapReady={setMap}
      />
      <ParkingLayer
        map={map}
        data={parking}
        visible={parkingOn}
        permit={permit}
        evening={evening}
        accessibleOnly={accessibleOnly}
        selectedLotId={selection?.kind === 'lot' ? selection.lot.id : null}
        onSelectLot={selectLot}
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

      {selection?.kind === 'building' && (
        <BuildingPanel
          key={selection.key}
          building={selection.building}
          initialFilter={selection.filter}
          onClose={() => setSelection(null)}
          nearby={nearby}
          permit={permit}
          onPickLot={selectLot}
        />
      )}
      {selection?.kind === 'lot' && parking && (
        <LotPanel
          key={selection.key}
          lot={selection.lot}
          data={parking}
          permit={permit}
          evening={evening}
          onClose={() => setSelection(null)}
        />
      )}
    </div>
  )
}
