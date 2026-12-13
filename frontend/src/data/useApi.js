import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api.js'

export function useApi(path) {
  const [state, setState] = useState({ path: null, data: null, error: null })

  useEffect(() => {
    if (!path) return undefined
    let active = true
    api(path)
      .then((data) => active && setState({ path, data, error: null }))
      .catch((error) => active && setState({ path, data: null, error }))
    return () => { active = false }
  }, [path])

  const reload = useCallback(async () => {
    try {
      setState({ path, data: await api(path), error: null })
    } catch (error) {
      setState({ path, data: null, error })
    }
  }, [path])

  if (!path) return { loading: false, data: null, error: null, reload }
  if (state.path !== path) return { loading: true, data: null, error: null, reload }
  return { loading: false, data: state.data, error: state.error, reload }
}
