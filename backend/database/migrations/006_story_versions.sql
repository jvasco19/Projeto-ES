CREATE TABLE story_versions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    story_id BIGINT NOT NULL REFERENCES user_stories(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL CHECK (version_number >= 1),
    role TEXT NOT NULL,
    goal TEXT NOT NULL,
    benefit TEXT NOT NULL,
    criteria TEXT[] NOT NULL DEFAULT '{}',
    change TEXT NOT NULL,
    changed_by BIGINT NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (story_id, version_number)
);
CREATE INDEX story_versions_created_at_idx ON story_versions (created_at DESC);
