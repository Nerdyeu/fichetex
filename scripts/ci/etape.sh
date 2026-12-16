#!/bin/bash
# Lance une commande ; si elle échoue, affiche la fin de sa sortie dans le résumé GitHub.
set -o pipefail
journal=$(mktemp)
"$@" 2>&1 | tee "$journal"
code=$?
if [ $code -ne 0 ]; then
  fin=$(tail -n 30 "$journal" | cut -c1-400 | sed -e 's/%/%25/g' | awk '{printf "%s%%0A", $0}' | tr -d '\r')
  echo "::error title=Échec de « $(basename "$1") ${2:-} »::$fin"
fi
exit $code
