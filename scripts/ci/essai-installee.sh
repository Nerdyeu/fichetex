#!/bin/bash
# Démarre l'appli installée, fenêtre cachée, profil vierge et réseau coupé : elle doit produire un PDF toute seule.
app="$1"
[ -x "$app" ] || { echo "Appli introuvable : « $app »"; exit 1; }
profil=$(mktemp -d)
p="$profil"; command -v cygpath >/dev/null && p=$(cygpath -w "$profil")
export FICHETEX_INVISIBLE=1 HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 ALL_PROXY=http://127.0.0.1:9
"$app" --user-data-dir="$p" > "$profil/sortie.txt" 2>&1 &
pid=$!
for i in $(seq 180); do
  pdf=$(find "$profil/travail" -name document.pdf 2>/dev/null | head -1)
  if [ -n "$pdf" ]; then
    sleep 1; echo "PDF produit en $i s : $(wc -c < "$pdf") octets"
    kill $pid 2>/dev/null; exit 0
  fi
  sleep 1
done
echo "Aucun PDF au bout de 3 minutes"; tail -20 "$profil/sortie.txt"; find "$profil" -maxdepth 3 | head -30
kill $pid 2>/dev/null; exit 1
