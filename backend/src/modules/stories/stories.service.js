import { HttpError } from '../../utils/HttpError.js';
import * as ai from '../../ai/index.js';
import * as repo from './stories.repository.js';

const APPROVED = ['approved', 'planned', 'delivered'];
const MIN_REQUEST_TEXT = 30;
const STORY_FIELDS = { role: 'o papel', goal: 'o objetivo', benefit: 'o benefício' };

function parseId(value, field) {
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id <= 0) throw new HttpError(400, 'Id inválido', field);
    return id;
}

function requiredText(value, field, label) {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text) throw new HttpError(400, `Preenche ${label}`, field);
    if (text.length > 500) throw new HttpError(400, 'Texto demasiado longo (máximo 500 caracteres)', field);
    return text;
}

// funcionalidade do produto e a sua User Story
async function load(productId, rawFeatureId, needStory = true) {
    const feature = await repo.findFeature(productId, parseId(rawFeatureId, 'featureId'));
    if (!feature) throw new HttpError(404, 'Funcionalidade não encontrada');

    const story = await repo.findStory(feature.id);
    if (needStory && !story) throw new HttpError(404, 'Esta funcionalidade ainda não tem User Story');
    return { feature, story };
}

function ensureConfirmed(story) {
    if (story.state === 'draft') throw new HttpError(409, 'Confirma primeiro o rascunho da User Story');
}

function validDraft(draft) {
    const values = {};
    for (const field of Object.keys(STORY_FIELDS)) {
        const text = typeof draft?.[field] === 'string' ? draft[field].trim() : '';
        if (!text || text.length > 500) throw new HttpError(503, 'A IA devolveu um rascunho inválido. Tenta novamente.');
        values[field] = text;
    }
    return values;
}

async function result(feature) {
    const story = await repo.findStory(feature.id);
    return {
        request: feature.requestId
            ? {
                id: feature.requestId,
                title: feature.requestTitle,
                description: feature.requestDescription,
                status: feature.requestStatus,
                authorName: feature.requestAuthorName,
                createdAt: feature.requestCreatedAt,
            }
            : null,
        story,
        criteria: story ? await repo.findCriteria(story.id) : [],
    };
}

export async function get(productId, rawFeatureId) {
    const { feature } = await load(productId, rawFeatureId, false);
    return result(feature);
}

export async function create(productId, rawFeatureId, userId, data = {}) {
    const { feature, story } = await load(productId, rawFeatureId, false);
    if (story) throw new HttpError(409, 'Esta funcionalidade já tem User Story');

    // se a funcionalidade veio de um pedido, o pedido tem de estar aprovado
    if (feature.requestId && !APPROVED.includes(feature.requestStatus)) {
        throw new HttpError(409, 'O pedido tem de estar aprovado para criar a User Story');
    }

    // papel, objetivo e beneficio sao obrigatorios
    const values = {};
    for (const [field, label] of Object.entries(STORY_FIELDS)) {
        values[field] = requiredText(data[field], field, label);
    }

    const storyId = await repo.createStory(feature.id, values, userId);
    await repo.addVersion(storyId, 'Versão inicial', userId);
    return result(feature);
}

export async function generate(productId, rawFeatureId, userId) {
    const { feature, story } = await load(productId, rawFeatureId, false);
    if (story) throw new HttpError(409, 'Esta funcionalidade já tem User Story');

    let source = { title: feature.title, description: feature.description ?? '' };
    if (feature.requestId) {
        if (!APPROVED.includes(feature.requestStatus)) {
            throw new HttpError(409, 'O pedido tem de estar aprovado para criar a User Story');
        }
        if ((feature.requestDescription ?? '').trim().length < MIN_REQUEST_TEXT) {
            throw new HttpError(400, 'O pedido tem pouca informação para gerar a User Story. Escreve-a manualmente.');
        }
        source = { title: feature.requestTitle, description: feature.requestDescription };
    }

    const draft = await ai.generateStory(source);
    await repo.createDraft(feature.id, validDraft(draft), userId);
    return result(feature);
}

export async function confirm(productId, rawFeatureId, userId, data = {}) {
    const { feature, story } = await load(productId, rawFeatureId);
    if (story.state !== 'draft') throw new HttpError(409, 'Esta User Story já está confirmada');

    const values = {};
    for (const [field, label] of Object.entries(STORY_FIELDS)) {
        values[field] = requiredText(data[field], field, label);
    }

    await repo.confirmStory(story.id, values);
    await repo.addVersion(story.id, 'Versão inicial', userId);
    return result(feature);
}

export async function discard(productId, rawFeatureId) {
    const { feature, story } = await load(productId, rawFeatureId);
    if (story.state !== 'draft') throw new HttpError(409, 'Só é possível descartar um rascunho por confirmar');

    await repo.deleteStory(story.id);
    return result(feature);
}

export async function update(productId, rawFeatureId, userId, data = {}) {
    const { feature, story } = await load(productId, rawFeatureId);
    ensureConfirmed(story);

    // so altera os campos enviados
    const values = { ...story };
    for (const [field, label] of Object.entries(STORY_FIELDS)) {
        if (data[field] !== undefined) values[field] = requiredText(data[field], field, label);
    }

    const changed = Object.keys(STORY_FIELDS).filter((field) => values[field] !== story[field]);
    if (changed.length > 0) {
        await repo.updateStory(story.id, values);
        await repo.addVersion(story.id, `Alterou ${changed.map((field) => STORY_FIELDS[field]).join(', ')}`, userId);
    }
    return result(feature);
}

export async function addCriterion(productId, rawFeatureId, userId, data = {}) {
    const { feature, story } = await load(productId, rawFeatureId);
    ensureConfirmed(story);
    const text = requiredText(data.text, 'text', 'o critério');
    await repo.addCriterion(story.id, text, userId);
    await repo.addVersion(story.id, `Adicionou o critério "${text}"`, userId);
    return result(feature);
}

export async function updateCriterion(productId, rawFeatureId, rawCriterionId, userId, data = {}) {
    const { feature, story } = await load(productId, rawFeatureId);
    ensureConfirmed(story);
    const text = requiredText(data.text, 'text', 'o critério');

    const updated = await repo.updateCriterion(story.id, parseId(rawCriterionId, 'criterionId'), text);
    if (!updated) throw new HttpError(404, 'Critério não encontrado');
    await repo.addVersion(story.id, `Alterou o critério para "${text}"`, userId);
    return result(feature);
}

export async function removeCriterion(productId, rawFeatureId, rawCriterionId, userId) {
    const { feature, story } = await load(productId, rawFeatureId);
    ensureConfirmed(story);

    const removed = await repo.removeCriterion(story.id, parseId(rawCriterionId, 'criterionId'));
    if (!removed) throw new HttpError(404, 'Critério não encontrado');
    await repo.addVersion(story.id, `Removeu o critério "${removed}"`, userId);
    return result(feature);
}

export async function versions(productId, rawFeatureId) {
    const { story } = await load(productId, rawFeatureId, false);
    return story ? repo.findVersions(story.id) : [];
}