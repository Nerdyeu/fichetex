---
titre: Les circuits RC
matière: Physique appliquée
auteur: Élève Test
classe: BTS 2
date: 16 décembre 2026
type: cours
couleur: bleu
sommaire: oui
---

# Charge d'un condensateur

Un **condensateur** stocke une *charge* : $q = C \times u_C$, avec ==la capacité C== en farads. Prix : 10 € soit 100 % & plus_ou_moins #1 ~ {test} \ "guillemets".
Ligne à 10:30 avec `un_code/inline(x) ; --option` et un [lien](https://example.com/a_b?c=1&d=2#e%20f), ~~barré~~. Symboles : α → β ≤ 3, 5 m², H₂O, 20 °C, ✓.

::: definition Constante de temps
La constante de temps vaut $\tau = RC$, en secondes.
:::

$$ u_C(t) = E \left(1 - e^{-t/\tau}\right) $$ {#eq:charge}

Voir l'équation [](#eq:charge).

$$
i(t) &= C \frac{\dd u_C}{\dd t} \\
     &= \frac{E}{R} e^{-t/\tau}

$$

::: théorème Loi des mailles
La somme des tensions est nulle : $\sum u_k = 0$, soit $3,14 \in \R$.
:::

```circuit Circuit RC série
\draw (0,0) to[V, v=$E$] (0,3) to[R, l=$R$, i>^=$i$] (4,3) to[C, l_=$C$, v^=$u_C$] (4,0) -- (0,0);
```

## Courbes

```courbe
titre: Charge et décharge
x: temps (s)
y: tension (V)
domaine: 0 : 5
f: 5(1 - e^(-x)) | charge
f: 5e^(-x) | décharge
```

```courbe
domaine: -5:5
limites y: -10 : 10
f: tan(x)
```

```courbe
x: $t$ (ms)
y: $u$ (V)
csv: mesures.csv
```

```tikz Réseau
\node[draw,rounded corners] (a) {PC};
\node[draw,rounded corners,right=2cm of a] (b) {Switch};
\draw[->] (a) -- node[above]{Ethernet} (b);
```

# Code et tableaux

```python Calcul de la charge
import math

def charge(t, E=5.0, tau=1.0):
    """Tension aux bornes ; du condensateur {t}"""
    # commentaire : é à ç \n $x$ % ~ ^
    return E * (1 - math.exp(-t / tau))  # une ligne vraiment longue pour vérifier que le retour à la ligne automatique fonctionne bien
```

```sql
SELECT nom, prix FROM produits WHERE prix >= 10 AND nom LIKE 'a%';
```

| Temps | Tension | Remarque |
|:------|--------:|:--------:|
| 0     | 0,00    | départ   |
| τ     | 3,16    | 63 %     |

| Protocole | Rôle détaillé | Exemple d'utilisation |
|---|---|---|
| DHCP | Attribue automatiquement une adresse IP aux machines du réseau | Une box internet à la maison |
| DNS | Traduit un nom de domaine en adresse IP | Ouvrir un site web |

::: exemple
- premier point
  - sous-point
- [crochets] en tête
- [x] fait
- [ ] à faire

1. un
2. deux
   1. deux a

> Une citation.
:::

::: methode Tracer une tangente
Texte.
:::
::: retenir
Texte.
:::
::: attention
Texte.
:::
::: remarque
Texte.
:::

![Une image de test](logo.png){largeur=30%}

---

::: exercice Calcul de $\tau$ (4 points)
On donne $R = \qty{10}{\kilo\ohm}$ et $C = \qty{100}{\micro\farad}$.

1. Calculer $\tau$.
2. Au bout de combien de temps $u_C > 0,99 E$ ?

::: solution
1. $\tau = RC = 1$ s.
2. Environ $5\tau$.

```python
print(10e3 * 100e-6)
```
:::
:::
