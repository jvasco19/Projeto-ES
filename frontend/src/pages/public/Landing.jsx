import { Link } from 'react-router-dom'
import { Box, Button, Card, Container, Group, SimpleGrid, Stack, Text, ThemeIcon, Title } from '@mantine/core'
import { Icon } from '../../components/Icon.jsx'
import { Logo } from '../../components/ui.jsx'

const highlights = [
  { icon: 'forum', title: 'Ouvir quem usa o produto', text: 'As ideias e os pedidos ficam todos no mesmo sítio, em vez de espalhados por emails e conversas.' },
  { icon: 'sort', title: 'Decidir o que vem primeiro', text: 'A equipa vê o que é mais pedido e escolhe com calma o que entra a seguir.' },
  { icon: 'timeline', title: 'Planear com clareza', text: 'O trabalho é organizado em ciclos curtos, com datas e objetivos à vista de todos.' },
  { icon: 'groups', title: 'Trabalhar em equipa', text: 'Cada pessoa sabe o que tem para fazer e em que ponto está o trabalho dos outros.' },
  { icon: 'visibility', title: 'Mostrar o progresso', text: 'Quem fez o pedido acompanha o que está a acontecer, sem ter de perguntar.' },
  { icon: 'lock', title: 'Cada um no seu lugar', text: 'Cada pessoa vê e altera só aquilo que lhe cabe.' },
]

const steps = [
  { title: 'Cria a tua conta', text: 'Basta um email e uma palavra-passe.' },
  { title: 'Junta a equipa', text: 'Cria um produto e convida quem vai trabalhar nele.' },
  { title: 'Começa a receber ideias', text: 'Partilha o produto e acompanha tudo a partir daqui.' },
]

function Section({ title, description, children }) {
  return (
    <Box component="section" mt={{ base: 64, sm: 96 }}>
      <Stack align="center" ta="center" gap={8} mb="xl">
        <Title order={2} fz={{ base: 26, sm: 32 }} style={{ letterSpacing: '-0.02em' }}>{title}</Title>
        {description && <Text c="dimmed" maw={560}>{description}</Text>}
      </Stack>
      {children}
    </Box>
  )
}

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

        <Section title="Tudo o que a equipa precisa" description="Do primeiro pedido até à entrega, sem trocar de ferramenta.">
          <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="md">
            {highlights.map((item, i) => (
              <Card key={item.title} className="hero-float" style={{ animationDelay: `${i * 60}ms` }}>
                <ThemeIcon variant="light" size={36} radius="md" mb="sm">
                  <Icon name={item.icon} size={20} />
                </ThemeIcon>
                <Text fw={600} mb={4}>{item.title}</Text>
                <Text size="sm" c="dimmed">{item.text}</Text>
              </Card>
            ))}
          </SimpleGrid>
        </Section>

        <Section title="Começar é simples">
          <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
            {steps.map((step, i) => (
              <Stack key={step.title} align="center" ta="center" gap={6}>
                <ThemeIcon variant="filled" size={40} radius="xl">
                  <Text fw={600}>{i + 1}</Text>
                </ThemeIcon>
                <Text fw={600} mt={4}>{step.title}</Text>
                <Text size="sm" c="dimmed" maw={280}>{step.text}</Text>
              </Stack>
            ))}
          </SimpleGrid>
        </Section>

        <Card mt={{ base: 64, sm: 96 }} p={{ base: 'lg', sm: 40 }}>
          <Group justify="space-between" gap="lg">
            <div>
              <Title order={2} fz={{ base: 22, sm: 26 }}>Recebeste um link de um produto?</Title>
              <Text c="dimmed" mt={6} maw={520}>
                Cria conta ou entra, abre o link e passas a seguir o produto. A partir daí podes enviar pedidos e votar.
              </Text>
            </div>
            <Group>
              <Button component={Link} to="/register">Criar conta</Button>
              <Button variant="default" component={Link} to="/login">Entrar</Button>
            </Group>
          </Group>
        </Card>

        <Text size="xs" c="dimmed" ta="center" mt={48}>Workstream</Text>
      </Container>
    </main>
  )
}
