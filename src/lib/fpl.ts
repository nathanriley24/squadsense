// Live data from the official FPL API, via /api/fpl (Vercel serverless proxy
// in production, Vite dev proxy locally) to avoid CORS. Nothing here is
// invented: if the API cannot be reached, callers show a loading/error state.

export type FplPlayer = {
  id: number
  web_name: string
  first_name: string
  second_name: string
  team: number
  element_type: number // 1 GK, 2 DEF, 3 MID, 4 FWD
  now_cost: number // tenths of £m
  total_points: number
  form: string
  selected_by_percent: string
  chance_of_playing_next_round: number | null
  chance_of_playing_this_round: number | null
  status: string // 'a' available, 'd' doubtful, 'i' injured, 's' suspended, 'u' unavailable
  news: string
  ep_next: string | null
  ep_this: string | null
  transfers_in_event: number
  transfers_out_event: number
  points_per_game: string
  ict_index: string
  cost_change_event: number
  cost_change_start: number
  goals_scored: number
  assists: number
}

export type FplTeam = { id: number; name: string; short_name: string }
export type FplEvent = {
  id: number
  name: string
  is_current: boolean
  is_next: boolean
  deadline_time: string
  finished: boolean
  average_entry_score?: number
  highest_score?: number
}

export type Bootstrap = {
  elements: FplPlayer[]
  teams: FplTeam[]
  events: FplEvent[]
  element_types: { id: number; singular_name: string; plural_name: string }[]
  total_players: number
}

export type Fixture = {
  id: number
  event: number | null
  team_h: number
  team_a: number
  team_h_score: number | null
  team_a_score: number | null
  kickoff_time: string | null
  finished: boolean
  started?: boolean
  team_h_difficulty: number
  team_a_difficulty: number
}

export type FplEntry = {
  id: number
  player_first_name: string
  player_last_name: string
  name: string
  last_deadline_bank: number
  last_deadline_value: number
  current_event: number
  leagues?: {
    classic: { id: number; name: string; entry_rank?: number; rank_count?: number }[]
    h2h?: { id: number; name: string }[]
  }
}

/** Per-player live points for one gameweek, from event/{gw}/live/. */
export type LiveElementStats = {
  minutes: number
  goals_scored: number
  assists: number
  clean_sheets: number
  goals_conceded: number
  own_goals: number
  penalties_saved: number
  penalties_missed: number
  yellow_cards: number
  red_cards: number
  saves: number
  bonus: number
  bps: number
  influence: string
  creativity: string
  threat: string
  ict_index: string
  starts: number
  expected_goals: string
  expected_assists: string
  expected_goal_involvements: string
  expected_goals_conceded: string
  total_points: number
}

export type EventLive = {
  elements: {
    id: number
    stats: LiveElementStats
    explain: { fixture: number; stats: { identifier: string; points: number; value: number }[] }[]
  }[]
}

export type LeagueStandingEntry = {
  id: number
  event_total: number
  player_name: string
  rank: number
  last_rank: number
  rank_sort: number
  total: number
  entry: number
  entry_name: string
}

export type LeagueStandings = {
  league: { id: number; name: string }
  standings: { has_next: boolean; page: number; results: LeagueStandingEntry[] }
}

// NOTE: the history endpoint returns { current: [...], past: [...], chips }
// — there is no `history` key. Reading history.history used to throw and
// break the whole Live load with "Could not find a team".
export type EntryHistory = {
  current: { event: number; points: number; total_points: number; rank: number; event_transfers_cost: number }[]
  past: { season_name: string; total_points: number; rank: number }[]
  chips: { name: string; event: number }[]
}

export type EntryPicks = {
  active_chip: string | null
  picks: { element: number; position: number; is_captain: boolean; is_vice_captain: boolean; multiplier: number }[]
  entry_history: { event: number; points: number; total_points: number; bank: number; value: number; event_transfers: number; event_transfers_cost: number }
}

export async function fplFetch<T>(path: string): Promise<T> {
  // Query-param form: /api/fpl is a single serverless file, not a dynamic
  // route, so the FPL path travels in ?path=.
  const res = await fetch(`/api/fpl?path=${encodeURIComponent(path)}`)
  if (!res.ok) throw new Error(`FPL API ${path} returned ${res.status}`)
  return res.json() as Promise<T>
}

export const getBootstrap = () => fplFetch<Bootstrap>('bootstrap-static/')
export const getFixtures = (event?: number) =>
  fplFetch<Fixture[]>(event ? `fixtures/?event=${event}` : 'fixtures/')
// NOTE: there is no bare `entry/{id}/event/{event}/` endpoint in the official
// FPL API — that call 404s and used to break the whole Live load. Team
// details come from `entry/{id}/` and bank/value from the picks response.
export const getEntry = (id: number) => fplFetch<FplEntry>(`entry/${id}/`)
export const getEntryHistory = (id: number) =>
  fplFetch<{ current: EntryHistory['current']; chips: EntryHistory['chips'] }>(`entry/${id}/history/`)
export const getEntryPicks = (id: number, event: number) =>
  fplFetch<EntryPicks>(`entry/${id}/event/${event}/picks/`)
export const getEventLive = (event: number) => fplFetch<EventLive>(`event/${event}/live/`)
export const getLeagueStandings = (leagueId: number, page = 1) =>
  fplFetch<LeagueStandings>(`leagues-classic/${leagueId}/standings/?page_standings=${page}`)

export const POSITIONS = ['GK', 'DEF', 'MID', 'FWD'] as const
export const posName = (t: number) => POSITIONS[t - 1] ?? '?'
export const price = (p: FplPlayer) => p.now_cost / 10
export const teamName = (teams: FplTeam[], id: number) =>
  teams.find((t) => t.id === id)?.short_name ?? ''

export type Availability = 'out' | 'doubt' | 'ok'
export function availability(p: FplPlayer): Availability {
  const chance = p.chance_of_playing_next_round ?? p.chance_of_playing_this_round
  if (p.status === 'i' || p.status === 's' || p.status === 'u' || chance === 0) return 'out'
  if (p.status === 'd' || (chance !== null && chance < 100)) return 'doubt'
  return 'ok'
}
export function availabilityLabel(p: FplPlayer): string {
  const chance = p.chance_of_playing_next_round ?? p.chance_of_playing_this_round
  if (availability(p) === 'out') {
    if (p.status === 's') return '✕ SUSPENDED'
    if (p.status === 'u') return '✕ UNAVAILABLE'
    return '✕ INJURED'
  }
  if (availability(p) === 'doubt') return chance !== null ? `${chance}% CHANCE` : 'DOUBT'
  return ''
}

/** Extract a numeric FPL entry id from a plain id or a pasted FPL URL. */
export function extractEntryId(input: string): number | null {
  const m = input.match(/entry\/(\d+)/)
  if (m) return Number(m[1])
  const digits = input.trim()
  return /^\d+$/.test(digits) ? Number(digits) : null
}

/** Difficulty (1 easy – 5 hard) of a team's fixture in one gameweek, or null. */
export function nextFixtureDifficulty(
  fixtures: Fixture[],
  teamId: number,
  event: number,
): number | null {
  const f = nextFixture(fixtures, teamId, event)
  return f ? f.difficulty : null
}

export type TeamFixture = { event: number; opponentId: number; home: boolean; difficulty: number; finished: boolean }

/** A team's fixture in one gameweek, or null if they have a blank. */
export function nextFixture(
  fixtures: Fixture[],
  teamId: number,
  event: number,
): TeamFixture | null {
  const f = fixtures.find(
    (x) => x.event === event && (x.team_h === teamId || x.team_a === teamId),
  )
  if (!f) return null
  const home = f.team_h === teamId
  return {
    event: f.event ?? event,
    opponentId: home ? f.team_a : f.team_h,
    home,
    difficulty: home ? f.team_h_difficulty : f.team_a_difficulty,
    finished: f.finished,
  }
}

/** A team's next five fixtures from a gameweek onwards, easiest run first. */
export function next5Fixtures(
  fixtures: Fixture[],
  teamId: number,
  fromEvent: number,
): TeamFixture[] {
  const out: TeamFixture[] = []
  for (const f of fixtures
    .filter((x) => (x.event ?? 0) >= fromEvent && (x.team_h === teamId || x.team_a === teamId))
    .sort((a, b) => (a.event ?? 0) - (b.event ?? 0))) {
    const home = f.team_h === teamId
    out.push({
      event: f.event ?? fromEvent,
      opponentId: home ? f.team_a : f.team_h,
      home,
      difficulty: home ? f.team_h_difficulty : f.team_a_difficulty,
      finished: f.finished,
    })
    if (out.length === 5) break
  }
  return out
}

/**
 * Fixture ease on a 1–5 scale (5 = easiest), the inverse of FPL's difficulty.
 * Verified against the original SquadSense scores: ease = 6 − difficulty.
 */
export function fixtureEase(
  fixtures: Fixture[],
  teamId: number,
  event: number,
): number {
  const d = nextFixtureDifficulty(fixtures, teamId, event)
  return d === null ? 0 : 6 - d
}

/**
 * Captain score, disclosed in the UI: EP×10 + Form×2 + fixture ease×3 + ICT÷10.
 */
export function captainScore(p: FplPlayer, fixtures: Fixture[], event: number): number {
  const ep = parseFloat(p.ep_next ?? '0') || 0
  const form = parseFloat(p.form) || 0
  const ict = parseFloat(p.ict_index) || 0
  return ep * 10 + form * 2 + fixtureEase(fixtures, p.team, event) * 3 + ict / 10
}

/** Rank players by expected points; ties go to the cheaper player, then form, then total points. */
export function sortByEp(a: FplPlayer, b: FplPlayer): number {
  const ep = (parseFloat(b.ep_next ?? '0') || 0) - (parseFloat(a.ep_next ?? '0') || 0)
  if (ep !== 0) return ep
  if (a.now_cost !== b.now_cost) return a.now_cost - b.now_cost
  const form = (parseFloat(b.form) || 0) - (parseFloat(a.form) || 0)
  if (form !== 0) return form
  return b.total_points - a.total_points
}

/** Fixture difficulty for the next 5 gameweeks, 1 (easy) to 5 (hard), averaged. */
export function next5Difficulty(
  fixtures: Fixture[],
  teamId: number,
  currentEvent: number,
): number | null {
  const upcoming = fixtures
    .filter((f) => f.event !== null && f.event >= currentEvent && (f.team_h === teamId || f.team_a === teamId))
    .sort((a, b) => (a.event ?? 0) - (b.event ?? 0))
    .slice(0, 5)
  if (!upcoming.length) return null
  const sum = upcoming.reduce(
    (acc, f) => acc + (f.team_h === teamId ? f.team_h_difficulty : f.team_a_difficulty),
    0,
  )
  return sum / upcoming.length
}
