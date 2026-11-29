import { HttpError } from '../../utils/HttpError.js';
import * as repo from './sprints.repository.js';

function parseId(value, field) {
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id <= 0) {
        throw new HttpError(400, 'Id inválido', field);
    }
    return id;
}

async function findSprintOr404(productId, rawSprintId) {
    const sprint = await repo.findSprint(productId, parseId(rawSprintId, 'sprintId'));
    if (!sprint) throw new HttpError(404, 'Sprint não encontrado');
    return sprint;
}

async function findFeatureOr404(productId, rawFeatureId) {
    const feature = await repo.findFeature(productId, parseId(rawFeatureId, 'featureId'));
    if (!feature) throw new HttpError(404, 'Funcionalidade não encontrada');
    return feature;
}

function ensurePlanned(sprint) {
    if (sprint.state === 'closed') {
        throw new HttpError(409, `O ${sprint.name} já terminou.`);
    }
    if (sprint.state !== 'planned') {
        throw new HttpError(409, `O ${sprint.name} já começou. Só podes planear um sprint que ainda não começou.`);
    }
}

export async function list(productId) {
    return repo.findSprints(productId);
}

export async function detail(productId, rawSprintId) {
    const sprint = await findSprintOr404(productId, rawSprintId);
    const features = await repo.findSprintFeatures(sprint.id);
    const candidates = await repo.findCandidates(productId, sprint.id);
    return { ...sprint, features, candidates };
}

export async function addFeature(productId, rawSprintId, data = {}) {
    const sprint = await findSprintOr404(productId, rawSprintId);
    ensurePlanned(sprint);
    const feature = await findFeatureOr404(productId, data.featureId);
    if (feature.sprintId === sprint.id) {
        throw new HttpError(409, `"${feature.title}" já está no ${sprint.name}`, 'featureId');
    }
    if (feature.sprintId && !feature.sprintClosed) {
        throw new HttpError(409, `"${feature.title}" já está no ${feature.sprintName}. Retira-a desse sprint primeiro.`, 'featureId');
    }
    if (feature.status === 'done') {
        throw new HttpError(400, 'Uma funcionalidade concluída não pode ir para um sprint', 'featureId');
    }
    if (!feature.storyPoints) {
        throw new HttpError(400, 'Estima os story points da funcionalidade antes de a pores no sprint', 'featureId');
    }
    const total = sprint.committed + feature.storyPoints;
    if (total > sprint.capacity && data.confirm !== true) {
        throw new HttpError(409, `Com "${feature.title}" o ${sprint.name} fica com ${total} de ${sprint.capacity} pontos. Confirma para guardar mesmo assim.`, 'confirm');
    }
    await repo.setSprint(feature.id, sprint.id);
    return detail(productId, sprint.id);
}

export async function removeFeature(productId, rawSprintId, rawFeatureId) {
    const sprint = await findSprintOr404(productId, rawSprintId);
    ensurePlanned(sprint);
    const feature = await findFeatureOr404(productId, rawFeatureId);
    if (feature.sprintId !== sprint.id) {
        throw new HttpError(404, `"${feature.title}" não está no ${sprint.name}`);
    }
    await repo.setSprint(feature.id, null);
    return detail(productId, sprint.id);
}