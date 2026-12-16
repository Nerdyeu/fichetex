'use strict';
const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, session, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { Compilateur, Annulation } = require('./compilateur');
const { convertir, lireEntete } = require('./convertisseur');

const MAC = process.platform === 'darwin';
const RACINE = path.join(__dirname, '..');
const INVISIBLE = process.env.FICHETEX_INVISIBLE === '1'; // tests automatiques

let fenetre = null;
let chemin = null; // document ouvert
let modifie = false;
let fermetureAutorisee = false;
let quitter = false; // « Quitter » demandé (sur Mac, fermer la fenêtre ne quitte pas)
let compilateur = null;

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

// ---------------------------------------------------------------- Réglages et brouillon

const fichierDonnees = (nom) => path.join(app.getPath('userData'), nom);
const lireJson = (nom, defaut) => { try { return JSON.parse(fs.readFileSync(fichierDonnees(nom), 'utf8')); } catch { return defaut; } };
const ecrireJson = (nom, v) => fs.writeFileSync(fichierDonnees(nom), JSON.stringify(v, null, 2));

const ressource = (livre, dev) => (app.isPackaged ? path.join(process.resourcesPath, livre) : path.join(RACINE, 'vendor', dev));
const tectonic = () => (MAC ? ressource('tectonic', 'mac/tectonic') : ressource('tectonic.exe', 'win/tectonic.exe'));

// ---------------------------------------------------------------- Fenêtre

function majTitre() {
  const nom = chemin ? path.basename(chemin) : 'Sans titre';
  fenetre.setTitle(`${modifie ? '• ' : ''}${nom} — FicheTeX`);
  if (MAC) { fenetre.setDocumentEdited(modifie); fenetre.setRepresentedFilename(chemin || ''); }
}

function creerFenetre() {
  const taille = lireJson('reglages.json', {}).fenetre || { width: 1400, height: 880 };
  fenetre = new BrowserWindow({
    ...taille, minWidth: 900, minHeight: 560, show: false, title: 'FicheTeX',
    icon: MAC ? undefined : path.join(RACINE, 'assets', 'icone.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false,
      spellcheck: true, backgroundThrottling: !INVISIBLE,
    },
  });
  fermetureAutorisee = false;
  if (!INVISIBLE) fenetre.once('ready-to-show', () => fenetre.show());
  fenetre.on('page-title-updated', (e) => e.preventDefault());
  fenetre.on('close', (e) => {
    if (fermetureAutorisee) return;
    e.preventDefault();
    fenetre.webContents.send('commande', 'fermer');
  });
  fenetre.on('closed', () => { fenetre = null; });
  fenetre.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  fenetre.webContents.on('will-navigate', (e) => e.preventDefault());
  fenetre.webContents.on('context-menu', menuContextuel);
  majTitre();
  fenetre.loadURL('app://fichetex/src/renderer/index.html');
}

function menuContextuel(_e, p) {
  if (!p.isEditable && !p.selectionText) return;
  const wc = fenetre.webContents; const items = [];
  for (const s of p.dictionarySuggestions.slice(0, 5)) items.push({ label: s, click: () => wc.replaceMisspelling(s) });
  if (p.misspelledWord) {
    if (!items.length) items.push({ label: 'Aucune suggestion', enabled: false });
    items.push({ label: `Ajouter « ${p.misspelledWord} » au dictionnaire`, click: () => wc.session.addWordToSpellCheckerDictionary(p.misspelledWord) }, { type: 'separator' });
  }
  items.push({ role: 'cut', label: 'Couper', enabled: p.isEditable }, { role: 'copy', label: 'Copier' }, { role: 'paste', label: 'Coller', enabled: p.isEditable });
  Menu.buildFromTemplate(items).popup({ window: fenetre });
}

function creerMenu() {
  const cmd = (label, nom, accelerator) => ({ label, accelerator, click: () => fenetre?.webContents.send('commande', nom) });
  const modele = [
    ...(MAC ? [{
      label: 'FicheTeX',
      submenu: [{ role: 'about', label: 'À propos de FicheTeX' }, { type: 'separator' }, { role: 'hide', label: 'Masquer FicheTeX' },
        { role: 'hideOthers', label: 'Masquer les autres' }, { role: 'unhide', label: 'Tout afficher' }, { type: 'separator' }, { role: 'quit', label: 'Quitter FicheTeX' }],
    }] : []),
    {
      label: 'Fichier',
      submenu: [
        cmd('Nouveau…', 'nouveau', 'CmdOrCtrl+N'), cmd('Ouvrir…', 'ouvrir', 'CmdOrCtrl+O'), { type: 'separator' },
        cmd('Enregistrer', 'enregistrer', 'CmdOrCtrl+S'), cmd('Enregistrer sous…', 'enregistrer-sous', 'CmdOrCtrl+Shift+S'), { type: 'separator' },
        cmd('Réglages du document…', 'reglages', 'CmdOrCtrl+D'), { type: 'separator' },
        cmd('Exporter en PDF…', 'exporter-pdf', 'CmdOrCtrl+E'), cmd('Exporter le LaTeX (.tex)…', 'exporter-tex'), { type: 'separator' },
        MAC ? { role: 'close', label: 'Fermer' } : { role: 'quit', label: 'Quitter' },
      ],
    },
    {
      label: 'Édition',
      submenu: [cmd('Annuler', 'annuler', 'CmdOrCtrl+Z'), cmd('Rétablir', 'retablir', MAC ? 'Cmd+Shift+Z' : 'Ctrl+Y'), { type: 'separator' },
        { role: 'cut', label: 'Couper' }, { role: 'copy', label: 'Copier' }, { role: 'paste', label: 'Coller' }, { role: 'selectAll', label: 'Tout sélectionner' },
        { type: 'separator' }, cmd('Rechercher…', 'rechercher', 'CmdOrCtrl+F'), cmd('Remplacer…', 'remplacer', MAC ? 'Cmd+Alt+F' : 'Ctrl+H')],
    },
    {
      label: 'Affichage',
      submenu: [cmd('Actualiser l\'aperçu', 'compiler', 'CmdOrCtrl+Return'), cmd('Basculer énoncé / corrigé', 'basculer', 'CmdOrCtrl+K'), { type: 'separator' },
        { role: 'togglefullscreen', label: 'Plein écran' }, { role: 'toggleDevTools', label: 'Outils de développement' }],
    },
    { label: 'Aide', role: 'help', submenu: [cmd('Aide-mémoire', 'aide', 'F1')] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(modele));
}

// ---------------------------------------------------------------- Fichiers

const FILTRE_MD = [{ name: 'Documents Markdown', extensions: ['md', 'markdown', 'txt'] }];
const nomPropre = (s) => s.replace(/[<>:"/\\|?*\x00-\x1f$]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 80);

function nomParDefaut(source) {
  if (chemin) return path.basename(chemin).replace(/\.[^.]+$/, '');
  return nomPropre(lireEntete(source).meta.titre) || 'Document';
}
const dossierDepart = () => (chemin ? path.dirname(chemin) : lireJson('reglages.json', {}).dernierDossier || app.getPath('documents'));
const memoriser = (cles) => ecrireJson('reglages.json', { ...lireJson('reglages.json', {}), ...cles });

/** Écriture sûre : un plantage ne laisse pas un fichier à moitié écrit. */
function ecrireFichier(cible, contenu) {
  const tmp = `${cible}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, contenu);
  try { fs.renameSync(tmp, cible); } catch (e) { fs.rmSync(tmp, { force: true }); throw e; }
}

function definirDocument(p) {
  chemin = p; modifie = false;
  if (p) memoriser({ dernierDossier: path.dirname(p) });
  fs.rmSync(fichierDonnees('brouillon.json'), { force: true });
  majTitre();
}

const infos = () => ({ chemin, nom: chemin ? path.basename(chemin) : null });

async function enregistrer(source, sous) {
  let cible = chemin;
  if (!cible || sous) {
    const r = await dialog.showSaveDialog(fenetre, { title: 'Enregistrer le document', defaultPath: path.join(dossierDepart(), `${nomParDefaut(source)}.md`), filters: FILTRE_MD });
    if (r.canceled) return null;
    cible = r.filePath;
  }
  ecrireFichier(cible, source);
  definirDocument(cible);
  return infos();
}

/** Copie un fichier dans un sous-dossier du document sans écraser d'homonyme ; renvoie le chemin relatif. */
function importer(nom, donnees, sousDossier) {
  if (!chemin) throw new Error('Enregistre d\'abord le document');
  const rep = path.join(path.dirname(chemin), sousDossier);
  fs.mkdirSync(rep, { recursive: true });
  const ext = path.extname(nom).toLowerCase();
  const base = nomPropre(path.basename(nom, path.extname(nom))).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'fichier';
  for (let i = 1; ; i++) {
    const final = `${base}${i > 1 ? `-${i}` : ''}${ext}`; const p = path.join(rep, final);
    if (fs.existsSync(p)) { if (fs.readFileSync(p).equals(donnees)) return `${sousDossier}/${final}`; continue; }
    fs.writeFileSync(p, donnees);
    return `${sousDossier}/${final}`;
  }
}

const compiler = (source, corrige) => compilateur.compiler({
  source, corrige, dossier: chemin ? path.dirname(chemin) : null,
  surProgres: (n) => fenetre?.webContents.send('progres', n),
});

async function confirmerEcrasement(fichiers) {
  const existants = fichiers.filter((f) => fs.existsSync(f));
  if (!existants.length) return true;
  const { response } = await dialog.showMessageBox(fenetre, {
    type: 'question', buttons: ['Remplacer', 'Annuler'], defaultId: 0, cancelId: 1,
    message: existants.length > 1 ? 'Ces fichiers existent déjà. Les remplacer ?' : 'Ce fichier existe déjà. Le remplacer ?',
    detail: existants.map((f) => path.basename(f)).join('\n'),
  });
  return response === 0;
}

const API = {
  async demarrage() {
    const b = lireJson('brouillon.json', null);
    const reglages = lireJson('reglages.json', {});
    if (b && typeof b.source === 'string') {
      chemin = b.chemin && fs.existsSync(b.chemin) ? b.chemin : null;
      modifie = true; majTitre();
      return { reglages, brouillon: b.source, ...infos() };
    }
    return { reglages, ...infos() };
  },
  memoriser(cles) { memoriser(cles); },
  modifie(source) {
    modifie = true; majTitre();
    ecrireJson('brouillon.json', { chemin, source });
  },
  nouveau() { definirDocument(null); },
  async ouvrir() {
    const r = await dialog.showOpenDialog(fenetre, { title: 'Ouvrir un document', defaultPath: dossierDepart(), filters: FILTRE_MD, properties: ['openFile'] });
    if (r.canceled) return null;
    const source = fs.readFileSync(r.filePaths[0], 'utf8').replace(/^﻿/, '');
    definirDocument(r.filePaths[0]);
    return { source, ...infos() };
  },
  enregistrer: (source, sous) => enregistrer(source, sous),
  async abandonner() { // 0 enregistrer, 1 ne pas enregistrer, 2 annuler
    const { response } = await dialog.showMessageBox(fenetre, {
      type: 'warning', buttons: ['Enregistrer', 'Ne pas enregistrer', 'Annuler'], defaultId: 0, cancelId: 2,
      message: `Enregistrer les modifications de « ${chemin ? path.basename(chemin) : 'Sans titre'} » ?`,
      detail: 'Sans enregistrement, elles seront perdues.',
    });
    if (response === 2) quitter = false;
    return ['enregistrer', 'perdre', 'annuler'][response];
  },
  fermer() {
    fs.rmSync(fichierDonnees('brouillon.json'), { force: true });
    if (!fenetre.isMaximized() && !fenetre.isFullScreen()) { const [width, height] = fenetre.getSize(); memoriser({ fenetre: { width, height } }); }
    fermetureAutorisee = true; fenetre.close();
  },
  async compiler(source, corrige) {
    try { return await compiler(source, corrige); } catch (e) {
      if (e instanceof Annulation) return { annule: true };
      return { ok: false, alertes: [], erreur: { message: e.message, ligne: null } };
    }
  },
  async exporterPdf(source) {
    const { aDesSolutions } = convertir(source, { dossier: chemin ? path.dirname(chemin) : null });
    const r = await dialog.showSaveDialog(fenetre, {
      title: aDesSolutions ? 'Exporter l\'énoncé et le corrigé en PDF' : 'Exporter en PDF',
      defaultPath: path.join(dossierDepart(), `${nomParDefaut(source)}.pdf`), filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (r.canceled) return null;
    const base = r.filePath.replace(/\.pdf$/i, '');
    const cibles = aDesSolutions ? [[`${base} - énoncé.pdf`, false], [`${base} - corrigé.pdf`, true]] : [[`${base}.pdf`, false]];
    if (aDesSolutions && !(await confirmerEcrasement(cibles.map((c) => c[0])))) return null;
    const pdfs = [];
    for (const [, corrige] of cibles) {
      const c = await compiler(source, corrige);
      if (!c.ok) return { erreur: c.erreur };
      pdfs.push(c.pdf);
    }
    try { cibles.forEach(([f], i) => fs.writeFileSync(f, pdfs[i])); } catch (e) {
      if (['EBUSY', 'EPERM', 'EACCES'].includes(e.code)) throw new Error(`Impossible d'écrire « ${path.basename(e.path || '')} » : ferme-le dans ton lecteur PDF, puis réessaie.`);
      throw e;
    }
    return { fichiers: cibles.map((c) => c[0]) };
  },
  async exporterTex(source) {
    const r = await dialog.showSaveDialog(fenetre, {
      title: 'Exporter le projet LaTeX (un dossier sera créé)', defaultPath: path.join(dossierDepart(), `${nomParDefaut(source)} - LaTeX`), buttonLabel: 'Exporter',
    });
    if (r.canceled) return null;
    const rep = r.filePath; const dossier = chemin ? path.dirname(chemin) : null;
    const enonce = convertir(source, { dossier });
    const sorties = enonce.aDesSolutions
      ? [['enonce.tex', enonce], ['corrige.tex', convertir(source, { dossier, corrige: true })]] : [['document.tex', enonce]];
    fs.mkdirSync(rep, { recursive: true });
    if (!(await confirmerEcrasement(sorties.map(([n]) => path.join(rep, n))))) return null;
    for (const [n, c] of sorties) {
      fs.writeFileSync(path.join(rep, n), c.tex.replace(/^%%[LV]\d+\n/gm, ''));
      // Les images du corrigé contiennent celles de l'énoncé, dans un ordre qui peut différer.
      for (const i of c.images) fs.copyFileSync(i.source, path.join(rep, i.nom));
    }
    return { fichiers: sorties.map(([n]) => path.join(rep, n)) };
  },
  async choisirFichier(genre) {
    const csv = genre === 'csv';
    const r = await dialog.showOpenDialog(fenetre, {
      title: csv ? 'Choisir un fichier de mesures' : 'Choisir une image', properties: ['openFile'],
      filters: [csv ? { name: 'Mesures CSV', extensions: ['csv', 'txt', 'tsv'] } : { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'pdf', 'webp', 'gif', 'bmp', 'svg'] }],
    });
    if (r.canceled) return null;
    return { nom: path.basename(r.filePaths[0]), donnees: fs.readFileSync(r.filePaths[0]) };
  },
  importer: (nom, donnees, genre) => importer(String(nom), Buffer.from(donnees), genre === 'csv' ? 'mesures' : 'images'),
  montrer(fichier) { shell.showItemInFolder(fichier); },
  async ouvrirPdf(fichier) { if (/\.pdf$/i.test(fichier)) await shell.openPath(fichier); },
};

// ---------------------------------------------------------------- Démarrage

if (!INVISIBLE && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (fenetre) { if (fenetre.isMinimized()) fenetre.restore(); fenetre.focus(); } });
  app.whenReady().then(() => {
    protocol.handle('app', (req) => {
      const p = path.normalize(path.join(RACINE, decodeURIComponent(new URL(req.url).pathname)));
      const permis = [path.join(RACINE, 'src', 'renderer'), path.join(RACINE, 'node_modules')];
      if (!permis.some((d) => p.startsWith(d + path.sep))) return new Response('Interdit', { status: 403 });
      return net.fetch(pathToFileURL(p).toString());
    });
    try { session.defaultSession.setSpellCheckerLanguages(MAC ? [] : ['fr']); } catch { /* dictionnaire absent */ }
    compilateur = new Compilateur({
      tectonic: tectonic(), travail: fichierDonnees('travail'),
      cacheLivre: ressource('cache-latex', 'cache'), cache: fichierDonnees('cache-latex-1'),
    });
    for (const [nom, f] of Object.entries(API)) {
      ipcMain.handle(nom, async (e, ...args) => {
        if (!fenetre || e.sender !== fenetre.webContents) throw new Error('Appel refusé');
        // Les erreurs passent en valeur : Electron préfixerait le message.
        try { return { valeur: await f(...args) }; } catch (err) { return { erreur: err.message }; }
      });
    }
    creerMenu();
    creerFenetre();
    app.on('activate', () => { if (!fenetre) { chemin = null; modifie = false; creerFenetre(); } });
  });
  app.on('before-quit', () => { quitter = true; });
  app.on('window-all-closed', () => { if (!MAC || quitter) app.quit(); });
}

module.exports = { fenetre: () => fenetre };
