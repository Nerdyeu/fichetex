"""Assemble FicheTeX.app (Mac Intel) à partir du zip officiel d'Electron.

Le zip est réécrit entrée par entrée : les liens symboliques et les droits d'exécution sont conservés,
ce que Windows ne sait pas faire en passant par des fichiers extraits.
Lancer d'abord scripts/preparer.js (fait par build-win.js).
"""
import json, plistlib, stat, sys, time, zipfile
from pathlib import Path

R = Path(__file__).resolve().parent.parent
NOM, ID = 'FicheTeX', 'fr.fichetex.app'
version = json.loads((R / 'package.json').read_text('utf8'))['version']
entree = R / 'vendor' / 'electron-v32.3.3-darwin-x64.zip'
sortie = R / 'dist' / 'FicheTeX-Mac-Intel.zip'
APP = f'{NOM}.app/'


def renommer(nom):
    nom = nom.replace('Electron.app/', APP, 1)
    if nom == f'{APP}Contents/MacOS/Electron':
        return f'{APP}Contents/MacOS/{NOM}'
    return nom.replace('Electron Helper', f'{NOM} Helper')


def plist_app(d):
    p = plistlib.loads(d)
    p.update(CFBundleName=NOM, CFBundleDisplayName=NOM, CFBundleExecutable=NOM, CFBundleIdentifier=ID, CFBundleIconFile='icone.icns',
             CFBundleShortVersionString=version, CFBundleVersion=version, CFBundleDevelopmentRegion='fr',
             LSApplicationCategoryType='public.app-category.education')
    p.pop('ElectronAsarIntegrity', None)
    return plistlib.dumps(p)


def plist_helper(d, nom):
    p = plistlib.loads(d)
    p.update(CFBundleName=nom, CFBundleDisplayName=nom, CFBundleExecutable=nom, CFBundleIdentifier=f'{ID}.helper')
    return plistlib.dumps(p)


def main():
    with zipfile.ZipFile(entree) as src, zipfile.ZipFile(sortie, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as dst:
        for i in src.infolist():
            if not i.filename.startswith('Electron.app/') or i.filename.endswith(('default_app.asar', 'Resources/electron.icns')):
                continue
            donnees = src.read(i)
            n = zipfile.ZipInfo(renommer(i.filename), i.date_time)
            n.create_system, n.external_attr = 3, i.external_attr
            lien = stat.S_ISLNK(i.external_attr >> 16)
            n.compress_type = zipfile.ZIP_STORED if lien or i.is_dir() else zipfile.ZIP_DEFLATED
            if n.filename == f'{APP}Contents/Info.plist':
                donnees = plist_app(donnees)
            elif ' Helper' in n.filename and n.filename.endswith('.app/Contents/Info.plist'):
                donnees = plist_helper(donnees, n.filename.split('/')[-3][:-4])
            dst.writestr(n, donnees)

        def ajouter(fichier, cible, mode=0o644):
            n = zipfile.ZipInfo(f'{APP}Contents/Resources/{cible}', time.localtime()[:6])
            n.create_system, n.external_attr = 3, (stat.S_IFREG | mode) << 16
            n.compress_type = zipfile.ZIP_DEFLATED
            dst.writestr(n, Path(fichier).read_bytes())

        for licence in ('LICENSE', 'LICENSES.chromium.html'):
            n = zipfile.ZipInfo(f'{APP}Contents/Resources/{licence}', time.localtime()[:6])
            n.create_system, n.external_attr, n.compress_type = 3, (stat.S_IFREG | 0o644) << 16, zipfile.ZIP_DEFLATED
            dst.writestr(n, src.read(licence))

        ajouter(R / 'assets/icone.icns', 'icone.icns')
        ajouter(R / 'vendor/mac/tectonic', 'tectonic', 0o755)
        for base, prefixe in ((R / 'dist/app', 'app'), (R / 'vendor/cache/bundles', 'cache-latex/bundles')):
            # Le format précompilé de Windows n'est pas livré : le Mac fabrique le sien au premier lancement.
            for f in sorted(base.rglob('*')):
                if f.is_file():
                    ajouter(f, f'{prefixe}/{f.relative_to(base).as_posix()}')
    print(sortie, f'{sortie.stat().st_size / 1e6:.0f} Mo')


if __name__ == '__main__':
    if not (R / 'dist/app/package.json').exists():
        sys.exit('Lance d\'abord : node scripts/preparer.js')
    main()
