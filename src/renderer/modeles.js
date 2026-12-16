'use strict';
/* Modèles de documents, menus d'insertion et aide-mémoire. Dans un texte à insérer, ¦ marque le curseur. */

const entete = (o) => `---\n${Object.entries(o).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n\n`;

const CIRCUIT_RC = `\`\`\`circuit Circuit RC série
\\draw (0,0) to[V, v=$E$] (0,3)
      to[R, l=$R$, i>^=$i$] (4,3)
      to[C, l_=$C$, v^=$u_C$] (4,0) -- (0,0);
\`\`\``;

const MODELES = {
  cours: (c) => `${entete({ titre: 'Titre du cours', matière: '', auteur: c.auteur, classe: c.classe, date: c.date, type: 'cours', couleur: 'bleu', sommaire: 'oui' })}# Introduction

Écris ton cours ici. Les mots importants se mettent en **gras** ou en ==couleur==.

::: definition Notion importante
Une définition, avec une formule : $U = R \\times I$.
:::

## Une sous-partie

::: exemple
Un exemple d'application.
:::

::: retenir
- Premier point
- Deuxième point
:::
`,
  fiche: (c) => `${entete({ titre: 'Titre de la fiche', matière: '', auteur: c.auteur, classe: c.classe, type: 'fiche', couleur: 'vert', colonnes: '2' })}# Définitions

::: definition Terme
Sa définition.
:::

# Formules

| Grandeur | Formule |
|---|---|
| Tension | $U = R \\times I$ |
| Puissance | $P = U \\times I$ |

# Méthode

::: methode
1. Première étape
2. Deuxième étape
:::

::: attention
Le piège classique.
:::
`,
  exercices: (c) => `${entete({ titre: 'Feuille d\'exercices', matière: '', auteur: c.auteur, classe: c.classe, date: c.date, type: 'exercices', couleur: 'orange' })}::: exercice Équation du second degré (4 points)
Résoudre dans $\\R$ l'équation $x^2 - 5x + 6 = 0$.

::: solution
$\\Delta = 25 - 24 = 1$, donc $x_1 = 2$ et $x_2 = 3$.
:::
:::

::: exercice Loi d'Ohm (3 points)
Un résistor de $\\qty{220}{\\ohm}$ est traversé par un courant de $\\qty{15}{\\milli\\ampere}$.

1. Calculer la tension à ses bornes.
2. En déduire la puissance dissipée.

::: solution
1. $U = R \\times I = 220 \\times 0,015 = \\qty{3.3}{\\volt}$
2. $P = U \\times I \\approx \\qty{50}{\\milli\\watt}$
:::
:::
`,
  demo: (c) => `${entete({ titre: 'Le circuit RC', matière: 'Physique appliquée', auteur: c.auteur, classe: c.classe, date: c.date, type: 'cours', couleur: 'bleu', sommaire: 'oui' })}# Charge d'un condensateur

Un **condensateur** stocke une charge $q = C \\times u_C$, où ==la capacité== $C$ s'exprime en farads.

${CIRCUIT_RC}

::: definition Constante de temps
Elle vaut $\\tau = RC$ et s'exprime en secondes.
:::

La tension aux bornes du condensateur vérifie :

$$ u_C(t) = E \\left(1 - e^{-t/\\tau}\\right) $$ {#eq:charge}

L'équation [](#eq:charge) donne la courbe suivante.

\`\`\`courbe
titre: Charge et décharge pour E = 5 V
x: $t / \\tau$
y: tension (V)
domaine: 0 : 5
f: 5(1 - e^(-x)) | charge
f: 5e^(-x) | décharge
\`\`\`

::: retenir
Au bout de $5\\tau$, le condensateur est chargé à plus de 99 %.
:::

# Simulation en Python

\`\`\`python Calcul de la tension
import math

def tension(t, E=5.0, tau=1.0):
    """Tension aux bornes du condensateur."""
    return E * (1 - math.exp(-t / tau))

for k in range(6):
    print(k, round(tension(k), 2))
\`\`\`

| Instant | Tension (V) | Charge |
|:--------|------------:|-------:|
| $0$     | 0,00        | 0 %    |
| $\\tau$  | 3,16        | 63 %   |
| $5\\tau$ | 4,97        | 99 %   |

# Application

::: exercice Choix d'une résistance
On veut $\\tau = \\qty{2}{\\second}$ avec $C = \\qty{100}{\\micro\\farad}$. Calculer $R$.

::: solution
$$ R = \\frac{\\tau}{C} = \\frac{2}{100 \\times 10^{-6}} = \\qty{20}{\\kilo\\ohm} $$
:::
:::
`,
};

const COULEURS = { bleu: '#1D5FBF', turquoise: '#0F766E', vert: '#15803D', orange: '#C2570C', rouge: '#C0272D', rose: '#BE185D', violet: '#7C3AED', indigo: '#4338CA', marron: '#854D0E', gris: '#475569' };

const encadre = (nom, titre, couleur) => ({ nom: titre, couleur, bloc: `::: ${nom} ¦\n\n:::` });
const formule = (nom, tex) => ({ nom, maths: tex });
const code = (nom, langue) => ({ nom, bloc: `\`\`\`${langue}\n¦\n\`\`\`` });

const MENUS = {
  encadres: [
    encadre('definition', 'Définition', 'var(--accent)'), encadre('theoreme', 'Théorème', '#7C3AED'), encadre('propriete', 'Propriété', '#4338CA'),
    encadre('demonstration', 'Démonstration', '#475569'), encadre('exemple', 'Exemple', '#0F766E'), encadre('methode', 'Méthode', '#C2570C'),
    encadre('retenir', 'À retenir', '#BE185D'), encadre('attention', 'Attention', '#C0272D'), encadre('remarque', 'Remarque', '#475569'),
  ],
  formules: [
    { nom: 'Dans la phrase', maths: '¦' }, { nom: 'Centrée', bloc: '$$ ¦ $$' }, null,
    formule('Fraction', '\\frac{¦}{}'), formule('Racine', '\\sqrt{¦}'), formule('Puissance', 'x^{¦}'), formule('Indice', 'x_{¦}'),
    formule('Somme', '\\sum_{k=0}^{n} ¦'), formule('Intégrale', '\\int_{a}^{b} ¦ \\dd x'), formule('Limite', '\\lim_{x \\to +\\infty} ¦'), formule('Dérivée', '\\frac{\\dd ¦}{\\dd x}'),
    formule('Vecteur', '\\vect{¦}'), formule('Grandeur avec unité', '\\qty{¦}{\\kilo\\ohm}'), formule('Ensemble', '\\forall x \\in \\R ¦'), formule('Grec', '\\alpha \\beta \\tau \\omega \\Delta ¦'), null,
    { nom: 'Système', bloc: '$$\n\\begin{cases}\n2x + y = 5 \\\\\nx - y = 1¦\n\\end{cases}\n$$' },
    { nom: 'Matrice', bloc: '$$\nA = \\begin{pmatrix}\n1 & 0 \\\\\n0 & 1¦\n\\end{pmatrix}\n$$' },
    { nom: 'Calcul aligné', bloc: '$$\nf(x) &= (x + 1)^2 \\\\\n     &= x^2 + 2x + 1¦\n$$' },
    { nom: 'Équation numérotée', bloc: '$$ ¦ $$ {#eq:nom}' },
  ],
  codes: [code('Python', 'python'), code('C', 'c'), code('C++ / Arduino', 'cpp'), code('Java', 'java'), code('JavaScript', 'js'), code('PHP', 'php'),
    code('SQL', 'sql'), code('HTML', 'html'), code('CSS', 'css'), code('Terminal', 'bash'), code('JSON', 'json'), code('Texte brut', ''), null,
    { nom: 'LaTeX libre', bloc: '```latex\n¦\n```' }],
  schemas: [
    { nom: 'Circuit RC série', bloc: CIRCUIT_RC },
    { nom: 'Pont diviseur', bloc: '```circuit Pont diviseur de tension\n\\draw (0,0) to[V, v=$E$] (0,4) -- (3,4)\n      to[R, l_=$R_1$] (3,2)\n      to[R, l_=$R_2$, v^=$U_s$] (3,0) -- (0,0);\n\\draw (3,2) to[short, -o] (5,2);\n```' },
    { nom: 'Amplificateur opérationnel', bloc: '```circuit Amplificateur inverseur\n\\draw (0,0) node[op amp] (A) {};\n\\draw (A.-) to[short] (-1.5,0.49) to[R, l_=$R_1$, -o] (-4,0.49) node[left] {$V_e$};\n\\draw (-1.5,0.49) -- (-1.5,2) to[R, l=$R_2$] (1.5,2) -- (1.5,0) -- (A.out);\n\\draw (A.+) -- ++(0,-0.7) node[ground] {};\n\\draw (1.5,0) to[short, -o] (2.6,0) node[right] {$V_s$};\n```' },
    { nom: 'Porte logique', bloc: '```circuit Fonction $S = \\overline{A \\cdot B}$\n\\draw (0,0) node[european nand port] (P) {};\n\\draw (P.in 1) node[left] {$A$} (P.in 2) node[left] {$B$} (P.out) node[right] {$S$};\n```' }, null,
    { nom: 'Réseau', bloc: '```tikz Réseau local\n[machine/.style={draw=accent, thick, rounded corners, fill=accent!8, minimum width=2cm, minimum height=0.9cm}]\n\\node[machine] (pc1) {PC 1};\n\\node[machine, below=0.6cm of pc1] (pc2) {PC 2};\n\\node[machine, right=2cm of pc1, yshift=-0.75cm] (sw) {Switch};\n\\node[machine, right=3.2cm of sw] (r) {Routeur};\n\\draw[thick] (pc1.east) -- (sw.west) (pc2.east) -- (sw.west);\n\\draw[thick] (sw) -- node[above, font=\\small] {192.168.1.0/24} (r);\n```' },
    { nom: 'Organigramme', bloc: '```tikz Organigramme\n[bloc/.style={draw=accent, thick, fill=accent!8, minimum width=2.6cm, minimum height=0.8cm}, node distance=0.8cm]\n\\node[bloc, rounded corners=12pt] (d) {Début};\n\\node[bloc, below=of d] (a) {Lire $x$};\n\\node[bloc, diamond, aspect=2, below=of a] (t) {$x > 0$ ?};\n\\node[bloc, right=1.6cm of t] (o) {Afficher $x$};\n\\node[bloc, rounded corners=12pt, below=of t] (f) {Fin};\n\\draw[->] (d) -- (a);\n\\draw[->] (a) -- (t);\n\\draw[->] (t) -- node[above, font=\\small] {oui} (o);\n\\draw[->] (t) -- node[left, font=\\small] {non} (f);\n\\draw[->] (o) |- (f);\n```' },
    { nom: 'Schéma-bloc (asservissement)', bloc: '```tikz Boucle d\'asservissement\n[bloc/.style={draw=accent, thick, fill=accent!8, minimum width=1.8cm, minimum height=0.9cm}]\n\\node (e) {$E$};\n\\node[draw, circle, right=0.8cm of e] (s) {};\n\\node[bloc, right=0.9cm of s] (c) {$C(p)$};\n\\node[bloc, right=0.9cm of c] (h) {$H(p)$};\n\\node[right=1.4cm of h] (y) {$S$};\n\\draw[->] (e) -- node[above, pos=0.8] {$+$} (s);\n\\draw[->] (s) -- node[above] {$\\varepsilon$} (c);\n\\draw[->] (c) -- (h);\n\\draw[->] (h) -- coordinate (m) (y);\n\\draw[->] (m) -- ++(0,-1.3) -| node[left, pos=0.9] {$-$} (s);\n```' },
  ],
  courbes: [
    { nom: 'Fonction', bloc: '```courbe\nx: $x$\ny: $f(x)$\ndomaine: -5 : 5\nf: x^2 - 4¦\n```' },
    { nom: 'Plusieurs fonctions', bloc: '```courbe\ntitre: Comparaison\ndomaine: 0 : 6.28\nf: sin(x) | sinus\nf: cos(x) | cosinus¦\n```' },
    { nom: 'Points de mesure', bloc: '```courbe\nx: $I$ (mA)\ny: $U$ (V)\npoints: (0 ; 0) (10 ; 2,2) (20 ; 4,4) (30 ; 6,5)¦\n```' },
    { nom: 'Fichier CSV…', action: 'csv' },
    { nom: 'Échelle logarithmique', bloc: '```courbe\ntitre: Filtre passe-bas\nx: $f$ (Hz)\ny: gain (dB)\nechelle: logx\ndomaine: 1 : 100000\nf: -10 log(1 + (x/1000)^2)¦\n```' },
  ],
};

const AIDE = [
  ['Texte', [
    ['# Grand titre\n## Sous-titre', 'Titres'],
    ['**gras**  *italique*  ==mot-clé==', 'Mise en valeur ; le mot-clé prend la couleur du document'],
    ['- élément\n1. élément\n- [ ] à faire', 'Listes et cases à cocher'],
    ['[texte](https://…)', 'Lien'],
    ['\\newpage', 'Saut de page, seul sur sa ligne'],
  ]],
  ['Encadrés et exercices', [
    ['::: definition Titre\nTexte\n:::', 'Encadré. Types : definition, theoreme, propriete, demonstration, exemple, methode, retenir, attention, remarque'],
    ['::: exercice Titre\nÉnoncé\n\n::: solution\nRéponse\n:::\n:::', 'Exercice numéroté. La solution n\'apparaît que dans le PDF corrigé'],
  ]],
  ['Formules', [
    ['$U = R \\times I$', 'Dans la phrase'],
    ['$$ \\frac{a}{b} $$', 'Centrée'],
    ['$$ … $$ {#eq:ohm}\nVoir [](#eq:ohm)', 'Équation numérotée, et renvoi vers elle'],
    ['\\qty{10}{\\kilo\\ohm}', 'Valeur avec son unité'],
    ['\\R  \\N  \\vect{u}  \\dd x', 'Raccourcis : ensembles, vecteur, « d » de dérivation'],
  ]],
  ['Images, tableaux, code', [
    ['![Légende](images/photo.png){largeur=60%}', 'Image. Tu peux aussi coller ou déposer une image directement dans le texte'],
    ['| A | B |\n|---|--:|\n| 1 | 2 |', 'Tableau ; « : » règle l\'alignement des colonnes'],
    ['```python Titre\ncode\n```', 'Code coloré, avec titre facultatif'],
  ]],
  ['Courbes et schémas', [
    ['```courbe\nf: 2x + 1 | légende\ndomaine: -5 : 5\n```', 'Réglages : titre, x, y, domaine, limites x, limites y, echelle (logx, logy, logxy)'],
    ['points: (0 ; 1,5) (1 ; 3)\ncsv: mesures/essai.csv', 'Points saisis à la main, ou première et autres colonnes d\'un CSV'],
    ['```circuit Légende\n```tikz Légende\n```latex', 'Circuit électrique (circuitikz), dessin TikZ, LaTeX libre. Pars d\'un exemple du menu Schéma'],
  ]],
];
