// Parking data + permit rules (from UofM Parking & Transportation Services pages).

export type PermitType = 'general' | 'priority' | 'resident' | 'visitor'

export type Lot = {
  id: string
  name: string
  permits: PermitType[]
  primary: PermitType
  garage: boolean
  gated: boolean | null
  eveningGeneral: boolean
  spaces: Partial<Record<'general' | 'priority' | 'resident' | 'visitor' | 'accessible' | 'loading' | 'reserved' | 'parking', number>>
  notes: string[]
  source: string
  lngLat: [number, number] | null
  confidence: 'confirmed' | 'likely' | 'approximate' | null
}

export type ParkingData = {
  updated: string
  source: string
  rates: { garageHourly: number; garageDailyMax: number; meterHourly: number; visitorDayPermit: number }
  lots: Lot[]
}

export const PERMITS: Record<PermitType, { label: string; color: string; letter: string }> = {
  general: { label: 'General', color: '#2e7d32', letter: 'G' },
  priority: { label: 'Priority', color: '#e07b00', letter: 'P' },
  resident: { label: 'Resident', color: '#7b3fa0', letter: 'R' },
  visitor: { label: 'Visitor', color: '#d81b60', letter: 'V' },
}

/** Which permit the viewer holds; 'all' shows every lot. */
export type PermitFilter = PermitType | 'all'

/** Surface priority lots open to General permits from 4:30 pm to midnight. */
export const isEvening = (d = new Date()) => d.getHours() * 60 + d.getMinutes() >= 16 * 60 + 30

/**
 * Can someone holding `permit` park here?
 * - Students' General parking is included in fees, so Priority and Resident holders can also use General lots
 *   (the Resident page says so explicitly).
 * - General permits may use the listed surface Priority lots after 4:30 pm.
 * - Visitors: metered spaces / garages, or any General lot with a $3 day permit.
 */
export function canUse(lot: Lot, permit: PermitFilter, evening: boolean): boolean {
  if (permit === 'all') return true
  if (lot.permits.includes(permit)) return true
  if ((permit === 'priority' || permit === 'resident') && lot.permits.includes('general')) return true
  if (permit === 'general' && evening && lot.eveningGeneral) return true
  return false
}

let cache: Promise<ParkingData> | null = null
export const loadParking = () => (cache ??= fetch('/data/parking.json').then((r) => r.json()))

/** Straight-line distance in metres. */
export function metres([lng1, lat1]: [number, number], [lng2, lat2]: [number, number]) {
  const k = Math.PI / 180
  const x = (lng2 - lng1) * k * Math.cos(((lat1 + lat2) / 2) * k)
  const y = (lat2 - lat1) * k
  return Math.hypot(x, y) * 6371000
}

/** Rough walking time: paths aren't straight, so add 30% and walk at 80 m/min. */
export const walkMinutes = (m: number) => Math.max(1, Math.round((m * 1.3) / 80))

export function nearestLots(data: ParkingData, from: [number, number], permit: PermitFilter, evening: boolean, n = 3) {
  return data.lots
    .filter((l) => l.lngLat && canUse(l, permit, evening))
    .map((l) => ({ lot: l, m: metres(from, l.lngLat!) }))
    .sort((a, b) => a.m - b.m)
    .slice(0, n)
}

/** Parkable spaces (everything except loading zones and individually reserved spaces). */
export const totalSpaces = (l: Lot) =>
  Object.entries(l.spaces).reduce((s, [k, v]) => (k === 'loading' || k === 'reserved' ? s : s + (v ?? 0)), 0)
