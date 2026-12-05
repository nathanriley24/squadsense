import { useMemo, useState } from 'react'
import type { Bootstrap, Fixture, FplPlayer } from '../lib/fpl'
import {
  captainScore, next5Fixtures, nextFixture, posName, price,
  sortByEp, teamName,
} from '../lib/fpl'

function Card({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <h2 className="text-base font-bold text-navy dark:text-white">{title}</h2>
      {sub && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-3">{sub}</p>}
      <div className="mt-3">{children}</div>
    </section>
  )
}

/** Fixture-difficulty pill: 1 = easiest, 5 = hardest. */
function FdrPill({ d }: { d: number }) {
  const cls =
    d <= 2 ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300'
    : d === 3 ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
    : 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${cls}`} title={`Fixture difficulty ${d} of 5`}>
      {d}
    </span>
  )
}

function PickRow({
  p, teams, fixtures, gw, right,
}: {
  p: FplPlayer
  teams: Bootstrap['teams']
  fixtures: Fixture[]
  gw: number
  right: React.ReactNode
}) {
  const f = nextFixture(fixtures, p.team, gw)
  return (
    <li className="flex items-center justify-between gap-2 py-2 border-b border-slate-100 dark:border-white/10 last:border-0">
      <span className="min-w-0">
        <span className="font-semibold text-sm block truncate">{p.web_name}</span>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {teamName(teams, p.team)} · {posName(p.element_type)} · £{price(p).toFixed(1)}m
          {f && (
            <> · {teamName(teams, f.opponentId)} ({f.home ? 'H' : 'A'})</>
          )}
          {' · '}EP {p.ep_next ?? '—'} · Form {p.form} · {p.selected_by_percent}% owned
        </span>
      </span>
      <span className="text-sm font-semibold whitespace-nowrap text-right">{right}</span>
    </li>
  )
}

export default function CheatSheet({ data, fixtures, updatedAt }: { data: Bootstrap; fixtures: Fixture[]; updatedAt: Date | null }) {
  const current = data.events.find((e) => e.is_current)
  const next = data.events.find((e) => e.is_next) ?? current
  const gw = next?.id ?? 14

  const ranked = useMemo(
    () => [...data.elements].sort((a, b) => captainScore(b, fixtures, gw) - captainScore(a, fixtures, gw)),
    [data, fixtures, gw],
  )
  const captain = ranked[0]
  const vice = ranked[1]

  const bestByPos = (type: number) =>
    [...data.elements].filter((p) => p.element_type === type).sort(sortByEp).slice(0, 5)
  const [posTab, setPosTab] = useState(3)

  // Template XI — highest expected points, 4-4-2, cheapest wins ties.
  const templateXI = useMemo(() => {
    const xi: FplPlayer[] = []
    const teamCount = new Map<number, number>()
    for (const [type, n] of [[1, 1], [2, 4], [3, 4], [4, 2]] as const) {
      const candidates = [...data.elements].filter((p) => p.element_type === type).sort(sortByEp)
      let taken = 0
      for (const p of candidates) {
        if (taken >= n) break
        if ((teamCount.get(p.team) ?? 0) >= 3) continue
        xi.push(p)
        teamCount.set(p.team, (teamCount.get(p.team) ?? 0) + 1)
        taken++
      }
    }
    return xi
  }, [data])
  const xiCost = templateXI.reduce((s, p) => s + p.now_cost, 0) / 10
  const xiEp = templateXI.reduce((s, p) => s + (parseFloat(p.ep_next ?? '0') || 0), 0)

  const mostIn = useMemo(() => [...data.elements].sort((a, b) => b.transfers_in_event - a.transfers_in_event).slice(0, 8), [data])
  const mostOut = useMemo(() => [...data.elements].sort((a, b) => b.transfers_out_event - a.transfers_out_event).slice(0, 8), [data])
  const risers = useMemo(
    () => [...data.elements].filter((p) => p.cost_change_event > 0).sort((a, b) => b.cost_change_event - a.cost_change_event).slice(0, 8),
    [data],
  )
  const fallers = useMemo(
    () => [...data.elements].filter((p) => p.cost_change_event < 0).sort((a, b) => a.cost_change_event - b.cost_change_event).slice(0, 8),
    [data],
  )
  const differentials = useMemo(
    () =>
      [...data.elements]
        .filter((p) => parseFloat(p.selected_by_percent) < 10 && parseFloat(p.form) >= 5)
        .sort((a, b) => (parseFloat(b.ep_next ?? '0') || 0) - (parseFloat(a.ep_next ?? '0') || 0))
        .slice(0, 8),
    [data],
  )
  const valuePicks = useMemo(
    () => [...data.elements].sort((a, b) => b.total_points / price(b) - a.total_points / price(a)).slice(0, 8),
    [data],
  )
  const formTop = useMemo(() => [...data.elements].sort((a, b) => parseFloat(b.form) - parseFloat(a.form)).slice(0, 10), [data])
  const flagged = useMemo(
    () => data.elements.filter((p) => p.status !== 'a').sort((a, b) => parseFloat(b.selected_by_percent) - parseFloat(a.selected_by_percent)).slice(0, 10),
    [data],
  )
  const gwFixtures = fixtures.filter((f) => f.event === gw).sort((a, b) => (a.kickoff_time ?? '').localeCompare(b.kickoff_time ?? ''))
  const ticker = useMemo(
    () =>
      data.teams
        .map((t) => {
          const next5 = next5Fixtures(fixtures, t.id, gw)
          return { t, next5, total: next5.reduce((s, x) => s + x.difficulty, 0) }
        })
        .sort((a, b) => a.total - b.total),
    [data, fixtures, gw],
  )

  const updatedLabel = updatedAt
    ? updatedAt.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })
    : null

  return (
    <div className="space-y-4">
      <Card title={`Captain pick No. 1 — Gameweek ${gw}`}>
        <p className="text-sm">
          <strong className="text-lg">{captain.web_name}</strong> ({teamName(data.teams, captain.team)})
          {' · '}
          {(() => { const f = nextFixture(fixtures, captain.team, gw); return f ? <><FdrPill d={f.difficulty} /> {teamName(data.teams, f.opponentId)} ({f.home ? 'H' : 'A'})</> : 'No fixture' })()}
          {' · '}£{price(captain).toFixed(1)}m · {posName(captain.element_type)} · {captain.selected_by_percent}% owned · {captain.goals_scored}G · {captain.assists}A
          {' · '}EP {captain.ep_next ?? '—'} · Form {captain.form}
        </p>
        <p className="text-sm mt-1">
          Vice-captain: <strong>{vice.web_name}</strong> ({teamName(data.teams, vice.team)}) — EP {vice.ep_next ?? '—'}.
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
          Captain picks are ranked by a transparent score — it is a guide, not a guarantee.
        </p>
      </Card>

      <div className="grid grid-cols-3 gap-3">
        <div className="card !p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Best diff.</p>
          <p className="font-bold text-sm mt-1 truncate">{differentials[0]?.web_name ?? '—'}</p>
          <p className="text-xs text-slate-500">{differentials[0] ? `${differentials[0].selected_by_percent}% owned · EP ${differentials[0].ep_next ?? '—'}` : ''}</p>
        </div>
        <div className="card !p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Most bought</p>
          <p className="font-bold text-sm mt-1 truncate">{mostIn[0]?.web_name ?? '—'}</p>
          <p className="text-xs text-slate-500">{mostIn[0] ? `+${mostIn[0].transfers_in_event.toLocaleString()}` : ''}</p>
        </div>
        <div className="card !p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Template XI</p>
          <p className="font-bold text-sm mt-1">£{xiCost.toFixed(1)}m</p>
          <p className="text-xs text-slate-500">EP {xiEp.toFixed(1)} total</p>
        </div>
      </div>

      <Card title="Captain ranking" sub="Blends expected points, form, fixture difficulty and ICT. Higher is better — the score is shown so you can see how close it is.">
        <ol>
          {ranked.slice(0, 5).map((p, i) => (
            <li key={p.id} className="flex items-center gap-2 py-2 border-b border-slate-100 dark:border-white/10 last:border-0">
              <span className="w-6 shrink-0 text-center font-bold text-navy dark:text-white">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="font-semibold text-sm block truncate">{p.web_name}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {teamName(data.teams, p.team)} · {posName(p.element_type)} · £{price(p).toFixed(1)}m · {p.selected_by_percent}% owned
                  {(() => { const f = nextFixture(fixtures, p.team, gw); return f ? <> · {teamName(data.teams, f.opponentId)} ({f.home ? 'H' : 'A'})</> : null })()}
                </span>
              </span>
              <span className="text-sm font-bold whitespace-nowrap">Score {captainScore(p, fixtures, gw).toFixed(1)}</span>
              <span className="text-xs text-slate-500 whitespace-nowrap">Form {p.form} · {p.total_points} pts</span>
            </li>
          ))}
        </ol>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
          Score = EP×10 + Form×2 + fixture ease×3 + ICT÷10, from official FPL data only. Fixture ease is 6 minus the next fixture&apos;s difficulty (1–5).
        </p>
      </Card>

      <Card title={`Gameweek ${gw} fixtures`} sub="Kick-offs in UK time. Pill is that team's fixture difficulty (1 = easiest, 5 = hardest).">
        <ul className="text-sm space-y-1.5">
          {gwFixtures.length === 0 && <li className="text-slate-500">Fixtures not published yet for this gameweek.</li>}
          {gwFixtures.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-slate-500 shrink-0 w-28">
                {f.kickoff_time ? new Date(f.kickoff_time).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : ''}
              </span>
              <span className="min-w-0 flex-1 break-words">
                <FdrPill d={f.team_h_difficulty} /> {teamName(data.teams, f.team_h)} v {teamName(data.teams, f.team_a)} <FdrPill d={f.team_a_difficulty} />
              </span>
              <span className="text-slate-500 shrink-0">
                {f.finished && f.team_h_score !== null ? `${f.team_h_score}–${f.team_a_score}` : ''}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Best picks by position" sub="Ranked by expected points for this gameweek. Tap a position.">
        <div className="flex gap-1 mb-2" role="tablist">
          {([1, 2, 3, 4] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={posTab === t}
              onClick={() => setPosTab(t)}
              className={`flex-1 rounded-full py-1.5 text-sm font-semibold ${posTab === t ? 'bg-navy text-white dark:bg-lime dark:text-navy' : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300'}`}
            >
              {posName(t)}s
            </button>
          ))}
        </div>
        <ul>
          {bestByPos(posTab).map((p) => (
            <PickRow key={p.id} p={p} teams={data.teams} fixtures={fixtures} gw={gw} right={<>EP {p.ep_next ?? '—'}</>} />
          ))}
        </ul>
      </Card>

      <Card title="Template XI — highest expected points" sub={`Formation 4-4-2 · Costs £${xiCost.toFixed(1)}m · Combined EP ${xiEp.toFixed(1)}`}>
        <ul>
          {templateXI.map((p) => (
            <PickRow key={p.id} p={p} teams={data.teams} fixtures={fixtures} gw={gw} right={<>EP {p.ep_next ?? '—'}</>} />
          ))}
        </ul>
      </Card>

      <Card title="Transfer market" sub="What managers are actually doing this gameweek.">
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-1">Most transferred in</h3>
            <ul>{mostIn.map((p) => <PickRow key={p.id} p={p} teams={data.teams} fixtures={fixtures} gw={gw} right={<>+{p.transfers_in_event.toLocaleString()}</>} />)}</ul>
          </div>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-1">Most transferred out</h3>
            <ul>{mostOut.map((p) => <PickRow key={p.id} p={p} teams={data.teams} fixtures={fixtures} gw={gw} right={<>−{p.transfers_out_event.toLocaleString()}</>} />)}</ul>
          </div>
        </div>
      </Card>

      <Card title="Price changes this gameweek" sub="Players whose price has already moved since the last deadline.">
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-1">▲ Risers</h3>
            <ul>{risers.map((p) => <PickRow key={p.id} p={p} teams={data.teams} fixtures={fixtures} gw={gw} right={<>▲ £{(p.cost_change_event / 10).toFixed(1)}m</>} />)}</ul>
          </div>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-1">▼ Fallers</h3>
            <ul>{fallers.map((p) => <PickRow key={p.id} p={p} teams={data.teams} fixtures={fixtures} gw={gw} right={<>▼ £{(Math.abs(p.cost_change_event) / 10).toFixed(1)}m</>} />)}</ul>
          </div>
        </div>
      </Card>

      <Card title="Differentials & value" sub="Low-owned players who can move your rank, and the best points-per-pound picks.">
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-1">Differentials (&lt;10% owned)</h3>
            <ul>{differentials.map((p) => <PickRow key={p.id} p={p} teams={data.teams} fixtures={fixtures} gw={gw} right={<>{p.selected_by_percent}% · EP {p.ep_next ?? '—'}</>} />)}</ul>
          </div>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-1">Best value (pts per £m)</h3>
            <ul>{valuePicks.map((p) => <PickRow key={p.id} p={p} teams={data.teams} fixtures={fixtures} gw={gw} right={<>{(p.total_points / price(p)).toFixed(1)} pts/£m</>} />)}</ul>
          </div>
        </div>
      </Card>

      <Card title="Form table — top 10 overall" sub="Form is points per game over the last 30 days, as published by FPL.">
        <ol>
          {formTop.map((p, i) => (
            <li key={p.id} className="flex items-center gap-2 py-2 border-b border-slate-100 dark:border-white/10 last:border-0">
              <span className="w-6 shrink-0 text-center font-bold text-navy dark:text-white">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="font-semibold text-sm block truncate">{p.web_name}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {teamName(data.teams, p.team)} · {posName(p.element_type)} · £{price(p).toFixed(1)}m · {p.selected_by_percent}% owned
                  {(() => { const f = nextFixture(fixtures, p.team, gw); return f ? <> · {teamName(data.teams, f.opponentId)} ({f.home ? 'H' : 'A'})</> : null })()}
                </span>
              </span>
              <span className="text-sm font-bold whitespace-nowrap">Form {p.form}</span>
              <span className="text-xs text-slate-500 whitespace-nowrap">{p.total_points} pts</span>
            </li>
          ))}
        </ol>
      </Card>

      <Card title="Availability watch" sub="Popular players who are not fully available — check before you transfer or captain them.">
        {flagged.length === 0 ? (
          <p className="text-sm text-slate-500">No high-scoring players currently flagged injured, suspended or doubtful.</p>
        ) : (
          <ul>
            {flagged.map((p) => (
              <li key={p.id} className="py-2 border-b border-slate-100 dark:border-white/10 last:border-0">
                <span className="font-semibold text-sm block">{p.web_name}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {teamName(data.teams, p.team)} · {posName(p.element_type)} · {p.selected_by_percent}% owned ·{' '}
                  {p.status === 's' ? 'Suspended — out · 0%' : p.status === 'd' ? `Doubtful · ${p.chance_of_playing_next_round ?? p.chance_of_playing_this_round ?? '?'}%` : 'Injured — out · 0%'}
                  {p.news ? ` — ${p.news}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Fixture difficulty ticker — next 5" sub="Easiest runs first. Total is the sum of the next five difficulties — lower is a better run.">
        <ul className="space-y-2">
          {ticker.map(({ t, next5, total }) => (
            <li key={t.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <span className="font-semibold w-32 shrink-0 break-words">{t.name}</span>
              <span className="font-bold shrink-0">{total}</span>
              <span className="flex flex-wrap gap-1 min-w-0">
                {next5.map((x, i) => (
                  <span key={i} className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-white/10 px-2 py-0.5 text-xs whitespace-nowrap">
                    {teamName(data.teams, x.opponentId)} ({x.home ? 'H' : 'A'}) <FdrPill d={x.difficulty} />
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        {updatedLabel ? `Updated ${updatedLabel} · ` : ''}Source: Official FPL API
        {data.total_players ? ` · ${data.total_players.toLocaleString('en-GB')} managers playing` : ''}
        {current ? ` · Current gameweek: GW${current.id}.` : ''}
      </p>
    </div>
  )
}
