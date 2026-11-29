// Vercel only: forwards the site's /api/... calls to the backend, like Vite's dev proxy does locally
// and nginx does in the Docker setup. vercel.json sends every /api/<path> here as ?__path=<path>.
//
// Set BACKEND_URL in the Vercel project's Environment Variables to change where it points.
// ngrok's free plan answers browsers with a "You are about to visit" page instead of the API (images
// included) unless the ngrok-skip-browser-warning header is sent, so it is added to every request.

export const config = { runtime: 'edge' }

const BACKEND_URL = (process.env.BACKEND_URL || 'https://entangled-latticed-stump.ngrok-free.dev').replace(/\/+$/, '')

// Not passed on: they describe the hop to Vercel, not the one to the backend.
const DROP_REQUEST = ['host', 'connection', 'content-length', 'x-forwarded-host', 'x-vercel-id']
// The body arrives already decoded, so the original encoding and length no longer apply.
const DROP_RESPONSE = ['content-encoding', 'content-length', 'transfer-encoding', 'connection']

export default async function handler(request: Request): Promise<Response> {
  const incoming = new URL(request.url)
  const path = (incoming.searchParams.get('__path') ?? '').replace(/^\/+/, '')
  incoming.searchParams.delete('__path')
  // Vercel also copies the rewrite's :path match into the query as ?path=..., which the API doesn't use.
  incoming.searchParams.delete('path')
  const search = incoming.searchParams.toString()
  const target = `${BACKEND_URL}/${path}${search ? `?${search}` : ''}`

  const headers = new Headers(request.headers)
  for (const name of DROP_REQUEST) headers.delete(name)
  headers.set('ngrok-skip-browser-warning', 'true')

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD'
  let response: Response
  try {
    response = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      redirect: 'manual',
      // Needed to stream a request body (photo uploads) through fetch.
      ...(hasBody ? { duplex: 'half' } : {}),
    } as RequestInit)
  } catch {
    return Response.json({ detail: 'The store server is not reachable right now. Please try again shortly.' }, { status: 502 })
  }

  const out = new Headers(response.headers)
  for (const name of DROP_RESPONSE) out.delete(name)
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: out })
}
