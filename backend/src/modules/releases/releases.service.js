import { HttpError } from '../../utils/HttpError.js';
import * as repo from './releases.repository.js';

function parseId(value, field) {
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id <= 0) {
        throw new HttpError(400, 'Id inválido', field);
    }
    return id;
}

async function findReleaseOr404(productId, rawReleaseId) {
    const release = await repo.findRelease(productId, parseId(rawReleaseId, 'releaseId'));
    if (!release) throw new HttpError(404, 'Release não encontrada');
    return release;
}

async function findFeatureOr404(productId, rawFeatureId) {
    const feature = await repo.findFeature(productId, parseId(rawFeatureId, 'featureId'));
    if (!feature) throw new HttpError(404, 'Funcionalidade não encontrada');
    return feature;
}

function ensureOpen(release) {
    if (release.status === 'done') {
        throw new HttpError(409, `A release ${release.name} já foi lançada. Já não podes mudar as funcionalidades.`);
    }
}

export async function list(productId) {
    const releases = await repo.findReleases(productId);
    const features = await repo.findPlannedFeatures(productId);
    return releases.map((r) => ({ ...r, features: features.filter((f) => f.releaseId === r.id) }));
}

export async function detail(productId, rawReleaseId) {
    const release = await findReleaseOr404(productId, rawReleaseId);
    const features = (await repo.findPlannedFeatures(productId)).filter((f) => f.releaseId === release.id);
    const candidates = await repo.findCandidates(productId, release.id);
    return { ...release, features, candidates };
}

export async function addFeature(productId, rawReleaseId, data = {}) {
    const release = await findReleaseOr404(productId, rawReleaseId);
    ensureOpen(release);
    const feature = await findFeatureOr404(productId, data.featureId);
    if (feature.releaseId === release.id) {
        throw new HttpError(409, `"${feature.title}" já está na release ${release.name}`, 'featureId');
    }
    if (feature.releaseId) {
        throw new HttpError(409, `"${feature.title}" já está na release ${feature.releaseName}. Retira-a dessa release primeiro.`, 'featureId');
    }
    await repo.addToRelease(feature.id, release);
    return detail(productId, release.id);
}

export async function removeFeature(productId, rawReleaseId, rawFeatureId) {
    const release = await findReleaseOr404(productId, rawReleaseId);
    ensureOpen(release);
    const feature = await findFeatureOr404(productId, rawFeatureId);
    if (feature.releaseId !== release.id) {
        throw new HttpError(404, `"${feature.title}" não está na release ${release.name}`);
    }
    await repo.removeFromRelease(feature.id);
    return detail(productId, release.id);
}

export async function roadmap(productId) {
    const items = await repo.findRoadmapItems(productId);
    const inTerm = (term) => items
        .filter((i) => i.term === term)
        .map((i) => ({ id: i.id, title: i.title, releaseName: i.releaseName }));
    return {
        shortTerm: inTerm('shortTerm'),
        mediumTerm: inTerm('mediumTerm'),
        longTerm: inTerm('longTerm'),
        done: inTerm('done'),
    };
}