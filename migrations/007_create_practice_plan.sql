-- migrate up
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

-- migrate down
DROP TABLE IF EXISTS practice_stories;
DROP TABLE IF EXISTS vocab_tests;
DROP TABLE IF EXISTS study_plan_completions;
DROP TABLE IF EXISTS study_plan_tasks;
