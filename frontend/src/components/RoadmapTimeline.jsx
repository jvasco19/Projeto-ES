import { useState } from 'react'
import dayjs from 'dayjs'
import { useDroppable } from '@dnd-kit/core'
import { Box, Group, Popover, Progress, Text, Tooltip, UnstyledButton } from '@mantine/core'
import { useElementSize } from '@mantine/hooks'
import { formatDate, formatRange } from '../lib/format.js'
import { featureStatus } from '../lib/labels.js'
import { Icon } from './Icon.jsx'

const LEFT = 260
const HEADER = 44
const MILESTONE_ROW = 30
const ROW = 64

function pct(date, start, totalDays) {
  return (dayjs(date).diff(start, 'day') / totalDays) * 100
}

function visibleIn(feature, start, totalDays) {
  return pct(feature.endDate, start, totalDays) >= 0 && pct(feature.startDate, start, totalDays) <= 100
}

function FeatureBar({ feature, index, start, totalDays, width, locked, onCommit, onOpen }) {
  const [drag, setDrag] = useState(null)
  const s = drag?.start ?? feature.startDate
  const e = drag?.end ?? feature.endDate
  const left = Math.max(0, pct(s, start, totalDays))
  const barWidth = Math.max(0, Math.min(100, pct(e, start, totalDays)) - left)
  const color = feature.late ? 'red' : feature.status === 'done' ? 'green' : 'stream'
  const tip = [
    `${featureStatus[feature.status].label} · ${feature.progress}%`,
    feature.note,
    locked ? 'Só o Project Manager muda as datas' : 'Arrasta para mudar as datas',
  ].filter(Boolean).join(' · ')

  function down(ev, mode) {
    if (locked || ev.button !== 0) return
    ev.stopPropagation()
    ev.preventDefault()
    try {
      ev.currentTarget.setPointerCapture(ev.pointerId)
    } catch {
      ev.preventDefault()
    }
    setDrag({ mode, x: ev.clientX, moved: false, start: feature.startDate, end: feature.endDate })
  }

  function move(ev) {
    if (!drag || !width) return
    const days = Math.round(((ev.clientX - drag.x) / width) * totalDays)
    let ns = dayjs(feature.startDate)
    let ne = dayjs(feature.endDate)
    if (drag.mode !== 'end') ns = ns.add(days, 'day')
    if (drag.mode !== 'start') ne = ne.add(days, 'day')
    if (ne.diff(ns, 'day') < 3) return
    setDrag({ ...drag, moved: drag.moved || days !== 0, start: ns.format('YYYY-MM-DD'), end: ne.format('YYYY-MM-DD') })
  }

  function up() {
    if (!drag) return
    if (drag.moved) onCommit(drag.start, drag.end)
    else onOpen()
    setDrag(null)
  }

  const handle = (side) => (
    <div onPointerDown={(ev) => down(ev, side)} aria-hidden="true" className="rm-handle"
      style={{ position: 'absolute', top: 0, bottom: 0, [side === 'start' ? 'left' : 'right']: -6, width: 14, cursor: 'ew-resize', zIndex: 2 }} />
  )

  return (
    <div style={{ position: 'absolute', top: index * ROW + 10, left: `${left}%`, width: `${barWidth}%`, minWidth: 24 }}>
      <UnstyledButton onClick={onOpen} style={{ whiteSpace: 'nowrap', display: 'block' }}>
        <Text size="sm" fw={500} className="rm-feature-title">{feature.title}</Text>
      </UnstyledButton>
      <Tooltip label={tip} openDelay={300} disabled={!!drag}>
        <div
          role="button"
          tabIndex={0}
          aria-label={`${feature.title}, ${formatRange(s, e)}`}
          className="rm-feature-bar"
          data-dragging={!!drag?.moved}
          data-locked={locked}
          onKeyDown={(ev) => ev.key === 'Enter' && onOpen()}
          onPointerDown={(ev) => (locked ? null : down(ev, 'move'))}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => setDrag(null)}
          onClick={() => locked && onOpen()}
          style={{ position: 'relative', padding: '6px 0', cursor: locked ? 'pointer' : drag ? 'grabbing' : 'grab', touchAction: 'none', userSelect: 'none' }}
        >
          <div className="rm-track" style={{ height: 10, borderRadius: 99, background: 'var(--ws-subtle)', border: '1px solid var(--ws-border)', overflow: 'hidden' }}>
            <div style={{ width: `${feature.progress}%`, height: '100%', background: `var(--mantine-color-${color}-6)` }} />
          </div>
          {!locked && handle('start')}
          {!locked && handle('end')}
        </div>
      </Tooltip>
      <Text size="xs" c={feature.late ? 'red.7' : 'dimmed'} style={{ whiteSpace: 'nowrap' }}>{formatRange(s, e)}</Text>
    </div>
  )
}

function ReleaseLane({ release, features, start, totalDays, width, monthLines, editable, onCommitFeature, onOpenFeature }) {
  const { setNodeRef, isOver } = useDroppable({ id: `release:${release.id}`, disabled: release.status === 'concluida' })
  const locked = !editable || release.status === 'concluida'
  const height = Math.max(features.length * ROW + 12, 140)
  return (
    <div ref={setNodeRef} className="rm-lane" data-over={isOver} style={{ position: 'relative', height, overflow: 'hidden' }}>
      {monthLines}
      {features.length === 0 && (
        <Text size="sm" c="dimmed" style={{ position: 'absolute', top: 20, left: 16 }}>
          {release.features.length ? 'Sem funcionalidades neste período.' : editable ? 'Arrasta funcionalidades de "Por planear" para aqui.' : 'Ainda sem funcionalidades.'}
        </Text>
      )}
      {features.map((f, i) => (
        <FeatureBar key={f.id} feature={f} index={i} start={start} totalDays={totalDays} width={width} locked={locked}
          onCommit={(s, e) => onCommitFeature(release, f, s, e)} onOpen={() => onOpenFeature(f)} />
      ))}
    </div>
  )
}

function MilestoneMark({ milestone, left, editable, onEdit }) {
  const color = milestone.atRisk ? 'red' : 'violet'
  return (
    <Popover position="bottom" withArrow shadow="md" width={260}>
      <Popover.Target>
        <UnstyledButton aria-label={`Milestone ${milestone.name}`}
          style={{ position: 'absolute', left: `${left}%`, top: 6, transform: 'translateX(-7px)', zIndex: 3 }}>
          <Group gap={4} wrap="nowrap" c={`${color}.7`}>
            <Icon name="flag" size={15} filled />
            <Text size="xs" fw={600} style={{ whiteSpace: 'nowrap' }}>{milestone.name}</Text>
          </Group>
        </UnstyledButton>
      </Popover.Target>
      <Popover.Dropdown>
        <Text fw={600} size="sm">{milestone.name}</Text>
        <Text size="xs" c="dimmed">Entrega acordada: {formatDate(milestone.dateIso)}</Text>
        <Text size="sm" mt="xs" c={milestone.atRisk ? 'red' : undefined}>{milestone.atRisk ? 'Em risco. ' : ''}{milestone.detail}</Text>
        <Progress value={milestone.progress} color={color} mt="sm" size="sm" />
        {editable && (
          <UnstyledButton mt="md" onClick={() => onEdit(milestone)}><Text size="sm" c="stream" fw={500}>Editar milestone</Text></UnstyledButton>
        )}
      </Popover.Dropdown>
    </Popover>
  )
}

export function RoadmapTimeline({
  releases, milestones, windowStart, months, today, editable, onOpenRelease, onOpenFeature, onCommitFeature, onEditMilestone,
}) {
  const { ref, width: fullWidth } = useElementSize()
  const width = Math.max(0, fullWidth - LEFT)
  const start = dayjs(windowStart)
  const end = start.add(months, 'month')
  const totalDays = end.diff(start, 'day')
  const monthList = Array.from({ length: months }, (_, i) => start.add(i, 'month'))
  const todayPos = pct(today, start, totalDays)
  const visibleMilestones = milestones.filter((m) => { const p = pct(m.dateIso, start, totalDays); return p >= 0 && p <= 100 })

  const rows = releases
    .map((r) => ({ release: r, features: r.features.filter((f) => visibleIn(f, start, totalDays)) }))
    .filter(({ release, features }) => !(release.status === 'concluida' && features.length === 0))

  const monthLines = monthList.map((m) => (
    <div key={m.format('YYYY-MM')} aria-hidden="true"
      style={{ position: 'absolute', top: 0, bottom: 0, left: `${pct(m, start, totalDays)}%`, borderLeft: '1px solid var(--ws-border)' }} />
  ))

  return (
    <Box ref={ref} pos="relative" pt={24} style={{ minWidth: 760 }}>
      <div className="rm-grid" style={{ height: HEADER, borderBottom: '1px solid var(--ws-border)', background: 'var(--ws-subtle)' }}>
        <Text size="sm" fw={600} px="md" lh={`${HEADER}px`}>Releases e objetivos</Text>
        <div style={{ position: 'relative' }}>
          {monthList.map((m) => (
            <div key={m.format('YYYY-MM')} style={{ position: 'absolute', top: 0, bottom: 0, left: `${pct(m, start, totalDays)}%`, borderLeft: '1px solid var(--ws-border)', paddingLeft: 10 }}>
              <Text size="xs" c="dimmed" lh={`${HEADER}px`} tt="capitalize" style={{ whiteSpace: 'nowrap' }}>
                {m.format(months > 6 ? 'MMM' : 'MMMM')}{m.month() === 0 || m.isSame(start, 'month') ? ` ${m.format('YYYY')}` : ''}
              </Text>
            </div>
          ))}
        </div>
      </div>

      {visibleMilestones.length > 0 && (
        <div className="rm-grid" style={{ height: MILESTONE_ROW, borderBottom: '1px solid var(--ws-border)' }}>
          <Text size="xs" c="dimmed" px="md" lh={`${MILESTONE_ROW}px`}>Milestones</Text>
          <div style={{ position: 'relative' }}>
            {visibleMilestones.map((m) => (
              <MilestoneMark key={m.id} milestone={m} left={pct(m.dateIso, start, totalDays)} editable={editable} onEdit={onEditMilestone} />
            ))}
          </div>
        </div>
      )}

      {rows.length === 0 && (
        <Text size="sm" c="dimmed" ta="center" py="xl">Nenhuma release neste período. Usa as setas para mudar de período.</Text>
      )}

      {rows.map(({ release: r, features }) => (
        <div key={r.id} className="rm-grid" style={{ borderBottom: '1px solid var(--ws-border)' }}>
          <UnstyledButton className="rm-release-info" onClick={() => onOpenRelease(r)} p="md" aria-label={`Abrir release ${r.name}`}>
            <Text fw={700} size="lg">Release {r.name.replace(/^v/, '')}</Text>
            <Text size="sm" fw={500} mt={6}>{r.objective}</Text>
            {r.summary && <Text size="sm" c="dimmed" mt={6}>{r.summary}</Text>}
            <Text size="xs" fw={500} mt="sm" c="stream.7">
              {formatDate(r.endDate)} · {r.status === 'concluida' ? 'Lançada' : 'Entrega prevista'}
            </Text>
          </UnstyledButton>
          <ReleaseLane release={r} features={features} start={start} totalDays={totalDays} width={width} monthLines={monthLines} editable={editable}
            onCommitFeature={onCommitFeature} onOpenFeature={onOpenFeature} />
        </div>
      ))}

      <div aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, left: LEFT, right: 0, pointerEvents: 'none' }}>
        {todayPos >= 0 && todayPos <= 100 && (
          <>
            <Text size="xs" fw={600} c="stream.7" style={{ position: 'absolute', top: 2, left: `${todayPos}%`, transform: 'translateX(-50%)', whiteSpace: 'nowrap' }}>
              Hoje · {dayjs(today).format('DD/MM/YYYY')}
            </Text>
            <div style={{ position: 'absolute', top: 22, bottom: 0, left: `${todayPos}%`, borderLeft: '2px solid var(--mantine-color-stream-6)', zIndex: 2 }} />
          </>
        )}
        {visibleMilestones.map((m) => (
          <div key={m.id} style={{
            position: 'absolute', top: 24 + HEADER, bottom: 0, left: `${pct(m.dateIso, start, totalDays)}%`,
            borderLeft: `2px dashed var(--mantine-color-${m.atRisk ? 'red' : 'violet'}-4)`, opacity: 0.7,
          }} />
        ))}
      </div>
    </Box>
  )
}