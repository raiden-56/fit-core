// GitHub Pages has no SPA rewrites: serve index.html for unknown paths via 404.html,
// and disable Jekyll processing.
import fs from 'node:fs';
fs.copyFileSync('dist/index.html', 'dist/404.html');
fs.writeFileSync('dist/.nojekyll', '');
console.log('✓ GitHub Pages extras written (404.html, .nojekyll)');
