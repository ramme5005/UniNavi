import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { MapGeoJSONFeature } from 'maplibre-gl'
import { CAMPUS_BOUNDS, CAMPUS_CENTER, MAP_STYLE } from './campus'
import type { BuildingProps, HoverInfo } from './types'

/** Camera requests; a new `key` triggers the move. */
export type FlyTarget =
  | { center: [number, number]; key: number; zoom?: number; follow?: boolean }
  | { fit: [number, number][]; key: number; /** don't zoom out further than this */ minZoom?: number }

export type Category = 'library' | 'academic' | 'dining' | 'housing'

type Props = {
  onHover: (info: HoverInfo | null) => void
  onSelect: (building: BuildingProps | null) => void
  /** map feature to outline as "selected" */
  selectedFeatureId: number | null
  /** move the camera here whenever `key` changes */
  flyTo: FlyTarget | null
  /** called once the base layers exist, so other layers (parking) can attach */
  onMapReady?: (map: maplibregl.Map) => void
  /** dim buildings outside this category */
  category?: Category | null
}

/** Room taken by floating UI (header, bottom sheet, tab bar) so the camera centres in what's visible. */
export function visiblePadding() {
  const h = window.innerHeight
  if (window.innerWidth > 760) return { top: 70, bottom: 60, left: 60, right: 90 }
  // phones: the map sits under the header/chips (top) and the bottom sheet + tab bar
  const top = Math.round((document.querySelector('.map-tools')?.getBoundingClientRect().bottom ?? 180) + 12)
  const sheetTop = document.querySelector('.content-map .sheet')?.getBoundingClientRect().top ?? h * 0.6
  let bottom = Math.round(h - sheetTop + 12)
  if (h - top - bottom < 120) bottom = Math.max(20, h - top - 120) // always leave some map visible
  return { top, bottom, left: 24, right: 64 }
}

/** Default 3D camera */
export const VIEW_3D = { pitch: 50, bearing: -17 }

// Building colours
const BUILDING = '#8fa8e4'
const BUILDING_OTHER = '#c4cbd8'
const HOVER = '#5b80e6'
const SELECTED = '#f59e0b'
const DIMMED = '#e2e6ee'
export const CATEGORY_COLORS: Record<Category, string> = {
  library: '#2563eb',
  academic: '#16a34a',
  dining: '#ea580c',
  housing: '#db2777',
}

/** Softer, modern colours for the OpenFreeMap "liberty" basemap. */
function modernizeBasemap(map: maplibregl.Map) {
  const paint: [string, string, unknown][] = [
    ['background', 'background-color', '#eef1f6'],
    ['landuse_residential', 'fill-color', '#eceff4'],
    ['landuse_school', 'fill-color', '#e4e9f5'],
    ['park', 'fill-color', '#d4eed9'],
    ['landcover_grass', 'fill-color', '#d4eed9'],
    ['landcover_wood', 'fill-color', '#c6e6cc'],
    ['landuse_pitch', 'fill-color', '#c9ebd0'],
    ['landuse_track', 'fill-color', '#f3d9c8'],
    ['water', 'fill-color', '#b5d8f7'],
    ['road_minor', 'line-color', '#ffffff'],
    ['road_minor_casing', 'line-color', '#d9dee8'],
    ['road_service_track', 'line-color', '#ffffff'],
    ['road_service_track_casing', 'line-color', '#dde2ea'],
    ['road_secondary_tertiary', 'line-color', '#ffffff'],
    ['road_secondary_tertiary_casing', 'line-color', '#cfd6e2'],
    ['road_trunk_primary', 'line-color', '#fff4cf'],
    ['road_trunk_primary_casing', 'line-color', '#e9d79c'],
    ['road_path_pedestrian', 'line-color', '#b9c3d3'],
    ['building', 'fill-color', '#e3e7ee'],
    ['building-3d', 'fill-extrusion-color', '#e1e5ec'],
    ['building-3d', 'fill-extrusion-opacity', 0.85],
  ]
  for (const [id, prop, value] of paint) {
    if (!map.getLayer(id)) continue
    try {
      map.setPaintProperty(id, prop as never, value as never)
    } catch {
      /* style changed upstream — skip */
    }
  }
}

/** Layers drawn above buildings that handle their own clicks (e.g. parking markers). */
export const CLICK_LAYERS_ABOVE: string[] = []

// MapLibre's worker is served from /public (see scripts/copy-maplibre-worker.mjs)
maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs')

const SOURCE = 'campus-buildings'
const NAMED_LAYER = 'buildings-named-3d'
const isOn = (state: string): maplibregl.ExpressionSpecification => ['boolean', ['feature-state', state], false]

const inCategory = (cat: Category): maplibregl.ExpressionSpecification => ['in', cat, ['coalesce', ['get', 'cats'], '']]

/** Selected > hover > category colour (others greyed) > default. */
function buildingColor(cat: Category | null): maplibregl.ExpressionSpecification {
  const base: maplibregl.ExpressionSpecification = cat
    ? ['case', inCategory(cat), CATEGORY_COLORS[cat], DIMMED]
    : ['case', ['has', 'uofmId'], BUILDING, BUILDING_OTHER]
  return ['case', isOn('selected'), SELECTED, isOn('hover'), HOVER, base]
}

// Height in metres: OSM floors × 4, otherwise a sensible default
const buildingHeight: maplibregl.ExpressionSpecification = [
  'case',
  ['to-boolean', ['get', 'levels']], ['*', ['to-number', ['get', 'levels'], 3], 4],
  ['==', ['get', 'kind'], 'parking'], 12,
  ['has', 'uofmId'], 16,
  10,
]

export default function CampusMap({ onHover, onSelect, selectedFeatureId, flyTo, onMapReady, category = null }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const ready = useRef(false) // true once our building layers exist
  // keep latest callbacks without re-creating the map
  const cb = useRef({ onHover, onSelect, onMapReady })
  cb.current = { onHover, onSelect, onMapReady }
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
      maxPitch: 70,
      ...VIEW_3D,
      maxBounds: CAMPUS_BOUNDS,
      attributionControl: { compact: true },
    })
    mapRef.current = map
    // Handy for debugging in the browser console (dev only)
    if (import.meta.env.DEV) (window as unknown as { uninavMap: maplibregl.Map }).uninavMap = map


    let hoveredId: string | number | undefined
    const setHovered = (id?: string | number) => {
      if (hoveredId !== undefined) map.setFeatureState({ source: SOURCE, id: hoveredId }, { hover: false })
      hoveredId = id
      if (id !== undefined) map.setFeatureState({ source: SOURCE, id }, { hover: true })
    }

    map.on('load', () => {
      map.addSource(SOURCE, { type: 'geojson', data: '/data/campus.geojson' })

      modernizeBasemap(map)
      map.setLight({ anchor: 'viewport', color: '#ffffff', intensity: 0.4, position: [1.2, 200, 35] })

      // Campus buildings in 3D (the basemap draws the surrounding houses)
      map.addLayer({
        id: NAMED_LAYER,
        type: 'fill-extrusion',
        source: SOURCE,
        filter: ['has', 'name'],
        paint: {
          'fill-extrusion-color': buildingColor(null),
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.5, buildingHeight],
          'fill-extrusion-base': 0,
          'fill-extrusion-opacity': 0.95,
          'fill-extrusion-vertical-gradient': true,
        },
      })
      // Ground ring around the selected building
      map.addLayer({
        id: 'buildings-named-outline',
        type: 'line',
        source: SOURCE,
        filter: ['has', 'name'],
        paint: {
          'line-color': SELECTED,
          'line-width': 4,
          'line-blur': 1,
          'line-opacity': ['case', isOn('selected'), 1, 0],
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
          'text-size': ['interpolate', ['linear'], ['zoom'], 16, 10.5, 18, 13],
          'text-font': ['Noto Sans Bold'],
          'text-max-width': 8,
          'text-letter-spacing': 0.03,
        },
        paint: { 'text-color': '#1e293b', 'text-halo-color': 'rgba(255,255,255,0.95)', 'text-halo-width': 1.6 },
      })
      ready.current = true
      applySelected(pendingSelected.current)
      applyCategory(categoryRef.current)
      cb.current.onMapReady?.(map)
    })

    const props = (f: MapGeoJSONFeature, at?: maplibregl.LngLat): BuildingProps => ({
      ...(f.properties as unknown as BuildingProps),
      featureId: typeof f.id === 'number' ? f.id : undefined,
      center: at ? [at.lng, at.lat] : undefined,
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
      // Dev helper for placing parking lots: Alt+click logs the coordinates
      if (import.meta.env.DEV && e.originalEvent.altKey) {
        console.log(`lngLat: [${e.lngLat.lng.toFixed(6)}, ${e.lngLat.lat.toFixed(6)}]`)
        return
      }
      const above = CLICK_LAYERS_ABOVE.filter((id) => map.getLayer(id))
      if (above.length && map.queryRenderedFeatures(e.point, { layers: above }).length) return
      const f = map.queryRenderedFeatures(e.point, { layers: [NAMED_LAYER] })[0]
      cb.current.onSelect(f ? props(f, e.lngLat) : null)
    })

    return () => {
      ready.current = false
      mapRef.current = null
      map.remove()
    }
  }, [])

  // Category view: keep matching buildings bold, fade the rest
  const categoryRef = useRef<Category | null>(category)
  const applyCategory = (cat: Category | null) => {
    const map = mapRef.current
    if (!map || !ready.current) return
    map.setPaintProperty(NAMED_LAYER, 'fill-extrusion-color', buildingColor(cat))
    map.setPaintProperty('buildings-named-label', 'text-opacity', cat ? ['case', inCategory(cat), 1, 0.35] : 1)
  }
  useEffect(() => {
    categoryRef.current = category
    applyCategory(category)
  }, [category])

  // Selected outline (waits for the map to finish loading if needed)
  useEffect(() => {
    pendingSelected.current = selectedFeatureId
    applySelected(selectedFeatureId)
  }, [selectedFeatureId])

  // Camera moves requested by search, directions and live tracking
  useEffect(() => {
    if (!flyTo || !mapRef.current) return
    const map = mapRef.current
    // Use padding only for fits and an offset for moves: padding given to easeTo/flyTo sticks to the map
    // and would then be added on top of every later fit.
    const p = map.getPadding()
    if (p.top || p.bottom || p.left || p.right) map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 })
    const padding = visiblePadding()
    const offset: [number, number] = [(padding.left - padding.right) / 2, (padding.top - padding.bottom) / 2]

    if ('fit' in flyTo) {
      if (!flyTo.fit.length) return
      const b = new maplibregl.LngLatBounds(flyTo.fit[0], flyTo.fit[0])
      for (const pt of flyTo.fit) b.extend(pt)
      const opts = { padding, maxZoom: 18, bearing: map.getBearing(), pitch: map.getPitch() }
      let cam = map.cameraForBounds(b, opts)
      if (!cam && opts.pitch > 0) {
        // too little room for a tilted fit (small phone + open sheet): show the overview flat, like Google Maps
        opts.pitch = 0
        cam = map.cameraForBounds(b, opts)
      }
      if (!cam) {
        map.easeTo({ center: b.getCenter(), zoom: flyTo.minZoom ?? 16, offset, duration: 900 })
      } else if (flyTo.minZoom && (cam.zoom ?? 99) < flyTo.minZoom) {
        map.easeTo({ center: b.getCenter(), zoom: flyTo.minZoom, offset, duration: 900 })
      } else {
        map.fitBounds(b, { ...opts, duration: 900 })
      }
      return
    }
    if (flyTo.follow) {
      map.easeTo({ center: flyTo.center, zoom: Math.max(map.getZoom(), flyTo.zoom ?? 18), offset, duration: 600 })
      return
    }
    const target = flyTo.zoom ?? (window.innerWidth <= 760 ? 16.8 : 17.5)
    map.flyTo({ center: flyTo.center, zoom: Math.max(Math.min(map.getZoom(), 18), target), offset, duration: 1200 })
  }, [flyTo])

  return <div ref={container} className="map" />
}
