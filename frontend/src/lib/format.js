import dayjs from 'dayjs'
import 'dayjs/locale/pt'

dayjs.locale('pt')

// Datas no formato usado em toda a interface
export function formatDate(value, withYear = true) {
  if (!value) return '—'
  return dayjs(value).format(withYear ? 'D MMM YYYY' : 'D MMM')
}

// Data com hora, para comentários
export function formatDateTime(value) {
  if (!value) return '—'
  return dayjs(value).format('D MMM YYYY, HH:mm')
}

export function formatRange(start, end) {
  return `${formatDate(start, false)} - ${formatDate(end)}`
}

// Iniciais a partir do nome (a API não as devolve)
export function initials(name = '') {
  return name.split(' ').filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
}