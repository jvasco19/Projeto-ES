import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Anchor, Badge, Button, Divider, Group, Modal, NumberInput, Select, Stack, Text } from '@mantine/core'
import { notifyError, notifySuccess } from '../lib/feedback.jsx'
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

export function FeatureProperties({ feature, role, base, teams, onChange, onStatusChange, onTeamChange }) {
  function set(changes, message) {
    onChange({ ...feature, ...changes })
    notifySuccess(message)
  }

  const statusIndex = featureFlow.indexOf(feature.status)
  const allowed = feature.allowedStatuses ?? featureFlow.filter((s, i) => Math.abs(i - statusIndex) === 1)
  const statusOptions = featureFlow.map((s) => ({
    value: s,
    label: featureStatus[s].label,
    disabled: s !== feature.status && !allowed.includes(s),
  }))
  const canChangeStatus = Boolean(onStatusChange) && (feature.canChangeStatus ?? can(role, 'status'))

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
        {feature.assigneeName !== undefined ? (
          <Text size="sm" c={feature.assigneeName ? undefined : 'dimmed'}>{feature.assigneeName ?? 'Sem responsável'}</Text>
        ) : (
          <div style={{ width: 180 }}>
            <MemberPicker
              variant="field"
              value={feature.assignee}
              team={feature.team}
              canAssignOthers={can(role, 'assign')}
              canSelfAssign={can(role, 'selfAssign')}
              onChange={(id) => set({ assignee: id }, id ? 'Responsável atualizado.' : 'Funcionalidade sem responsável.')}
            />
          </div>
        )}
      </Row>
      <Row label="Equipa">
        {teams && onTeamChange && can(role, 'assignTeam') ? (
          <TeamSelect feature={feature} teams={teams} onTeamChange={onTeamChange} />
        ) : (
          <Text size="sm" c={feature.team ? undefined : 'dimmed'}>{feature.team ?? 'Por atribuir'}</Text>
        )}
      </Row>
      <Divider my={6} />
      <Row label="Sprint">
        <Select size="xs" w={160} placeholder="Sem sprint" clearable disabled={!can(role, 'sprintPlan')} aria-label="Sprint"
          data={['Sprint 14', 'Sprint 15']} value={feature.sprint}
          onChange={(v) => set({ sprint: v }, v ? `Adicionada ao ${v}.` : 'Retirada do sprint.')} />
      </Row>
      <Row label="Release">
        <Select size="xs" w={160} placeholder="Sem release" clearable disabled={!can(role, 'releases')} aria-label="Release"
          data={['v3.0', 'v3.1', 'v3.2']} value={feature.release}
          onChange={(v) => set({ release: v }, v ? `Planeada para a release ${v}.` : 'Retirada da release.')} />
      </Row>
      <Row label="Story points">
        <Select size="xs" w={160} placeholder="Por estimar" disabled={!can(role, 'estimate')} aria-label="Story points"
          data={fibonacci} value={feature.storyPoints ? String(feature.storyPoints) : null}
          onChange={(v) => set({ storyPoints: Number(v) }, 'Estimativa guardada.')} />
      </Row>
      <Row label="Impacto · Esforço">
        <Group gap={6} wrap="nowrap">
          {['impact', 'effort'].map((key) => (
            <NumberInput key={key} size="xs" w={64} min={1} max={10} allowDecimal={false} clampBehavior="none" hideControls
              disabled={!can(role, 'priority')} defaultValue={feature[key]} aria-label={key === 'impact' ? 'Impacto' : 'Esforço'}
              onBlur={(e) => {
                const v = Number(e.currentTarget.value)
                if (v === feature[key]) return
                if (!Number.isInteger(v) || v < 1 || v > 10) {
                  e.currentTarget.value = feature[key]
                  return notifyError('Usa um número inteiro de 1 a 10. A prioridade manteve-se.', 'Valor inválido')
                }
                set({ [key]: v }, 'Prioridade atualizada.')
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
      {feature.createdAt && <Row label="Criada em"><Text size="sm">{feature.createdAt}</Text></Row>}
    </Stack>
  )
}