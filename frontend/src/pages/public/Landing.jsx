import { Link } from 'react-router-dom'
import { Button, Container, Group, SimpleGrid, Stack, Text, Title } from '@mantine/core'
import { Icon } from '../../components/Icon.jsx'
import { Logo } from '../../components/ui.jsx'

export default function Landing() {
  return (
    <main className="hero">
      <svg className="hero-stream" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <path
            key={i}
            d={`M-40 ${520 + i * 70} C 360 ${380 + i * 70}, 720 ${700 + i * 50}, 1480 ${460 + i * 70}`}
            fill="none"
            stroke="var(--mantine-color-stream-4)"
            strokeWidth="1.5"
            style={{ animationDelay: `${i * -3}s` }}
          />
        ))}
      </svg>

      <Container size={1120} py={{ base: 32, sm: 56 }} pos="relative">
        <Logo />

        <Stack align="center" ta="center" gap="lg" mt={{ base: 56, sm: 80 }} mb={{ base: 40, sm: 56 }}>
          <Title order={1} fz={{ base: 36, sm: 56 }} lh={1.08} maw={820} style={{ letterSpacing: '-0.03em' }}>
            Do pedido do cliente à release, sem perder o rasto
          </Title>
          <Text size="lg" c="dimmed" maw={620}>
            Cada produto tem um link para os clientes enviarem pedidos. A equipa prioriza, planeia sprints e
            releases no mesmo sítio, e o cliente acompanha o pedido até à entrega.
          </Text>
          <Group mt="sm">
            <Button size="md" component={Link} to="/register">Criar conta</Button>
            <Button size="md" variant="default" component={Link} to="/login">Entrar</Button>
          </Group>
        </Stack>

        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xl" mt={24} mb="xl">
          {[
            { icon: 'how_to_vote', title: 'Pedidos sem duplicados', text: 'Antes de submeter, o cliente pesquisa e vota nos pedidos que já existem.' },
            { icon: 'auto_awesome', title: 'Prioridade com critério', text: 'Impacto, esforço e votos lado a lado para decidir a ordem do backlog.' },
            { icon: 'warning', title: 'Riscos antes de acontecerem', text: 'Alertas quando uma milestone perde ritmo ou um pedido fica parado.' },
          ].map((f) => (
            <Group key={f.title} align="flex-start" gap="md" wrap="nowrap">
              <Icon name={f.icon} size={22} style={{ color: 'var(--mantine-color-stream-6)', marginTop: 2 }} />
              <div>
                <Text fw={600}>{f.title}</Text>
                <Text size="sm" c="dimmed" mt={4}>{f.text}</Text>
              </div>
            </Group>
          ))}
        </SimpleGrid>
      </Container>
    </main>
  )
}
