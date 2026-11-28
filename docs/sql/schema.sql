-- 当前数据库结构定义。
-- 表、字段、索引和约束变更时，请同步更新本文件。
-- 迁移来源：migrations/001_create_postgres_library.sql 至 004_create_audiobook.sql

CREATE TABLE schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE books (
  id TEXT PRIMARY KEY,
  book_data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  last_edited_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_books_last_edited_at ON books (last_edited_at DESC);

CREATE TABLE chapter_contents (
  chapter_id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  content JSONB NOT NULL,
  content_hash TEXT NOT NULL,
  last_modified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_chapter_contents_book_id ON chapter_contents (book_id);

CREATE TABLE dictionary_sources (
  id TEXT PRIMARY KEY,
  version TEXT NOT NULL,
  license TEXT NOT NULL,
  attribution TEXT NOT NULL,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE dictionary_entries (
  id BIGSERIAL PRIMARY KEY,
  headword TEXT NOT NULL,
  normalized_headword TEXT NOT NULL UNIQUE,
  phonetic_uk TEXT,
  phonetic_us TEXT,
  definition_zh TEXT,
  definition_en TEXT,
  parts_of_speech JSONB NOT NULL DEFAULT '[]'::jsonb,
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  exchange JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_id TEXT NOT NULL REFERENCES dictionary_sources(id),
  raw_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_dictionary_entries_headword_lower ON dictionary_entries (LOWER(headword));
CREATE INDEX idx_dictionary_entries_tags ON dictionary_entries USING GIN (tags);

CREATE TABLE dictionary_forms (
  normalized_form TEXT NOT NULL,
  entry_id BIGINT NOT NULL REFERENCES dictionary_entries(id) ON DELETE CASCADE,
  form TEXT NOT NULL,
  relation TEXT NOT NULL,
  PRIMARY KEY (normalized_form, entry_id)
);
CREATE INDEX idx_dictionary_forms_entry_id ON dictionary_forms (entry_id);

CREATE TABLE dictionary_audio (
  id BIGSERIAL PRIMARY KEY,
  entry_id BIGINT NOT NULL REFERENCES dictionary_entries(id) ON DELETE CASCADE,
  accent TEXT NOT NULL CHECK (accent IN ('en-GB', 'en-US')),
  voice_id TEXT NOT NULL,
  voice_version TEXT NOT NULL DEFAULT 'kokoro-v1',
  file_path TEXT,
  duration_ms INTEGER,
  content_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'ready', 'failed')),
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (entry_id, accent, voice_id, voice_version)
);
CREATE INDEX idx_dictionary_audio_status ON dictionary_audio (status, updated_at);

CREATE TABLE book_vocabulary (
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  entry_id BIGINT NOT NULL REFERENCES dictionary_entries(id) ON DELETE CASCADE,
  first_chapter_id TEXT,
  occurrence_count INTEGER NOT NULL DEFAULT 1 CHECK (occurrence_count > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (book_id, entry_id)
);
CREATE INDEX idx_book_vocabulary_entry_id ON book_vocabulary (entry_id);

CREATE TABLE chapter_vocabulary (
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL,
  entry_id BIGINT NOT NULL REFERENCES dictionary_entries(id) ON DELETE CASCADE,
  occurrence_count INTEGER NOT NULL CHECK (occurrence_count > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (chapter_id, entry_id)
);
CREATE INDEX idx_chapter_vocabulary_book_id ON chapter_vocabulary (book_id);

CREATE TABLE translation_sentences (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL,
  paragraph_id TEXT NOT NULL,
  translation_id TEXT NOT NULL,
  translation_hash TEXT NOT NULL,
  ordinal INTEGER NOT NULL CHECK (ordinal >= 0),
  sentence_text TEXT NOT NULL,
  target_start INTEGER NOT NULL CHECK (target_start >= 0),
  target_end INTEGER NOT NULL CHECK (target_end > target_start),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (translation_id, translation_hash, ordinal)
);
CREATE INDEX idx_translation_sentences_chapter ON translation_sentences (chapter_id, paragraph_id, ordinal);

CREATE TABLE word_alignments (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL,
  paragraph_id TEXT NOT NULL,
  translation_id TEXT NOT NULL,
  translation_hash TEXT NOT NULL,
  target_start INTEGER NOT NULL CHECK (target_start >= 0),
  target_end INTEGER NOT NULL CHECK (target_end > target_start),
  target_text TEXT NOT NULL,
  source_start INTEGER NOT NULL CHECK (source_start >= 0),
  source_end INTEGER NOT NULL CHECK (source_end > source_start),
  source_text TEXT NOT NULL,
  confidence NUMERIC(4,3) NOT NULL CHECK (confidence >= 0.750 AND confidence <= 1.000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_word_alignments_lookup ON word_alignments (translation_id, translation_hash, target_start, target_end);
CREATE INDEX idx_word_alignments_chapter ON word_alignments (chapter_id, paragraph_id);

CREATE TABLE media_jobs (
  id TEXT PRIMARY KEY,
  job_type TEXT NOT NULL CHECK (job_type IN ('audiobook', 'dictionary_audio', 'learning')),
  priority INTEGER NOT NULL DEFAULT 100,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'ready', 'failed', 'cancelled')),
  payload JSONB NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ
);
CREATE INDEX idx_media_jobs_queue ON media_jobs (status, priority, created_at);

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
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'ready', 'failed')),
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (chapter_id, source_hash, voice_id, speed, ordinal)
);
CREATE INDEX idx_audiobook_segments_manifest ON audiobook_segments (chapter_id, source_hash, voice_id, speed, ordinal);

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
CREATE INDEX idx_audiobook_sentence_cues_paragraph ON audiobook_sentence_cues (paragraph_id, ordinal);
