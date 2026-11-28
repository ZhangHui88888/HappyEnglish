-- migrate up
CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY,
  book_data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  last_edited_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_books_last_edited_at ON books (last_edited_at DESC);

CREATE TABLE IF NOT EXISTS chapter_contents (
  chapter_id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  content JSONB NOT NULL,
  content_hash TEXT NOT NULL,
  last_modified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chapter_contents_book_id ON chapter_contents (book_id);

-- migrate down
DROP TABLE IF EXISTS chapter_contents;
DROP TABLE IF EXISTS books;
DROP TABLE IF EXISTS schema_migrations;
