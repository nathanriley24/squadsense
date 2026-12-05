import { useState } from 'react'
import { supabase, supabaseConfigured } from '../lib/supabase'

const PRIVACY_NOTICE = `We use your email only to run your SquadSense account and, if you opt in, to send you our mailing list. We never share your name, email or team with anyone by default. Sharing identifiable data with anyone else needs your separate, explicit consent for that specific sharing, and you can withdraw it at any time. You can unsubscribe or delete your account and all your data at any time from the Account area.`

export default function AuthModal({ onClose, onSignedIn }: { onClose: () => void; onSignedIn: (userId: string, email: string) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mailingList, setMailingList] = useState(false)
  const [dataSharing, setDataSharing] = useState(false)
  const [mode, setMode] = useState<'signup' | 'signin'>('signup')
  const [message, setMessage] = useState('')

  async function submit() {
    if (!supabaseConfigured || !supabase) {
      setMessage('Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see README), then try again.')
      return
    }
    if (mode === 'signup') {
      const { data, error } = await supabase.auth.signUp({ email, password })
      if (error) { setMessage(error.message); return }
      const userId = data.user?.id
      if (userId) {
        await supabase.from('profiles').upsert({ id: userId, email, mailing_list_opt_in: mailingList, data_sharing_opt_in: dataSharing })
        onSignedIn(userId, email)
      } else {
        setMessage('Check your email to confirm your account, then sign in.')
      }
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) { setMessage(error.message); return }
      if (data.user) onSignedIn(data.user.id, email)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={onClose}>
      <div className="card max-w-md w-full" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-bold text-lg">{mode === 'signup' ? 'Create your free account' : 'Sign in'}</h2>
        <p className="text-sm text-slate-500 mt-1">An account is needed before you can save a My Team. The cheat sheet stays free without one.</p>
        <label className="text-sm block mt-3">Email
          <input className="input mt-1" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="text-sm block mt-3">Password
          <input className="input mt-1" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {mode === 'signup' && (
          <>
            <label className="flex items-start gap-2 text-sm mt-3">
              <input type="checkbox" checked={mailingList} onChange={(e) => setMailingList(e.target.checked)} className="mt-0.5" />
              Join the SquadSense mailing list (weekly cheat sheets and tips). Unticked by default.
            </label>
            <label className="flex items-start gap-2 text-sm mt-2">
              <input type="checkbox" checked={dataSharing} onChange={(e) => setDataSharing(e.target.checked)} className="mt-0.5" />
              Allow SquadSense to share my identifiable data (name, email, team) with named partners for the specific purpose stated at the time. Unticked by default — you can change this later.
            </label>
            <p className="text-xs text-slate-500 mt-3">{PRIVACY_NOTICE}</p>
          </>
        )}
        {message && <p className="text-sm text-red-600 mt-3">{message}</p>}
        <div className="flex gap-2 mt-4">
          <button className="btn-primary flex-1" onClick={() => void submit()}>{mode === 'signup' ? 'Create account' : 'Sign in'}</button>
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
        </div>
        <button className="text-sm text-lime-dark underline mt-3" onClick={() => setMode(mode === 'signup' ? 'signin' : 'signup')}>
          {mode === 'signup' ? 'Already have an account? Sign in' : 'No account yet? Create one'}
        </button>
      </div>
    </div>
  )
}
