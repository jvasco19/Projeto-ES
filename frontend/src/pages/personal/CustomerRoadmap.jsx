import { Link, useParams } from 'react-router-dom'
import { Button, Card, Group, SimpleGrid, Stack, Text } from '@mantine/core'
import { Icon } from '../../components/Icon.jsx'
import { Empty, PageHeader, PageLoader } from '../../components/ui.jsx'
import { useApi } from '../../data/useApi.js'

const columns = [
  { key: 'shortTerm', title: 'Curto prazo', hint: 'Próximos 3 meses', icon: 'flag' },
  { key: 'mediumTerm', title: 'Médio prazo', hint: '3 a 6 meses', icon: 'event_upcoming' },
  { key: 'longTerm', title: 'Longo prazo', hint: 'Mais de 6 meses', icon: 'explore' },
  { key: 'done', title: 'Concluído', hint: 'Já disponível', icon: 'check_circle' },
]

export default function CustomerRoadmap() {
  const { productId } = useParams()
  const me = useApi('/auth/me')
  const roadmap = useApi(`/products/${productId}/roadmap`)

  if (me.loading || roadmap.loading) return <PageLoader rows={1} />


  const product = me.data?.products.find((p) => p.id === productId && p.role === 'customer')
  if (!product || roadmap.error) {
    return (
      <Card>
        <Empty icon="apps" title="Este produto não existe ou já não está disponível" description="Abre o link que a equipa do produto te enviou.">
          <Button component={Link} to="/me" variant="light">Ver os meus pedidos</Button>
        </Empty>
      </Card>
    )
  }

  const isEmpty = columns.every((col) => roadmap.data[col.key].length === 0)

  return (
    <>
      <PageHeader
        title={`Roadmap de ${product.name}`}
        description="O que a equipa planeou para as próximas versões e o que já foi entregue."
      />
      {isEmpty ? (
        <Card>
          <Empty icon="timeline" title="Ainda não existem itens planeados"
            description="Quando a equipa planear as próximas versões, aparecem aqui." />
        </Card>
      ) : (
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="lg">
          {columns.map((col) => (
            <Card key={col.key} padding="md" bg="var(--ws-subtle)">
              <Group gap="xs" mb={2}>
                <Icon name={col.icon} size={18} style={{ color: col.key === 'done' ? 'var(--mantine-color-green-6)' : 'var(--mantine-color-stream-6)' }} />
                <Text fw={600}>{col.title}</Text>
              </Group>
              <Text size="xs" c="dimmed" mb="md">{col.hint}</Text>
              <Stack gap="sm">
                {roadmap.data[col.key].map((item) => (
                  <Card key={item.id} padding="sm">
                    <Text size="sm" fw={500}>{item.title}</Text>
                    <Text size="xs" c="dimmed" mt={2}>Versão {item.releaseName}</Text>
                  </Card>
                ))}
                {roadmap.data[col.key].length === 0 && <Text size="sm" c="dimmed">Nada neste prazo.</Text>}
              </Stack>
            </Card>
          ))}
        </SimpleGrid>
      )}
    </>
  )
}
