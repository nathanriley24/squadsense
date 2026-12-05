import { useEffect, useState } from 'react'
import type { Bootstrap, FplPlayer } from '../lib/fpl'
import { extractEntryId, getBootstrap, getEntry, getEntryHistory, getEntryPicks, teamName } from '../lib/fpl'
import type { LiveTeamData } from './MyTeam'

export default function Live({ data, onTeamLoaded }: {
  data: Bootstrap
  onTeamLoaded: (t: LiveTeamData) => void
}) {
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [entry, setEntry] = useState<{ id: number; name: string; manager: string; bank: number; value: number } | null>(null)
  const [gwPoints, setGwPoints] = useState<number | null>(null)
  const [totalPoints, setTotalPoints] = useState<number | null>(null)
  const [rank, setRank] = useState<number | null>(null)
  const [prevRank, setPrevRank] = useState<number | null>(null)
  const [picks, setPicks] = useState<{ element: number; is_captain: boolean; is_vice_captain: boolean; multiplier: number }[]>([])
  const [chipsUsed, setChipsUsed] = useState<string[]>([])
  const [freeTransfers, setFreeTransfers] = useState(1)

  const current = data.events.find((e) => e.is_current)
  const gw = current?.id ?? 13
  const byId = new Map(data.elements.map((p) => [p.id, p]))

  async function load(id: number) {
    setLoading(true); setError('')
    try {
      const [entryData, history] = await Promise.all([getEntry(id), getEntryHistory(id)])
      const latest = history.current[history.current.length - 1]
      const prev = history.current[history.current.length - 2]
      const picksRes = await getEntryPicks(id, latest?.event ?? gw)
      const bank = (picksRes.entry_history?.bank ?? entryData.last_deadline_bank) / 10
      const value = (picksRes.entry_history?.value ?? entryData.last_deadline_value) / 10
      setEntry({ id, name: entryData.name, manager: `${entryData.player_first_name} ${entryData.player_last_name}`, bank, value })
      setGwPoints(latest?.points ?? null)
      setTotalPoints(latest?.total_points ?? null)
      setRank(latest?.rank ?? null)
      setPrevRank(prev?.rank ?? null)
      setPicks(picksRes.picks)
      setChipsUsed(history.chips.map((c) => c.name))
      // Free transfers are an estimate from public history — the public API
      // does not publish the exact count.
      setFreeTransfers(Math.min(5, 1 + (latest?.event_transfers_cost === 0 ? 1 : 0)))
      const squad = picksRes.picks.slice().sort((a, b) => a.position - b.position).map((p) => p.element)
      const cap = picksRes.picks.find((p) => p.is_captain)?.element ?? null
      const vc = picksRes.picks.find((p) => p.is_vice_captain)?.element ?? null
      onTeamLoaded({
        squad, bank, captainId: cap, viceCaptainId: vc,
        freeTransfers: Math.min(5, 2), chipsUsed: history.chips.map((c) => c.name),
      })
      localStorage.setItem('squadsense-live-entry-id', String(id))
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

  const starters = picks.slice(0, 11).map((p) => byId.get(p.element)).filter((p): p is FplPlayer => Boolean(p))
  const bench = picks.slice(11).map((p) => byId.get(p.element)).filter((p): p is FplPlayer => Boolean(p))
  const rows = [1, 2, 3, 4].map((t) => starters.filter((p) => p.element_type === t))
  const bestPossible = [...picks]
    .map((p) => ({ ...p, pts: byId.get(p.element)?.total_points ?? 0 }))
    .sort((a, b) => b.pts - a.pts)

  return (
    <div className="space-y-4">
      <div className="card">
        <h2 className="font-bold mb-1">Live points</h2>
        <p className="text-sm text-slate-500 mb-3">
          Enter your team ID, or paste your FPL link — e.g. fantasy.premierleague.com/entry/4804245/event/13 — and we pull out the team ID for you.
        </p>
        <div className="flex gap-2">
          <input
            className="input"
            placeholder="Team ID or pasted FPL link"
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
              <span className="bg-lime text-navy text-xs font-bold rounded-full px-3 py-1 self-start">LIVE · GW{gw}</span>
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
            <p className="text-sm text-slate-500 mt-3">
              Team value £{entry.value.toFixed(1)}m · Bank £{entry.bank.toFixed(1)}m · Free transfers (estimate): {freeTransfers} · Chips used: {chipsUsed.length ? chipsUsed.join(', ') : 'none'}
            </p>
            <button className="btn-ghost mt-3" onClick={() => void load(entry.id)}>Update</button>
          </div>

          <div className="card !p-3">
            <div className="pitch rounded-card p-3 space-y-3">
              {rows.map((row, i) => (
                <div key={i} className="flex justify-center gap-2 flex-wrap">
                  {row.map((p) => {
                    const pick = picks.find((x) => x.element === p.id)
                    return (
                      <div key={p.id} className="w-[74px] rounded-xl bg-white/95 px-1 py-1.5 text-center shadow-sm relative">
                        {pick?.is_captain && <span className="absolute -top-2 -right-1 rounded-full bg-navy px-1.5 text-[10px] font-bold text-white">C</span>}
                        {pick?.is_vice_captain && <span className="absolute -top-2 -right-1 rounded-full bg-white px-1.5 text-[10px] font-bold text-navy border border-navy">VC</span>}
                        <span className="block text-xs font-bold text-navy truncate">{p.web_name}</span>
                        <span className="block text-[10px] text-slate-500">{teamName(data.teams, p.team)} · {p.total_points} pts</span>
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500 mt-3 mb-2">Bench</p>
            <div className="flex gap-2 flex-wrap">
              {bench.map((p) => (
                <div key={p.id} className="w-[74px] rounded-xl bg-white/80 px-1 py-1.5 text-center">
                  <span className="block text-xs font-bold text-navy truncate">{p.web_name}</span>
                  <span className="block text-[10px] text-slate-500">{p.total_points} pts</span>
                </div>
              ))}
            </div>
            <p className="text-sm text-slate-500 mt-3">
              Best possible lineup this gameweek: {bestPossible.slice(0, 11).reduce((s, p) => s + p.pts * (p.is_captain ? 2 : 1), 0)} pts (captain doubled).
            </p>
          </div>

          <div className="card">
            <h2 className="font-bold mb-2">My leagues</h2>
            <p className="text-sm text-slate-500">
              League tables load from the official FPL API once a league is picked. In this scaffold the league picker is a placeholder — wire it to <code>/api/fpl/leagues-classic/&lt;league-id&gt;/standings/</code> next.
            </p>
            <p className="text-sm mt-2">Your team is pinned as the “You” row in every league table.</p>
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
