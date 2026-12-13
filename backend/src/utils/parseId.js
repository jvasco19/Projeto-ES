import { HttpError } from './HttpError.js';

// id de um recurso: tem de ser um inteiro positivo
export function parseId(value, field) {
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id <= 0) {
        throw new HttpError(400, 'Id inválido', field);
    }
    return id;
}
