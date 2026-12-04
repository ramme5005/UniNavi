import { useEffect } from 'react'
import type * as maplibregl from 'maplibre-gl'
import type { FeatureCollection } from 'geojson'
import type { LngLat, Route } from './routing'

type Props = {
  map: maplibregl.Map | null
  route: Route | null
  me: LngLat | null
  accuracy: number | null
}

const ROUTE = 'route'
const ME = 'me'
const empty: FeatureCollection = { type: 'FeatureCollection', features: [] }

function routeData(route: Route | null): FeatureCollection {
  if (!route) return empty
  const c = route.coords
  return {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: { part: 'line' }, geometry: { type: 'LineString', coordinates: c } },
      { type: 'Feature', properties: { part: 'start' }, geometry: { type: 'Point', coordinates: c[0] } },
      { type: 'Feature', properties: { part: 'end' }, geometry: { type: 'Point', coordinates: c[c.length - 1] } },
    ],
  }
}

function meData(me: LngLat | null, accuracy: number | null): FeatureCollection {
  if (!me) return empty
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { accuracy: accuracy ?? 0 }, geometry: { type: 'Point', coordinates: me } }] }
}

/** Draws the walking route and the "you are here" dot. */
export default function RouteLayer({ map, route, me, accuracy }: Props) {
  // create once
  useEffect(() => {
    if (!map || map.getSource(ROUTE)) return
    map.addSource(ROUTE, { type: 'geojson', data: empty })
    map.addSource(ME, { type: 'geojson', data: empty })
    const line = ['==', ['get', 'part'], 'line'] as maplibregl.FilterSpecification
    map.addLayer({ id: 'route-casing', type: 'line', source: ROUTE, filter: line, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 10 } })
    map.addLayer({ id: 'route-line', type: 'line', source: ROUTE, filter: line, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#2563eb', 'line-width': 6 } })
    map.addLayer({
      id: 'route-ends',
      type: 'circle',
      source: ROUTE,
      filter: ['!=', ['get', 'part'], 'line'],
      paint: {
        'circle-radius': 7,
        'circle-color': ['case', ['==', ['get', 'part'], 'end'], '#dc2626', '#16a34a'],
        'circle-stroke-color': '#fff',
        'circle-stroke-width': 3,
      },
    })
    // accuracy halo (metres -> pixels at the current latitude/zoom)
    map.addLayer({
      id: 'me-accuracy',
      type: 'circle',
      source: ME,
      paint: {
        'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 14, ['/', ['get', 'accuracy'], 7.8], 20, ['/', ['get', 'accuracy'], 0.12]],
        'circle-color': '#2563eb',
        'circle-opacity': 0.12,
      },
    })
    map.addLayer({ id: 'me-dot', type: 'circle', source: ME, paint: { 'circle-radius': 8, 'circle-color': '#2563eb', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 } })
  }, [map])

  useEffect(() => {
    ;(map?.getSource(ROUTE) as maplibregl.GeoJSONSource | undefined)?.setData(routeData(route))
  }, [map, route])

  useEffect(() => {
    ;(map?.getSource(ME) as maplibregl.GeoJSONSource | undefined)?.setData(meData(me, accuracy))
  }, [map, me, accuracy])

  return null
}
