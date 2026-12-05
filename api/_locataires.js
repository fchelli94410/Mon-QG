// Papiers des locataires (05/12/2026, exigence SEC2 ; spécifications techniques ST5, cas CP36) : pièce d'identité, avis d'impôt,
// dossier de location, garant, bulletins de salaire. Ils ne sont JAMAIS envoyés à une IA : la lecture (api/_pj.js lireContenu,
// api/_pieces.js lireUneFiche) les refuse avant tout téléchargement pour l'IA. Reconnus par leur nom ou leur dossier
// (motifs dans config/lmnp.json › locataires). Règle pure (tests/locataires.test.js).
import { LMNP } from './_config.js';

const cfg = LMNP.locataires || { partout: [], dansLmnp: [], dossierLmnp: '$^' };
const re = (l) => (l.length ? new RegExp(l.join('|'), 'i') : /$^/);
const PARTOUT = re(cfg.partout), DANS_LMNP = re(cfg.dansLmnp), LMNP_DOSSIER = new RegExp(cfg.dossierLmnp, 'i');
const net = (s) => String(s || '').normalize('NFC').replace(/[’‘]/g, "'");

/** @param {{ nom?: string, dossier?: string }} f */
export function estLocataire(f) {
  const nom = net(f && f.nom), dossier = net(f && f.dossier), chemin = `${dossier}/${nom}`;
  return PARTOUT.test(chemin) || (LMNP_DOSSIER.test(dossier) && DANS_LMNP.test(nom));
}
export const REFUS_LOCATAIRE = 'fichier de locataire : jamais envoyé à une IA (SEC2)';
