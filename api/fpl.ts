// Vercel serverless proxy for the official FPL API.
// The browser calls /api/fpl?path=bootstrap-static/ etc. and this function
// forwards the request to fantasy.premierleague.com, so the site never hits
// CORS. A single file at api/fpl.ts (not a dynamic [...path] route) is used
// deliberately: Vercel's build did not pick up the dynamic route file.
// No API key is needed — the FPL API is public and unauthenticated.

export const config = { runtime: 'edge' }

const BASE = 'https://fantasy.premierleague.com/api/'

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url)
  const path =
    url.searchParams.get('path') ?? url.pathname.replace(/^\/api\/fpl\/?/, '')
  const target = `${BASE}${path}${url.searchParams.get('path') ? '' : url.search}`
  try {
    const res = await fetch(target, { headers: { 'User-Agent': 'SquadSense/1.0' } })
    const body = await res.text()
    return new Response(body, {
      status: res.status,
      headers: {
        'content-type': res.headers.get('content-type') ?? 'application/json',
        'cache-control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    })
  } catch (e) {
    return new Response(JSON.stringify({ error: 'FPL API unreachable', detail: String(e) }), {
      status: 502,
      headers: { 'content-type': 'application/json' },
    })
  }
}
