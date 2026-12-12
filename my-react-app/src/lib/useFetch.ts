import { useEffect, useState } from 'react'

type FetchState<T> = { data: T | null; error: Error | null; loading: boolean }

/**
 * Load data when `key` changes. The previous request is aborted, so a slow old response
 * can never overwrite a newer one (e.g. while typing a search or switching pages).
 */
export function useFetch<T>(loader: (signal: AbortSignal) => Promise<T>, key: string): FetchState<T> & { reload: () => void } {
  const [state, setState] = useState<FetchState<T> & { key: string }>({ data: null, error: null, loading: true, key })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setState((s) => ({ ...s, loading: true, error: null, key }))
    loader(controller.signal)
      .then((data) => setState({ data, error: null, loading: false, key }))
      .catch((error: Error) => {
        if (error.name !== 'AbortError') setState({ data: null, error, loading: false, key })
      })
    return () => controller.abort()
    // `loader` is a new function on every render; `key` says when the request really changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt])

  // An error belongs to the request that failed. In the render right after the key changes (e.g. a
  // new sign-in token) the old one must not show: a page would take a 401 from before signing in
  // as "this new session expired" and sign the customer straight out again.
  const error = state.key === key ? state.error : null
  return { data: state.data, error, loading: state.key === key ? state.loading : true, reload: () => setAttempt((n) => n + 1) }
}
