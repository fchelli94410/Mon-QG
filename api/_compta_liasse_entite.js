// Lot C2-2b2 (22/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c2-2b2.md v2 relu « pro ») : cases de la liasse IS
// calculées par l'appli (compta/faits/liasse-entite.js › casesEntite, seule source) rangées en jeu « liasse-appli-<e> », sur demande
// du robot « Journal de banque » (POST /api/compta?op=liasseentite&entite=E&an=AAAA, compta/preuves/pieces-entite.mjs). Lit la base
// seulement (jeux « journal-<e> » et « liasse-<e> » de l'exercice) ; aucun document relu. Réponse en compteurs seulement (journal
// public du robot) : aucun montant ni nom.
import { creerFaits, stockageQgEtat, cleJeu, cleFin } from './_faits.js';
import { journalDe } from '../compta/faits/journal.js';
import { casesEntite, VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';
import { LIASSE_IS } from './_config.js';

/**
 * @param {number} an @param {string} entite
 * @param {{ faits?: ReturnType<typeof creerFaits>, maintenant?: Date, cfg?: any }} [d]
 */
export async function rangerLiasseEntite(an, entite, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const E = String(entite || '').toUpperCase();
  if (!/^[A-Z][A-Z0-9]{1,19}$/.test(E)) return { ok: false, erreur: 'entité illisible' };
  const cfg = d.cfg || journalDe(E);
  if (!cfg) return { ok: false, erreur: 'entité sans configuration du journal' };
  const faits = d.faits || creerFaits(stockageQgEtat());
  const e = E.toLowerCase();
  const [jo, li] = await Promise.all([faits.jeuActif(`journal-${e}`, an), faits.jeuActif(`liasse-${e}`, an)]);
  const journal = jo && jo.valeur ? jo.valeur : null;
  // plaquette lue = une seule plaquette rangée et ses cases présentes ; sinon (aucune, deux) : non lue, ses raisons gardées
  const lv = li && li.valeur ? li.valeur : null;
  const lue = !!lv && Array.isArray(lv.docs) && lv.docs.length === 1 && !!lv.cases && Object.keys(lv.cases).length > 0;
  const r = casesEntite({ an, cfg, journal, liasse: lue ? lv : null, regles: LIASSE_IS });
  const aProuverPlaquette = lv && !lue && Array.isArray(lv.a_prouver) && lv.a_prouver.length ? [...lv.a_prouver] : r.a_prouver_plaquette;
  const contenu = {
    regle: 'cases de la liasse IS calculées depuis la balance du journal de l\'entité (casesEntite), comparées à la plaquette du cabinet (à comparer, jamais une preuve) ; statuts juste, a-prouver, ecart, erreur-cabinet, illisible',
    version_code: VERSION_LIASSE_ENTITE, entite: E, sources: { journal: jo ? jo.cle : null, liasse: li ? li.cle : null },
    controles: r.controles, causes_globales: r.causes_globales, cases: r.cases, compteur: r.compteur, a_prouver_plaquette: aProuverPlaquette
  };
  const mot = `liasse-appli-${e}`;
  const jeu = /** @type {[string, any]} */ ([cleJeu(mot, an, contenu), contenu]);
  const actif = await faits.jeuActif(mot, an);
  const deja = !!actif && actif.cle === jeu[0];
  const ecrites = deja ? 0 : (await faits.ajouter([jeu, [cleFin(mot, an, d.maintenant || new Date()), { jeu: jeu[0], version_code: VERSION_LIASSE_ENTITE, cases: Object.keys(r.cases).length }]])).ecrites;
  const p = r.compteur.par_statut;
  return {
    ok: true, deja, total: Object.keys(r.cases).length, justes: r.compteur.justes, a_prouver: p['a-prouver'], ecarts: p.ecart, illisibles: p.illisible,
    sans_cause: r.compteur.sans_cause, causes_globales: r.causes_globales.length, journal: !!journal, plaquette: lue, ecrites
  };
}
