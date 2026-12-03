import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'

// Le dados da API: devolve { loading, data, error }
export function useApi(path) {
  const [state, setState] = useState({ path: null, data: null, error: null })

  useEffect(() => {
    let active = true
    api(path)
      .then((data) => active && setState({ path, data, error: null }))
      .catch((error) => active && setState({ path, data: null, error }))
    return () => { active = false }
  }, [path])

  // enquanto não chega a resposta do caminho atual, está a carregar
  if (state.path !== path) return { loading: true, data: null, error: null }
  return { loading: false, data: state.data, error: state.error }
}