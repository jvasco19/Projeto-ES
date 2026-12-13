ALTER TABLE features ADD COLUMN archived_at TIMESTAMPTZ;
ALTER TABLE features ADD COLUMN archived_by BIGINT REFERENCES users(id);
