import { HttpError } from '../../utils/HttpError.js';
import * as ai from '../../ai/index.js';
import * as repo from './features.repository.js';
import { advanceRequestOfFeature } from '../requests/requests.repository.js';
import { findMember } from '../members/members.repository.js';

const FLOW = ['todo', 'in_progress', 'in_review', 'done'];
const LABELS = { todo: 'Por fazer', in_progress: 'Em curso', in_review: 'Em revisão', done: 'Concluído' };
const STORY_POINTS = [1, 2, 3, 5, 8, 13, 21, 34];

function parseId(value, field) {
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id <= 0) {
        throw new HttpError(400, 'Id inválido', field);
    }
    return id;
}

// uma funcionalidade sem story points pode estar no sprint mas não sai de Por fazer
function allowedStatuses(status, storyPoints) {
    if (status === 'todo' && !storyPoints) return [];
    const index = FLOW.indexOf(status);
    return FLOW.filter((s, i) => Math.abs(i - index) === 1);
}

function nextStatus(status) {
    return FLOW[FLOW.indexOf(status) + 1] ?? null;
}

// mudam o estado os developers da equipa da funcionalidade e quem for o responsável por ela
function canChange(role, myTeamId, feature, userId) {
    const isAssignee = feature.assigneeId !== null && String(feature.assigneeId) === String(userId);
    const isTeamDeveloper = role === 'developer' && feature.teamId !== null && feature.teamId === myTeamId;
    return isAssignee || isTeamDeveloper;
}

async function findFeatureOr404(productId, rawFeatureId) {
    const featureId = parseId(rawFeatureId, 'featureId');
    const feature = await repo.findFeature(productId, featureId);
    if (!feature) throw new HttpError(404, 'Funcionalidade não encontrada');
    return feature;
}

async function findActiveFeatureOr404(productId, rawFeatureId) {
    const feature = await findFeatureOr404(productId, rawFeatureId);
    if (feature.archivedAt) throw new HttpError(409, 'Esta funcionalidade está arquivada');
    return feature;
}

export async function board(productId, userId, role) {
    const myTeamId = await repo.findUserTeamId(productId, userId);
    const features = await repo.findBoard(productId);
    return {
        myTeamId,
        features: features.map((f) => ({
            id: f.id,
            title: f.title,
            status: f.status,
            storyPoints: f.storyPoints,
            teamId: f.teamId,
            teamName: f.teamName,
            assigneeId: f.assigneeId,
            assigneeName: f.assigneeName,
            sprintId: f.sprintId,
            canMove: canChange(role, myTeamId, f, userId),
        })),
    };
}

export async function detail(productId, userId, role, rawFeatureId) {
    const feature = await findFeatureOr404(productId, rawFeatureId);
    const myTeamId = await repo.findUserTeamId(productId, userId);
    const statusLog = await repo.findStatusLog(feature.id);
    const teamLog = await repo.findTeamLog(feature.id);
    return {
        id: feature.id,
        title: feature.title,
        description: feature.description,
        status: feature.status,
        storyPoints: feature.storyPoints,
        impact: feature.impact,
        effort: feature.effort,
        teamId: feature.teamId,
        teamName: feature.teamName,
        assigneeId: feature.assigneeId,
        assigneeName: feature.assigneeName,
        releaseId: feature.releaseId,
        releaseName: feature.releaseName,
        releaseObjective: feature.releaseObjective,
        sprintId: feature.sprintId,
        sprintName: feature.sprintName,
        createdAt: feature.createdAt,
        archivedAt: feature.archivedAt,
        nextStatus: nextStatus(feature.status),
        allowedStatuses: allowedStatuses(feature.status, feature.storyPoints),
        canChangeStatus: canChange(role, myTeamId, feature, userId),
        statusLog,
        teamLog,
    };
}

export async function changeStatus(productId, userId, role, rawFeatureId, data = {}) {
    const status = data.status;
    if (!FLOW.includes(status)) throw new HttpError(400, 'Escolhe um estado válido', 'status');
    const feature = await findActiveFeatureOr404(productId, rawFeatureId);
    const myTeamId = await repo.findUserTeamId(productId, userId);
    if (!canChange(role, myTeamId, feature, userId)) {
        throw new HttpError(403, 'Só os developers da equipa da funcionalidade e o responsável mudam o estado');
    }
    if (status === feature.status) {
        throw new HttpError(400, `A funcionalidade já está em "${LABELS[status]}"`, 'status');
    }
    if (feature.status === 'todo' && !feature.storyPoints) {
        throw new HttpError(400, 'Estima os story points antes de começar a funcionalidade', 'status');
    }
    const allowed = allowedStatuses(feature.status, feature.storyPoints);
    if (!allowed.includes(status)) {
        const options = allowed.map((s) => `"${LABELS[s]}"`).join(' ou ');
        throw new HttpError(400, `De "${LABELS[feature.status]}" só podes passar para ${options}`, 'status');
    }
    const changed = await repo.changeStatus(feature.id, feature.status, status, userId);
    if (!changed) {
        throw new HttpError(409, 'O estado foi alterado por outra pessoa. Atualiza a página.');
    }
    // quando a funcionalidade é concluída, o pedido de onde veio fica entregue
    if (status === 'done') {
        await advanceRequestOfFeature(feature.id, 'delivered', ['approved', 'planned'], userId);
    }
    return detail(productId, userId, role, feature.id);
}

// o Project Manager atribui a funcionalidade a uma equipa (teamId null tira-a da equipa)
export async function changeTeam(productId, userId, role, rawFeatureId, data = {}) {
    const feature = await findActiveFeatureOr404(productId, rawFeatureId);

    let team = null;
    if (data.teamId !== null) {
        const teamId = parseId(data.teamId, 'teamId');
        team = await repo.findTeamWithLoad(productId, teamId);
        if (!team) throw new HttpError(400, 'Escolhe uma equipa deste produto', 'teamId');
    }

    if (Number(team?.id ?? 0) === Number(feature.teamId ?? 0)) {
        const message = team ? `A funcionalidade já está atribuída à equipa ${team.name}` : 'A funcionalidade já está sem equipa';
        throw new HttpError(400, message, 'teamId');
    }

    // se a equipa já estiver no limite ou passar a capacidade, só atribui com confirmação
    if (team) {
        const points = feature.status === 'done' ? 0 : (feature.storyPoints ?? 0);
        const newLoad = team.load + points;
        if ((team.load >= team.capacity || newLoad > team.capacity) && data.confirm !== true) {
            throw new HttpError(
                409,
                `A equipa ${team.name} fica sobrecarregada: passa a ter ${newLoad} de ${team.capacity} pontos. Confirma para atribuir mesmo assim.`,
                'confirm'
            );
        }
    }

    await repo.changeTeam(feature.id, team, feature.teamName, userId);
    return detail(productId, userId, role, feature.id);
}

function parseScore(value, field, label) {
    if (!Number.isInteger(value) || value < 1 || value > 10) {
        throw new HttpError(400, `${label} tem de ser um número inteiro de 1 a 10`, field);
    }
    return value;
}

export async function backlog(productId) {
    return repo.findBacklog(productId);
}

export async function create(productId, userId, data = {}) {
    const title = typeof data.title === 'string' ? data.title.trim() : '';
    if (!title) throw new HttpError(400, 'Indica o título da funcionalidade', 'title');
    const description = typeof data.description === 'string' && data.description.trim()
        ? data.description.trim()
        : null;
    const featureId = await repo.insertFeature(productId, title, description, userId);
    return repo.findBacklogItem(productId, featureId);
}

export async function changePriority(productId, rawFeatureId, data = {}) {
    const hasImpact = data.impact !== undefined;
    const hasEffort = data.effort !== undefined;
    if (!hasImpact && !hasEffort) throw new HttpError(400, 'Indica o impacto ou o esforço', 'impact');
    const impact = hasImpact ? parseScore(data.impact, 'impact', 'O impacto') : undefined;
    const effort = hasEffort ? parseScore(data.effort, 'effort', 'O esforço') : undefined;
    const feature = await findActiveFeatureOr404(productId, rawFeatureId);
    await repo.updatePriority(
        productId,
        feature.id,
        hasImpact ? impact : feature.impact,
        hasEffort ? effort : feature.effort
    );
    return repo.findBacklog(productId);
}

export async function changePosition(productId, rawFeatureId, data = {}) {
    const position = data.position;
    if (!Number.isInteger(position) || position < 1) {
        throw new HttpError(400, 'A posição tem de ser um número inteiro maior que 0', 'position');
    }
    const feature = await findActiveFeatureOr404(productId, rawFeatureId);
    const ids = await repo.findBacklogIds(productId);
    const order = ids.filter((id) => id !== feature.id);
    const index = Math.min(position, ids.length) - 1;
    order.splice(index, 0, feature.id);
    await repo.saveBacklogOrder(order);
    return repo.findBacklog(productId);
}

export async function update(productId, userId, role, rawFeatureId, data = {}) {
    const title = typeof data.title === 'string' ? data.title.trim() : '';
    if (!title) throw new HttpError(400, 'Indica o título da funcionalidade', 'title');
    const description = typeof data.description === 'string' && data.description.trim()
        ? data.description.trim()
        : null;
    const feature = await findActiveFeatureOr404(productId, rawFeatureId);
    await repo.updateDetails(feature.id, title, description);
    return detail(productId, userId, role, feature.id);
}

export async function archive(productId, userId, rawFeatureId) {
    const feature = await findActiveFeatureOr404(productId, rawFeatureId);
    await repo.archive(feature.id, userId);
}

async function checkAssignee(productId, userId, role, feature, assigneeId) {
    if (role === 'project_manager') {
        if (assigneeId === null) return;
        if (feature.teamId === null) {
            throw new HttpError(400, 'Atribui primeiro a funcionalidade a uma equipa', 'assigneeId');
        }
        const member = await findMember(productId, assigneeId);
        if (!member || Number(member.teamId) !== Number(feature.teamId)) {
            throw new HttpError(400, `Escolhe uma pessoa da equipa ${feature.teamName}`, 'assigneeId');
        }
        if (member.role !== 'developer') {
            throw new HttpError(400, 'Só os developers podem ser responsáveis por uma funcionalidade', 'assigneeId');
        }
        return;
    }
    if (assigneeId === null) {
        if (Number(feature.assigneeId) !== userId) {
            throw new HttpError(403, 'Só podes deixar de ser responsável de uma funcionalidade tua');
        }
        return;
    }
    if (assigneeId !== userId) throw new HttpError(403, 'Só te podes atribuir a ti próprio');
    const myTeamId = await repo.findUserTeamId(productId, userId);
    if (feature.teamId === null || Number(myTeamId) !== Number(feature.teamId)) {
        throw new HttpError(403, 'Esta funcionalidade está atribuída a outra equipa');
    }
    if (feature.assigneeId !== null) {
        throw new HttpError(409, `A funcionalidade já tem como responsável ${feature.assigneeName}`, 'assigneeId');
    }
}

export async function changeAssignee(productId, userId, role, rawFeatureId, data = {}) {
    if (data.assigneeId === undefined) throw new HttpError(400, 'Indica o responsável', 'assigneeId');
    const assigneeId = data.assigneeId === null ? null : parseId(data.assigneeId, 'assigneeId');
    const feature = await findActiveFeatureOr404(productId, rawFeatureId);
    await checkAssignee(productId, userId, role, feature, assigneeId);
    if (Number(assigneeId ?? 0) === Number(feature.assigneeId ?? 0)) {
        const message = assigneeId === null ? 'A funcionalidade já está sem responsável' : `${feature.assigneeName} já é o responsável`;
        throw new HttpError(400, message, 'assigneeId');
    }
    const changed = await repo.changeAssignee(feature.id, feature.assigneeId, assigneeId);
    if (!changed) throw new HttpError(409, 'O responsável foi alterado por outra pessoa. Atualiza a página.');
    return detail(productId, userId, role, feature.id);
}

export async function changeEstimate(productId, userId, role, rawFeatureId, data = {}) {
    const storyPoints = data.storyPoints ?? null;
    if (storyPoints !== null && !STORY_POINTS.includes(storyPoints)) {
        throw new HttpError(400, `Os story points têm de ser um destes valores: ${STORY_POINTS.join(', ')}`, 'storyPoints');
    }
    const feature = await findActiveFeatureOr404(productId, rawFeatureId);
    await repo.changeEstimate(feature.id, storyPoints);
    return detail(productId, userId, role, feature.id);
}

function validScore(value) {
    return Number.isInteger(value) && value >= 1 && value <= 10;
}

function dependenciesFirst(items) {
    const result = [];
    const add = (item) => {
        if (result.includes(item)) return;
        for (const id of item.dependsOn) {
            const before = items.find((other) => other.id === id);
            if (before) add(before);
        }
        result.push(item);
    };
    items.forEach(add);
    return result;
}

export async function suggestion(productId) {
    const backlog = await repo.findBacklog(productId);
    const links = await repo.findDependencies(productId);
    const features = backlog.map((f) => ({
        id: String(f.id),
        title: f.title,
        description: f.description ?? '',
        status: f.status,
        impact: f.impact,
        effort: f.effort,
        dependsOn: links.filter((l) => String(l.featureId) === String(f.id)).map((l) => String(l.dependsOnId)),
    }));
    if (features.length < 2) {
        throw new HttpError(400, 'Não há dados suficientes para sugerir uma ordem. O backlog precisa de pelo menos duas funcionalidades.');
    }

    const answer = await ai.suggestPriorities(features);
    const order = Array.isArray(answer?.order) ? answer.order : [];
    const ids = order.map((item) => String(item.id));
    const valid = order.length === features.length
        && features.every((f) => ids.includes(f.id))
        && order.every((item) => validScore(item.impact) && validScore(item.effort)
            && typeof item.reason === 'string' && item.reason.trim() !== '');
    if (!valid) throw new HttpError(503, 'A IA devolveu uma sugestão inválida. Tenta novamente.');

    const suggested = order.map((item) => {
        const feature = features.find((f) => f.id === String(item.id));
        return {
            id: feature.id,
            title: feature.title,
            dependsOn: feature.dependsOn,
            currentImpact: feature.impact,
            currentEffort: feature.effort,
            impact: item.impact,
            effort: item.effort,
            reason: item.reason.trim(),
        };
    });
    return dependenciesFirst(suggested);
}

export async function acceptOrder(productId, data = {}) {
    const items = Array.isArray(data.items) ? data.items : [];
    const ids = items.map((item) => String(item?.id));
    const current = (await repo.findBacklogIds(productId)).map(String);
    const valid = items.length > 0
        && new Set(ids).size === ids.length
        && ids.every((id) => current.includes(id))
        && items.every((item) => validScore(item.impact) && validScore(item.effort));
    if (!valid) {
        throw new HttpError(400, 'A sugestão tem de ter funcionalidades deste backlog, sem repetir, com impacto e esforço de 1 a 10', 'items');
    }

    await repo.saveSuggestion(items, [...ids, ...current.filter((id) => !ids.includes(id))]);
    return repo.findBacklog(productId);
}