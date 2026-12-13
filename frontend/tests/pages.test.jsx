import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { MantineProvider } from '@mantine/core'

// Respostas da API por caminho (o useApi devolve logo os dados, sem pedidos)
let responses = {}
vi.mock('../src/data/useApi.js', () => ({
  useApi: (path) => ({ loading: false, data: responses[path] ?? null, error: null }),
}))

let productContext = {}
vi.mock('../src/lib/useProduct.js', () => ({
  useProduct: () => productContext,
}))

// os dados de exemplo chegam logo (sem o atraso simulado)
vi.mock('../src/data/useData.js', async () => {
  const store = await import('../src/data/mockData.js')
  return { useData: (select) => ({ loading: false, data: select(store) }) }
})

vi.mock('../src/lib/auth.js', () => ({
  getUser: () => ({ id: 99, name: 'Outra Pessoa' }),
}))

// O Select mostra as opções recebidas; o Avatar mostra o texto; o Stepper mostra todos os passos
vi.mock('@mantine/core', async (importOriginal) => {
  const mantine = await importOriginal()
  const Stepper = ({ children }) => <div>{children}</div>
  Stepper.Step = ({ children }) => <div>{children}</div>
  Stepper.Completed = () => null
  return {
    ...mantine,
    Select: ({ label, data }) => <div data-select={label}>{JSON.stringify(data)}</div>,
    Avatar: ({ children }) => <span data-avatar="">{children}</span>,
    Stepper,
  }
})

const { default: PublicRequests } = await import('../src/pages/personal/PublicRequests.jsx')
const { default: CustomerRoadmap } = await import('../src/pages/personal/CustomerRoadmap.jsx')
const { default: SubmitRequest } = await import('../src/pages/personal/SubmitRequest.jsx')
const { default: Requests } = await import('../src/pages/product/Requests.jsx')
const { default: Teams } = await import('../src/pages/product/Teams.jsx')
const { default: FeatureDetail } = await import('../src/pages/product/FeatureDetail.jsx')

function render(element, url, pattern) {
  return renderToStaticMarkup(
    <MantineProvider>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path={pattern} element={element} />
        </Routes>
      </MemoryRouter>
    </MantineProvider>,
  )
}

const categories = [
  { value: 'reports', label: 'Relatórios' },
  { value: 'integrations', label: 'Integrações' },
  { value: 'notifications', label: 'Notificações' },
  { value: 'usability', label: 'Usabilidade' },
  { value: 'performance', label: 'Desempenho' },
  { value: 'security', label: 'Segurança' },
]

function selectOptions(html, label) {
  const match = html.match(new RegExp(`data-select="${label}">([^<]*)<`))
  return JSON.parse(match[1].replaceAll('&quot;', '"'))
}

function avatars(html) {
  return [...html.matchAll(/data-avatar="">([^<]*)</g)].map((m) => m[1])
}

beforeEach(() => {
  responses = {}
  productContext = {}
})

describe('Produto indisponível para o cliente', () => {
  const customerOf = (id) => ({ products: [{ id, role: 'customer', name: 'Produto' }] })

  it.each([
    ['PublicRequests', PublicRequests, '/me/products/7', '/me/products/:productId'],
    ['CustomerRoadmap', CustomerRoadmap, '/me/products/7/roadmap', '/me/products/:productId/roadmap'],
  ])('%s mostra o aviso quando o cliente não pertence ao produto', (_, Page, url, pattern) => {
    responses = { '/auth/me': customerOf('outro') }
    const html = render(<Page />, url, pattern)
    expect(html).toContain('Este produto não existe ou já não está disponível')
    expect(html).toContain('Abre o link que a equipa do produto te enviou.')
    expect(html).toContain('href="/me"')
    expect(html).toContain('Ver os meus pedidos')
    expect(html).toMatchSnapshot()
  })

  it('as duas páginas mostram exatamente o mesmo aviso', () => {
    responses = { '/auth/me': customerOf('outro') }
    const a = render(<PublicRequests />, '/me/products/7', '/me/products/:productId')
    const b = render(<CustomerRoadmap />, '/me/products/7/roadmap', '/me/products/:productId/roadmap')
    expect(a).toBe(b)
  })
})

describe('Categorias dos pedidos', () => {
  it('o formulário do cliente oferece as categorias do enum', () => {
    responses = {
      '/auth/me': { products: [{ id: '7', role: 'customer', name: 'Produto' }] },
      '/products/7/requests/public': [],
    }
    const html = render(<SubmitRequest />, '/me/products/7/new', '/me/products/:productId/new')
    expect(selectOptions(html, 'Categoria')).toEqual(categories)
  })

  it('a análise do Product Manager oferece as mesmas categorias', () => {
    productContext = { role: 'product_manager', productId: '1' }
    responses = {
      '/products/1/triage': [{
        id: '5', title: 'Pedido', description: 'Descrição', status: 'in_review', category: 'security',
        isPublic: false, tags: [], versions: [], attachments: [], authorName: 'Cliente',
        createdAt: '2026-11-01T10:00:00Z', statusChangedAt: '2026-11-01T10:00:00Z',
      }],
    }
    const html = render(<Requests />, '/p/1/requests?pedido=5', '/p/:productId/requests')
    expect(selectOptions(html, 'Categoria')).toEqual(categories)
  })
})

describe('Iniciais dos membros', () => {
  it('a página de equipas mostra as iniciais de cada membro', () => {
    productContext = { role: 'project_manager', productId: '1' }
    responses = {
      '/products/1/teams': [{ id: '1', name: 'Core', capacity: 30, load: 10 }],
      '/products/1/members': [
        { id: '1', name: 'Rui Matos', email: 'rui@exemplo.pt', role: 'developer', teamId: '1', teamName: 'Core' },
        { id: '2', name: 'ana  maria sousa', email: 'ana@exemplo.pt', role: 'developer', teamId: null, teamName: null },
        { id: '3', name: '', email: 'x@exemplo.pt', role: 'developer', teamId: null, teamName: null },
      ],
      '/products/1/milestones': [],
    }
    const html = render(<Teams />, '/p/1/teams?criar=convite', '/p/:productId/teams')
    const shown = avatars(html)
    expect(shown).toContain('RM')
    expect(shown).toContain('AM')
    expect(shown).toContain('')
    expect(html).toMatchSnapshot()
  })

  it('a discussão da funcionalidade mostra as iniciais de quem comenta', () => {
    productContext = { role: 'developer', productId: '1', base: '/p/1' }
    responses = {
      '/products/1/features/3': {
        id: '3', title: 'Funcionalidade', status: 'todo', allowedStatuses: [], statusLog: [], teamLog: [],
      },
      '/products/1/features/3/story': {
        request: null, story: { role: 'gestor', goal: 'exportar', benefit: 'partilhar', state: 'confirmed' }, criteria: [],
      },
      '/products/1/features/3/comments': [{
        id: '1', body: 'Pergunta', authorName: 'Rui Matos', createdAt: '2026-11-01T10:00:00Z', mine: false,
        replies: [{ id: '2', body: 'Resposta', authorName: 'inês carvalho', createdAt: '2026-11-01T11:00:00Z', mine: false, isOfficial: false }],
      }],
      '/products/1/teams': [],
    }
    const html = render(<FeatureDetail />, '/p/1/features/3?tab=talk', '/p/:productId/features/:featureId')
    const shown = avatars(html)
    expect(shown).toContain('RM')
    expect(shown).toContain('IC')
  })
})
