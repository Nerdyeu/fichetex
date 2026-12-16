'use strict';
// Markdown -> dossier de travail -> Tectonic -> PDF.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { convertir, ligneMarkdown, ErreurDocument } = require('./convertisseur');

class Annulation extends Error {}

// Messages LaTeX fréquents -> explication en français.
const TRADUCTIONS = [
  [/Undefined control sequence/i, 'Commande LaTeX inconnue (faute de frappe après un « \\ » ?)'],
  [/Missing \$ inserted|allowed only in math mode/i, 'Symbole de maths utilisé hors d\'une formule, ou formule mal fermée : vérifie les $'],
  [/Missing [{}] inserted|Extra [}]|Too many [}]|Runaway argument|Argument of .* has an extra/i, 'Accolade { ou } manquante ou en trop'],
  [/Missing \\(left|right)|Extra \\(left|right)/i, '\\left et \\right doivent aller par paires'],
  [/Double (super|sub)script/i, 'Deux exposants ou deux indices à la suite : ajoute des accolades, par exemple {x^2}^3'],
  [/Misplaced alignment tab|Extra alignment tab/i, '« & » mal placé ou en trop dans un tableau ou une matrice'],
  [/Environment (\S+) undefined/i, 'Environnement LaTeX inconnu'],
  [/\\begin\{([^}]*)\}.*ended by \\end\{([^}]*)\}/i, 'Un \\begin{…} et son \\end{…} ne correspondent pas'],
  [/Package (tikz|pgf|circuitikz|pgfkeys|pgfplots)[^:]*Error:?\s*(.*)/i, 'Erreur dans le schéma'],
  [/Dimension too large/i, 'Valeurs trop grandes pour être tracées : réduis le domaine'],
  [/File `([^']+)' not found/i, 'Fichier ou package LaTeX introuvable'],
];

const RESEAU = /failed to (connect|lookup|fetch|download|get)|error sending request|dns error|could not (connect|resolve)|network|timed? ?out/i;

function expliquer(message) {
  const t = TRADUCTIONS.find(([re]) => re.test(message));
  return t ? `${t[1]} — ${message}` : message;
}

class Compilateur {
  /**
   * @param {{tectonic, travail, cacheLivre, cache}} options
   * cacheLivre : composants LaTeX fournis avec l'appli (lecture seule) ; cache : leur copie, que Tectonic complète au besoin.
   */
  constructor({ tectonic, travail, cacheLivre, cache }) {
    this.tectonic = tectonic; this.travail = travail; this.dossierCache = cache;
    this.cachePret = this.preparerCache(cacheLivre, cache);
    this.processus = {}; // une compilation à la fois par variante
    this.cache = {};
  }

  async preparerCache(source, cible) {
    if (!fs.existsSync(source) || fs.existsSync(cible)) return;
    // Copie puis renommage : une copie interrompue n'est jamais prise pour un cache complet.
    const tmp = `${cible}-copie`;
    try {
      await fs.promises.rm(tmp, { recursive: true, force: true });
      await fs.promises.cp(source, tmp, { recursive: true });
      await fs.promises.rename(tmp, cible);
    } catch (e) { console.error('Cache LaTeX non copié, téléchargement au besoin :', e.message); }
  }

  annuler(variante) {
    const p = this.processus[variante];
    if (p) { p.annule = true; p.kill(); }
  }

  /**
   * @returns {Promise<{ok, pdf?, aDesSolutions?, alertes, erreur?: {message, ligne}}>}
   */
  async compiler({ source, dossier, corrige, surProgres = () => {} }) {
    const variante = corrige ? 'corrige' : 'enonce';
    await this.cachePret;
    this.annuler(variante);
    let r;
    try { r = convertir(source, { corrige, dossier }); } catch (e) {
      if (e instanceof ErreurDocument) return { ok: false, alertes: [], erreur: { message: e.message, ligne: e.ligne } };
      throw e;
    }
    const base = { aDesSolutions: r.aDesSolutions, alertes: r.alertes };

    const h = crypto.createHash('sha1').update(r.tex);
    for (const i of r.images) { const s = fs.statSync(i.source); h.update(`${i.source}|${s.size}|${s.mtimeMs}`); }
    const empreinte = h.digest('hex');
    if (this.cache[variante]?.empreinte === empreinte) return { ...base, ...this.cache[variante].resultat };

    // Un dossier neuf par compilation : un processus annulé peut encore tenir l'ancien.
    const racine = path.join(this.travail, variante);
    fs.mkdirSync(racine, { recursive: true });
    const rep = fs.mkdtempSync(path.join(racine, 'c-'));
    fs.writeFileSync(path.join(rep, 'document.tex'), r.tex);
    for (const i of r.images) fs.copyFileSync(i.source, path.join(rep, i.nom));

    const { code, sortie } = await this.lancer(variante, rep, surProgres);
    const alertes = [...r.alertes, ...this.lireAlertes(sortie)];
    const fichier = path.join(rep, 'document.pdf');
    let resultat;
    if (code === 0 && fs.existsSync(fichier)) {
      resultat = { ok: true, pdf: fs.readFileSync(fichier), alertes };
      this.cache[variante] = { empreinte, resultat };
    } else resultat = { ok: false, alertes, erreur: this.lireErreur(sortie, r.tex) };
    this.nettoyer(racine);
    return { ...base, ...resultat };
  }

  lancer(variante, rep, surProgres) {
    return new Promise((resoudre, rejeter) => {
      const p = spawn(this.tectonic, ['--untrusted', '--color', 'never', 'document.tex'], {
        cwd: rep, windowsHide: true, env: { ...process.env, TECTONIC_CACHE_DIR: this.dossierCache },
      });
      this.processus[variante] = p;
      let sortie = ''; let telecharges = 0;
      const lire = (d) => {
        const s = d.toString('utf8'); sortie += s;
        const n = (s.match(/downloading /g) || []).length;
        if (n) { telecharges += n; surProgres(telecharges); }
      };
      p.stdout.on('data', lire); p.stderr.on('data', lire);
      const fini = () => { if (this.processus[variante] === p) delete this.processus[variante]; };
      p.on('error', (e) => { fini(); rejeter(p.annule ? new Annulation() : new Error(`Impossible de lancer Tectonic : ${e.message}`)); });
      p.on('close', (code) => { fini(); if (p.annule) rejeter(new Annulation()); else resoudre({ code, sortie }); });
    });
  }

  lireErreur(sortie, tex) {
    const lignes = sortie.split(/\r?\n/);
    const m = lignes.map((l) => /^error: document\.tex:(\d+):\s*(.*)$/.exec(l)).find(Boolean);
    if (m) {
      const suite = lignes[lignes.indexOf(m[0]) + 1] || '';
      const brut = m[2] || (/^(error|warning|note|caused)/.test(suite) ? '' : suite);
      return { message: expliquer(brut || 'Erreur LaTeX'), ligne: ligneMarkdown(tex, +m[1]), details: sortie.slice(-4000) };
    }
    if (RESEAU.test(sortie)) {
      return { message: 'Pas de connexion Internet : elle est nécessaire la première fois, pour télécharger les composants LaTeX.', ligne: null, details: sortie.slice(-4000) };
    }
    const e = lignes.filter((l) => /^error:|^caused by:/i.test(l)).map((l) => l.replace(/^error:\s*/, ''));
    return { message: expliquer(e[0] || 'La compilation a échoué sans message précis'), ligne: null, details: sortie.slice(-4000) };
  }

  lireAlertes(sortie) {
    const manquants = new Set();
    for (const m of sortie.matchAll(/There is no (\S+) (?:\("|\(U\+)([0-9A-F]+)\)/g)) {
      const c = parseInt(m[2], 16);
      if (c > 32) manquants.add(String.fromCodePoint(c));
    }
    return manquants.size ? [{ message: `Caractères absents de la police, donc invisibles dans le PDF : ${[...manquants].join(' ')}` }] : [];
  }

  /** Ne garde que les deux derniers dossiers de travail. */
  nettoyer(racine) {
    const reps = fs.readdirSync(racine).map((n) => path.join(racine, n))
      .map((p) => ({ p, t: fs.statSync(p).mtimeMs })).sort((a, b) => b.t - a.t);
    for (const { p } of reps.slice(2)) { try { fs.rmSync(p, { recursive: true, force: true }); } catch { /* encore utilisé */ } }
  }
}

module.exports = { Compilateur, Annulation };
