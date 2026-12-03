import { useEffect, useRef } from 'react'
import type * as maplibregl from 'maplibre-gl'
import type { FeatureCollection } from 'geojson'
import { CLICK_LAYERS_ABOVE } from './CampusMap'
import { PERMITS, canUse, type Lot, type ParkingData, type PermitFilter } from './parking'

type Props = {
  map: maplibregl.Map | null
  data: ParkingData | null
  visible: boolean
  permit: PermitFilter
  evening: boolean
  accessibleOnly: boolean
  selectedLotId: string | null
  onSelectLot: (lot: Lot) => void
}

const SOURCE = 'parking'
const DOTS = 'parking-lots'
const LABELS = 'parking-labels'
CLICK_LAYERS_ABOVE.push(DOTS)

function toGeoJSON(data: ParkingData, p: Omit<Props, 'map' | 'data' | 'visible' | 'onSelectLot'>): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: data.lots
      .filter((l) => l.lngLat)
      .map((l) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: l.lngLat! },
        properties: {
          id: l.id,
          color: PERMITS[l.primary].color,
          garage: l.garage,
          usable: canUse(l, p.permit, p.evening) && (!p.accessibleOnly || (l.spaces.accessible ?? 0) > 0),
          selected: l.id === p.selectedLotId,
        },
      })),
  }
}

/** Draws parking lots as numbered, permit-coloured dots on the campus map. */
export default function ParkingLayer({ map, data, visible, permit, evening, accessibleOnly, selectedLotId, onSelectLot }: Props) {
  const onSelectRef = useRef(onSelectLot)
  onSelectRef.current = onSelectLot
  const dataRef = useRef(data)
  dataRef.current = data

  // Create source + layers once
  useEffect(() => {
    if (!map || !data || map.getSource(SOURCE)) return
    map.addSource(SOURCE, { type: 'geojson', data: toGeoJSON(data, { permit, evening, accessibleOnly, selectedLotId }) })
    map.addLayer({
      id: DOTS,
      type: 'circle',
      source: SOURCE,
      paint: {
        'circle-color': ['get', 'color'],
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, ['case', ['get', 'garage'], 7, 5], 17, ['case', ['get', 'garage'], 15, 12]],
        'circle-stroke-color': ['case', ['get', 'selected'], '#ffcc00', '#ffffff'],
        'circle-stroke-width': ['case', ['get', 'selected'], 4, 2],
        'circle-opacity': ['case', ['get', 'usable'], 1, 0.25],
        'circle-stroke-opacity': ['case', ['get', 'usable'], 1, 0.4],
      },
    })
    map.addLayer({
      id: LABELS,
      type: 'symbol',
      source: SOURCE,
      minzoom: 15.5,
      layout: {
        'text-field': ['get', 'id'],
        'text-size': 11,
        'text-font': ['Noto Sans Bold'],
        'text-allow-overlap': true,
      },
      paint: { 'text-color': '#ffffff', 'text-opacity': ['case', ['get', 'usable'], 1, 0.5] },
    })

    map.on('mouseenter', DOTS, () => (map.getCanvas().style.cursor = 'pointer'))
    map.on('mouseleave', DOTS, () => (map.getCanvas().style.cursor = ''))
    map.on('click', DOTS, (e) => {
      const id = e.features?.[0]?.properties?.id
      const lot = dataRef.current?.lots.find((l) => l.id === String(id))
      if (lot) onSelectRef.current(lot)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, data])

  // Restyle when the filter or selection changes
  useEffect(() => {
    const src = map?.getSource(SOURCE) as maplibregl.GeoJSONSource | undefined
    if (src && data) src.setData(toGeoJSON(data, { permit, evening, accessibleOnly, selectedLotId }))
  }, [map, data, permit, evening, accessibleOnly, selectedLotId])

  // Show / hide
  useEffect(() => {
    if (!map?.getLayer(DOTS)) return
    for (const id of [DOTS, LABELS]) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none')
  }, [map, data, visible])

  return null
}
