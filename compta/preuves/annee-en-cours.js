// Lot annee-en-cours-1 (23/12/2026, action 42) : ce qui peut manquer sans être un échec tant qu'un exercice n'est pas à juger.
// À juger = écrit dans config/annees-jugees.json › jugees, ou jour après la limite de l'année suivante : plus aucune excuse, les
// règles d'avant (31/12, FEC, grand livre) s'appliquent telles quelles. Trois absences datées sont excusées, rien d'autre : le relevé
// pas encore attendu (rythme du compte + délai, config/rythmes-releves.json), le FEC d'avant jamais rangé, le papier fiscal pas
// encore sorti. Fonctions pures, sans réseau.

/** @typedef {{ jugees: number[], limite: string }} ConfigAnnees */
/** @typedef {{ delai_jours: number, papiers_fiscaux: string, comptes: { id: string, rythme_mois: number }[] }} ConfigRythmes */

const jourExiste = (/** @type {any} */ d) => /^\d{4}-\d\d-\d\d$/.test(String(d)) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
/** AAAA-MM-JJ → JJ/MM/AAAA */
export const enFrancais = (/** @type {string} */ d) => d.split('-').reverse().join('/');

/** Jour du passage : simulé (AAAA-MM-JJ) ou celui de Paris ; illisible = erreur. @param {any} [demande] @param {Date} [maintenant] */
export function jourDuPassage(demande, maintenant = new Date()) {
  if (demande === undefined || demande === '') return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(maintenant);
  if (!jourExiste(demande)) throw new Error('date illisible (AAAA-MM-JJ attendu)');
  return String(demande);
}

/** Défauts de la config (liste vide = juste). @param {any} r @param {string[]} ids comptes suivis @returns {string[]} */
export function controlerRythmes(r, ids) {
  const d = [], l = Array.isArray(r && r.comptes) ? r.comptes : [];
  if (!r || !Number.isInteger(r.delai_jours) || r.delai_jours < 0 || r.delai_jours > 60) d.push('delai_jours : entier de 0 à 60 attendu');
  if (!r || !jourExiste(`2001-${r.papiers_fiscaux}`)) d.push('papiers_fiscaux : mois-jour attendu');
  for (const id of ids) if (l.filter((/** @type {any} */ c) => c.id === id).length !== 1) d.push(`${id} : un rythme et un seul attendu`);
  for (const c of l) {
    if (!ids.includes(c.id)) d.push(`${c.id} : compte non suivi`);
    if (!Number.isInteger(c.rythme_mois) || c.rythme_mois < 1 || c.rythme_mois > 12) d.push(`${c.id} : rythme_mois de 1 à 12 attendu`);
  }
  return d;
}

/** Exercice à juger : plus aucune excuse. @param {number} an @param {string} jour @param {ConfigAnnees} annees */
export const aJuger = (an, jour, annees) => annees.jugees.includes(an) || jour > `${an + 1}-${annees.limite}`;

/** n mois plus tard, ramené à la fin du mois (31/01 + 1 = 28 ou 29/02). @param {string} d @param {number} n */
export function plusMois(d, n) {
  const [a, m, j] = d.split('-').map(Number);
  const fin = new Date(Date.UTC(a, m - 1 + n + 1, 0));
  return new Date(Date.UTC(fin.getUTCFullYear(), fin.getUTCMonth(), Math.min(j, fin.getUTCDate()))).toISOString().slice(0, 10);
}

/** Jour au plus tard du relevé qui suit celui qui finit à « au ». @param {string} au @param {number} rythme @param {number} delai */
export const relevePlusTard = (au, rythme, delai) => new Date(Date.parse(plusMois(au, rythme)) + delai * 864e5).toISOString().slice(0, 10);

/**
 * Fin d'année non couverte, exercice pas encore à juger : relevé pas encore attendu (excuse) ou en retard / disparu (écart).
 * @param {{ compte: string, an: number, jour: string, dernier: string | null | undefined, base: string | null | undefined }} e
 *   dernier : fin du dernier relevé lu ; base : dernière fin de relevé en base pour ce compte (undefined = pas lue)
 * @param {ConfigRythmes} r @returns {{ attente: boolean, message: string }}
 */
export function releveAttendu(e, r) {
  const c = r.comptes.find((x) => x.id === e.compte);
  if (!c || controlerRythmes({ ...r, comptes: [c] }, [e.compte]).length) return { attente: false, message: 'rythme des relevés absent ou illisible (config/rythmes-releves.json)' };
  if (!e.dernier || !jourExiste(e.dernier)) return { attente: false, message: 'aucun relevé lu pour l\'année' };
  if (e.base === undefined) return { attente: false, message: 'dernier relevé en base non lu' };
  // relevé chargé puis disparu ou renommé : le dernier lu serait plus ancien et l'attente repartirait de lui
  if (e.base && e.base > e.dernier) return { attente: false, message: 'relevé déjà chargé, introuvable dans son dossier' };
  const limite = relevePlusTard(e.dernier, c.rythme_mois, r.delai_jours);
  if (e.jour > limite) return { attente: false, message: `relevé attendu au plus tard le ${enFrancais(limite)}, manquant` };
  const suite = `prochain attendu au plus tard le ${enFrancais(limite)}`;
  return { attente: true, message: c.rythme_mois === 1
    ? `${e.an} pas encore finie : relevés jusqu'au ${enFrancais(e.dernier)}, ${suite}`
    : `${e.an} pas encore finie : aucun relevé depuis le ${enFrancais(e.dernier)}, relevés espacés, absence non prouvée, ${suite}` };
}

/** FEC jamais reçu (dossier lu, aucun fichier, jamais rangé en base) : seul cas « manquant ». @param {any} f réponse de op=fecfaits */
export const fecManquant = (f) => !!f && f.ok === false && f.absent === true && f.jamais_range === true;

/** Avis ou déclaration absent avant sa date : jour au plus tard (JJ/MM/AAAA), sinon null. @param {number} an @param {string} jour @param {ConfigRythmes} r */
export function papierPasEncoreSorti(an, jour, r) {
  if (!r || !jourExiste(`2001-${r.papiers_fiscaux}`)) return null;
  const limite = `${an + 1}-${r.papiers_fiscaux}`;
  return jour <= limite ? enFrancais(limite) : null;
}

/**
 * Lot annee-sans-cabinet-1 : année tenue sans expert-comptable, donc sans FEC à comparer (config/lmnp.json › cabinet.dernierExercice).
 * Réglage absent ou illisible = on suppose un cabinet : rien n'est excusé.
 * @param {number} an @param {any} cabinet
 */
export const sansCabinet = (an, cabinet) => !!cabinet && Number.isInteger(cabinet.dernierExercice) && cabinet.dernierExercice >= 2000 && cabinet.dernierExercice <= 2999 && Number.isInteger(an) && an > cabinet.dernierExercice;

/**
 * Totaux non comparés, dit et non bloquant : aucun FEC servi au robot, le serveur a lu les dossiers sans en trouver, il n'a jamais été rangé et le serveur confirme
 * que l'année est sans cabinet. Tout autre cas (panne, FEC disparu, trouvé ou abîmé) reste un écart.
 * @param {any} f réponse de op=fec @param {any} faits réponse de op=fecfaits
 */
export const fecNonCompare = (f, faits) => !!f && f.ok === false && fecManquant(faits) && faits.sans_cabinet === true;

export const SANS_CABINET = 'pas de cabinet cette année, totaux non comparés';
/** « totaux = FEC 5/6 », ou « totaux non comparés » (jamais 0/6, qui se lit comme une comparaison) @param {boolean} nonCompare @param {number} egaux @param {number} total @param {boolean} [absent] */
export const texteTotaux = (nonCompare, egaux, total, absent = false) => (nonCompare ? 'totaux non comparés' : `totaux = FEC ${egaux}/${total}${absent ? ' (FEC absent)' : ''}`);
/** dernière ligne d'un robot @param {number} an @param {number} bloquants @param {boolean} nonCompare */
export const texteFin = (an, bloquants, nonCompare) => `${an} : ${bloquants ? `${bloquants} ÉCART(S) non inscrit(s)` : 'OK, tous les écarts sont inscrits'}${nonCompare ? ` ; ${SANS_CABINET}` : ''}`;
/**
 * Ligne « comptes justes » du Classement ; sans FEC, seuls les virements internes sont jugés, dits à part.
 * @param {{ parCompte: { compte: string, fecSeul: any[], banqueSeule: any[] }[], unites: number }} j @param {boolean} nonCompare
 */
export function texteJustes(j, nonCompare) {
  const justes = j.parCompte.filter((c) => !c.fecSeul.length && !c.banqueSeule.length).map((c) => c.compte);
  if (!nonCompare) return `comptes justes au centime : ${justes.length}/${j.parCompte.length} (${justes.join(', ') || 'aucun'})`;
  const interne = j.parCompte.some((c) => c.compte === 'interne');
  return `comptes et prêts non comparés : pas de cabinet cette année (${j.unites} lignes)${interne ? ` ; virements internes : ${justes.includes('interne') ? 'justes' : 'écart'}` : ''}`;
}
