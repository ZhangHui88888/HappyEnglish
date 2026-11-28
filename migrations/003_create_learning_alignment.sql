-- migrate up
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

CREATE INDEX idx_translation_sentences_chapter
  ON translation_sentences (chapter_id, paragraph_id, ordinal);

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

CREATE INDEX idx_word_alignments_lookup
  ON word_alignments (translation_id, translation_hash, target_start, target_end);
CREATE INDEX idx_word_alignments_chapter
  ON word_alignments (chapter_id, paragraph_id);

-- migrate down
DROP TABLE IF EXISTS word_alignments;
DROP TABLE IF EXISTS translation_sentences;
