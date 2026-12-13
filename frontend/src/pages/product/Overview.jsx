import { Link } from 'react-router-dom'
import { BarChart, LineChart } from '@mantine/charts'
import { Alert, Anchor, Badge, Card, Group, Progress, SimpleGrid, Stack, Text } from '@mantine/core'
import { Icon } from '../../components/Icon.jsx'
import { ProductLinkButton } from '../../components/ProductLinkButton.jsx'
import { ChartCard, Empty, PageHeader, PageLoader, StatCard } from '../../components/ui.jsx'
import { useApi } from '../../data/useApi.js'
import { formatDate, formatRange } from '../../lib/format.js'
import { useProduct } from '../../lib/useProduct.js'

export default function Overview() {
  const { base, product, productId } = useProduct()
  const { data, loading, error } = useApi(`/products/${productId}/progress`)

  if (loading) return <PageLoader rows={3} />
  const header = (
    <PageHeader title="Progresso" description="Progresso de cada funcionalidade, velocity dos sprints e burn-down do sprint atual."
      actions={<ProductLinkButton product={product} />} />
  )
  if (error) {
    return (
      <>
        {header}
        <Card><Empty icon="error" title="Não foi possível carregar o progresso" description={error.message} /></Card>
      </>
    )
  }
  if (!data.hasData) {
    return (
      <>
        {header}
        <Card><Empty icon="monitoring" title="Ainda não existem dados para apresentar" description="O progresso aparece quando houver um sprint iniciado." /></Card>
      </>
    )
  }

  const { features, velocity, burndown } = data
  const velocityAvg = Math.round(velocity.reduce((sum, s) => sum + s.completed, 0) / velocity.length)
  const sprintProgress = burndown.committed ? Math.round((burndown.completed / burndown.committed) * 100) : 0
  const doneCount = features.filter((f) => f.status === 'done').length
  const velocityData = velocity.map((s) => ({ sprint: s.name, planeado: s.planned, concluido: s.completed }))
  const burndownData = burndown.days.map((d) => ({ dia: formatDate(d.day, false), ideal: d.ideal, real: d.remaining }))

  return (
    <>
      {header}
      <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="lg" mb="lg">
        <StatCard label="Velocity média" value={`${velocityAvg} pts`} hint={`Últimos ${velocity.length} sprints`} icon="speed" />
        <StatCard label={`Progresso do ${burndown.sprintName}`} value={`${sprintProgress}%`} hint={`${burndown.completed} de ${burndown.committed} pts concluídos`} icon="view_kanban" to={`${base}/sprints`} />
        <StatCard label="Funcionalidades concluídas" value={`${doneCount} de ${features.length}`} icon="task_alt" color="green" />
      </SimpleGrid>

      {burndown.completed === 0 && (
        <Alert color="yellow" variant="light" icon={<Icon name="info" />} mb="lg">
          Ainda não há trabalho concluído no {burndown.sprintName}. Os gráficos ficam a zero até a primeira funcionalidade do sprint ser concluída.
        </Alert>
      )}

      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg" mb="lg">
        <ChartCard title="Velocity" description="Story points planeados e concluídos por sprint">
          <BarChart h={240} data={velocityData} dataKey="sprint" tickLine="none" withLegend legendProps={{ verticalAlign: 'bottom' }}
            series={[{ name: 'planeado', label: 'Planeado', color: 'gray.4' }, { name: 'concluido', label: 'Concluído', color: 'stream.6' }]}
            barProps={{ radius: 4 }} />
        </ChartCard>
        <ChartCard title={`Burn-down · ${burndown.sprintName}`} description={`${formatRange(burndown.startDate, burndown.endDate)} · story points por concluir`}>
          <LineChart h={240} data={burndownData} dataKey="dia" curveType="linear" withLegend legendProps={{ verticalAlign: 'bottom' }}
            series={[{ name: 'real', label: 'Real', color: 'stream.6' }, { name: 'ideal', label: 'Ideal', color: 'gray.5', strokeDasharray: '5 5' }]}
            connectNulls={false} unit=" pts" />
        </ChartCard>
      </SimpleGrid>

      <ChartCard title="Progresso por funcionalidade" description="Percentagem pela fase: Por fazer 0%, Em curso 33%, Em revisão 67%, Concluído 100%">
        <Stack gap="md">
          {features.map((f) => (
            <div key={f.id}>
              <Group justify="space-between" mb={6} wrap="nowrap">
                <Anchor component={Link} to={`${base}/features/${f.id}`} size="sm" c="inherit" truncate>F-{f.id} · {f.title}</Anchor>
                <Group gap="xs" wrap="nowrap">
                  {f.late && <Badge color="red" size="sm">Atrasada</Badge>}
                  <Text size="sm" fw={500}>{f.progress}%</Text>
                </Group>
              </Group>
              <Progress value={f.progress} color={f.late ? 'red' : f.progress === 100 ? 'green' : 'stream'} size="sm" />
            </div>
          ))}
        </Stack>
      </ChartCard>
    </>
  )
}
