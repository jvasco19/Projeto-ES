import * as repo from './metrics.repository.js';

const DAY = 24 * 60 * 60 * 1000;

function daysBetween(start, end) {
    if (!start || !end) return null;
    return Math.max(Math.round((end - start) / DAY), 0);
}

function average(values) {
    const known = values.filter((v) => v !== null);
    if (known.length === 0) return null;
    return Math.round(known.reduce((sum, v) => sum + v, 0) / known.length);
}

// lead time: do pedido do cliente à entrega
// cycle time: do início do desenvolvimento à entrega (ou até hoje, se ainda estiver em curso)
function times(feature, now) {
    const delivered = feature.status === 'done';
    const deliveredAt = delivered ? feature.doneAt : null;
    return {
        id: feature.id,
        title: feature.title,
        status: feature.status,
        requestedAt: feature.requestedAt,
        startedAt: feature.startedAt,
        deliveredAt,
        leadDays: daysBetween(feature.requestedAt, deliveredAt),
        cycleDays: daysBetween(feature.startedAt, delivered ? deliveredAt : now),
    };
}

export async function metrics(productId) {
    const now = new Date();
    const features = (await repo.findFeatureTimes(productId)).map((f) => times(f, now));
    const delivered = features.filter((f) => f.deliveredAt !== null);
    return {
        avgLeadDays: average(delivered.map((f) => f.leadDays)),
        avgCycleDays: average(delivered.map((f) => f.cycleDays)),
        features,
    };
}

// pedidos: quantos chegam e de onde, decisões por mês, tempo de resposta e taxa de entrega
export async function requestMetrics(productId) {
    const requests = await repo.findRequestFacts(productId);
    const teamCreated = await repo.countTeamFeatures(productId);
    const months = await repo.findLastMonths(6);

    const decided = requests.filter((r) => r.decision !== null);
    const delivered = requests.filter((r) => r.delivered).length;
    const responseDays = decided.reduce((sum, r) => sum + (r.decidedAt - r.receivedAt) / DAY, 0);
    const decidedIn = (month, decision) =>
        decided.filter((r) => r.decisionMonth === month && r.decision === decision).length;

    return {
        received: requests.length,
        origin: { customers: requests.length, team: teamCreated },
        months: months.map((month) => ({
            month,
            received: requests.filter((r) => r.receivedMonth === month).length,
            approved: decidedIn(month, 'approved'),
            rejected: decidedIn(month, 'rejected'),
        })),
        avgResponseDays: decided.length ? Math.round(responseDays / decided.length * 10) / 10 : null,
        delivered,
        deliveredPercentage: requests.length ? Math.round(delivered / requests.length * 100) : null,
    };
}
