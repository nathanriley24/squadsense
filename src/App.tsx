import { useCallback, useEffect, useMemo, useState } from 'react'
import CheatSheet from './components/CheatSheet'
import MyTeam, { type LiveTeamData } from './components/MyTeam'
import Live from './components/Live'
import AuthModal from './components/AuthModal'
import { getBootstrap, getFixtures, type Bootstrap, type Fixture } from './lib/fpl'
import { supabase, supabaseConfigured } from './lib/supabase'

type Tab = 'cheat' | 'myteam' | 'live'

function useCountdown(target: string | null) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  if (!target) return '—'
  const diff = Math.max(0, new Date(target).getTime() - now)
  const d = Math.floor(diff / 86400000)
  const h = Math.floor((diff % 86400000) / 3600000)
  const m = Math.floor((diff % 3600000) / 60000)
  const s = Math.floor((diff % 60000) / 1000)
  return `${d}d ${h}h ${m}m ${s}s`
}

export default function App() {
  const [tab, setTab] = useState<Tab>('cheat')
  const [data, setData] = useState<Bootstrap | null>(null)
  const [fixtures, setFixtures] = useState<Fixture[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [liveTeam, setLiveTeam] = useState<LiveTeamData | null>(null)
  const [authOpen, setAuthOpen] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [userEmail, setUserEmail] = useState('')
  const [accountMsg, setAccountMsg] = useState('')
  const [dark, setDark] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    try {
      const boot = await getBootstrap()
      setData(boot)
      // All fixtures, not just next gameweek: the cheat sheet's next-5
      // fixture ticker and the Live tab's fixtures both need the full list.
      const fx = await getFixtures()
      setFixtures(fx)
      setUpdatedAt(new Date())
      setError('')
    } catch (e) {
      setError(`Could not load live FPL data: ${String(e)}. Check your connection and try again.`)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  useEffect(() => {
    if (!supabase) return
    void supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) { setUserId(session.user.id); setUserEmail(session.user.email ?? '') }
    })
  }, [])

  const nextEvent = data?.events.find((e) => e.is_next)
  const countdown = useCountdown(nextEvent?.deadline_time ?? '2026-12-05T11:00:00Z')
  const deadlineLabel = useMemo(() => {
    if (!nextEvent) return 'Sat 5 Dec 2026, 11:00 Europe/London'
    return new Date(nextEvent.deadline_time).toLocaleString('en-GB', {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London',
    })
  }, [nextEvent])

  async function unsubscribe() {
    if (!supabase || !userId) return
    await supabase.from('profiles').update({ mailing_list_opt_in: false }).eq('id', userId)
    setAccountMsg('You have been unsubscribed from the mailing list.')
  }

  async function deleteAccount() {
    if (!supabase || !userId) return
    if (!window.confirm('Delete your account and all your data? This cannot be undone.')) return
    await supabase.from('my_teams').delete().eq('user_id', userId)
    await supabase.from('profiles').delete().eq('id', userId)
    await supabase.auth.signOut()
    setUserId(null); setUserEmail('')
    setAccountMsg('Your account and all your data have been deleted.')
  }

  return (
    <div className="min-h-screen">
      <header className="bg-navy text-white">
        <div className="h-1 bg-lime" />
        <div className="max-w-5xl mx-auto px-4 py-6">
          <div className="flex items-center justify-between gap-3">
            <img src="/logo-wordmark.png" alt="SquadSense" className="h-10 md:h-12 w-auto" />
            <div className="flex items-center gap-2">
              <button className="text-sm bg-white/10 rounded-full px-3 py-1.5" disabled={refreshing} onClick={() => void loadData(true)}>
                {refreshing ? '↻ Refreshing…' : '↻ Refresh'}
              </button>
              <button className="text-sm bg-white/10 rounded-full px-3 py-1.5" onClick={() => setDark(!dark)}>
                {dark ? '☀️ Light' : '🌙 Dark'}
              </button>
              {userId ? (
                <button className="text-sm bg-white/10 rounded-full px-3 py-1.5" onClick={() => { setTab('myteam'); setAccountMsg('') }}>
                  {userEmail || 'My account'}
                </button>
              ) : (
                <button className="text-sm bg-lime text-navy font-semibold rounded-full px-3 py-1.5" onClick={() => setAuthOpen(true)}>
                  Sign in
                </button>
              )}
            </div>
          </div>
          <p className="text-lime text-xs font-bold tracking-widest mt-5">SQUADSENSE: FPL</p>
          <h1 className="text-3xl md:text-4xl font-bold mt-1">
            Gameweek {nextEvent?.id ?? 14}
          </h1>
          <p className="text-white/70 mt-1">Fantasy Premier League · Deadline {deadlineLabel}</p>
          <p className="text-2xl md:text-3xl font-bold mt-4 tabular-nums" aria-label="Time until deadline">{countdown}</p>
          <p className="text-white/60 text-sm">
            until the deadline{data ? ` · ${data.total_players.toLocaleString('en-GB')} managers playing` : ''}
          </p>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-5">
        <div className="flex bg-slate-200 dark:bg-white/10 rounded-full p-1 mb-5" role="tablist">
          {([['cheat', 'Cheat Sheet'], ['myteam', 'My Team'], ['live', 'Live']] as [Tab, string][]).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`flex-1 rounded-full py-2 text-sm font-semibold transition ${tab === id ? 'bg-white dark:bg-navy-800 shadow' : 'text-slate-600 dark:text-slate-300'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading && (
          <div className="card text-center">
            <img src="/logo-wordmark.png" alt="SquadSense" className="h-10 mx-auto mb-3" />
            <p>Loading live FPL data…</p>
          </div>
        )}
        {error && !loading && (
          <div className="card" role="alert">
            <p className="font-semibold">Could not load the cheat sheet</p>
            <p className="text-sm text-slate-500 mt-1">{error}</p>
            <button className="btn-primary mt-3" onClick={() => window.location.reload()}>Try again</button>
          </div>
        )}

        {!loading && !error && data && (
          <>
            {tab === 'cheat' && <CheatSheet data={data} fixtures={fixtures} updatedAt={updatedAt} />}
            {tab === 'myteam' && (
              <>
                <MyTeam data={data} liveTeam={liveTeam} userId={userId} onRequireAuth={() => setAuthOpen(true)} />
                {userId && (
                  <div className="card mt-4">
                    <h2 className="font-bold">Account</h2>
                    <p className="text-sm text-slate-500">Signed in as {userEmail}. {!supabaseConfigured && 'Supabase is not configured yet — account changes are stored only once it is connected (see README).'}</p>
                    <div className="flex flex-wrap gap-2 mt-3">
                      <button className="btn-ghost" onClick={() => void unsubscribe()}>Unsubscribe from mailing list</button>
                      <button className="btn-ghost" onClick={() => void deleteAccount()}>Delete my account and all data</button>
                      <button className="btn-ghost" onClick={async () => { await supabase?.auth.signOut(); setUserId(null); setUserEmail('') }}>Sign out</button>
                    </div>
                    {accountMsg && <p className="text-sm mt-2">{accountMsg}</p>}
                  </div>
                )}
              </>
            )}
            {tab === 'live' && <Live data={data} fixtures={fixtures} onTeamLoaded={setLiveTeam} onOpenMyTeam={() => setTab('myteam')} />}
          </>
        )}
      </main>

      <footer className="max-w-5xl mx-auto px-4 pb-8 flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
        <img src="/logo-shield.png" alt="SquadSense shield" className="h-8 w-8" />
        <span>SquadSense: FPL — the FPL edition of SquadSense. Live data from the official FPL API.</span>
      </footer>

      {authOpen && (
        <AuthModal
          onClose={() => setAuthOpen(false)}
          onSignedIn={(id, email) => { setUserId(id); setUserEmail(email); setAuthOpen(false) }}
        />
      )}
    </div>
  )
}
