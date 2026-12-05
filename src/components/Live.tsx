import { useEffect, useMemo, useState } from 'react'
import type { Bootstrap, EntryPicks, Fixture, FplPlayer, LeagueStandings, LiveElementStats } from '../lib/fpl'
import {
  extractEntryId, getBootstrap, getEntry, getEntryHistory, getEntryPicks, getEventLive,
  getFixtures, getLeagueStandings, next5Fixtures, teamName,
} from '../lib/fpl'
import type { LiveTeamData } from './MyTeam'

type LeagueRow = {
  entry: number
  entry_name: string
  player_name: string
  rank: number
  last_rank: number
  total: number
  event_total: number
  captainName: string
  transfers: number
  cost: number
  bank: number
  value: number
  chips: string[]
  toPlay: number
  picks: EntryPicks | null
}

const BREAKDOWN_LABELS: Record<string, string> = {
  minutes: 'Minutes played',
  goals_scored: 'Goals scored',
  assists: 'Assists',
  clean_sheets: 'Clean sheet',
  goals_conceded: 'Goals conceded',
  own_goals: 'Own goals',
  penalties_saved: 'Penalty saves',
  penalties_missed: 'Penalty misses',
  yellow_cards: 'Yellow cards',
  red_cards: 'Red cards',
  saves: 'Saves',
  bonus: 'Bonus points',
  bps: 'Bonus points system',
  influence: 'Influence',
  creativity: 'Creativity',
  threat: 'Threat',
  ict_index: 'ICT index',
}

function LivePitch({
  picks, byId, teams, liveById, gwFixtures, selectedId, onSelect,
}: {
  picks: EntryPicks['picks']
  byId: Map<number, FplPlayer>
  teams: Bootstrap['teams']
  liveById: Map<number, LiveElementStats>
  gwFixtures: Fixture[]
  selectedId: number | null
  onSelect: (id: number) => void
}) {
  const finishedByTeam = new Map<number, boolean>()
  for (const f of gwFixtures) {
    finishedByTeam.set(f.team_h, f.finished)
    finishedByTeam.set(f.team_a, f.finished)
  }
  const starters = picks.slice(0, 11).map((p) => byId.get(p.element)).filter((p): p is FplPlayer => Boolean(p))
  const bench = picks.slice(11).map((p) => byId.get(p.element)).filter((p): p is FplPlayer => Boolean(p))
  const rows = [1, 2, 3, 4].map((t) => starters.filter((p) => p.element_type === t))
  const chip = (p: FplPlayer) => {
    const pick = picks.find((x) => x.element === p.id)
    const live = liveById.get(p.id)
    const pts = live?.total_points ?? 0
    const yetToPlay = (live?.minutes ?? 0) === 0 && finishedByTeam.get(p.team) === false
    return (
      <button
        key={p.id}
        onClick={() => onSelect(p.id)}
        aria-label={`${p.web_name}, ${pts} live points`}
        className={`w-[74px] rounded-xl bg-white/95 px-1 py-1.5 text-center shadow-sm relative ${yetToPlay ? 'opacity-60' : ''} ${selectedId === p.id ? 'ring-4 ring-yellow-300' : ''}`}
      >
        {pick?.is_captain && <span className="absolute -top-2 -right-1 rounded-full bg-navy px-1.5 text-[10px] font-bold text-white">C</span>}
        {pick?.is_vice_captain && <span className="absolute -top-2 -right-1 rounded-full bg-white px-1.5 text-[10px] font-bold text-navy border border-navy">VC</span>}
        <span className="block text-xs font-bold text-navy truncate">{p.web_name}</span>
        <span className="block text-[10px] text-slate-500">{teamName(teams, p.team)}</span>
        <span className="block text-xs font-bold text-navy">{pts} pts</span>
      </button>
    )
  }
  return (
    <div>
      <div className="pitch rounded-card p-3 space-y-3">
        {rows.map((row, i) => (
          <div key={i} className="flex justify-center gap-2 flex-wrap">
            {row.map(chip)}
          </div>
        ))}
      </div>
      <p className="text-xs font-bold uppercase tracking-wide text-slate-500 mt-3 mb-2">Bench</p>
      <div className="flex gap-2 flex-wrap">
        {bench.map((p) => {
          const live = liveById.get(p.id)
          const pts = live?.total_points ?? 0
          return (
            <button key={p.id} onClick={() => onSelect(p.id)} className={`w-[74px] rounded-xl bg-white/80 px-1 py-1.5 text-center ${selectedId === p.id ? 'ring-4 ring-yellow-300' : ''}`}>
              <span className="block text-xs font-bold text-navy truncate">{p.web_name}</span>
              <span className="block text-[10px] text-slate-500">{pts} pts</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default function Live({ data, fixtures, onTeamLoaded, onOpenMyTeam }: {
  data: Bootstrap
  fixtures: Fixture[]
  onTeamLoaded: (t: LiveTeamData) => void
  onOpenMyTeam: () => void
}) {
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [entry, setEntry] = useState<{ id: number; name: string; manager: string; bank: number; value: number } | null>(null)
  const [gw, setGw] = useState<number>(data.events.find((e) => e.is_current)?.id ?? 13)
  const [gwPoints, setGwPoints] = useState<number | null>(null)
  const [totalPoints, setTotalPoints] = useState<number | null>(null)
  const [rank, setRank] = useState<number | null>(null)
  const [prevRank, setPrevRank] = useState<number | null>(null)
  const [picks, setPicks] = useState<EntryPicks['picks']>([])
  const [activeChip, setActiveChip] = useState<string | null>(null)
  const [chipsUsed, setChipsUsed] = useState<string[]>([])
  const [freeTransfers, setFreeTransfers] = useState(1)
  const [transfers, setTransfers] = useState(0)
  const [transfersCost, setTransfersCost] = useState(0)
  const [liveById, setLiveById] = useState<Map<number, LiveElementStats>>(new Map())
  const [liveExplain, setLiveExplain] = useState<Map<number, { identifier: string; points: number; value: number }[]>>(new Map())
  const [gwFixtures, setGwFixtures] = useState<Fixture[]>([])
  const [allFinished, setAllFinished] = useState(false)
  const [selectedPlayer, setSelectedPlayer] = useState<number | null>(null)
  const [leagues, setLeagues] = useState<{ id: number; name: string; entry_rank?: number; rank_count?: number }[]>([])
  const [selectedLeagueId, setSelectedLeagueId] = useState<number | null>(null)
  const [standings, setStandings] = useState<LeagueStandings | null>(null)
  const [leagueRows, setLeagueRows] = useState<LeagueRow[]>([])
  const [leagueLoading, setLeagueLoading] = useState(false)
  const [leagueError, setLeagueError] = useState('')
  const [sort, setSort] = useState<'total' | 'gw' | 'toplay'>('total')
  const [expandedEntry, setExpandedEntry] = useState<number | null>(null)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)

  const current = data.events.find((e) => e.is_current)
  const byId = useMemo(() => new Map(data.elements.map((p) => [p.id, p])), [data])

  const finishedByTeam = useMemo(() => {
    const m = new Map<number, boolean>()
    for (const f of gwFixtures) {
      m.set(f.team_h, f.finished)
      m.set(f.team_a, f.finished)
    }
    return m
  }, [gwFixtures])

  /** Starters yet to play: 0 minutes and their fixture not finished. */
  function toPlayCount(picksList: EntryPicks['picks']): number {
    return picksList.slice(0, 11).filter((pk) => {
      const st = liveById.get(pk.element)
      if ((st?.minutes ?? 0) > 0) return false
      const player = byId.get(pk.element)
      if (!player) return false
      return finishedByTeam.get(player.team) === false
    }).length
  }

  const toPlay = toPlayCount(picks)
  const played = picks.length ? 11 - toPlay : 0
  const benchPoints = picks.slice(11).reduce((s, pk) => s + (liveById.get(pk.element)?.total_points ?? 0), 0)

  /** Best legal XI from the 15 by live points, captain on the top scorer. */
  const bestLineup = useMemo(() => {
    if (!picks.length) return null
    const pts = (id: number) => liveById.get(id)?.total_points ?? 0
    const byType = (t: number) =>
      picks.filter((pk) => byId.get(pk.element)?.element_type === t).sort((a, b) => pts(b.element) - pts(a.element))
    const xi: EntryPicks['picks'] = []
    const counts = new Map<number, number>()
    const take = (t: number, n: number) => {
      for (const pk of byType(t)) {
        if ((counts.get(t) ?? 0) >= n) break
        xi.push(pk)
        counts.set(t, (counts.get(t) ?? 0) + 1)
      }
    }
    take(1, 1); take(2, 3); take(3, 2); take(4, 1)
    // Fill the remaining 4 slots with the highest live scorers left, respecting formation maxima.
    const maxima = new Map([[1, 1], [2, 5], [3, 5], [4, 3]])
    const rest = picks
      .filter((pk) => !xi.includes(pk))
      .sort((a, b) => pts(b.element) - pts(a.element))
    for (const pk of rest) {
      if (xi.length >= 11) break
      const t = byId.get(pk.element)?.element_type ?? 0
      if ((counts.get(t) ?? 0) >= (maxima.get(t) ?? 0)) continue
      xi.push(pk)
      counts.set(t, (counts.get(t) ?? 0) + 1)
    }
    if (xi.length < 11) return null
    const cap = [...xi].sort((a, b) => pts(b.element) - pts(a.element))[0]
    const total = xi.reduce((s, pk) => s + pts(pk.element), 0) + pts(cap.element)
    const def = xi.filter((pk) => byId.get(pk.element)?.element_type === 2).length
    const mid = xi.filter((pk) => byId.get(pk.element)?.element_type === 3).length
    const fwd = xi.filter((pk) => byId.get(pk.element)?.element_type === 4).length
    return { xi, captainId: cap.element, total, formation: `${def}-${mid}-${fwd}` }
  }, [picks, liveById, byId])

  const actualGwPoints = gwPoints ?? 0
  const bestGap = bestLineup ? bestLineup.total - actualGwPoints : null

  async function loadLeague(
    leagueId: number,
    eventId: number,
    liveMap: Map<number, LiveElementStats>,
    finishedMap: Map<number, boolean>,
  ) {
    setLeagueLoading(true)
    setLeagueError('')
    setStandings(null)
    setLeagueRows([])
    try {
      const st = await getLeagueStandings(leagueId)
      setStandings(st)
      const results = st.standings.results.slice(0, 50)
      const rows = await Promise.all(results.map(async (r) => {
        try {
          const pk = await getEntryPicks(r.entry, eventId)
          const cap = pk.picks.find((x) => x.is_captain)
          const capPlayer = cap ? byId.get(cap.element) : undefined
          return {
            entry: r.entry,
            entry_name: r.entry_name,
            player_name: r.player_name,
            rank: r.rank,
            last_rank: r.last_rank,
            total: r.total,
            event_total: r.event_total,
            captainName: capPlayer?.web_name ?? '—',
            transfers: pk.entry_history?.event_transfers ?? 0,
            cost: pk.entry_history?.event_transfers_cost ?? 0,
            bank: (pk.entry_history?.bank ?? 0) / 10,
            value: (pk.entry_history?.value ?? 0) / 10,
            chips: [pk.active_chip].filter((c): c is string => Boolean(c)),
            toPlay: pk.picks.slice(0, 11).filter((x) => {
              const s = liveMap.get(x.element)
              if ((s?.minutes ?? 0) > 0) return false
              const pl = byId.get(x.element)
              return pl ? finishedMap.get(pl.team) === false : false
            }).length,
            picks: pk,
          } satisfies LeagueRow
        } catch {
          return {
            entry: r.entry,
            entry_name: r.entry_name,
            player_name: r.player_name,
            rank: r.rank,
            last_rank: r.last_rank,
            total: r.total,
            event_total: r.event_total,
            captainName: '—',
            transfers: 0,
            cost: 0,
            bank: 0,
            value: 0,
            chips: [],
            toPlay: 0,
            picks: null,
          } satisfies LeagueRow
        }
      }))
      setLeagueRows(rows)
    } catch {
      setLeagueError('Could not load that league table. Try another league.')
    } finally {
      setLeagueLoading(false)
    }
  }

  async function load(id: number) {
    setLoading(true); setError('')
    try {
      const [entryData, history] = await Promise.all([getEntry(id), getEntryHistory(id)])
      const latest = history.current[history.current.length - 1]
      const prev = history.current[history.current.length - 2]
      const eventId = latest?.event ?? current?.id ?? 13
      const [picksRes, liveRes, fx] = await Promise.all([
        getEntryPicks(id, eventId),
        getEventLive(eventId),
        getFixtures(eventId),
      ])
      const liveMap = new Map<number, LiveElementStats>()
      const explainMap = new Map<number, { identifier: string; points: number; value: number }[]>()
      for (const el of liveRes.elements) {
        liveMap.set(el.id, el.stats)
        if (el.explain?.[0]) explainMap.set(el.id, el.explain[0].stats)
      }
      setLiveById(liveMap)
      setLiveExplain(explainMap)
      setGwFixtures(fx)
      const finished = fx.length > 0 && fx.every((f) => f.finished)
      setAllFinished(finished)
      setGw(eventId)
      const bank = (picksRes.entry_history?.bank ?? entryData.last_deadline_bank) / 10
      const value = (picksRes.entry_history?.value ?? entryData.last_deadline_value) / 10
      setEntry({ id, name: entryData.name, manager: `${entryData.player_first_name} ${entryData.player_last_name}`, bank, value })
      // Live gameweek points from the pitch itself (captain doubled) — this
      // matches the official total once the gameweek is finished.
      const liveGw = picksRes.picks.slice(0, 11).reduce(
        (s, pk) => s + (liveMap.get(pk.element)?.total_points ?? 0) * pk.multiplier, 0,
      )
      const gwDone = latest?.event === eventId && finished
      setGwPoints(gwDone ? (latest?.points ?? liveGw) : liveGw)
      setTotalPoints(latest ? (latest.event === eventId ? latest.total_points : latest.total_points + liveGw) : liveGw)
      setRank(latest?.rank ?? null)
      setPrevRank(prev?.rank ?? null)
      setPicks(picksRes.picks)
      setActiveChip(picksRes.active_chip)
      setChipsUsed(history.chips.map((c) => c.name))
      setTransfers(picksRes.entry_history?.event_transfers ?? 0)
      setTransfersCost(picksRes.entry_history?.event_transfers_cost ?? 0)
      setFreeTransfers(Math.min(5, 1 + (latest?.event_transfers_cost === 0 ? 1 : 0)))
      const squad = picksRes.picks.slice().sort((a, b) => a.position - b.position).map((p) => p.element)
      const cap = picksRes.picks.find((p) => p.is_captain)?.element ?? null
      const vc = picksRes.picks.find((p) => p.is_vice_captain)?.element ?? null
      onTeamLoaded({
        squad, bank, captainId: cap, viceCaptainId: vc,
        freeTransfers: Math.min(5, 2), chipsUsed: history.chips.map((c) => c.name),
      })
      localStorage.setItem('squadsense-live-entry-id', String(id))
      setUpdatedAt(new Date())
      const classic = entryData.leagues?.classic ?? []
      setLeagues(classic)
      // Default league: the smallest one with a rank count.
      const withCount = classic.filter((l) => l.rank_count)
      const def = (withCount.sort((a, b) => (a.rank_count ?? 0) - (b.rank_count ?? 0))[0] ?? classic[0]) ?? null
      if (def) {
        setSelectedLeagueId(def.id)
        const finishedMap = new Map<number, boolean>()
        for (const f of fx) {
          finishedMap.set(f.team_h, f.finished)
          finishedMap.set(f.team_a, f.finished)
        }
        void loadLeague(def.id, eventId, liveMap, finishedMap)
      }
    } catch {
      setError('Could not find a team with that ID. Check the number or paste the full FPL link from your Points page.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const saved = localStorage.getItem('squadsense-live-entry-id')
    if (saved) { setInput(saved); void load(Number(saved)) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const sortedRows = useMemo(() => {
    const rows = [...leagueRows]
    if (sort === 'gw') rows.sort((a, b) => b.event_total - a.event_total)
    else if (sort === 'toplay') rows.sort((a, b) => b.toPlay - a.toPlay)
    else rows.sort((a, b) => b.total - a.total)
    return rows
  }, [leagueRows, sort])

  const myRow = leagueRows.find((r) => r.entry === entry?.id)
  const leagueAvgGw = leagueRows.length ? leagueRows.reduce((s, r) => s + r.event_total, 0) / leagueRows.length : null
  const leagueAvgTotal = leagueRows.length ? leagueRows.reduce((s, r) => s + r.total, 0) / leagueRows.length : null
  const mostCaptained = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of leagueRows) {
      if (r.captainName !== '—') counts.set(r.captainName, (counts.get(r.captainName) ?? 0) + 1)
    }
    let best: [string, number] | null = null
    for (const [name, n] of counts) if (!best || n > best[1]) best = [name, n]
    return best ? { name: best[0], count: best[1], pct: Math.round((best[1] / Math.max(1, leagueRows.length)) * 100) } : null
  }, [leagueRows])

  const selected = selectedPlayer !== null ? byId.get(selectedPlayer) : undefined
  const selectedLive = selectedPlayer !== null ? liveById.get(selectedPlayer) : undefined
  const selectedPick = picks.find((x) => x.element === selectedPlayer)
  const selectedExplain = selectedPlayer !== null ? liveExplain.get(selectedPlayer) : undefined
  const isTripleCaptain = activeChip === '3xc' && selectedPick?.is_captain

  const fixturesByDate = useMemo(() => {
    const groups = new Map<string, Fixture[]>()
    for (const f of [...gwFixtures].sort((a, b) => (a.kickoff_time ?? '').localeCompare(b.kickoff_time ?? ''))) {
      const key = f.kickoff_time ? new Date(f.kickoff_time).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : 'To be confirmed'
      const arr = groups.get(key) ?? []
      arr.push(f)
      groups.set(key, arr)
    }
    return [...groups.entries()]
  }, [gwFixtures])

  return (
    <div className="space-y-4">
      <div className="card">
        <h2 className="font-bold mb-1">Live points &amp; league tables</h2>
        <p className="text-sm text-slate-500 mb-3">
          Enter your FPL team ID — or just paste your whole FPL team link — and your live gameweek loads straight in: points, pitch, leagues and all. No sign-in: a team ID is public in FPL.
        </p>
        <div className="flex gap-2">
          <input
            className="input"
            placeholder="e.g. 12345 or paste your FPL link"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPaste={(e) => {
              const text = e.clipboardData.getData('text')
              const id = extractEntryId(text)
              if (id) { e.preventDefault(); setInput(String(id)); void load(id) }
            }}
            onKeyDown={(e) => { if (e.key === 'Enter') { const id = extractEntryId(input); if (id) void load(id) } }}
          />
          <button className="btn-primary whitespace-nowrap" disabled={loading} onClick={() => {
            const id = extractEntryId(input)
            if (id) void load(id); else setError('Enter a numeric team ID or paste a full FPL link.')
          }}>{loading ? 'Loading…' : 'Start'}</button>
        </div>
        {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
        <p className="text-xs text-slate-500 mt-2">
          Find your ID: sign in to the official FPL site, open the Points tab — the address ends /entry/&lt;your team ID&gt;/event/&lt;gameweek&gt;.
        </p>
      </div>

      {entry && (
        <>
          <div className="card">
            <div className="flex flex-wrap justify-between gap-2">
              <div>
                <p className="font-bold text-lg">{entry.name}</p>
                <p className="text-sm text-slate-500">{entry.manager} · Team {entry.id}</p>
              </div>
              <span className="bg-lime text-navy text-xs font-bold rounded-full px-3 py-1 self-start">
                {allFinished ? 'GW COMPLETE' : '● LIVE'} · GW{gw}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3 text-center">
              <div><p className="text-2xl font-bold">{gwPoints ?? '—'}</p><p className="text-xs text-slate-500">GW points</p></div>
              <div><p className="text-2xl font-bold">{totalPoints ?? '—'}</p><p className="text-xs text-slate-500">Total</p></div>
              <div>
                <p className="text-2xl font-bold">{rank?.toLocaleString() ?? '—'}</p>
                <p className="text-xs text-slate-500">
                  Overall rank {prevRank && rank ? (rank < prevRank ? '▲ up' : rank > prevRank ? '▼ down' : '—') : ''}
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-3">
              {updatedAt ? `Updated ${updatedAt.toLocaleString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })} · ` : ''}Official FPL data
              {current?.average_entry_score ? ` · GW average ${current.average_entry_score}` : ''}
            </p>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mt-3 text-sm">
              <div className="rounded-xl bg-slate-50 dark:bg-white/5 p-2">
                <p className="text-xs text-slate-500">Played / to play</p>
                <p className="font-bold">{played} / {toPlay}</p>
                <p className="text-xs text-slate-500">of 11 counting</p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-white/5 p-2">
                <p className="text-xs text-slate-500">Transfers</p>
                <p className="font-bold">{transfers}</p>
                <p className="text-xs text-slate-500">{transfersCost ? `Cost −${transfersCost} pts` : 'No points cost'} · {freeTransfers} free next GW (est.)</p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-white/5 p-2">
                <p className="text-xs text-slate-500">Team value · bank</p>
                <p className="font-bold">£{entry.value.toFixed(1)}m · £{entry.bank.toFixed(1)}m</p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-white/5 p-2">
                <p className="text-xs text-slate-500">Bench · chips</p>
                <p className="font-bold">{benchPoints} pts on bench</p>
                <p className="text-xs text-slate-500">{activeChip ? `Active chip: ${activeChip}` : chipsUsed.length ? `Used: ${chipsUsed.join(', ')}` : 'No chips used yet'}</p>
              </div>
            </div>
            <button className="btn-ghost mt-3" onClick={() => void load(entry.id)}>↻ Update</button>
          </div>

          <div className="card !p-3">
            <h2 className="font-bold px-2 pt-1">GW{gw} team — live</h2>
            <p className="text-xs text-slate-500 px-2 pb-2">Captain&apos;s points are doubled (tripled on Triple Captain). Tap any player for the full points breakdown.</p>
            <LivePitch picks={picks} byId={byId} teams={data.teams} liveById={liveById} gwFixtures={gwFixtures} selectedId={selectedPlayer} onSelect={setSelectedPlayer} />
            {selected && (
              <div className="rounded-xl bg-slate-50 dark:bg-white/5 p-3 mt-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-bold">{selected.first_name} {selected.second_name} ({selected.web_name})</p>
                    <p className="text-xs text-slate-500">
                      {teamName(data.teams, selected.team)} · {['', 'GK', 'DEF', 'MID', 'FWD'][selected.element_type]} · £{(selected.now_cost / 10).toFixed(1)}m · Form {selected.form} · EP next {selected.ep_next ?? '—'} · {selected.selected_by_percent}% owned
                    </p>
                  </div>
                  <p className="font-bold text-lg">
                    {selectedLive?.total_points ?? 0} pts
                    {selectedPick?.is_captain ? (isTripleCaptain ? ' ×3 captain' : ' ×2 captain') : selectedPick && selectedPick.position > 11 ? ' · bench' : ''}
                  </p>
                </div>
                {selectedExplain && selectedExplain.length > 0 ? (
                  <ul className="text-sm mt-2 space-y-1">
                    {selectedExplain.map((s, i) => (
                      <li key={i} className="flex justify-between gap-2">
                        <span>{BREAKDOWN_LABELS[s.identifier] ?? s.identifier} ({s.value})</span>
                        <span className="font-semibold">{s.points > 0 ? `+${s.points}` : s.points}</span>
                      </li>
                    ))}
                    <li className="flex justify-between gap-2 border-t border-slate-200 dark:border-white/10 pt-1 font-bold">
                      <span>Total</span>
                      <span>{selectedLive?.total_points ?? 0}</span>
                    </li>
                  </ul>
                ) : (
                  <p className="text-sm text-slate-500 mt-2">{(selectedLive?.minutes ?? 0) === 0 ? 'Hasn\u2019t played yet this gameweek.' : 'No scoring actions recorded yet.'}</p>
                )}
                <p className="text-xs text-slate-500 mt-2">Next fixtures:{' '}
                  {next5Fixtures(fixtures, selected.team, gw + 1).map((x, i) => (
                    <span key={i} className="inline-block rounded-full bg-slate-100 dark:bg-white/10 px-2 py-0.5 mr-1">GW{x.event} {teamName(data.teams, x.opponentId)} ({x.home ? 'H' : 'A'}) · {x.difficulty}</span>
                  ))}
                </p>
              </div>
            )}
            {bestLineup && (
              <div className="rounded-xl bg-navy text-white p-3 mt-3">
                <p className="font-bold">Best possible lineup: {bestLineup.total} pts</p>
                <p className="text-sm text-white/70">You scored {actualGwPoints} pts</p>
                <p className="text-sm mt-1">
                  {bestGap !== null && bestGap > 0
                    ? `${bestGap} points left behind — the best XI (${bestLineup.formation}) with ${byId.get(bestLineup.captainId)?.web_name ?? ''} as captain beats your actual lineup.`
                    : 'You nailed it — no legal lineup from your 15 scores more than the one you fielded.'}
                </p>
                <p className="text-xs text-white/70 mt-2">
                  {bestLineup.xi.map((pk) => `${byId.get(pk.element)?.web_name ?? ''}${pk.element === bestLineup.captainId ? ' (C)' : ''}`).join(' · ')}
                </p>
              </div>
            )}
          </div>

          <div className="card">
            <h2 className="font-bold">Planning next gameweek?</h2>
            <p className="text-sm text-slate-500 mt-1">Open the My Team planner — your Live team auto-fills it if you haven&apos;t saved a team there yet.</p>
            <button className="btn-primary mt-3" onClick={onOpenMyTeam}>Open My Team planner</button>
          </div>

          <div className="card">
            <h2 className="font-bold mb-2">My leagues — live table</h2>
            <p className="text-sm text-slate-500 mb-3">Live standings for this gameweek. Tap any manager to see their team on the pitch.</p>
            {leagues.length > 0 ? (
              <>
                <label className="text-xs font-bold uppercase tracking-wide text-slate-500" htmlFor="league-select">League</label>
                <select
                  id="league-select"
                  className="input mt-1"
                  value={selectedLeagueId ?? ''}
                  onChange={(e) => {
                    const id = Number(e.target.value)
                    setSelectedLeagueId(id)
                    void loadLeague(id, gw, liveById, finishedByTeam)
                  }}
                >
                  {leagues.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}{l.entry_rank && l.rank_count ? ` — you're ${l.entry_rank.toLocaleString()} of ${l.rank_count.toLocaleString()}` : ''}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <p className="text-sm text-slate-500">This team isn&apos;t in any classic leagues.</p>
            )}
            {leagueLoading && <p className="text-sm text-slate-500 mt-3">Loading league table…</p>}
            {leagueError && <p className="text-sm text-red-600 mt-3">{leagueError}</p>}
            {standings && myRow && (
              <div className="rounded-xl bg-navy text-white p-3 mt-3">
                <p className="text-xs font-bold"><span className="bg-lime text-navy rounded-full px-2 py-0.5">YOU</span></p>
                <p className="font-bold mt-1">{myRow.entry_name} · {myRow.player_name}</p>
                <p className="text-sm text-white/70">
                  Captain {myRow.captainName} · {myRow.toPlay} to play · Pos {myRow.rank} of {leagues.find((l) => l.id === selectedLeagueId)?.rank_count?.toLocaleString() ?? leagueRows.length}
                </p>
                <p className="text-sm mt-1">{myRow.total} total · {myRow.event_total} this GW</p>
              </div>
            )}
            {standings && leagueRows.length > 0 && (
              <>
                <div className="grid grid-cols-3 gap-2 mt-3 text-center text-sm">
                  <div className="rounded-xl bg-slate-50 dark:bg-white/5 p-2">
                    <p className="text-xs text-slate-500">League avg · this GW</p>
                    <p className="font-bold">{leagueAvgGw?.toFixed(1) ?? '—'}</p>
                    <p className="text-xs text-slate-500">vs your {myRow?.event_total ?? gwPoints ?? 0}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-white/5 p-2">
                    <p className="text-xs text-slate-500">League avg · total</p>
                    <p className="font-bold">{leagueAvgTotal?.toFixed(1) ?? '—'}</p>
                    <p className="text-xs text-slate-500">vs your {myRow?.total ?? totalPoints ?? 0}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-white/5 p-2">
                    <p className="text-xs text-slate-500">Most captained</p>
                    <p className="font-bold">{mostCaptained ? mostCaptained.name : '—'}</p>
                    <p className="text-xs text-slate-500">{mostCaptained ? `${mostCaptained.count} (${mostCaptained.pct}%)` : ''}</p>
                  </div>
                </div>
                <div className="flex gap-1 mt-3">
                  {([['total', 'Order by Total'], ['gw', 'Order by GW Score'], ['toplay', 'Order by To Play']] as const).map(([id, label]) => (
                    <button key={id} onClick={() => setSort(id)} className={`flex-1 rounded-full py-1.5 text-xs font-semibold ${sort === id ? 'bg-navy text-white dark:bg-lime dark:text-navy' : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300'}`}>
                      {label}
                    </button>
                  ))}
                </div>
                <div className="overflow-x-auto mt-3">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-slate-500">
                        <th className="py-1 pr-2">Pos</th>
                        <th className="py-1 pr-2">Δ</th>
                        <th className="py-1 pr-2">Manager</th>
                        <th className="py-1 pr-2 text-right">Total</th>
                        <th className="py-1 pr-2 text-right">GW</th>
                        <th className="py-1 pr-2 text-right">To play</th>
                        <th className="py-1 pr-2">Captain</th>
                        <th className="py-1 pr-2 text-right">Transfers</th>
                        <th className="py-1 pr-2 text-right">Cost</th>
                        <th className="py-1 pr-2 text-right">Bank</th>
                        <th className="py-1 pr-2 text-right">Value</th>
                        <th className="py-1 text-right">Chips</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedRows.map((r) => {
                        const isYou = entry && r.entry === entry.id
                        const expanded = expandedEntry === r.entry
                        return (
                          <tr key={r.entry} className={`border-t border-slate-100 dark:border-white/10 ${isYou ? 'bg-lime/20 font-semibold' : ''}`}>
                            <td className="py-2 pr-2">{r.rank}</td>
                            <td className="py-2 pr-2">{r.last_rank ? (r.rank < r.last_rank ? '▲' : r.rank > r.last_rank ? '▼' : '—') : '—'}</td>
                            <td className="py-2 pr-2">
                              <button className="text-left" onClick={() => setExpandedEntry(expanded ? null : r.entry)}>
                                <span className="block">{r.player_name}{isYou ? ' · You' : ''}</span>
                                <span className="block text-xs text-slate-500">{r.entry_name}</span>
                              </button>
                              {expanded && r.picks && (
                                <div className="mt-2">
                                  <p className="text-xs font-bold mb-1">{r.entry_name} — GW{gw} · {r.event_total} pts · {r.total} total</p>
                                  <LivePitch picks={r.picks.picks} byId={byId} teams={data.teams} liveById={liveById} gwFixtures={gwFixtures} selectedId={selectedPlayer} onSelect={setSelectedPlayer} />
                                </div>
                              )}
                            </td>
                            <td className="py-2 pr-2 text-right">{r.total}</td>
                            <td className="py-2 pr-2 text-right">{r.event_total}</td>
                            <td className="py-2 pr-2 text-right">{r.toPlay}</td>
                            <td className="py-2 pr-2">{r.captainName}</td>
                            <td className="py-2 pr-2 text-right">{r.transfers}</td>
                            <td className="py-2 pr-2 text-right">{r.cost ? `−${r.cost}` : '0'}</td>
                            <td className="py-2 pr-2 text-right">£{r.bank.toFixed(1)}m</td>
                            <td className="py-2 pr-2 text-right">£{r.value.toFixed(1)}m</td>
                            <td className="py-2 text-right">{r.chips.join(', ') || '—'}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-slate-500 mt-2">
                  Showing the top {leagueRows.length} managers in this league{standings.league.name ? ` (${standings.league.name})` : ''}. Averages and most-captained are worked out from those managers&apos; live teams.
                </p>
              </>
            )}
          </div>

          <div className="card">
            <h2 className="font-bold mb-2">GW{gw} fixtures</h2>
            {fixturesByDate.length === 0 ? (
              <p className="text-sm text-slate-500">Fixtures not published yet for this gameweek.</p>
            ) : (
              fixturesByDate.map(([date, list]) => (
                <div key={date} className="mb-3 last:mb-0">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-1">{date}</h3>
                  <ul className="text-sm space-y-1.5">
                    {list.map((f) => (
                      <li key={f.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-slate-500 shrink-0 w-16">
                          {f.kickoff_time ? new Date(f.kickoff_time).toLocaleString('en-GB', { hour: '2-digit', minute: '2-digit' }) : ''}
                        </span>
                        <span className="min-w-0 flex-1 break-words">
                          {teamName(data.teams, f.team_h)} v {teamName(data.teams, f.team_a)}
                        </span>
                        <span className="font-semibold shrink-0">
                          {f.finished && f.team_h_score !== null ? `${f.team_h_score}–${f.team_a_score}` : f.started ? 'LIVE' : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>
        </>
      )}
      {!entry && !loading && (
        <p className="text-sm text-slate-500 text-center">Load a team to see live points, your pitch and your leagues.</p>
      )}
    </div>
  )
}

// Re-exported for the App's use without an extra import cycle.
export { getBootstrap }
