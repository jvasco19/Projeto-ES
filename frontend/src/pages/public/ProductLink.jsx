import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert, Anchor, Avatar, Button, Card, Center, Group, Loader, Stack, Text, Title } from '@mantine/core'
import { Icon } from '../../components/Icon.jsx'
import { Empty, Logo } from '../../components/ui.jsx'
import { useApi } from '../../data/useApi.js'
import { api } from '../../lib/api.js'
import { isLoggedIn } from '../../lib/auth.js'

// /r/:token — link que a equipa partilha com os clientes.
// Mostra o produto e, com sessão, o cliente começa a segui-lo. Sem sessão, entra primeiro e volta aqui.
export default function ProductLink() {
  const { token } = useParams()
  const navigate = useNavigate()
  const productApi = useApi(`/links/${encodeURIComponent(token)}`)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const here = `/r/${token}`

  if (productApi.loading) return <Center mih="100vh"><Loader /></Center>

  if (productApi.error) {
    return (
      <Center mih="100vh">
        <Empty icon="link_off" title="Este link já não é válido"
          description="Pede à equipa do produto um link atualizado para começares a seguir o produto.">
          <Button component={Link} to="/" variant="light">Ir para o Workstream</Button>
        </Empty>
      </Center>
    )
  }

  const product = productApi.data

  async function follow() {
    setLoading(true)
    setError(null)
    try {
      const followed = await api(`/links/${encodeURIComponent(token)}/follow`, { method: 'POST' })
      // quem já é da equipa vai para a área do produto
      navigate(followed.role === 'customer' ? `/me/products/${followed.id}` : `/p/${followed.id}`, { replace: true })
    } catch (e) {
      setError(e.message)
      setLoading(false)
    }
  }

  return (
    <Center mih="100vh" p="md" className="hero">
      <Stack w="100%" maw={440} gap="lg" pos="relative" className="page">
        <Anchor component={Link} to="/" underline="never" c="inherit" w="fit-content" aria-label="Página inicial">
          <Logo />
        </Anchor>
        <Card padding="xl" shadow="sm">
          <Group gap="md" wrap="nowrap">
            <Avatar radius="md" size={44} color={product.color ?? 'stream'} variant="filled">
              {product.name.slice(0, 2).toUpperCase()}
            </Avatar>
            <div style={{ minWidth: 0 }}>
              <Text size="sm" c="dimmed">Foste convidado a seguir</Text>
              <Title order={1} size="h3">{product.name}</Title>
            </div>
          </Group>
          {product.description && <Text size="sm" mt="md">{product.description}</Text>}
          <Text size="sm" c="dimmed" mt="md">
            Ao seguir o produto podes enviar pedidos à equipa, votar nos pedidos de outros clientes e acompanhar o roadmap.
          </Text>
          {error && <Alert color="red" variant="light" mt="md" icon={<Icon name="error" />}>{error}</Alert>}
          <Stack mt="lg" gap="xs">
            {isLoggedIn() ? (
              <Button loading={loading} onClick={follow} leftSection={<Icon name="add" size={18} />}>Seguir o produto</Button>
            ) : (
              <>
                <Button component={Link} to={`/login?next=${encodeURIComponent(here)}`}>Entrar para seguir</Button>
                <Button component={Link} to={`/register?next=${encodeURIComponent(here)}`} variant="default">Criar conta</Button>
              </>
            )}
          </Stack>
        </Card>
      </Stack>
    </Center>
  )
}
