import { HttpError } from '../utils/HttpError.js';
import * as gemini from './gemini.js';
import * as mock from './mock.js';

export async function generateStory(request) {
    const ai = process.env.AI_PROVIDER === 'gemini' ? gemini : mock;
    try {
        return await ai.generateStory(request);
    } catch (err) {
        console.error('Erro no serviço de IA:', err.message);
        throw new HttpError(503, 'O serviço de IA não está disponível de momento. Tenta novamente daqui a pouco.');
    }
}
