CREATE TABLE IF NOT EXISTS project_brief_versions (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  version_number INTEGER NOT NULL,
  snapshot_json TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  change_summary TEXT NOT NULL,
  change_type TEXT NOT NULL,
  requirement_ids_json TEXT NOT NULL DEFAULT '[]',
  restored_from_version INTEGER,
  created_by TEXT NOT NULL DEFAULT 'Project Owner',
  created_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  UNIQUE (project_id, version_number)
);

CREATE TABLE IF NOT EXISTS project_document_settings (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL UNIQUE,
  documentation_preferences TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS deliverables (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  requirement_id TEXT,
  requirement_code TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Pending',
  acceptance_criteria TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (requirement_id) REFERENCES project_requirements(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS acceptance_checklist (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  requirement_id TEXT,
  requirement_code TEXT NOT NULL DEFAULT '',
  criterion TEXT NOT NULL,
  verification_method TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Pending',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (requirement_id) REFERENCES project_requirements(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_versions_project ON project_brief_versions(project_id, version_number);
CREATE INDEX IF NOT EXISTS idx_deliverables_project ON deliverables(project_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_acceptance_project ON acceptance_checklist(project_id, sort_order);
