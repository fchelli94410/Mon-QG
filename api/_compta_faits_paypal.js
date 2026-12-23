// Lot PP1 (23/12/2026) : relevé PayPal de l'exercice (export CSV du dossier config/perso.json › releves.paypal.dossier) → versements Airbnb
// reçus, rangés en faits, et jeu « paypal » (compta/faits/paypal.js), sur demande du robot « Comptes intermédiaires » (POST
// /api/compta?op=paypalfaits&an=AAAA), après le jeu « airbnb ». Même fichier, mêmes réglages et même jeu « airbnb » = rien relu ni écrit.
// Le texte du relevé n'est pas gardé : il porte les dépenses personnelles. Réponse en nombres seulement (journal public).
import { creerFaits, stockageQgEtat } from './_faits.js';
import { PERSO } from './_config.js';
import { lireDossier } from './_compta_journal.js';
import { telechargerItem } from './_compta_intermediaires.js';
import { REGLES_PAYPAL, VERSION_PAYPAL, choisirReleve, jeuPaypal, lirePaypal } from '../compta/faits/paypal.js';

const canon = (/** @type {any} */ x) => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

/**
 * @param {string} at @param {number} an
 * @param {{ faits?: ReturnType<typeof creerFaits>, lister?: typeof lireDossier, telecharger?: typeof telechargerItem, dossier?: string, regles?: any, maintenant?: Date }} [d]
 */
export async function rangerPaypal(at, an, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const t0 = Date.now(), r = d.regles || REGLES_PAYPAL, dossier = d.dossier ?? /** @type {any} */ (PERSO.releves && PERSO.releves.paypal || {}).dossier;
  if (!dossier) return { ok: false, absent: true, erreur: 'dossier PayPal absent de la configuration' };
  const faits = d.faits || creerFaits(stockageQgEtat());
  const listes = await Promise.all([dossier, `${dossier}/${an}`, `${dossier}/${an + 1}`].map((x) => (d.lister || lireDossier)(at, x)));
  const { releve, nonReconnus } = choisirReleve(listes.flatMap((l) => l.fichiers), an, r);
  if (!releve) return { ok: false, absent: true, nomsNonReconnus: nonReconnus, erreur: 'aucun relevé PayPal de l\'exercice' };
  const [actif, airbnb] = await Promise.all([faits.jeuActif('paypal', an), faits.jeuActif(r.jeu_versements, an)]);
  if (!airbnb) return { ok: false, erreur: 'jeu « airbnb » de l\'exercice absent' };
  const reponse = (/** @type {any} */ v, /** @type {any} */ plus) => ({ ok: true, versements: v.versements.length, nonRetrouves: v.non_retrouves_paypal, horsLoyer: v.hors_loyer, aProuver: v.a_prouver.length, complet: v.complet, nomsNonReconnus: nonReconnus, ...plus, ms: Date.now() - t0 });
  const v = actif && actif.valeur;
  if (v && releve.modifie && v.version_code === VERSION_PAYPAL && v.jeu_versements === airbnb.cle && canon(v.config) === canon(r) && v.docs[0].id === releve.id && v.docs[0].modifie === releve.modifie && v.docs[0].nom === releve.nom) return reponse(v, { deja: true, ecrites: 0 });
  const octets = await (d.telecharger || telechargerItem)(at, releve.id);
  const lu = lirePaypal({ octets, nom: releve.nom, id: releve.id, modifie: releve.modifie }, an, releve, r);
  const { jeu, fin } = jeuPaypal(an, lu, releve, airbnb, d.maintenant || new Date(), r);
  const connu = (await faits.lire([lu.doc[0]])).has(lu.doc[0]);
  const x = await faits.ajouter([...(connu ? [] : [lu.doc]), ...lu.faits, jeu, ...(actif && actif.cle === jeu[0] ? [] : [fin])]);
  return reponse(jeu[1], { deja: false, ecrites: x.ecrites });
}
