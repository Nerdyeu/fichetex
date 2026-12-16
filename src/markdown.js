'use strict';
// Analyse Markdown : markdown-it + formules, encadrés « ::: » et ==mots-clés==.

const MarkdownIt = require('markdown-it');

class ErreurDocument extends Error {
  constructor(message, ligne) { super(message); this.ligne = ligne; }
}

const sansAccent = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const lireLigne = (state, n) => state.src.slice(state.bMarks[n] + state.tShift[n], state.eMarks[n]);

/** $formule$ ou $$formule$$ dans une phrase. */
function regleMathsLigne(state, silent) {
  const { src, pos, posMax } = state;
  if (src[pos] !== '$') return false;
  const double = src[pos + 1] === '$';
  const debut = pos + (double ? 2 : 1);
  // « 10 $ » : un dollar suivi d'un espace n'ouvre pas de formule.
  if (!double && (debut >= posMax || /\s/.test(src[debut]))) return false;
  let fin = debut;
  for (;;) {
    fin = src.indexOf(double ? '$$' : '$', fin);
    if (fin < 0 || fin >= posMax) return false;
    let antislash = 0;
    for (let k = fin - 1; k >= debut && src[k] === '\\'; k--) antislash++;
    if (antislash % 2) { fin++; continue; }
    if (!double && (/\s/.test(src[fin - 1]) || /\d/.test(src[fin + 1] || ''))) { fin++; continue; }
    break;
  }
  const contenu = src.slice(debut, fin);
  if (!contenu.trim()) return false;
  if (!silent) {
    const t = state.push(double ? 'maths_bloc' : 'maths', 'math', 0);
    t.content = contenu; t.info = '';
  }
  state.pos = fin + (double ? 2 : 1);
  return true;
}

/** Bloc $$ … $$, avec étiquette facultative {#eq:nom}. */
function regleMathsBloc(state, debut, finMax, silent) {
  if (state.sCount[debut] - state.blkIndent >= 4 || !lireLigne(state, debut).startsWith('$$')) return false;
  const FIN = /^([\s\S]*?)\$\$\s*(\{#[\w:-]+\})?\s*$/;
  const contenu = []; let info = ''; let n = debut; let trouve = false;
  let l = lireLigne(state, debut).slice(2);
  for (;;) {
    const m = FIN.exec(l);
    if (m) { contenu.push(m[1]); info = m[2] || ''; trouve = true; break; }
    if (l.includes('$$')) return false; // du texte suit : c'est une formule dans un paragraphe
    contenu.push(l);
    if (++n >= finMax || state.sCount[n] < state.blkIndent) break;
    l = lireLigne(state, n);
  }
  if (!trouve) throw new ErreurDocument('Formule commencée par $$ mais jamais refermée par $$', debut);
  if (silent) return true;
  const t = state.push('maths_bloc', 'math', 0);
  t.block = true; t.content = contenu.join('\n'); t.info = info; t.map = [debut, n + 1];
  state.line = n + 1;
  return true;
}

/** ::: nom Titre … ::: (imbricable). */
function regleEncadre(state, debut, finMax, silent) {
  if (state.sCount[debut] - state.blkIndent >= 4) return false;
  const m = /^:::+\s*([^\s:].*)$/.exec(lireLigne(state, debut));
  if (!m) return false;
  if (silent) return true;
  let profondeur = 1; let cloture = null; let n = debut;
  while (++n < finMax) {
    const l = lireLigne(state, n);
    if (cloture) {
      if (l.startsWith(cloture) && !l.replace(new RegExp(`^\\${cloture[0]}+`), '').trim()) cloture = null;
      continue;
    }
    const f = /^(`{3,}|~{3,})/.exec(l);
    if (f) { cloture = f[1]; continue; }
    if (/^:::+\s*$/.test(l)) { if (--profondeur === 0) break; } else if (/^:::+\s*[^\s:]/.test(l)) profondeur++;
  }
  const [, nom, titre] = /^(\S+)\s*(.*)$/.exec(m[1].trim());
  if (profondeur > 0) {
    throw new ErreurDocument(`Encadré « ::: ${nom} » jamais refermé : ajoute une ligne « ::: » à la fin`, debut);
  }
  const ouvre = state.push('encadre_open', 'div', 1);
  ouvre.block = true; ouvre.map = [debut, n];
  ouvre.meta = { nom: sansAccent(nom), nomBrut: nom, titre: titre.trim() };
  const avant = { parent: state.parentType, max: state.lineMax };
  state.parentType = 'encadre'; state.lineMax = n;
  state.md.block.tokenize(state, debut + 1, n);
  state.parentType = avant.parent; state.lineMax = avant.max;
  state.push('encadre_close', 'div', -1).block = true;
  state.line = n + 1;
  return true;
}

/** ==mot-clé== */
function regleMotCle(state, silent) {
  const { src, pos, posMax } = state;
  if (src[pos] !== '=' || src[pos + 1] !== '=' || /[\s=]/.test(src[pos + 2] || ' ')) return false;
  const fin = src.indexOf('==', pos + 2);
  if (fin < 0 || fin + 2 > posMax || /\s/.test(src[fin - 1])) return false;
  if (!silent) {
    state.push('motcle_open', 'mark', 1);
    state.pos = pos + 2; state.posMax = fin;
    state.md.inline.tokenize(state);
    state.posMax = posMax;
    state.push('motcle_close', 'mark', -1);
  }
  state.pos = fin + 2;
  return true;
}

const md = new MarkdownIt({ html: false, linkify: false, typographer: false });
const alt = { alt: ['paragraph', 'blockquote', 'list'] };
md.inline.ruler.before('escape', 'maths', regleMathsLigne);
md.inline.ruler.before('emphasis', 'motcle', regleMotCle);
md.block.ruler.before('fence', 'maths_bloc', regleMathsBloc, alt);
md.block.ruler.before('fence', 'encadre', regleEncadre, alt);

module.exports = { md, sansAccent, ErreurDocument };
