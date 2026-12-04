import { useEffect, useState } from 'react'
import type * as maplibregl from 'maplibre-gl'
import { LocateFixed, Minus, Plus } from 'lucide-react'
import { VIEW_3D } from './CampusMap'

type Props = {
  map: maplibregl.Map | null
  onLocate: () => void
  locateActive: boolean
}

/** Floating map buttons: 2D/3D, compass (tap to face north), zoom (desktop) and "my location". */
export default function MapControls({ map, onLocate, locateActive }: Props) {
  const [bearing, setBearing] = useState(VIEW_3D.bearing)
  const [pitch, setPitch] = useState(VIEW_3D.pitch)

  useEffect(() => {
    if (!map) return
    const sync = () => {
      setBearing(Math.round(map.getBearing()))
      setPitch(Math.round(map.getPitch()))
    }
    sync()
    map.on('move', sync)
    return () => { map.off('move', sync) }
  }, [map])

  const is3d = pitch > 5
  const toggle3d = () => map?.easeTo(is3d ? { pitch: 0, bearing: 0, duration: 700 } : { ...VIEW_3D, duration: 900 })
  const faceNorth = () => map?.easeTo({ bearing: 0, duration: 500 })

  return (
    <div className="map-controls">
      <div className="ctrl-group">
        <button className={`ctrl ctrl-3d ${is3d ? 'on' : ''}`} onClick={toggle3d} aria-pressed={is3d} title={is3d ? 'Switch to flat 2D map' : 'Switch to 3D buildings'}>
          {is3d ? '2D' : '3D'}
        </button>
        <button className="ctrl" onClick={faceNorth} aria-label="Face north" title="Face north">
          <svg viewBox="0 0 24 24" width="22" height="22" style={{ transform: `rotate(${-bearing}deg)` }} aria-hidden>
            <path d="M12 2 L16 12 L12 11 L8 12 Z" fill="#ef4444" />
            <path d="M12 22 L8 12 L12 13 L16 12 Z" fill="#94a3b8" />
          </svg>
        </button>
      </div>
      <div className="ctrl-group zoom">
        <button className="ctrl" onClick={() => map?.zoomIn()} aria-label="Zoom in"><Plus size={18} /></button>
        <button className="ctrl" onClick={() => map?.zoomOut()} aria-label="Zoom out"><Minus size={18} /></button>
      </div>
      <button className={`ctrl solo ${locateActive ? 'on' : ''}`} onClick={onLocate} aria-label="Show my location" title="Show my location">
        <LocateFixed size={20} />
      </button>
    </div>
  )
}
