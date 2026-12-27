// Lot dette-carte-2 (étape 77, a5 ; fiche docs/lancements/LOT-dette-carte-2.json) : dette d'une carte à DÉBIT DIFFÉRÉ au 31/12.
// Un achat de l'exercice clos prélevé après le 31/12 est une dette à cette date (choix lmnp-journal-passage : date d'achat du relevé).
// Ce module n'écrit rien : il dit, par compte, si cette dette est nulle, avec les prélèvements lus qui le montrent.
//  - lit seulement ce qui est rangé : jeux « releves » de l'exercice et du suivant, faits « carte » (compta/faits/releves.js) ;
//  - « nulle » : tous les prélèvements lus après le 31/12 ont leur détail complet, daté après le 31/12 ;
//  - « a-ecrire » : au moins un achat ou un avoir daté de l'exercice clos (nommé), même si le total est nul ;
//  - « inconnue » : quoi que ce soit manque ou se contredit (raisons dites) ; « sans-carte » : aucune carte à débit différé.
// Portée : la date d'achat imprimée par la banque. Un service de l'exercice payé par carte en janvier relève des charges à payer.
// Jamais de montant, de libellé ni de numéro de carte dans la réponse. Fonction pure.
import { avecAnnee } from './releves.js';

/** normal tant que l'exercice suivant n'est pas fini, ou pour un compte fermé pendant cet exercice (textes de jeuReleves) */
export const NORMAL_EN_COURS = new Set(['fin d\'année non couverte', 'solde au 31/12 non calculé : relevés de l\'année incomplets',
  'compte ouvert ou fermé en cours d\'année : solde au 31/12 pas encore codé']);
const GRAVITE = ['sans-carte', 'nulle', 'a-ecrire', 'inconnue'];
const PORTEE = 'selon la date d\'achat imprimée par la banque ; un service de l\'exercice payé par carte ensuite relève des charges à payer';
const estDate = (/** @type {unknown} */ d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const jeuLisible = (/** @type {any} */ j) => !!j && typeof j === 'object' && [j.comptes, j.docs, j.a_prouver].every((l) => Array.isArray(l) && l.every((/** @type {any} */ x) => x && typeof x === 'object'))
  && j.comptes.every((/** @type {any} */ c) => typeof c.compte === 'string' && Array.isArray(c.cartes) && Array.isArray(c.releves) && [...c.cartes, ...c.releves].every((/** @type {any} */ x) => x && typeof x === 'object'));

/** relevés de l'exercice suivant qui ont un prélèvement de carte après le 31/12 : documents dont les faits sont à lire
 * @param {number} an @param {any} suivant */
export function docsDetteCarte(an, suivant) {
  if (!jeuLisible(suivant)) return [];
  return [...new Set(suivant.comptes.flatMap((/** @type {any} */ c) => c.cartes.filter((/** @type {any} */ k) => !(estDate(k.preleve_le) && k.preleve_le <= `${an}-12-31`)).map((/** @type {any} */ k) => String(k.doc))))];
}

/**
 * Achats d'un prélèvement, relus dans les faits et comparés à ce que le jeu a compté.
 * @param {any} k carte du jeu @param {any} doc fiche du relevé dans le jeu @param {[string, any][] | undefined} faits
 * @returns {{ raison: string } | { achats: { fait: string, date: string, page: number | null }[] }}
 */
function lireBloc(k, doc, faits) {
  if (!estDate(k.preleve_le) || !Number.isSafeInteger(k.preleve)) return { raison: 'prélèvement de carte illisible' };
  if (k.somme_egale !== true || !Number.isInteger(k.ligne_rang)) return { raison: 'détail de carte différent du prélèvement' };
  if (!doc || !Array.isArray(faits)) return { raison: 'détail de carte non rangé' };
  const du = faits.filter(([, v]) => v && v.champs && v.champs.bloc === k.bloc && v.texte_sha === doc.texte_sha);
  const preleves = du.filter(([, v]) => v.champs.etiquette === 'preleve'), ops = du.filter(([, v]) => v.champs.etiquette === 'achat');
  if (preleves.length !== 1 || preleves[0][1].date !== k.preleve_le || preleves[0][1].montant !== k.preleve) return { raison: 'prélèvement rangé différent du jeu des relevés' };
  if (!ops.length || ops.length !== k.achats || !ops.every(([, v]) => Number.isSafeInteger(v.montant)) || ops.reduce((s, [, v]) => s + v.montant, 0) !== k.preleve) return { raison: 'détail de carte rangé différent du jeu des relevés' };
  const achats = [];
  for (const [fait, v] of ops) {
    const date = /^\d\d[./]\d\d$/.test(String(v.periode_imprimee)) ? avecAnnee(String(v.periode_imprimee), k.preleve_le) : null;
    if (!estDate(date)) return { raison: 'jour d\'achat de carte illisible' };
    achats.push({ fait, date: String(date), page: Number.isInteger(v.champs.page) ? v.champs.page : null });
  }
  return { achats };
}

/** @param {number} an @param {string} id @param {any} clos @param {any} suivant @param {Map<string, [string, any][]>} faits */
function jugerCompte(an, id, clos, suivant, faits) {
  const fin = `${an}-12-31`, limite = `${an + 1}-02-28`;
  const de = (/** @type {any} */ j) => { const l = j.comptes.filter((/** @type {any} */ c) => c.compte === id); return l.length === 1 ? l[0] : null; };
  const a = de(clos), b = de(suivant);
  /** @type {Set<string>} */ const raisons = new Set();
  /** @type {{ releve: string, preleve_le: string, pages: number[], achats: number }[]} */ const sources = [];
  /** @type {{ fait: string, date: string, page: number | null, preleve_le: string }[]} */ const achats = [];
  const avant = a ? a.cartes.filter((/** @type {any} */ k) => !(estDate(k.preleve_le) && k.preleve_le > fin)) : [];
  const apres = b ? b.cartes.filter((/** @type {any} */ k) => !(estDate(k.preleve_le) && k.preleve_le <= fin)) : [];
  const dates = b ? b.releves.map((/** @type {any} */ r) => r.au).filter(estDate).sort() : [];
  const lu = dates.length ? dates[dates.length - 1] : null;
  const dits = (/** @type {any} */ j) => j.a_prouver.filter((/** @type {any} */ x) => x.compte === id).map((/** @type {any} */ x) => String(x.raison));
  // compte ouvert après le 31/12, ou fermé avant sans aucune carte (dates de config gardées dans le jeu) : aucune dette possible
  const conf = (/** @type {any} */ j) => ((j.config && Array.isArray(j.config.comptes) && j.config.comptes.find((/** @type {any} */ c) => c && c.id === id)) || {});
  const cachee = dits(clos).some((/** @type {string} */ r) => /carte|non envoyé|journal/.test(r)); // exercice clos : ce qui peut cacher une carte
  const ouvert = conf(suivant).debut, ferme = conf(clos).fin, arret = conf(suivant).fin;
  // lu jusqu'à la date voulue, ou jusqu'à la fermeture du compte
  const jusque = (/** @type {string} */ d) => !!lu && (lu >= d || (estDate(arret) && arret > fin && lu >= arret));
  const couverture = jusque(limite);
  if ((!a && estDate(ouvert) && ouvert > fin) || (!b && a && !avant.length && !cachee && a.chaine === true && estDate(ferme) && ferme <= fin && a.releves.some((/** @type {any} */ r) => estDate(r.au) && r.au >= ferme))) return { compte: id, etat: 'sans-carte', lu_jusqu_au: lu, couverture: true, sources, achats, raisons: [] };
  if (!a) raisons.add('compte absent des relevés de l\'exercice clos');
  if (!b) raisons.add('compte absent des relevés de l\'exercice suivant');
  if (a && (a.chaine !== true || a.fin_couverte !== true)) raisons.add('relevés de l\'exercice clos incomplets');
  if (cachee) raisons.add('relevés de l\'exercice clos à prouver');
  if (dits(suivant).some((/** @type {string} */ r) => !NORMAL_EN_COURS.has(r))) raisons.add('relevés de l\'exercice suivant à prouver');
  if (b && (b.chaine !== true || b.debut_couvert !== true || !lu || lu <= fin)) raisons.add('relevés de l\'exercice suivant non enchaînés depuis le 1er janvier');
  if (avant.length && !apres.length) raisons.add('carte sans aucun prélèvement lu dans l\'exercice suivant');
  else if (avant.length && !couverture) {
    const mois = avant.map((/** @type {any} */ k) => String(k.preleve_le).slice(0, 7)).sort().pop();
    const dernier = avant.filter((/** @type {any} */ k) => String(k.preleve_le).startsWith(String(mois))).length;
    if (apres.filter((/** @type {any} */ k) => String(k.preleve_le).startsWith(`${an + 1}-01-`)).length < dernier) raisons.add('prélèvement de carte de janvier pas encore lu');
  }
  // carte ouverte en décembre : son premier prélèvement arrive fin janvier
  if (!avant.length && !apres.length && !jusque(`${an + 1}-01-31`)) raisons.add('relevés de l\'exercice suivant pas encore lus jusqu\'au 31 janvier');
  for (const k of apres) {
    const docs = suivant.docs.filter((/** @type {any} */ d) => d.doc === k.doc), r = lireBloc(k, docs.length === 1 ? docs[0] : null, faits.get(String(k.doc)));
    if ('raison' in r) { raisons.add(`${r.raison} (relevé ${String(k.doc).split(':')[1]?.slice(0, 8) ?? '?'})`); continue; }
    sources.push({ releve: String(k.doc), preleve_le: k.preleve_le, pages: [...new Set(r.achats.flatMap((x) => (x.page === null ? [] : [x.page])))].sort((x, y) => x - y), achats: r.achats.length });
    for (const x of r.achats) if (x.date <= fin) achats.push({ ...x, preleve_le: k.preleve_le });
  }
  const etat = raisons.size ? 'inconnue' : achats.length ? 'a-ecrire' : apres.length ? 'nulle' : 'sans-carte';
  return { compte: id, etat, lu_jusqu_au: lu, couverture, sources, achats, raisons: [...raisons].sort() };
}

/**
 * @param {number} an exercice clos
 * @param {{ clos: any, suivant: any, faits: Map<string, [string, any][]>, aujourdhui: string }} e jeux « releves » de an et an + 1,
 *   faits « carte » par relevé (docsDetteCarte), date du jour AAAA-MM-JJ
 */
export function detteCarte(an, { clos, suivant, faits, aujourdhui }) {
  const inconnue = (/** @type {string} */ raison) => ({ an, etat: 'inconnue', couverture: false, portee: PORTEE, comptes: [], raisons: [raison] });
  if (!Number.isSafeInteger(an) || !estDate(aujourdhui)) return inconnue('exercice ou date du jour illisible');
  if (aujourdhui <= `${an}-12-31`) return inconnue('exercice pas fini');
  if (!clos || !suivant) return inconnue(`relevés de l'exercice ${clos ? 'suivant' : 'clos'} non rangés`);
  if (!jeuLisible(clos) || !jeuLisible(suivant)) return inconnue('jeu des relevés illisible');
  const ids = [...new Set([...clos.comptes, ...suivant.comptes].map((/** @type {any} */ c) => String(c.compte)))].sort();
  if (!ids.length) return inconnue('aucun compte dans les relevés');
  const comptes = ids.map((id) => jugerCompte(an, id, clos, suivant, faits));
  const etat = GRAVITE[Math.max(...comptes.map((c) => GRAVITE.indexOf(c.etat)))];
  return { an, etat, couverture: comptes.every((c) => c.couverture), portee: PORTEE, comptes, raisons: comptes.flatMap((c) => c.raisons.map((r) => `${c.compte} : ${r}`)) };
}
