function describe(n) {
  if (n.type === 'risk') {
    return { title: `Milestone "${n.milestoneName}" em risco`, detail: `${n.productName} · ${n.detail}` }
  }
  if (n.type === 'stale') {
    return {
      title: `Pedido R-${n.requestId} parado há ${n.days} dias`,
      detail: `${n.productName} · estado "${requestStatus[n.status]?.label ?? n.status}" · limite de ${n.limitDays} dias`,
    }
  }
  if (n.type === 'mention') {
    return { title: `${n.authorName} mencionou-te em "${n.featureTitle}"`, detail: n.body }
  }
  if (n.type === 'reply') {
    return { title: `${n.authorName} respondeu ao teu comentário em "${n.featureTitle}"`, detail: n.body }
  }
  if (n.type === 'requirement') {
    return { title: `Requisitos de F-${n.featureId} alterados (versão ${n.version})`, detail: `${n.featureTitle} · ${n.change}` }
  }
  return {
    title: `${n.reason === 'vote' ? 'Um pedido em que votaste' : 'O teu pedido'} R-${n.requestId} passou a "${requestStatus[n.status]?.label ?? n.status}"`,
    detail: n.requestTitle,
  }
}