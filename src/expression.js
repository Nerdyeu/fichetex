'use strict';
// Petit évaluateur d'expressions mathématiques à une variable (x), sans eval().
// Accepte : 2x^2 - 3x + 1, sin(x)/x, e^(-x), |x|, racine(x), multiplication implicite.

const FONCTIONS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  asin: Math.asin, acos: Math.acos, atan: Math.atan,
  arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  sh: Math.sinh, ch: Math.cosh, th: Math.tanh,
  exp: Math.exp, ln: Math.log, log: Math.log10, log10: Math.log10, log2: Math.log2,
  sqrt: Math.sqrt, racine: Math.sqrt, abs: Math.abs, signe: Math.sign, sign: Math.sign,
  floor: Math.floor, ceil: Math.ceil,
};
const CONSTANTES = { pi: Math.PI, e: Math.E };

function decouper(source) {
  const jetons = [];
  const texte = source
    .replace(/\*\*/g, '^').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-')
    .replace(/π/g, ' pi ').replace(/√/g, ' sqrt ').replace(/²/g, '^2').replace(/³/g, '^3');
  let i = 0;
  while (i < texte.length) {
    const reste = texte.slice(i);
    let m;
    if ((m = /^\s+/.exec(reste))) { i += m[0].length; continue; }
    // « 1e3 » est un nombre, mais « 2e^x » vaut 2 × e^x.
    if ((m = /^(\d+([.,]\d+)?|[.,]\d+)([eE][+-]?\d+)?/.exec(reste))) {
      jetons.push({ t: 'nombre', v: parseFloat(m[0].replace(',', '.')) });
    } else if ((m = /^[a-zA-Z]+(10|2)?/.exec(reste))) {
      let nom = m[0];
      if (m[1] && !FONCTIONS[nom]) nom = nom.slice(0, -m[1].length);
      if (nom === 'x' || nom === 't') jetons.push({ t: 'variable' });
      else if (Object.hasOwn(FONCTIONS, nom)) jetons.push({ t: 'fonction', v: nom });
      else if (Object.hasOwn(CONSTANTES, nom)) jetons.push({ t: 'nombre', v: CONSTANTES[nom] });
      else throw new Error(`« ${nom} » n'est pas reconnu dans l'expression « ${source.trim()} »`);
      i += nom.length; continue;
    } else if ((m = /^[-+*/^()|]/.exec(reste))) {
      jetons.push({ t: m[0] });
    } else {
      throw new Error(`Caractère « ${reste[0]} » inattendu dans l'expression « ${source.trim()} »`);
    }
    i += m[0].length;
  }
  return jetons;
}

/** Compile une expression et renvoie une fonction x => nombre. */
function compiler(source) {
  const jetons = decouper(source);
  let p = 0;
  let dansBarres = 0;
  const type = () => (jetons[p] ? jetons[p].t : null);
  const attendre = (t) => {
    if (type() !== t) throw new Error(`Il manque « ${t} » dans l'expression « ${source.trim()} »`);
    p++;
  };

  function somme() {
    let g = produit();
    while (type() === '+' || type() === '-') {
      const op = jetons[p++].t; const a = g; const b = produit();
      g = op === '+' ? (x) => a(x) + b(x) : (x) => a(x) - b(x);
    }
    return g;
  }
  function debutFacteur() {
    const t = type();
    return t === 'nombre' || t === 'variable' || t === 'fonction' || t === '(' || (t === '|' && !dansBarres);
  }
  function produit() {
    let g = signe();
    for (;;) {
      if (type() === '*' || type() === '/') {
        const op = jetons[p++].t; const a = g; const b = signe();
        g = op === '*' ? (x) => a(x) * b(x) : (x) => a(x) / b(x);
      } else if (debutFacteur()) {
        const a = g; const b = puissance();
        g = (x) => a(x) * b(x);
      } else return g;
    }
  }
  function signe() {
    if (type() === '-') { p++; const a = signe(); return (x) => -a(x); }
    if (type() === '+') { p++; return signe(); }
    return puissance();
  }
  function puissance() {
    const base = atome();
    if (type() === '^') { p++; const exp = signe(); return (x) => Math.pow(base(x), exp(x)); }
    return base;
  }
  function atome() {
    const j = jetons[p];
    if (!j) throw new Error(`L'expression « ${source.trim()} » est incomplète`);
    if (j.t === 'nombre') { p++; return () => j.v; }
    if (j.t === 'variable') { p++; return (x) => x; }
    if (j.t === '(') {
      p++; const avant = dansBarres; dansBarres = 0;
      const a = somme(); dansBarres = avant; attendre(')'); return a;
    }
    if (j.t === '|') { p++; dansBarres++; const a = somme(); dansBarres--; attendre('|'); return (x) => Math.abs(a(x)); }
    if (j.t === 'fonction') {
      p++; const f = FONCTIONS[j.v];
      if (type() === '^') { // sin^2(x)
        p++; const n = atome(); const a = atome();
        return (x) => Math.pow(f(a(x)), n(x));
      }
      const a = type() === '(' ? atome() : puissance();
      return (x) => f(a(x));
    }
    throw new Error(`« ${j.t} » est mal placé dans l'expression « ${source.trim()} »`);
  }

  const resultat = somme();
  if (p < jetons.length) throw new Error(`« ${jetons[p].t} » est mal placé dans l'expression « ${source.trim()} »`);
  return resultat;
}

/** Échantillonne f sur [a ; b] ; renvoie des morceaux continus (tan, 1/x…). */
function echantillonner(f, a, b, n = 300) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const x = a + ((b - a) * i) / n; pts.push([x, f(x)]); }
  const ys = pts.map((q) => q[1]).filter(Number.isFinite).sort((u, v) => u - v);
  if (!ys.length) return [];
  const etendue = ys[Math.floor(ys.length * 0.9)] - ys[Math.floor(ys.length * 0.1)];
  const morceaux = []; let courant = [];
  const couper = () => { if (courant.length > 1) morceaux.push(courant); courant = []; };
  for (const q of pts) {
    if (!Number.isFinite(q[1]) || Math.abs(q[1]) > 1e6) { couper(); continue; }
    const prec = courant[courant.length - 1];
    // Saut brutal avec changement de signe : asymptote verticale, on ne relie pas.
    if (prec && etendue > 0 && Math.abs(q[1] - prec[1]) > 3 * etendue && Math.sign(q[1]) !== Math.sign(prec[1])) couper();
    courant.push(q);
  }
  couper();
  return morceaux;
}

module.exports = { compiler, echantillonner };
