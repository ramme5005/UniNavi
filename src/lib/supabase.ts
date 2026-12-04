import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

/** null when .env.local isn't set up — the app still works, just without accounts. */
export const supabase = url && key ? createClient(url, key) : null

export type PlaceKind = 'building' | 'lot'

export type Profile = {
  id: string
  display_name: string | null
  permit: 'all' | 'general' | 'priority' | 'resident' | 'visitor'
}

export type SavedPlace = { id: number; kind: PlaceKind; ref: string; name: string; created_at: string }
export type RecentPlace = { id: number; kind: PlaceKind; ref: string; name: string; visited_at: string }
