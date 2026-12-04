// Points the suite at a separate test database, applies migrations and seeds it.
import { execSync } from 'node:child_process';
import 'dotenv/config';

export default function setup() {
  const base = process.env.TEST_DATABASE_URL || (process.env.DATABASE_URL || '').replace(/\/fitcore(\?|$)/, '/fitcore_test$1');
  if (!base || !base.includes('test')) throw new Error('Set TEST_DATABASE_URL to a dedicated test database');
  process.env.DATABASE_URL = base;
  const opts = { stdio: 'inherit', env: { ...process.env, DATABASE_URL: base } };
  execSync('npx prisma migrate deploy', opts);
  execSync('node prisma/seed.js', opts);
}
