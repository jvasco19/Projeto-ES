import { HttpError } from '../../utils/HttpError.js';
import * as repo from './dependencies.repository.js';

function parseId(value, field) {
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id <= 0) {
        throw new HttpError(400, 'Id inválido', field);
    }
    return id;
}

async function findFeatureOr404(productId, rawFeatureId, field) {
    const feature = await repo.findFeature(productId, parseId(rawFeatureId, field));
    if (!feature) throw new HttpError(404, 'Funcionalidade não encontrada');
    return feature;
}

function findAffected(featureId, links) {
    const levels = new Map();
    let current = [featureId];
    let level = 1;
    while (current.length > 0) {
        const next = links
            .filter((l) => current.includes(l.dependsOnId) && l.featureId !== featureId && !levels.has(l.featureId))
            .map((l) => l.featureId);
        current = [...new Set(next)];
        current.forEach((id) => levels.set(id, level));
        level += 1;
    }
    return levels;
}

function uniqueBy(features, idKey, nameKey) {
    const found = new Map();
    for (const f of features) {
        if (f[idKey] && !found.has(f[idKey])) found.set(f[idKey], { id: f[idKey], name: f[nameKey] });
    }
    return [...found.values()];
}

export async function dependencies(productId, rawFeatureId) {
    const feature = await findFeatureOr404(productId, rawFeatureId, 'featureId');
    const links = await repo.findLinks(productId);
    const dependsOnIds = links.filter((l) => l.featureId === feature.id).map((l) => l.dependsOnId);
    const levels = findAffected(feature.id, links);
    const related = await repo.findFeatures(productId, [...dependsOnIds, ...levels.keys()]);
    const dependsOn = related.filter((f) => dependsOnIds.includes(f.id));
    const affected = related
        .filter((f) => levels.has(f.id))
        .map((f) => ({ ...f, level: levels.get(f.id) }));
    const impacted = [feature, ...affected];
    const shown = [feature.id, ...dependsOnIds, ...levels.keys()];
    const others = await repo.findOtherFeatures(productId, feature.id);
    return {
        feature,
        dependsOn,
        affected,
        sprints: uniqueBy(impacted.filter((f) => !f.sprintClosed), 'sprintId', 'sprintName'),
        releases: uniqueBy(impacted.filter((f) => f.releaseStatus !== 'done'), 'releaseId', 'releaseName'),
        links: links.filter((l) => shown.includes(l.featureId) && shown.includes(l.dependsOnId)),
        candidates: others.filter((f) => !dependsOnIds.includes(f.id)),
    };
}

export async function addDependency(productId, rawFeatureId, data = {}) {
    const feature = await findFeatureOr404(productId, rawFeatureId, 'featureId');
    const other = await findFeatureOr404(productId, data.dependsOnId, 'dependsOnId');
    if (other.id === feature.id) {
        throw new HttpError(400, 'Uma funcionalidade não pode depender de si própria', 'dependsOnId');
    }
    const links = await repo.findLinks(productId);
    if (links.some((l) => l.featureId === feature.id && l.dependsOnId === other.id)) {
        throw new HttpError(409, `"${feature.title}" já depende de "${other.title}"`, 'dependsOnId');
    }
    if (findAffected(feature.id, links).has(other.id)) {
        throw new HttpError(409, `"${other.title}" já depende de "${feature.title}". Isto cria uma dependência circular, por isso a dependência não foi guardada.`, 'dependsOnId');
    }
    await repo.addLink(feature.id, other.id);
    return dependencies(productId, feature.id);
}

export async function removeDependency(productId, rawFeatureId, rawDependsOnId) {
    const feature = await findFeatureOr404(productId, rawFeatureId, 'featureId');
    const removed = await repo.removeLink(feature.id, parseId(rawDependsOnId, 'dependsOnId'));
    if (!removed) throw new HttpError(404, 'Esta dependência não existe');
    return dependencies(productId, feature.id);
}
