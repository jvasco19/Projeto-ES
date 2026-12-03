import { HttpError } from '../../utils/HttpError.js';
import * as milestones from '../milestones/milestones.service.js';
import {
    findRequestsByAuthor,
    findRequestById,
    findAttachmentsByRequest,
    findStatusChangesByRequest,
    findNotificationsForUser,
    findRequirementChangesForUser,
    findManagedProducts,
    findStaleRequestsForUser,
    findMentionsForUser,
    findRepliesForUser,
} from './me.repository.js';

const NORMAL_PATH = ['submitted', 'in_review', 'approved', 'planned', 'delivered'];
const REJECTED_PATH = ['submitted', 'in_review', 'rejected'];
const STALE_DAYS = 7;

export async function listMyRequests(userID) {
    return findRequestsByAuthor(userID);
}

export async function getMyRequest(userID, rawID) {
    const requestId = Number(rawID);
    if (!Number.isSafeInteger(requestId) || requestId <= 0){
        throw new HttpError(400, 'O id do pedido tem de ser um número inteiro', 'id');
    }
    const request = await findRequestById(requestId);
    if (!request){
        throw new HttpError(404, 'Pedido não encontrado');
    }
    if (Number(request.authorId) !== userID){
        throw new HttpError(403, 'Este pedido não pertence à tua conta');
    }

    const attachments = await findAttachmentsByRequest(requestId);
    const changes = await findStatusChangesByRequest(requestId);

    return{
        id: request.id,
        title: request.title,
        description: request.description,
        status: request.status,
        category: request.category,
        rejectionReason: request.rejectionReason,
        productId: request.productId,
        productName: request.productName,
        createdAt: request.createdAt,
        release: request.release,
        attachments,
        timeline: buildTimeline(request.status, changes),
    };
}

function buildTimeline(currentStatus, changes) {
    const path = currentStatus === 'rejected' ? REJECTED_PATH : NORMAL_PATH;

    return path.map((status) => {
        const change = changes.findLast((c) => c.status === status);
        return { status, date:change ? change.changedAt : null};
    });
}

export async function listMyNotifications(userID) {
    const rows = await findNotificationsForUser(userID);
    const changes = await findRequirementChangesForUser(userID);
    const mentions = await findMentionsForUser(userID);
    const replies = await findRepliesForUser(userID);

    const statusNotifications = rows.map((row) => ({
        id: row.id,
        type: 'status',
        reason: row.isAuthor ? 'author' : 'vote',
        requestId: row.requestId,
        requestTitle: row.requestTitle,
        status: row.status,
        createdAt: row.createdAt,
        link: row.isAuthor ? `/me/requests/${row.requestId}` : `/me/products/${row.productId}`,
    }));

    const requirementNotifications = changes.map((row) => ({
        id: `v${row.id}`,
        type: 'requirement',
        featureId: row.featureId,
        featureTitle: row.featureTitle,
        version: row.version,
        change: row.change,
        createdAt: row.createdAt,
        link: `/p/${row.productId}/features/${row.featureId}?tab=history`,
    }));

    const riskNotifications = await listRiskAlerts(userID);

    const staleNotifications = (await findStaleRequestsForUser(userID, STALE_DAYS)).map((row) => ({
        id: `s${row.id}`,
        type: 'stale',
        requestId: row.id,
        requestTitle: row.title,
        status: row.status,
        days: row.days,
        limitDays: STALE_DAYS,
        productId: row.productId,
        productName: row.productName,
        createdAt: row.createdAt,
        link: `/p/${row.productId}/requests?pedido=${row.id}`,
    }));

    const mentionNotifications = mentions.map((row) => ({
        id: `mention-${row.id}`,
        type: 'mention',
        productId: row.productId,
        featureId: row.featureId,
        featureTitle: row.featureTitle,
        authorName: row.authorName,
        body: row.body,
        createdAt: row.createdAt,
        link: `/p/${row.productId}/features/${row.featureId}?tab=talk`,
    }));

    const replyNotifications = replies.map((row) => ({
        id: `reply-${row.id}`,
        type: 'reply',
        productId: row.productId,
        featureId: row.featureId,
        featureTitle: row.featureTitle,
        authorName: row.authorName,
        body: row.body,
        createdAt: row.createdAt,
        link: `/p/${row.productId}/features/${row.featureId}?tab=talk`,
    }));

    return [
        ...riskNotifications,
        ...staleNotifications,
        ...statusNotifications,
        ...requirementNotifications,
        ...mentionNotifications,
        ...replyNotifications,
    ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

async function listRiskAlerts(userID) {
    const products = await findManagedProducts(userID);
    const createdAt = new Date().toISOString();
    const alerts = [];
    for (const product of products) {
        const atRisk = (await milestones.list(product.id)).filter((m) => m.atRisk);
        alerts.push(...atRisk.map((m) => ({
            id: `m${m.id}`,
            type: 'risk',
            milestoneId: m.id,
            milestoneName: m.name,
            dueDate: m.dueDate,
            detail: m.detail,
            productId: product.id,
            productName: product.name,
            createdAt,
            link: `/p/${product.id}/roadmap`,
        })));
    }
    return alerts;
}