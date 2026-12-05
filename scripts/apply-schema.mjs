// Applies scripts/schema.sql to the configured MySQL database (DB_NAME in .env).
// Usage: node --env-file=.env scripts/apply-schema.mjs
import mysql from 'mysql2/promise';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  const dbName = (process.env.DB_NAME || 'calldesk').trim();
  if (!/^[A-Za-z0-9_]+$/.test(dbName)) {
    throw new Error(`Invalid DB_NAME "${dbName}": only letters, numbers, and underscores are allowed.`);
  }

  const sql = await readFile(path.join(__dirname, 'schema.sql'), 'utf8');

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
  });

  await conn.query(
    `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await conn.changeUser({ database: dbName });
  await conn.query(sql);

  console.log(`Schema applied successfully to database "${dbName}".`);
  await conn.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
