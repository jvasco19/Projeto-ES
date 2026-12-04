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
