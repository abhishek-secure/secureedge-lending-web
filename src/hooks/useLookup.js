import { useEffect, useState } from 'react'

/**
 * Debounced lookup of a code (pincode, IFSC…) once it looks complete.
 * Returns {data, error, loading}; all empty while the code is incomplete.
 */
export function useLookup(code, isComplete, loader, delay = 350) {
  const [state, setState] = useState({ data: null, error: null, loading: false })

  useEffect(() => {
    if (!isComplete(code)) {
      setState({ data: null, error: null, loading: false })
      return undefined
    }
    let active = true
    setState({ data: null, error: null, loading: true })
    const t = setTimeout(() => {
      loader(code)
        .then((data) => active && setState({ data, error: null, loading: false }))
        .catch((error) => active && setState({ data: null, error, loading: false }))
    }, delay)
    return () => { active = false; clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code])

  return state
}
