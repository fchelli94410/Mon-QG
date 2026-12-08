// 04/12 (Franck : « tous les documents 2025 sont fournis, ne plus jamais rien me redemander pour 2025 ») :
// une année close (config/lmnp.json › anneesCloses) ne demande plus rien à l'écran, ni dans « Mes comptes », ni dans le jeu.
// - case manquante ou à vérifier → « introuvable » grisée, marquée close (Claude la cherche et la clôt lui-même : etat_lmnp › a_clore)
// - plus de fichiers « à classer », plus d'alerte « dossier introuvable », plus de paiement à justifier
// Pur et testable (tests/annee-close.test.js).
import { poserStatuts } from './_verite.js'; // points 32 à 34 : statuts reposés après fermeture (introuvable close = non vérifiable)
const VIDE = () => ({ ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0 });

/** @param {any} data état calculé (etatLMNP ou etatGestion) @param {string|null|undefined} motif @returns {any} */
export function fermerAnnee(data, motif) {
  if (!motif || !data) return data;
  const groupes = data.biens || data.groupes || [];
  const total = { ...VIDE(), a_classer: 0 };
  for (const b of groupes) {
    b.aClasser = [];
    b.dossiersAbsents = [];
    b.compte = VIDE();
    for (const doc of b.docs || []) {
      doc.cases = (doc.cases || []).map((c) => (c.etat === 'manque' || c.etat === 'a_verifier' ? { ...c, etat: 'introuvable', close: true } : c));
      for (const c of doc.cases) b.compte[c.etat] = (b.compte[c.etat] || 0) + 1;
    }
    for (const k of Object.keys(b.compte)) total[k] = (total[k] || 0) + b.compte[k];
  }
  if (data.pointage) data.pointage = { ...data.pointage, aJustifier: [] };
  const controle = poserStatuts(groupes, data.maj || (data.controle && data.controle.le) || new Date().toISOString());
  return { ...data, total, controle, close: motif };
}
