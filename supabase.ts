import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Supabase is wired via env vars — no real credentials are committed here.
// Copy .env.example to .env.local and fill in your own project values, or set
// them in Vercel under Project Settings > Environment Variables.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabaseConfigured = Boolean(url && anonKey)

export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url as string, anonKey as string)
  : null

export type MyTeamRow = {
  user_id: string
  squad: number[] // 15 player ids, starters first (11) then bench (4)
  bank: number
  free_transfers: number
  chips: { wildcard: boolean; freeHit: boolean; benchBoost: boolean; tripleCaptain: boolean }
  captain_id: number | null
  vice_captain_id: number | null
  updated_at: string
}

export async function loadMyTeam(userId: string): Promise<MyTeamRow | null> {
  if (!supabase) return null
  const { data, error } = await supabase.from('my_teams').select('*').eq('user_id', userId).single()
  if (error) return null
  return data as MyTeamRow
}

export async function saveMyTeam(row: MyTeamRow): Promise<string | null> {
  if (!supabase) return 'Supabase is not configured yet — add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
  const { error } = await supabase.from('my_teams').upsert(row, { onConflict: 'user_id' })
  return error ? error.message : null
}

export async function loadProfile(userId: string) {
  if (!supabase) return null
  const { data } = await supabase.from('profiles').select('*').eq('id', userId).single()
  return data
}
