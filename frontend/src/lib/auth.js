// Sessão do utilizador. O JWT fica num cookie HttpOnly que o JavaScript não lê.
// Aqui guardamos só os dados públicos do utilizador para a interface.
const USER_KEY = 'ws-user';

// versões antigas guardavam o token aqui e não deve ficar esquecido no browser
try {
  localStorage.removeItem('ws-token')
} catch {
  // ignorar
}

export function getUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY))
  } catch {
    return null
  }
}

export function isLoggedIn() {
  return Boolean(getUser())
}

export function saveSession({ user }) {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user))
  } catch {
    // sem armazenamento disponivel, a sessao dura apenas ate recarregar
  }
}

// Esquece os dados locais. O cookie só o servidor o pode apagar.
export function clearSession() {
  try {
    localStorage.removeItem(USER_KEY)
  } catch {
    // ignorar
  }
}

export async function logout() {
  clearSession()
  try {
    await fetch('/api/auth/logout', { method: 'POST' })
  } catch {
    // sem ligação, o cookie expira sozinho
  }
}
