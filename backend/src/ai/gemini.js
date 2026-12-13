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

export async function generateStory({ title, description }) {
    if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL) {
        throw new Error('Faltam GEMINI_API_KEY ou GEMINI_MODEL no .env');
    }

    const prompt = [
        'És o Product Manager de um produto de software.',
        'A partir do pedido de um cliente, escreve uma User Story em português de Portugal, no formato',
        '"Como <papel>, quero <objetivo>, para <benefício>". Devolve só o papel, o objetivo e o benefício,',
        'curtos e concretos, sem as palavras "Como", "quero" e "para".',
        `Título do pedido: ${title}`,
        `Descrição do pedido: ${description}`,
    ].join('\n');

    const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { timeout: 60000 } });
    const response = await client.models.generateContent({
        model: process.env.GEMINI_MODEL,
        contents: prompt,
        config: {
            responseMimeType: 'application/json',
            responseJsonSchema: STORY_SCHEMA,
            thinkingConfig: { thinkingLevel: 'LOW' },
        },
    });
    return JSON.parse(response.text);
}
