import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, pointerWithin, rectIntersection, useDraggable, useDroppable,
  useSensor, useSensors,
} from '@dnd-kit/core'
import {
  ActionIcon, Alert, Badge, Button, Card, Drawer, Grid, Group, Modal, Progress, SegmentedControl, Select, SimpleGrid, Stack,
  Text, Tooltip,
} from '@mantine/core'
import { Icon } from '../../components/Icon.jsx'
import { FeatureProperties } from '../../components/FeatureProperties.jsx'
import { Empty, PageHeader, PageLoader } from '../../components/ui.jsx'
import { useApi } from '../../data/useApi.js'
import { api } from '../../lib/api.js'
import { getUser } from '../../lib/auth.js'
import { notifyError, notifySuccess } from '../../lib/feedback.jsx'
import { formatRange } from '../../lib/format.js'
import { can, featureFlow, featureStatus, sprintState } from '../../lib/labels.js'
import { useProduct } from '../../lib/useProduct.js'

function BoardCard({ item, disabled, overlay, onOpen }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: item.id, disabled })
  return (
    <Card
      ref={overlay ? undefined : setNodeRef}
      padding="sm"
      className="board-card"
      data-dragging={isDragging && !overlay}
      shadow={overlay ? 'lg' : undefined}
      onClick={overlay ? undefined : onOpen}
      style={{ cursor: disabled ? 'pointer' : undefined }}
      {...(overlay ? {} : listeners)}
      {...(overlay ? {} : attributes)}
    >
      <Group justify="space-between" mb={6} wrap="nowrap">
        <Text size="xs" c="dimmed" ff="monospace">F-{item.id}</Text>
      </Group>
      <Text size="sm" fw={500}>{item.title}</Text>
      <Group justify="space-between" mt="sm" wrap="nowrap">
        <Text size="xs" c="dimmed">{item.teamName ?? 'Sem equipa'} · {item.storyPoints ?? '—'} pts</Text>
        {item.assigneeName && <Text size="xs" c="dimmed" truncate>{item.assigneeName}</Text>}
      </Group>
    </Card>
  )
}

function Column({ status, children, count, points, activeId }) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  const info = featureStatus[status]
  return (
    <Card ref={setNodeRef} padding="sm" bg="var(--ws-subtle)" className="board-column" data-over={isOver && !!activeId} mih={360}>
      <Group justify="space-between" mb="sm" px={4}>
        <Group gap={8}>
          <span style={{ width: 8, height: 8, borderRadius: 99, background: `var(--mantine-color-${info.color}-6)` }} />
          <Text size="sm" fw={600}>{info.label}</Text>
          <Text size="sm" c="dimmed">{count}</Text>
        </Group>
        <Text size="xs" c="dimmed">{points} pts</Text>
      </Group>
      <Stack gap="sm">
        {children}
        {count === 0 && <Text size="xs" c="dimmed" ta="center" py="lg">Sem funcionalidades neste estado</Text>}
      </Stack>
    </Card>
  )
}

function Board({ items, myTeamName, onOpen, onMove }) {
  const [activeId, setActiveId] = useState(null)
  const [view, setView] = useState('todos')
  const [team, setTeam] = useState(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor))
  const me = getUser()
  const canDrag = items.some((i) => i.canMove)
  const teamNames = [...new Set(items.map((i) => i.teamName).filter(Boolean))]
  const active = items.find((i) => i.id === activeId)
  const visible = items.filter((i) =>
    (view === 'meu' ? String(i.assigneeId) === String(me?.id) : true) && (!team || i.teamName === team))

  function onDragEnd({ active: dragged, over }) {
    setActiveId(null)
    if (!over) return
    const item = items.find((i) => i.id === dragged.id)
    if (item.status !== over.id) onMove(item, over.id)
  }

  return (
    <>
      <Group justify="space-between" mb="md" gap="sm">
        <Group gap="sm">
          <SegmentedControl size="xs" value={view} onChange={setView}
            data={[{ value: 'todos', label: 'Todo o sprint' }, { value: 'meu', label: 'O meu trabalho' }]} />
          <Select size="xs" w={150} placeholder="Todas as equipas" clearable data={teamNames}
            value={team} onChange={setTeam} aria-label="Filtrar por equipa" />
        </Group>
        <Text size="xs" c="dimmed">
          {canDrag ? `Arrasta os cartões da equipa ${myTeamName} para mudar o estado.` : 'Só os developers da equipa atribuída mudam o estado.'}
        </Text>
      </Group>
      <DndContext sensors={sensors}
        collisionDetection={(args) => (pointerWithin(args).length ? pointerWithin(args) : rectIntersection(args))}
        onDragStart={(e) => setActiveId(e.active.id)} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
        <SimpleGrid cols={{ base: 1, sm: 2, xl: 4 }} spacing="md">
          {featureFlow.map((status) => {
            const col = visible.filter((i) => i.status === status)
            return (
              <Column key={status} status={status} count={col.length} points={col.reduce((s, i) => s + (i.storyPoints ?? 0), 0)} activeId={activeId}>
                {col.map((item) => (
                  <BoardCard key={item.id} item={item} disabled={!item.canMove} onOpen={() => onOpen(item)} />
                ))}
              </Column>
            )
          })}
        </SimpleGrid>
        {createPortal(
          <DragOverlay dropAnimation={{ duration: 180 }}>
            {active ? <BoardCard item={active} overlay /> : null}
          </DragOverlay>,
          document.body,
        )}
      </DndContext>
    </>
  )
}

function Planning({ sprint, productId, canPlan, onCommittedChange }) {
  const planApi = useApi(`/products/${productId}/sprints/${sprint.id}`)
  const [plan, setPlan] = useState(null)
  const [pending, setPending] = useState(null)
  const [saving, setSaving] = useState(false)

  if (planApi.loading) return <PageLoader rows={1} />
  if (planApi.error) {
    return (
      <Card>
        <Empty icon="error" title="Não foi possível carregar o Sprint Backlog" description={planApi.error.message} />
      </Card>
    )
  }

  const data = plan ?? planApi.data
  const percent = Math.min(100, Math.round((data.committed / data.capacity) * 100))
  const over = data.committed > data.capacity
  const path = `/products/${productId}/sprints/${sprint.id}/features`

  async function add(feature, confirm = false) {
    setSaving(true)
    try {
      const updated = await api(path, { method: 'POST', body: { featureId: Number(feature.id), confirm } })
      setPlan(updated)
      onCommittedChange(updated.committed)
      setPending(null)
      notifySuccess(`"${feature.title}" adicionada ao ${sprint.name}.`)
    } catch (error) {
      if (error.field === 'confirm') setPending({ feature, message: error.message })
      else notifyError(error.message, error.status === 409 && error.field === 'featureId' ? 'Funcionalidade já planeada' : 'Não foi possível adicionar')
    } finally {
      setSaving(false)
    }
  }

  async function remove(feature) {
    try {
      const updated = await api(`${path}/${feature.id}`, { method: 'DELETE' })
      setPlan(updated)
      onCommittedChange(updated.committed)
      notifySuccess(`"${feature.title}" voltou ao Product Backlog.`)
    } catch (error) {
      notifyError(error.message, 'Não foi possível retirar')
    }
  }

  return (
    <Grid gutter="lg">
      <Grid.Col span={{ base: 12, md: 7 }}>
        <Card padding={0}>
          <Stack gap={6} p="md" style={{ borderBottom: '1px solid var(--ws-border)' }}>
            <Group justify="space-between">
              <Text fw={600}>Sprint Backlog</Text>
              <Text size="sm" fw={600} c={over ? 'red' : undefined}>{data.committed} / {data.capacity} pts</Text>
            </Group>
            <Progress value={percent} color={over ? 'red' : percent > 85 ? 'yellow' : 'stream'} size="md" radius="xl" />
          </Stack>
          {data.features.length === 0 && <Empty icon="playlist_add" title="Ainda sem funcionalidades" description="Adiciona trabalho a partir do Product Backlog." />}
          {data.features.map((f) => (
            <Group key={f.id} justify="space-between" px="md" py="sm" wrap="nowrap" style={{ borderTop: '1px solid var(--ws-border)' }}>
              <div style={{ minWidth: 0 }}>
                <Text size="sm" fw={500}>{f.title}</Text>
                <Text size="xs" c="dimmed">F-{f.id} · {f.storyPoints} pts{f.teamName ? ` · ${f.teamName}` : ''}</Text>
              </div>
              {canPlan && (
                <Tooltip label="Retirar do sprint">
                  <ActionIcon variant="subtle" color="gray" aria-label={`Retirar ${f.title}`} onClick={() => remove(f)}><Icon name="remove_circle" size={18} /></ActionIcon>
                </Tooltip>
              )}
            </Group>
          ))}
        </Card>
      </Grid.Col>
      <Grid.Col span={{ base: 12, md: 5 }}>
        <Card padding={0}>
          <Text fw={600} p="md" pb="xs">Do Product Backlog</Text>
          {data.candidates.length === 0 && <Text size="sm" c="dimmed" px="md" pb="md">Não há funcionalidades no backlog para adicionar.</Text>}
          {data.candidates.map((c) => (
            <Group key={c.id} justify="space-between" px="md" py="sm" wrap="nowrap" style={{ borderTop: '1px solid var(--ws-border)' }}>
              <div style={{ minWidth: 0 }}>
                <Text size="sm" fw={500}>{c.title}</Text>
                <Text size="xs" c="dimmed">F-{c.id} · {c.storyPoints ?? '—'} pts{c.sprintName ? ` · no ${c.sprintName}` : ''}</Text>
              </div>
              <Tooltip label="Só o Product Manager define o Sprint Backlog" disabled={canPlan}>
                <Button size="xs" variant="default" disabled={!canPlan || saving} leftSection={<Icon name="add" size={16} />} onClick={() => add(c)}>
                  Adicionar
                </Button>
              </Tooltip>
            </Group>
          ))}
        </Card>
      </Grid.Col>

      <Modal opened={!!pending} onClose={() => setPending(null)} title="Sprint sobrecarregado">
        {pending && (
          <Stack>
            <Alert color="yellow" variant="light" icon={<Icon name="warning" />}>{pending.message}</Alert>
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setPending(null)}>Cancelar</Button>
              <Button color="yellow" loading={saving} onClick={() => add(pending.feature, true)}>Adicionar mesmo assim</Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </Grid>
  )
}

const STATE = { planned: 'planeado', active: 'ativo', closed: 'concluido' }

function Summary({ sprint, productId, base }) {
  const { data, loading, error } = useApi(`/products/${productId}/sprints/${sprint.id}`)
  if (loading) return <PageLoader rows={1} />
  if (error) return <Card><Empty icon="error" title="Não foi possível carregar o resumo" description={error.message} /></Card>

  const done = data.features.filter((f) => f.status === 'done')
  const open = data.features.filter((f) => f.status !== 'done')
  const donePoints = done.reduce((sum, f) => sum + (f.storyPoints ?? 0), 0)
  const committed = data.features.reduce((sum, f) => sum + (f.storyPoints ?? 0), 0)
  const groups = [['Concluídas', done, 'check_circle', 'green'], ['Por concluir', open, 'pending', 'yellow']]

  return (
    <Grid gutter="lg">
      <Grid.Col span={{ base: 12, md: 4 }}>
        <Card>
          <Text size="sm" c="dimmed">Concluído</Text>
          <Text fz={32} fw={600}>{donePoints} <Text span size="md" c="dimmed">/ {committed} pts</Text></Text>
          <Progress value={committed ? (donePoints / committed) * 100 : 0} color="green" mt="sm" />
          <Text size="sm" c="dimmed" mt="md">Objetivo: {sprint.goal || 'sem objetivo definido'}</Text>
        </Card>
      </Grid.Col>
      <Grid.Col span={{ base: 12, md: 8 }}>
        <Card padding={0}>
          {groups.map(([title, list, icon, color]) => (
            <div key={title}>
              <Group gap="xs" p="md" pb="xs"><Icon name={icon} size={18} style={{ color: `var(--mantine-color-${color}-6)` }} /><Text fw={600} size="sm">{title}</Text></Group>
              {list.map((f) => (
                <Group key={f.id} justify="space-between" px="md" py="xs" component={Link} to={`${base}/features/${f.id}`}
                  className="row-link" style={{ color: 'inherit', textDecoration: 'none' }}>
                  <Text size="sm">{f.title}</Text>
                  <Text size="xs" c="dimmed">{f.storyPoints ?? '—'} pts</Text>
                </Group>
              ))}
              {list.length === 0 && <Text size="sm" c="dimmed" px="md" pb="md">Nenhuma funcionalidade</Text>}
            </div>
          ))}
        </Card>
      </Grid.Col>
    </Grid>
  )
}

function QuickFeature({ id, productId, role, base, onMove }) {
  const { data, loading, error, reload } = useApi(`/products/${productId}/features/${id}`)
  if (loading) return <PageLoader rows={1} />
  if (error) return <Text size="sm" c="red">{error.message}</Text>
  return (
    <Stack>
      <Text fw={600} size="lg">{data.title}</Text>
      <FeatureProperties feature={data} role={role} base={base}
        onStatusChange={async (status) => { await onMove(data, status); reload() }} />
      <Button component={Link} to={`${base}/features/${id}`} variant="light" rightSection={<Icon name="arrow_forward" size={18} />}>
        Abrir página completa
      </Button>
    </Stack>
  )
}

export default function Sprints() {
  const { role, base, productId } = useProduct()
  const sprintsApi = useApi(`/products/${productId}/sprints`)

  const boardApi = useApi(`/products/${productId}/board`)
  const [sprints, setSprints] = useState(null)
  const [selected, setSelected] = useState(null)
  const [items, setItems] = useState(null)
  const [quick, setQuick] = useState(null)

  if (boardApi.loading || sprintsApi.loading) return <PageLoader rows={1} />

  const apiError = boardApi.error ?? sprintsApi.error
  if (apiError) {
    return (
      <Card>
        <Empty icon="error" title="Não foi possível carregar os sprints" description={apiError.message} />
      </Card>
    )
  }
  const apiList = sprintsApi.data.map((s) => ({ ...s, id: String(s.id), state: STATE[s.state], start: s.startDate, end: s.endDate }))
  const list = sprints ?? apiList
  const sprint = list.find((s) => s.id === selected) ?? list.find((s) => s.state === 'ativo') ?? list[0]
  const boardItems = items ?? boardApi.data.features
  const myTeamName = boardItems.find((i) => i.teamId === boardApi.data?.myTeamId)?.teamName

  function openQuick(item) {
    setQuick(item)
  }

  async function moveFeature(item, status) {
    try {
      const updated = await api(`/products/${productId}/features/${item.id}/status`, { method: 'PATCH', body: { status } })
      setItems(boardItems.map((i) => (i.id === item.id ? { ...i, status: updated.status } : i)))
      notifySuccess(`"${item.title}" passou para "${featureStatus[updated.status].label}". Registado com data e autor.`)
    } catch (error) {
      notifyError(error.message, error.status === 403 ? 'Acesso negado' : 'Não é possível mudar o estado')
    }
  }

  if (!sprint) {
    return (
      <>
        <PageHeader title="Sprints" description="Iterações de trabalho da equipa, com objetivo, datas e capacidade." />
        <Card>
          <Empty icon="view_kanban" title="Ainda não existem sprints" description="Os sprints deste produto vão aparecer aqui." />
        </Card>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={
          <Group gap="sm" component="span" wrap="nowrap">
            <Select
              data={list.map((s) => ({ value: s.id, label: s.name }))}
              value={sprint.id}
              onChange={(v) => v && setSelected(v)}
              allowDeselect={false}
              variant="unstyled"
              w={170}
              styles={{ input: { fontSize: 'var(--mantine-h2-font-size)', fontWeight: 600, height: 40, paddingLeft: 0 } }}
              aria-label="Escolher sprint"
              rightSection={<Icon name="expand_more" size={22} />}
            />
            <Badge color={sprintState[sprint.state].color} size="lg">{sprintState[sprint.state].label}</Badge>
          </Group>
        }
        description={`${formatRange(sprint.start, sprint.end)} · Objetivo: ${sprint.goal || 'por definir'}`}
      />

      {sprint.state === 'ativo' && (
        <Board items={boardItems} myTeamName={myTeamName} onOpen={openQuick} onMove={moveFeature} />
      )}
      {sprint.state === 'planeado' && (
        <Planning key={sprint.id} sprint={sprint} productId={productId} canPlan={can(role, 'sprintPlan')}
          onCommittedChange={(committed) => setSprints(list.map((s) => (s.id === sprint.id ? { ...s, committed } : s)))} />
      )}
      {sprint.state === 'concluido' && <Summary key={sprint.id} sprint={sprint} productId={productId} base={base} />}

      <Drawer opened={!!quick} onClose={() => setQuick(null)} position="right" size="md"
        title={quick && <Text size="xs" c="dimmed" ff="monospace">F-{quick.id}</Text>}>
        {quick && <QuickFeature key={quick.id} id={quick.id} productId={productId} role={role} base={base} onMove={moveFeature} />}
      </Drawer>
    </>
  )
}