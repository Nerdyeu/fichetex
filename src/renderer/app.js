/* global CodeMirror, MODELES, MENUS, COULEURS, AIDE, fichetex */
import * as pdfjs from '../../node_modules/pdfjs-dist/legacy/build/pdf.min.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('../../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href;

const $ = (s) => document.querySelector(s);
const el = (balise, props = {}, ...enfants) => { const e = Object.assign(document.createElement(balise), props); e.append(...enfants); return e; };

// ---------------------------------------------------------------- Éditeur

CodeMirror.defineMode('fichetex', (config) => CodeMirror.overlayMode(
  CodeMirror.getMode(config, { name: 'markdown', strikethrough: true, highlightFormatting: false }),
  {
    startState: () => ({ ligne: 0, entete: false, maths: false, code: false }),
    blankLine(s) { s.ligne++; },
    token(flux, s) {
      if (flux.sol()) {
        s.ligne++;
        if (s.ligne === 1 && flux.match(/^---\s*$/)) { s.entete = true; return 'ft-entete'; }
        if (s.entete) { if (flux.match(/^---\s*$/)) s.entete = false; else flux.skipToEnd(); return 'ft-entete'; }
        if (flux.match(/^\s*(```|~~~)/, false)) { s.code = !s.code; flux.skipToEnd(); return 'ft-bloc'; }
        if (!s.code && flux.match(/^\s*:::.*/)) return 'ft-bloc';
      }
      if (s.code) { flux.skipToEnd(); return null; }
      if (s.maths) { if (flux.skipTo('$$')) { flux.match('$$'); s.maths = false; } else flux.skipToEnd(); return 'ft-maths'; }
      if (flux.match('\\$')) return null;
      if (flux.match(/^\$\$.*?\$\$/)) return 'ft-maths';
      if (flux.match('$$')) { s.maths = true; flux.skipToEnd(); return 'ft-maths'; }
      if (flux.match(/^\$[^\s$](?:\\.|[^$\\])*\$(?!\d)/)) return 'ft-maths';
      if (flux.match(/^==[^\s=].*?==/)) return 'ft-cle';
      flux.next();
      flux.eatWhile((c) => !/[\\$=]/.test(c));
      return null;
    },
  },
));

const ed = CodeMirror.fromTextArea($('#source'), {
  mode: 'fichetex', lineWrapping: true, lineNumbers: true, inputStyle: 'contenteditable', spellcheck: true,
  indentUnit: 2, tabSize: 4, placeholder: 'Écris ton texte ici…',
  extraKeys: {
    Enter: 'newlineAndIndentContinueMarkdownList',
    Tab: (cm) => (cm.somethingSelected() ? cm.indentSelection('add') : cm.replaceSelection('  ')),
    'Shift-Tab': (cm) => cm.indentSelection('subtract'),
    'Ctrl-B': () => executer('gras'), 'Cmd-B': () => executer('gras'),
    'Ctrl-I': () => executer('italique'), 'Cmd-I': () => executer('italique'),
    // Ces raccourcis appartiennent au menu de l'application.
    'Ctrl-D': false, 'Cmd-D': false, 'Ctrl-K': false, 'Cmd-K': false, 'Ctrl-Enter': false, 'Cmd-Enter': false,
  },
});
ed.setOption('phrases', { 'Search:': 'Rechercher :', '(Use /re/ syntax for regexp search)': '(Entrée pour valider)', 'Replace:': 'Remplacer :', 'Replace all:': 'Tout remplacer :', 'With:': 'Par :', 'Replace?': 'Remplacer ?', Yes: 'Oui', No: 'Non', All: 'Tout', Stop: 'Arrêter', 'Replace with:': 'Remplacer par :' });

// Le correcteur orthographique ignore les formules, le code et les réglages.
ed.on('renderLine', (_cm, _ligne, pre) => {
  for (const s of pre.querySelectorAll('.cm-ft-maths, .cm-ft-bloc, .cm-ft-entete, .cm-comment, .cm-url')) s.setAttribute('spellcheck', 'false');
});
ed.refresh();

/** Insère un texte ; ¦ marque la position finale du curseur. */
function inserer(texte, selection = '') {
  const avant = ed.getCursor('from');
  const i = texte.indexOf('¦');
  const final = i < 0 ? texte : texte.slice(0, i) + selection + texte.slice(i + 1);
  ed.replaceSelection(final);
  if (i >= 0) ed.setCursor(ed.posFromIndex(ed.indexFromPos(avant) + i + selection.length));
  ed.focus();
}

/** Insère un bloc entouré de lignes vides, sans casser le paragraphe en cours. */
function insererBloc(bloc) {
  const sel = ed.getSelection();
  const debut = ed.getCursor('from'); const fin = ed.getCursor('to');
  const avant = ed.getLine(debut.line).slice(0, debut.ch); const apres = ed.getLine(fin.line).slice(fin.ch);
  const vide = (n) => n < 0 || n >= ed.lineCount() || !ed.getLine(n).trim();
  const tete = avant.trim() ? '\n\n' : vide(debut.line - 1) ? '' : '\n';
  const queue = apres.trim() ? '\n\n' : vide(fin.line + 1) ? '' : '\n';
  // Dans un encadré, la sélection va dans le corps et non dans le titre.
  const texte = sel.trim() && bloc.startsWith(':::') ? bloc.replace('¦\n\n', `\n${sel.trim()}¦\n`).replace(/ \n/, '\n') : bloc;
  inserer(tete + texte + queue, texte === bloc && bloc.includes('¦') ? sel : '');
}

function entourer(marque) {
  const sel = ed.getSelection(); const n = marque.length;
  if (sel.length > 2 * n && sel.startsWith(marque) && sel.endsWith(marque)) ed.replaceSelection(sel.slice(n, -n), 'around');
  else inserer(`${marque}¦${marque}`, sel);
  ed.focus();
}

function prefixer(creer, motif) {
  const a = ed.getCursor('from').line; const b = ed.getCursor('to').line;
  ed.operation(() => {
    for (let l = a; l <= b; l++) {
      const t = ed.getLine(l); const p = creer(l - a); const ancien = motif.exec(t)[0];
      ed.replaceRange(ancien === p ? '' : p, { line: l, ch: 0 }, { line: l, ch: ancien.length });
    }
  });
  ed.focus();
}

// ---------------------------------------------------------------- Document

let propre = 0; // génération CodeMirror au dernier enregistrement
let enregistre = false; // le document a un fichier
let reglages = {};
let brouillonEnAttente = null;

const modifie = () => !ed.isClean(propre);

function charger(source, { sale = false } = {}) {
  ed.setValue(source); ed.clearHistory();
  propre = sale ? -1 : ed.changeGeneration();
  clearTimeout(brouillonEnAttente);
  variante = 'enonce'; versions = {}; afficherOnglets(false);
  $('#pages').replaceChildren(); $('#vide').hidden = false;
  compiler();
}

ed.on('change', (_cm, c) => {
  if (c.origin === 'setValue') return;
  clearTimeout(brouillonEnAttente);
  brouillonEnAttente = setTimeout(() => fichetex.modifie(ed.getValue()), 400);
  effacerErreur();
  planifier();
});

async function enregistrer(sous = false) {
  clearTimeout(brouillonEnAttente);
  const generation = ed.changeGeneration();
  const r = await fichetex.enregistrer(ed.getValue(), sous);
  if (!r) return false;
  propre = generation; enregistre = true;
  // Frappe pendant l'enregistrement : le document est de nouveau modifié.
  if (modifie()) fichetex.modifie(ed.getValue());
  compiler();
  return true;
}

async function peutQuitter() {
  if (!modifie()) return true;
  const choix = await fichetex.abandonner();
  if (choix === 'annuler') return false;
  return choix === 'perdre' || enregistrer();
}

const aujourdhui = () => new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

async function nouveau() {
  if (!(await peutQuitter())) return;
  const choix = await dialogue('#dlg-nouveau');
  if (!choix) return;
  await fichetex.nouveau(); enregistre = false;
  charger(MODELES[choix]({ auteur: reglages.auteur || '', classe: reglages.classe || '', date: aujourdhui() }));
}

async function ouvrir() {
  if (!(await peutQuitter())) return;
  const r = await fichetex.ouvrir();
  if (r) { enregistre = true; charger(r.source); }
}

function dialogue(sel) {
  const d = $(sel); d.returnValue = ''; d.showModal();
  return new Promise((ok) => { d.addEventListener('close', () => ok(d.returnValue), { once: true }); });
}

// ---------------------------------------------------------------- Réglages (en-tête du document)

const normaliser = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

function lireEntete() {
  const lignes = ed.getValue().split('\n'); const champs = {};
  if (lignes[0].trim() !== '---') return { champs, fin: 0, lignes: [] };
  const f = lignes.findIndex((l, i) => i > 0 && l.trim() === '---');
  if (f < 0) return { champs, fin: 0, lignes: [] };
  for (const l of lignes.slice(1, f)) { const k = l.indexOf(':'); if (k > 0) champs[normaliser(l.slice(0, k))] = l.slice(k + 1).trim(); }
  return { champs, fin: f + 1, lignes: lignes.slice(1, f) };
}

async function ouvrirReglages() {
  const { champs, fin, lignes } = lireEntete();
  const f = $('#dlg-reglages form').elements;
  const oui = (v) => /^(oui|yes|true|1|vrai)$/i.test(v || '');
  for (const c of ['titre', 'matiere', 'auteur', 'classe', 'date']) f[c].value = champs[c] || '';
  const t = normaliser(champs.type || '');
  f.type.value = t.startsWith('fiche') ? 'fiche' : /^(exo|exercice|td)/.test(t) ? 'exercices' : 'cours';
  f.colonnes.value = champs.colonnes === '2' ? '2' : '1';
  f.sommaire.checked = oui(champs.sommaire);
  f.numerotation.checked = champs.numerotation ? oui(champs.numerotation) : f.type.value === 'cours';
  const perso = champs.couleur && !COULEURS[normaliser(champs.couleur)] ? champs.couleur : null;
  $('#couleurs').replaceChildren(...Object.entries({ ...COULEURS, ...(perso ? { [perso]: perso } : {}) }).map(([nom, hex]) => {
    const i = el('input', { type: 'radio', name: 'couleur', value: nom, title: nom, checked: (perso || normaliser(champs.couleur || 'bleu')) === nom });
    i.setAttribute('aria-label', nom); i.style.setProperty('--c', hex); return i;
  }));
  const couleurs = reglages.couleurs || {};
  $('#matieres').replaceChildren(...Object.keys(couleurs).map((m) => el('option', { value: m })));
  // Chaque matière retrouve la couleur choisie la dernière fois.
  f.matiere.onchange = () => { const r = couleurs[f.matiere.value.trim()] && $(`#couleurs input[value="${CSS.escape(couleurs[f.matiere.value.trim()])}"]`); if (r) r.checked = true; };

  if (await dialogue('#dlg-reglages') !== 'ok') return;
  const couleur = $('#couleurs input:checked')?.value || 'bleu';
  const valeurs = {
    titre: f.titre.value, matière: f.matiere.value, auteur: f.auteur.value, classe: f.classe.value, date: f.date.value,
    type: f.type.value, couleur, sommaire: f.sommaire.checked ? 'oui' : 'non', colonnes: f.colonnes.value, numerotation: f.numerotation.checked ? 'oui' : 'non',
  };
  // Les réglages que cette fenêtre ne connaît pas (sous-titre, commentaires) sont conservés.
  const connus = Object.keys(valeurs).map(normaliser);
  const autres = lignes.filter((l) => l.trim() && !connus.includes(normaliser(l.split(':')[0])));
  const bloc = `---\n${Object.entries(valeurs).map(([k, v]) => `${k}: ${v.trim()}`).concat(autres).join('\n')}\n---\n`;
  ed.replaceRange(fin ? bloc : `${bloc}\n`, { line: 0, ch: 0 }, { line: fin, ch: 0 });
  reglages = { ...reglages, auteur: f.auteur.value.trim(), classe: f.classe.value.trim() };
  if (f.matiere.value.trim()) reglages.couleurs = { ...couleurs, [f.matiere.value.trim()]: couleur };
  fichetex.memoriser({ auteur: reglages.auteur, classe: reglages.classe, couleurs: reglages.couleurs || {} });
}

// ---------------------------------------------------------------- Compilation et aperçu

let variante = 'enonce';
let versions = {}; // variante -> source compilée
let minuterie = null; let demande = 0; let marque = null;
let zoom = null; // null : ajusté à la largeur
let pdf = null; let rendu = 0;

function etat(texte, actif = false) { $('#etat').textContent = texte; $('#etat').classList.toggle('actif', actif); }
function planifier() { clearTimeout(minuterie); minuterie = setTimeout(compiler, 1100); }

fichetex.surProgres((n) => {
  etat(`Téléchargement des composants LaTeX… (${n})`, true);
  if (!pdf) $('#vide-texte').textContent = 'Première utilisation : les composants LaTeX se téléchargent. Cela prend quelques minutes, une seule fois.';
});

async function compiler() {
  clearTimeout(minuterie);
  const id = ++demande; const source = ed.getValue(); const v = variante;
  etat('Mise en page…', true);
  const r = await fichetex.compiler(source, v === 'corrige').catch((e) => ({ ok: false, alertes: [], erreur: { message: e.message } }));
  if (id !== demande || r.annule) return;
  if (r.aDesSolutions !== undefined) {
    afficherOnglets(r.aDesSolutions);
    if (!r.aDesSolutions && v === 'corrige') { variante = 'enonce'; afficherOnglets(false); compiler(); return; }
  }
  afficherMessages(r);
  if (!r.ok) { etat('Aperçu non mis à jour'); $('#pages').classList.add('perime'); if (!pdf) $('#vide-texte').textContent = 'L\'aperçu s\'affichera dès que l\'erreur ci-dessous sera corrigée.'; return; }
  versions[v] = source;
  const ancien = pdf;
  pdf = await pdfjs.getDocument({ data: new Uint8Array(r.pdf), isEvalSupported: false }).promise;
  await dessiner();
  ancien?.destroy();
  $('#pages').classList.remove('perime'); $('#vide').hidden = true;
  if (id === demande) etat(`${pdf.numPages} page${pdf.numPages > 1 ? 's' : ''}`);
}

async function dessiner() {
  if (!pdf) return;
  const id = ++rendu; const doc = pdf; const zone = $('#pages');
  const dpr = window.devicePixelRatio || 1;
  const lot = el('div', { className: 'lot' });
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const echelle = zoom ?? Math.max(0.3, (zone.clientWidth - 34) / base.width);
    const vue = page.getViewport({ scale: echelle * dpr });
    const c = el('canvas', { width: Math.floor(vue.width), height: Math.floor(vue.height) });
    c.style.width = `${vue.width / dpr}px`; c.style.height = `${vue.height / dpr}px`;
    await page.render({ canvasContext: c.getContext('2d'), viewport: vue }).promise;
    if (id !== rendu) return;
    lot.append(c);
  }
  // Remplacement en une fois : la position de lecture ne bouge pas pendant la frappe.
  const avant = zone.scrollHeight ? zone.scrollTop / zone.scrollHeight : 0; const haut = zone.scrollTop;
  const memeHauteur = zone.firstChild && zone.firstChild.dataset.zoom === String(zoom);
  lot.dataset.zoom = String(zoom);
  zone.replaceChildren(lot);
  zone.scrollTop = memeHauteur ? haut : avant * zone.scrollHeight;
}

function regler(z) {
  zoom = z; $('#niveau').textContent = z === null ? 'Ajusté' : `${Math.round(z * 75)} %`;
  dessiner();
}
const zoomActuel = () => { const c = $('#pages canvas'); return zoom ?? (c ? c.clientWidth / 595.28 : 1); };

function afficherOnglets(visibles) {
  $('#onglets').hidden = !visibles;
  for (const b of document.querySelectorAll('#onglets button')) b.setAttribute('aria-selected', String(b.dataset.variante === variante));
}
function changerVariante(v) {
  if (v === variante || $('#onglets').hidden) return;
  variante = v; afficherOnglets(true); compiler();
}

function effacerErreur() { if (marque !== null) { ed.removeLineClass(marque, 'background', 'ligne-erreur'); marque = null; } }

function afficherMessages(r) {
  effacerErreur();
  const liste = [...(r.erreur ? [{ ...r.erreur, erreur: true }] : []), ...(r.alertes || [])];
  $('#messages').replaceChildren(...liste.map((m) => {
    const p = el('p', {}, m.message);
    if (m.details) p.append(el('details', {}, el('summary', {}, 'Détails techniques'), el('pre', {}, m.details)));
    const d = el('div', { className: `message${m.erreur ? ' erreur' : ''}` }, p);
    if (m.ligne) d.append(el('button', { onclick: () => allerA(m.ligne) }, `Ligne ${m.ligne}`));
    return d;
  }));
  if (r.erreur?.ligne && r.erreur.ligne <= ed.lineCount()) marque = ed.addLineClass(r.erreur.ligne - 1, 'background', 'ligne-erreur');
}

function allerA(ligne) {
  const l = Math.min(ligne, ed.lineCount()) - 1;
  ed.setCursor({ line: l, ch: 0 }); ed.scrollIntoView({ line: l, ch: 0 }, 160); ed.focus();
}

// ---------------------------------------------------------------- Annonces

let finAnnonce = null;
function annoncer(texte, boutons = []) {
  const a = $('#annonce'); clearTimeout(finAnnonce);
  a.replaceChildren(el('span', {}, texte), ...boutons.map(([nom, f]) => el('button', { onclick: () => { a.hidden = true; f(); } }, nom)));
  a.hidden = false;
  finAnnonce = setTimeout(() => { a.hidden = true; }, boutons.length ? 12000 : 5000);
}

async function exporter(genre) {
  etat('Export…', true);
  const r = genre === 'pdf' ? await fichetex.exporterPdf(ed.getValue()) : await fichetex.exporterTex(ed.getValue());
  etat(pdf ? `${pdf.numPages} page${pdf.numPages > 1 ? 's' : ''}` : '');
  if (!r) return;
  if (r.erreur) { afficherMessages({ erreur: r.erreur }); annoncer('Export impossible : corrige d\'abord l\'erreur signalée sous l\'aperçu.'); return; }
  const [premier] = r.fichiers;
  annoncer(genre === 'pdf' ? (r.fichiers.length > 1 ? 'Énoncé et corrigé exportés' : 'PDF exporté') : 'Projet LaTeX exporté', [
    ...(genre === 'pdf' ? [['Ouvrir', () => r.fichiers.forEach((f) => fichetex.ouvrirPdf(f))]] : []),
    ['Voir le dossier', () => fichetex.montrer(premier)],
  ]);
}

// ---------------------------------------------------------------- Images et CSV

async function exigerFichier() {
  if (enregistre) return true;
  annoncer('Enregistre d\'abord le document : les images et les mesures sont rangées à côté.');
  return enregistrer();
}

/** LaTeX n'accepte que PNG, JPG et PDF : le reste est converti en PNG. */
async function enPng(nom, donnees) {
  const ext = nom.split('.').pop().toLowerCase();
  if (['png', 'jpg', 'jpeg', 'pdf'].includes(ext)) return [nom, donnees];
  const url = URL.createObjectURL(new Blob([donnees], { type: ext === 'svg' ? 'image/svg+xml' : `image/${ext}` }));
  try {
    const i = new Image(); i.src = url; await i.decode();
    const k = ext === 'svg' ? Math.max(1, 1600 / (i.naturalWidth || 800)) : 1;
    const c = el('canvas', { width: Math.round((i.naturalWidth || 800) * k), height: Math.round((i.naturalHeight || 600) * k) });
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    const b = await new Promise((ok) => { c.toBlob(ok, 'image/png'); });
    return [nom.replace(/\.[^.]+$/, '.png'), new Uint8Array(await b.arrayBuffer())];
  } catch { throw new Error(`Image illisible : « ${nom} »`); } finally { URL.revokeObjectURL(url); }
}

async function ajouterImage(nom, donnees) {
  if (!(await exigerFichier())) return;
  const [n, d] = await enPng(nom, donnees);
  insererBloc(`![¦](${await fichetex.importer(n, d, 'image')}){largeur=60%}`);
}

async function ajouterFichier(genre) {
  if (!(await exigerFichier())) return;
  const f = await fichetex.choisirFichier(genre);
  if (!f) return;
  if (genre === 'image') await ajouterImage(f.nom, f.donnees);
  else insererBloc(`\`\`\`courbe\nx: ¦\ny: \ncsv: ${await fichetex.importer(f.nom, f.donnees, 'csv')}\n\`\`\``);
}

const tenter = (f) => Promise.resolve().then(f).catch((e) => { etat(''); annoncer(e.message); });

ed.on('paste', (_cm, e) => {
  const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/'));
  // Word et Excel joignent une image au texte copié : dans ce cas, on garde le texte.
  if (!f || e.clipboardData.getData('text/plain').trim()) return;
  e.preventDefault();
  tenter(async () => ajouterImage(f.name === 'image.png' ? 'capture.png' : f.name, new Uint8Array(await f.arrayBuffer())));
});
ed.on('drop', (cm, e) => {
  const f = [...e.dataTransfer.files];
  if (!f.length) return;
  e.preventDefault();
  cm.setCursor(cm.coordsChar({ left: e.clientX, top: e.clientY }));
  tenter(async () => {
    for (const x of f) {
      const d = new Uint8Array(await x.arrayBuffer());
      if (/\.(png|jpe?g|pdf|webp|gif|bmp|svg)$/i.test(x.name)) await ajouterImage(x.name, d);
      else if (/\.csv$/i.test(x.name)) { if (await exigerFichier()) insererBloc(`\`\`\`courbe\nx: ¦\ny: \ncsv: ${await fichetex.importer(x.name, d, 'csv')}\n\`\`\``); } else annoncer(`Type de fichier non pris en charge : ${x.name}`);
    }
  });
});
// Un fichier lâché hors de l'éditeur ne doit pas remplacer la page.
for (const t of ['dragover', 'drop']) window.addEventListener(t, (e) => e.preventDefault());

// ---------------------------------------------------------------- Menus

let boutonMenu = null;
function fermerMenu() { $('#menu').hidden = true; boutonMenu?.classList.remove('ouvert'); boutonMenu?.setAttribute('aria-expanded', 'false'); boutonMenu = null; }

function dansFormule() {
  const c = ed.getCursor();
  return /ft-maths/.test(ed.getTokenTypeAt(c) || '') && /ft-maths/.test(ed.getTokenTypeAt({ line: c.line, ch: c.ch + 1 }) || '');
}

function ouvrirMenu(bouton) {
  const meme = boutonMenu === bouton; fermerMenu();
  if (meme) return;
  const m = $('#menu'); const nom = bouton.dataset.menu;
  m.classList.toggle('grille', nom === 'formules');
  m.replaceChildren(...MENUS[nom].map((i) => {
    if (!i) return el('hr');
    const b = el('button', { onclick: () => { fermerMenu(); tenter(() => choisir(i)); } });
    b.setAttribute('role', 'menuitem');
    const s = el('span', {}, i.nom);
    if (i.couleur) { const p = el('span', { className: 'pastille' }); p.style.background = i.couleur; s.prepend(p); }
    b.append(s); return b;
  }));
  m.hidden = false; boutonMenu = bouton; bouton.classList.add('ouvert'); bouton.setAttribute('aria-expanded', 'true');
  const r = bouton.getBoundingClientRect();
  m.style.left = `${Math.min(r.left, innerWidth - m.offsetWidth - 8)}px`; m.style.top = `${r.bottom + 5}px`;
  m.querySelector('button').focus({ focusVisible: false });
}

function choisir(i) {
  if (i.action === 'csv') return ajouterFichier('csv');
  if (i.maths !== undefined) return inserer(dansFormule() ? i.maths : `$${i.maths}$`, ed.getSelection());
  return insererBloc(i.bloc);
}

$('#menu').addEventListener('keydown', (e) => {
  const b = [...$('#menu').querySelectorAll('button')]; const k = b.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); b[(k + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length].focus(); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && boutonMenu) { const b = boutonMenu; fermerMenu(); b.focus(); } });
document.addEventListener('mousedown', (e) => { if (boutonMenu && !e.target.closest('#menu, [data-menu]')) fermerMenu(); });

async function tableau() {
  if (await dialogue('#dlg-tableau') !== 'ok') return;
  const f = $('#dlg-tableau form').elements;
  const c = Math.max(1, +f.colonnes.value || 3); const l = Math.max(1, +f.lignes.value || 3);
  const rang = (g) => `| ${Array.from({ length: c }, (_, i) => g(i)).join(' | ')} |`;
  insererBloc([rang((i) => (i ? `Colonne ${i + 1}` : '¦Colonne 1')), rang(() => '---'), ...Array.from({ length: l }, () => rang(() => '   '))].join('\n'));
}

function remplirAide() {
  $('#aide').replaceChildren(...AIDE.flatMap(([titre, lignes]) => [
    el('h3', {}, titre),
    el('table', {}, ...lignes.map(([c, t]) => el('tr', {}, el('td', {}, el('code', {}, c)), el('td', {}, t)))),
  ]));
}

// ---------------------------------------------------------------- Commandes

const COMMANDES = {
  nouveau, ouvrir, enregistrer: () => enregistrer(), 'enregistrer-sous': () => enregistrer(true), reglages: ouvrirReglages,
  'exporter-pdf': () => exporter('pdf'), 'exporter-tex': () => exporter('tex'), compiler, basculer: () => changerVariante(variante === 'enonce' ? 'corrige' : 'enonce'),
  annuler: () => ed.undo(), retablir: () => ed.redo(), rechercher: () => ed.execCommand('findPersistent'), remplacer: () => ed.execCommand('replace'),
  aide: () => dialogue('#dlg-aide'),
  titre1: () => prefixer(() => '# ', /^#*\s*/), titre2: () => prefixer(() => '## ', /^#*\s*/),
  liste: () => prefixer(() => '- ', /^([-*+]\s+|\d+\.\s+)?/), 'liste-num': () => prefixer((i) => `${i + 1}. `, /^([-*+]\s+|\d+\.\s+)?/),
  gras: () => entourer('**'), italique: () => entourer('*'), motcle: () => entourer('=='),
  exercice: () => insererBloc('::: exercice ¦\n\n\n::: solution\n\n:::\n:::'),
  image: () => ajouterFichier('image'), tableau,
  'zoom-plus': () => regler(Math.min(5, zoomActuel() * 1.2)), 'zoom-moins': () => regler(Math.max(0.3, zoomActuel() / 1.2)), 'zoom-ajuste': () => regler(null),
  async fermer() { if (await peutQuitter()) fichetex.fermer(); },
};
function executer(nom) {
  // Pas de commande derrière une fenêtre de dialogue, sauf la fermeture.
  const d = document.querySelector('dialog[open]');
  if (d) { if (nom !== 'fermer') return; d.close(); }
  fermerMenu(); tenter(COMMANDES[nom]);
}

fichetex.surCommande(executer);
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cmd) executer(b.dataset.cmd);
  else if (b.dataset.menu) ouvrirMenu(b);
  else if (b.dataset.variante) changerVariante(b.dataset.variante);
});
// Les boutons de la barre ne volent pas la sélection de l'éditeur.
$('.barre').addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });

const sep = $('#separateur');
sep.addEventListener('pointerdown', (e) => {
  sep.setPointerCapture(e.pointerId);
  const bouger = (m) => { $('#gauche').style.width = `${Math.min(innerWidth - 305, Math.max(300, m.clientX))}px`; };
  sep.addEventListener('pointermove', bouger);
  sep.addEventListener('pointerup', () => { sep.removeEventListener('pointermove', bouger); ed.refresh(); }, { once: true });
});
sep.addEventListener('dblclick', () => { $('#gauche').style.width = '50%'; ed.refresh(); });

let largeur = 0; let minuterieTaille = null;
new ResizeObserver(() => {
  const l = $('#pages').clientWidth;
  if (zoom !== null || Math.abs(l - largeur) < 3) return;
  largeur = l; clearTimeout(minuterieTaille); minuterieTaille = setTimeout(dessiner, 150);
}).observe($('#pages'));

// ---------------------------------------------------------------- Démarrage

remplirAide();
const depart = await fichetex.demarrage();
reglages = depart.reglages; enregistre = !!depart.chemin;
if (depart.brouillon !== undefined) {
  charger(depart.brouillon, { sale: true });
  annoncer('Ton travail non enregistré a été récupéré.');
} else charger(MODELES.demo({ auteur: reglages.auteur || '', classe: reglages.classe || '', date: aujourdhui() }));
ed.focus();
window.ft = { ed, executer, choisir, pret: () => pdf && !$('#etat').classList.contains('actif') }; // utilisé par les tests
