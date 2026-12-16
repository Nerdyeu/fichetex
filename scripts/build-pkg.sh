#!/bin/bash
# À lancer sur un Mac : build-pkg.sh <dossier contenant FicheTeX.app> <sortie.pkg>
# Le .pkg copie FicheTeX dans Applications, puis l'ouvre.
set -euo pipefail
racine="$1"; sortie="$2"; app="$racine/FicheTeX.app"
version=$(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' "$app/Contents/Info.plist")
tmp=$(mktemp -d)

# Signature locale (gratuite, sans identité) : évite le message « l'application est endommagée ».
codesign --force --sign - "$app/Contents/Resources/tectonic"
codesign --force --deep --sign - "$app"
codesign --verify --deep --strict "$app"

pkgbuild --analyze --root "$racine" "$tmp/composants.plist" >/dev/null
# Sans cela, macOS mettrait à jour une autre copie de l'appli au lieu d'installer dans Applications.
/usr/libexec/PlistBuddy -c 'Set :0:BundleIsRelocatable false' "$tmp/composants.plist"

mkdir "$tmp/scripts"
cat > "$tmp/scripts/postinstall" <<'FIN'
#!/bin/bash
# Ouvre l'appli dans la session de la personne connectée (l'installateur tourne en administrateur).
u=$(stat -f %Su /dev/console)
if [ -n "$u" ] && [ "$u" != root ]; then
  launchctl asuser "$(id -u "$u")" sudo -u "$u" open /Applications/FicheTeX.app || true
fi
exit 0
FIN
chmod +x "$tmp/scripts/postinstall"

pkgbuild --root "$racine" --component-plist "$tmp/composants.plist" --scripts "$tmp/scripts" \
  --identifier fr.fichetex.app --version "$version" --install-location /Applications "$sortie"
ls -lh "$sortie"
