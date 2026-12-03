-- Histórico das equipas a que cada funcionalidade foi atribuída
CREATE TABLE feature_team_changes (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    feature_id BIGINT NOT NULL REFERENCES features(id) ON DELETE CASCADE,
    from_team TEXT,
    to_team TEXT,
    changed_by BIGINT NOT NULL REFERENCES users(id),
    changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX feature_team_changes_feature_idx ON feature_team_changes (feature_id, changed_at);