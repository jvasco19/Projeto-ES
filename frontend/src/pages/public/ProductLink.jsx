import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Button, Center, Loader } from '@mantine/core'
import { Empty } from '../../components/ui.jsx'
import { api } from '../../lib/api.js'
import { isLoggedIn } from '../../lib/auth.js'

export default function ProductLink() {
  const { token } = useParams()
  const navigate = useNavigate()
  const loggedIn = isLoggedIn()
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!loggedIn) return
    let active = true
    api(`/links/${encodeURIComponent(token)}/join`, { method: 'POST' })
      .then((product) => {
        if (!active) return
        const target = product.role === 'customer' ? `/me/new/${product.id}` : `/p/${product.id}`
        navigate(target, { replace: true })
      })
      .catch((e) => active && setError(e))
    return () => { active = false }
  }, [loggedIn, token, navigate])

  if (!loggedIn) {
    return <Navigate to={`/login?next=${encodeURIComponent(`/r/${token}`)}`} replace />
  }

  if (error) {
    return (
      <Center mih="100vh">
        <Empty icon="link_off" title={error.status === 404 ? 'Este link já não é válido' : 'Não foi possível abrir o link'}
          description={error.status === 404 ? 'Pede à equipa do produto um link atualizado para enviares o teu pedido.' : error.message}>
          <Button component={Link} to="/" variant="light">Ir para o Workstream</Button>
        </Empty>
      </Center>
    )
  }

  return <Center mih="100vh"><Loader /></Center>
}
