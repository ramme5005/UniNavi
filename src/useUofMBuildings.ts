import { useEffect, useState } from 'react'
import type { UofMBuilding } from './types'

let cache: Promise<Map<number, UofMBuilding>> | null = null

// Loads the scraped UofM details once, the first time a panel needs them.
export function useUofMBuilding(id: number | undefined) {
  const [building, setBuilding] = useState<UofMBuilding | null>(null)
  useEffect(() => {
    if (id == null) return setBuilding(null)
    cache ??= fetch('/data/uofm-buildings.json')
      .then((r) => r.json() as Promise<UofMBuilding[]>)
      .then((list) => new Map(list.map((b) => [b.id, b])))
    let live = true
    cache.then((m) => live && setBuilding(m.get(id) ?? null))
    return () => { live = false }
  }, [id])
  return building
}
