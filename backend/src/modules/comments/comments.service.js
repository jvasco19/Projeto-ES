import { HttpError } from '../../utils/HttpError.js';
import * as repo from './comments.repository.js';

const MAX_LENGTH = 2000;

function parseId(value, field) {
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id <= 0) throw new HttpError(400, 'Id inválido', field);
    return id;
}

async function loadFeature(productId, rawFeatureId) {
    const feature = await repo.findFeature(productId, parseId(rawFeatureId, 'featureId'));
    if (!feature) throw new HttpError(404, 'Funcionalidade não encontrada');
    return feature;
}

// só letras de a a z, sem acentos nem maiúsculas
function simplify(text) {
    return [...text.normalize('NFD').toLowerCase()].filter((c) => c >= 'a' && c <= 'z').join('');
}

// palavras do texto, separadas por espaços, tabs ou mudanças de linha
function words(text) {
    const list = [];
    let word = '';
    for (const c of text) {
        if (c.trim() === '') {
            if (word) list.push(word);
            word = '';
        } else {
            word += c;
        }
    }
    if (word) list.push(word);
    return list;
}

// nomes escritos depois de @
function mentionsIn(text) {
    const names = [];
    for (const word of words(text.normalize('NFC'))) {
        if (!word.startsWith('@')) continue;
        let name = '';
        for (const c of word.slice(1)) {
            const isLetter = c.toLowerCase() !== c.toUpperCase();
            if (!isLetter) break;
            name += c;
        }
        if (name && !names.includes(name)) names.push(name);
    }
    return names;
}

// membros a quem o nome se refere: primeiro nome ("@Rui") ou nome completo junto ("@RuiMatos")
function membersNamed(team, name) {
    const wanted = simplify(name);
    return team.filter((m) => simplify(m.name.split(' ')[0]) === wanted || simplify(m.name) === wanted);
}

async function result(featureId, userId) {
    const rows = await repo.findComments(featureId);
    const comments = [];
    for (const row of rows) {
        const { parentId, ...item } = row;
        item.mine = Number(item.authorId) === userId;
        if (parentId === null) {
            comments.push({ ...item, replies: [] });
        } else {
            const parent = comments.find((c) => c.id === parentId);
            if (parent) parent.replies.push(item);
        }
    }
    return comments;
}

export async function list(productId, rawFeatureId, userId) {
    const feature = await loadFeature(productId, rawFeatureId);
    return result(feature.id, userId);
}

export async function create(productId, rawFeatureId, userId, data = {}) {
    const feature = await loadFeature(productId, rawFeatureId);
    if (!feature.storyId) throw new HttpError(409, 'Cria primeiro a User Story para abrir a discussão');

    const body = typeof data.body === 'string' ? data.body.trim() : '';
    if (!body) throw new HttpError(400, 'Escreve alguma coisa antes de enviar', 'body');
    if (body.length > MAX_LENGTH) {
        throw new HttpError(400, `Comentário demasiado longo (máximo ${MAX_LENGTH} caracteres)`, 'body');
    }

    // numa resposta, o comentário respondido tem de ser desta funcionalidade e não pode ser outra resposta
    let parentId = null;
    if (data.parentId !== undefined && data.parentId !== null) {
        parentId = parseId(data.parentId, 'parentId');
        const parent = await repo.findComment(feature.id, parentId);
        if (!parent) throw new HttpError(404, 'Comentário não encontrado');
        if (parent.parentId !== null) {
            throw new HttpError(400, 'Responde ao comentário principal, não a uma resposta', 'parentId');
        }
    }

    // todas as menções têm de ser da equipa
    const team = await repo.findTeamMembers(productId);
    const mentioned = [];
    for (const name of mentionsIn(body)) {
        const found = membersNamed(team, name);
        if (found.length === 0) {
            throw new HttpError(400, `Não encontrámos "@${name}" na equipa. Corrige a menção; nenhuma notificação foi enviada`, 'body');
        }
        for (const member of found) {
            const id = Number(member.id);
            if (id !== userId && !mentioned.includes(id)) mentioned.push(id);
        }
    }

    await repo.createComment(feature.id, userId, parentId, body, mentioned);
    return result(feature.id, userId);
}

export async function remove(productId, rawFeatureId, rawCommentId, userId) {
    const feature = await loadFeature(productId, rawFeatureId);
    const commentId = parseId(rawCommentId, 'commentId');

    const comment = await repo.findComment(feature.id, commentId);
    if (!comment) throw new HttpError(404, 'Comentário não encontrado');
    if (Number(comment.authorId) !== userId) throw new HttpError(403, 'Só podes apagar os teus comentários');

    await repo.deleteComment(commentId);
    return result(feature.id, userId);
}

// o Product Manager fixa uma resposta sua como decisão oficial
export async function pin(productId, rawFeatureId, rawCommentId, userId) {
    const feature = await loadFeature(productId, rawFeatureId);
    const commentId = parseId(rawCommentId, 'commentId');

    const comment = await repo.findComment(feature.id, commentId);
    if (!comment) throw new HttpError(404, 'Comentário não encontrado');
    if (comment.parentId === null) {
        throw new HttpError(409, 'Só uma resposta a uma dúvida pode ser a decisão oficial');
    }
    if (Number(comment.authorId) !== userId) {
        throw new HttpError(403, 'Só podes fixar as tuas próprias respostas');
    }

    await repo.setOfficial(feature.id, commentId);
    return result(feature.id, userId);
}

export async function unpin(productId, rawFeatureId, rawCommentId, userId) {
    const feature = await loadFeature(productId, rawFeatureId);
    const commentId = parseId(rawCommentId, 'commentId');

    const comment = await repo.findComment(feature.id, commentId);
    if (!comment) throw new HttpError(404, 'Comentário não encontrado');

    await repo.clearOfficial(commentId);
    return result(feature.id, userId);
}