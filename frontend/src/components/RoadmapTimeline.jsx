import { useRef, useState } from 'react'
import dayjs from 'dayjs'
import { useDndContext, useDndMonitor, useDraggable, useDroppable } from '@dnd-kit/core'
import { Badge, Box, Group, Popover, Progress, Text, Tooltip, UnstyledButton } from '@mantine/core'
import { useElementSize } from '@mantine/hooks'
import { formatDate, formatRange } from '../lib/format.js'
import { featureStatus, releaseStatus } from '../lib/labels.js'
import { Icon } from './Icon.jsx'

const TOP = 24
const MONTHS_ROW = 40
const MILESTONE_ROW = 30
const ROW = 42
const BAR = 32
const PAD = 12
const END_TAG = 22
const HEAD = 184
const GAP = 16
const MIN_BOX = 128

function dayOffset(date, origin) {
  return dayjs(date).diff(dayjs(origin), 'day')
}

function addDays(date, days) {
  return dayjs(date).add(days, 'day').format('YYYY-MM-DD')
}

function earlierOf(a, b) {
  return a < b ? a : b
}

function laterOf(a, b) {
  return a > b ? a : b
}

function shift({ startDate, endDate }, mode, days, { minStart, maxStart, minEnd, maxEnd }) {
  const range = (date, min, max) => [min ? dayOffset(min, date) : -Infinity, max ? dayOffset(max, date) : Infinity]
  const ranges = []
  if (mode !== 'end') ranges.push(range(startDate, minStart, mode === 'start' ? earlierOf(maxStart, endDate) : maxStart))
  if (mode !== 'start') ranges.push(range(endDate, mode === 'end' ? laterOf(minEnd, startDate) : minEnd, maxEnd))
  const moved = Math.max(...ranges.map((r) => r[0]), Math.min(days, ...ranges.map((r) => r[1])))
  return {
    startDate: mode === 'end' ? startDate : addDays(startDate, moved),
    endDate: mode === 'start' ? endDate : addDays(endDate, moved),
  }
}

function boxHeight(release) {
  return Math.max(PAD * 2 + Math.max(0, release.features.length - 1) * ROW + BAR + END_TAG, MIN_BOX)
}

function useDateDrag(key, dates, { limits, pxPerDay, onCommit }) {
  const [drag, setDrag] = useState(null)
  const [saving, setSaving] = useState(null)
  const ours = ({ active }) => String(active.id).startsWith(`${key}:`)
  const moved = ({ active, delta }) => shift(dates, String(active.id).slice(key.length + 1), Math.round(delta.x / pxPerDay), limits)

  useDndMonitor({
    onDragMove: (ev) => ours(ev) && setDrag(moved(ev)),
    onDragCancel: (ev) => ours(ev) && setDrag(null),
    async onDragEnd(ev) {
      if (!ours(ev)) return
      setDrag(null)
      const next = moved(ev)
      if (ev.over?.id === 'unplanned' || (next.startDate === dates.startDate && next.endDate === dates.endDate)) return
      setSaving(next)
      await onCommit(next.startDate, next.endDate)
      setSaving(null)
    },
  })

  return { ...(drag ?? saving ?? dates), dragging: !!drag }
}

function Grip({ id, disabled, className, style }) {
  const { setNodeRef, listeners } = useDraggable({ id, disabled, data: {} })
  if (disabled) return null
  return <div ref={setNodeRef} aria-hidden="true" data-no-pan className={className} style={style} {...listeners} />
}

function FeatureBar({ release, feature, index, x, pxPerDay, viewLeft, locked, onCommit, onOpen }) {
  const key = `feature:${feature.id}`
  const { over } = useDndContext()
  const { setNodeRef, attributes, listeners } = useDraggable({ id: `${key}:move`, disabled: locked, data: { release, feature } })
  const { startDate, endDate, dragging } = useDateDrag(key, feature, {
    limits: { minStart: release.startDate, maxEnd: release.endDate }, pxPerDay, onCommit,
  })
  const left = x(startDate)
  const width = Math.max(BAR, (dayOffset(endDate, startDate) + 1) * pxPerDay)
  const inset = Math.min(Math.max(0, viewLeft - left), Math.max(0, width - 60))
  const color = feature.late ? 'red' : featureStatus[feature.status].color
  const tip = [`${feature.title} · ${formatRange(startDate, endDate)}`, featureStatus[feature.status].label, feature.note]
    .filter(Boolean).join(' · ')

  return (
    <Tooltip label={tip} openDelay={400} disabled={dragging} multiline maw={340}>
      <div
        ref={setNodeRef}
        {...attributes}
        {...listeners}
        data-no-pan
        aria-label={`${feature.title}, ${formatRange(startDate, endDate)}`}
        className="rm-feature-bar"
        data-dragging={dragging}
        data-leaving={dragging && over?.id === 'unplanned'}
        onKeyDown={(ev) => ev.key === 'Enter' && onOpen()}
        onClick={onOpen}
        style={{
          top: PAD + index * ROW, left, width, height: BAR,
          background: `var(--mantine-color-${color}-filled)`,
          cursor: locked ? 'pointer' : dragging ? 'grabbing' : 'grab',
        }}
      >
        <div className="rm-bar-label" style={{ paddingLeft: inset + 10 }}>
          {feature.late && <Icon name="schedule" size={14} />}
          <span className="rm-bar-title">{feature.title}</span>
          {width - inset > 240 && <span className="rm-bar-dates">{formatRange(startDate, endDate)}</span>}
        </div>
        <Grip id={`${key}:start`} disabled={locked} className="rm-handle" style={{ left: 0 }} />
        <Grip id={`${key}:end`} disabled={locked} className="rm-handle" style={{ right: 0 }} />
      </div>
    </Tooltip>
  )
}

function ReleaseBox({ release, x, pxPerDay, height, editable, onOpenRelease, onCommitRelease, onCommitFeature, onOpenFeature }) {
  const done = release.status === 'concluida'
  const locked = !editable || done
  const key = `release:${release.id}`
  const { setNodeRef, isOver, active } = useDroppable({ id: key, disabled: locked })
  const { setNodeRef: setHeadRef, listeners: headListeners } = useDraggable({ id: `${key}:move`, disabled: locked, data: { release } })
  const limits = {
    maxStart: release.features.reduce((min, f) => earlierOf(min, f.startDate), undefined),
    minEnd: release.features.reduce((max, f) => laterOf(max, f.endDate), undefined),
  }
  const { startDate, endDate, dragging } = useDateDrag(key, release, { limits, pxPerDay, onCommit: (s, e) => onCommitRelease(release, s, e) })

  const boxLeft = x(startDate) - HEAD
  const bandWidth = (dayOffset(endDate, startDate) + 1) * pxPerDay
  const bx = (date) => x(date) - boxLeft
  const status = releaseStatus[release.status]
  const count = release.features.length

  return (
    <div ref={setNodeRef} className="rm-release" data-over={isOver && !active?.data.current} data-status={release.status}
      data-dragging={dragging} style={{ left: boxLeft, width: HEAD + bandWidth, height }}>
      {bandWidth > 110 && <span className="rm-release-end">{done ? 'Lançada' : 'Entrega'} · {formatDate(endDate, false)}</span>}

      <UnstyledButton
        ref={setHeadRef}
        {...headListeners}
        className="rm-release-head"
        data-no-pan
        aria-label={`Release ${release.name}, ${formatRange(startDate, endDate)}`}
        onClick={() => onOpenRelease(release)}
        style={{ width: HEAD, cursor: locked ? 'pointer' : dragging ? 'grabbing' : 'grab' }}
      >
        <Group gap={6} wrap="nowrap" justify="space-between">
          <Text fw={700} truncate>{release.name}</Text>
          <Badge size="xs" variant="light" color={status.color} style={{ flexShrink: 0 }}>{status.label}</Badge>
        </Group>
        {release.objective && <Text size="xs" c="dimmed" mt={4} lineClamp={2}>{release.objective}</Text>}
        <Group gap={4} mt={8} wrap="nowrap" c={done ? 'dimmed' : 'stream.6'}>
          <Icon name="event" size={14} />
          <Text size="xs" fw={600} truncate>{formatRange(startDate, endDate)}</Text>
        </Group>
        <Text size="xs" c="dimmed" mt={2}>{count} {count === 1 ? 'funcionalidade' : 'funcionalidades'}</Text>
      </UnstyledButton>

      {count === 0 && (
        <Text size="sm" c="dimmed" truncate style={{ position: 'absolute', top: PAD + 6, left: HEAD + 14, maxWidth: Math.max(0, bandWidth - 28) }}>
          {locked ? 'Ainda sem funcionalidades.' : 'Arrasta funcionalidades de "Por planear" para aqui.'}
        </Text>
      )}
      {release.features.map((f, i) => (
        <FeatureBar key={f.id} release={{ ...release, startDate, endDate }} feature={f} index={i} x={bx} pxPerDay={pxPerDay}
          viewLeft={Math.max(-boxLeft, HEAD)} locked={locked} onCommit={(s, e) => onCommitFeature(release, f, s, e)} onOpen={() => onOpenFeature(f)} />
      ))}

      <Grip id={`${key}:start`} disabled={locked} className="rm-release-handle" style={{ left: HEAD - 5 }} />
      <Grip id={`${key}:end`} disabled={locked} className="rm-release-handle" style={{ right: -5 }} />
    </div>
  )
}

function packInLanes(releases, pxPerDay, today) {
  const at = (date) => dayOffset(date, today) * pxPerDay
  const lanes = []
  const sorted = [...releases].sort((a, b) => (a.startDate < b.startDate ? -1 : 1))
  for (const release of sorted) {
    const from = at(release.startDate) - HEAD
    let lane = lanes.find((l) => l.end + GAP <= from)
    if (!lane) {
      lane = { end: -Infinity, releases: [] }
      lanes.push(lane)
    }
    lane.releases.push(release)
    lane.end = at(release.endDate) + pxPerDay
  }
  return lanes.map((l) => ({ releases: l.releases, height: Math.max(...l.releases.map(boxHeight)) }))
}

function MilestoneMark({ milestone, left }) {
  const color = milestone.atRisk ? 'red' : 'violet'
  return (
    <Popover position="bottom" withArrow shadow="md" width={260}>
      <Popover.Target>
        <UnstyledButton aria-label={`Milestone ${milestone.name}`}
          style={{ position: 'absolute', left, top: 6, transform: 'translateX(-7px)', zIndex: 3 }}>
          <Group gap={4} wrap="nowrap" c={`${color}.6`}>
            <Icon name="flag" size={15} filled />
            <Text size="xs" fw={600} style={{ whiteSpace: 'nowrap' }}>{milestone.name}</Text>
          </Group>
        </UnstyledButton>
      </Popover.Target>
      <Popover.Dropdown>
        <Text fw={600} size="sm">{milestone.name}</Text>
        <Text size="xs" c="dimmed">Entrega acordada: {formatDate(milestone.dateIso)}</Text>
        {(milestone.atRisk || milestone.detail) && (
          <Text size="sm" mt="xs" c={milestone.atRisk ? 'red' : undefined}>{milestone.atRisk ? 'Em risco. ' : ''}{milestone.detail}</Text>
        )}
        {milestone.progress != null && <Progress value={milestone.progress} color={color} mt="sm" size="sm" />}
      </Popover.Dropdown>
    </Popover>
  )
}

export function RoadmapTimeline({
  releases, milestones, today, offset, visibleDays, onPan, editable, onOpenRelease, onOpenFeature, onCommitRelease, onCommitFeature,
}) {
  const { ref, width } = useElementSize()
  const pan = useRef(null)
  const [panning, setPanning] = useState(false)
  const pxPerDay = Math.max(1, width) / visibleDays
  const x = (date) => (dayOffset(date, today) - offset) * pxPerDay

  const firstDay = dayjs(today).add(Math.floor(offset), 'day')
  const lastDay = firstDay.add(Math.ceil(visibleDays) + 1, 'day')
  const months = []
  for (let m = firstDay.startOf('month'); !m.isAfter(lastDay); m = m.add(1, 'month')) months.push(m)
  const monthWidth = pxPerDay * 30
  const labelEvery = Math.max(1, Math.ceil(44 / monthWidth))

  const lanes = packInLanes(releases.filter((r) => !(r.status === 'concluida' && r.features.length === 0)), pxPerDay, today)

  function startPan(ev) {
    if (ev.button !== 0 || ev.target.closest('[data-no-pan], button')) return
    ev.currentTarget.setPointerCapture(ev.pointerId)
    pan.current = { x: ev.clientX, offset }
    setPanning(true)
  }

  function movePan(ev) {
    if (pan.current) onPan(pan.current.offset - (ev.clientX - pan.current.x) / pxPerDay)
  }

  function endPan() {
    pan.current = null
    setPanning(false)
  }

  function wheel(ev) {
    if (Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) onPan(offset + ev.deltaX / pxPerDay)
  }

  return (
    <Box ref={ref} pos="relative" pt={TOP} className="rm-timeline" data-panning={panning}
      onPointerDown={startPan} onPointerMove={movePan} onPointerUp={endPan} onPointerCancel={endPan} onWheel={wheel}>
      <div className="rm-months" style={{ height: MONTHS_ROW }}>
        {months.map((m) => (
          <div key={m.format('YYYY-MM')} className="rm-month" style={{ left: x(m), width: m.daysInMonth() * pxPerDay }}>
            {m.month() % labelEvery === 0 && (
              <Text size="xs" fw={500} c="dimmed" lh={`${MONTHS_ROW}px`} tt="capitalize" truncate>
                {m.format(monthWidth < 110 ? 'MMM' : 'MMMM')}
                {(m.month() === 0 || m.isSame(firstDay, 'month')) && monthWidth >= 70 ? ` ${m.format('YYYY')}` : ''}
              </Text>
            )}
          </div>
        ))}
      </div>

      {milestones.length > 0 && (
        <div className="rm-milestones" style={{ height: MILESTONE_ROW }}>
          {milestones.map((m) => <MilestoneMark key={m.id} milestone={m} left={x(m.dateIso)} />)}
        </div>
      )}

      {lanes.length === 0 && <Text size="sm" c="dimmed" ta="center" py="xl">Ainda não há releases.</Text>}

      {lanes.map((lane) => (
        <div key={lane.releases[0].id} className="rm-lane" style={{ height: lane.height + 16 }}>
          {months.map((m) => <div key={m.format('YYYY-MM')} aria-hidden="true" className="rm-month-line" style={{ left: x(m) }} />)}
          {lane.releases.map((r) => (
            <ReleaseBox key={r.id} release={r} x={x} pxPerDay={pxPerDay} height={lane.height} editable={editable}
              onOpenRelease={onOpenRelease} onCommitRelease={onCommitRelease} onCommitFeature={onCommitFeature} onOpenFeature={onOpenFeature} />
          ))}
        </div>
      ))}

      <div aria-hidden="true" className="rm-overlay">
        <Text size="xs" fw={600} c="stream.6" className="rm-today-label" style={{ left: x(today) }}>
          Hoje · {dayjs(today).format('DD/MM/YYYY')}
        </Text>
        <div className="rm-today-line" style={{ left: x(today) }} />
        {milestones.map((m) => (
          <div key={m.id} className="rm-milestone-line"
            style={{ top: TOP + MONTHS_ROW, left: x(m.dateIso), borderColor: `var(--mantine-color-${m.atRisk ? 'red' : 'violet'}-4)` }} />
        ))}
      </div>
    </Box>
  )
}
