'use strict';
// Rassemble dans dist/app ce qui est livré : src, icône et bibliothèques utiles à l'exécution.
const fs = require('fs'); const path = require('path'); const { execSync } = require('child_process');
const R = path.join(__dirname, '..'); const D = path.join(R, 'dist', 'app');
module.exports = function preparer() {
  fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(path.join(D, 'assets'), { recursive: true });
  fs.cpSync(path.join(R, 'src'), path.join(D, 'src'), { recursive: true });
  fs.copyFileSync(path.join(R, 'assets/icone.png'), path.join(D, 'assets/icone.png'));
  const p = JSON.parse(fs.readFileSync(path.join(R, 'package.json'), 'utf8')); delete p.devDependencies; delete p.scripts;
  fs.writeFileSync(path.join(D, 'package.json'), JSON.stringify(p, null, 2));
  fs.copyFileSync(path.join(R, 'package-lock.json'), path.join(D, 'package-lock.json'));
  execSync('npm install --omit=dev --omit=optional --ignore-scripts --no-audit --no-fund', { cwd: D, stdio: 'inherit' });
  fs.rmSync(path.join(D, 'package-lock.json'));
  const N = path.join(D, 'node_modules');
  const pdf = path.join(N, 'pdfjs-dist'); const utiles = ['pdf.min.mjs', 'pdf.worker.min.mjs'];
  for (const f of fs.readdirSync(pdf)) if (!['legacy', 'LICENSE', 'package.json'].includes(f)) fs.rmSync(path.join(pdf, f), { recursive: true });
  for (const f of fs.readdirSync(path.join(pdf, 'legacy'))) if (f !== 'build') fs.rmSync(path.join(pdf, 'legacy', f), { recursive: true });
  for (const f of fs.readdirSync(path.join(pdf, 'legacy/build'))) if (!utiles.includes(f)) fs.rmSync(path.join(pdf, 'legacy/build', f), { recursive: true });
  for (const f of ['es', 'styles', 'scss']) fs.rmSync(path.join(N, 'highlight.js', f), { recursive: true, force: true });
  fs.rmSync(path.join(N, '.bin'), { recursive: true, force: true });
  return D;
};
if (require.main === module) module.exports();
