-- migrate up
CREATE TABLE listening_materials (
  id BIGSERIAL PRIMARY KEY,
  source_type TEXT NOT NULL CHECK (source_type IN ('chapter', 'custom', 'story')),
  title TEXT NOT NULL,
  book_id TEXT,
  chapter_id TEXT,
  book_title TEXT,
  content_hash TEXT NOT NULL,
  sentence_count INTEGER NOT NULL DEFAULT 0,
  word_count INTEGER NOT NULL DEFAULT 0,
  last_studied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_listening_materials_chapter ON listening_materials(chapter_id) WHERE source_type = 'chapter';

CREATE TABLE listening_sentences (
  id BIGSERIAL PRIMARY KEY,
  material_id BIGINT NOT NULL REFERENCES listening_materials(id) ON DELETE CASCADE,
  ordinal INTEGER NOT NULL,
  text_en TEXT NOT NULL,
  text_zh TEXT NOT NULL DEFAULT '',
  paragraph_key TEXT,
  rating TEXT CHECK (rating IN ('understood', 'fuzzy', 'lost')),
  rated_at TIMESTAMPTZ,
  dictation_attempts INTEGER NOT NULL DEFAULT 0,
  dictation_best REAL,
  dictation_last REAL,
  last_input TEXT,
  dictated_at TIMESTAMPTZ,
  dictated_date DATE,
  in_error_book BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (material_id, ordinal)
);
CREATE INDEX idx_listening_sentences_error ON listening_sentences(dictated_at DESC, id) WHERE in_error_book;

-- migrate down
DROP TABLE IF EXISTS listening_sentences;
DROP TABLE IF EXISTS listening_materials;
