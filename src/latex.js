'use strict';
// Échappement du texte et préambule LaTeX.

// Symboles Unicode courants -> commande mathématique.
const SYMBOLES = {
  'α': '\\alpha', 'β': '\\beta', 'γ': '\\gamma', 'δ': '\\delta', 'ε': '\\varepsilon', 'ζ': '\\zeta', 'η': '\\eta',
  'θ': '\\theta', 'ι': '\\iota', 'κ': '\\kappa', 'λ': '\\lambda', 'μ': '\\mu', 'µ': '\\mu', 'ν': '\\nu', 'ξ': '\\xi',
  'π': '\\pi', 'ρ': '\\rho', 'σ': '\\sigma', 'τ': '\\tau', 'φ': '\\varphi', 'ϕ': '\\phi', 'χ': '\\chi', 'ψ': '\\psi',
  'ω': '\\omega', 'Γ': '\\Gamma', 'Δ': '\\Delta', 'Θ': '\\Theta', 'Λ': '\\Lambda', 'Ξ': '\\Xi', 'Π': '\\Pi',
  'Σ': '\\Sigma', 'Φ': '\\Phi', 'Ψ': '\\Psi', 'Ω': '\\Omega', '→': '\\rightarrow', '←': '\\leftarrow',
  '↔': '\\leftrightarrow', '⇒': '\\Rightarrow', '⇐': '\\Leftarrow', '⇔': '\\Leftrightarrow', '↑': '\\uparrow',
  '↓': '\\downarrow', '↦': '\\mapsto', '≤': '\\leqslant', '≥': '\\geqslant', '≠': '\\neq', '≈': '\\approx',
  '≡': '\\equiv', '∝': '\\propto', '×': '\\times', '÷': '\\div', '±': '\\pm', '∓': '\\mp', '·': '\\cdot', '∙': '\\cdot',
  '−': '-', '∞': '\\infty', '√': '\\surd', '∑': '\\sum', '∏': '\\prod', '∫': '\\int', '∂': '\\partial', '∇': '\\nabla',
  '∈': '\\in', '∉': '\\notin', '⊂': '\\subset', '⊆': '\\subseteq', '∪': '\\cup', '∩': '\\cap', '∅': '\\varnothing',
  '∀': '\\forall', '∃': '\\exists', '¬': '\\neg', '∧': '\\wedge', '∨': '\\vee', '⊕': '\\oplus', '∥': '\\parallel',
  '⊥': '\\perp', '∠': '\\angle', 'ℝ': '\\mathbb{R}', 'ℕ': '\\mathbb{N}', 'ℤ': '\\mathbb{Z}', 'ℚ': '\\mathbb{Q}',
  'ℂ': '\\mathbb{C}', '✓': '\\checkmark', '✔': '\\checkmark', '✗': '\\times', '✘': '\\times', '★': '\\bigstar',
  '☐': '\\square', '☑': '\\boxtimes', '₀': '_0', '₁': '_1', '₂': '_2', '₃': '_3', '₄': '_4', '₅': '_5', '₆': '_6',
  '₇': '_7', '₈': '_8', '₉': '_9', '⁰': '^0', '¹': '^1', '²': '^2', '³': '^3', '⁴': '^4', '⁵': '^5', '⁶': '^6',
  '⁷': '^7', '⁸': '^8', '⁹': '^9', '⁻': '^-', '⁺': '^+',
};

const SPECIAUX = {
  '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', '$': '\\$', '&': '\\&', '#': '\\#', '%': '\\%', '_': '\\_',
  '^': '\\textasciicircum{}', '~': '\\textasciitilde{}', '<': '\\textless{}', '>': '\\textgreater{}',
  '|': '\\textbar{}', '"': '\\textquotedbl{}', '`': '\\textasciigrave{}',
};

const INVISIBLES = /[\u200B-\u200D\u2060\uFE0E\uFE0F\uFEFF]/g;

function echapper(texte) {
  let out = '';
  for (const c of texte.replace(INVISIBLES, '')) {
    if (SPECIAUX[c]) out += SPECIAUX[c];
    else if (c === '\u00A0' || c === '\u202F') out += '~';
    else if (SYMBOLES[c]) out += `\\ensuremath{${SYMBOLES[c]}}`;
    else out += c;
  }
  return out.replace(/--/g, '-{}-');
}

/** Échappement pour les blocs de code (environnement Verbatim avec commandes). */
function echapperCode(texte) {
  let out = '';
  for (const c of texte.replace(INVISIBLES, '')) {
    if (c === '\\') out += '\\textbackslash{}';
    else if (c === '{') out += '\\{';
    else if (c === '}') out += '\\}';
    else if (c === '\u00A0' || c === '\u202F') out += ' ';
    else out += c;
  }
  return out;
}

/** Remplace les symboles Unicode dans une formule. */
function nettoyerMaths(tex) {
  let out = '';
  for (const c of tex.replace(INVISIBLES, '')) {
    if (c === '\u00A0' || c === '\u202F') out += ' ';
    else if (SYMBOLES[c]) out += /[a-zA-Z]$/.test(SYMBOLES[c]) ? `${SYMBOLES[c]} ` : SYMBOLES[c];
    else out += c;
  }
  return out;
}

const COULEURS = {
  bleu: '1D5FBF', vert: '15803D', rouge: 'C0272D', violet: '7C3AED', orange: 'C2570C',
  turquoise: '0F766E', rose: 'BE185D', indigo: '4338CA', gris: '475569', marron: '854D0E',
};

/** Encadrés : nom -> { titre affiché, couleur }. */
const ENCADRES = {
  definition: { titre: 'Définition', couleur: 'accent' },
  theoreme: { titre: 'Théorème', couleur: 'ftviolet' },
  propriete: { titre: 'Propriété', couleur: 'ftindigo' },
  demonstration: { titre: 'Démonstration', couleur: 'ftgris' },
  exemple: { titre: 'Exemple', couleur: 'ftturquoise' },
  methode: { titre: 'Méthode', couleur: 'ftorange' },
  retenir: { titre: 'À retenir', couleur: 'ftrose' },
  attention: { titre: 'Attention', couleur: 'ftrouge' },
  remarque: { titre: 'Remarque', couleur: 'ftgris' },
};

function preambule(meta, besoins) {
  const fiche = meta.type === 'fiche';
  const options = ['a4paper', fiche ? '10pt' : '11pt'];
  if (meta.colonnes === 2) options.push('twocolumn');
  const marge = fiche ? '1.5cm' : '2.2cm';
  return `\\documentclass[${options.join(',')}]{article}
\\usepackage[a4paper,margin=${marge},top=${fiche ? '1.3cm' : '1.8cm'},bottom=${fiche ? '1.8cm' : '2.2cm'},headheight=0pt,headsep=0pt,footskip=${fiche ? '24pt' : '30pt'}]{geometry}
\\usepackage{amsmath,amssymb,mathtools}
\\usepackage{fontspec}
\\usepackage[default,semibold]{sourcesanspro}
\\setmonofont{DejaVuSansMono.ttf}[Scale=0.82,BoldFont=DejaVuSansMono-Bold.ttf,ItalicFont=DejaVuSansMono-Oblique.ttf,BoldItalicFont=DejaVuSansMono-BoldOblique.ttf]
\\usepackage[french]{babel}
\\frenchsetup{StandardLists=true,AutoSpacePunctuation=false,SmallCapsFigTabCaptions=false}
\\usepackage{icomma}
\\usepackage[locale=FR]{siunitx}
\\usepackage{xcolor}
\\definecolor{accent}{HTML}{${meta.couleurHex}}
\\definecolor{ftviolet}{HTML}{7C3AED}
\\definecolor{ftindigo}{HTML}{4338CA}
\\definecolor{ftturquoise}{HTML}{0F766E}
\\definecolor{ftorange}{HTML}{C2570C}
\\definecolor{ftrose}{HTML}{BE185D}
\\definecolor{ftrouge}{HTML}{C0272D}
\\definecolor{ftvert}{HTML}{15803D}
\\definecolor{ftgris}{HTML}{475569}
\\definecolor{ftencre}{HTML}{1F2937}
\\definecolor{cdmot}{HTML}{7C3AED}
\\definecolor{cdchaine}{HTML}{15803D}
\\definecolor{cdcom}{HTML}{6B7280}
\\definecolor{cdnombre}{HTML}{B45309}
\\definecolor{cdnom}{HTML}{1D4ED8}
\\definecolor{cdfond}{HTML}{F5F7FA}
\\usepackage{graphicx}
\\usepackage[export]{adjustbox}
\\usepackage{array,booktabs,tabularx,colortbl}
\\usepackage{enumitem}
\\setlist{topsep=3pt,itemsep=2pt,parsep=0pt}
\\setlist[itemize,1]{label=\\textcolor{accent}{\\textbullet}}
\\setlist[enumerate,1]{label=\\textcolor{accent}{\\bfseries\\arabic*.}}
\\setlist[enumerate,2]{label=\\textcolor{accent}{\\bfseries\\alph*)}}
\\usepackage[normalem]{ulem}
\\usepackage{fvextra}
\\usepackage{caption}
\\captionsetup{font=small,labelfont={bf,color=accent},skip=4pt}
\\usepackage{tikz}
\\usetikzlibrary{babel,arrows.meta,positioning,calc,shapes.geometric,shapes.misc,shapes.symbols,fit,patterns,decorations.pathmorphing}
\\tikzset{>={Stealth[length=2.2mm]}}
${besoins.circuit ? '\\usepackage[european,straightvoltages,RPvoltages]{circuitikz}\n' : ''}${besoins.courbe ? '\\usepackage{pgfplots}\n\\pgfplotsset{compat=1.18}\n' : ''}\\usepackage[most]{tcolorbox}
\\usepackage{titlesec}
\\titleformat{\\section}{\\Large\\bfseries\\color{accent}}{\\thesection}{0.6em}{}[{\\vspace{2pt}\\titlerule[0.8pt]}]
\\titleformat{\\subsection}{\\large\\bfseries\\color{accent!85!black}}{\\thesubsection}{0.6em}{}
\\titleformat{\\subsubsection}{\\normalsize\\bfseries\\color{ftencre}}{\\thesubsubsection}{0.6em}{}
\\titlespacing*{\\section}{0pt}{${fiche ? '10pt' : '16pt'}}{${fiche ? '5pt' : '8pt'}}
\\titlespacing*{\\subsection}{0pt}{${fiche ? '7pt' : '12pt'}}{${fiche ? '3pt' : '5pt'}}
\\usepackage{fancyhdr,lastpage}
\\usepackage[hidelinks]{hyperref}
\\setlength{\\parindent}{0pt}
\\setlength{\\parskip}{${fiche ? '4pt' : '6pt'} plus 1pt}
\\setlength{\\columnsep}{0.8cm}
\\raggedbottom
\\setlength{\\emergencystretch}{3em}
\\renewcommand{\\arraystretch}{1.25}
% Raccourcis utilisables dans les formules
\\providecommand{\\R}{}\\renewcommand{\\R}{\\mathbb{R}}
\\providecommand{\\N}{}\\renewcommand{\\N}{\\mathbb{N}}
\\providecommand{\\Z}{}\\renewcommand{\\Z}{\\mathbb{Z}}
\\providecommand{\\Q}{}\\renewcommand{\\Q}{\\mathbb{Q}}
\\providecommand{\\C}{}\\renewcommand{\\C}{\\mathbb{C}}
\\providecommand{\\dd}{}\\renewcommand{\\dd}{\\mathop{}\\!\\mathrm{d}}
\\providecommand{\\vect}{}\\renewcommand{\\vect}[1]{\\overrightarrow{#1}}
\\newcommand{\\motcle}[1]{\\textcolor{accent}{\\textbf{#1}}}
\\newcommand{\\codeligne}[1]{{\\NoAutoSpacing\\ttfamily\\textcolor{accent!70!black}{#1}}}
% Encadrés
\\tcbset{ftbase/.style={enhanced,breakable,arc=2.5pt,boxrule=0pt,leftrule=3.5pt,colback=#1!5!white,colframe=#1,
  left=9pt,right=9pt,top=6pt,bottom=6pt,
  before skip=${fiche ? '6pt' : '10pt'},after skip=${fiche ? '6pt' : '10pt'},}}
\\newtcolorbox{ftencadre}[2]{ftbase=#1,before upper={{\\setlength{\\parskip}{0pt}\\bfseries\\color{#1}\\raggedright #2\\par}\\nopagebreak\\setlength{\\parskip}{3pt}}}
\\newtcolorbox{ftexercice}[1]{enhanced,breakable,arc=2.5pt,boxrule=0.8pt,colback=white,colframe=accent,
  colbacktitle=accent,coltitle=white,fonttitle=\\bfseries,title={#1},left=9pt,right=9pt,top=7pt,bottom=7pt,
  before skip=${fiche ? '7pt' : '12pt'},after skip=${fiche ? '7pt' : '12pt'},before upper={\\setlength{\\parskip}{4pt}}}
\\newtcolorbox{ftcode}{enhanced,breakable,arc=2.5pt,boxrule=0.5pt,colback=cdfond,colframe=ftgris!30!white,
  left=8pt,right=6pt,top=3pt,bottom=3pt,before skip=7pt,after skip=7pt,before upper={\\NoAutoSpacing}}
\\newtcolorbox{ftcitation}{enhanced,breakable,frame hidden,colback=ftgris!6!white,borderline west={2.5pt}{0pt}{ftgris!45!white},
  arc=0pt,left=10pt,right=8pt,top=4pt,bottom=4pt,before skip=7pt,after skip=7pt}
`;
}

module.exports = { echapper, echapperCode, nettoyerMaths, preambule, COULEURS, ENCADRES };
