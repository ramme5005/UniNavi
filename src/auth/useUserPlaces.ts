import { useCallback, useEffect, useState } from 'react'
import { supabase, type PlaceKind, type RecentPlace, type SavedPlace } from '../lib/supabase'
import { useAuth } from './AuthProvider'

export type PlaceRef = { kind: PlaceKind; ref: string; name: string }

/** Saved places + recent destinations for the logged-in user, stored in Supabase. */
export function useUserPlaces() {
  const { user } = useAuth()
  const [saved, setSaved] = useState<SavedPlace[]>([])
  const [recents, setRecents] = useState<RecentPlace[]>([])
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    if (!supabase || !user) {
      setSaved([])
      setRecents([])
      return
    }
    setLoading(true)
    const [s, r] = await Promise.all([
      supabase.from('saved_places').select('id, kind, ref, name, created_at').order('created_at', { ascending: false }),
      supabase.from('recent_destinations').select('id, kind, ref, name, visited_at').order('visited_at', { ascending: false }).limit(10),
    ])
    setSaved((s.data as SavedPlace[]) ?? [])
    setRecents((r.data as RecentPlace[]) ?? [])
    setLoading(false)
  }, [user])

  useEffect(() => { refresh() }, [refresh])

  const isSaved = useCallback((p: Pick<PlaceRef, 'kind' | 'ref'>) => saved.some((s) => s.kind === p.kind && s.ref === p.ref), [saved])

  const toggleSave = useCallback(
    async (p: PlaceRef) => {
      if (!supabase || !user) return { error: 'login' as const }
      const existing = saved.find((s) => s.kind === p.kind && s.ref === p.ref)
      if (existing) {
        setSaved((list) => list.filter((s) => s.id !== existing.id))
        const { error } = await supabase.from('saved_places').delete().eq('id', existing.id)
        if (error) refresh()
        return { error: error?.message ?? null }
      }
      const { data, error } = await supabase
        .from('saved_places')
        .insert({ kind: p.kind, ref: p.ref, name: p.name })
        .select('id, kind, ref, name, created_at')
        .single()
      if (data) setSaved((list) => [data as SavedPlace, ...list])
      return { error: error?.message ?? null }
    },
    [saved, user, refresh],
  )

  const addRecent = useCallback(
    async (p: PlaceRef) => {
      if (!supabase || !user) return
      const { data } = await supabase
        .from('recent_destinations')
        .upsert({ kind: p.kind, ref: p.ref, name: p.name, visited_at: new Date().toISOString() }, { onConflict: 'user_id,kind,ref' })
        .select('id, kind, ref, name, visited_at')
        .single()
      if (data) setRecents((list) => [data as RecentPlace, ...list.filter((r) => !(r.kind === p.kind && r.ref === p.ref))].slice(0, 10))
    },
    [user],
  )

  const clearRecents = useCallback(async () => {
    if (!supabase || !user) return
    setRecents([])
    await supabase.from('recent_destinations').delete().eq('user_id', user.id)
  }, [user])

  return { saved, recents, loading, isSaved, toggleSave, addRecent, clearRecents, refresh }
}
