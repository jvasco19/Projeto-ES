import * as repo from './progress.repository.js';

const STATUS_PROGRESS = { todo: 0, in_progress: 33, in_review: 67, done: 100 };

function daysBetween(start, end) {
    const days = [];
    for (let day = new Date(`${start}T00:00:00Z`); day <= new Date(`${end}T00:00:00Z`); day.setUTCDate(day.getUTCDate() + 1)) {
        days.push(day.toISOString().slice(0, 10));
    }
    return days;
}

async function burndown(sprint) {
    const work = await repo.findSprintWork(sprint.id);
    const days = daysBetween(sprint.startDate, sprint.endDate);
    const last = Math.max(days.length - 1, 1);
    const doneBy = (day) => work
        .filter((f) => f.status === 'done' && (f.doneAt ?? sprint.startDate) <= day)
        .reduce((sum, f) => sum + f.storyPoints, 0);
    return {
        sprintId: sprint.id,
        sprintName: sprint.name,
        startDate: sprint.startDate,
        endDate: sprint.endDate,
        committed: sprint.planned,
        completed: sprint.completed,
        days: days.map((day, i) => ({
            day,
            ideal: Math.round(sprint.planned * (last - i) / last * 10) / 10,
            remaining: day <= sprint.today ? sprint.planned - doneBy(day) : null,
        })),
    };
}

export async function progress(productId) {
    const features = await repo.findFeatures(productId);
    const sprints = await repo.findStartedSprints(productId);
    const current = sprints.at(-1);
    return {
        hasData: sprints.length > 0,
        features: features.map((f) => ({ ...f, progress: STATUS_PROGRESS[f.status] })),
        velocity: sprints.map((s) => ({ id: s.id, name: s.name, planned: s.planned, completed: s.completed })),
        burndown: current ? await burndown(current) : null,
    };
}
