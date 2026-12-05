import { useEffect, useMemo, useState } from 'react'
import type { Bootstrap, FplPlayer } from '../lib/fpl'
import { availability, availabilityLabel, posName, price, teamName } from '../lib/fpl'
import { loadMyTeam, saveMyTeam, supabaseConfigured } from '../lib/supabase'

export type LiveTeamData = {
  squad: number[]
  bank: number
  captainId: number | null
  viceCaptainId: number | null
  freeTransfers: number
  chipsUsed: string[]
}

type Chips = { wildcard: boolean; freeHit: boolean; benchBoost: boolean; tripleCaptain: boolean }

const emptyChips: Chips = { wildcard: true, freeHit: true, benchBoost: true, tripleCaptain: true }

function formation(squad: FplPlayer[]) {
  const starters = squad.slice(0, 11)
  const def = starters.filter((p) => p.element_type === 2).length
  const mid = starters.filter((p) => p.element_type === 3).length
  const fwd = starters.filter((p) => p.element_type === 4).length
  return `${def}-${mid}-${fwd}`
}

function PlayerBox({
  p, teams, isCaptain, isVice, selected, onClick,
}: {
  p: FplPlayer; teams: Bootstrap['teams']; isCaptain: boolean; isVice: boolean; selected: boolean; onClick: () => void
}) {
  const av = availability(p)
  const label = availabilityLabel(p)
  const border =
    av === 'out' ? 'border-red-500 bg-red-100' : av === 'doubt' ? 'border-amber-500 bg-amber-100' : 'border-white/70 bg-white/95'
  return (
    <button
      onClick={onClick}
      aria-label={`${p.web_name}, ${posName(p.element_type)}, ${teamName(teams, p.team)}${label ? `, ${label}` : ''}`}
      className={`relative w-[74px] rounded-xl border-2 px-1 py-1.5 text-center shadow-sm ${border} ${selected ? 'ring-4 ring-yellow-300' : ''}`}
    >
      {label && (
        <span className={`block text-[9px] font-bold leading-tight ${av === 'out' ? 'text-red-700' : 'text-amber-700'}`}>{label}</span>
      )}
      {isCaptain && <span className="absolute -top-2 -right-1 rounded-full bg-navy px-1.5 text-[10px] font-bold text-white">C</span>}
      {isVice && <span className="absolute -top-2 -right-1 rounded-full bg-white px-1.5 text-[10px] font-bold text-navy border border-navy">VC</span>}
      <span className="block text-xs font-bold text-navy truncate">{p.web_name}</span>
      <span className="block text-[10px] text-slate-500">{teamName(teams, p.team)} · £{price(p).toFixed(1)}m</span>
    </button>
  )
}

export default function MyTeam({
  data, liveTeam, userId, onRequireAuth,
}: {
  data: Bootstrap
  liveTeam: LiveTeamData | null
  userId: string | null
  onRequireAuth: () => void
}) {
  const byId = useMemo(() => new Map(data.elements.map((p) => [p.id, p])), [data])
  const [squad, setSquad] = useState<number[]>([])
  const [captainId, setCaptainId] = useState<number | null>(null)
  const [viceId, setViceId] = useState<number | null>(null)
  const [bank, setBank] = useState(0)
  const [freeTransfers, setFreeTransfers] = useState(1)
  const [chips, setChips] = useState<Chips>(emptyChips)
  const [selected, setSelected] = useState<number | null>(null)
  const [swapMode, setSwapMode] = useState(false)
  const [transferFor, setTransferFor] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  const [autoFilled, setAutoFilled] = useState(false)
  const [loadedSaved, setLoadedSaved] = useState(false)

  // Load a saved team, or auto-fill from Live if there is no saved team.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (userId) {
        const saved = await loadMyTeam(userId)
        if (cancelled) return
        if (saved) {
          setSquad(saved.squad); setCaptainId(saved.captain_id); setViceId(saved.vice_captain_id)
          setBank(saved.bank); setFreeTransfers(saved.free_transfers); setChips(saved.chips)
          setLoadedSaved(true); return
        }
      }
      if (liveTeam && !loadedSaved) {
        setSquad(liveTeam.squad); setBank(liveTeam.bank); setCaptainId(liveTeam.captainId)
        setViceId(liveTeam.viceCaptainId); setFreeTransfers(liveTeam.freeTransfers)
        setAutoFilled(true)
      }
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, liveTeam])

  const players = squad.map((id) => byId.get(id)).filter((p): p is FplPlayer => Boolean(p))
  const starters = players.slice(0, 11)
  const bench = players.slice(11)
  const squadValue = players.reduce((s, p) => s + price(p), 0)

  const rows = [1, 2, 3, 4].map((t) => starters.filter((p) => p.element_type === t))

  function isLegalXi(list: FplPlayer[]) {
    const s = list.slice(0, 11)
    return s.filter((p) => p.element_type === 1).length === 1
      && s.filter((p) => p.element_type === 2).length >= 3
      && s.filter((p) => p.element_type === 4).length >= 1
  }

  function swap(a: number, b: number) {
    const next = [...squad]
    const ia = next.indexOf(a); const ib = next.indexOf(b)
    ;[next[ia], next[ib]] = [next[ib], next[ia]]
    const list = next.map((id) => byId.get(id)!).filter(Boolean)
    if (!isLegalXi(list)) { setNotice('That swap would leave an illegal formation — you need 1 goalkeeper, at least 3 defenders and at least 1 forward in your XI.'); return }
    setSquad(next); setNotice(`${byId.get(a)?.web_name} swapped with ${byId.get(b)?.web_name}.`); setSelected(null); setSwapMode(false)
  }

  function subOn(benchId: number) {
    const benchPos = squad.indexOf(benchId)
    const starterGk = starters.find((p) => p.element_type === 1)
    const target = byId.get(benchId)!
    // Goalkeepers only swap with goalkeepers; outfield subs replace the lowest-EP starter of a legal position.
    const candidates = starters.filter((p) => (target.element_type === 1 ? p.element_type === 1 : p.element_type !== 1))
    const out = candidates.sort((a, b) => parseFloat(a.ep_next ?? '0') - parseFloat(b.ep_next ?? '0'))[0] ?? starterGk
    if (out) swap(benchId, out.id)
    else setNotice('No valid player to sub off.')
    void benchPos
  }

  function makeCaptain(id: number) {
    if (squad.indexOf(id) >= 11) { setNotice('Only starters can be captain or vice-captain.'); return }
    const prev = captainId
    setCaptainId(id)
    if (prev === id) return
    setViceId(prev === viceId ? null : viceId)
    if (prev && prev !== viceId) setViceId(prev)
    setNotice(`${byId.get(id)?.web_name} is now captain.`)
  }

  function autoPick() {
    if (!players.length) return
    const sorted = [...players].sort((a, b) => parseFloat(b.ep_next ?? '0') - parseFloat(a.ep_next ?? '0'))
    const gk = sorted.filter((p) => p.element_type === 1)
    const def = sorted.filter((p) => p.element_type === 2)
    const mid = sorted.filter((p) => p.element_type === 3)
    const fwd = sorted.filter((p) => p.element_type === 4)
    const xi = [gk[0], ...def.slice(0, 3), ...mid.slice(0, 4), ...fwd.slice(0, 1), ...def.slice(3, 4), ...mid.slice(4, 5), ...fwd.slice(1, 2)]
      .filter(Boolean) as FplPlayer[]
    const xiIds = xi.slice(0, 11).map((p) => p.id)
    const benchIds = players.filter((p) => !xiIds.includes(p.id)).map((p) => p.id)
    setSquad([...xiIds, ...benchIds])
    setNotice('Best XI picked by expected points.')
  }

  const suggestions = useMemo(() => {
    if (players.length < 15) return []
    const out: { out: FplPlayer; inn: FplPlayer; gain: number }[] = []
    for (const p of starters) {
      const best = [...data.elements]
        .filter((q) => q.element_type === p.element_type && !squad.includes(q.id) && price(q) <= price(p) + bank)
        .sort((a, b) => parseFloat(b.ep_next ?? '0') - parseFloat(a.ep_next ?? '0'))[0]
      if (best) {
        const gain = parseFloat(best.ep_next ?? '0') - parseFloat(p.ep_next ?? '0')
        if (gain > 1) out.push({ out: p, inn: best, gain })
      }
    }
    return out.sort((a, b) => b.gain - a.gain).slice(0, 3)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [squad, bank, data])

  const benchEp = bench.reduce((s, p) => s + parseFloat(p.ep_next ?? '0'), 0)

  async function handleSave() {
    if (!userId) { onRequireAuth(); return }
    if (!supabaseConfigured) { setNotice('Supabase is not configured yet — see README to connect your project.'); return }
    const err = await saveMyTeam({
      user_id: userId, squad, bank, free_transfers: freeTransfers, chips,
      captain_id: captainId, vice_captain_id: viceId, updated_at: new Date().toISOString(),
    })
    setNotice(err ? `Could not save: ${err}` : 'Team saved.')
  }

  const selectedPlayer = selected !== null ? byId.get(selected) : undefined
  const transferOptions = transferFor !== null
    ? [...data.elements]
        .filter((q) => q.element_type === byId.get(transferFor)!.element_type && !squad.includes(q.id) && price(q) <= price(byId.get(transferFor)!) + bank)
        .sort((a, b) => parseFloat(b.ep_next ?? '0') - parseFloat(a.ep_next ?? '0')).slice(0, 8)
    : []

  return (
    <div className="space-y-4">
      {autoFilled && (
        <p className="card !py-3 text-sm">Auto-filled from your Live team. Loading a team in Live never overwrites a team you have already saved here.</p>
      )}
      {notice && <p className="card !py-3 text-sm" role="status">{notice}</p>}

      {!userId && (
        <div className="card">
          <p className="text-sm font-semibold">Sign in to save your team</p>
          <p className="text-sm text-slate-500 mt-1">
            You can plan a team below, but saving it needs a free account — email, a mailing-list opt-in and a separate data-sharing opt-in, both unticked by default.
          </p>
          <button className="btn-primary mt-3" onClick={onRequireAuth}>Create a free account</button>
        </div>
      )}

      {players.length === 0 ? (
        <div className="card">
          <p className="font-semibold">No team yet</p>
          <p className="text-sm text-slate-500 mt-1">
            Load your team in the Live tab and come back here — it will auto-fill — or pick 15 players below.
          </p>
          <PickPlayers data={data} squad={squad} setSquad={setSquad} />
        </div>
      ) : (
        <>
          <div className="card !p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <strong>Formation {formation(players)}</strong>
              <span>Squad £{squadValue.toFixed(1)}m · Bank £{bank.toFixed(1)}m</span>
              <span>Free transfers: {freeTransfers}</span>
            </div>
            <div className="pitch rounded-card mt-3 p-3 space-y-3">
              {rows.map((row, i) => (
                <div key={i} className="flex justify-center gap-2 flex-wrap">
                  {row.map((p) => (
                    <PlayerBox key={p.id} p={p} teams={data.teams} isCaptain={p.id === captainId} isVice={p.id === viceId}
                      selected={selected === p.id}
                      onClick={() => { if (swapMode && selected !== null && selected !== p.id) swap(selected, p.id); else setSelected(p.id) }} />
                  ))}
                </div>
              ))}
            </div>
            <div className="mt-3">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">Bench</p>
              <div className="flex gap-2 flex-wrap">
                {bench.map((p, i) => (
                  <div key={p.id} className="text-center">
                    <PlayerBox p={p} teams={data.teams} isCaptain={false} isVice={false} selected={selected === p.id}
                      onClick={() => { if (swapMode && selected !== null && selected !== p.id) swap(selected, p.id); else setSelected(p.id) }} />
                    <span className="text-[10px] text-slate-500">SUB {i + 1}</span>
                  </div>
                ))}
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-3">
              <span className="text-red-600 font-semibold">Red</span> = definitely out (injured / suspended / 0% chance).{' '}
              <span className="text-amber-600 font-semibold">Amber</span> = a doubt (e.g. 75% chance of playing).
            </p>
          </div>

          {selectedPlayer && (
            <div className="card">
              <p className="font-semibold">{selectedPlayer.web_name} — {posName(selectedPlayer.element_type)} · {teamName(data.teams, selectedPlayer.team)}</p>
              <p className="text-sm text-slate-500">{selectedPlayer.news || 'No injury news.'}</p>
              <div className="flex flex-wrap gap-2 mt-3">
                <button className="btn-ghost" onClick={() => makeCaptain(selectedPlayer.id)}>Make captain</button>
                <button className="btn-ghost" onClick={() => { if (squad.indexOf(selectedPlayer.id) < 11) { setViceId(selectedPlayer.id); setNotice(`${selectedPlayer.web_name} is now vice-captain.`) } else setNotice('Only starters can be vice-captain.') }}>Make vice-captain</button>
                {squad.indexOf(selectedPlayer.id) >= 11
                  ? <button className="btn-ghost" onClick={() => subOn(selectedPlayer.id)}>Sub on</button>
                  : <button className="btn-ghost" onClick={() => { setSwapMode(true); setNotice('Swap mode: tap another player to swap with.') }}>Swap</button>}
                <button className="btn-ghost" onClick={() => setTransferFor(selectedPlayer.id)}>Transfer out</button>
                <button className="btn-ghost" onClick={() => { setSquad(squad.filter((id) => id !== selectedPlayer.id)); setSelected(null); setNotice(`${selectedPlayer.web_name} removed.`) }}>Remove</button>
              </div>
              {swapMode && <p className="text-sm mt-2">Swap mode is on — tap another player to swap with {selectedPlayer.web_name}, or tap them again to cancel.</p>}
            </div>
          )}

          {transferFor !== null && (
            <div className="card">
              <p className="font-semibold">Replace {byId.get(transferFor)?.web_name} — same position, within budget</p>
              <ul className="mt-2">
                {transferOptions.map((q) => (
                  <li key={q.id} className="flex justify-between items-center py-2 border-b border-slate-100 last:border-0">
                    <span className="text-sm">{q.web_name} · {teamName(data.teams, q.team)} · £{price(q).toFixed(1)}m · EP {q.ep_next ?? '—'}</span>
                    <button className="btn-primary !py-1.5 !px-3 text-sm" onClick={() => {
                      const out = byId.get(transferFor)!
                      setBank(bank + price(out) - price(q))
                      setSquad(squad.map((id) => (id === transferFor ? q.id : id)))
                      setTransferFor(null); setSelected(null)
                      setNotice(`${q.web_name} in for ${out.web_name}. Bank now £${(bank + price(out) - price(q)).toFixed(1)}m.`)
                    }}>Pick</button>
                  </li>
                ))}
                {transferOptions.length === 0 && <li className="text-sm text-slate-500 py-2">No affordable replacement found.</li>}
              </ul>
              <button className="btn-ghost mt-2" onClick={() => setTransferFor(null)}>Cancel</button>
            </div>
          )}

          <div className="grid md:grid-cols-2 gap-4">
            <div className="card">
              <h2 className="font-bold mb-2">Your details</h2>
              <label className="text-sm block mb-2">Bank (£m)
                <input className="input mt-1" type="number" step="0.1" value={bank} onChange={(e) => setBank(Number(e.target.value))} />
              </label>
              <label className="text-sm block mb-2">Free transfers (0–5)
                <input className="input mt-1" type="number" min={0} max={5} value={freeTransfers} onChange={(e) => setFreeTransfers(Math.max(0, Math.min(5, Number(e.target.value))))} />
              </label>
              <div className="text-sm space-y-1 mt-2">
                {(Object.keys(chips) as (keyof Chips)[]).map((c) => (
                  <label key={c} className="flex items-center gap-2">
                    <input type="checkbox" checked={chips[c]} onChange={() => setChips({ ...chips, [c]: !chips[c] })} />
                    {c === 'wildcard' ? 'Wildcard' : c === 'freeHit' ? 'Free Hit' : c === 'benchBoost' ? 'Bench Boost' : 'Triple Captain'} still held
                  </label>
                ))}
              </div>
              <div className="flex gap-2 mt-4">
                <button className="btn-ghost" onClick={autoPick}>Auto-pick best XI</button>
                <button className="btn-primary" onClick={handleSave}>Save my team</button>
              </div>
              <p className="text-xs text-slate-500 mt-2">Sell-on fees are not modelled yet. Free transfers on the Live tab are an estimate from public history.</p>
            </div>

            <div className="card">
              <h2 className="font-bold mb-2">Transfer suggestions</h2>
              {suggestions.length === 0
                ? <p className="text-sm text-slate-500">No transfer stands out right now — your XI looks solid on expected points.</p>
                : <ul className="text-sm space-y-2">{suggestions.map((s) => (
                  <li key={s.out.id}><strong>Out:</strong> {s.out.web_name} → <strong>In:</strong> {s.inn.web_name} (£{price(s.inn).toFixed(1)}m, EP {s.inn.ep_next ?? '—'}) — about +{s.gain.toFixed(1)} expected points.</li>
                ))}</ul>}
              <h3 className="font-bold mt-4 mb-1 text-sm">Chips</h3>
              <ul className="text-sm space-y-1">
                <li>Bench Boost: {chips.benchBoost ? (benchEp >= 12 ? 'Play it — your bench is worth ' + benchEp.toFixed(1) + ' expected points.' : 'Save it — bench is only worth ' + benchEp.toFixed(1) + ' expected points.') : 'Already used.'}</li>
                <li>Triple Captain: {chips.tripleCaptain ? 'Consider it on your captain if they have a great fixture.' : 'Already used.'}</li>
                <li>Wildcard / Free Hit: save them unless several players are out or blanking.</li>
              </ul>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function PickPlayers({ data, squad, setSquad }: {
  data: Bootstrap; squad: number[]; setSquad: (s: number[]) => void
}) {
  const [query, setQuery] = useState('')
  const [pos, setPos] = useState(0)
  const results = data.elements
    .filter((p) => (pos === 0 || p.element_type === pos) && p.web_name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => parseFloat(b.form) - parseFloat(a.form))
    .slice(0, 10)
  return (
    <div className="mt-3">
      <input className="input" placeholder="Search players…" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="flex gap-2 mt-2">
        {['All', 'GK', 'DEF', 'MID', 'FWD'].map((label, i) => (
          <button key={label} className={pos === i ? 'btn-primary !py-1.5 !px-3 text-sm' : 'btn-ghost !py-1.5 !px-3 text-sm'} onClick={() => setPos(i)}>{label}</button>
        ))}
      </div>
      <ul className="mt-2">
        {results.map((p) => {
          const inSquad = squad.includes(p.id)
          return (
            <li key={p.id} className="flex justify-between items-center py-2 border-b border-slate-100 last:border-0">
              <span className="text-sm">{p.web_name} · {posName(p.element_type)} · {teamName(data.teams, p.team)} · £{price(p).toFixed(1)}m</span>
              <button className="btn-ghost !py-1 !px-3 text-sm" disabled={inSquad || squad.length >= 15} onClick={() => {
                setSquad([...squad, p.id])
              }}>{inSquad ? 'Added' : 'Add'}</button>
            </li>
          )
        })}
      </ul>
      <p className="text-xs text-slate-500 mt-2">Picked {squad.length}/15. Start with £100.0m — bank shows what is left. Keep 2 GK, 5 DEF, 5 MID, 3 FWD and at most 3 players from one club.</p>
    </div>
  )
}
