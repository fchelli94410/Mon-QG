// Réglages lus par les écrans (07/12/2026, exigence T13) : écrit public/reglages.js depuis config/ (profil, sociétés, rangement).
// Les pages n'écrivent plus le prénom, le nom des sociétés ni leurs dossiers : elles lisent window.QG_REGLAGES.
// Rien de secret : seulement ce que les écrans affichaient déjà (prénom, noms et couleurs des sociétés, dossier OneDrive).
// Usage : node scripts/reglages-client.mjs (écrit) ; tests/reglages-client.test.js vérifie que le fichier est à jour.
import fs from 'node:fs';
import { PROFIL, SOCIETES_TENUES, GESTION, BOITES } from '../api/_config.js';

export function reglagesClient() {
  const entites = ((BOITES.rangement || {}).entites || []);
  const societes = SOCIETES_TENUES.map((s) => {
    const g = GESTION.societes[s.id] || {}, e = entites.find((x) => x.entite === s.nom);
    return { id: s.id, nom: s.nom, court: s.court, principale: s.payeAbonnements, gerant: s.remunereGerant, dossier: e ? String(e.racine).split('/').pop() : '', ecran: g.ecran || {}, carte: g.carte || {} };
  });
  return { prenom: String(PROFIL.prenom || ''), nomComplet: String(PROFIL.nomComplet || ''), societes };
}
export const texteReglages = () => `// Fichier écrit par scripts/reglages-client.mjs depuis config/ : ne pas modifier à la main (T13).\nwindow.QG_REGLAGES = ${JSON.stringify(reglagesClient(), null, 1)};\n`;

if (import.meta.url === `file://${process.argv[1]}`) {
  fs.writeFileSync(new URL('../public/reglages.js', import.meta.url), texteReglages());
  console.log('public/reglages.js écrit');
}
