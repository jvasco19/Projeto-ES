import { Button, CopyButton, Group, Modal, Stack, Text, TextInput } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { Icon } from './Icon.jsx'

export function ProductLinkButton({ product }) {
  const [opened, { open, close }] = useDisclosure(false)
  if (!product?.linkToken) return null
  const url = `${window.location.origin}/r/${product.linkToken}`

  return (
    <>
      <Button variant="default" leftSection={<Icon name="link" size={18} />} onClick={open}>Link para clientes</Button>
      <Modal opened={opened} onClose={close} title="Link para clientes">
        <Stack>
          <Text size="sm" c="dimmed">
            Partilha este link com os clientes de {product.name}. Quem o abrir cria conta ou entra, fica como cliente do
            produto e pode enviar pedidos e acompanhar o roadmap.
          </Text>
          <Group gap="xs" wrap="nowrap" align="flex-end">
            <TextInput value={url} readOnly style={{ flex: 1 }} aria-label="Link do produto" onFocus={(e) => e.currentTarget.select()} />
            <CopyButton value={url}>
              {({ copied, copy }) => (
                <Button onClick={copy} color={copied ? 'teal' : undefined} leftSection={<Icon name={copied ? 'check' : 'content_copy'} size={18} />}>
                  {copied ? 'Copiado' : 'Copiar'}
                </Button>
              )}
            </CopyButton>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}
