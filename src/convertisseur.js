'use strict';
// Markdown -> LaTeX. Aucune dépendance à Electron : testable avec node.

const fs = require('fs');
const path = require('path');
const hljs = require('highlight.js');
const { md, sansAccent, ErreurDocument } = require('./markdown');
const { courbe } = require('./courbe');
const { echapper, echapperCode, nettoyerMaths, preambule, COULEURS, ENCADRES } = require('./latex');

const OUI = /^(oui|yes|true|1|vrai)$/i;

// ---------------------------------------------------------------- En-tête

const CLES = {
  titre: 'titre', title: 'titre', 'sous-titre': 'sousTitre', soustitre: 'sousTitre', matiere: 'matiere',
  auteur: 'auteur', nom: 'auteur', classe: 'classe', date: 'date', type: 'type', couleur: 'couleur',
  sommaire: 'sommaire', colonnes: 'colonnes', numerotation: 'numerotation',
};

function lireEntete(source) {
  const texte = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const brut = {}; const alertes = [];
  let corps = texte; let decalage = 0;
  const lignes = texte.split('\n');
  const fin = lignes[0].trim() === '---' ? lignes.findIndex((l, i) => i > 0 && l.trim() === '---') : -1;
  const entete = fin > 0 ? lignes.slice(1, fin) : [];
  if (fin > 0 && entete.every((l) => !l.trim() || /^\s*#/.test(l) || /^[^:]+:/.test(l))) {
    entete.forEach((l, i) => {
      const k = l.indexOf(':');
      if (k < 0 || /^\s*#/.test(l)) return;
      const cle = CLES[sansAccent(l.slice(0, k))];
      if (cle) brut[cle] = l.slice(k + 1).trim().replace(/^(["'])(.*)\1$/, '$2');
      else alertes.push({ message: `Réglage d'en-tête inconnu : « ${l.slice(0, k).trim()} »`, ligne: i + 2 });
    });
    corps = lignes.slice(fin + 1).join('\n');
    decalage = fin + 1;
  }
  const t = sansAccent(brut.type || '');
  const type = t.startsWith('fiche') ? 'fiche' : /^(exo|exercice|td)/.test(t) ? 'exercices' : 'cours';
  const c = sansAccent(brut.couleur || 'bleu');
  const hex = /^#?([0-9a-f]{6})$/.exec(c);
  if (!hex && !COULEURS[c]) {
    alertes.push({ message: `Couleur « ${brut.couleur} » inconnue, bleu utilisé. Choix : ${Object.keys(COULEURS).join(', ')} ou un code #RRGGBB` });
  }
  const meta = {
    titre: '', sousTitre: '', matiere: '', auteur: '', classe: '', date: '', ...brut, type,
    sommaire: OUI.test(brut.sommaire || ''),
    colonnes: (brut.colonnes || '').trim() === '2' ? 2 : 1,
    numerotation: brut.numerotation ? OUI.test(brut.numerotation) : type === 'cours',
    couleurHex: hex ? hex[1].toUpperCase() : COULEURS[c] || COULEURS.bleu,
  };
  return { meta, corps, decalage, alertes };
}

// ---------------------------------------------------------------- Formules

const ENV_AUTONOMES = /^\\begin\{(align|equation|gather|multline|eqnarray|flalign|alignat)\*?\}/;

function formuleBloc(contenu, info) {
  // Une ligne vide est interdite dans une formule LaTeX.
  const tex = nettoyerMaths(contenu).split('\n').filter((l) => l.trim()).join('\n').trim();
  if (ENV_AUTONOMES.test(tex)) return tex;
  const aligner = !/\\begin\{/.test(tex) && /(^|[^\\])&|\\\\/.test(tex);
  const interieur = aligner ? `\\begin{aligned}\n${tex}\n\\end{aligned}` : tex;
  const etiquette = /#([\w:-]+)/.exec(info || '');
  return etiquette
    ? `\\begin{equation}\\label{${etiquette[1]}}\n${interieur}\n\\end{equation}`
    : `\\[\n${interieur}\n\\]`;
}

// ---------------------------------------------------------------- Code coloré

const STYLES_CODE = [
  [/comment|quote/, 'cdcom'],
  [/string|regexp|char/, 'cdchaine'],
  [/keyword|literal|built_in|type|selector-tag|meta/, 'cdmot'],
  [/number|symbol/, 'cdnombre'],
  [/title|function|class|name|attr|section|property/, 'cdnom'],
];

const ENTITES = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'", '&amp;': '&' };

function colorer(code, langue) {
  if (!langue || !hljs.getLanguage(langue)) return echapperCode(code);
  const html = hljs.highlight(code, { language: langue, ignoreIllegals: true }).value;
  const pile = []; let out = '';
  for (const m of html.matchAll(/<span class="([^"]*)">|<\/span>|([^<]+)/g)) {
    if (m[1] !== undefined) {
      const s = STYLES_CODE.find(([re]) => re.test(m[1]));
      pile.push(s ? s[1] : null);
    } else if (m[0] === '</span>') pile.pop();
    else {
      const couleur = [...pile].reverse().find(Boolean);
      const texte = m[2].replace(/&(lt|gt|quot|#x27|amp);/g, (e) => ENTITES[e]);
      // Une couleur ne peut pas enjamber une fin de ligne dans Verbatim.
      out += texte.split('\n')
        .map((s) => (s && couleur ? `\\textcolor{${couleur}}{${echapperCode(s)}}` : echapperCode(s))).join('\n');
    }
  }
  return out;
}

// ---------------------------------------------------------------- Rendu

const nb = (v) => String(Number(v.toPrecision(6)));
const cassable = (s) => s.replace(/(\\_|[/.,(=])/g, '$1\\allowbreak{}');
const urlTex = (u) => u.replace(/[\\{}]/g, encodeURIComponent).replace(/([%#&])/g, '\\$1');

/** Markdown en ligne -> LaTeX (titres d'encadrés, légendes…). */
function texteLigne(source) {
  return new Rendu({ trouver: () => null }, 0).enLigne(md.parseInline(source, {})[0].children);
}

class Rendu {
  constructor(ctx, decalage) {
    this.ctx = ctx; this.decalage = decalage;
    this.besoins = {}; this.images = []; this.liens = [];
    this.exercices = 0; this.solutions = 0; this.ligne = 0;
  }

  erreur(msg, l = this.ligne) { return new ErreurDocument(msg, l); }

  enLigne(jetons) {
    let out = '';
    jetons.forEach((t, i) => {
      switch (t.type) {
        case 'softbreak': out += '\n'; break;
        case 'hardbreak': out += '\\newline\n'; break;
        case 'strong_open': out += '\\textbf{'; break;
        case 'em_open': out += '\\emph{'; break;
        case 's_open': out += '\\sout{'; break;
        case 'motcle_open': out += '\\motcle{'; break;
        case 'strong_close': case 'em_close': case 's_close': case 'motcle_close': out += '}'; break;
        case 'code_inline': out += `\\codeligne{${cassable(echapper(t.content))}}`; break;
        case 'maths': out += `$${nettoyerMaths(t.content).replace(/\n\s*/g, ' ')}$`; break;
        case 'maths_bloc': out += `\n${formuleBloc(t.content, t.info)}\n`; break;
        case 'link_open': {
          // [](#eq:nom) : renvoi vers une équation étiquetée.
          const ref = /^#([\w:-]+)$/.exec(t.attrGet('href'));
          this.liens.push(ref);
          out += ref ? `\\hyperref[${ref[1]}]{` : `\\href{${urlTex(t.attrGet('href'))}}{\\textcolor{accent}{`;
          if (ref && jetons[i + 1].type === 'link_close') out += `(\\ref*{${ref[1]}})`;
          break;
        }
        case 'link_close': out += this.liens.pop() ? '}' : '}}'; break;
        case 'image': out += this.image(t, ''); break;
        default: out += echapper(t.content || '');
      }
    });
    return out;
  }

  image(t, attributs) {
    let src = t.attrGet('src');
    try { src = decodeURIComponent(src); } catch { /* nom contenant un « % » littéral */ }
    if (/^(https?|data):/i.test(src)) {
      throw this.erreur(`Image en ligne non prise en charge : « ${src.slice(0, 60)} ». Télécharge-la, puis utilise le bouton Image`);
    }
    const fichier = this.ctx.trouver(src);
    if (!fichier) throw this.erreur(`Image introuvable : « ${src} »`);
    const ext = path.extname(fichier).toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.pdf'].includes(ext)) {
      throw this.erreur(`Format d'image non pris en charge : « ${ext} » (formats acceptés : PNG, JPG, PDF)`);
    }
    let im = this.images.find((x) => x.source === fichier);
    if (!im) { im = { source: fichier, nom: `image${this.images.length + 1}${ext}` }; this.images.push(im); }
    const l = /largeur\s*=\s*(\d+(?:[.,]\d+)?)\s*(%|cm|mm)/i.exec(attributs);
    let taille = 'max width=0.85\\linewidth,max height=0.45\\textheight';
    if (l) {
      const v = parseFloat(l[1].replace(',', '.'));
      taille = l[2] === '%' ? `width=${nb(Math.min(v, 100) / 100)}\\linewidth` : `width=${v}${l[2]},max width=\\linewidth`;
    }
    return `\\includegraphics[${taille}]{${im.nom}}`;
  }

  paragraphe(inline) {
    if (/^\\(newpage|pagebreak|clearpage)$/.test(inline.content.trim())) return '\\clearpage';
    const [premier, ...suite] = inline.children;
    const attributs = suite.map((t) => t.content).join('');
    // Image seule sur sa ligne, avec réglage facultatif {largeur=50%} : figure centrée.
    if (premier && premier.type === 'image' && suite.every((t) => t.type.startsWith('text')) && /^(\s*\{[^}]*\})?\s*$/.test(attributs)) {
      const legende = this.enLigne(premier.children || []);
      return `\\begin{center}\n${this.image(premier, attributs)}${legende ? `\n\\captionof{figure}{${legende}}` : ''}\n\\end{center}`;
    }
    return this.enLigne(inline.children);
  }

  bloc(t) {
    const [langue = '', ...reste] = t.info.trim().split(/\s+/);
    const legende = reste.join(' '); const l = this.ligne; const nom = sansAccent(langue);
    const contenu = t.content.replace(/\n$/, '');
    // %%V : repère de ligne pour relier une erreur LaTeX à la ligne Markdown.
    const figure = (env, autonome) => {
      const corps = autonome ? `%%V${l + 2}\n${contenu}` : `%%V${l + 1}\n\\begin{${env}}%\n${contenu}\n\\end{${env}}`;
      return `\\begin{center}\n${corps}${legende ? `\n\\par\\smallskip\\captionof{figure}{${texteLigne(legende)}}` : ''}\n\\end{center}`;
    };
    if (nom === 'courbe' || nom === 'graphique') {
      this.besoins.courbe = true;
      return courbe(t.content, l, this.ctx.trouver, texteLigne);
    }
    if (nom === 'tikz' || nom === 'schema') {
      if (/\\begin\{\w*axis\}/.test(contenu)) this.besoins.courbe = true;
      return figure('tikzpicture', /\\begin\{tikzpicture\}/.test(contenu));
    }
    if (nom === 'circuit') {
      this.besoins.circuit = true;
      return figure('circuitikz', /\\begin\{(circuitikz|tikzpicture)\}/.test(contenu));
    }
    if (nom === 'latex' || nom === 'tex') return `%%V${l + 2}\n${contenu}`;
    const titre = legende ? `{\\small\\bfseries\\color{ftgris}${texteLigne(legende)}}\\par\n` : '';
    return `\\begin{ftcode}\n${titre}\\begin{Verbatim}[commandchars=\\\\\\{\\},fontsize=\\small,breaklines=true,breakanywhere=true,breaksymbolleft={}]
${colorer(contenu.replace(/\t/g, '    '), langue)}\n\\end{Verbatim}\n\\end{ftcode}`;
  }

  tableau(jetons, i, fin) {
    const lignes = []; const align = [];
    for (let j = i + 1; j < fin; j++) {
      const t = jetons[j];
      if (t.type === 'tr_open') lignes.push([]);
      else if (t.type === 'th_open') {
        const s = t.attrGet('style') || '';
        align.push(s.includes('right') ? 'r' : s.includes('center') ? 'c' : 'l');
      } else if (t.type === 'inline') lignes.at(-1).push({ tex: this.enLigne(t.children), n: t.content.length });
    }
    const largeurs = align.map((_, c) => Math.max(...lignes.map((r) => (r[c] ? r[c].n : 0))));
    const total = largeurs.reduce((a, b) => a + b, 0);
    const large = total > (this.ctx.etroit ? 38 : 75);
    const ALIGNE = { l: '\\raggedright', c: '\\centering', r: '\\raggedleft' };
    const cols = align.map((a, c) => (large && largeurs[c] >= (total / align.length) * 0.6
      ? `>{${ALIGNE[a]}\\arraybackslash}X` : a)).join('');
    const rang = (r, gras) => `${r.map((c) => (gras && c.tex ? `\\textcolor{accent!80!black}{\\textbf{${c.tex}}}` : c.tex)).join(' & ')} \\\\`;
    const corps = `\\toprule\n\\rowcolor{accent!10!white}${rang(lignes[0], true)}\n\\midrule\n${lignes.slice(1).map((r) => rang(r, false)).join('\n')}\n\\bottomrule`;
    const env = large ? ['tabularx', '{\\linewidth}'] : ['tabular', ''];
    return `\\begin{center}\n\\begin{${env[0]}}${env[1]}{${cols}}\n${corps}\n\\end{${env[0]}}\n\\end{center}`;
  }

  liste(t, jetons, i, fin) {
    const puces = t.type === 'bullet_list_open';
    const debut = t.attrGet('start');
    const items = [];
    for (let k = i + 1; k < fin;) {
      const g = this.fermeture(jetons, k);
      let contenu = this.blocs(jetons, k + 1, g); let puce = '';
      const c = /^(%%L\d+\n)\[([ xX])\]\s+/.exec(contenu);
      if (c && puces) {
        puce = c[2] === ' ' ? '[$\\square$]' : '[$\\boxtimes$]';
        contenu = c[1] + contenu.slice(c[0].length);
      }
      // {} : un élément qui commence par « [ » ne doit pas être pris pour une option.
      items.push(`\\item${puce}{}%\n${contenu}`);
      k = g + 1;
    }
    const env = puces ? 'itemize' : 'enumerate';
    return `\\begin{${env}}${debut ? `[start=${debut}]` : ''}\n${items.join('\n')}\n\\end{${env}}`;
  }

  fermeture(jetons, i) {
    let n = 0;
    for (let j = i; j < jetons.length; j++) { n += jetons[j].nesting; if (n === 0) return j; }
    return jetons.length;
  }

  /** Rend les jetons [i ; fin[ ; les blocs sont séparés par une ligne vide. */
  blocs(jetons, i, fin) {
    const out = [];
    while (i < fin) {
      const t = jetons[i];
      if (t.map) this.ligne = t.map[0] + this.decalage;
      const repere = `%%L${this.ligne + 1}\n`;
      const f = this.fermeture(jetons, i);
      let tex = '';
      switch (t.type) {
        case 'heading_open': {
          const cmd = ['section', 'subsection', 'subsubsection', 'paragraph', 'paragraph', 'paragraph'][+t.tag[1] - 1];
          tex = `\\${cmd}{${this.enLigne(jetons[i + 1].children)}}`; break;
        }
        case 'paragraph_open': tex = this.paragraphe(jetons[i + 1]); break;
        case 'bullet_list_open': case 'ordered_list_open': tex = this.liste(t, jetons, i, f); break;
        case 'blockquote_open': tex = `\\begin{ftcitation}\n${this.blocs(jetons, i + 1, f)}\n\\end{ftcitation}`; break;
        case 'encadre_open': tex = this.encadre(t, jetons, i, f); break;
        case 'fence': case 'code_block': tex = this.bloc(t); break;
        case 'maths_bloc': tex = formuleBloc(t.content, t.info); break;
        case 'table_open': tex = this.tableau(jetons, i, f); break;
        case 'hr': tex = '{\\color{ftgris!40!white}\\hrule height 0.6pt}\\vspace{4pt}'; break;
        default: tex = this.enLigne(t.children || []);
      }
      if (tex) out.push(repere + tex);
      i = f + 1;
    }
    return out.join('\n\n');
  }

  encadre(t, jetons, i, f) {
    const { nom, nomBrut, titre } = t.meta;
    const titreTex = titre ? texteLigne(titre) : ''; const suffixe = titreTex ? ` -- ${titreTex}` : '';
    const solution = nom === 'solution' || nom === 'corrige'; const exercice = nom === 'exercice' || nom === 'exo';
    const e = ENCADRES[nom];
    if (!solution && !exercice && !e) {
      throw this.erreur(`Encadré inconnu : « ${nomBrut} ». Choix : ${[...Object.keys(ENCADRES), 'exercice', 'solution'].join(', ')}`);
    }
    const numero = exercice ? ++this.exercices : 0;
    if (solution) this.solutions++;
    if (solution && !this.ctx.corrige) return '';
    const corps = this.blocs(jetons, i + 1, f) || '\\mbox{}';
    if (solution) return `\\begin{ftencadre}{ftvert}{${titreTex || 'Solution'}}\n${corps}\n\\end{ftencadre}`;
    if (exercice) return `\\begin{ftexercice}{Exercice ${numero}${suffixe}}\n${corps}\n\\end{ftexercice}`;
    return `\\begin{ftencadre}{${e.couleur}}{${e.titre}${suffixe}}\n${corps}\n\\end{ftencadre}`;
  }
}

function bandeau(meta, corrige) {
  const point = ' \\enspace\\textbullet\\enspace ';
  const infos = [meta.auteur, meta.classe, meta.date].filter(Boolean).map(echapper).join(point);
  const sur = [meta.matiere && echapper(meta.matiere), corrige && 'Corrigé'].filter(Boolean).join(point);
  if (!meta.titre && !infos && !sur) return '';
  const petit = meta.type === 'fiche'; const marge = petit ? '7pt' : '12pt';
  const lignes = [
    sur && `{\\small\\bfseries ${sur}}`,
    meta.titre && `{\\${petit ? 'Large' : 'huge'}\\bfseries\\raggedright ${texteLigne(meta.titre)}\\par}`,
    meta.sousTitre && `{\\large ${texteLigne(meta.sousTitre)}}`,
    infos && `{\\small ${infos}}`,
  ].filter(Boolean);
  return `\\begin{tcolorbox}[enhanced,colback=accent,colframe=accent,coltext=white,arc=4pt,boxrule=0pt,left=14pt,right=14pt,top=${marge},bottom=${marge},after skip=${petit ? '8pt' : '16pt'}]
${lignes.join('\\par\\vspace{3pt}\n')}
\\end{tcolorbox}`;
}

/**
 * @param {string} source  Markdown
 * @param {{corrige?: boolean, dossier?: string|null}} options
 */
function convertir(source, options = {}) {
  const { meta, corps, decalage, alertes } = lireEntete(source);
  const ctx = {
    corrige: !!options.corrige,
    etroit: meta.colonnes === 2,
    trouver: (nom) => {
      const p = path.isAbsolute(nom) ? nom : options.dossier ? path.join(options.dossier, nom) : null;
      return p && fs.statSync(p, { throwIfNoEntry: false })?.isFile() ? p : null;
    },
  };
  const rendu = new Rendu(ctx, decalage);
  let contenu; let jetons;
  try { jetons = md.parse(corps, {}); } catch (e) {
    if (e instanceof ErreurDocument) e.ligne += decalage + 1;
    throw e;
  }
  try { contenu = rendu.blocs(jetons, 0, jetons.length); } catch (e) {
    if (e instanceof ErreurDocument) e.ligne += 1;
    throw e;
  }
  const entete = bandeau(meta, ctx.corrige);
  const pied = [meta.matiere, meta.titre].filter(Boolean).map(texteLigne).concat(ctx.corrige ? ['Corrigé'] : []).join(' -- ');
  const tex = `${preambule(meta, rendu.besoins)}${meta.numerotation ? '' : '\\setcounter{secnumdepth}{0}\n'}\\hypersetup{pdftitle={${echapper(meta.titre || 'Document')}},pdfauthor={${echapper(meta.auteur)}}}
\\pagestyle{fancy}\\fancyhf{}\\renewcommand{\\headrulewidth}{0pt}
\\fancyfoot[L]{\\footnotesize\\color{ftgris}${pied}}
\\fancyfoot[R]{\\footnotesize\\color{ftgris}\\thepage\\,/\\,\\pageref*{LastPage}}
\\begin{document}
${meta.colonnes === 2 && entete ? `\\twocolumn[{%\n${entete}\n}]` : entete}
${meta.sommaire ? '{\\setlength{\\parskip}{2pt}\\tableofcontents}\n\\bigskip\n' : ''}
${contenu || '\\mbox{}'}
\\end{document}
`;
  return { tex, images: rendu.images, meta, aDesSolutions: rendu.solutions > 0, alertes };
}

/** Retrouve la ligne Markdown correspondant à une ligne du fichier .tex. */
function ligneMarkdown(tex, ligneTex) {
  const lignes = tex.split('\n');
  for (let i = Math.min(ligneTex, lignes.length) - 1; i >= 0; i--) {
    const m = /^%%([LV])(\d+)$/.exec(lignes[i]);
    if (m) return m[1] === 'L' ? +m[2] : +m[2] + Math.max(0, ligneTex - i - 2);
  }
  return null;
}

module.exports = { convertir, lireEntete, ligneMarkdown, ErreurDocument, ENCADRES, COULEURS };
