import { notifications } from '@mantine/notifications'
import { Icon } from '../components/Icon.jsx'

export function notifySuccess(message, title) {
  notifications.show({ title, message, color: 'teal', icon: <Icon name="check" size={18} /> })
}

export function notifyError(message, title = 'Não foi possível concluir') {
  notifications.show({ title, message, color: 'red', icon: <Icon name="error" size={18} /> })
}

export function notifyInfo(message, title) {
  notifications.show({ title, message, color: 'stream', icon: <Icon name="info" size={18} /> })
}
