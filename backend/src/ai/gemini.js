import { GoogleGenAI } from '@google/genai';

const STORY_SCHEMA = {
    type: 'object',
    properties: {
        role: { type: 'string', description: 'Quem precisa da funcionalidade, sem a palavra "Como"' },
        goal: { type: 'string', description: 'O que essa pessoa quer fazer, sem a palavra "quero"' },
        benefit: { type: 'string', description: 'Para que lhe serve, sem a palavra "para"' },
    },
    required: ['role', 'goal', 'benefit'],
};

const ORDER_SCHEMA = {
    type: 'object',
    properties: {
        order: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    id: { type: 'string' },
                    reason: { type: 'string' },
                },
                required: ['id', 'reason'],
            },
        },
    },
    required: ['order'],
};

async function askGemini(prompt, schema) {
    if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL) {
        throw new Error('Faltam GEMINI_API_KEY ou GEMINI_MODEL no .env');
    }

    const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { timeout: 60000 } });
    const response = await client.models.generateContent({
        model: process.env.GEMINI_MODEL,
        contents: prompt,
        config: {
            responseMimeType: 'application/json',
            responseJsonSchema: schema,
            thinkingConfig: { thinkingLevel: 'LOW' },
        },
    });
    return JSON.parse(response.text);
}

export async function generateStory({ title, description }) {
    const prompt = [
        'És o Product Manager de um produto de software.',
        'A partir do pedido de um cliente, escreve uma User Story em português de Portugal, no formato',
        '"Como <papel>, quero <objetivo>, para <benefício>". Devolve só o papel, o objetivo e o benefício,',
        'curtos e concretos, sem as palavras "Como", "quero" e "para".',
        `Título do pedido: ${title}`,
        `Descrição do pedido: ${description}`,
    ].join('\n');
    return askGemini(prompt, STORY_SCHEMA);
}

export async function suggestPriorities(features) {
    const prompt = [
        'És o Product Manager de um produto de software.',
        'Ordena estas funcionalidades do backlog da mais prioritária para a menos prioritária.',
        'O impacto vai de 1 a 10 (mais é melhor) e o esforço vai de 1 a 10 (menos é melhor).',
        'Para cada funcionalidade, explica numa frase curta em português de Portugal porque ficou nessa posição.',
        'Usa exatamente os ids recebidos, todos e sem repetir nenhum.',
        ...features.map((f) => `- id ${f.id}: ${f.title} (impacto ${f.impact}, esforço ${f.effort})`),
    ].join('\n');
    return askGemini(prompt, ORDER_SCHEMA);
}
