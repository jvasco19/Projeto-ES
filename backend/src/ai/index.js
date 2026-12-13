import { HttpError } from '../utils/HttpError.js';
import * as gemini from './gemini.js';
import * as mock from './mock.js';

function provider() {
    return process.env.AI_PROVIDER === 'gemini' ? gemini : mock;
}

function unavailable(err) {
    console.error('Erro no serviço de IA:', err.message);
    return new HttpError(503, 'O serviço de IA não está disponível de momento. Tenta novamente daqui a pouco.');
}

export async function generateStory(request) {
    try {
        return await provider().generateStory(request);
    } catch (err) {
        throw unavailable(err);
    }
}

export async function suggestPriorities(features) {
    try {
        return await provider().suggestPriorities(features);
    } catch (err) {
        throw unavailable(err);
    }
}
