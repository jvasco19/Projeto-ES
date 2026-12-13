import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Background, Controls, MarkerType, ReactFlow } from '@xyflow/react'
import {
  ActionIcon, Alert, Anchor, Avatar, Badge, Breadcrumbs, Button, Card, Grid, Group, Menu, Modal, Paper, Select, SimpleGrid,
  Stack, Tabs, Text, TextInput, Textarea, Timeline, Title, Tooltip, useComputedColorScheme,
} from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { Icon } from '../../components/Icon.jsx'
import { FeatureProperties } from '../../components/FeatureProperties.jsx'
import { Empty, PageLoader, StatusBadge } from '../../components/ui.jsx'
import { useApi } from '../../data/useApi.js'
import { api } from '../../lib/api.js'
import { formatDate, formatDateTime } from '../../lib/format.js'
import { notifyError, notifySuccess } from '../../lib/feedback.jsx'
import { getUser } from '../../lib/auth.js'
import { can, featureStatus } from '../../lib/labels.js'
import { useProduct } from '../../lib/useProduct.js'

function Traceability({ feature, hasStory, times }) {
  const steps = [
    { icon: 'inbox', title: 'Pedido do cliente', body: feature.request ? `"${feature.request.text}"` : 'Criada pela equipa, sem pedido de cliente.', meta: feature.request ? `${feature.request.id} · ${feature.request.customer} · ${feature.request.submittedAt}` : null },
    { icon: 'description', title: 'User Story', body: hasStory ? `Como ${feature.userStory.role}, quero ${feature.userStory.goal}, para ${feature.userStory.benefit}.` : 'Ainda não há requisitos definidos.', meta: hasStory ? `${feature.criteria.length} critérios de aceitação` : null, warn: !hasStory },
    { icon: 'code', title: 'Implementação', body: `${featureStatus[feature.status].label}${feature.teamName ? ` na equipa ${feature.teamName}` : ''}${feature.sprintName ? `, ${feature.sprintName}` : ''}.`, meta: feature.releaseName ? `Release ${feature.releaseName}${feature.releaseObjective ? `: ${feature.releaseObjective}` : ''}` : 'Ainda sem release' },
  ]
  return (
    <Stack gap="lg">
      <Timeline bulletSize={30} lineWidth={2} active={hasStory ? 2 : 0}>
        {steps.map((s) => (
          <Timeline.Item key={s.title} bullet={<Icon name={s.icon} size={16} />} color={s.warn ? 'yellow' : 'stream'}
            title={<Text fw={600} size="sm">{s.title}</Text>}>
            <Text size="sm" mt={4}>{s.body}</Text>
            {s.meta && <Text size="xs" c="dimmed" mt={4}>{s.meta}</Text>}
          </Timeline.Item>
        ))}
      </Timeline>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
        <Card>
          <Text size="sm" c="dimmed">Lead time · da submissão à entrega</Text>
          {times?.leadDays != null ? <Text fz={24} fw={600}>{days(times.leadDays)}</Text> : (
            <Group gap="xs" mt={6}>
              <Badge color="stream">{feature.status === 'done' ? 'Sem pedido' : 'Em curso'}</Badge>
              <Text size="sm" c="dimmed">{feature.status === 'done' ? 'Criada pela equipa, sem pedido de cliente' : 'Calculado na entrega'}</Text>
            </Group>
          )}
        </Card>
        <Card>
          <Text size="sm" c="dimmed">Cycle time · do início do desenvolvimento à entrega</Text>
          {times?.cycleDays != null && times.startedAt
            ? <Text fz={24} fw={600}>{days(times.cycleDays)} {feature.status !== 'done' && <Text span size="sm" c="dimmed">até agora</Text>}</Text>
            : <Text size="sm" c="dimmed" mt={6}>O desenvolvimento ainda não começou</Text>}
        </Card>
      </SimpleGrid>
    </Stack>
  )
}

function days(n) {
  return n === 1 ? '1 dia' : `${n} dias`
}

const APPROVED_REQUEST = ['approved', 'planned', 'delivered']

function StoryEditor({ initial, draft, onSave, onCancel }) {
  const [story, setStory] = useState(initial)
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(false)

  async function save() {
    const err = {}
    for (const k of ['role', 'goal', 'benefit']) if (!story[k].trim()) err[k] = 'Campo obrigatório'
    setErrors(err)
    if (Object.keys(err).length) return notifyError('Preenche o papel, o objetivo e o benefício.', 'User Story não guardada')
    setLoading(true)
    try {
      await onSave({ role: story.role, goal: story.goal, benefit: story.benefit })
      notifySuccess(draft ? 'Rascunho confirmado. A User Story ficou guardada.' : 'User Story guardada.')
    } catch (e) {

      if (e.field) setErrors({ [e.field]: e.message })
      notifyError(e.message, 'User Story não guardada')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card style={draft ? { borderColor: 'var(--mantine-color-violet-4)' } : undefined}>
      {draft && <Badge color="violet" mb="md" leftSection={<Icon name="auto_awesome" size={14} />}>Rascunho por confirmar</Badge>}
      <Stack>
        <TextInput label="Como…" withAsterisk value={story.role} error={errors.role} onChange={(e) => setStory({ ...story, role: e.currentTarget.value })} />
        <TextInput label="Quero…" withAsterisk value={story.goal} error={errors.goal} onChange={(e) => setStory({ ...story, goal: e.currentTarget.value })} />
        <TextInput label="Para…" withAsterisk value={story.benefit} error={errors.benefit} onChange={(e) => setStory({ ...story, benefit: e.currentTarget.value })} />
        <Group justify="flex-end">
          <Button variant="default" onClick={onCancel}>{draft ? 'Descartar' : 'Cancelar'}</Button>
          <Button loading={loading} onClick={save}>{draft ? 'Confirmar User Story' : 'Guardar'}</Button>
        </Group>
      </Stack>
    </Card>
  )
}

function Criteria({ items, editable, send }) {
  const [text, setText] = useState('')
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)

  async function run(method, suffix, body, message) {
    setBusy(true)
    try {
      await send(method, `/criteria${suffix}`, body)
      notifySuccess(message)
      return true
    } catch (e) {
      notifyError(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  async function add() {
    if (!text.trim()) return notifyError('Escreve o critério antes de o adicionar.')
    if (await run('POST', '', { text }, 'Critério de aceitação adicionado.')) setText('')
  }

  async function save() {
    if (!editing.text.trim()) return notifyError('O critério não pode ficar vazio.')
    if (await run('PATCH', `/${editing.id}`, { text: editing.text }, 'Critério atualizado.')) setEditing(null)
  }

  return (
    <Card>
      <Text fw={600} mb="md">Critérios de aceitação</Text>
      <Stack gap="sm">
        {items.map((c, i) => (
          <Group key={c.id} align="flex-start" wrap="nowrap" gap="sm">
            <Text size="sm" c="dimmed" w={20}>{i + 1}.</Text>
            {editing?.id === c.id ? (
              <Group style={{ flex: 1 }} wrap="nowrap" gap="xs">
                <TextInput style={{ flex: 1 }} value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.currentTarget.value })} aria-label="Editar critério" />
                <Button size="xs" loading={busy} onClick={save}>Guardar</Button>
                <Button size="xs" variant="default" onClick={() => setEditing(null)}>Cancelar</Button>
              </Group>
            ) : (
              <Text size="sm" style={{ flex: 1 }}>{c.text}</Text>
            )}
            {editable && editing?.id !== c.id && (
              <Group gap={2} wrap="nowrap">
                <ActionIcon variant="subtle" color="gray" aria-label="Editar critério" onClick={() => setEditing(c)}><Icon name="edit" size={18} /></ActionIcon>
                <ActionIcon variant="subtle" color="red" aria-label="Remover critério" disabled={busy}
                  onClick={() => run('DELETE', `/${c.id}`, undefined, 'Critério removido.')}>
                  <Icon name="delete" size={18} />
                </ActionIcon>
              </Group>
            )}
          </Group>
        ))}
        {items.length === 0 && <Text size="sm" c="dimmed">Ainda sem critérios.</Text>}
      </Stack>
      {editable && (
        <Group mt="md" gap="xs" wrap="nowrap">
          <TextInput style={{ flex: 1 }} placeholder="Dado… quando… então…" value={text} onChange={(e) => setText(e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Enter' && add()} aria-label="Novo critério" />
          <Button variant="light" loading={busy} onClick={add}>Adicionar</Button>
        </Group>
      )}
    </Card>
  )
}

function StoryTab({ feature, storyData, decision, editable, send }) {
  const { request, story, criteria } = storyData
  const [mode, setMode] = useState(null) // 'edit' | 'manual'
  const [generating, setGenerating] = useState(false)
  const [aiError, setAiError] = useState(null)

  const requestPending = request && !APPROVED_REQUEST.includes(request.status)
  const draft = story?.state === 'draft'

  async function save(values) {
    await send(story ? 'PATCH' : 'POST', '', values)
    setMode(null)
  }

  async function generate() {
    setGenerating(true)
    setAiError(null)
    try {
      await send('POST', '/generate')
      notifySuccess('Rascunho gerado. Revê-o e confirma a User Story.')
    } catch (e) {
      setAiError(e.message)
    } finally {
      setGenerating(false)
    }
  }

  async function discard() {
    try {
      await send('DELETE', '')
      notifySuccess('Rascunho descartado.')
    } catch (e) {
      notifyError(e.message, 'Não foi possível descartar o rascunho')
    }
  }

  return (
    <Stack gap="lg">
      {feature.releaseName && feature.releaseObjective && (
        <Text size="sm" c="dimmed">
          Objetivo da release {feature.releaseName}: <Text span c="var(--mantine-color-text)" fw={500}>{feature.releaseObjective}</Text>
        </Text>
      )}
      {request && (
        <Text size="sm" c="dimmed">
          Pedido de origem: <Text span c="var(--mantine-color-text)" fw={500}>R-{request.id} · {request.title}</Text>
        </Text>
      )}
      {!story && !mode && (
        requestPending ? (
          <Alert color="yellow" variant="light" icon={<Icon name="warning" />} title="O pedido ainda não foi aprovado">
            <Text size="sm">A User Story só pode ser criada depois de o pedido R-{request.id} ser aprovado na análise de pedidos.</Text>
          </Alert>
        ) : (
          <Alert color="yellow" variant="light" icon={<Icon name="warning" />} title="Ainda não há requisitos definidos">
            <Text size="sm">Cria a User Story para que a equipa saiba exatamente o que desenvolver.</Text>
            {editable ? (
              <Group mt="md" gap="sm">
                <Button size="xs" color="violet" leftSection={<Icon name="auto_awesome" size={16} />} loading={generating} onClick={generate}>
                  Gerar com IA
                </Button>
                <Button size="xs" variant="default" disabled={generating} onClick={() => setMode('manual')}>Escrever manualmente</Button>
              </Group>
            ) : <Text size="sm" mt={4}>O Product Manager vai escrevê-la.</Text>}
          </Alert>
        )
      )}
      {aiError && !story && (
        <Alert color="red" variant="light" icon={<Icon name="error" />} title="Não foi possível gerar a User Story">
          <Text size="sm">{aiError}</Text>
        </Alert>
      )}
      {draft && editable && (
        <StoryEditor key={story.id} initial={story} draft onSave={(values) => send('POST', '/confirm', values)} onCancel={discard} />
      )}
      {mode === 'manual' && <StoryEditor initial={{ role: '', goal: '', benefit: '' }} onSave={save} onCancel={() => setMode(null)} />}
      {mode === 'edit' && <StoryEditor initial={story} onSave={save} onCancel={() => setMode(null)} />}
      {story && !mode && !(draft && editable) && (
        <Card>
          <Group justify="space-between" mb="sm">
            <Group gap="xs">
              <Text fw={600}>User Story</Text>
              {draft && <Badge color="violet" leftSection={<Icon name="auto_awesome" size={14} />}>Rascunho por confirmar</Badge>}
            </Group>
            {editable && !draft && <Button variant="subtle" size="xs" leftSection={<Icon name="edit" size={16} />} onClick={() => setMode('edit')}>Editar</Button>}
          </Group>
          <Text size="lg" lh={1.5}>
            Como <b>{story.role}</b>, quero <b>{story.goal}</b>, para <b>{story.benefit}</b>.
          </Text>
        </Card>
      )}
      {story && !draft && decision && <OfficialDecision decision={decision} />}
      {story && !draft && <Criteria items={criteria} editable={editable} send={send} />}
    </Stack>
  )
}

function statusColor(n) {
  if (n.late) return 'red'
  return featureStatus[n.status]?.color ?? 'gray'
}

function FeatureLink({ item, base }) {
  return (
    <Anchor component={Link} to={`${base}/features/${item.id}`} size="sm" display="block">
      F-{item.id} · {item.title}{item.late ? ' · atrasada' : ''}
    </Anchor>
  )
}

function Dependencies({ productId, featureId, base, canEdit }) {
  const scheme = useComputedColorScheme('light')
  const navigate = useNavigate()
  const path = `/products/${productId}/features/${featureId}/dependencies`
  const dependenciesApi = useApi(path)
  const [updated, setUpdated] = useState(null)
  const [choice, setChoice] = useState(null)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)

  if (dependenciesApi.loading) return <PageLoader rows={1} />
  if (dependenciesApi.error) {
    return (
      <Card>
        <Empty icon="error" title="Não foi possível carregar as dependências" description={dependenciesApi.error.message} />
      </Card>
    )
  }

  const { feature, dependsOn, affected, sprints, releases, links, candidates } = updated ?? dependenciesApi.data
  const hasNone = dependsOn.length === 0 && affected.length === 0
  const levels = Math.max(0, ...affected.map((f) => f.level))
  const columns = [dependsOn, [feature], ...Array.from({ length: levels }, (_, i) => affected.filter((f) => f.level === i + 1))]
  const all = [feature, ...dependsOn, ...affected]
  const lateUpstream = dependsOn.filter((f) => f.late)

  async function add() {
    if (!choice) return setError('Escolhe a funcionalidade de que esta depende.')
    setSaving(true)
    try {
      setUpdated(await api(path, { method: 'POST', body: { dependsOnId: Number(choice) } }))
      notifySuccess(`F-${feature.id} passa a depender de F-${choice}.`)
      setChoice(null)
      setError(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function remove(item) {
    try {
      setUpdated(await api(`${path}/${item.id}`, { method: 'DELETE' }))
      notifySuccess(`F-${feature.id} já não depende de F-${item.id}.`)
    } catch (err) {
      notifyError(err.message, 'Não foi possível remover a dependência')
    }
  }

  const nodes = columns.flatMap((list, column) => list.map((n, row) => {
    const current = n.id === feature.id
    return {
      id: String(n.id),
      position: { x: column * 280, y: row * 110 },
      data: {
        label: (
          <div style={{ textAlign: 'left' }}>
            <div style={{ fontFamily: 'var(--mantine-font-family-monospace)', fontSize: 11, opacity: 0.7 }}>F-{n.id}{n.late ? ' · atrasada' : ''}</div>
            <div style={{ fontSize: 13, fontWeight: 500, marginTop: 2 }}>{n.title}</div>
          </div>
        ),
      },
      sourcePosition: 'right',
      targetPosition: 'left',
      style: {
        width: 220,
        borderRadius: 10,
        padding: 10,
        cursor: current ? 'default' : 'pointer',
        background: 'var(--mantine-color-body)',
        color: 'var(--mantine-color-text)',
        border: `${current ? 2 : 1}px solid var(--mantine-color-${statusColor(n)}-${current ? 6 : 4})`,
        boxShadow: current ? '0 0 0 4px var(--mantine-color-stream-light)' : 'none',
      },
    }
  }))

  const flowEdges = links.map((l) => {
    const late = all.find((n) => n.id === l.dependsOnId)?.late
    return {
      id: `${l.dependsOnId}-${l.featureId}`,
      source: String(l.dependsOnId),
      target: String(l.featureId),
      animated: late,
      markerEnd: { type: MarkerType.ArrowClosed },
      style: { stroke: `var(--mantine-color-${late ? 'red-5' : 'gray-5'})`, strokeWidth: 1.5 },
    }
  })

  const impact = [
    ['Funcionalidades', affected.map((f) => <FeatureLink key={f.id} item={f} base={base} />)],
    ['Sprints', sprints.map((s) => <Text key={s.id} size="sm">{s.name}</Text>)],
    ['Releases', releases.map((r) => <Text key={r.id} size="sm">{r.name}</Text>)],
  ]

  const manage = (
    <Card>
      <Text fw={600} size="sm" mb="sm">Dependências</Text>
      <Text size="xs" c="dimmed">Depende de</Text>
      {dependsOn.map((f) => (
        <Group key={f.id} justify="space-between" wrap="nowrap">
          <FeatureLink item={f} base={base} />
          {canEdit && (
            <ActionIcon variant="subtle" color="gray" size="sm" aria-label={`Remover dependência de F-${f.id}`} onClick={() => remove(f)}>
              <Icon name="close" size={16} />
            </ActionIcon>
          )}
        </Group>
      ))}
      {dependsOn.length === 0 && <Text size="sm" c="dimmed">Nenhuma funcionalidade</Text>}
      <Text size="xs" c="dimmed" mt="sm">Dependem diretamente desta</Text>
      {affected.filter((f) => f.level === 1).map((f) => <FeatureLink key={f.id} item={f} base={base} />)}
      {!affected.some((f) => f.level === 1) && <Text size="sm" c="dimmed">Nenhuma funcionalidade</Text>}
      {canEdit && (
        <>
          <Select mt="md" placeholder={`F-${feature.id} depende de…`} searchable value={choice}
            data={candidates.map((c) => ({ value: String(c.id), label: `F-${c.id} · ${c.title}` }))}
            onChange={(v) => { setChoice(v); setError(null) }} aria-label="Funcionalidade de que depende" />
          {error && <Alert color="red" variant="light" mt="sm" icon={<Icon name="error" />}>{error}</Alert>}
          <Button fullWidth mt="sm" variant="light" loading={saving} onClick={add}>Adicionar dependência</Button>
        </>
      )}
    </Card>
  )

  if (hasNone) {
    return (
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
        <Card>
          <Empty icon="hub" title="Esta funcionalidade não tem dependências" />
        </Card>
        {manage}
      </SimpleGrid>
    )
  }

  return (
    <Stack gap="lg">
      {lateUpstream.length > 0 && (
        <Alert color="red" variant="light" icon={<Icon name="warning" />}>
          Depende de {lateUpstream.map((f) => `F-${f.id}`).join(', ')}, que está atrasada. O atraso pode chegar a esta funcionalidade.
        </Alert>
      )}
      <Card padding={0} h={340} style={{ overflow: 'hidden' }}>
        <ReactFlow
          nodes={nodes}
          edges={flowEdges}
          fitView
          fitViewOptions={{ padding: 0.15 }}
          colorMode={scheme}
          nodesConnectable={false}
          nodesDraggable={false}
          proOptions={{ hideAttribution: true }}
          onNodeClick={(_, n) => n.id !== String(feature.id) && navigate(`${base}/features/${n.id}`)}
        >
          <Background gap={20} size={1} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </Card>
      <Text size="xs" c="dimmed" mt={-8}>As setas apontam de uma funcionalidade para as que dependem dela. A vermelho estão as atrasadas. Clica num nó para o abrir.</Text>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
        <Card>
          <Group gap="xs" mb="sm">
            <Icon name="warning" size={18} style={{ color: `var(--mantine-color-${feature.late ? 'red' : 'yellow'}-6)` }} />
            <Text fw={600} size="sm">{feature.late ? 'Afetado pelo atraso desta funcionalidade' : 'Afetado se esta funcionalidade atrasar'}</Text>
          </Group>
          {feature.late && <Text size="xs" c="dimmed">A data de fim era {formatDate(feature.endDate)}.</Text>}
          {impact.map(([label, list]) => (
            <div key={label} style={{ marginTop: 10 }}>
              <Text size="xs" c="dimmed">{label}</Text>
              {list.length > 0 ? list : <Text size="sm" c="dimmed">Nenhum</Text>}
            </div>
          ))}
        </Card>
        {manage}
      </SimpleGrid>
    </Stack>
  )
}

function initials(name = '') {
  return name.split(' ').filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
}

function Composer({ placeholder, submitLabel, published = 'Comentário publicado.', onSubmit, onCancel, compact }) {
  const [text, setText] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  // a API valida o texto e as menções; se falhar, o erro aparece por baixo da caixa
  async function submit() {
    if (!text.trim()) return setError('Escreve alguma coisa antes de enviar.')
    setLoading(true)
    try {
      await onSubmit(text)
      notifySuccess(text.includes('@') ? `${published} As pessoas mencionadas foram notificadas.` : published)
      setText('')
    } catch (e) {
      if (e.field === 'body') setError(e.message)
      else notifyError(e.message, 'Comentário não publicado')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Stack gap="xs">
      <Textarea autosize minRows={compact ? 1 : 2} placeholder={placeholder} value={text} error={error}
        onChange={(e) => { setText(e.currentTarget.value); setError(null) }} aria-label={placeholder} />
      <Group justify="flex-end" gap="xs">
        {onCancel && <Button size="xs" variant="default" onClick={onCancel}>Cancelar</Button>}
        <Button size="xs" loading={loading} onClick={submit}>{submitLabel}</Button>
      </Group>
    </Stack>
  )
}

// resposta fixada pelo Product Manager, em destaque para toda a equipa
function OfficialDecision({ decision, onUnpin }) {
  return (
    <Paper p="md" withBorder style={{ borderColor: 'var(--mantine-color-teal-5)', background: 'var(--mantine-color-teal-light)' }}>
      <Group justify="space-between" mb={4}>
        <Group gap="xs">
          <Icon name="push_pin" size={18} filled style={{ color: 'var(--mantine-color-teal-7)' }} />
          <Text size="sm" fw={600}>Decisão oficial</Text>
        </Group>
        {onUnpin && (
          <Button variant="subtle" color="gray" size="compact-xs" onClick={onUnpin}>Desafixar</Button>
        )}
      </Group>
      <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{decision.body}</Text>
      <Text size="xs" c="dimmed" mt={6}>{decision.authorName} · {formatDateTime(decision.createdAt)}</Text>
    </Paper>
  )
}

function Discussion({ comments, hasStory, decision, canDecide, send }) {
  const [replyTo, setReplyTo] = useState(null)

  async function remove(id) {
    try {
      await send('DELETE', `/${id}`)
      notifySuccess('Comentário apagado.')
    } catch (e) {
      notifyError(e.message, 'Comentário não apagado')
    }
  }

  async function pin(id) {
    try {
      await send('PUT', `/${id}/official`)
      notifySuccess('Resposta fixada como decisão oficial. Toda a equipa a vê na User Story.')
    } catch (e) {
      notifyError(e.message, 'Resposta não fixada')
    }
  }

  async function unpin() {
    try {
      await send('DELETE', `/${decision.id}/official`)
      notifySuccess('Decisão oficial removida.')
    } catch (e) {
      notifyError(e.message, 'Decisão não removida')
    }
  }

  async function reply(parentId, body) {
    await send('POST', '', { body, parentId })
    setReplyTo(null)
  }

  if (!hasStory) {
    return (
      <Card>
        <Empty icon="forum" title="Ainda sem discussão" description="A discussão abre quando a User Story desta funcionalidade for criada." />
      </Card>
    )
  }

  return (
    <Stack gap="lg">
      {decision && <OfficialDecision decision={decision} onUnpin={canDecide ? unpin : null} />}
      {comments.map((c) => (
        <Card key={c.id}>
          <Group gap="sm" align="flex-start" wrap="nowrap">
            <Avatar size={32} radius="xl" color="stream">{initials(c.authorName)}</Avatar>
            <div style={{ flex: 1, minWidth: 0 }}>
              <Group justify="space-between" wrap="nowrap">
                <Group gap="xs"><Text size="sm" fw={600}>{c.authorName}</Text><Text size="xs" c="dimmed">{formatDateTime(c.createdAt)}</Text></Group>
                {c.mine && (
                  <ActionIcon variant="subtle" color="gray" size="sm" aria-label="Apagar comentário" onClick={() => remove(c.id)}>
                    <Icon name="delete" size={16} />
                  </ActionIcon>
                )}
              </Group>
              <Text size="sm" mt={2} style={{ whiteSpace: 'pre-wrap' }}>{c.body}</Text>
              <Stack gap="sm" mt="sm" pl="md" style={{ borderLeft: '2px solid var(--ws-border)' }}>
                {c.replies.map((r) => (
                  <Group key={r.id} gap="sm" align="flex-start" wrap="nowrap">
                    <Avatar size={26} radius="xl" color="teal">{initials(r.authorName)}</Avatar>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Group justify="space-between" wrap="nowrap">
                        <Group gap="xs">
                          <Text size="sm" fw={600}>{r.authorName}</Text>
                          <Text size="xs" c="dimmed">{formatDateTime(r.createdAt)}</Text>
                          {r.isOfficial && <Badge size="xs" color="teal">Decisão oficial</Badge>}
                        </Group>
                        {r.mine && (
                          <ActionIcon variant="subtle" color="gray" size="sm" aria-label="Apagar resposta" onClick={() => remove(r.id)}>
                            <Icon name="delete" size={16} />
                          </ActionIcon>
                        )}
                      </Group>
                      <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{r.body}</Text>
                      {canDecide && r.mine && !r.isOfficial && (
                        <Button variant="subtle" size="compact-xs" mt={4} leftSection={<Icon name="push_pin" size={14} />} onClick={() => pin(r.id)}>
                          Fixar como decisão oficial
                        </Button>
                      )}
                    </div>
                  </Group>
                ))}
                {replyTo === c.id ? (
                  <Composer compact placeholder="Escreve a resposta" submitLabel="Responder" published="Resposta publicada."
                    onSubmit={(body) => reply(c.id, body)} onCancel={() => setReplyTo(null)} />
                ) : (
                  <Button variant="subtle" size="compact-sm" w="fit-content" leftSection={<Icon name="reply" size={16} />} onClick={() => setReplyTo(c.id)}>
                    Responder
                  </Button>
                )}
              </Stack>
            </div>
          </Group>
        </Card>
      ))}
      <Card>
        <Text fw={600} size="sm" mb="xs">Nova dúvida ou comentário</Text>
        <Composer placeholder="Escreve @ e o nome para mencionar alguém (ex.: @Rui)" submitLabel="Comentar"
          onSubmit={(body) => send('POST', '', { body })} />
      </Card>
    </Stack>
  )
}

function History({ feature, productId, featureId }) {
  const versionsApi = useApi(`/products/${productId}/features/${featureId}/story/versions`)
  const versions = versionsApi.data ?? []
  return (
    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
      <Card>
        <Text fw={600} mb="md">Versões dos requisitos</Text>
        {versionsApi.loading && <Text size="sm" c="dimmed">A carregar as versões…</Text>}
        {versionsApi.error && <Text size="sm" c="red">{versionsApi.error.message}</Text>}
        <Timeline active={0} bulletSize={22}>
          {versions.map((v) => (
            <Timeline.Item key={v.id} title={<Text size="sm" fw={500}>v{v.version} · {v.change}</Text>}>
              <Text size="xs" c="dimmed">{v.changedBy} · {formatDate(v.createdAt)}</Text>
              <Text size="xs" mt={4}>Como {v.role}, quero {v.goal}, para {v.benefit}.</Text>
              {v.criteria.map((c, i) => <Text key={i} size="xs" c="dimmed">• {c}</Text>)}
            </Timeline.Item>
          ))}
        </Timeline>
        {!versionsApi.loading && !versionsApi.error && versions.length === 0 && (
          <Text size="sm" c="dimmed">Ainda não há User Story, por isso não há versões.</Text>
        )}
      </Card>
      <Card>
        <Text fw={600} mb="md">Mudanças de estado</Text>
        <Timeline active={0} bulletSize={22}>
          {feature.statusLog.map((s) => (
            <Timeline.Item key={`${s.changedAt}-${s.status}`} title={<Text size="sm" fw={500}>{featureStatus[s.status].label}</Text>}>
              <Text size="xs" c="dimmed">{s.changedBy} · {formatDate(s.changedAt)}</Text>
            </Timeline.Item>
          ))}
          {feature.statusLog.length === 0 && <Text size="sm" c="dimmed">Ainda sem mudanças de estado.</Text>}
        </Timeline>
      </Card>
      <Card>
        <Text fw={600} mb="md">Mudanças de equipa</Text>
        <Timeline active={0} bulletSize={22}>
          {feature.teamLog.map((c) => (
            <Timeline.Item key={c.changedAt} title={<Text size="sm" fw={500}>{c.fromTeam ?? 'Sem equipa'} → {c.toTeam ?? 'Sem equipa'}</Text>}>
              <Text size="xs" c="dimmed">{c.changedBy} · {formatDateTime(c.changedAt)}</Text>
            </Timeline.Item>
          ))}
        </Timeline>
        {feature.teamLog.length === 0 && <Text size="sm" c="dimmed">Ainda sem mudanças de equipa.</Text>}
      </Card>
    </SimpleGrid>
  )
}

function EditableHeader({ feature, editable, onSave }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState({ title: feature.title, description: feature.description ?? '' })
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  async function save() {
    if (!draft.title.trim()) return setError('O título não pode ficar vazio')
    setLoading(true)
    try {
      await onSave(draft)
      notifySuccess('Funcionalidade atualizada.')
      setEditing(false)
    } catch (e) {
      if (e.field === 'title') setError(e.message)
      else notifyError(e.message, 'Funcionalidade não atualizada')
    } finally {
      setLoading(false)
    }
  }

  if (editing) {
    return (
      <Stack gap="sm" style={{ flex: '1 1 400px' }}>
        <TextInput size="md" value={draft.title} error={error} aria-label="Título" data-autofocus
          onChange={(e) => { setDraft({ ...draft, title: e.currentTarget.value }); setError(null) }} />
        <Textarea autosize minRows={2} value={draft.description} placeholder="Descrição" aria-label="Descrição"
          onChange={(e) => setDraft({ ...draft, description: e.currentTarget.value })} />
        <Group gap="xs">
          <Button size="xs" loading={loading} onClick={save}>Guardar</Button>
          <Button size="xs" variant="default" onClick={() => setEditing(false)}>Cancelar</Button>
        </Group>
      </Stack>
    )
  }

  return (
    <div style={{ flex: '1 1 400px', minWidth: 0 }}>
      <Group gap="xs" wrap="nowrap" align="flex-start">
        <Title order={1} size="h2">{feature.title}</Title>
        {editable && (
          <Tooltip label="Editar título e descrição">
            <ActionIcon variant="subtle" color="gray" mt={4} aria-label="Editar título e descrição"
              onClick={() => { setDraft({ title: feature.title, description: feature.description ?? '' }); setError(null); setEditing(true) }}>
              <Icon name="edit" size={18} />
            </ActionIcon>
          </Tooltip>
        )}
      </Group>
      <Text c={feature.description ? 'dimmed' : 'dimmed'} fs={feature.description ? undefined : 'italic'} mt={6} maw={720}>
        {feature.description ?? 'Sem descrição.'}
      </Text>
    </div>
  )
}

export default function FeatureDetail() {
  const { featureId } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { role, base, productId } = useProduct()
  const meId = getUser()?.id
  const featurePath = `/products/${productId}/features/${featureId}`
  const featureApi = useApi(featurePath)

  const storyPath = `${featurePath}/story`
  const storyApi = useApi(storyPath)
  const [storyUpdated, setStoryUpdated] = useState(null)
  const commentsPath = `${featurePath}/comments`
  const commentsApi = useApi(commentsPath)
  const [commentsUpdated, setCommentsUpdated] = useState(null)
  const teamsApi = useApi(`/products/${productId}/teams`)
  const [teamsUpdated, setTeamsUpdated] = useState(null)
  const membersApi = useApi(`/products/${productId}/members`)
  const sprintsApi = useApi(`/products/${productId}/sprints`)
  const releasesApi = useApi(`/products/${productId}/releases`)
  const metricsApi = useApi(`/products/${productId}/metrics`)
  const [updated, setUpdated] = useState(null)
  const [changing, setChanging] = useState(false)
  const [archiveOpened, archiveModal] = useDisclosure(false)
  const [archiving, setArchiving] = useState(false)

  if (featureApi.loading || storyApi.loading || commentsApi.loading) return <PageLoader rows={2} />

  if (featureApi.error) {
    return (
      <Card>
        <Empty icon="search_off" title="Funcionalidade não encontrada" description={featureApi.error.message}>
          <Button component={Link} to={`${base}/sprints`} variant="light">Voltar ao board</Button>
        </Empty>
      </Card>
    )
  }

  const feature = { ...(updated ?? featureApi.data) }
  const archived = Boolean(feature.archivedAt)
  const times = metricsApi.data?.features.find((t) => String(t.id) === String(feature.id))

  const storyData = storyUpdated ?? storyApi.data ?? { request: null, story: null, criteria: [] }
  feature.userStory = storyData.story
  feature.criteria = storyData.criteria
  const origin = storyData.request
  feature.request = origin && {
    id: `R-${origin.id}`,
    requestId: origin.id,
    text: origin.description,
    customer: origin.authorName,
    submittedAt: formatDate(origin.createdAt),
  }
  const hasStory = Boolean(storyData.story)
  const comments = commentsUpdated ?? commentsApi.data ?? []
  const decision = comments.flatMap((c) => c.replies).find((r) => r.isOfficial) ?? null
  const nextStatus = feature.nextStatus
  const canEdit = can(role, 'editFeature')


  async function sendStory(method, suffix, body) {
    setStoryUpdated(await api(`${storyPath}${suffix}`, { method, body }))
  }

  async function sendComment(method, suffix, body) {
    setCommentsUpdated(await api(`${commentsPath}${suffix}`, { method, body }))
  }

  async function reloadFeature() {
    setUpdated(await api(featurePath))
  }

  async function changeTeam(teamId, confirm) {
    setUpdated(await api(`${featurePath}/team`, { method: 'PATCH', body: { teamId, confirm } }))
    setTeamsUpdated(await api(`/products/${productId}/teams`))
  }

  async function changeStatus(status) {
    setChanging(true)
    try {
      setUpdated(await api(`${featurePath}/status`, { method: 'PATCH', body: { status } }))
      notifySuccess(`Estado alterado para "${featureStatus[status].label}". Registado com data e autor.`)
    } catch (error) {
      notifyError(error.message, error.status === 403 ? 'Acesso negado' : 'Não foi possível mudar o estado')
    } finally {
      setChanging(false)
    }
  }

  async function changeSprint(sprintId, confirm) {
    if (feature.sprintId && String(feature.sprintId) !== sprintId && !confirm) {
      await api(`/products/${productId}/sprints/${feature.sprintId}/features/${feature.id}`, { method: 'DELETE' })
      await reloadFeature()
    }
    if (sprintId) {
      await api(`/products/${productId}/sprints/${sprintId}/features`, { method: 'POST', body: { featureId: Number(feature.id), confirm } })
    }
    await reloadFeature()
  }

  async function changeRelease(releaseId) {
    if (feature.releaseId && String(feature.releaseId) !== releaseId) {
      await api(`/products/${productId}/releases/${feature.releaseId}/features/${feature.id}`, { method: 'DELETE' })
      await reloadFeature()
    }
    if (releaseId) {
      await api(`/products/${productId}/releases/${releaseId}/features`, { method: 'POST', body: { featureId: Number(feature.id) } })
    }
    await reloadFeature()
  }

  async function archive() {
    setArchiving(true)
    try {
      await api(`${featurePath}/archive`, { method: 'POST' })
      notifySuccess(`"${feature.title}" foi arquivada.`)
      navigate(`${base}/backlog`)
    } catch (e) {
      notifyError(e.message, 'Não foi possível arquivar')
      setArchiving(false)
    }
  }

  const editable = !archived

  return (
    <>
      <Breadcrumbs mb="md" separator={<Icon name="chevron_right" size={16} />}>
        <Anchor component={Link} to={`${base}/backlog`} size="sm">Backlog</Anchor>
        <Text size="sm" c="dimmed" ff="monospace">F-{feature.id}</Text>
      </Breadcrumbs>

      {archived && (
        <Alert color="gray" variant="light" icon={<Icon name="archive" />} title="Funcionalidade arquivada" mb="lg">
          Foi arquivada a {formatDate(feature.archivedAt)}. Já não aparece no backlog nem no board e não pode ser alterada.
        </Alert>
      )}

      <Group justify="space-between" align="flex-start" mb="xl" gap="md">
        <EditableHeader key={feature.id} feature={feature} editable={canEdit && editable}
          onSave={async (d) => setUpdated(await api(featurePath, { method: 'PATCH', body: d }))} />
        <Group gap="xs">
          {editable && feature.canChangeStatus && nextStatus && (
            <Button rightSection={<Icon name="arrow_forward" size={18} />} loading={changing} onClick={() => changeStatus(nextStatus)}>
              Passar a {featureStatus[nextStatus].label}
            </Button>
          )}
          <Menu position="bottom-end" width={220}>
            <Menu.Target>
              <ActionIcon variant="default" size="lg" aria-label="Mais ações"><Icon name="more_horiz" size={20} /></ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item leftSection={<Icon name="link" size={18} />}
                onClick={() => { navigator.clipboard?.writeText(window.location.href); notifySuccess('Link copiado.') }}>
                Copiar link
              </Menu.Item>
              <Menu.Item leftSection={<Icon name="view_kanban" size={18} />} component={Link} to={`${base}/sprints`}>Ver no board</Menu.Item>
              {canEdit && editable && (
                <>
                  <Menu.Divider />
                  <Menu.Item color="red" leftSection={<Icon name="archive" size={18} />} onClick={archiveModal.open}>Arquivar</Menu.Item>
                </>
              )}
            </Menu.Dropdown>
          </Menu>
        </Group>
      </Group>

      <Grid gutter="xl">
        <Grid.Col span={{ base: 12, lg: 8 }} order={{ base: 2, lg: 1 }}>
          <Tabs defaultValue={searchParams.get('tab') ?? 'trace'} keepMounted={false}>
            <Tabs.List mb="lg">
              <Tabs.Tab value="trace" leftSection={<Icon name="account_tree" size={18} />}>Rastreabilidade</Tabs.Tab>
              <Tabs.Tab value="story" leftSection={<Icon name="description" size={18} />}
                rightSection={!hasStory && <span style={{ width: 6, height: 6, borderRadius: 9, background: 'var(--mantine-color-yellow-6)' }} />}>
                User Story
              </Tabs.Tab>
              <Tabs.Tab value="deps" leftSection={<Icon name="hub" size={18} />}>Dependências</Tabs.Tab>
              <Tabs.Tab value="talk" leftSection={<Icon name="forum" size={18} />}
                rightSection={<Badge size="xs" variant="light" circle>{comments.length}</Badge>}>Discussão</Tabs.Tab>
              <Tabs.Tab value="history" leftSection={<Icon name="history" size={18} />}>Histórico</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="trace"><Traceability feature={feature} hasStory={hasStory} times={times} /></Tabs.Panel>
            <Tabs.Panel value="story"><StoryTab feature={feature} storyData={storyData} decision={decision} editable={can(role, 'story')} send={sendStory} /></Tabs.Panel>
            <Tabs.Panel value="deps"><Dependencies productId={productId} featureId={featureId} base={base} canEdit={can(role, 'dependencies')} /></Tabs.Panel>
            <Tabs.Panel value="talk"><Discussion comments={comments} hasStory={hasStory} decision={decision} canDecide={can(role, 'decision')} send={sendComment} /></Tabs.Panel>
            <Tabs.Panel value="history"><History feature={feature} productId={productId} featureId={featureId} /></Tabs.Panel>
          </Tabs>
        </Grid.Col>
        <Grid.Col span={{ base: 12, lg: 4 }} order={{ base: 1, lg: 2 }}>
          <Card style={{ position: 'sticky', top: 24 }}>
            <Group justify="space-between" mb="sm">
              <Text fw={600}>Propriedades</Text>
              <StatusBadge status={feature.status} kind="feature" size="sm" />
            </Group>
            <FeatureProperties feature={feature} role={role} base={base} meId={meId}
              teams={teamsUpdated ?? teamsApi.data} members={membersApi.data} sprints={sprintsApi.data} releases={releasesApi.data}
              {...(editable ? {
                onStatusChange: changeStatus,
                onTeamChange: changeTeam,
                onAssigneeChange: async (assigneeId) => setUpdated(await api(`${featurePath}/assignee`, { method: 'PATCH', body: { assigneeId } })),
                onSprintChange: changeSprint,
                onReleaseChange: changeRelease,
                onEstimate: async (storyPoints) => setUpdated(await api(`${featurePath}/estimate`, { method: 'PATCH', body: { storyPoints } })),
                onPriority: async (changes) => { await api(`${featurePath}/priority`, { method: 'PATCH', body: changes }); await reloadFeature() },
              } : {})} />
          </Card>
        </Grid.Col>
      </Grid>

      <Modal opened={archiveOpened} onClose={archiveModal.close} title="Arquivar funcionalidade">
        <Stack>
          <Text size="sm">
            "{feature.title}" sai do backlog, do board e da carga da equipa. Se ainda não estiver concluída, sai também do sprint
            e da release. O pedido de origem, a User Story, a discussão e o histórico continuam guardados.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={archiveModal.close}>Cancelar</Button>
            <Button color="red" loading={archiving} onClick={archive}>Arquivar</Button>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}