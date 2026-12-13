// Textos e cores dos estados e papéis. A cor só é usada quando tem significado.

export const roleLabels = {
  product_manager: 'Product Manager',
  project_manager: 'Project Manager',
  developer: 'Developer',
}

export const roleHints = {
  product_manager: 'Product Owner: gere pedidos, backlog e User Stories',
  project_manager: 'Scrum Master: gere equipas, releases e milestones',
  developer: 'Equipa de desenvolvimento: atualiza o estado do trabalho',
}

export const requestStatus = {
  submetido: { label: 'Submetido', color: 'gray', icon: 'send' },
  em_analise: { label: 'Em análise', color: 'yellow', icon: 'manage_search' },
  aprovado: { label: 'Aprovado', color: 'teal', icon: 'check_circle' },
  planeado: { label: 'Planeado', color: 'stream', icon: 'event' },
  entregue: { label: 'Entregue', color: 'green', icon: 'rocket_launch' },
  rejeitado: { label: 'Rejeitado', color: 'red', icon: 'cancel' },
  submitted: { label: 'Submetido', color: 'gray', icon: 'send' },
  in_review: { label: 'Em análise', color: 'yellow', icon: 'manage_search' },
  approved: { label: 'Aprovado', color: 'teal', icon: 'check_circle' },
  planned: { label: 'Planeado', color: 'stream', icon: 'event' },
  delivered: { label: 'Entregue', color: 'green', icon: 'rocket_launch' },
  rejected: { label: 'Rejeitado', color: 'red', icon: 'cancel' },
}

// Valores do enum request_category (API) e o texto mostrado no ecrã.
export const requestCategories = [
  { value: 'reports', label: 'Relatórios' },
  { value: 'integrations', label: 'Integrações' },
  { value: 'notifications', label: 'Notificações' },
  { value: 'usability', label: 'Usabilidade' },
  { value: 'performance', label: 'Desempenho' },
  { value: 'security', label: 'Segurança' },
]

export const featureStatus = {
  todo: { label: 'Por fazer', color: 'gray' },
  in_progress: { label: 'Em curso', color: 'stream' },
  in_review: { label: 'Em revisão', color: 'violet' },
  done: { label: 'Concluído', color: 'green' },
}

export const featureFlow = ['todo', 'in_progress', 'in_review', 'done']

export const sprintState = {
  ativo: { label: 'Ativo', color: 'stream' },
  planeado: { label: 'Planeado', color: 'gray' },
  concluido: { label: 'Concluído', color: 'green' },
}

export const releaseStatus = {
  concluida: { label: 'Lançada', color: 'green' },
  em_curso: { label: 'Em curso', color: 'stream' },
  planeada: { label: 'Planeada', color: 'gray' },
}

// Permissões por papel, de acordo com as user stories e com os papéis Scrum.
const permissions = {
  // Product Owner
  product_manager: ['triage', 'backlog', 'priority', 'story', 'sprintPlan', 'decision', 'estimate', 'editFeature'],
  // Scrum Master
  project_manager: ['releases', 'teams', 'milestones', 'settings', 'assignTeam', 'assign', 'sprints', 'dependencies'],
  // Equipa de desenvolvimento (atribui-se a si própria)
  developer: ['status', 'selfAssign', 'estimate'],
}

export function can(role, action) {
  return permissions[role]?.includes(action) ?? false
}

export const fibonacci = ['1', '2', '3', '5', '8', '13', '21', '34']