export const mockControl = { mode: 'ok', calls: 0 };

function check() {
    mockControl.calls += 1;
    if (mockControl.mode === 'error') throw new Error('Falha simulada do serviço de IA');
    return mockControl.mode === 'ok';
}

export async function generateStory({ title }) {
    if (!check()) return { role: '', goal: '', benefit: '' };
    return {
        role: 'cliente',
        goal: title.toLowerCase(),
        benefit: 'resolver o problema descrito no pedido sem passos manuais',
    };
}

export async function suggestPriorities(features) {
    if (!check()) return { order: [] };
    const scored = features.map((f) => ({ id: f.id, impact: f.impact ?? 5, effort: f.effort ?? 5 }));
    const sorted = scored.sort((a, b) => b.impact - a.impact || a.effort - b.effort);
    return {
        order: sorted.map((f) => ({ ...f, reason: `Impacto ${f.impact} e esforço ${f.effort}.` })),
    };
}
