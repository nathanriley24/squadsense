import { useMemo } from 'react'
import type { Bootstrap, Fixture } from '../lib/fpl'
import { next5Difficulty, posName, price, teamName } from '../lib/fpl'

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <h2 className="text-base font-bold text-navy dark:text-white mb-3">{title}</h2>
      {children}
    </section>
  )
}

function PlayerRow({ p, teams, note }: { p: Bootstrap['elements'][number]; teams: Bootstrap['teams']; note?: string }) {
  return (
    <li className="flex items-center justify-between gap-2 py-2 border-b border-slate-100 dark:border-white/10 last:border-0">
      <span className="min-w-0">
        <span className="font-semibold text-sm block truncate">{p.web_name}</span>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {teamName(teams, p.team)} · {posName(p.element_type)} · £{price(p).toFixed(1)}m
        </span>
      </span>
      <span className="text-sm font-semibold whitespace-nowrap">{note ?? `${p.total_points} pts`}</span>
    </li>
  )
}

export default function CheatSheet({ data, fixtures }: { data: Bootstrap; fixtures: Fixture[] }) {
  const current = data.events.find((e) => e.is_current)
  const next = data.events.find((e) => e.is_next) ?? current
  const gw = next?.id ?? 14

  const byForm = useMemo(() => [...data.elements].sort((a, b) => parseFloat(b.form) - parseFloat(a.form)), [data])
  const captain = byForm[0]
  const vice = byForm[1]
  const bestByPos = (type: number) =>
    [...data.elements].filter((p) => p.element_type === type).sort((a, b) => parseFloat(b.form) - parseFloat(a.form)).slice(0, 3)
  const risers = useMemo(() => [...data.elements].sort((a, b) => b.transfers_in_event - a.transfers_in_event).slice(0, 5), [data])
  const fallers = useMemo(() => [...data.elements].sort((a, b) => b.transfers_out_event - a.transfers_out_event).slice(0, 5), [data])
  const differentials = useMemo(
    () => [...data.elements].filter((p) => parseFloat(p.selected_by_percent) < 5 && parseFloat(p.form) >= 5).sort((a, b) => parseFloat(b.form) - parseFloat(a.form)).slice(0, 5),
    [data],
  )
  const value = useMemo(
    () => [...data.elements].filter((p) => p.now_cost <= 60).sort((a, b) => parseFloat(b.form) - parseFloat(a.form)).slice(0, 5),
    [data],
  )
  const flagged = useMemo(
    () => data.elements.filter((p) => p.status !== 'a' && p.total_points > 30).sort((a, b) => b.total_points - a.total_points).slice(0, 5),
    [data],
  )
  const gwFixtures = fixtures.filter((f) => f.event === gw)
  const easiest = useMemo(
    () =>
      data.teams
        .map((t) => ({ t, d: next5Difficulty(fixtures, t.id, gw) ?? 5 }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 5),
    [data, fixtures, gw],
  )

  return (
    <div className="space-y-4">
      <Card title={`Captain pick — Gameweek ${gw}`}>
        <p className="text-sm">
          <strong className="text-lg">{captain.web_name}</strong> ({teamName(data.teams, captain.team)}) — form {captain.form}, expected points {captain.ep_next ?? '—'}.
          Vice-captain: <strong>{vice.web_name}</strong> (form {vice.form}).
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
          Captain picks are ranked by current form and expected points from the live FPL data — not a tip, just what the numbers say.
        </p>
      </Card>

      <div className="grid md:grid-cols-2 gap-4">
        <Card title="Best picks by position">
          {([1, 2, 3, 4] as const).map((t) => (
            <div key={t} className="mb-3 last:mb-0">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">{posName(t)}s</h3>
              <ul>
                {bestByPos(t).map((p) => (
                  <PlayerRow key={p.id} p={p} teams={data.teams} note={`Form ${p.form}`} />
                ))}
              </ul>
            </div>
          ))}
        </Card>

        <div className="space-y-4">
          <Card title={`Gameweek ${gw} fixtures`}>
            <ul className="text-sm space-y-1.5">
              {gwFixtures.length === 0 && <li className="text-slate-500">Fixtures not published yet for this gameweek.</li>}
              {gwFixtures.map((f) => (
                <li key={f.id} className="flex justify-between">
                  <span>{teamName(data.teams, f.team_h)} v {teamName(data.teams, f.team_a)}</span>
                  <span className="text-slate-500">
                    {f.finished && f.team_h_score !== null ? `${f.team_h_score}–${f.team_a_score}` : f.kickoff_time ? new Date(f.kickoff_time).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : ''}
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Easiest next 5 fixtures">
            <ul className="text-sm space-y-1.5">
              {easiest.map(({ t, d }) => (
                <li key={t.id} className="flex justify-between">
                  <span>{t.name}</span>
                  <span className="font-semibold">{d.toFixed(1)} / 5 difficulty</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Card title="Most transferred in">
          <ul>{risers.map((p) => <PlayerRow key={p.id} p={p} teams={data.teams} note={`+${p.transfers_in_event.toLocaleString()}`} />)}</ul>
        </Card>
        <Card title="Most transferred out">
          <ul>{fallers.map((p) => <PlayerRow key={p.id} p={p} teams={data.teams} note={`−${p.transfers_out_event.toLocaleString()}`} />)}</ul>
        </Card>
        <Card title="Differentials (under 5% owned, in form)">
          <ul>{differentials.map((p) => <PlayerRow key={p.id} p={p} teams={data.teams} note={`${p.selected_by_percent}% owned`} />)}</ul>
        </Card>
        <Card title="Value picks (£6.0m or under)">
          <ul>{value.map((p) => <PlayerRow key={p.id} p={p} teams={data.teams} note={`£${price(p).toFixed(1)}m · Form ${p.form}`} />)}</ul>
        </Card>
      </div>

      <Card title="Availability watch">
        {flagged.length === 0 ? (
          <p className="text-sm text-slate-500">No high-scoring players currently flagged injured, suspended or doubtful.</p>
        ) : (
          <ul>
            {flagged.map((p) => (
              <PlayerRow key={p.id} p={p} teams={data.teams} note={p.news || p.status} />
            ))}
          </ul>
        )}
        <p className="text-xs text-slate-500 mt-2">Current gameweek: GW{current?.id ?? '—'}. All data live from the official FPL API.</p>
      </Card>
    </div>
  )
}
