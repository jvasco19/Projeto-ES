import { HttpError } from '../../utils/HttpError.js';
import * as repo from './dependencies.repository.js';

function parseId(value) {
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id <= 0) {
        throw new HttpError(400, 'Id inválido', 'featureId');
    }
    return id;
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
    const feature = await repo.findFeature(productId, parseId(rawFeatureId));
    if (!feature) throw new HttpError(404, 'Funcionalidade não encontrada');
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
    return {
        feature,
        dependsOn,
        affected,
        sprints: uniqueBy(impacted.filter((f) => !f.sprintClosed), 'sprintId', 'sprintName'),
        releases: uniqueBy(impacted.filter((f) => f.releaseStatus !== 'done'), 'releaseId', 'releaseName'),
        links: links.filter((l) => shown.includes(l.featureId) && shown.includes(l.dependsOnId)),
    };
}
