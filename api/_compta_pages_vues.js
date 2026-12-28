// Lot constat-pages-1 (28/12/2026) : op « pagesvues » du robot « Classement » (lecture seule). Faits « pages-vues » de la location
// meublée pour l'an (clé enregistre:lmnp:<an>:pages-vues:<empreinte>, rangés par noter_fait_lu, deux agents), lus par DÉBUT de clé
// (borné à MAX), revalidés un par un (compta/preuves/pages-vues.js › pagesVuesDeFaits). Réponse : empreintes et numéros de pages
// seulement (aucun texte, aucun montant). Panne : ok false, le robot fait comme sans fait.
import { rest } from './_compta_journal.js';
import { pagesVuesDeFaits } from '../compta/preuves/pages-vues.js';

const MAX = 2000;

/** @param {number} an @param {{ base?: (c: string) => Promise<any>, maintenant?: Date }} [o] */
export async function pagesVues(an, { base = rest, maintenant = new Date() } = {}) {
  if (!Number.isInteger(an) || an < 2000 || an > 2100) return { ok: false, erreur: 'année illisible' };
  try {
    const rangs = (await base(`qg_etat?select=cle,valeur&cle=like.${encodeURIComponent(`enregistre:lmnp:${an}:pages-vues:`)}*&order=cle&limit=${MAX}`)) || [];
    const { parEmpreinte, refuses } = pagesVuesDeFaits(rangs, an, maintenant);
    return { ok: true, faits: [...parEmpreinte].map(([empreinte, pages]) => ({ empreinte, pages })), refuses };
  } catch {
    return { ok: false, erreur: 'base indisponible' };
  }
}
