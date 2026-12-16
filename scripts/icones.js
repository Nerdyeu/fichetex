'use strict';
// assets/icone.svg -> icone.png, icone.ico, icone.icns (npx electron scripts/icones.js)
const { app, BrowserWindow } = require('electron'); const fs = require('fs'); const path = require('path');
const A = path.join(__dirname, '..', 'assets');
app.whenReady().then(async () => {
  const f = new BrowserWindow({ show: false });
  await f.loadURL('data:text/html,<p>');
  const svg = fs.readFileSync(path.join(A, 'icone.svg')).toString('base64');
  const png = {};
  for (const t of [16, 32, 48, 64, 128, 256, 512, 1024]) {
    const u = await f.webContents.executeJavaScript(`(async()=>{const i=new Image();i.src='data:image/svg+xml;base64,${svg}';await i.decode();const c=document.createElement('canvas');c.width=c.height=${t};c.getContext('2d').drawImage(i,0,0,${t},${t});return c.toDataURL('image/png')})()`);
    png[t] = Buffer.from(u.split(',')[1], 'base64');
  }
  fs.writeFileSync(path.join(A, 'icone.png'), png[512]);
  const tailles = [16, 32, 48, 64, 128, 256]; let pos = 6 + 16 * tailles.length;
  const tete = Buffer.alloc(pos); tete.writeUInt16LE(1, 2); tete.writeUInt16LE(tailles.length, 4);
  tailles.forEach((t, i) => { const o = 6 + 16 * i; tete[o] = t % 256; tete[o + 1] = t % 256; tete.writeUInt16LE(1, o + 4); tete.writeUInt16LE(32, o + 6); tete.writeUInt32LE(png[t].length, o + 8); tete.writeUInt32LE(pos, o + 12); pos += png[t].length; });
  fs.writeFileSync(path.join(A, 'icone.ico'), Buffer.concat([tete, ...tailles.map((t) => png[t])]));
  const blocs = [['ic11', 32], ['ic12', 64], ['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024]].map(([n, t]) => { const h = Buffer.alloc(8); h.write(n, 0, 'latin1'); h.writeUInt32BE(png[t].length + 8, 4); return Buffer.concat([h, png[t]]); });
  const h = Buffer.alloc(8); h.write('icns', 0, 'latin1'); h.writeUInt32BE(8 + blocs.reduce((a, b) => a + b.length, 0), 4);
  fs.writeFileSync(path.join(A, 'icone.icns'), Buffer.concat([h, ...blocs]));
  app.exit(0);
});
