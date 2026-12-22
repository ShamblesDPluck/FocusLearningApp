export interface Migration {
  version: number;
  name: string;
  sql: string;
}

/**
 * Versionierte SQLite-Migrationen. Jede Migration läuft in einer eigenen Transaktion.
 * Niemals eine bereits veröffentlichte Migration ändern – nur neue anhängen.
 */
export const migrations: Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    sql: `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS semesters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  exam_start TEXT,
  exam_end TEXT,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS modules (
  id TEXT PRIMARY KEY,
  semester_id TEXT REFERENCES semesters(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#818CF8',
  icon TEXT NOT NULL DEFAULT 'BookOpen',
  description TEXT NOT NULL DEFAULT '',
  ects REAL NOT NULL DEFAULT 0,
  difficulty INTEGER NOT NULL DEFAULT 5,
  priority INTEGER NOT NULL DEFAULT 3,
  target_minutes INTEGER NOT NULL DEFAULT 0,
  knowledge INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_modules_semester ON modules(semester_id);

CREATE TABLE IF NOT EXISTS exams (
  id TEXT PRIMARY KEY,
  semester_id TEXT REFERENCES semesters(id) ON DELETE SET NULL,
  module_id TEXT REFERENCES modules(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  date TEXT NOT NULL,
  time TEXT NOT NULL DEFAULT '09:00',
  room TEXT NOT NULL DEFAULT '',
  difficulty INTEGER NOT NULL DEFAULT 5,
  priority INTEGER NOT NULL DEFAULT 3,
  knowledge INTEGER NOT NULL DEFAULT 0,
  estimated_hours REAL NOT NULL DEFAULT 0,
  goal_grade REAL,
  repeat_days TEXT NOT NULL DEFAULT '[1,3,7]',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_exams_date ON exams(date);

CREATE TABLE IF NOT EXISTS topics (
  id TEXT PRIMARY KEY,
  module_id TEXT REFERENCES modules(id) ON DELETE CASCADE,
  exam_id TEXT REFERENCES exams(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  difficulty INTEGER NOT NULL DEFAULT 5,
  estimated_minutes INTEGER NOT NULL DEFAULT 60,
  knowledge INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'offen',
  last_reviewed_at TEXT,
  next_review_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_topics_module ON topics(module_id);
CREATE INDEX IF NOT EXISTS idx_topics_exam ON topics(exam_id);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  module_id TEXT REFERENCES modules(id) ON DELETE SET NULL,
  topic_id TEXT REFERENCES topics(id) ON DELETE SET NULL,
  priority TEXT NOT NULL DEFAULT 'medium',
  due_date TEXT,
  estimated_minutes INTEGER NOT NULL DEFAULT 0,
  actual_minutes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open',
  tags TEXT NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  recurrence TEXT NOT NULL DEFAULT 'none',
  recurrence_config TEXT NOT NULL DEFAULT '{}',
  important INTEGER NOT NULL DEFAULT 0,
  urgent INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  sort_order REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_due ON tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_module ON tasks(module_id);

CREATE TABLE IF NOT EXISTS subtasks (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  estimated_minutes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_subtasks_task ON subtasks(task_id);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL,
  status TEXT NOT NULL,
  phase TEXT NOT NULL DEFAULT 'focus',
  module_id TEXT REFERENCES modules(id) ON DELETE SET NULL,
  topic_id TEXT REFERENCES topics(id) ON DELETE SET NULL,
  task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
  method TEXT NOT NULL DEFAULT '',
  goal TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]',
  planned_seconds INTEGER NOT NULL DEFAULT 0,
  phase_started_at TEXT,
  phase_ends_at TEXT,
  remaining_seconds INTEGER,
  focus_seconds INTEGER NOT NULL DEFAULT 0,
  break_seconds INTEGER NOT NULL DEFAULT 0,
  pause_seconds INTEGER NOT NULL DEFAULT 0,
  rounds_planned INTEGER NOT NULL DEFAULT 1,
  rounds_completed INTEGER NOT NULL DEFAULT 0,
  pomodoro_config TEXT NOT NULL DEFAULT '{}',
  auto_advance INTEGER NOT NULL DEFAULT 1,
  awaiting_phase_switch INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  last_seen_at TEXT,
  pause_started_at TEXT,
  owner_token TEXT,
  client_id TEXT,
  pending_gap TEXT,
  laps TEXT NOT NULL DEFAULT '[]',
  distractions INTEGER NOT NULL DEFAULT 0,
  ended_early INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  concentration INTEGER,
  success INTEGER,
  difficulty INTEGER,
  satisfaction INTEGER,
  learned TEXT NOT NULL DEFAULT '',
  repeat_text TEXT NOT NULL DEFAULT '',
  distraction_text TEXT NOT NULL DEFAULT '',
  next_step TEXT NOT NULL DEFAULT '',
  journaled_at TEXT,
  sound_mix TEXT NOT NULL DEFAULT '',
  environment TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_status ON sessions(status);
CREATE INDEX IF NOT EXISTS idx_sessions_started ON sessions(started_at);
CREATE INDEX IF NOT EXISTS idx_sessions_module ON sessions(module_id);
CREATE INDEX IF NOT EXISTS idx_sessions_task ON sessions(task_id);
CREATE INDEX IF NOT EXISTS idx_sessions_mode ON sessions(mode);

CREATE TABLE IF NOT EXISTS timer_templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  mode TEXT NOT NULL,
  config TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'custom',
  target_minutes INTEGER NOT NULL DEFAULT 0,
  module_id TEXT REFERENCES modules(id) ON DELETE SET NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS habits (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'manual',
  target_value REAL NOT NULL DEFAULT 1,
  period TEXT NOT NULL DEFAULT 'daily',
  module_id TEXT REFERENCES modules(id) ON DELETE SET NULL,
  weekdays TEXT NOT NULL DEFAULT '[1,2,3,4,5,6,7]',
  color TEXT NOT NULL DEFAULT '#818CF8',
  icon TEXT NOT NULL DEFAULT 'Target',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS habit_completions (
  id TEXT PRIMARY KEY,
  habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  period_start TEXT NOT NULL,
  value REAL NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  manual INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE(habit_id, period_start)
);
CREATE INDEX IF NOT EXISTS idx_habit_completions_habit ON habit_completions(habit_id);

CREATE TABLE IF NOT EXISTS flashcard_decks (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  parent_id TEXT REFERENCES flashcard_decks(id) ON DELETE CASCADE,
  module_id TEXT REFERENCES modules(id) ON DELETE SET NULL,
  description TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#818CF8',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS flashcards (
  id TEXT PRIMARY KEY,
  deck_id TEXT NOT NULL REFERENCES flashcard_decks(id) ON DELETE CASCADE,
  front TEXT NOT NULL,
  back TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'basic',
  tags TEXT NOT NULL DEFAULT '[]',
  image_url TEXT NOT NULL DEFAULT '',
  suspended INTEGER NOT NULL DEFAULT 0,
  due TEXT NOT NULL,
  stability REAL NOT NULL DEFAULT 0,
  difficulty REAL NOT NULL DEFAULT 0,
  elapsed_days REAL NOT NULL DEFAULT 0,
  scheduled_days REAL NOT NULL DEFAULT 0,
  reps INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  learning_steps INTEGER NOT NULL DEFAULT 0,
  state INTEGER NOT NULL DEFAULT 0,
  last_review TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_flashcards_deck ON flashcards(deck_id);
CREATE INDEX IF NOT EXISTS idx_flashcards_due ON flashcards(due);

CREATE TABLE IF NOT EXISTS card_reviews (
  id TEXT PRIMARY KEY,
  card_id TEXT NOT NULL REFERENCES flashcards(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL,
  reviewed_at TEXT NOT NULL,
  scheduled_days REAL NOT NULL DEFAULT 0,
  elapsed_ms INTEGER NOT NULL DEFAULT 0,
  state_before INTEGER NOT NULL DEFAULT 0,
  state_after INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_card_reviews_card ON card_reviews(card_id);
CREATE INDEX IF NOT EXISTS idx_card_reviews_date ON card_reviews(reviewed_at);

CREATE TABLE IF NOT EXISTS note_folders (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  parent_id TEXT REFERENCES note_folders(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  folder_id TEXT REFERENCES note_folders(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]',
  favorite INTEGER NOT NULL DEFAULT 0,
  module_id TEXT REFERENCES modules(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notes_folder ON notes(folder_id);
CREATE INDEX IF NOT EXISTS idx_notes_module ON notes(module_id);

CREATE TABLE IF NOT EXISTS uploads (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  original_name TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT 'application/octet-stream',
  size INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pdf_files (
  id TEXT PRIMARY KEY,
  upload_id TEXT NOT NULL REFERENCES uploads(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  module_id TEXT REFERENCES modules(id) ON DELETE SET NULL,
  num_pages INTEGER NOT NULL DEFAULT 0,
  last_page INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pdf_annotations (
  id TEXT PRIMARY KEY,
  pdf_id TEXT NOT NULL REFERENCES pdf_files(id) ON DELETE CASCADE,
  page INTEGER NOT NULL,
  type TEXT NOT NULL DEFAULT 'note',
  content TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#FBBF24',
  rect TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pdf_annotations_pdf ON pdf_annotations(pdf_id);

CREATE TABLE IF NOT EXISTS calendar_events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  all_day INTEGER NOT NULL DEFAULT 0,
  type TEXT NOT NULL DEFAULT 'study',
  module_id TEXT REFERENCES modules(id) ON DELETE SET NULL,
  topic_id TEXT REFERENCES topics(id) ON DELETE SET NULL,
  task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
  exam_id TEXT REFERENCES exams(id) ON DELETE SET NULL,
  session_id TEXT REFERENCES sessions(id) ON DELETE SET NULL,
  recurrence TEXT NOT NULL DEFAULT 'none',
  recurrence_until TEXT,
  recurrence_config TEXT NOT NULL DEFAULT '{}',
  fixed INTEGER NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'local',
  plan_history_id TEXT,
  color TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_calendar_start ON calendar_events(start_at);
CREATE INDEX IF NOT EXISTS idx_calendar_type ON calendar_events(type);

CREATE TABLE IF NOT EXISTS mock_exams (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  module_id TEXT REFERENCES modules(id) ON DELETE SET NULL,
  exam_id TEXT REFERENCES exams(id) ON DELETE SET NULL,
  pdf_file_id TEXT REFERENCES pdf_files(id) ON DELETE SET NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 90,
  started_at TEXT,
  completed_at TEXT,
  status TEXT NOT NULL DEFAULT 'planned',
  points REAL,
  max_points REAL,
  grade REAL,
  grade_scale TEXT NOT NULL DEFAULT '[]',
  time_warnings TEXT NOT NULL DEFAULT '[10,5]',
  task_marks TEXT NOT NULL DEFAULT '[]',
  error_topics TEXT NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS achievements (
  achievement_id TEXT PRIMARY KEY,
  unlocked_at TEXT NOT NULL,
  seen INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS xp_events (
  id TEXT PRIMARY KEY,
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(source_type, source_id, reason)
);
CREATE INDEX IF NOT EXISTS idx_xp_events_created ON xp_events(created_at);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id TEXT PRIMARY KEY,
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(source_type, source_id, reason)
);

CREATE TABLE IF NOT EXISTS inventory (
  item_id TEXT PRIMARY KEY,
  purchased_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS room_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  placements TEXT NOT NULL DEFAULT '[]',
  wall TEXT NOT NULL DEFAULT 'slate',
  floor TEXT NOT NULL DEFAULT 'oak',
  day_mode INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sound_mixes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  volumes TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS distraction_parking (
  id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  session_id TEXT REFERENCES sessions(id) ON DELETE SET NULL,
  processed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS plan_history (
  id TEXT PRIMARY KEY,
  description TEXT NOT NULL DEFAULT '',
  before_json TEXT NOT NULL DEFAULT '[]',
  after_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS backup_log (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'manual',
  size INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS blocked_attempts (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL,
  url TEXT NOT NULL DEFAULT '',
  blocked_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_blocked_attempts_date ON blocked_attempts(blocked_at);
`
  },
  {
    version: 2,
    name: 'feature_columns',
    sql: `
ALTER TABLE tasks ADD COLUMN recurrence_parent_id TEXT REFERENCES tasks(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_recurrence_parent ON tasks(recurrence_parent_id);
ALTER TABLE mock_exams ADD COLUMN solution_pdf_file_id TEXT REFERENCES pdf_files(id) ON DELETE SET NULL;
ALTER TABLE habits ADD COLUMN rest_days TEXT NOT NULL DEFAULT '[]';
`
  }
];
