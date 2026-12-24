// Lot PP2 (24/12/2026) : virements entre le compte PayPal et la banque, et achat que chaque virement venu de la banque paie. Fonctions pures.
// Cas : docs/lancements/LOT-PP2.json ; libellés : config/paypal-banque.json. Même relevé et même lecture que compta/faits/paypal.js, dans un
// jeu à part : les lecteurs du jeu « paypal » ne changent pas.
//  - l'achat d'un virement = la seule ligne nommée, négative et terminée de la même date, heure et fuseau, hors blocage ; sinon aucun choix ;
//  - un remboursement postérieur du même marchand, pas plus grand que l'achat, est gardé avec lui, sans nom ; l'achat reste « à prouver » ;
//  - vie privée : aucune autre ligne n'est gardée, ni nommée ; un don n'a jamais de nom. Un fait rangé ne change plus :
//    toute liste de config/paypal-banque.json qui change = version du lecteur montée (config/lecteurs.json) ;
//  - ce jeu ne dit rien de la ligne de banque en face, ni d'aucun compte.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { lireCsvPaypal } from '../../api/_paypal.js';
import { cleDoc, cleFait, cleFin, cleJeu } from '../../api/_faits.js';
import { texteDesOctets } from './fec.js';
import { raisonsReleve } from './paypal.js';

const req = createRequire(import.meta.url);
export const VERSION_PAYPAL_BANQUE = req('../../config/lecteurs.json')['paypal-banque'];
export const REGLES_PAYPAL_BANQUE = req('../../config/paypal-banque.json');
const ROBOT = 'paypal-banque';
const sha = (/** @type {string | Buffer} */ x) => createHash('sha256').update(x).digest('hex');
const plat = (/** @type {any} */ s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, '\'').toLowerCase().replace(/\s+/g, ' ').trim();
const dans = (/** @type {string[]} */ liste, /** @type {any} */ x) => liste.some((y) => plat(y) === plat(x));
const cents = (/** @type {number | null | undefined} */ x) => (x === null || x === undefined ? null : Math.round(x * 100));
/** même date, même heure et même fuseau imprimés ; null si l'heure ne se lit pas @param {any} l */
const moment = (l) => (l.date && /^\d\d:\d\d(:\d\d)?$/.test(l.heure) ? `${l.date}|${l.heure}|${l.fuseau}` : null);
const apres = (/** @type {any} */ a, /** @type {any} */ b) => `${a.date} ${a.heure}` > `${b.date} ${b.heure}`;

/** raison propre au virement, sans regarder l'achat @param {any} l @param {any} regle @param {string} sens @param {number} memes @param {any} r */
function raisonVirement(l, regle, sens, memes, r) {
  const montant = /** @type {number} */ (cents(l.montant)), frais = cents(l.frais), total = cents(l.total);
  return [l.devise !== r.devise && 'devise différente de celle de la configuration', (sens === 'depuis-banque' ? montant <= 0 : montant >= 0) && 'sens inattendu',
    !dans(regle.etats, l.etat) && 'état du virement non reconnu', frais === null || total === null ? 'frais ou total illisible' : montant + frais !== total ? 'montant et frais différents du total' : frais !== 0 && 'frais retenus par PayPal',
    !l.id ? 'numéro de transaction absent' : memes > 1 && 'transaction en double'].filter(Boolean);
}

/**
 * L'achat payé par un virement venu de la banque.
 * @param {any} l @param {any[]} lignes @param {any} r @returns {{ achat: any | null, conversion: any | null, remboursements: any[], raisons: string[] }}
 */
function achatDe(l, lignes, r) {
  const rien = (/** @type {string} */ raison) => ({ achat: null, conversion: null, remboursements: [], raisons: [raison] }), m = moment(l);
  if (!m) return rien('heure du virement illisible');
  const memeMoment = lignes.filter((x) => x !== l && moment(x) === m), nommees = memeMoment.filter((x) => x.nom && !dans(r.types_blocage, x.type) && !dans(r.types_remboursement, x.type));
  const illisible = nommees.some((x) => x.montant === null), achats = nommees.filter((x) => x.montant < 0 && dans([...r.etats_achat, ...r.etats_achat_rembourse], x.etat));
  if (illisible || achats.length > 1 || memeMoment.some((x) => dans([r.depuis_banque.type], x.type))) return rien('plusieurs opérations à la même heure');
  if (!achats.length) return rien('achat payé par ce virement non trouvé');
  const achat = achats[0], conversions = achat.devise === r.devise ? [] : memeMoment.filter((x) => !x.nom && dans([r.type_conversion], x.type) && x.devise === r.devise && x.montant < 0), conversion = conversions.length === 1 ? conversions[0] : null;
  const remboursements = lignes.filter((x) => x.date && x.montant > 0 && x.montant <= -achat.montant && plat(x.nom) === plat(achat.nom) && x.devise === achat.devise && dans(r.types_remboursement, x.type) && dans(r.etats_achat, x.etat) && apres(x, achat));
  const paye = achat.devise === r.devise ? achat : conversion;
  return { achat, conversion, remboursements, raisons: /** @type {string[]} */ ([!paye && 'contre-valeur en euros non lue', paye && l.montant > -paye.montant && 'virement plus grand que l\'achat',
    (remboursements.length || dans(r.etats_achat_rembourse, achat.etat)) && 'remboursement possible du marchand'].filter(Boolean)) };
}

/**
 * Jeu « paypal-banque » de l'exercice, avec ses faits. Lève une erreur si ce n'est pas un export PayPal.
 * @param {number} an @param {{ octets: Buffer, nom: string, id: string, modifie?: string | null }} f
 * @param {{ id: string, nom: string, modifie: string | null, du: string, au: string, tire: string | null }} releve @param {any} nombres lirePaypal › nombres, sur le même fichier
 * @param {Date} maintenant @param {any} [r]
 */
export function jeuPaypalBanque(an, f, releve, nombres, maintenant, r = REGLES_PAYPAL_BANQUE) {
  const texte = texteDesOctets(f.octets), rows = lireCsvPaypal(texte);
  if (!rows) throw new Error('ce n\'est pas un export d\'activité PayPal');
  const docSha = sha(f.octets), texteSha = sha(texte);
  const lignes = rows.map((/** @type {any} */ l, /** @type {number} */ i) => ({ ...l, rang: i + 1 }));
  /** @type {Map<string, any>} */ const faits = new Map();
  const garder = (/** @type {any} */ l, /** @type {boolean} */ nommer) => {
    const cle = cleFait({ type: ROBOT, sha: docSha, page: 1, rang: l.rang, version: VERSION_PAYPAL_BANQUE });
    faits.set(cle, { date: l.date, montant: cents(l.montant), devise: l.devise, tiers_imprime: nommer ? l.nom || null : null, reference: l.id || null, texte_sha: texteSha,
      champs: { type: l.type, etat: l.etat, heure: l.heure, fuseau: l.fuseau, frais: cents(l.frais), total: cents(l.total) } });
    return cle;
  };
  const regleDe = (/** @type {any} */ l) => (dans([r.depuis_banque.type], l.type) ? { regle: r.depuis_banque, sens: 'depuis-banque' } : dans([r.vers_banque.type], l.type) ? { regle: r.vers_banque, sens: 'vers-banque' } : null);
  const virements = lignes.filter((/** @type {any} */ l) => regleDe(l) && l.date && l.date.startsWith(`${an}-`) && l.montant !== null);
  const mouvements = virements.map((/** @type {any} */ l) => {
    const { regle, sens } = /** @type {any} */ (regleDe(l)), a = sens === 'depuis-banque' ? achatDe(l, lignes, r) : { achat: null, conversion: null, remboursements: [], raisons: [] };
    const raisons = [...raisonVirement(l, regle, sens, virements.filter((/** @type {any} */ x) => x.id === l.id).length, r), ...a.raisons], nommer = !!a.achat && !dans(r.types_don, a.achat.type);
    return { fait: garder(l, false), date: l.date, sens, montant: cents(l.montant),
      achat: a.achat && { fait: garder(a.achat, nommer), marchand: nommer ? a.achat.nom : null, type: a.achat.type, montant: cents(a.achat.montant), devise: a.achat.devise,
        contre_valeur: a.conversion && { fait: garder(a.conversion, false), montant: cents(a.conversion.montant) }, remboursements: a.remboursements.map((x) => ({ fait: garder(x, false), date: x.date, montant: cents(x.montant) })) },
      raison: raisons.join(' ; ') || null };
  }).sort((/** @type {any} */ a, /** @type {any} */ b) => a.date.localeCompare(b.date) || a.fait.localeCompare(b.fait));
  const aProuver = [...raisonsReleve(releve, an, nombres), ...mouvements.filter((/** @type {any} */ x) => x.raison).map((/** @type {any} */ x) => ({ fait: x.fait, raison: x.raison }))];
  const doc = /** @type {[string, any]} */ ([cleDoc(docSha, VERSION_PAYPAL_BANQUE), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: null, origine: 'tableur', version_code: VERSION_PAYPAL_BANQUE, texte_sha: texteSha }]);
  const contenu = {
    regle: 'virements entre PayPal et la banque ; achat payé = seule opération nommée et terminée de la même date, heure et fuseau, sinon aucun choix ; aucune autre ligne du compte n\'est gardée ; la ligne de banque en face n\'est pas cherchée ici',
    version_code: VERSION_PAYPAL_BANQUE, config: r, docs: [{ doc: doc[0], id: releve.id, nom: releve.nom, modifie: releve.modifie }], periode: { du: releve.du, au: releve.au },
    mouvements, a_prouver: aProuver, complet: !aProuver.length
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu(ROBOT, an, contenu), contenu]);
  return { doc, faits: /** @type {[string, any][]} */ ([...faits]), jeu, fin: /** @type {[string, any]} */ ([cleFin(ROBOT, an, maintenant), { jeu: jeu[0], version_code: VERSION_PAYPAL_BANQUE, lignes: mouvements.length }]) };
}
