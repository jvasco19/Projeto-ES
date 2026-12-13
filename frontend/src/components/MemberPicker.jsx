import { Avatar, Group, Menu, Text, Tooltip, UnstyledButton } from '@mantine/core'
import { Icon } from './Icon.jsx'

function initials(name) {
  return name.split(' ').filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
}

function MemberAvatar({ member, isMe, size = 22 }) {
  if (!member) {
    return (
      <Avatar size={size} radius="xl" variant="outline" color="gray" style={{ borderStyle: 'dashed' }}>
        <Icon name="person_add" size={size * 0.6} />
      </Avatar>
    )
  }
  return <Avatar size={size} radius="xl" color={isMe ? 'teal' : 'stream'}>{initials(member.name)}</Avatar>
}

export function MemberPicker({ value, valueName, members, meId, teamName, onChange, canAssignOthers, canSelfAssign }) {
  const current = value ? { id: value, name: valueName ?? members.find((m) => String(m.id) === String(value))?.name ?? '' } : null
  const isMine = current && String(current.id) === String(meId)
  const canLeave = canSelfAssign && isMine
  const canTake = canSelfAssign && !current
  const enabled = canAssignOthers || canLeave || canTake

  const target = (
    <UnstyledButton className="row-link" px={8} py={4} aria-label="Responsável"
      style={{ borderRadius: 8, width: '100%', cursor: enabled ? 'pointer' : 'default' }}>
      <Group gap={8} wrap="nowrap">
        <MemberAvatar member={current} isMe={isMine} />
        <Text size="sm" c={current ? undefined : 'dimmed'} truncate>{current ? current.name : 'Sem responsável'}</Text>
      </Group>
    </UnstyledButton>
  )

  if (!enabled) {
    return <Tooltip label={current ? current.name : 'Sem responsável'}>{target}</Tooltip>
  }

  return (
    <Menu position="bottom-end" width={240} shadow="md" withinPortal>
      <Menu.Target>{target}</Menu.Target>
      <Menu.Dropdown>
        {canAssignOthers ? (
          <>
            <Menu.Label>{teamName ? `Equipa ${teamName}` : 'Sem equipa'}</Menu.Label>
            {members.map((m) => (
              <Menu.Item
                key={m.id}
                leftSection={<MemberAvatar member={m} isMe={String(m.id) === String(meId)} />}
                rightSection={String(m.id) === String(value) && <Icon name="check" size={16} />}
                onClick={() => String(m.id) !== String(value) && onChange(m.id)}
              >
                {m.name}
              </Menu.Item>
            ))}
            {members.length === 0 && (
              <Text size="sm" c="dimmed" px="sm" py={6}>
                {teamName ? 'Esta equipa ainda não tem membros.' : 'Atribui primeiro a funcionalidade a uma equipa.'}
              </Text>
            )}
            <Menu.Divider />
            <Menu.Item leftSection={<Icon name="person_remove" size={18} />} disabled={!value} onClick={() => onChange(null)}>
              Sem responsável
            </Menu.Item>
          </>
        ) : canLeave ? (
          <Menu.Item leftSection={<Icon name="person_remove" size={18} />} onClick={() => onChange(null)}>Deixar de ser responsável</Menu.Item>
        ) : (
          <Menu.Item leftSection={<Icon name="person_add" size={18} />} onClick={() => onChange(Number(meId))}>Atribuir a mim</Menu.Item>
        )}
      </Menu.Dropdown>
    </Menu>
  )
}
