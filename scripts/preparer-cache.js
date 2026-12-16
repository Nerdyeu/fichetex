'use strict';
// Compile tous les modèles et menus, pour remplir vendor/cache avec les composants LaTeX livrés avec l'appli.
// --hors-ligne : vérifie que ce cache suffit, sans réseau et sans format précompilé (cas du Mac).
const fs = require('fs'); const os = require('os'); const path = require('path'); const vm = require('vm');
const { spawnSync } = require('child_process');
const { convertir } = require('../src/convertisseur');

const R = path.join(__dirname, '..'); const horsLigne = process.argv.includes('--hors-ligne');
const M = vm.runInNewContext(`${fs.readFileSync(path.join(R, 'src/renderer/modeles.js'), 'utf8')};({MODELES,MENUS})`);
const infos = { auteur: 'Test', classe: 'BTS 2', date: '1er janvier 2026' };
const docs = {};
for (const [n, f] of Object.entries(M.MODELES)) docs[`modele-${n}`] = f(infos);
for (const [n, l] of Object.entries(M.MENUS)) {
  docs[`menu-${n}`] = l.filter((i) => i && !i.action).map((i) => (i.maths !== undefined ? `$${i.maths.replace('¦', '1')}$` : i.bloc.replace('¦', n === 'formules' ? '1' : ' '))).join('\n\n');
}
docs.complet = fs.readFileSync(path.join(R, 'test/exemple-complet.md'), 'utf8');
for (const [type, colonnes] of [['fiche', 1], ['fiche', 2], ['exercices', 1], ['cours', 2]]) {
  docs[`complet-${type}-${colonnes}`] = docs.complet.replace('type: cours', `type: ${type}\ncolonnes: ${colonnes}`);
}
// Tailles, graisses et symboles que les exemples n'utilisent pas.
const tailles = ['tiny', 'scriptsize', 'footnotesize', 'small', 'normalsize', 'large', 'Large', 'LARGE', 'huge', 'Huge'];
const symboles = '\\mathcal{L} \\mathbb{K} \\mathfrak{g} \\mathbf{x} \\boldsymbol{\\alpha} \\mathsf{S} \\mathtt{t} \\mathit{it} \\sum \\prod \\oint \\iint \\bigcup \\hbar \\ell \\nabla \\partial \\leadsto \\because \\therefore \\widehat{ABC} \\overline{AB} \\underbrace{x}_{y} \\left\\{\\frac{\\frac{a}{b}}{\\sqrt[3]{c}}\\right\\} \\xrightarrow{f} \\lVert u \\rVert';
docs.polices = `# Titre $x$ *i* \`c\`\n\n## Sous **g** $\\alpha$\n\n### Sous-sous\n\n#### Para\n\n**gras** *ital* ***gras ital*** \`code\` **\`code gras\`** ==clé *i*==\n\n\`\`\`latex\n${tailles.map((t) => `{\\${t} Aé \\textbf{gras} \\textit{i} \\textbf{\\textit{gi}} \\texttt{t \\textbf{g} \\textit{i}} $x_{i_j}^{2} ${symboles}$\\par}`).join('\n')}\n\\begin{tikzpicture}\\draw[decorate,decoration=snake] (0,0)--(2,0); \\fill[pattern=north east lines] (0,-1) rectangle (1,-.2); \\node[draw,ellipse] at (4,0) {e}; \\node[draw,cylinder] at (6,0) {c}; \\node[draw,cloud] at (8,0) {n};\\end{tikzpicture}\n\`\`\`\n\n$$ ${symboles} $$\n\n\`\`\`circuit\n\\draw (0,0) to[L,l=$L$] (2,0) to[D] (4,0) to[battery1] (6,0) to[switch] (8,0) to[lamp] (10,0) (0,-2) to[ammeter] (2,-2) to[voltmeter] (4,-2) to[pR] (6,-2) to[eC] (8,-2) to[zD] (10,-2) to[leD] (12,-2);\n\\draw (2,-5) node[npn]{} (5,-5) node[nmos]{} (8,-5) node[european and port]{} (11,-5) node[european or port]{} (2,-8) node[american xor port]{} (5,-8) node[transformer]{} (9,-8) node[european not port]{};\n\`\`\`\n\n\`\`\`courbe\nechelle: logxy\ndomaine: 1 : 1000\nf: x^2 | a\nf: x^3 | b\n\`\`\`\n\n\`\`\`courbe\nechelle: logy\ndomaine: 0 : 10\nf: e^x\n\`\`\`\n\n$\\qty{3.2e-5}{\\metre\\per\\second\\squared}$ $\\unit{\\celsius}$ $\\ang{45}$ $\\num{12345.678}$ $\\qty{5}{\\percent}$ $\\qty{50}{\\mega\\hertz}$ $\\qty{1}{\\volt\\ampere}$\n`;

const source = path.join(R, 'vendor/cache');
let cache = source; const env = { ...process.env };
if (horsLigne) {
  cache = fs.mkdtempSync(path.join(os.tmpdir(), 'ft-cache-'));
  fs.cpSync(source, cache, { recursive: true });
  fs.rmSync(path.join(cache, 'formats'), { recursive: true, force: true });
  for (const v of ['HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy', 'ALL_PROXY']) env[v] = 'http://127.0.0.1:9';
}
fs.mkdirSync(cache, { recursive: true }); env.TECTONIC_CACHE_DIR = cache;
const rep = fs.mkdtempSync(path.join(os.tmpdir(), 'ft-')); let echecs = 0;
for (const [nom, md] of Object.entries(docs)) {
  for (const corrige of [false, true]) {
    let r;
    try { r = convertir(md, { corrige, dossier: path.join(R, 'test') }); } catch (e) { echecs++; console.log('ÉCHEC', nom, e.message, e.ligne); break; }
    if (corrige && !r.aDesSolutions) continue;
    fs.writeFileSync(path.join(rep, 'document.tex'), r.tex);
    for (const i of r.images) fs.copyFileSync(i.source, path.join(rep, i.nom));
    const t = Date.now();
    const p = spawnSync(path.join(R, 'vendor/win/tectonic.exe'), ['--untrusted', 'document.tex'], { cwd: rep, env, encoding: 'utf8' });
    const s = p.stdout + p.stderr; const n = (s.match(/downloading /g) || []).length;
    const avis = [...new Set(s.match(/(Overfull|Missing character)[^\n]*/g) || [])];
    if (p.status) echecs++;
    console.log(p.status ? 'ÉCHEC' : 'ok', nom, corrige ? 'corrigé' : '', `${((Date.now() - t) / 1000).toFixed(1)} s`, n ? `${n} téléchargements` : '', p.status ? s.match(/^error.*$/gm)?.slice(0, 3).join('\n   ') : '', avis.slice(0, 4).join(' | '));
  }
}
fs.rmSync(rep, { recursive: true, force: true }); if (horsLigne) fs.rmSync(cache, { recursive: true, force: true });
console.log(echecs ? `${echecs} échec(s)` : 'Tout compile'); process.exit(echecs ? 1 : 0);
