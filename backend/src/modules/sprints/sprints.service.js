import { HttpError } from '../../utils/HttpError.js';
import * as repo from './sprints.repository.js';

// data no formato AAAA-MM-DD
function format(y, m, d) {
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function today() {
    const d = new Date();
    return format(d.getFullYear(), d.getMonth() + 1, d.getDate());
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

function parseName(value) {
    const name = typeof value === 'string' ? value.trim() : '';
    if (!name) throw new HttpError(400, 'Dá um nome ao sprint', 'name');
    return name;
}

function parseGoal(value) {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function parseCapacity(value) {
    const capacity = Number(value);
    if (!Number.isInteger(capacity) || capacity <= 0) {
        throw new HttpError(400, 'A capacidade tem de ser um número inteiro de pontos maior que 0', 'capacity');
    }
    return capacity;
}

function parseStartDate(value) {
    const startDate = parseDate(value);
    if (!startDate) throw new HttpError(400, 'Indica uma data de início válida', 'startDate');
    if (startDate < today()) throw new HttpError(400, 'A data de início já passou', 'startDate');
    return startDate;
}

function parseEndDate(value, startDate) {
    const endDate = parseDate(value);
    if (!endDate) throw new HttpError(400, 'Indica uma data de fim válida', 'endDate');
    if (endDate < startDate) throw new HttpError(400, 'O sprint tem de terminar depois de começar', 'endDate');
    return endDate;
}

// guarda o sprint se as datas não coincidirem com outro sprint do produto
async function save(productId, sprintId, work, startDate, endDate) {
    const overlap = await repo.findOverlap(productId, startDate, endDate, sprintId);
    if (overlap) {
        throw new HttpError(409, `As datas coincidem com o ${overlap.name}, que vai de ${overlap.startDate} a ${overlap.endDate}`, 'startDate');
    }
    try {
        return await work();
    } catch (err) {
        if (err.code === '23505') throw new HttpError(409, 'Já existe um sprint com esse nome', 'name');
        throw err;
    }
}

// um sprint novo não pode começar no passado
export async function create(productId, data = {}) {
    const name = parseName(data.name);
    const goal = parseGoal(data.goal);
    const startDate = parseStartDate(data.startDate);
    const endDate = parseEndDate(data.endDate, startDate);
    const capacity = parseCapacity(data.capacity);

    const id = await save(productId, null,
        () => repo.createSprint(productId, { name, goal, startDate, endDate, capacity }), startDate, endDate);
    return repo.findSprint(productId, id);
}

// os campos que não forem enviados mantêm o valor atual
// depois de o sprint começar já não muda a data de início, e depois de terminar já não muda nada
export async function update(productId, rawSprintId, data = {}) {
    const sprint = await findSprintOr404(productId, rawSprintId);
    if (sprint.state === 'closed') {
        throw new HttpError(409, `O ${sprint.name} já terminou. Já não podes alterá-lo.`);
    }

    const name = data.name !== undefined ? parseName(data.name) : sprint.name;
    const goal = data.goal !== undefined ? parseGoal(data.goal) : sprint.goal;
    const capacity = data.capacity !== undefined ? parseCapacity(data.capacity) : sprint.capacity;

    let startDate = sprint.startDate;
    if (data.startDate !== undefined && parseDate(data.startDate) !== sprint.startDate) {
        if (sprint.state !== 'planned') {
            throw new HttpError(400, `O ${sprint.name} já começou, por isso a data de início já não muda`, 'startDate');
        }
        startDate = parseStartDate(data.startDate);
    }
    let endDate = sprint.endDate;
    if (data.endDate !== undefined || startDate !== sprint.startDate) {
        endDate = parseEndDate(data.endDate ?? sprint.endDate, startDate);
        if (sprint.state === 'active' && endDate < today()) {
            throw new HttpError(400, 'A data de fim já passou', 'endDate');
        }
    }

    await save(productId, sprint.id,
        () => repo.updateSprint(sprint.id, { name, goal, startDate, endDate, capacity }), startDate, endDate);
    return repo.findSprint(productId, sprint.id);
}

// iniciar antes da data passa o início para hoje, só se nenhum outro sprint estiver a decorrer
export async function start(productId, rawSprintId) {
    const sprint = await findSprintOr404(productId, rawSprintId);
    if (sprint.state !== 'planned') {
        throw new HttpError(409, `O ${sprint.name} já começou.`);
    }
    const startDate = today();
    const overlap = await repo.findOverlap(productId, startDate, sprint.endDate, sprint.id);
    if (overlap) {
        throw new HttpError(409, `O ${overlap.name} ainda está a decorrer até ${overlap.endDate}. Só pode haver um sprint a decorrer de cada vez.`);
    }
    await repo.updateSprint(sprint.id, { ...sprint, startDate });
    return repo.findSprint(productId, sprint.id);
}

// só se apaga um sprint que ainda não começou, as funcionalidades voltam ao Product Backlog
export async function remove(productId, rawSprintId) {
    const sprint = await findSprintOr404(productId, rawSprintId);
    if (sprint.state !== 'planned') {
        throw new HttpError(409, `O ${sprint.name} já começou. Só podes apagar um sprint que ainda não começou.`);
    }
    await repo.deleteSprint(sprint.id);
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