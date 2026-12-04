import { useEffect, useState } from 'react'
import type { LngLat } from './routing'

export type GeoState = {
  position: LngLat | null
  accuracy: number | null
  heading: number | null
  status: 'idle' | 'locating' | 'ok' | 'denied' | 'unavailable'
  message: string | null
}

const IDLE: GeoState = { position: null, accuracy: null, heading: null, status: 'idle', message: null }

/** Watches the device position while `active` is true. */
export function useGeolocation(active: boolean): GeoState {
  const [state, setState] = useState<GeoState>(IDLE)

  useEffect(() => {
    if (!active) return
    if (!('geolocation' in navigator)) {
      setState({ ...IDLE, status: 'unavailable', message: 'This browser can’t share your location.' })
      return
    }
    setState((s) => ({ ...s, status: s.position ? 'ok' : 'locating', message: null }))
    const id = navigator.geolocation.watchPosition(
      (p) =>
        setState({
          position: [p.coords.longitude, p.coords.latitude],
          accuracy: p.coords.accuracy,
          heading: p.coords.heading,
          status: 'ok',
          message: null,
        }),
      (err) =>
        setState((s) => ({
          ...s,
          status: err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable',
          message:
            err.code === err.PERMISSION_DENIED
              ? 'Location permission is off. Allow it in your browser’s site settings, or pick a starting point.'
              : 'Couldn’t get your location right now.',
        })),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [active])

  return state
}
