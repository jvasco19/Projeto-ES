import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router-dom'
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, pointerWithin, rectIntersection, useDraggable, useDroppable,
  useSensor, useSensors,
} from '@dnd-kit/core'
import {
  ActionIcon, Alert, Badge, Button, Card, Drawer, Grid, Group, Menu, Modal, NumberInput, Progress, SegmentedControl, Select, SimpleGrid,
  Stack, Text, TextInput, Textarea, Tooltip,
} from '@mantine/core'
import { Icon } from '../../components/Icon.jsx'
import { FeatureProperties } from '../../components/FeatureProperties.jsx'
import { Empty, PageHeader, PageLoader } from '../../components/ui.jsx'
import { useApi } from '../../data/useApi.js'
import { api } from '../../lib/api.js'
import { getUser } from '../../lib/auth.js'
import { notifyError, notifySuccess } from '../../lib/feedback.jsx'
import { formatDate, formatRange } from '../../lib/format.js'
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

function Board({ items, onOpen, onMove }) {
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
          {canDrag
            ? 'Arrasta os cartões que podes mover para mudar o estado.'
            : 'Só os developers da equipa e o responsável de cada cartão mudam o estado.'}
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
  const unestimated = data.features.filter((f) => !f.storyPoints).length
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
            {unestimated > 0 && (
              <Text size="xs" c="yellow">
                {unestimated === 1 ? '1 funcionalidade por estimar' : `${unestimated} funcionalidades por estimar`}. Os pontos ainda não contam para a capacidade e só podem sair de Por fazer depois de estimadas.
              </Text>
            )}
          </Stack>
          {data.features.length === 0 && <Empty icon="playlist_add" title="Ainda sem funcionalidades" description="Adiciona trabalho a partir do Product Backlog." />}
          {data.features.map((f) => (
            <Group key={f.id} justify="space-between" px="md" py="sm" wrap="nowrap" style={{ borderTop: '1px solid var(--ws-border)' }}>
              <div style={{ minWidth: 0 }}>
                <Text size="sm" fw={500}>{f.title}</Text>
                <Text size="xs" c="dimmed">F-{f.id} · {f.storyPoints ? `${f.storyPoints} pts` : 'por estimar'}{f.teamName ? ` · ${f.teamName}` : ''}</Text>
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

// Sem sprint cria um novo, com sprint edita esse
function SprintModal({ sprint, onClose, onSave }) {
  const [form, setForm] = useState(sprint
    ? { name: sprint.name, goal: sprint.goal ?? '', startDate: sprint.start, endDate: sprint.end, capacity: sprint.capacity }
    : { name: '', goal: '', startDate: '', endDate: '', capacity: 40 })
  const started = sprint && sprint.state !== 'planeado'
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(false)
  const set = (field, value) => { setForm({ ...form, [field]: value }); setErrors({}) }

  async function save() {
    if (!form.name.trim()) return setErrors({ name: 'Dá um nome ao sprint' })
    if (!form.startDate) return setErrors({ startDate: 'Escolhe a data de início' })
    if (!form.endDate) return setErrors({ endDate: 'Escolhe a data de fim' })
    setLoading(true)
    try {
      const body = { ...form, name: form.name.trim() }
      // depois de o sprint começar a data de início já não é enviada
      if (started) delete body.startDate
      await onSave(body)
      onClose()
    } catch (e) {
      if (e.field) setErrors({ [e.field]: e.message })
      else notifyError(e.message)
      setLoading(false)
    }
  }

  return (
    <Modal opened onClose={onClose} title={sprint ? `Editar ${sprint.name}` : 'Novo sprint'}>
      <Stack>
        <TextInput label="Nome" value={form.name} error={errors.name} data-autofocus
          onChange={(e) => set('name', e.currentTarget.value)} />
        <Textarea label="Objetivo" autosize minRows={2} placeholder="O que a equipa quer entregar neste sprint"
          value={form.goal} onChange={(e) => set('goal', e.currentTarget.value)} />
        <Group grow align="flex-start">
          <TextInput label="Início" withAsterisk type="date" value={form.startDate} error={errors.startDate} disabled={started}
            description={started ? 'O sprint já começou.' : undefined}
            onChange={(e) => set('startDate', e.currentTarget.value)} />
          <TextInput label="Fim" withAsterisk type="date" value={form.endDate} error={errors.endDate}
            onChange={(e) => set('endDate', e.currentTarget.value)} />
        </Group>
        <NumberInput label="Capacidade" withAsterisk suffix=" pts" min={1} allowDecimal={false} value={form.capacity}
          error={errors.capacity} description="Story points que a equipa consegue fazer no sprint."
          onChange={(v) => set('capacity', v)} />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button loading={loading} onClick={save}>{sprint ? 'Guardar' : 'Criar sprint'}</Button>
        </Group>
      </Stack>
    </Modal>
  )
}

function StartSprintModal({ sprint, onClose, onConfirm }) {
  const [loading, setLoading] = useState(false)

  async function confirm() {
    setLoading(true)
    try {
      await onConfirm()
      onClose()
    } catch (e) {
      notifyError(e.message, 'Não foi possível iniciar')
      setLoading(false)
    }
  }

  return (
    <Modal opened onClose={onClose} title={`Iniciar ${sprint.name}`}>
      <Stack>
        <Text size="sm">
          O sprint começa hoje em vez de {formatDate(sprint.start, false)} e termina na mesma a {formatDate(sprint.end, false)}.
          Depois de começar, o Sprint Backlog já não pode ser alterado.
        </Text>
        {sprint.committed > sprint.capacity && (
          <Alert color="red" variant="light" icon={<Icon name="warning" />}>
            O sprint tem {sprint.committed} pontos para uma capacidade de {sprint.capacity}.
          </Alert>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button loading={loading} onClick={confirm}>Iniciar sprint</Button>
        </Group>
      </Stack>
    </Modal>
  )
}

function DeleteSprintModal({ sprint, onClose, onConfirm }) {
  const [loading, setLoading] = useState(false)

  async function confirm() {
    setLoading(true)
    try {
      await onConfirm()
      onClose()
    } catch (e) {
      notifyError(e.message, 'Não foi possível apagar')
      setLoading(false)
    }
  }

  return (
    <Modal opened onClose={onClose} title={`Apagar ${sprint.name}`}>
      <Stack>
        <Text size="sm">
          {sprint.committed > 0
            ? `As funcionalidades do sprint (${sprint.committed} pts) voltam ao Product Backlog sem sprint.`
            : 'O sprint ainda não tem funcionalidades.'} Esta ação não pode ser desfeita.
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button color="red" loading={loading} onClick={confirm}>Apagar sprint</Button>
        </Group>
      </Stack>
    </Modal>
  )
}

// Vista rápida do board, com as mesmas ações da página completa da funcionalidade
function QuickFeature({ id, productId, role, base, onMove, onChanged }) {
  const featurePath = `/products/${productId}/features/${id}`
  const featureApi = useApi(featurePath)
  const teamsApi = useApi(`/products/${productId}/teams`)
  const membersApi = useApi(`/products/${productId}/members`)
  const [updated, setUpdated] = useState(null)
  const [teams, setTeams] = useState(null)

  if (featureApi.loading || teamsApi.loading || membersApi.loading) return <PageLoader rows={1} />
  const error = featureApi.error ?? teamsApi.error ?? membersApi.error
  if (error) return <Text size="sm" c="red">{error.message}</Text>

  const feature = updated ?? featureApi.data
  const editable = !feature.archivedAt

  // guarda a resposta da API e atualiza o cartão no board
  async function save(path, body) {
    setUpdated(await api(`${featurePath}${path}`, { method: 'PATCH', body }))
    onChanged()
  }

  return (
    <Stack>
      <Text fw={600} size="lg">{feature.title}</Text>
      <FeatureProperties feature={feature} role={role} base={base} meId={getUser()?.id}
        teams={teams ?? teamsApi.data} members={membersApi.data}
        {...(editable ? {
          onStatusChange: async (status) => { await onMove(feature, status); setUpdated(await api(featurePath)) },
          onTeamChange: async (teamId, confirm) => {
            await save('/team', { teamId, confirm })
            setTeams(await api(`/products/${productId}/teams`))
          },
          onAssigneeChange: (assigneeId) => save('/assignee', { assigneeId }),
          onEstimate: (storyPoints) => save('/estimate', { storyPoints }),
        } : {})} />
      <Button component={Link} to={`${base}/features/${id}`} variant="light" rightSection={<Icon name="arrow_forward" size={18} />}>
        Abrir página completa
      </Button>
    </Stack>
  )
}

export default function Sprints() {
  const { role, base, productId } = useProduct()
  const [params, setParams] = useSearchParams()
  const sprintsApi = useApi(`/products/${productId}/sprints`)

  const boardApi = useApi(`/products/${productId}/board`)
  const [sprints, setSprints] = useState(null)
  const [selected, setSelected] = useState(null)
  const [items, setItems] = useState(null)
  const [quick, setQuick] = useState(null)
  // 'criar' | 'editar' | 'iniciar' | 'apagar'
  const [modal, setModal] = useState(params.get('criar') === 'sprint' ? 'criar' : null)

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
  const canCreate = can(role, 'sprints')

  function closeModal() {
    setModal(null)
    if (params.get('criar')) setParams({}, { replace: true })
  }

  async function reloadSprints(selectId) {
    const fresh = await api(`/products/${productId}/sprints`)
    setSprints(fresh.map((s) => ({ ...s, id: String(s.id), state: STATE[s.state], start: s.startDate, end: s.endDate })))
    setSelected(selectId)
  }

  async function createSprint(form) {
    const created = await api(`/products/${productId}/sprints`, { method: 'POST', body: form })
    await reloadSprints(String(created.id))
    notifySuccess(`${created.name} criado. Já podes planear as funcionalidades.`)
  }

  async function editSprint(form) {
    const updated = await api(`/products/${productId}/sprints/${sprint.id}`, { method: 'PATCH', body: form })
    await reloadSprints(String(updated.id))
    notifySuccess(`${updated.name} atualizado.`)
  }

  async function startSprint() {
    const started = await api(`/products/${productId}/sprints/${sprint.id}/start`, { method: 'POST' })
    await reloadSprints(String(started.id))
    notifySuccess(`${started.name} começou hoje. O board já está disponível.`)
  }

  async function deleteSprint() {
    await api(`/products/${productId}/sprints/${sprint.id}`, { method: 'DELETE' })
    await reloadSprints(null)
    notifySuccess(`${sprint.name} apagado.`)
  }

  const actions = canCreate && (
    <>
      {sprint?.state === 'planeado' && (
        <Button variant="default" leftSection={<Icon name="play_arrow" size={18} />} onClick={() => setModal('iniciar')}>
          Iniciar sprint
        </Button>
      )}
      {sprint && sprint.state !== 'concluido' && (
        <Menu position="bottom-end" withinPortal>
          <Menu.Target>
            <ActionIcon variant="default" size="lg" aria-label="Mais ações do sprint"><Icon name="more_horiz" size={20} /></ActionIcon>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Item leftSection={<Icon name="edit" size={18} />} onClick={() => setModal('editar')}>Editar sprint</Menu.Item>
            {sprint.state === 'planeado' && (
              <Menu.Item color="red" leftSection={<Icon name="delete" size={18} />} onClick={() => setModal('apagar')}>Apagar sprint</Menu.Item>
            )}
          </Menu.Dropdown>
        </Menu>
      )}
      <Button leftSection={<Icon name="add" size={18} />} onClick={() => setModal('criar')}>Novo sprint</Button>
    </>
  )
  const modals = canCreate && (
    <>
      {modal === 'criar' && <SprintModal onClose={closeModal} onSave={createSprint} />}
      {modal === 'editar' && sprint && <SprintModal key={sprint.id} sprint={sprint} onClose={closeModal} onSave={editSprint} />}
      {modal === 'iniciar' && sprint && <StartSprintModal sprint={sprint} onClose={closeModal} onConfirm={startSprint} />}
      {modal === 'apagar' && sprint && <DeleteSprintModal sprint={sprint} onClose={closeModal} onConfirm={deleteSprint} />}
    </>
  )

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
        <PageHeader title="Sprints" description="Iterações de trabalho da equipa, com objetivo, datas e capacidade."
          actions={actions} />
        <Card>
          <Empty icon="view_kanban" title="Ainda não existem sprints"
            description={canCreate ? 'Cria o primeiro sprint para começar a planear.' : 'Os sprints são criados pelo Project Manager.'} />
        </Card>
        {modals}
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
        actions={actions}
      />

      {sprint.state !== 'concluido' && (
        <Board
          items={boardItems
            .filter((i) => String(i.sprintId) === sprint.id)
            .map((i) => (sprint.state === 'planeado' ? { ...i, canMove: false } : i))}
          onOpen={openQuick} onMove={moveFeature} />
      )}
      {sprint.state === 'planeado' && (
        <div style={{ marginTop: 24 }}>
          <Planning key={sprint.id} sprint={sprint} productId={productId} canPlan={can(role, 'sprintPlan')}
            onCommittedChange={async (committed) => {
              setSprints(list.map((s) => (s.id === sprint.id ? { ...s, committed } : s)))
              setItems((await api(`/products/${productId}/board`)).features)
            }} />
        </div>
      )}
      {sprint.state === 'concluido' && <Summary key={sprint.id} sprint={sprint} productId={productId} base={base} />}

      <Drawer opened={!!quick} onClose={() => setQuick(null)} position="right" size="md"
        title={quick && <Text size="xs" c="dimmed" ff="monospace">F-{quick.id}</Text>}>
        {quick && <QuickFeature key={quick.id} id={quick.id} productId={productId} role={role} base={base} onMove={moveFeature}
          onChanged={async () => setItems((await api(`/products/${productId}/board`)).features)} />}
      </Drawer>
      {modals}
    </>
  )
}