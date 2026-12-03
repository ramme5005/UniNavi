import type { LngLatBoundsLike, LngLatLike } from 'maplibre-gl'

// University of Memphis — main campus
export const CAMPUS_CENTER: LngLatLike = [-89.9372, 35.1197]
export const CAMPUS_BOUNDS: LngLatBoundsLike = [
  [-89.9600, 35.1030], // south-west
  [-89.9150, 35.1350], // north-east
]

// Free, open-source vector tiles — no API key needed
export const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty'

export const KIND_LABELS: Record<string, string> = {
  university: 'University building',
  library: 'Library',
  theatre: 'Theatre',
  parking: 'Parking garage',
  arts_centre: 'Arts centre',
  place_of_worship: 'Place of worship',
  restaurant: 'Restaurant',
  apartments: 'Apartments',
  commercial: 'Commercial',
  dormitory: 'Residence hall',
}
