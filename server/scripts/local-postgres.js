// Starts a real PostgreSQL 17 server for local development without a system install.
// Uses the binaries shipped by the `embedded-postgres` npm package.
//   DATABASE_URL=postgresql://fitcore:fitcore@localhost:5433/fitcore
// If you already run PostgreSQL (installed, Docker, Neon, Supabase...), skip this and
// just point DATABASE_URL at it.
//
// Windows has a 260-char path limit for executables, so when the project lives in a deep
// folder the binaries are copied once to a short folder (%LOCALAPPDATA%\fitcore-pg).
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = Number(process.env.LOCAL_PG_PORT || 5433);
const USER = 'fitcore';
const PASSWORD = 'fitcore';
const DATABASES = ['fitcore', 'fitcore_test'];

const platformPkg = {
  win32: '@embedded-postgres/windows-x64',
  darwin: os.arch() === 'arm64' ? '@embedded-postgres/darwin-arm64' : '@embedded-postgres/darwin-x64',
  linux: os.arch() === 'arm64' ? '@embedded-postgres/linux-arm64' : '@embedded-postgres/linux-x64',
}[process.platform];

const pkgDir = path.resolve('node_modules', platformPkg);
let nativeDir = path.join(pkgDir, 'native');
const exe = (name) => path.join(nativeDir, 'bin', process.platform === 'win32' ? `${name}.exe` : name);

const baseDir = process.platform === 'win32'
  ? path.join(process.env.LOCALAPPDATA || os.homedir(), 'fitcore-pg')
  : path.resolve('.pgdata-root');

if (process.platform === 'win32' && exe('initdb').length > 200) {
  const shortNative = path.join(baseDir, 'pg17');
  if (!fs.existsSync(path.join(shortNative, 'bin', 'postgres.exe'))) {
    console.log(`Copying PostgreSQL binaries to ${shortNative} (one-time)…`);
    fs.cpSync(nativeDir, shortNative, { recursive: true });
  }
  nativeDir = shortNative;
}

const dataDir = path.join(baseDir, 'data');
fs.mkdirSync(baseDir, { recursive: true });

if (!fs.existsSync(path.join(dataDir, 'PG_VERSION'))) {
  const pwFile = path.join(baseDir, 'pw.txt');
  fs.writeFileSync(pwFile, PASSWORD);
  console.log('Initialising database cluster…');
  const r = spawnSync(exe('initdb'), ['-D', dataDir, '-U', USER, '--auth=password', `--pwfile=${pwFile}`, '-E', 'UTF8', '--locale=C'], { stdio: 'inherit' });
  fs.rmSync(pwFile, { force: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const pg = spawn(exe('postgres'), ['-D', dataDir, '-p', String(PORT)], { stdio: ['ignore', 'inherit', 'inherit'] });

// Wait until the server accepts connections, then create the app databases if missing.
const env = { ...process.env, PGPASSWORD: PASSWORD };
for (let i = 0; i < 60; i++) {
  const r = spawnSync(exe('pg_isready'), ['-h', 'localhost', '-p', String(PORT)], { env });
  if (r.status === 0) break;
  await new Promise((res) => setTimeout(res, 500));
}
for (const db of DATABASES) {
  spawnSync(exe('createdb'), ['-h', 'localhost', '-p', String(PORT), '-U', USER, db], { env });
}
console.log(`\n✅ PostgreSQL 17 ready on localhost:${PORT}  (user/pass: ${USER}/${PASSWORD}, dbs: ${DATABASES.join(', ')})`);

const stop = () => { pg.kill('SIGINT'); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
pg.on('exit', (code) => process.exit(code ?? 0));
