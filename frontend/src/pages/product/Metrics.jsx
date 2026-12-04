import { Link } from 'react-router-dom'
import { Anchor, Card, SimpleGrid, Skeleton, Table, Text } from '@mantine/core'
import { Empty, PageHeader, StatCard, StatusBadge } from '../../components/ui.jsx'
import { useApi } from '../../data/useApi.js'
import { formatDate } from '../../lib/format.js'
import { useProduct } from '../../lib/useProduct.js'
import RequestMetrics from './RequestMetrics.jsx'

const days = (value) => (value === 1 ? '1 dia' : `${value} dias`)

export default function Metrics() {
  const { productId, role } = useProduct()

  return (
    <>
      <PageHeader title="Métricas" description="Como chegam os pedidos, quanto tempo o cliente espera pela entrega e quanto desse tempo é gasto no desenvolvimento." />
      {role === 'product_manager' && <RequestMetrics productId={productId} />}
      <DeliveryTimes />
    </>
  )
}

function DeliveryTimes() {
  const { base, productId } = useProduct()
  const { data, loading, error } = useApi(`/products/${productId}/metrics`)

  if (loading) return <Skeleton h={240} />
  if (error) {
    return <Card><Empty icon="error" title="Não foi possível carregar as métricas" description={error.message} /></Card>
  }
  if (data.features.length === 0) {
    return <Card><Empty icon="monitoring" title="Ainda não existem dados para apresentar" description="Os tempos aparecem quando houver pedidos planeados ou funcionalidades em desenvolvimento." /></Card>
  }

  // os maiores cycle times primeiro, para se ver onde a equipa teve mais dificuldade
  const features = [...data.features].sort((a, b) => (b.cycleDays ?? -1) - (a.cycleDays ?? -1))
  const average = (value) => (value === null ? '—' : days(value))

  return (
    <>
      <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="lg" mb="lg">
        <StatCard label="Lead time médio" value={average(data.avgLeadDays)} hint="Do pedido do cliente à entrega" icon="hourglass_bottom" />
        <StatCard label="Cycle time médio" value={average(data.avgCycleDays)} hint="Do início do desenvolvimento à entrega" icon="cycle" />
      </SimpleGrid>

      <Card padding={0}>
        <Text fw={600} p="lg" pb="sm">Lead time e cycle time por funcionalidade</Text>
        <Table.ScrollContainer minWidth={640}>
          <Table>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Funcionalidade</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th>Entrega</Table.Th>
                <Table.Th>Lead time</Table.Th>
                <Table.Th>Cycle time</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {features.map((f) => (
                <Table.Tr key={f.id}>
                  <Table.Td>
                    <Anchor component={Link} to={`${base}/features/${f.id}`} size="sm" c="inherit">F-{f.id} · {f.title}</Anchor>
                  </Table.Td>
                  <Table.Td><StatusBadge status={f.status} kind="feature" size="sm" /></Table.Td>
                  <Table.Td><Text size="sm">{formatDate(f.deliveredAt)}</Text></Table.Td>
                  <Table.Td>
                    {f.leadDays !== null
                      ? <Text size="sm">{days(f.leadDays)}</Text>
                      : <Text size="sm" c="dimmed">{f.requestedAt ? 'Por entregar' : 'Sem pedido'}</Text>}
                  </Table.Td>
                  <Table.Td>
                    {f.cycleDays !== null
                      ? <Text size="sm">{days(f.cycleDays)}{f.status !== 'done' && ' até hoje'}</Text>
                      : <Text size="sm" c="dimmed">Sem registo de início</Text>}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      </Card>
    </>
  )
}
