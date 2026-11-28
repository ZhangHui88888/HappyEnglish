-- migrate up
CREATE TABLE media_jobs (
  id TEXT PRIMARY KEY,
  job_type TEXT NOT NULL CHECK (job_type IN ('audiobook', 'dictionary_audio', 'learning')),
  priority INTEGER NOT NULL DEFAULT 100,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'ready', 'failed', 'cancelled')),
  payload JSONB NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ
);

CREATE INDEX idx_media_jobs_queue
  ON media_jobs (status, priority, created_at);

CREATE TABLE audiobook_segments (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  voice_id TEXT NOT NULL,
  speed NUMERIC(4,2) NOT NULL,
  ordinal INTEGER NOT NULL CHECK (ordinal >= 0),
  segment_text TEXT NOT NULL,
  file_path TEXT,
  duration_ms INTEGER,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'ready', 'failed')),
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (chapter_id, source_hash, voice_id, speed, ordinal)
);

CREATE INDEX idx_audiobook_segments_manifest
  ON audiobook_segments (chapter_id, source_hash, voice_id, speed, ordinal);

CREATE TABLE audiobook_sentence_cues (
  id TEXT PRIMARY KEY,
  segment_id TEXT NOT NULL REFERENCES audiobook_segments(id) ON DELETE CASCADE,
  paragraph_id TEXT NOT NULL,
  sentence_id TEXT,
  ordinal INTEGER NOT NULL CHECK (ordinal >= 0),
  sentence_text TEXT NOT NULL,
  target_start INTEGER NOT NULL CHECK (target_start >= 0),
  target_end INTEGER NOT NULL CHECK (target_end > target_start),
  start_ms INTEGER NOT NULL CHECK (start_ms >= 0),
  end_ms INTEGER NOT NULL CHECK (end_ms > start_ms),
  UNIQUE (segment_id, ordinal)
);

CREATE INDEX idx_audiobook_sentence_cues_paragraph
  ON audiobook_sentence_cues (paragraph_id, ordinal);

-- migrate down
DROP TABLE IF EXISTS audiobook_sentence_cues;
DROP TABLE IF EXISTS audiobook_segments;
DROP TABLE IF EXISTS media_jobs;
