-- migrate up
CREATE TABLE word_books (
  id BIGSERIAL PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('builtin', 'custom')),
  builtin_key TEXT UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  exam_tag TEXT,
  skip_tags TEXT[] NOT NULL DEFAULT '{}',
  skipped_count INTEGER NOT NULL DEFAULT 0,
  words_per_chapter INTEGER NOT NULL DEFAULT 50 CHECK (words_per_chapter BETWEEN 5 AND 500),
  word_order TEXT NOT NULL DEFAULT 'frequency' CHECK (word_order IN ('frequency', 'alphabet', 'shuffle', 'original')),
  word_count INTEGER NOT NULL DEFAULT 0,
  source JSONB,
  in_library BOOLEAN NOT NULL DEFAULT FALSE,
  last_studied_at TIMESTAMPTZ,
  last_chapter_id BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE word_book_chapters (
  id BIGSERIAL PRIMARY KEY,
  book_id BIGINT NOT NULL REFERENCES word_books(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  title TEXT,
  word_count INTEGER NOT NULL DEFAULT 0,
  UNIQUE (book_id, position)
);

ALTER TABLE word_books
  ADD CONSTRAINT word_books_last_chapter_fk
  FOREIGN KEY (last_chapter_id) REFERENCES word_book_chapters(id) ON DELETE SET NULL;

CREATE TABLE word_book_items (
  id BIGSERIAL PRIMARY KEY,
  book_id BIGINT NOT NULL REFERENCES word_books(id) ON DELETE CASCADE,
  chapter_id BIGINT NOT NULL REFERENCES word_book_chapters(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  word_key TEXT NOT NULL,
  headword TEXT NOT NULL,
  entry_id BIGINT REFERENCES dictionary_entries(id) ON DELETE SET NULL,
  custom_definition TEXT,
  UNIQUE (chapter_id, position)
);
CREATE INDEX idx_word_book_items_book_word ON word_book_items(book_id, word_key);
CREATE INDEX idx_word_book_items_word ON word_book_items(word_key);

CREATE TABLE learner_words (
  word_key TEXT PRIMARY KEY,
  headword TEXT NOT NULL,
  entry_id BIGINT REFERENCES dictionary_entries(id) ON DELETE SET NULL,
  custom_definition TEXT,
  correct_count INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  first_seen_at TIMESTAMPTZ,
  first_seen_date DATE,
  last_seen_at TIMESTAMPTZ,
  in_error_book BOOLEAN NOT NULL DEFAULT FALSE,
  last_wrong_at TIMESTAMPTZ,
  last_wrong_date DATE,
  last_wrong_input TEXT,
  last_wrong_mode TEXT,
  last_wrong_book_id BIGINT,
  last_wrong_chapter_id BIGINT,
  is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  favorited_at TIMESTAMPTZ,
  is_mastered BOOLEAN NOT NULL DEFAULT FALSE,
  mastered_at TIMESTAMPTZ,
  in_review BOOLEAN NOT NULL DEFAULT FALSE,
  review_due_at TIMESTAMPTZ,
  review_due_date DATE,
  review_card JSONB,
  review_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_learner_words_entry ON learner_words(entry_id);
CREATE INDEX idx_learner_words_error ON learner_words(last_wrong_at DESC, word_key) WHERE in_error_book;
CREATE INDEX idx_learner_words_favorite ON learner_words(favorited_at DESC, word_key) WHERE is_favorite;
CREATE INDEX idx_learner_words_due ON learner_words(review_due_date, word_key) WHERE in_review;
CREATE INDEX idx_learner_words_mastered ON learner_words(mastered_at DESC, word_key) WHERE is_mastered;

CREATE TABLE practice_sessions (
  id BIGSERIAL PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('chapter', 'review', 'errors', 'favorites', 'listening', 'typing', 'drill')),
  mode TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  book_id BIGINT REFERENCES word_books(id) ON DELETE SET NULL,
  chapter_id BIGINT REFERENCES word_book_chapters(id) ON DELETE SET NULL,
  chapter_position INTEGER,
  material_id BIGINT,
  word_keys TEXT[] NOT NULL DEFAULT '{}',
  local_date DATE NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  active_ms INTEGER NOT NULL DEFAULT 0,
  total_items INTEGER NOT NULL DEFAULT 0,
  completed_items INTEGER NOT NULL DEFAULT 0,
  correct_items INTEGER NOT NULL DEFAULT 0,
  wrong_items INTEGER NOT NULL DEFAULT 0,
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX idx_practice_sessions_date ON practice_sessions(local_date);
CREATE INDEX idx_practice_sessions_chapter ON practice_sessions(chapter_id, started_at DESC);
CREATE INDEX idx_practice_sessions_started ON practice_sessions(started_at DESC, id DESC);

CREATE TABLE practice_attempts (
  id BIGSERIAL PRIMARY KEY,
  session_id BIGINT NOT NULL REFERENCES practice_sessions(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  word_key TEXT NOT NULL,
  headword TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('dictation', 'recall', 'listen_choice', 'read_choice')),
  is_correct BOOLEAN NOT NULL,
  is_first_try BOOLEAN NOT NULL DEFAULT TRUE,
  word_outcome TEXT CHECK (word_outcome IN ('correct', 'wrong')),
  answer TEXT,
  response_ms INTEGER,
  local_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (session_id, client_id)
);
CREATE UNIQUE INDEX uq_practice_attempts_outcome ON practice_attempts(session_id, word_key) WHERE word_outcome IS NOT NULL;
CREATE INDEX idx_practice_attempts_word ON practice_attempts(word_key, created_at DESC);
CREATE INDEX idx_practice_attempts_date ON practice_attempts(local_date);

CREATE TABLE practice_daily_time (
  local_date DATE NOT NULL,
  kind TEXT NOT NULL,
  active_ms BIGINT NOT NULL DEFAULT 0,
  sessions INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (local_date, kind)
);

CREATE TABLE word_examples (
  id BIGSERIAL PRIMARY KEY,
  word_key TEXT NOT NULL,
  sentence_en TEXT NOT NULL,
  sentence_zh TEXT NOT NULL DEFAULT '',
  match_text TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('ai', 'novel', 'user')),
  source_ref TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (word_key, source)
);

CREATE INDEX IF NOT EXISTS idx_chapter_vocabulary_entry ON chapter_vocabulary(entry_id);

-- migrate down
DROP INDEX IF EXISTS idx_chapter_vocabulary_entry;
DROP TABLE IF EXISTS word_examples;
DROP TABLE IF EXISTS practice_daily_time;
DROP TABLE IF EXISTS practice_attempts;
DROP TABLE IF EXISTS practice_sessions;
DROP TABLE IF EXISTS learner_words;
DROP TABLE IF EXISTS word_book_items;
ALTER TABLE IF EXISTS word_books DROP CONSTRAINT IF EXISTS word_books_last_chapter_fk;
DROP TABLE IF EXISTS word_book_chapters;
DROP TABLE IF EXISTS word_books;
