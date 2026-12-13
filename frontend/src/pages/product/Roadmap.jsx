import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import dayjs from 'dayjs'
import { DndContext, DragOverlay, PointerSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import { BarChart } from '@mantine/charts'
import {
  ActionIcon, Alert, Anchor, Badge, Button, Card, Drawer, Grid, Group, Modal, Progress, SegmentedControl, Select, Stack,
  Text, TextInput, Textarea,
} from '@mantine/core'
import { Icon } from '../../components/Icon.jsx'
import { RoadmapTimeline } from '../../components/RoadmapTimeline.jsx'
import { ChartCard, Empty, PageHeader, PageLoader, StatusBadge } from '../../components/ui.jsx'
import { useApi } from '../../data/useApi.js'
import { api } from '../../lib/api.js'
import { notifyError, notifySuccess } from '../../lib/feedback.jsx'
import { formatDate, formatRange } from '../../lib/format.js'
import { can } from '../../lib/labels.js'
import { useProduct } from '../../lib/useProduct.js'

const STATUS = { planned: 'planeada', in_progress: 'em_curso', done: 'concluida' }
const MONTH_DAYS = 30.44
const todayOffset = (months) => -Math.round((Number(months) * MONTH_DAYS) / 4)
const STATUS_OPTIONS = [
  { value: 'planned', label: 'Planeada' },
  { value: 'in_progress', label: 'Em curso' },
  { value: 'done', label: 'Lançada' },
]

function toRelease(r) {
  return {
    ...r,
    id: String(r.id),
    status: STATUS[r.status],
    rawStatus: r.status,
    features: r.features.map((f) => ({
      ...f,
      id: String(f.id),
      note: f.late ? `Atrasada: devia ter terminado a ${formatDate(f.endDate, false)}` : null,
    })),
  }
}

function ReleaseDetail({ release, productId, base, canPlan, onChanged, onEdit, onDelete }) {
  const detailApi = useApi(`/products/${productId}/releases/${release.id}`)
  const [detail, setDetail] = useState(null)
  const [adding, setAdding] = useState(null)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)

  if (detailApi.loading) return <PageLoader rows={1} />
  if (detailApi.error) return <Empty icon="error" title="Não foi possível carregar a release" description={detailApi.error.message} />

  const data = detail ?? detailApi.data
  const open = canPlan && release.status !== 'concluida'
  const path = `/products/${productId}/releases/${release.id}/features`
  const options = data.candidates.map((f) => ({
    value: String(f.id),
    label: `F-${f.id} · ${f.title}${f.releaseName ? ` (${f.releaseName})` : ''}`,
  }))

  async function add() {
    if (!adding) return setError('Escolhe uma funcionalidade.')
    setSaving(true)
    try {
      const updated = await api(path, { method: 'POST', body: { featureId: Number(adding) } })
      setDetail(updated)
      setAdding(null)
      setError(null)
      notifySuccess(`Funcionalidade adicionada à release ${release.name}.`)
      onChanged()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function remove(feature) {
    try {
      setDetail(await api(`${path}/${feature.id}`, { method: 'DELETE' }))
      notifySuccess(`"${feature.title}" retirada da release ${release.name}.`)
      onChanged()
    } catch (err) {
      notifyError(err.message, 'Não foi possível retirar')
    }
  }

  return (
    <Stack>
      <div>
        <Group justify="space-between" wrap="nowrap">
          <Group gap="xs">
            <Text fw={600} size="xl">{release.name}</Text>
            <StatusBadge status={release.status} kind="release" />
          </Group>
          {canPlan && (
            <Group gap={4} wrap="nowrap">
              <ActionIcon variant="subtle" color="gray" aria-label="Editar release" onClick={onEdit}>
                <Icon name="edit" size={18} />
              </ActionIcon>
              {release.status !== 'concluida' && (
                <ActionIcon variant="subtle" color="red" aria-label="Apagar release" onClick={onDelete}>
                  <Icon name="delete" size={18} />
                </ActionIcon>
              )}
            </Group>
          )}
        </Group>
        <Text size="sm" c="dimmed">{formatRange(release.startDate, release.endDate)}</Text>
      </div>
      <div>
        <Text size="xs" c="dimmed">Objetivo</Text>
        <Text size="sm">{release.objective || '—'}</Text>
      </div>
      {release.milestoneName && (
        <Group gap={6}>
          <Icon name="flag" size={16} filled style={{ color: 'var(--mantine-color-violet-6)' }} />
          <Text size="sm">{release.milestoneName}</Text>
        </Group>
      )}
      <div>
        <Group justify="space-between" mb={6}>
          <Text size="sm">Entregues</Text>
          <Text size="sm" fw={500}>{data.deliveredCount} de {data.featureCount}</Text>
        </Group>
        <Progress value={data.featureCount ? (data.deliveredCount / data.featureCount) * 100 : 0} />
      </div>

      <Card padding={0}>
        <Text fw={600} size="sm" p="sm">Funcionalidades ({data.features.length})</Text>
        {data.features.map((f) => (
          <Group key={f.id} justify="space-between" px="sm" py={8} wrap="nowrap" style={{ borderTop: '1px solid var(--ws-border)' }}>
            <Anchor component={Link} to={`${base}/features/${f.id}`} size="sm" c="inherit" truncate>{f.title}</Anchor>
            <Group gap={6} wrap="nowrap">
              <StatusBadge status={f.status} kind="feature" size="sm" />
              {open && (
                <ActionIcon variant="subtle" color="gray" size="sm" aria-label={`Retirar ${f.title}`} onClick={() => remove(f)}>
                  <Icon name="close" size={16} />
                </ActionIcon>
              )}
            </Group>
          </Group>
        ))}
        {data.features.length === 0 && <Text size="sm" c="dimmed" px="sm" pb="sm">Ainda sem funcionalidades.</Text>}
      </Card>

      {open && (
        <Stack gap="xs">
          <Group gap="xs" wrap="nowrap" align="flex-start">
            <Select style={{ flex: 1 }} placeholder="Adicionar funcionalidade" searchable data={options} value={adding}
              onChange={(v) => { setAdding(v); setError(null) }} aria-label="Adicionar funcionalidade" />
            <Button variant="light" loading={saving} onClick={add}>Adicionar</Button>
          </Group>
          {error && <Alert color="red" variant="light" icon={<Icon name="error" />}>{error}</Alert>}
        </Stack>
      )}
    </Stack>
  )
}

function UnplannedItem({ feature }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: feature.id })
  return (
    <Card ref={setNodeRef} padding="xs" className="unplanned-item" data-dragging={isDragging} {...listeners} {...attributes}>
      <Group gap={6} wrap="nowrap">
        <Icon name="drag_indicator" size={16} style={{ color: 'var(--mantine-color-dimmed)' }} />
        <div style={{ minWidth: 0 }}>
          <Text size="sm" fw={500} truncate>{feature.title}</Text>
          <Text size="xs" c="dimmed">F-{feature.id} · {feature.storyPoints ?? '—'} pts</Text>
        </div>
      </Group>
    </Card>
  )
}

// Sem release cria uma nova, com release edita essa
function UnplannedColumn({ features }) {
  const { setNodeRef, isOver, active } = useDroppable({ id: 'unplanned' })
  return (
    <Card ref={setNodeRef} padding="md" h="100%" className="unplanned-column" data-over={isOver && !!active?.data.current?.feature}>
      <Text fw={600}>Por planear</Text>
      <Text size="xs" c="dimmed" mb="md">Arrasta para uma release na linha temporal, ou de uma release para aqui para a retirar.</Text>
      <Stack gap="xs">
        {features.map((f) => <UnplannedItem key={f.id} feature={f} />)}
        {features.length === 0 && <Text size="sm" c="dimmed">Todas as funcionalidades têm release.</Text>}
      </Stack>
    </Card>
  )
}

function ReleaseModal({ release, milestones, onClose, onSave }) {
  const [form, setForm] = useState(release
    ? {
        name: release.name, objective: release.objective ?? '', startDate: release.startDate, endDate: release.endDate,
        milestoneId: release.milestoneId ? String(release.milestoneId) : null, status: release.rawStatus,
      }
    : { name: '', objective: '', startDate: '', endDate: '', milestoneId: null })
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(false)
  const set = (field, value) => { setForm({ ...form, [field]: value }); setErrors({}) }

  async function save() {
    if (!form.name.trim()) return setErrors({ name: 'Dá um nome à release' })
    if (!form.startDate) return setErrors({ startDate: 'Escolhe a data de início' })
    if (!form.endDate) return setErrors({ endDate: 'Escolhe a data de fim' })
    setLoading(true)
    try {
      await onSave({ ...form, name: form.name.trim(), milestoneId: form.milestoneId ? Number(form.milestoneId) : null })
      onClose()
    } catch (e) {
      if (e.field) setErrors({ [e.field]: e.message })
      else notifyError(e.message)
      setLoading(false)
    }
  }

  return (
    <Modal opened onClose={onClose} title={release ? `Editar ${release.name}` : 'Nova release'}>
      <Stack>
        <TextInput label="Nome" withAsterisk placeholder="Ex.: v3.3" value={form.name} error={errors.name} data-autofocus
          onChange={(e) => set('name', e.currentTarget.value)} />
        <Textarea label="Objetivo" autosize minRows={2} placeholder="O que esta release traz aos clientes"
          value={form.objective} onChange={(e) => set('objective', e.currentTarget.value)} />
        <Group grow align="flex-start">
          <TextInput label="Início" withAsterisk type="date" value={form.startDate} error={errors.startDate}
            onChange={(e) => set('startDate', e.currentTarget.value)} />
          <TextInput label="Fim" withAsterisk type="date" value={form.endDate} error={errors.endDate}
            onChange={(e) => set('endDate', e.currentTarget.value)} />
        </Group>
        <Select label="Milestone" placeholder="Sem milestone" clearable value={form.milestoneId} error={errors.milestoneId}
          data={milestones.map((m) => ({ value: m.id, label: `${m.name} · ${formatDate(m.dueDate, false)}` }))}
          description="Entrega acordada com o cliente a que esta release responde."
          onChange={(v) => set('milestoneId', v)} />
        {release && (
          <Select label="Estado" data={STATUS_OPTIONS} value={form.status} allowDeselect={false} error={errors.status}
            description="Uma release lançada fica no histórico de entregas e já não muda de funcionalidades."
            onChange={(v) => set('status', v)} />
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button loading={loading} onClick={save}>{release ? 'Guardar' : 'Criar release'}</Button>
        </Group>
      </Stack>
    </Modal>
  )
}

function DeleteReleaseModal({ release, onClose, onConfirm }) {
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
    <Modal opened onClose={onClose} title={`Apagar ${release.name}`}>
      <Stack>
        <Text size="sm">
          {release.features.length > 0
            ? `As ${release.features.length} funcionalidades da release voltam a estar por planear.`
            : 'A release ainda não tem funcionalidades.'} Esta ação não pode ser desfeita.
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button color="red" loading={loading} onClick={confirm}>Apagar release</Button>
        </Group>
      </Stack>
    </Modal>
  )
}

export default function Roadmap() {
  const navigate = useNavigate()
  const { role, base, productId } = useProduct()
  const [params, setParams] = useSearchParams()
  const releasesApi = useApi(`/products/${productId}/releases`)
  const milestonesApi = useApi(`/products/${productId}/milestones`)
  const boardApi = useApi(`/products/${productId}/board`)
  const today = dayjs().format('YYYY-MM-DD')
  const [releases, setReleases] = useState(null)
  // 'criar' | 'editar' | 'apagar'
  const [modal, setModal] = useState(params.get('criar') === 'release' ? 'criar' : null)
  const [months, setMonths] = useState('6')
  const [offset, setOffset] = useState(todayOffset(6))
  const [openId, setOpenId] = useState(null)
  const [dragId, setDragId] = useState(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))

  if (releasesApi.loading || milestonesApi.loading || boardApi.loading) return <PageLoader rows={2} />

  const apiError = releasesApi.error ?? milestonesApi.error ?? boardApi.error
  if (apiError) {
    return (
      <Card>
        <Empty icon="error" title="Não foi possível carregar o roadmap" description={apiError.message} />
      </Card>
    )
  }

  const releaseList = (releases ?? releasesApi.data).map(toRelease)
  const milestoneList = milestonesApi.data.map((m) => ({ ...m, id: String(m.id), dateIso: m.dueDate }))
  const planned = new Set(releaseList.flatMap((r) => r.features.map((f) => f.id)))
  const unplanned = boardApi.data.features.filter((f) => !planned.has(String(f.id)) && f.status !== 'done')
    .map((f) => ({ ...f, id: String(f.id) }))
  const history = releaseList.filter((r) => r.status === 'concluida').map((r) => ({ release: r.name, entregues: r.deliveredCount }))
  const canPlan = can(role, 'releases')
  const open = releaseList.find((r) => r.id === openId)
  const visibleDays = Number(months) * MONTH_DAYS
  const viewStart = dayjs(today).add(Math.round(offset), 'day')
  const dragged = unplanned.find((f) => f.id === dragId)

  async function refresh() {
    try {
      setReleases(await api(`/products/${productId}/releases`))
    } catch (err) {
      notifyError(err.message)
    }
  }

  function closeModal() {
    setModal(null)
    if (params.get('criar')) setParams({}, { replace: true })
  }

  async function createRelease(form) {
    const created = await api(`/products/${productId}/releases`, { method: 'POST', body: form })
    await refresh()
    setOffset(dayjs(created.startDate).diff(today, 'day') + todayOffset(months))
    notifySuccess(`Release ${created.name} criada. Arrasta funcionalidades para a planear.`)
  }

  async function editRelease(form) {
    const updated = await api(`/products/${productId}/releases/${open.id}`, { method: 'PATCH', body: form })
    await refresh()
    notifySuccess(`Release ${updated.name} atualizada.`)
  }

  async function saveDates(path, startDate, endDate) {
    try {
      await api(path, { method: 'PATCH', body: { startDate, endDate } })
    } catch (err) {
      notifyError(err.message, 'Não foi possível mudar as datas')
    }
    await refresh()
  }

  async function deleteRelease() {
    await api(`/products/${productId}/releases/${open.id}`, { method: 'DELETE' })
    setOpenId(null)
    await refresh()
    notifySuccess(`Release ${open.name} apagada.`)
  }

  async function onDragEnd({ active, over }) {
    setDragId(null)
    if (!over) return
    const planned = active.data.current?.feature
    if (planned && over.id === 'unplanned') {
      const { release } = active.data.current
      try {
        await api(`/products/${productId}/releases/${release.id}/features/${planned.id}`, { method: 'DELETE' })
        notifySuccess(`"${planned.title}" retirada da release ${release.name}.`)
      } catch (err) {
        notifyError(err.message, 'Não foi possível retirar')
      }
      return refresh()
    }
    const release = releaseList.find((r) => `release:${r.id}` === over.id)
    const feature = unplanned.find((f) => f.id === active.id)
    if (!release || !feature) return
    try {
      await api(`/products/${productId}/releases/${release.id}/features`, { method: 'POST', body: { featureId: Number(feature.id) } })
      notifySuccess(`"${feature.title}" planeada para a release ${release.name}.`)
      refresh()
    } catch (err) {
      notifyError(err.message, 'Não foi possível planear')
    }
  }

  return (
    <>
      <PageHeader
        title="Roadmap"
        description="Releases ao longo do tempo, com o objetivo de cada uma e as milestones acordadas com o cliente."
        actions={canPlan && (
          <Button leftSection={<Icon name="add" size={18} />} onClick={() => setModal('criar')}>Nova release</Button>
        )}
      />
      {canPlan && modal === 'criar' && <ReleaseModal milestones={milestoneList} onClose={closeModal} onSave={createRelease} />}
      {canPlan && modal === 'editar' && open && (
        <ReleaseModal key={open.id} release={open} milestones={milestoneList} onClose={closeModal} onSave={editRelease} />
      )}
      {canPlan && modal === 'apagar' && open && <DeleteReleaseModal release={open} onClose={closeModal} onConfirm={deleteRelease} />}

      <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={(e) => setDragId(e.active.id)} onDragEnd={onDragEnd}
        onDragCancel={() => setDragId(null)}>
        <Grid gutter="lg" mb="lg">
          <Grid.Col span={{ base: 12, xl: canPlan ? 9 : 12 }}>
            <Card padding="md">
              <Group justify="space-between" mb="md" gap="sm">
                <Group gap={4}>
                  <ActionIcon variant="default" aria-label="Recuar" onClick={() => setOffset(offset - visibleDays / 3)}>
                    <Icon name="chevron_left" size={18} />
                  </ActionIcon>
                  <Button variant="default" size="xs" h={28} onClick={() => setOffset(todayOffset(months))}>
                    Hoje
                  </Button>
                  <ActionIcon variant="default" aria-label="Avançar" onClick={() => setOffset(offset + visibleDays / 3)}>
                    <Icon name="chevron_right" size={18} />
                  </ActionIcon>
                  <Text size="sm" fw={500} ml="xs" tt="capitalize">
                    {viewStart.format('D MMM YYYY')} – {viewStart.add(Math.round(visibleDays), 'day').format('D MMM YYYY')}
                  </Text>
                </Group>
                <SegmentedControl size="xs" value={months}
                  onChange={(value) => {
                    setMonths(value)
                    setOffset(offset + (visibleDays - Number(value) * MONTH_DAYS) / 2)
                  }}
                  data={[{ value: '3', label: 'Trimestre' }, { value: '6', label: 'Semestre' }, { value: '12', label: 'Ano' }]} />
              </Group>

              {releaseList.length === 0 ? (
                <Empty icon="timeline" title="Ainda não existem itens planeados"
                  description={canPlan ? 'Cria a primeira release com o botão "Nova release".' : 'As releases são planeadas pelo Project Manager.'} />
              ) : (
                <RoadmapTimeline
                  releases={releaseList}
                  milestones={milestoneList}
                  today={today}
                  offset={offset}
                  visibleDays={visibleDays}
                  onPan={setOffset}
                  editable={canPlan}
                  onOpenRelease={(r) => setOpenId(r.id)}
                  onOpenFeature={(f) => navigate(`${base}/features/${f.id}`)}
                  onCommitRelease={(r, start, end) => saveDates(`/products/${productId}/releases/${r.id}`, start, end)}
                  onCommitFeature={(r, f, start, end) => saveDates(`/products/${productId}/releases/${r.id}/features/${f.id}`, start, end)}
                />
              )}
              <Text size="xs" c="dimmed" mt="sm">
                {canPlan
                  ? 'Arrasta o fundo para andar no tempo. Arrasta as releases e as funcionalidades, ou as suas pontas, para mudar as datas. Arrasta de "Por planear" para uma release para a planear, ou de volta para a retirar.'
                  : 'Arrasta o fundo para andar no tempo. Clica numa release para ver o objetivo, ou numa funcionalidade para ver o detalhe.'}
              </Text>
            </Card>
          </Grid.Col>

          {canPlan && (
            <Grid.Col span={{ base: 12, xl: 3 }}>
              <UnplannedColumn features={unplanned} />
            </Grid.Col>
          )}
        </Grid>
        {createPortal(
          <DragOverlay dropAnimation={null}>
            {dragged ? <Card padding="xs" shadow="lg" w={220}><Text size="sm" fw={500} truncate>{dragged.title}</Text></Card> : null}
          </DragOverlay>,
          document.body,
        )}
      </DndContext>

      <Grid gutter="lg">
        <Grid.Col span={{ base: 12, md: 5 }}>
          <Card padding={0}>
            <Text fw={600} p="md" pb="xs">Milestones</Text>
            {milestoneList.map((ms) => (
              <Group key={ms.id} px="md" py="sm" wrap="nowrap" style={{ borderTop: '1px solid var(--ws-border)' }}>
                <div style={{ minWidth: 0 }}>
                  <Group gap={6}>
                    <Text size="sm" fw={500}>{ms.name}</Text>
                    {ms.atRisk && <Badge color="red" size="xs">Em risco</Badge>}
                  </Group>
                  <Text size="xs" c="dimmed">{formatDate(ms.dateIso)} · {ms.detail}</Text>
                </div>
              </Group>
            ))}
            {milestoneList.length === 0 && <Text size="sm" c="dimmed" px="md" pb="md">Sem milestones.</Text>}
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 7 }}>
          <ChartCard title="Histórico de releases" description="Funcionalidades entregues em cada release lançada">
            {history.length === 0 ? <Text size="sm" c="dimmed" py="xl" ta="center">Ainda não há releases lançadas.</Text> : (
              <BarChart h={200} data={history} dataKey="release" tickLine="none" barProps={{ radius: 4 }}
                series={[{ name: 'entregues', label: 'Entregues', color: 'stream.6' }]} />
            )}
          </ChartCard>
        </Grid.Col>
      </Grid>

      <Drawer opened={!!open} onClose={() => setOpenId(null)} position="right" size="md" title={<Text size="sm" c="dimmed">Release</Text>}>
        {open && (
          <ReleaseDetail key={open.id} release={open} productId={productId} base={base} canPlan={canPlan} onChanged={refresh}
            onEdit={() => setModal('editar')} onDelete={() => setModal('apagar')} />
        )}
      </Drawer>
    </>
  )
}