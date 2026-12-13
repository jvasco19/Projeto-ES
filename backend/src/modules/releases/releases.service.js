import { HttpError } from '../../utils/HttpError.js';
import * as repo from './releases.repository.js';
import { advanceRequestOfFeature } from '../requests/requests.repository.js';

// data no formato AAAA-MM-DD
function format(y, m, d) {
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// devolve a data como AAAA-MM-DD, ou null se não existir no calendário
function parseDate(value) {
    if (typeof value !== 'string') return null;
    const [y, m, d] = value.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
    return format(y, m, d);
}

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

const STATUSES = ['planned', 'in_progress', 'done'];

function parseName(value) {
    const name = typeof value === 'string' ? value.trim() : '';
    if (!name) throw new HttpError(400, 'Dá um nome à release', 'name');
    return name;
}

function parseObjective(value) {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function parseDates(rawStart, rawEnd, subject = 'A release') {
    const startDate = parseDate(rawStart);
    if (!startDate) throw new HttpError(400, 'Indica uma data de início válida', 'startDate');
    const endDate = parseDate(rawEnd);
    if (!endDate) throw new HttpError(400, 'Indica uma data de fim válida', 'endDate');
    if (endDate < startDate) throw new HttpError(400, `${subject} tem de terminar depois de começar`, 'endDate');
    return { startDate, endDate };
}

// sem milestone fica null, com milestone tem de ser do mesmo produto
async function parseMilestone(productId, value) {
    if (value === null || value === '') return null;
    const milestoneId = parseId(value, 'milestoneId');
    if (!(await repo.milestoneExists(productId, milestoneId))) {
        throw new HttpError(400, 'Essa milestone não é deste produto', 'milestoneId');
    }
    return milestoneId;
}

async function save(work) {
    try {
        return await work();
    } catch (err) {
        if (err.code === '23505') throw new HttpError(409, 'Já existe uma release com esse nome', 'name');
        throw err;
    }
}

async function withFeatures(productId, releaseId) {
    const release = await repo.findRelease(productId, releaseId);
    const features = (await repo.findPlannedFeatures(productId)).filter((f) => f.releaseId === release.id);
    return { ...release, features };
}

// a release começa como planeada e a milestone é opcional
export async function create(productId, data = {}) {
    const name = parseName(data.name);
    const objective = parseObjective(data.objective);
    const { startDate, endDate } = parseDates(data.startDate, data.endDate);
    const milestoneId = data.milestoneId === undefined ? null : await parseMilestone(productId, data.milestoneId);

    const id = await save(() => repo.createRelease(productId, { name, objective, startDate, endDate, milestoneId }));
    return withFeatures(productId, id);
}

// os campos que não forem enviados mantêm o valor atual
export async function update(productId, rawReleaseId, data = {}) {
    const release = await findReleaseOr404(productId, rawReleaseId);
    const name = data.name !== undefined ? parseName(data.name) : release.name;
    const objective = data.objective !== undefined ? parseObjective(data.objective) : release.objective;
    const { startDate, endDate } = parseDates(data.startDate ?? release.startDate, data.endDate ?? release.endDate);
    const milestoneId = data.milestoneId !== undefined ? await parseMilestone(productId, data.milestoneId) : release.milestoneId;

    const status = data.status ?? release.status;
    if (!STATUSES.includes(status)) throw new HttpError(400, 'Estado inválido', 'status');

    await save(() => repo.updateRelease(release.id, { name, objective, startDate, endDate, milestoneId, status }));
    return withFeatures(productId, release.id);
}

// uma release lançada fica no histórico, as outras podem ser apagadas e as funcionalidades voltam a estar por planear
export async function remove(productId, rawReleaseId) {
    const release = await findReleaseOr404(productId, rawReleaseId);
    if (release.status === 'done') {
        throw new HttpError(409, `A release ${release.name} já foi lançada e faz parte do histórico. Não pode ser apagada.`);
    }
    await repo.deleteRelease(release.id);
}

export async function detail(productId, rawReleaseId) {
    const release = await findReleaseOr404(productId, rawReleaseId);
    const features = (await repo.findPlannedFeatures(productId)).filter((f) => f.releaseId === release.id);
    const candidates = await repo.findCandidates(productId, release.id);
    return { ...release, features, candidates };
}

// ao entrar numa release, o pedido aprovado de onde veio a funcionalidade passa a planeado
export async function addFeature(productId, rawReleaseId, data = {}, userId) {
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
    await advanceRequestOfFeature(feature.id, 'planned', ['approved'], userId);
    return detail(productId, release.id);
}

export async function changeFeatureDates(productId, rawReleaseId, rawFeatureId, data = {}) {
    const release = await findReleaseOr404(productId, rawReleaseId);
    ensureOpen(release);
    const feature = await findFeatureOr404(productId, rawFeatureId);
    if (feature.releaseId !== release.id) {
        throw new HttpError(404, `"${feature.title}" não está na release ${release.name}`);
    }
    const { startDate, endDate } = parseDates(data.startDate, data.endDate, 'A funcionalidade');
    await repo.changeFeatureDates(feature.id, startDate, endDate);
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