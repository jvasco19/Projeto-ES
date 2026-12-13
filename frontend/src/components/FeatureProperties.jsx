import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Anchor, Badge, Button, Divider, Group, Modal, NumberInput, Select, Stack, Text } from '@mantine/core'
import { notifyError, notifySuccess } from '../lib/feedback.jsx'
import { formatDate } from '../lib/format.js'
import { can, featureFlow, featureStatus, fibonacci } from '../lib/labels.js'
import { MemberPicker } from './MemberPicker.jsx'

function Row({ label, children }) {
  return (
    <Group justify="space-between" wrap="nowrap" gap="md" mih={36}>
      <Text size="sm" c="dimmed" w={110} style={{ flexShrink: 0 }}>{label}</Text>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'flex-end' }}>{children}</div>
    </Group>
  )
}

// equipa com a carga atual; se passar a capacidade, pede confirmação antes de atribuir
function TeamSelect({ feature, teams, onTeamChange }) {
  const [pending, setPending] = useState(null)
  const [saving, setSaving] = useState(false)

  const points = feature.status === 'done' ? 0 : (feature.storyPoints ?? 0)

  async function assign(team, confirm) {
    setSaving(true)
    try {
      await onTeamChange(team.id, confirm)
      notifySuccess(feature.team ? `Equipa mudou de ${feature.team} para ${team.name}. Registado no histórico.` : `Atribuída à equipa ${team.name}.`)
      setPending(null)
    } catch (e) {
      if (e.field === 'confirm') setPending(team)
      else notifyError(e.message, 'Equipa não atribuída')
    } finally {
      setSaving(false)
    }
  }

  function choose(value) {
    const team = teams.find((t) => String(t.id) === value)
    if (!team || team.name === feature.team) return
    const overloaded = team.load >= team.capacity || team.load + points > team.capacity
    if (overloaded) setPending(team)
    else assign(team, false)
  }

  return (
    <>
      <Select size="xs" w={160} placeholder="Por atribuir" aria-label="Equipa" allowDeselect={false}
        data={teams.map((t) => ({ value: String(t.id), label: `${t.name} · ${t.load}/${t.capacity} pts` }))}
        value={feature.teamId ? String(feature.teamId) : null}
        onChange={choose} />
      <Modal opened={!!pending} onClose={() => setPending(null)} title="Equipa sobrecarregada">
        {pending && (
          <Stack>
            <Text size="sm">
              A equipa {pending.name} já tem {pending.load} de {pending.capacity} pontos. Com esta funcionalidade
              ({points} pontos) fica com {pending.load + points} de {pending.capacity}.
            </Text>
            <Text size="sm">Queres atribuí-la mesmo assim?</Text>
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setPending(null)}>Cancelar</Button>
              <Button color="yellow" loading={saving} onClick={() => assign(pending, true)}>Atribuir mesmo assim</Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </>
  )
}

function ConfirmableSelect({ label, placeholder, data, value, disabled, onSave, successMessage }) {
  const [pending, setPending] = useState(null)
  const [saving, setSaving] = useState(false)

  async function save(next, confirm) {
    setSaving(true)
    try {
      await onSave(next, confirm)
      notifySuccess(successMessage(next))
      setPending(null)
    } catch (e) {
      if (e.field === 'confirm') setPending({ value: next, message: e.message })
      else notifyError(e.message, `${label} não alterado`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Select size="xs" w={160} placeholder={placeholder} clearable disabled={disabled || saving} aria-label={label}
        data={data} value={value} onChange={(v) => v !== value && save(v, false)} />
      <Modal opened={!!pending} onClose={() => setPending(null)} title="Acima da capacidade">
        {pending && (
          <Stack>
            <Text size="sm">{pending.message}</Text>
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setPending(null)}>Cancelar</Button>
              <Button color="yellow" loading={saving} onClick={() => save(pending.value, true)}>Guardar mesmo assim</Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </>
  )
}

function withCurrent(options, id, name) {
  if (!id || options.some((o) => o.value === String(id))) return options
  return [{ value: String(id), label: name }, ...options]
}

export function FeatureProperties({
  feature, role, base, teams, members, sprints, releases, meId,
  onStatusChange, onTeamChange, onAssigneeChange, onSprintChange, onReleaseChange, onEstimate, onPriority,
}) {
  async function run(action, message, failTitle) {
    try {
      await action()
      notifySuccess(message)
    } catch (e) {
      notifyError(e.message, failTitle)
    }
  }

  const statusIndex = featureFlow.indexOf(feature.status)
  const allowed = feature.allowedStatuses ?? featureFlow.filter((s, i) => Math.abs(i - statusIndex) === 1)
  const statusOptions = featureFlow.map((s) => ({
    value: s,
    label: featureStatus[s].label,
    disabled: s !== feature.status && !allowed.includes(s),
  }))
  const canChangeStatus = Boolean(onStatusChange) && (feature.canChangeStatus ?? can(role, 'status'))
  // só os developers da equipa podem ser responsáveis
  const teamMembers = (members ?? []).filter((m) => m.role === 'developer' && feature.teamId && String(m.teamId) === String(feature.teamId))
  const myTeamId = (members ?? []).find((m) => String(m.id) === String(meId))?.teamId
  const canSelfAssign = can(role, 'selfAssign') && Boolean(feature.teamId) && String(myTeamId) === String(feature.teamId)
  const sprintOptions = withCurrent(
    (sprints ?? []).filter((s) => s.state === 'planned').map((s) => ({ value: String(s.id), label: s.name })),
    feature.sprintId, feature.sprintName,
  )
  const releaseOptions = withCurrent(
    (releases ?? []).filter((r) => r.status !== 'done').map((r) => ({ value: String(r.id), label: r.name })),
    feature.releaseId, feature.releaseName,
  )

  return (
    <Stack gap={4}>
      <Row label="Estado">
        {canChangeStatus ? (
          <Select size="xs" w={160} data={statusOptions} value={feature.status} allowDeselect={false} aria-label="Estado"
            onChange={(v) => v && v !== feature.status && onStatusChange(v)} />
        ) : (
          <Badge color={featureStatus[feature.status]?.color ?? 'gray'}>{featureStatus[feature.status]?.label ?? feature.status}</Badge>
        )}
      </Row>
      <Row label="Responsável">
        <div style={{ width: 180 }}>
          <MemberPicker
            value={feature.assigneeId}
            valueName={feature.assigneeName}
            members={teamMembers}
            meId={meId}
            teamName={feature.teamName}
            canAssignOthers={Boolean(onAssigneeChange) && can(role, 'assign')}
            canSelfAssign={Boolean(onAssigneeChange) && canSelfAssign}
            onChange={(id) => run(() => onAssigneeChange(id), id ? 'Responsável atualizado.' : 'Funcionalidade sem responsável.', 'Responsável não alterado')}
          />
        </div>
      </Row>
      <Row label="Equipa">
        {teams && onTeamChange && can(role, 'assignTeam') ? (
          <TeamSelect feature={{ ...feature, team: feature.teamName }} teams={teams} onTeamChange={onTeamChange} />
        ) : (
          <Text size="sm" c={feature.teamName ? undefined : 'dimmed'}>{feature.teamName ?? 'Por atribuir'}</Text>
        )}
      </Row>
      <Divider my={6} />
      <Row label="Sprint">
        {onSprintChange && can(role, 'sprintPlan') ? (
          <ConfirmableSelect label="Sprint" placeholder="Sem sprint" data={sprintOptions}
            value={feature.sprintId ? String(feature.sprintId) : null}
            onSave={onSprintChange}
            successMessage={(v) => (v ? `Adicionada ao ${sprintOptions.find((o) => o.value === v)?.label}.` : 'Retirada do sprint.')} />
        ) : (
          <Text size="sm" c={feature.sprintName ? undefined : 'dimmed'}>{feature.sprintName ?? 'Sem sprint'}</Text>
        )}
      </Row>
      <Row label="Release">
        {onReleaseChange && can(role, 'releases') ? (
          <ConfirmableSelect label="Release" placeholder="Sem release" data={releaseOptions}
            value={feature.releaseId ? String(feature.releaseId) : null}
            onSave={(v) => onReleaseChange(v)}
            successMessage={(v) => (v ? `Planeada para a release ${releaseOptions.find((o) => o.value === v)?.label}.` : 'Retirada da release.')} />
        ) : (
          <Text size="sm" c={feature.releaseName ? undefined : 'dimmed'}>{feature.releaseName ?? 'Sem release'}</Text>
        )}
      </Row>
      <Row label="Story points">
        <Select size="xs" w={160} placeholder="Por estimar" clearable disabled={!onEstimate || !can(role, 'estimate')} aria-label="Story points"
          data={fibonacci} value={feature.storyPoints ? String(feature.storyPoints) : null}
          onChange={(v) => run(() => onEstimate(v ? Number(v) : null), v ? 'Estimativa guardada.' : 'Estimativa retirada.', 'Estimativa não guardada')} />
      </Row>
      <Row label="Impacto · Esforço">
        <Group gap={6} wrap="nowrap">
          {['impact', 'effort'].map((key) => (
            <NumberInput key={`${key}-${feature[key]}`} size="xs" w={64} min={1} max={10} allowDecimal={false} clampBehavior="none" hideControls
              disabled={!onPriority || !can(role, 'priority')} defaultValue={feature[key] ?? ''} aria-label={key === 'impact' ? 'Impacto' : 'Esforço'}
              onBlur={(e) => {
                const text = e.currentTarget.value
                const v = Number(text)
                if (text === '' || v === feature[key]) return
                if (!Number.isInteger(v) || v < 1 || v > 10) {
                  e.currentTarget.value = feature[key] ?? ''
                  return notifyError('Usa um número inteiro de 1 a 10. A prioridade manteve-se.', 'Valor inválido')
                }
                run(() => onPriority({ [key]: v }), 'Prioridade atualizada.', 'Prioridade não guardada')
              }} />
          ))}
        </Group>
      </Row>
      <Divider my={6} />
      <Row label="Pedido de origem">
        {feature.request ? (
          <Anchor component={Link} to={`${base}/requests?pedido=${feature.request.requestId}&filtro=todos`} size="sm">
            {feature.request.id}
          </Anchor>
        ) : <Text size="sm" c="dimmed">Criada pela equipa</Text>}
      </Row>
      {feature.createdAt && <Row label="Criada em"><Text size="sm">{formatDate(feature.createdAt)}</Text></Row>}
    </Stack>
  )
}
