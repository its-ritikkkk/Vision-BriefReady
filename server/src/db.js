import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import initSqlJs from 'sql.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, '../migrations');
const DEFAULT_DB_PATH = path.resolve(__dirname, '../data/vision.db');

let sqlJsPromise = null;

async function getSqlJs() {
  if (!sqlJsPromise) {
    sqlJsPromise = initSqlJs();
  }
  return sqlJsPromise;
}

export async function createDatabase(dbPath = process.env.DB_PATH || DEFAULT_DB_PATH) {
  const SQL = await getSqlJs();
  const isMemory = dbPath === ':memory:';

  let db;
  if (!isMemory && fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run('PRAGMA foreign_keys = ON;');

  const persist = () => {
    if (isMemory) return;
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const data = db.export();
    fs.writeFileSync(dbPath, Buffer.from(data));
  };

  const all = (sql, params = []) => {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    stmt.free();
    return rows;
  };

  const get = (sql, params = []) => {
    const rows = all(sql, params);
    return rows[0] || null;
  };

  const run = (sql, params = [], { autoPersist = true } = {}) => {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    stmt.step();
    stmt.free();
    if (autoPersist) persist();
  };

  const transaction = (fn) => {
    db.run('BEGIN TRANSACTION;');
    try {
      const result = fn({ all, get, run: (s, p) => run(s, p, { autoPersist: false }) });
      db.run('COMMIT;');
      persist();
      return result;
    } catch (err) {
      db.run('ROLLBACK;');
      throw err;
    }
  };

  const runMigrations = () => {
    db.run(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      );
    `);

    const appliedRows = all('SELECT version FROM schema_migrations');
    const applied = new Set(appliedRows.map((r) => r.version));

    if (!fs.existsSync(MIGRATIONS_DIR)) return [];

    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    const newlyApplied = [];
    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      db.run('BEGIN TRANSACTION;');
      try {
        db.run(sql);
        run(
          'INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)',
          [file, new Date().toISOString()],
          { autoPersist: false }
        );
        db.run('COMMIT;');
        newlyApplied.push(file);
      } catch (err) {
        db.run('ROLLBACK;');
        throw err;
      }
    }

    if (newlyApplied.length > 0 || (!isMemory && !fs.existsSync(dbPath))) {
      persist();
    }

    return newlyApplied;
  };

  runMigrations();

  return {
    dbPath,
    all,
    get,
    run,
    transaction,
    persist,
    runMigrations,
    close: () => db.close(),
  };
}
