// Lot PP1 (23/12/2026) : relevé PayPal de l'exercice (export CSV du dossier config/perso.json › releves.paypal.dossier) → versements Airbnb
// reçus, rangés en faits, et jeu « paypal » (compta/faits/paypal.js), sur demande du robot « Comptes intermédiaires » (POST
// /api/compta?op=paypalfaits&an=AAAA), après le jeu « airbnb ». Lot PP2 : même fichier, lu une seule fois, rangé aussi en jeu « paypal-banque »
// (virements avec la banque et achat payé, compta/faits/paypal-banque.js), jugé à jour à part. Même fichier, mêmes réglages et même jeu « airbnb » = rien relu ni écrit.
// Le texte du relevé n'est pas gardé : il porte les autres dépenses personnelles. Réponse en nombres seulement (journal public).
import { creerFaits, stockageQgEtat } from './_faits.js';
import { PERSO } from './_config.js';
import { lireDossier } from './_compta_journal.js';
import { telechargerItem } from './_compta_intermediaires.js';
import { REGLES_PAYPAL_BANQUE, VERSION_PAYPAL_BANQUE, jeuPaypalBanque } from '../compta/faits/paypal-banque.js';
import { REGLES_PAYPAL, VERSION_PAYPAL, choisirReleve, jeuPaypal, lirePaypal } from '../compta/faits/paypal.js';

const canon = (/** @type {any} */ x) => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

/**
 * @param {string} at @param {number} an
 * @param {{ faits?: ReturnType<typeof creerFaits>, lister?: typeof lireDossier, telecharger?: typeof telechargerItem, dossier?: string, regles?: any, reglesBanque?: any, maintenant?: Date }} [d]
 */
export async function rangerPaypal(at, an, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const t0 = Date.now(), r = d.regles || REGLES_PAYPAL, rb = d.reglesBanque || REGLES_PAYPAL_BANQUE, dossier = d.dossier ?? /** @type {any} */ (PERSO.releves && PERSO.releves.paypal || {}).dossier;
  if (!dossier) return { ok: false, absent: true, erreur: 'dossier PayPal absent de la configuration' };
  const faits = d.faits || creerFaits(stockageQgEtat());
  const listes = await Promise.all([dossier, `${dossier}/${an}`, `${dossier}/${an + 1}`].map((x) => (d.lister || lireDossier)(at, x)));
  const { releve, nonReconnus } = choisirReleve(listes.flatMap((l) => l.fichiers), an, r);
  if (!releve) return { ok: false, absent: true, nomsNonReconnus: nonReconnus, erreur: 'aucun relevé PayPal de l\'exercice' };
  const [actif, banque, airbnb] = await Promise.all([faits.jeuActif('paypal', an), faits.jeuActif('paypal-banque', an), faits.jeuActif(r.jeu_versements, an)]);
  if (!airbnb) return { ok: false, erreur: 'jeu « airbnb » de l\'exercice absent' };
  const reponse = (/** @type {any} */ v, /** @type {any} */ b, /** @type {any} */ plus) => ({ ok: true, versements: v.versements.length, nonRetrouves: v.non_retrouves_paypal, horsLoyer: v.hors_loyer, aProuver: v.a_prouver.length, complet: v.complet, virementsBanque: b.mouvements.length, virementsAProuver: b.a_prouver.length, nomsNonReconnus: nonReconnus, ...plus, ms: Date.now() - t0 });
  const v = actif && actif.valeur, b = banque && banque.valeur;
  const aJour = (/** @type {any} */ x, /** @type {string} */ version, /** @type {any} */ regles) => !!x && !!releve.modifie && x.version_code === version && canon(x.config) === canon(regles) && x.docs[0].id === releve.id && x.docs[0].modifie === releve.modifie && x.docs[0].nom === releve.nom;
  if (aJour(v, VERSION_PAYPAL, r) && v.jeu_versements === airbnb.cle && aJour(b, VERSION_PAYPAL_BANQUE, rb)) return reponse(v, b, { deja: true, ecrites: 0 });
  const octets = await (d.telecharger || telechargerItem)(at, releve.id);
  const fichier = { octets, nom: releve.nom, id: releve.id, modifie: releve.modifie }, quand = d.maintenant || new Date();
  const lu = lirePaypal(fichier, an, releve, r), { jeu, fin } = jeuPaypal(an, lu, releve, airbnb, quand, r), pb = jeuPaypalBanque(an, fichier, releve, lu.nombres, quand, rb);
  const connus = await faits.lire([lu.doc[0], pb.doc[0]]);
  const x = await faits.ajouter([...[lu.doc, pb.doc].filter(([k]) => !connus.has(k)), ...lu.faits, ...pb.faits, jeu, pb.jeu, ...(actif && actif.cle === jeu[0] ? [] : [fin]), ...(banque && banque.cle === pb.jeu[0] ? [] : [pb.fin])]);
  return reponse(jeu[1], pb.jeu[1], { deja: false, ecrites: x.ecrites });
}
