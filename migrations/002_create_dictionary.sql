-- migrate up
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

CREATE INDEX idx_dictionary_entries_headword_lower
  ON dictionary_entries (LOWER(headword));
CREATE INDEX idx_dictionary_entries_tags
  ON dictionary_entries USING GIN (tags);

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
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'ready', 'failed')),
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

-- migrate down
DROP TABLE IF EXISTS chapter_vocabulary;
DROP TABLE IF EXISTS book_vocabulary;
DROP TABLE IF EXISTS dictionary_audio;
DROP TABLE IF EXISTS dictionary_forms;
DROP TABLE IF EXISTS dictionary_entries;
DROP TABLE IF EXISTS dictionary_sources;
