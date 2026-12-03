import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { MapGeoJSONFeature } from 'maplibre-gl'
import { CAMPUS_BOUNDS, CAMPUS_CENTER, MAP_STYLE } from './campus'
import type { BuildingProps, HoverInfo } from './types'

export type FlyTarget = { center: [number, number]; key: number }

type Props = {
  onHover: (info: HoverInfo | null) => void
  onSelect: (building: BuildingProps | null) => void
  /** map feature to outline as "selected" */
  selectedFeatureId: number | null
  /** move the camera here whenever `key` changes */
  flyTo: FlyTarget | null
}

// MapLibre's worker is served from /public (see scripts/copy-maplibre-worker.mjs)
maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs')

const SOURCE = 'campus-buildings'
const NAMED_LAYER = 'buildings-named-fill'
const isOn = (state: string): maplibregl.ExpressionSpecification => ['boolean', ['feature-state', state], false]

export default function CampusMap({ onHover, onSelect, selectedFeatureId, flyTo }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const ready = useRef(false) // true once our building layers exist
  // keep latest callbacks without re-creating the map
  const cb = useRef({ onHover, onSelect })
  cb.current = { onHover, onSelect }
  const selectedRef = useRef<number | null>(null)

  const applySelected = (id: number | null) => {
    const map = mapRef.current
    if (!map || !ready.current) return
    if (selectedRef.current != null) map.setFeatureState({ source: SOURCE, id: selectedRef.current }, { selected: false })
    selectedRef.current = id
    if (id != null) map.setFeatureState({ source: SOURCE, id }, { selected: true })
  }
  const pendingSelected = useRef<number | null>(null)

  useEffect(() => {
    const map = new maplibregl.Map({
      container: container.current!,
      style: MAP_STYLE,
      center: CAMPUS_CENTER,
      zoom: 16,
      minZoom: 14,
      maxBounds: CAMPUS_BOUNDS,
      attributionControl: { compact: true },
    })
    mapRef.current = map
    // Handy for debugging in the browser console (dev only)
    if (import.meta.env.DEV) (window as unknown as { uninavMap: maplibregl.Map }).uninavMap = map

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right')
    map.addControl(
      new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }),
      'bottom-right',
    )

    let hoveredId: string | number | undefined
    const setHovered = (id?: string | number) => {
      if (hoveredId !== undefined) map.setFeatureState({ source: SOURCE, id: hoveredId }, { hover: false })
      hoveredId = id
      if (id !== undefined) map.setFeatureState({ source: SOURCE, id }, { hover: true })
    }

    map.on('load', () => {
      map.addSource(SOURCE, { type: 'geojson', data: '/data/campus.geojson' })

      // Unnamed buildings (mostly nearby houses) — subtle grey
      map.addLayer({
        id: 'buildings-other',
        type: 'fill',
        source: SOURCE,
        filter: ['!', ['has', 'name']],
        paint: { 'fill-color': '#c9ced6', 'fill-opacity': 0.5 },
      })
      // Named buildings — UofM blue (others grey), brighter on hover / when selected
      map.addLayer({
        id: NAMED_LAYER,
        type: 'fill',
        source: SOURCE,
        filter: ['has', 'name'],
        paint: {
          'fill-color': ['case', isOn('selected'), '#0a4fd6', isOn('hover'), '#0a4fd6', ['has', 'uofmId'], '#003087', '#8a94a6'],
          'fill-opacity': ['case', isOn('selected'), 0.85, isOn('hover'), 0.75, 0.45],
        },
      })
      map.addLayer({
        id: 'buildings-named-outline',
        type: 'line',
        source: SOURCE,
        filter: ['has', 'name'],
        paint: {
          'line-color': ['case', isOn('selected'), '#ffcc00', ['has', 'uofmId'], '#003087', '#6b7385'],
          'line-width': ['case', isOn('selected'), 3.5, 1.2],
        },
      })
      map.addLayer({
        id: 'buildings-named-label',
        type: 'symbol',
        source: SOURCE,
        filter: ['has', 'uofmId'],
        minzoom: 16,
        layout: {
          'text-field': ['coalesce', ['get', 'abbr'], ['get', 'name']],
          'text-size': 11,
          'text-font': ['Noto Sans Regular'],
          'text-max-width': 8,
        },
        paint: { 'text-color': '#0b1f44', 'text-halo-color': '#ffffff', 'text-halo-width': 1.4 },
      })
      ready.current = true
      applySelected(pendingSelected.current)
    })

    const props = (f: MapGeoJSONFeature): BuildingProps => ({
      ...(f.properties as unknown as BuildingProps),
      featureId: typeof f.id === 'number' ? f.id : undefined,
    })

    // Desktop: hover card follows the pointer
    map.on('mousemove', NAMED_LAYER, (e) => {
      const f = e.features?.[0]
      if (!f) return
      map.getCanvas().style.cursor = 'pointer'
      setHovered(f.id)
      cb.current.onHover({ x: e.point.x, y: e.point.y, building: props(f) })
    })
    map.on('mouseleave', NAMED_LAYER, () => {
      map.getCanvas().style.cursor = ''
      setHovered(undefined)
      cb.current.onHover(null)
    })

    // Click / tap: open the details panel (works on phones, which have no hover)
    map.on('click', (e) => {
      const f = map.queryRenderedFeatures(e.point, { layers: [NAMED_LAYER] })[0]
      cb.current.onSelect(f ? props(f) : null)
    })

    return () => {
      ready.current = false
      mapRef.current = null
      map.remove()
    }
  }, [])

  // Selected outline (waits for the map to finish loading if needed)
  useEffect(() => {
    pendingSelected.current = selectedFeatureId
    applySelected(selectedFeatureId)
  }, [selectedFeatureId])

  // Camera moves requested by search
  useEffect(() => {
    if (!flyTo || !mapRef.current) return
    const map = mapRef.current
    // keep the building visible above the bottom sheet on phones / right of the side panel on desktop
    const phone = window.innerWidth <= 640
    map.flyTo({
      center: flyTo.center,
      zoom: Math.max(map.getZoom(), 17.5),
      padding: phone ? { top: 70, bottom: window.innerHeight * 0.5, left: 0, right: 0 } : { top: 0, bottom: 0, left: 360, right: 0 },
      duration: 1200,
    })
  }, [flyTo])

  return <div ref={container} className="map" />
}
