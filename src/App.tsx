import { useCallback, useEffect, useMemo, useState } from 'react'
import type * as maplibregl from 'maplibre-gl'
import { ChevronUp } from 'lucide-react'
import CampusMap, { type Category, type FlyTarget } from './CampusMap'
import BuildingPanel, { kindLabel } from './BuildingPanel'
import LotPanel from './LotPanel'
import ParkingBar, { ParkingLegend } from './ParkingBar'
import ParkingLayer from './ParkingLayer'
import RouteLayer from './RouteLayer'
import MapControls from './MapControls'
import Directions, { type Destination } from './Directions'
import SearchBox, { loadIndex } from './SearchBox'
import { Categories, Header, TabBar, type CategoryKey, type Tab } from './Shell'
import ExplorePage, { Thumb } from './pages/ExplorePage'
import SavedPage from './pages/SavedPage'
import ProfilePage, { initials } from './pages/ProfilePage'
import { useAuth } from './auth/AuthProvider'
import { useUserPlaces } from './auth/useUserPlaces'
import { useGeolocation } from './useGeolocation'
import { isEvening, loadParking, nearestLots, type Lot, type ParkingData, type PermitFilter } from './parking'
import type { IndexEntry, SearchResult } from './search'
import type { LngLat, Route } from './routing'
import type { BuildingProps, HoverInfo } from './types'
import type { RecentPlace, SavedPlace } from './lib/supabase'

type Selection =
  | { kind: 'building'; building: BuildingProps; filter?: string; key: number }
  | { kind: 'lot'; lot: Lot; key: number }

// Logged-out visitors keep their permit in this browser; logged-in users keep it in their profile
const PERMIT_KEY = 'uninav.permit'
const POPULAR = ['UC', 'ML', 'REC', 'FIT', 'DH', 'CFA']

const toBuilding = (e: IndexEntry): BuildingProps => ({
  osmId: e.osmId ?? '',
  name: e.name,
  shortName: null,
  kind: e.kind,
  address: e.address,
  levels: null,
  website: null,
  uofmId: e.uofmId,
  abbr: e.abbr,
  photo: e.photo,
  departmentCount: e.departmentCount,
  featureId: e.featureId ?? undefined,
  center: e.center ?? undefined,
})

const buildingRef = (b: BuildingProps) => (b.uofmId != null ? String(b.uofmId) : b.osmId)

export default function App() {
  const auth = useAuth()
  const places = useUserPlaces()

  const [tab, setTab] = useState<Tab>('map')
  const [hover, setHover] = useState<HoverInfo | null>(null)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [flyTo, setFlyTo] = useState<FlyTarget | null>(null)
  const [map, setMap] = useState<maplibregl.Map | null>(null)
  const [index, setIndex] = useState<IndexEntry[] | null>(null)
  const [category, setCategory] = useState<Category | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false) // mobile home sheet expanded?
  const [profileNotice, setProfileNotice] = useState<string | null>(null)
  useEffect(() => { loadIndex().then(setIndex) }, [])

  // Directions & location
  const [directionsTo, setDirectionsTo] = useState<Destination | null>(null)
  const [route, setRoute] = useState<Route | null>(null)
  const [simPos, setSimPos] = useState<LngLat | null>(null)
  const [navigating, setNavigating] = useState(false)
  const [locating, setLocating] = useState(false)
  const geo = useGeolocation(!!directionsTo || locating)

  // Parking
  const [parking, setParking] = useState<ParkingData | null>(null)
  const [parkingOn, setParkingOn] = useState(false)
  const [localPermit, setLocalPermit] = useState<PermitFilter>(() => (localStorage.getItem(PERMIT_KEY) as PermitFilter | null) ?? 'all')
  const [evening, setEvening] = useState(isEvening())
  const [accessibleOnly, setAccessibleOnly] = useState(false)
  useEffect(() => { loadParking().then(setParking) }, [])

  const permit: PermitFilter = auth.user && auth.profile ? auth.profile.permit : localPermit
  const setPermit = (p: PermitFilter) => {
    setLocalPermit(p)
    localStorage.setItem(PERMIT_KEY, p)
    if (auth.user) auth.updateProfile({ permit: p })
  }

  // A password-reset link lands on the Profile tab
  useEffect(() => { if (auth.recovering) setTab('profile') }, [auth.recovering])
  // Clear the "log in to save" hint once logged in
  useEffect(() => { if (auth.user) setProfileNotice(null) }, [auth.user])

  // ---------- selecting things ----------
  const selectBuilding = (building: BuildingProps | null, filter?: string) => {
    setDirectionsTo(null)
    setSelection(building ? { kind: 'building', building, filter, key: Date.now() } : null)
  }

  const openEntry = (entry: IndexEntry, filter?: string) => {
    setTab('map')
    selectBuilding(toBuilding(entry), filter)
    if (entry.center) setFlyTo({ center: entry.center, key: Date.now() })
  }

  const selectLot = (lot: Lot) => {
    setTab('map')
    setDirectionsTo(null)
    setParkingOn(true)
    setSelection({ kind: 'lot', lot, key: Date.now() })
    if (lot.lngLat) setFlyTo({ center: lot.lngLat, key: Date.now() })
  }

  const onPick = ({ entry, filter }: SearchResult) => openEntry(entry, filter)

  const openPlace = (p: SavedPlace | RecentPlace) => {
    if (p.kind === 'lot') {
      const lot = parking?.lots.find((l) => l.id === p.ref)
      if (lot) selectLot(lot)
    } else {
      const e = index?.find((x) => String(x.uofmId) === p.ref || x.osmId === p.ref)
      if (e) openEntry(e)
    }
  }
  const photoFor = (p: SavedPlace | RecentPlace) => index?.find((x) => String(x.uofmId) === p.ref)?.photo ?? null

  // ---------- categories ----------
  const activeCategory: CategoryKey | null = category ?? (parkingOn ? 'parking' : null)
  const chooseCategory = (c: CategoryKey | null) => {
    setParkingOn(c === 'parking')
    setCategory(c && c !== 'parking' ? c : null)
    if (!c) return
    // frame everything in the chosen category
    const pts: [number, number][] =
      c === 'parking'
        ? (parking?.lots ?? []).flatMap((l) => (l.lngLat ? [l.lngLat] : []))
        : (index ?? []).filter((e) => e.cats.includes(c) && e.center).map((e) => e.center!)
    if (pts.length > 1) setFlyTo({ fit: pts, key: Date.now(), minZoom: 15 })
    else if (pts.length === 1) setFlyTo({ center: pts[0], key: Date.now(), zoom: 17.5 })
  }

  // ---------- saving & directions ----------
  const toggleSave = async (p: { kind: 'building' | 'lot'; ref: string; name: string }) => {
    const r = await places.toggleSave(p)
    if (r.error === 'login') {
      setProfileNotice(`Log in or create a free account to save “${p.name}”.`)
      setTab('profile')
    }
  }

  const startDirections = (d: Destination) => {
    setDirectionsTo(d)
    places.addRecent({ kind: d.kind, ref: d.ref, name: d.name })
  }

  const nearby = useMemo(() => {
    if (selection?.kind !== 'building' || !parking || !selection.building.center) return null
    return nearestLots(parking, selection.building.center, permit, evening, 3)
  }, [selection, parking, permit, evening])

  // "Locate me": centre on the first fix after the button is pressed
  const [locateKey, setLocateKey] = useState(0)
  useEffect(() => {
    if (!locateKey || !geo.position) return
    setFlyTo({ center: geo.position, key: Date.now(), zoom: 17.5 })
    setLocateKey(0)
  }, [locateKey, geo.position])
  const locateMe = () => {
    setLocating(true)
    setLocateKey(Date.now())
  }

  const onNavigatingChange = useCallback((on: boolean) => setNavigating(on), [])
  const closeDirections = useCallback(() => setDirectionsTo(null), [])

  const me = simPos ?? geo.position
  const popular = useMemo(() => (index ? POPULAR.map((a) => index.find((e) => e.abbr === a)).filter((e): e is IndexEntry => !!e) : []), [index])
  const userName = auth.user ? auth.profile?.display_name || auth.user.email?.split('@')[0] || '' : null

  // ---------- sheet content (map tab) ----------
  let sheet: React.ReactNode = null
  let sheetKind: 'detail' | 'home' = 'home'
  if (directionsTo) {
    sheetKind = 'detail'
    sheet = (
      <Directions
        key={`${directionsTo.kind}:${directionsTo.ref}`}
        destination={directionsTo}
        geo={geo}
        onRoute={setRoute}
        onCamera={setFlyTo}
        onSimulatedPosition={setSimPos}
        onNavigatingChange={onNavigatingChange}
        onClose={closeDirections}
      />
    )
  } else if (selection?.kind === 'building') {
    sheetKind = 'detail'
    const b = selection.building
    const ref = buildingRef(b)
    const name = b.name ?? 'Building'
    sheet = (
      <BuildingPanel
        key={selection.key}
        building={b}
        initialFilter={selection.filter}
        onClose={() => setSelection(null)}
        nearby={nearby}
        permit={permit}
        onPickLot={selectLot}
        onDirections={b.center ? () => startDirections({ name, kind: 'building', ref, center: b.center! }) : null}
        saved={places.isSaved({ kind: 'building', ref })}
        onToggleSave={() => toggleSave({ kind: 'building', ref, name })}
      />
    )
  } else if (selection?.kind === 'lot' && parking) {
    sheetKind = 'detail'
    const l = selection.lot
    const name = `Lot ${l.id} · ${l.name}`
    sheet = (
      <LotPanel
        key={selection.key}
        lot={l}
        data={parking}
        permit={permit}
        evening={evening}
        onClose={() => setSelection(null)}
        onDirections={l.lngLat ? () => startDirections({ name: l.name, kind: 'lot', ref: l.id, center: l.lngLat! }) : null}
        saved={places.isSaved({ kind: 'lot', ref: l.id })}
        onToggleSave={() => toggleSave({ kind: 'lot', ref: l.id, name })}
      />
    )
  } else {
    sheet = (
      <div className="home">
        <button className="sheet-grab" onClick={() => setSheetOpen((o) => !o)} aria-expanded={sheetOpen}>
          <span className="grabber" aria-hidden />
          <span className="home-title">Popular destinations</span>
          <ChevronUp size={18} className={`grab-chev ${sheetOpen ? 'open' : ''}`} />
        </button>
        <div className="home-body">
          <ul className="list">
            {popular.map((e) => (
              <li key={e.uofmId}>
                <button className="row" onClick={() => openEntry(e)}>
                  <Thumb src={e.photo} alt="" />
                  <span className="row-text"><strong>{e.name}</strong><small>{e.abbr} · {e.address ?? 'Main campus'}</small></span>
                  <span className="go">Go</span>
                </button>
              </li>
            ))}
          </ul>
          <button className="link see-all" onClick={() => setTab('explore')}>See all buildings →</button>
          {places.recents.length > 0 && (
            <>
              <h3 className="section-title">Recent</h3>
              <ul className="list">
                {places.recents.slice(0, 3).map((p) => (
                  <li key={`${p.kind}-${p.ref}`}>
                    <button className="row" onClick={() => openPlace(p)}>
                      <Thumb src={photoFor(p)} alt="" />
                      <span className="row-text"><strong>{p.name}</strong><small>{p.kind === 'lot' ? 'Parking' : 'Building'}</small></span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className={`app tab-${tab} ${sheetKind === "detail" ? "has-detail" : ""} ${sheetOpen ? "home-open" : ""} ${navigating ? "navigating" : ""}`}>
      <div className="map-area">
        <CampusMap
          onHover={setHover}
          onSelect={(b) => selectBuilding(b)}
          selectedFeatureId={selection?.kind === 'building' ? selection.building.featureId ?? null : null}
          flyTo={flyTo}
          onMapReady={setMap}
          category={category}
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
        <RouteLayer map={map} route={directionsTo ? route : null} me={me} accuracy={simPos ? null : geo.accuracy} />
        <MapControls map={map} onLocate={locateMe} locateActive={locating && geo.status === 'ok'} />
        {locating && (geo.status === 'denied' || geo.status === 'unavailable') && <p className="toast">{geo.message}</p>}
        {hover && !selection && !directionsTo && (
          <div className="hover-card" style={{ left: hover.x + 14, top: hover.y + 14 }}>
            <strong>
              {hover.building.name}
              {hover.building.abbr && <span className="abbr">{hover.building.abbr}</span>}
            </strong>
            <span>{kindLabel(hover.building)}</span>
            {hover.building.address && <span className="muted">{hover.building.address}</span>}
            {!!hover.building.departmentCount && <span className="muted">{hover.building.departmentCount} departments & offices</span>}
            <span className="hint">Click for details</span>
          </div>
        )}
  
      </div>

      <aside className="sidebar">
        <Header userInitials={userName != null ? initials(userName) : null} onProfile={() => setTab('profile')}>
          <SearchBox onPick={onPick} placeholder="Search buildings, departments, rooms…" />
        </Header>

        {tab === 'map' && (
          <div className="map-tools">
            <Categories active={activeCategory} onChange={chooseCategory} />
            {parkingOn && (
              <ParkingBar
                on={parkingOn}
                onToggle={() => chooseCategory(null)}
                permit={permit}
                onPermit={setPermit}
                evening={evening}
                onEvening={setEvening}
                accessibleOnly={accessibleOnly}
                onAccessible={setAccessibleOnly}
              />
            )}
            {parkingOn && <ParkingLegend />}
          </div>
        )}

        <main className={`content content-${tab}`}>
          {tab === 'map' && <div className={`sheet sheet-${sheetKind}`}>{sheet}</div>}
          {tab === 'explore' && (
            <ExplorePage category={activeCategory} onCategory={chooseCategory} parking={parking} onOpenBuilding={(e) => openEntry(e)} onOpenLot={selectLot} />
          )}
          {tab === 'saved' && <SavedPage places={places} photoFor={photoFor} onOpen={openPlace} onLogin={() => setTab('profile')} />}
          {tab === 'profile' && <ProfilePage permit={permit} onPermit={setPermit} savedCount={places.saved.length} notice={profileNotice} />}
        </main>

        <TabBar tab={tab} onChange={setTab} />
      </aside>
    </div>
  )
}
