import { Link } from 'react-router-dom'
import { Button, Center } from '@mantine/core'
import { Empty } from '../../components/ui.jsx'

// /r/:token — link que a equipa partilha com os clientes.
// Ainda não existe endpoint para encontrar o produto pelo link, por isso nenhum link funciona.
export default function ProductLink() {
  return (
    <Center mih="100vh">
      <Empty icon="link_off" title="Este link já não é válido"
        description="Pede à equipa do produto um link atualizado para enviares o teu pedido.">
        <Button component={Link} to="/" variant="light">Ir para o Workstream</Button>
      </Empty>
    </Center>
  )
}
