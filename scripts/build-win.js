'use strict';
// dist/FicheTeX-win32-x64 (appli) puis dist/FicheTeX-Installation-Windows.exe
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const preparer = require('./preparer'); const R = path.join(__dirname, '..'); const p = require('../package.json');
(async () => {
  const dir = preparer();
  // Le dossier livré s'appelle cache-latex : c'est le nom que l'appli cherche.
  fs.cpSync(path.join(R, 'vendor/cache'), path.join(R, 'dist/cache-latex'), { recursive: true });
  const { packager } = await import('@electron/packager');
  const [sortie] = await packager({
    dir, out: path.join(R, 'dist'), name: 'FicheTeX', platform: 'win32', arch: 'x64', electronVersion: p.devDependencies.electron.replace(/^\D/, ''),
    icon: path.join(R, 'assets/icone.ico'), overwrite: true, prune: false, asar: false, appVersion: p.version,
    extraResource: [path.join(R, 'vendor/win/tectonic.exe'), path.join(R, 'dist/cache-latex')],
    win32metadata: { ProductName: 'FicheTeX', FileDescription: 'FicheTeX', CompanyName: 'FicheTeX' },
  });
  console.log('Appli :', sortie);
  execFileSync(process.execPath, [path.join(R, 'node_modules/electron-builder/cli.js'), '--win', 'nsis', '--x64', '--prepackaged', sortie, '--config', path.join(R, 'scripts/installateur.json'), '--publish', 'never'], { cwd: R, stdio: 'inherit' });
})().catch((e) => { console.error(e); process.exit(1); });
