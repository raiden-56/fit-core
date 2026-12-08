// Publishes client/dist to the `gh-pages` branch of the origin remote (GitHub Pages).
//   npm run build:pages && npm run deploy:pages
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
if (!fs.existsSync(path.join(dist, 'demo', 'public.json'))) throw new Error('Run `npm run build:pages` first');
const remote = execSync('git remote get-url origin', { encoding: 'utf8' }).trim();
const run = (cmd) => execSync(cmd, { cwd: dist, stdio: 'inherit' });

fs.rmSync(path.join(dist, '.git'), { recursive: true, force: true });
run('git init -q -b gh-pages');
run('git add -A');
run(`git commit -q -m "Deploy FITCORE static demo (${new Date().toISOString()})" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`);
run(`git push -f ${remote} gh-pages`);
fs.rmSync(path.join(dist, '.git'), { recursive: true, force: true });
console.log('✓ Pushed to gh-pages');
