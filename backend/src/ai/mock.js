export const mockControl = { mode: 'ok', calls: 0 };

export async function generateStory({ title }) {
    mockControl.calls += 1;
    if (mockControl.mode === 'error') throw new Error('Falha simulada do serviço de IA');
    if (mockControl.mode === 'invalid') return { role: '', goal: '', benefit: '' };
    return {
        role: 'cliente',
        goal: title.toLowerCase(),
        benefit: 'resolver o problema descrito no pedido sem passos manuais',
    };
}
