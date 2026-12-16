# FicheTeX

Écris tes cours, fiches de révision et feuilles d'exercices en Markdown, obtiens un PDF LaTeX soigné. Pour **Windows** et **Mac Intel**, sans connaître LaTeX ni l'installer.

## Installer

Télécharge la dernière version dans les **[Releases](https://github.com/Nerdyeu/fichetex/releases/latest)**.

Un seul fichier à télécharger, tout est dedans, LaTeX compris :

- **Windows 10 / 11** : double-clique sur `FicheTeX-Installation-Windows.exe`. Si Windows affiche « Windows a protégé votre ordinateur », clique sur « Informations complémentaires », puis « Exécuter quand même ».
- **Mac Intel, macOS 10.15 ou plus récent** : clic droit sur `FicheTeX-Installation-Mac.pkg` > Ouvrir, puis Continuer jusqu'à la fin. Sur macOS 15 ou plus récent, passe par Réglages Système > Confidentialité et sécurité > « Ouvrir quand même ».

L'appli s'ouvre toute seule à la fin. Les avertissements viennent du fait qu'elle n'a pas de signature payante.

## Ce que ça fait

- Aperçu du PDF mis à jour pendant la frappe
- Encadrés : définition, théorème, propriété, exemple, méthode, à retenir, attention…
- Exercices avec solution : l'export donne un PDF **énoncé** et un PDF **corrigé**
- Formules, code coloré, tableaux, images
- Circuits électriques, schémas TikZ, courbes à partir d'une fonction, de points ou d'un CSV
- Erreurs LaTeX courantes expliquées en français, avec la ligne concernée
- Fonctionne hors ligne : les composants LaTeX courants sont inclus

````markdown
---
titre: Loi d'Ohm
matière: Physique
type: cours
couleur: bleu
---

# Tension et courant

::: definition Loi d'Ohm
$U = R \times I$
:::

```courbe
x: $I$ (A)
y: $U$ (V)
domaine: 0 : 2
f: 10x
```

::: exercice
Calculer $U$ pour $R = \qty{220}{\ohm}$ et $I = \qty{15}{\milli\ampere}$.

::: solution
$U = \qty{3.3}{\volt}$
:::
:::
````

L'aide-mémoire complet est dans l'appli (touche F1).

## Développer

Il faut Node 22, Python 3 et Windows pour construire les deux versions. Place d'abord dans `vendor/` :

| Emplacement | Contenu |
|---|---|
| `vendor/win/tectonic.exe` | [Tectonic 0.17.0](https://github.com/tectonic-typesetting/tectonic/releases), `x86_64-pc-windows-msvc` |
| `vendor/mac/tectonic` | Tectonic 0.17.0, `x86_64-apple-darwin` |
| `vendor/electron-v32.3.3-darwin-x64.zip` | [Electron 32.3.3](https://github.com/electron/electron/releases/tag/v32.3.3) pour Mac Intel |

```sh
npm install
node scripts/preparer-cache.js     # composants LaTeX à livrer (quelques minutes la première fois)
npm start                          # lancer l'appli
npm test                           # tests du convertisseur
npx electron test/interface.js sortie-test   # test de toute l'appli, fenêtre cachée
npm run dist:win                   # construire la version Windows dans dist/
npm run dist:mac                   # puis la version Mac
```

| Fichier | Rôle |
|---|---|
| `src/markdown.js`, `convertisseur.js`, `courbe.js`, `expression.js` | Markdown → LaTeX |
| `src/latex.js` | Préambule : couleurs, encadrés, polices |
| `src/compilateur.js` | Lance Tectonic, traduit les erreurs, retrouve la ligne Markdown |
| `src/main.js`, `preload.js`, `renderer/` | Fenêtre, fichiers, interface |
| `src/renderer/modeles.js` | Modèles de documents, menus, aide-mémoire |

Pour publier une version : change `version` dans `package.json`, mets à jour `docs/notes-version.md`, puis pousse une étiquette `v1.2.3`. GitHub construit, teste et publie les deux versions.

Electron reste en version 32, la dernière compatible avec macOS 10.15.

## Composants utilisés

[Electron](https://www.electronjs.org), [Tectonic](https://tectonic-typesetting.github.io), [markdown-it](https://github.com/markdown-it/markdown-it), [highlight.js](https://highlightjs.org), [PDF.js](https://mozilla.github.io/pdf.js/) et [CodeMirror 5](https://codemirror.net/5/), ainsi que des packages et polices LaTeX issus de TeX Live. Chacun garde sa propre licence.
