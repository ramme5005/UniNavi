// Properties on each map shape (public/data/campus.geojson)
export type BuildingProps = {
  osmId: string
  name: string | null
  shortName: string | null
  kind: string | null
  address: string | null
  levels: number | null
  website: string | null
  // present when linked to the UofM campus map
  uofmId?: number
  abbr?: string | null
  photo?: string | null
  departmentCount?: number
  // MapLibre feature id; missing when the building has no shape on the map yet
  featureId?: number
  /** a point on/in the building, used for "nearby parking" */
  center?: [number, number]
}

// Full record scraped from the UofM campus map (public/data/uofm-buildings.json)
export type UofMBuilding = {
  id: number
  name: string
  abbr: string | null
  address: string | null
  cityLine: string | null
  photo: string | null
  floorPlans: string | null
  sourceUrl: string
  departments: { name: string; room: string | null; phone: string | null }[]
}

export type HoverInfo = {
  x: number
  y: number
  building: BuildingProps
}
