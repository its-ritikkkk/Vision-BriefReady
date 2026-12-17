import 'dotenv/config';
import { createDatabase } from '../src/db.js';

const db = await createDatabase();
const tables = db.all(
  "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
);
const migrations = db.all('SELECT version, applied_at FROM schema_migrations ORDER BY version');

console.log('Database:', db.dbPath);
console.log('Applied migrations:', migrations.map((m) => m.version).join(', ') || 'none');
console.log('Tables:', tables.map((t) => t.name).join(', '));
db.close();
