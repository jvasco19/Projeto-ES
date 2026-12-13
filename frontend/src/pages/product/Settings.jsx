import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import {
  ActionIcon, Button, Card, CopyButton, Group, Modal, SimpleGrid, Stack, Text, TextInput, Textarea, Title, Tooltip,
} from '@mantine/core'
import { Icon } from '../../components/Icon.jsx'
import { Empty, PageHeader, PageLoader } from '../../components/ui.jsx'
import { useApi } from '../../data/useApi.js'
import { api } from '../../lib/api.js'
import { notifyError, notifySuccess } from '../../lib/feedback.jsx'
import { can } from '../../lib/labels.js'
import { useProduct } from '../../lib/useProduct.js'

function NewLinkModal({ onClose, onConfirm }) {
  const [loading, setLoading] = useState(false)

  async function confirm() {
    setLoading(true)
    await onConfirm()
    setLoading(false)
    onClose()
  }

  return (
    <Modal opened onClose={onClose} title="Gerar um link novo">
      <Stack>
        <Text size="sm">
          O link atual deixa de funcionar. Os clientes que já seguem o produto continuam a segui-lo,
          mas quem ainda não o abriu vai precisar do link novo.
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button color="red" loading={loading} onClick={confirm}>Gerar link novo</Button>
        </Group>
      </Stack>
    </Modal>
  )
}

function LinkCard({ product, canEdit, onNewLink }) {
  const [confirming, setConfirming] = useState(false)
  const url = `${window.location.origin}/r/${product.linkToken}`

  return (
    <Card padding="lg">
      <Title order={2} size="h4">Link para os clientes</Title>
      <Text size="sm" c="dimmed" mt={4}>
        Partilha este link com os clientes. Quem o abrir passa a seguir o produto e pode enviar pedidos.
      </Text>
      <Group mt="md" gap="xs" wrap="nowrap">
        <TextInput value={url} readOnly style={{ flex: 1 }} aria-label="Link do produto"
          onFocus={(e) => e.currentTarget.select()} />
        <CopyButton value={url}>
          {({ copied, copy }) => (
            <Tooltip label={copied ? 'Copiado' : 'Copiar link'}>
              <ActionIcon variant="light" size="lg" onClick={copy} aria-label="Copiar link">
                <Icon name={copied ? 'check' : 'content_copy'} size={18} />
              </ActionIcon>
            </Tooltip>
          )}
        </CopyButton>
      </Group>
      <Group justify="space-between" mt="md">
        <Text size="sm" c="dimmed">
          {product.customers === 1 ? '1 cliente segue o produto' : `${product.customers} clientes seguem o produto`}
        </Text>
        {canEdit && (
          <Button variant="subtle" color="red" leftSection={<Icon name="refresh" size={18} />} onClick={() => setConfirming(true)}>
            Gerar link novo
          </Button>
        )}
      </Group>
      {confirming && <NewLinkModal onClose={() => setConfirming(false)} onConfirm={onNewLink} />}
    </Card>
  )
}

function DetailsCard({ product, canEdit, onSave }) {
  const [form, setForm] = useState({ name: product.name, description: product.description ?? '' })
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const changed = form.name !== product.name || form.description !== (product.description ?? '')

  async function save() {
    if (!form.name.trim()) return setError('Dá um nome ao produto')
    setLoading(true)
    try {
      await onSave(form)
    } catch (e) {
      if (e.field === 'name') setError(e.message)
      else notifyError(e.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card padding="lg">
      <Title order={2} size="h4">Produto</Title>
      <Text size="sm" c="dimmed" mt={4}>
        {canEdit ? 'O nome aparece à equipa e aos clientes.' : 'Só o Product Manager e o Project Manager alteram estes dados.'}
      </Text>
      <Stack mt="md">
        <TextInput label="Nome do produto" withAsterisk value={form.name} error={error} readOnly={!canEdit}
          onChange={(e) => { setForm({ ...form, name: e.currentTarget.value }); setError(null) }} />
        <Textarea label="Descrição" autosize minRows={2} placeholder="Para quem é e o que resolve" value={form.description}
          readOnly={!canEdit} onChange={(e) => setForm({ ...form, description: e.currentTarget.value })} />
        {canEdit && (
          <Group justify="flex-end">
            <Button variant="default" disabled={!changed}
              onClick={() => { setForm({ name: product.name, description: product.description ?? '' }); setError(null) }}>
              Cancelar
            </Button>
            <Button loading={loading} disabled={!changed} onClick={save}>Guardar</Button>
          </Group>
        )}
      </Stack>
    </Card>
  )
}

export default function Settings() {
  const { productId, role } = useProduct()
  const { updateProduct } = useOutletContext() ?? {}
  const productApi = useApi(`/products/${productId}`)
  // Depois de cada alteração fica aqui a resposta da API
  const [saved, setSaved] = useState(null)

  if (productApi.loading) return <PageLoader rows={2} />
  if (productApi.error) {
    return (
      <Card>
        <Empty icon="lock" title="Não foi possível carregar as definições" description={productApi.error.message} />
      </Card>
    )
  }

  const product = saved ?? productApi.data
  const canEdit = can(role, 'settings')

  async function saveDetails(form) {
    const updated = await api(`/products/${productId}`, { method: 'PATCH', body: form })
    setSaved(updated)
    updateProduct?.(productId, { name: updated.name })
    notifySuccess('As alterações foram guardadas.')
  }

  async function newLink() {
    try {
      setSaved(await api(`/products/${productId}/link`, { method: 'POST' }))
      notifySuccess('O link antigo deixou de funcionar.', 'Link novo gerado')
    } catch (e) {
      notifyError(e.message)
    }
  }

  return (
    <>
      <PageHeader title="Definições" description="Dados do produto e link que a equipa partilha com os clientes." />
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
        <LinkCard product={product} canEdit={canEdit} onNewLink={newLink} />
        <DetailsCard key={`${product.name}|${product.description}`} product={product} canEdit={canEdit} onSave={saveDetails} />
      </SimpleGrid>
    </>
  )
}
