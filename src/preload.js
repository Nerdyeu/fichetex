'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const APPELS = ['demarrage', 'memoriser', 'modifie', 'nouveau', 'ouvrir', 'enregistrer', 'abandonner', 'fermer', 'compiler',
  'exporterPdf', 'exporterTex', 'choisirFichier', 'importer', 'montrer', 'ouvrirPdf'];

const api = {
  mac: process.platform === 'darwin',
  surCommande: (f) => { ipcRenderer.on('commande', (_e, nom) => f(nom)); },
  surProgres: (f) => { ipcRenderer.on('progres', (_e, n) => f(n)); },
};
for (const nom of APPELS) {
  api[nom] = async (...args) => {
    const r = await ipcRenderer.invoke(nom, ...args);
    if (r.erreur) throw new Error(r.erreur);
    return r.valeur;
  };
}
contextBridge.exposeInMainWorld('fichetex', api);
