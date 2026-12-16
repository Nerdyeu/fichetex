'use strict';
// Pilote l'appli en fenêtre invisible : npx electron test/interface.js <dossier de sortie>
process.env.FICHETEX_INVISIBLE = '1';
const { app, dialog } = require('electron');
const fs = require('fs'); const path = require('path'); const assert = require('assert');

const out = path.resolve(process.argv[2]);
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
app.setPath('userData', path.join(out, 'profil'));
const { fenetre } = require('../src/main.js');

const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
const js = (code) => fenetre().webContents.executeJavaScript(code);
async function attendre(code, quoi, max = 120000) {
  const t = Date.now();
  while (!(await js(code).catch(() => false))) { if (Date.now() - t > max) throw new Error(`Délai dépassé : ${quoi}`); await pause(100); }
}
const pret = async () => { await pause(1300); await attendre('window.ft && ft.pret()', 'aperçu'); };
async function photo(nom) { fenetre().webContents.invalidate(); await pause(200); await fenetre().webContents.capturePage(); await pause(250); fs.writeFileSync(path.join(out, `${nom}.png`), (await fenetre().webContents.capturePage()).toPNG()); }
const erreurs = [];

async function tests() {
  fenetre().webContents.on('console-message', (_e, n, m, l, s) => { if (n >= 2) erreurs.push(`${m} (${s}:${l})`); });
  await attendre('window.ft && ft.pret()', 'premier aperçu', 600000);
  await photo('1-accueil');
  assert.equal(await js('document.querySelectorAll("#pages canvas").length > 0'), true);
  assert.equal(await js('document.querySelector("#onglets").hidden'), false, 'onglet corrigé visible');

  await js('document.querySelector("[data-variante=corrige]").click()'); await pret(); await photo('2-corrige');
  await js('document.querySelector("[data-menu=formules]").click()'); await photo('3-menu'); await js('document.querySelector("[data-menu=formules]").click()');

  // Réglages
  await js('void ft.executer("reglages")'); await pause(200); await photo('4-reglages');
  await js('(()=>{const f=document.querySelector("#dlg-reglages form"); f.elements.matiere.value="Maths"; f.elements.titre.value="Essai : été"; document.querySelector("#couleurs input[value=violet]").checked=true; f.querySelector("[value=ok]").click();})()');
  await pause(200);
  const tete = await js('ft.ed.getValue().split("\\n").slice(0,12).join("\\n")');
  assert.match(tete, /titre: Essai : été\nmatière: Maths/); assert.match(tete, /couleur: violet/);

  // Chaque élément de menu doit donner un PDF valide
  for (const menu of ['encadres', 'formules', 'codes', 'schemas', 'courbes']) {
    const n = await js(`MENUS.${menu}.length`);
    await js('ft.ed.setValue("Début.\\n")');
    for (let i = 0; i < n; i++) {
      await js(`(()=>{const i=MENUS.${menu}[${i}]; if(!i||i.action) return; ft.ed.setCursor(ft.ed.lineCount(),0); const x={...i};
        for (const k of ['bloc','maths']) if (x[k]!==undefined) x[k]=x[k].replace('¦', i.nom==='Centrée'||i.nom==='Équation numérotée'||${JSON.stringify(menu)}==='formules'&&k==='maths'?'1¦':'¦');
        ft.choisir(x); ft.ed.replaceRange('\\n\\n', {line:ft.ed.lineCount(),ch:0});})()`);
    }
    await js('ft.ed.replaceRange(" ", {line:0,ch:6})'); // déclenche la compilation
    await pret();
    const msg = await js('document.querySelector("#messages").innerText');
    fs.writeFileSync(path.join(out, `menu-${menu}.md`), await js('ft.ed.getValue()'));
    console.log(`menu ${menu} :`, msg ? `MESSAGE ${msg}` : 'ok');
    if (msg) process.exitCode = 1;
    await photo(`5-${menu}`);
  }

  // Erreur LaTeX : message et bonne ligne
  await js('ft.ed.setValue("Un\\n\\nDeux\\n\\nAvec $\\\\fracc{1}{2}$ ici.\\n"); ft.ed.replaceRange(" ",{line:0,ch:2})');
  await pause(1500); await attendre('document.querySelector(".message.erreur")', 'erreur'); await photo('6-erreur');
  assert.match(await js('document.querySelector(".message.erreur").innerText'), /Commande LaTeX inconnue[\s\S]*Ligne 5/);

  // Enregistrement, collage d'image, export
  const doc = path.join(out, 'dossier été', 'Mon cours.md'); fs.mkdirSync(path.dirname(doc));
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: doc });
  await js('ft.ed.setValue("---\\ntitre: Test\\n---\\n\\nBonjour\\n\\n::: exercice\\nA\\n::: solution\\nB\\n:::\\n:::\\n"); ft.ed.replaceRange("!",{line:4,ch:7})');
  await js('void ft.executer("enregistrer")'); await pause(500);
  assert.match(fs.readFileSync(doc, 'utf8'), /Bonjour!/);
  assert.match(fenetre().getTitle(), /^Mon cours\.md/);
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path.join(__dirname, 'logo.png')] });
  await js('ft.ed.setCursor(5,0); void ft.executer("image")'); await pause(800);
  assert.match(await js('ft.ed.getValue()'), /!\[\]\(images\/logo\.png\)\{largeur=60%\}/);
  await pret(); await photo('7-image');
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: path.join(path.dirname(doc), 'Mon cours.pdf') });
  await js('void ft.executer("exporter-pdf")'); await attendre('!document.querySelector("#annonce").hidden && /export/i.test(document.querySelector("#annonce").innerText)', 'export'); await photo('8-export');
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: path.join(path.dirname(doc), 'Projet LaTeX') });
  await js('void ft.executer("exporter-tex")'); await pause(800);
  console.log('fichiers :', fs.readdirSync(path.dirname(doc), { recursive: true }).join(', '));
  for (const f of ['Mon cours - énoncé.pdf', 'Mon cours - corrigé.pdf', 'Projet LaTeX/corrige.tex', 'Projet LaTeX/image1.png']) assert.ok(fs.existsSync(path.join(path.dirname(doc), f)), f);

  // Brouillon puis fermeture « annuler » / « enregistrer »
  await js('ft.ed.replaceRange("MODIF ",{line:4,ch:0})'); await pause(700);
  assert.match(fs.readFileSync(path.join(out, 'profil', 'brouillon.json'), 'utf8'), /MODIF/);
  dialog.showMessageBox = async () => ({ response: 2 });
  fenetre().close(); await pause(400); assert.ok(fenetre(), 'annuler garde la fenêtre');
  dialog.showMessageBox = async () => ({ response: 0 });
  app.removeAllListeners('window-all-closed'); app.on('window-all-closed', () => {});
  fenetre().close(); await pause(800); assert.equal(fenetre(), null, 'fenêtre fermée');
  assert.match(fs.readFileSync(doc, 'utf8'), /MODIF/); assert.ok(!fs.existsSync(path.join(out, 'profil', 'brouillon.json')));
}
app.whenReady().then(() => pause(500)).then(tests)
  .then(() => console.log('TOUT EST BON'), async (e) => { console.error('ÉCHEC', e); process.exitCode = 1; try { await photo('echec'); console.log(await js('document.querySelector("#messages").innerText+"|"+document.querySelector("#etat").innerText')); } catch { /* fenêtre fermée */ } })
  .finally(() => { if (erreurs.length) console.log('CONSOLE', erreurs); app.exit(process.exitCode || 0); });
