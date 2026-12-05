# SquadSense: FPL — hosted version

The real, shareable SquadSense site. Visitors can use the cheat sheet without an
account, create a free account, save their My Team, and join the mailing list.
Built with Vite + React + TypeScript + Tailwind, deployed on Vercel, with
accounts and saved teams in Supabase.

**Branding:** SquadSense: FPL. Deep navy `#001333`, lime `#9BE815`, pitch
greens. Clean, Apple-simple look: borderless soft-shadow cards, 20px corners,
segmented tabs.

**What is inside**

- **Cheat Sheet** — Gameweek 14 (deadline Sat 5 Dec 2026, 11:00 Europe/London)
  with a live countdown, captain picks, best picks by position, fixtures, most
  transferred in/out, price risers/fallers, differentials/value picks, an
  availability watch and fixture difficulty. All live from the official FPL API.
- **My Team** — your squad on a pitch: starting 11 plus a bench of 4. Tap a
  player to make them captain/vice-captain, sub them on/off, swap them, transfer
  them out or remove them. Auto-pick best XI, bank, free transfers (0–5) and
  chips (Wildcard, Free Hit, Bench Boost, Triple Captain), plus transfer
  suggestions. Players definitely out (injured/suspended/0% chance) show red;
  doubtful players (e.g. 75% chance) show amber. If you load a team in Live
  and have no saved team, My Team auto-fills from it.
- **Live** — enter a team ID or paste a full FPL link; the `/entry/<id>` part
  is pulled out automatically. Live points, rank, pitch, bench, best possible
  lineup and leagues.
- **Accounts** — sign-up/sign-in with Supabase. An account is required before
  saving a My Team. Mailing-list and data-sharing opt-ins are both unticked by
  default, with a privacy notice and unsubscribe / delete-account controls.
- **FPL data** — live from `fantasy.premierleague.com/api/` via `api/fpl.ts`,
  a Vercel serverless proxy (the browser cannot call the FPL API directly
  because of CORS). No player data is invented; if the API is down the site
  shows a loading/error state.

**Known limitations in this scaffold**

- The league table in the Live tab is a placeholder — wire it to
  `/api/fpl/leagues-classic/<league-id>/standings/` next.
- FPL sell-on fees are not modelled in transfer suggestions.
- Free transfers on the Live tab are an estimate from public history — the
  public FPL API does not publish the exact count.
- The picker in My Team does not yet enforce the 3-players-per-club rule or
  the exact 2 GK / 5 DEF / 5 MID / 3 FWD split while picking.

---

## How to put it live (plain English)

You need three free accounts, plus a domain if you want your own web address.
Nothing here costs money to start.

### 1. Put the code on GitHub

1. Go to [github.com](https://github.com) and create a free account (if you
   do not have one), then create a new repository called `squadsense`.
2. Upload this whole `squadsense-hosted` folder into that repository
   (GitHub's "uploading an existing file" button works fine — you do not need
   to use the command line).

### 2. Create a Supabase project (accounts + saved teams)

1. Go to [supabase.com](https://supabase.com) and create a free account,
   then create a new project. Pick a strong database password and save it
   somewhere safe.
2. In the project, go to **SQL Editor → New query**, paste in the whole
   contents of `supabase/schema.sql` from this folder, and press **Run**.
   This creates the `profiles` and `my_teams` tables, locked down so a user
   can only ever see their own team.
3. Go to **Project Settings → API** and copy two values:
   - **Project URL** → this is `VITE_SUPABASE_URL`
   - **anon public key** → this is `VITE_SUPABASE_ANON_KEY`
4. In **Authentication → Sign In / Providers**, make sure **Email** is on.

### 3. Deploy on Vercel

1. Go to [vercel.com](https://vercel.com) and create a free account, then
   **Add New → Project** and pick your `squadsense` GitHub repository.
2. Vercel should detect Vite automatically. Before you press Deploy, open
   **Environment Variables** and add:
   - `VITE_SUPABASE_URL` = your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = your Supabase anon public key
3. Press **Deploy**. Vercel gives you a public link, e.g.
   `squadsense.vercel.app`. Anyone with that link can open the site, and
   each visitor gets a fresh start — nobody can see your team.

### 4. Add your own domain (optional, later)

Buy a domain such as `squadsense.co.uk` (about £10–15 a year from a
registrar like Namecheap or GoDaddy), then in Vercel go to
**Project → Settings → Domains** and add it. Vercel tells you the two small
settings to change at your registrar.

### 5. Before you collect emails

You need a proper privacy policy and terms page before the mailing list goes
live, and you need legal advice before sharing identifiable data with anyone
— the site only ever shares it with separate, explicit consent for a specific
purpose, and users can withdraw it or delete their account at any time.

---

## Running it on your own computer

```bash
npm install
cp .env.example .env.local   # then fill in your Supabase values
npm run dev                  # open http://localhost:5173
npm run build                # checks the whole project builds
```

## Files

- `src/App.tsx` — header, countdown, segmented tabs, account area
- `src/components/CheatSheet.tsx`, `MyTeam.tsx`, `Live.tsx`, `AuthModal.tsx`
- `src/lib/fpl.ts` — FPL API calls and availability logic
- `src/lib/supabase.ts` — Supabase client and save/load helpers
- `api/fpl.ts` — Vercel serverless proxy for the official FPL API
- `supabase/schema.sql` — database tables and security rules
- `public/logo-shield.png`, `public/logo-wordmark.png` — your SquadSense logos
- `vercel.json`, `.env.example`
