import { useState } from 'react'
import dayjs from 'dayjs'
import { BarChart, DonutChart } from '@mantine/charts'
import { Card, Grid, Group, SegmentedControl, SimpleGrid, Skeleton, Stack, Text } from '@mantine/core'
import { ChartCard, Empty, StatCard } from '../../components/ui.jsx'
import { useApi } from '../../data/useApi.js'

const periods = [
  { value: '3', label: '3 meses' },
  { value: '6', label: '6 meses' },
]

// Métricas da triagem, só para o Product Manager
export default function RequestMetrics({ productId }) {
  const { data, loading, error } = useApi(`/products/${productId}/metrics/requests`)
  const [period, setPeriod] = useState('3')

  if (loading) return <Skeleton h={320} mb="xl" />
  if (error) {
    return (
      <Card mb="xl"><Empty icon="error" title="Não foi possível carregar as métricas dos pedidos" description={error.message} /></Card>
    )
  }

  const months = data.months.slice(-Number(period)).map((m) => ({
    mes: dayjs(`${m.month}-01`).format('MMM'),
    recebidos: m.received,
    aprovados: m.approved,
    rejeitados: m.rejected,
  }))
  const noData = months.every((m) => m.recebidos + m.aprovados + m.rejeitados === 0)
  const origin = [
    { name: 'Pedidos dos clientes', value: data.origin.customers, color: 'stream.6' },
    { name: 'Criados pela equipa', value: data.origin.team, color: 'gray.5' },
  ]
  const originTotal = data.origin.customers + data.origin.team

  return (
    <Stack gap="lg" mb="xl">
      <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="lg">
        <StatCard label="Pedidos recebidos" value={data.received} hint="Desde o início" icon="inbox" />
        <StatCard label="Tempo médio de resposta" icon="timer"
          value={data.avgResponseDays === null ? '—' : `${data.avgResponseDays.toLocaleString('pt-PT')} dias`}
          hint="Da submissão à decisão" />
        <StatCard label="Pedidos entregues" icon="rocket_launch" color="green"
          value={data.deliveredPercentage === null ? '—' : `${data.deliveredPercentage}%`}
          hint={`${data.delivered} de ${data.received} chegaram a software entregue`} />
      </SimpleGrid>

      <Grid gutter="lg">
        <Grid.Col span={{ base: 12, md: 8 }}>
          <ChartCard
            title="Recebidos, aprovados e rejeitados"
            description="Pedidos que chegaram e decisões tomadas em cada mês"
            action={<SegmentedControl size="xs" style={{ flexShrink: 0 }} data={periods} value={period} onChange={setPeriod} />}
          >
            {noData ? (
              <Empty icon="bar_chart" title="Não existem dados para este período" />
            ) : (
              <BarChart
                h={260}
                data={months}
                dataKey="mes"
                series={[
                  { name: 'recebidos', label: 'Recebidos', color: 'gray.5' },
                  { name: 'aprovados', label: 'Aprovados', color: 'teal.6' },
                  { name: 'rejeitados', label: 'Rejeitados', color: 'red.5' },
                ]}
                withLegend
                legendProps={{ verticalAlign: 'bottom' }}
                tickLine="none"
                barProps={{ radius: 4 }}
              />
            )}
          </ChartCard>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 4 }}>
          <ChartCard title="Origem do trabalho" description="Pedidos de clientes e funcionalidades sem pedido">
            {originTotal === 0 ? (
              <Empty icon="donut_large" title="Ainda não existem dados para apresentar" />
            ) : (
              <>
                <Group justify="center" my="sm">
                  <DonutChart data={origin} size={170} thickness={24} withTooltip chartLabel={String(originTotal)} />
                </Group>
                <Stack gap={6}>
                  {origin.map((o) => (
                    <Group key={o.name} justify="space-between" wrap="nowrap">
                      <Group gap={8} wrap="nowrap">
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: `var(--mantine-color-${o.color.replace('.', '-')})` }} />
                        <Text size="sm">{o.name}</Text>
                      </Group>
                      <Text size="sm" fw={500}>{o.value}</Text>
                    </Group>
                  ))}
                </Stack>
              </>
            )}
          </ChartCard>
        </Grid.Col>
      </Grid>
    </Stack>
  )
}
