'use strict';
// Blocs ```courbe : fonctions, points ou CSV -> pgfplots.

const fs = require('fs');
const { compiler, echantillonner } = require('./expression');
const { sansAccent, ErreurDocument } = require('./markdown');

const nb = (v) => String(Number(v.toPrecision(8)));

function lireCsv(texte) {
  const lignes = texte.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lignes.length) return { noms: [], donnees: [] };
  const sep = ['\t', ';', ','].find((s) => lignes[0].includes(s)) || ',';
  const cellules = lignes.map((l) => l.split(sep).map((c) => c.trim().replace(/^"(.*)"$/, '$1')));
  const nombre = (c) => (c === '' || c === undefined ? NaN : Number(sep === ',' ? c : c.replace(',', '.')));
  const entete = cellules[0].some((c) => Number.isNaN(nombre(c)));
  return {
    noms: entete ? cellules[0] : cellules[0].map((_, i) => `Colonne ${i + 1}`),
    donnees: (entete ? cellules.slice(1) : cellules).map((r) => r.map(nombre)),
  };
}

const PALETTE = ['accent', 'ftorange', 'ftvert', 'ftviolet', 'ftrose', 'ftturquoise'];
const SERIES = { f: 'f', fonction: 'f', csv: 'csv', mesures: 'csv', points: 'points' };

/**
 * @param {string} contenu        texte du bloc
 * @param {number} ligne          ligne (base 0) de l'ouverture du bloc, pour les messages d'erreur
 * @param {(nom) => string|null} trouver   résout un nom de fichier
 * @param {(s) => string} texteLigne       Markdown en ligne -> LaTeX
 */
function courbe(contenu, ligne, trouver, texteLigne) {
  const erreur = (msg, l = ligne) => { throw new ErreurDocument(msg, l); };
  const lireNombre = (s, nom, l) => {
    let v;
    try { v = compiler(s)(NaN); } catch (e) { erreur(`${nom} : ${e.message}`, l); }
    if (!Number.isFinite(v)) erreur(`${nom} : « ${s} » n'est pas un nombre`, l);
    return v;
  };

  const o = {}; const series = [];
  contenu.replace(/\n$/, '').split('\n').forEach((brut, i) => {
    const l = ligne + 1 + i; const texte = brut.trim();
    if (!texte || texte.startsWith('#')) return;
    const k = texte.indexOf(':');
    if (k < 0) erreur(`Ligne de courbe non comprise : « ${texte} ». Format attendu : « f: 2x + 1 »`, l);
    const cle = sansAccent(texte.slice(0, k)); const val = texte.slice(k + 1).trim();
    if (Object.hasOwn(SERIES, cle)) {
      const m = /^(.*?)\s+\|\s+([^|]+)$/.exec(val); // « expression | légende »
      series.push({ genre: SERIES[cle], valeur: m ? m[1] : val, legende: m ? m[2] : '', l });
    } else if (['domaine', 'limites x', 'limites y'].includes(cle)) {
      const b = val.split(/\s*(?::|;|à)\s*/);
      if (b.length !== 2) erreur(`« ${cle} » attend deux valeurs, par exemple « ${cle}: -5 : 5 »`, l);
      o[cle] = b.map((s) => lireNombre(s, cle, l));
      if (o[cle][0] >= o[cle][1]) erreur(`« ${cle} » : la première valeur doit être plus petite que la seconde`, l);
    } else if (['titre', 'x', 'y', 'echelle'].includes(cle)) o[cle] = val;
    else erreur(`Réglage de courbe inconnu : « ${cle} ». Choix : f, csv, points, titre, x, y, domaine, limites x, limites y, echelle`, l);
  });
  if (!series.length) erreur('Cette courbe est vide : ajoute une ligne « f: … », « points: … » ou « csv: … »');

  const domaine = o.domaine || o['limites x'] || [-5, 5];
  const traces = []; let n = 0; let avecLegende = false;
  const ajouter = (morceaux, style, legende) => {
    const couleur = PALETTE[n++ % PALETTE.length];
    // Un \\addplot par morceau continu ; seul le premier porte la légende.
    morceaux.forEach((m, i) => {
      const points = m.map(([a, b]) => `(${nb(a)},${nb(b)})`).join(' ');
      const muet = i > 0 || !legende ? ',forget plot' : '';
      traces.push(`\\addplot[${couleur},${style}${muet}] coordinates {\n${points}\n};`);
      if (legende && i === 0) { avecLegende = true; traces.push(`\\addlegendentry{${texteLigne(legende)}}`); }
    });
  };

  for (const s of series) {
    if (s.genre === 'f') {
      let f;
      try { f = compiler(s.valeur); } catch (e) { erreur(e.message, s.l); }
      let morceaux = echantillonner(f, domaine[0], domaine[1]);
      if (o['limites y']) morceaux = morceaux.filter((m) => m.some(([, y]) => y >= o['limites y'][0] && y <= o['limites y'][1]));
      if (!morceaux.length) erreur(`« ${s.valeur} » n'a aucune valeur à tracer entre ${nb(domaine[0])} et ${nb(domaine[1])}`, s.l);
      ajouter(morceaux, 'line width=1.1pt,no marks', s.legende);
    } else if (s.genre === 'csv') {
      const fichier = trouver(s.valeur);
      if (!fichier) erreur(`Fichier CSV introuvable : « ${s.valeur} » (il doit être dans le dossier du document enregistré)`, s.l);
      const { noms, donnees } = lireCsv(fs.readFileSync(fichier, 'utf8'));
      const avant = traces.length;
      for (let c = 1; c < noms.length; c++) {
        const pts = donnees.map((r) => [r[0], r[c]]).filter((q) => q.every(Number.isFinite));
        const style = pts.length > 60 ? 'line width=1pt,no marks' : 'line width=1pt,mark=*,mark size=1.5pt';
        if (pts.length) ajouter([pts], style, noms.length === 2 ? s.legende : noms[c]);
      }
      if (traces.length === avant) erreur(`Aucune mesure exploitable dans « ${s.valeur} » (il faut au moins deux colonnes de nombres)`, s.l);
    } else {
      const pts = [...s.valeur.matchAll(/\(([^()]+)\)/g)].map((m) => {
        const sep = m[1].includes(';') ? ';' : ',';
        return m[1].split(sep).map((v) => Number(v.trim().replace(',', '.')));
      });
      if (!pts.length || pts.some((q) => q.length !== 2 || !q.every(Number.isFinite))) {
        erreur('Points non compris. Format attendu : « points: (0 ; 1,5) (1 ; 3) »', s.l);
      }
      ajouter([pts], 'line width=1pt,mark=*,mark size=1.8pt', s.legende);
    }
  }

  const ech = sansAccent(o.echelle || '');
  const env = /logxy|loglog/.test(ech) ? 'loglogaxis' : /logx/.test(ech) ? 'semilogxaxis' : /logy/.test(ech) ? 'semilogyaxis' : 'axis';
  const opts = [
    'width=0.86\\linewidth', 'height=0.5\\linewidth', 'grid=major', 'grid style={ftgris!18!white}',
    'axis line style={ftgris}', 'tick label style={font=\\small}', 'label style={font=\\small}',
    'scaled ticks=false', '/pgf/number format/use comma', '/pgf/number format/1000 sep={\\,}',
  ];
  if (avecLegende) opts.push(`legend style={at={(0.5,0)},yshift=${o.x ? '-3.6em' : '-2.2em'},anchor=north,legend columns=-1,column sep=6pt,font=\\small,draw=none,fill=none}`);
  if (env === 'axis') opts.push('axis lines=left', 'enlarge y limits=0.06');
  if (o.x) opts.push(`xlabel={${texteLigne(o.x)}}`);
  if (o.y) opts.push(`ylabel={${texteLigne(o.y)}}`);
  if (o.titre) opts.push(`title={${texteLigne(o.titre)}}`, 'title style={font=\\bfseries}');
  const lx = o['limites x'] || (series.every((s) => s.genre === 'f') ? domaine : null);
  if (lx) opts.push(`xmin=${nb(lx[0])}`, `xmax=${nb(lx[1])}`);
  if (o['limites y']) opts.push(`ymin=${nb(o['limites y'][0])}`, `ymax=${nb(o['limites y'][1])}`);
  return `\\begin{center}\n\\begin{tikzpicture}\n\\begin{${env}}[${opts.join(',\n')}]\n${traces.join('\n')}\n\\end{${env}}\n\\end{tikzpicture}\n\\end{center}`;
}

module.exports = { courbe, lireCsv };
