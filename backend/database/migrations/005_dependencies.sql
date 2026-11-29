CREATE TABLE feature_dependencies (
    feature_id BIGINT NOT NULL REFERENCES features(id) ON DELETE CASCADE,
    depends_on_id BIGINT NOT NULL REFERENCES features(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (feature_id, depends_on_id),
    CHECK (feature_id <> depends_on_id)
);
CREATE INDEX feature_dependencies_depends_on_idx ON feature_dependencies (depends_on_id);
