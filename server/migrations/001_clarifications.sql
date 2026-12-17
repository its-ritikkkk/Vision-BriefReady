CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  owner_token_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS project_requirements (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  requirement_code TEXT NOT NULL,
  dimension TEXT NOT NULL,
  title TEXT NOT NULL,
  original_status TEXT NOT NULL,
  current_status TEXT NOT NULL,
  original_source_text TEXT NOT NULL DEFAULT '',
  source_message_id TEXT NOT NULL DEFAULT '',
  clarified_value TEXT NOT NULL DEFAULT '',
  approved_by TEXT NOT NULL DEFAULT '',
  approved_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  UNIQUE (project_id, requirement_code)
);

CREATE TABLE IF NOT EXISTS clarification_sessions (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  public_token_hash TEXT NOT NULL UNIQUE,
  public_token_preview TEXT NOT NULL DEFAULT '',
  project_name TEXT NOT NULL,
  project_summary TEXT NOT NULL DEFAULT '',
  welcome_message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS clarification_questions (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  question_code TEXT NOT NULL,
  requirement_id TEXT NOT NULL,
  requirement_code TEXT NOT NULL,
  dimension TEXT NOT NULL,
  original_source_text TEXT NOT NULL DEFAULT '',
  question_text TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT 'Medium',
  answer_type TEXT NOT NULL DEFAULT 'short_text',
  options_json TEXT NOT NULL DEFAULT '[]',
  round_number INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES clarification_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (requirement_id) REFERENCES project_requirements(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS client_responses (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  question_id TEXT NOT NULL UNIQUE,
  requirement_id TEXT NOT NULL,
  answer_value TEXT NOT NULL,
  answer_json TEXT NOT NULL DEFAULT 'null',
  client_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending_review',
  rejection_reason TEXT NOT NULL DEFAULT '',
  submitted_at TEXT NOT NULL,
  reviewed_at TEXT,
  FOREIGN KEY (session_id) REFERENCES clarification_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES clarification_questions(id) ON DELETE CASCADE,
  FOREIGN KEY (requirement_id) REFERENCES project_requirements(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS approval_history (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  response_id TEXT,
  requirement_id TEXT NOT NULL,
  action TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'Project Owner',
  note TEXT NOT NULL DEFAULT '',
  previous_status TEXT NOT NULL DEFAULT '',
  new_status TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (session_id) REFERENCES clarification_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES clarification_questions(id) ON DELETE CASCADE,
  FOREIGN KEY (response_id) REFERENCES client_responses(id) ON DELETE SET NULL,
  FOREIGN KEY (requirement_id) REFERENCES project_requirements(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_req_project ON project_requirements(project_id);
CREATE INDEX IF NOT EXISTS idx_sessions_project ON clarification_sessions(project_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON clarification_sessions(public_token_hash);
CREATE INDEX IF NOT EXISTS idx_questions_session ON clarification_questions(session_id);
CREATE INDEX IF NOT EXISTS idx_responses_session ON client_responses(session_id, status);
CREATE INDEX IF NOT EXISTS idx_history_project ON approval_history(project_id, created_at);
