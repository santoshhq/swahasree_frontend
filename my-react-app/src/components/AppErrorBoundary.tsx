import { Component, type ErrorInfo, type ReactNode } from 'react'

// A page that fails to download (after a new deploy, or after Vite restarts or re-bundles in
// development) is fixed by loading the site again. Reload once on our own; the flag stops a loop
// if the reload doesn't help.
const RELOAD_FLAG = 'swahasree:reloaded-after-chunk-error'

function isChunkLoadError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Unable to preload CSS/i.test(message)
}

function reloadOnceForChunkError(): boolean {
  if (sessionStorage.getItem(RELOAD_FLAG)) return false
  sessionStorage.setItem(RELOAD_FLAG, '1')
  window.location.reload()
  return true
}

// The site loaded fine, so a later chunk error may reload once again.
window.addEventListener('load', () => window.setTimeout(() => sessionStorage.removeItem(RELOAD_FLAG), 10_000))

// Vite reports a failed preload of a lazy page here (production builds).
window.addEventListener('vite:preloadError', (event) => {
  if (reloadOnceForChunkError()) event.preventDefault()
})

/**
 * Catches any error while showing the page, so the site shows a short message with a Reload
 * button instead of a blank white screen.
 */
export class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Page crashed', error, info.componentStack)
    if (isChunkLoadError(error)) reloadOnceForChunkError()
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" style={{ display: 'grid', placeItems: 'center', minHeight: '100vh', padding: 24, textAlign: 'center', fontFamily: 'Inter, system-ui, sans-serif' }}>
        <div style={{ maxWidth: 360 }}>
          <h1 style={{ margin: '0 0 8px', fontSize: '1.375rem', color: '#1a1a1a' }}>Something went wrong</h1>
          <p style={{ margin: '0 0 20px', color: '#6b6b6b', lineHeight: 1.5 }}>
            This page couldn't load. Reloading usually fixes it.
          </p>
          <button type="button" onClick={() => window.location.reload()}
            style={{ minHeight: 48, padding: '0 28px', border: 0, borderRadius: 10, background: '#da0203', color: '#fff', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}>
            Reload page
          </button>
        </div>
      </div>
    )
  }
}
