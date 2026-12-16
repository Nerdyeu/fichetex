'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { compiler, echantillonner } = require('../src/expression');
const { convertir, ligneMarkdown, ErreurDocument } = require('../src/convertisseur');
const corps = (md, o) => convertir(md, o).tex.split('\\begin{document}')[1];
const proche = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test('expressions', () => {
  const v = (s, x) => compiler(s)(x);
  proche(v('2x + 1', 3), 7); proche(v('-x^2', 3), -9); proche(v('2^-1', 0), 0.5); proche(v('2^3^2', 0), 512);
  proche(v('5(1 - e^(-x))', 1), 5 * (1 - Math.exp(-1))); proche(v('5e^(-x)', 2), 5 * Math.exp(-2)); proche(v('1e3', 0), 1000);
  proche(v('sin(x)cos(x)', 1), Math.sin(1) * Math.cos(1)); proche(v('|x - 2|', 0), 2); proche(v('2|x|', -3), 6);
  proche(v('sin^2(x)', 1), Math.sin(1) ** 2); proche(v('x²/2', 4), 8); proche(v('3,5x', 2), 7); proche(v('√(x)', 9), 3);
  proche(v('log10(x)', 100), 2); proche(v('ln x', Math.E), 1); proche(v('6/2x', 3), 9); proche(v('x(x+1)', 2), 6); proche(v('2pi', 0), 2 * Math.PI);
  proche(v('-10 log(1 + (x/1000)^2)', 1000), -10 * Math.log10(2));
  for (const s of ['2 +', '(x', 'foo(x)', 'x $ 2', '', ')', 'constructor(x)']) assert.throws(() => compiler(s), Error, s);
});
test('asymptotes coupées', () => {
  assert.equal(echantillonner(compiler('tan(x)'), -5, 5).length, 5);
  assert.equal(echantillonner(compiler('1/x'), -5, 5).length, 2);
  assert.equal(echantillonner(compiler('x^3'), -5, 5).length, 1);
  assert.equal(echantillonner(compiler('4'), 0, 1).length, 1);
});
test('échappement', () => {
  const t = corps('50 % & a_b #1 ~ ^ {x} \\\\ 10 $ et 20 $ <b> "q"');
  assert.match(t, /50 \\% \\& a\\_b \\#1 \\textasciitilde\{\} \\textasciicircum\{\} \\\{x\\\} \\textbackslash\{\} 10 \\\$ et 20 \\\$/);
});
test('formules', () => {
  assert.match(corps('Soit $a_1 * b * c$.'), /\$a_1 \* b \* c\$/);
  assert.match(corps('`$x$`'), /\\codeligne\{\\\$x\\\$\}/);
  assert.match(corps('$$\na\n\nb\n$$'), /\\\[\na\nb\n\\\]/);
  assert.match(corps('$$ a &= b $$'), /aligned/);
  assert.match(corps('texte $$ x $$ suite'), /texte \n\\\[\nx\n\\\]\n suite/);
});
test('solutions seulement dans le corrigé', () => {
  const md = '::: exercice A\nQ\n::: solution\nSECRET\n:::\n:::';
  assert.ok(!convertir(md).tex.includes('SECRET')); assert.ok(convertir(md, { corrige: true }).tex.includes('SECRET'));
  assert.equal(convertir(md).aDesSolutions, true); assert.equal(convertir('x').aDesSolutions, false);
});
test('« ::: » dans un bloc de code ne ferme pas l\'encadré', () => {
  const t = corps('::: exemple\n```\n:::\n```\nfin\n:::\n\naprès');
  assert.ok(t.indexOf('fin') < t.indexOf('\\end{ftencadre}')); assert.ok(t.indexOf('après') > t.indexOf('\\end{ftencadre}'));
});
test('erreurs situées à la bonne ligne', () => {
  const ligne = (md, n, re) => assert.throws(() => convertir(md), (e) => e instanceof ErreurDocument && e.ligne === n && re.test(e.message));
  ligne('a\n\n::: definition\nb', 3, /jamais refermé/);
  ligne('---\ntitre: x\n---\na\n\n::: definition\nb', 6, /jamais refermé/);
  ligne('a\n\n$$\nx', 3, /jamais refermée/);
  ligne('a\n\n::: definiton\nb\n:::', 3, /inconnu/);
  ligne('a\n\n![x](rien.png)', 3, /introuvable/);
  ligne('a\n\n```courbe\ntitre: t\nf: foo(x)\n```', 5, /foo/);
  ligne('---\ntitre: x\n---\n\n```courbe\nf: x\ndomaine: 5 : 1\n```', 7, /plus petite/);
});
test('repères de ligne dans les schémas', () => {
  const md = 'a\n\n```tikz\n\\draw (0,0);\n\\foo;\n```'; const { tex } = convertir(md);
  assert.equal(ligneMarkdown(tex, tex.split('\n').indexOf('\\foo;') + 1), 5);
  const t2 = convertir('a\n\n```latex\nun\n\\foo\n```').tex;
  assert.equal(ligneMarkdown(t2, t2.split('\n').indexOf('\\foo') + 1), 5);
});
test('en-tête', () => {
  assert.equal(convertir('---\nTitre: A : B\ntype: fiche\ncolonnes: 2\ncouleur: "#ff0000"\n---\nx').meta.titre, 'A : B');
  assert.match(convertir('---\ncouleur: "#ff0000"\n---\nx').tex, /\{accent\}\{HTML\}\{FF0000\}/);
  assert.equal(convertir('---\ncouleur: fluo\n---\nx').alertes.length, 1);
  assert.ok(convertir('---\r\ntitre: A\r\n---\r\nx\r\n').tex.includes('A'));
  for (const s of ['', '---', '---\n---', '\n\n']) assert.ok(convertir(s).tex.includes('\\end{document}'));
});
