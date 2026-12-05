import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// Local-dev proxy for the official FPL API, implemented with Node fetch
// (which honours the environment's egress proxy) instead of Vite's
// http-proxy, which does not. In production the same path is served by
// api/fpl.ts, the Vercel serverless function.
function fplDevProxy(): Plugin {
  return {
    name: 'fpl-dev-proxy',
    configureServer(server) {
      server.middlewares.use('/api/fpl', async (req, res) => {
        const parsed = new URL(req.url ?? '/', 'http://localhost')
        const path = parsed.searchParams.get('path') ?? parsed.pathname.replace(/^\//, '')
        try {
          const upstream = await fetch(`https://fantasy.premierleague.com/api/${path}`, {
            headers: { 'User-Agent': 'SquadSense/1.0', Accept: 'application/json' },
          })
          res.statusCode = upstream.status
          res.setHeader('content-type', upstream.headers.get('content-type') ?? 'application/json')
          res.end(await upstream.text())
        } catch (e) {
          res.statusCode = 502
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ error: 'FPL API unreachable', detail: String(e) }))
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), fplDevProxy()],
})
