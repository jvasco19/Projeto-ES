import { useState } from 'react'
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

// Ações que ainda não estão ligadas à API: avisam em vez de fingir que guardam
export function useAction() {
  const [loading] = useState(false)

  function run() {
    notifyError('Esta ação ainda não está ligada à API.', 'Nada foi guardado')
  }

  return [run, loading]
}
