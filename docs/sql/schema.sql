-- 当前数据库结构定义。
-- 表、字段、索引和约束变更时，请同步更新本文件。
-- 迁移来源：migrations/001_create_postgres_library.sql 至 007_create_practice_plan.sql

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

-- 练习模块（005_create_practice_core.sql）：词书、学习记录、练习会话与答题、每日时长、例句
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

-- 既有表 chapter_vocabulary 的补充索引（按词条找出现过的章节）
CREATE INDEX idx_chapter_vocabulary_entry ON chapter_vocabulary(entry_id);

-- 精听（006_create_practice_listening.sql）：材料与句子。book_id / chapter_id 是小说的文本 ID，有意不建外键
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

-- 学习计划、词汇量测试、AI 小故事（007_create_practice_plan.sql）
CREATE TABLE study_plan_tasks (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  task_type TEXT NOT NULL CHECK (task_type IN ('vocabulary', 'review', 'listening', 'typing', 'custom')),
  start_date DATE NOT NULL,
  end_date DATE,
  repeat_rule TEXT NOT NULL DEFAULT 'once' CHECK (repeat_rule IN ('once', 'daily')),
  resource JSONB NOT NULL DEFAULT '{}'::jsonb,
  note TEXT NOT NULL DEFAULT '',
  is_template BOOLEAN NOT NULL DEFAULT FALSE,
  plan_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_study_plan_tasks_dates ON study_plan_tasks(start_date, end_date);
CREATE INDEX idx_study_plan_tasks_plan ON study_plan_tasks(plan_id) WHERE plan_id IS NOT NULL;

CREATE TABLE study_plan_completions (
  task_id BIGINT NOT NULL REFERENCES study_plan_tasks(id) ON DELETE CASCADE,
  local_date DATE NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (task_id, local_date)
);

CREATE TABLE vocab_tests (
  id BIGSERIAL PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('listening', 'reading')),
  local_date DATE NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  question_count INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  estimated_size INTEGER,
  questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  bands JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE practice_stories (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  words TEXT[] NOT NULL,
  sentences JSONB NOT NULL DEFAULT '[]'::jsonb,
  model_name TEXT NOT NULL DEFAULT '',
  material_id BIGINT REFERENCES listening_materials(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
