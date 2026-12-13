import { useOutletContext, useParams } from 'react-router-dom'

export function useProduct() {
  const { productId } = useParams()
  const context = useOutletContext()
  const product = context?.allProducts?.find((p) => String(p.id) === productId)
  return { product, productId, role: product?.role, base: `/p/${productId}` }
}
