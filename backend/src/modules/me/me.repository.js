import {query} from '../../db/pool.js';

export async function findRequestsByAuthor(userID) {
    const { rows } = await query(
        `SELECT r.id, r.title, r.status, r.product_id AS "productId",
        p.name AS "productName", r.created_at AS "createdAt"
        FROM feature_requests r
        JOIN products p ON p.id = r.product_id
        WHERE r.author_id = $1
        ORDER BY r.created_at DESC, r.id DESC`,
        [userID]
    );
    return rows;
}

export async function findRequestById(requestID) {
    const { rows } = await query(
        `SELECT r.id, r.author_id AS "authorId", r.title, r.description, r.status, r.category,
        r.rejection_reason AS "rejectionReason", r.product_id AS "productId",
        p.name AS "productName", r.created_at AS "createdAt", rel.name AS "release"
        FROM feature_requests r
        JOIN products p ON p.id = r.product_id
        LEFT JOIN features f ON f.request_id = r.id
        LEFT JOIN releases rel ON rel.id = f.release_id
        WHERE r.id = $1`,
        [requestID]
    );
    return rows[0] ?? null;
}

export async function findAttachmentsByRequest(requestID) {
    const { rows } = await query(
        `SELECT id, file_name AS "fileName"
        FROM attachments
        WHERE request_id = $1
        ORDER BY created_at, id`,
        [requestID]
    );
    return rows;
}

export async function findStatusChangesByRequest(requestID) {
    const { rows } = await query(
        `SELECT to_status AS "status",
        changed_at AS "changedAt"
        FROM request_status_changes
        WHERE request_id = $1
        ORDER BY changed_at, id`,
        [requestID]
    );
    return rows;
}

export async function findNotificationsForUser(userID) {
    const { rows } = await query(
        `SELECT c.id, c.request_id AS "requestId", r.title AS "requestTitle",
        r.product_id AS "productId", r.author_id = $1 AS "isAuthor",
        c.to_status AS "status", c.changed_at AS "createdAt"
        FROM request_status_changes c
        JOIN feature_requests r ON r.id = c.request_id
        LEFT JOIN request_votes v ON v.request_id = r.id AND v.user_id = $1
        WHERE c.changed_by <> $1
        AND (r.author_id = $1 OR (r.is_public = true AND c.changed_at >= v.created_at))
        ORDER BY c.changed_at DESC, c.id DESC
        LIMIT 50`,
        [userID]
    );
    return rows;
}

export async function findRequirementChangesForUser(userID) {
    const { rows } = await query(
        `SELECT v.id, v.version_number AS "version", v.change, v.created_at AS "createdAt",
        f.id AS "featureId", f.title AS "featureTitle", f.product_id AS "productId"
        FROM story_versions v
        JOIN user_stories s ON s.id = v.story_id
        JOIN features f ON f.id = s.feature_id
        WHERE v.version_number > 1
        AND v.changed_by <> $1
        AND (f.assignee_id = $1 OR EXISTS (
            SELECT 1 FROM product_members m
            WHERE m.user_id = $1 AND m.product_id = f.product_id
            AND m.role = 'developer' AND m.team_id = f.team_id
        ))
        ORDER BY v.created_at DESC, v.id DESC
        LIMIT 50`,
        [userID]
    );
    return rows;
}

export async function findManagedProducts(userID) {
    const { rows } = await query(
        `SELECT p.id, p.name
        FROM product_members m
        JOIN products p ON p.id = m.product_id
        WHERE m.user_id = $1 AND m.role = 'project_manager'
        ORDER BY p.name`,
        [userID]
    );
    return rows;
}

export async function findStaleRequestsForUser(userID, maxDays) {
    const { rows } = await query(
        `SELECT r.id, r.title, r.status, r.product_id AS "productId", p.name AS "productName",
        CURRENT_DATE - s.since::date AS "days",
        s.since + make_interval(days => $2) AS "createdAt"
        FROM feature_requests r
        JOIN products p ON p.id = r.product_id
        JOIN product_members m ON m.product_id = r.product_id AND m.user_id = $1 AND m.role = 'project_manager'
        CROSS JOIN LATERAL (
            SELECT COALESCE(MAX(c.changed_at), r.created_at) AS since
            FROM request_status_changes c
            WHERE c.request_id = r.id
        ) s
        WHERE r.status IN ('submitted', 'in_review')
        AND CURRENT_DATE - s.since::date > $2
        ORDER BY s.since, r.id`,
        [userID, maxDays]
    );
    return rows;
}

export async function findMentionsForUser(userID) {
    const { rows } = await query(
        `SELECT c.id, c.body, a.name AS "authorName", f.id AS "featureId", f.title AS "featureTitle",
        f.product_id AS "productId", c.created_at AS "createdAt"
        FROM comment_mentions m
        JOIN comments c ON c.id = m.comment_id
        JOIN users a ON a.id = c.author_id
        JOIN features f ON f.id = c.feature_id
        WHERE m.user_id = $1
        ORDER BY c.created_at DESC, c.id DESC
        LIMIT 50`,
        [userID]
    );
    return rows;
}

// respostas de outras pessoas aos comentários do utilizador
export async function findRepliesForUser(userID) {
    const { rows } = await query(
        `SELECT r.id, r.body, a.name AS "authorName", f.id AS "featureId", f.title AS "featureTitle",
        f.product_id AS "productId", r.created_at AS "createdAt"
        FROM comments r
        JOIN comments c ON c.id = r.parent_id
        JOIN users a ON a.id = r.author_id
        JOIN features f ON f.id = r.feature_id
        WHERE c.author_id = $1
        AND r.author_id <> $1
        AND NOT EXISTS (
            SELECT 1 FROM comment_mentions m
            WHERE m.comment_id = r.id AND m.user_id = $1
        )
        ORDER BY r.created_at DESC, r.id DESC
        LIMIT 50`,
        [userID]
    );
    return rows;
}