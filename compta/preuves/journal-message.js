// Lot A77d (23/12/2026) : ce que le robot « Classement » peut dire du journal de la location meublée et de sa comparaison au FEC du
// cabinet (journal public). Seulement des codes de cette liste fermée et des nombres d'éléments : jamais une raison en texte, un message
// d'erreur, un montant, un compte ni un nom ; un code inconnu devient « autre ». Fonctions pures.
/** arrêts de l'op (api/_compta_journal_lmnp.js) : rien de juste n'est rangé, écart bloquant du robot */
export const ARRETS = Object.freeze(['annee-illisible', 'banque-absente', 'banque-illisible', 'classement-absent', 'classement-perime', 'releves-absents', 'releves-illisibles',
  'journal-en-erreur', 'moteur-faux', 'decisions-illisibles', 'fec-en-erreur', 'comparaison-en-erreur', 'lecture-ratee', 'entrees-changees', 'ecriture-refusee', 'ecriture-ratee',
  // lot ouverture-lmnp-1 : ouverture rangée en base illisible à partir de la première année réglée (compta/preuves/ouverture-lue.js, codes préfixés)
  'ouverture-reglage-illisible', 'ouverture-absente', 'ouverture-illisible', 'ouverture-retouchee', 'ouverture-autre-annee', 'ouverture-autre-societe', 'ouverture-en-erreur', 'ouverture-ecart', 'ouverture-desequilibree',
  // lot journal-fige-lmnp-1 : année validée (compta/preuves/journal-fige-lmnp.js)
  'journal-fige-refuse', 'journal-valide-remis', 'journal-valide-illisible']);
/** raisons du journal, de la fin d'année et de la comparaison : comptées, jamais bloquantes */
export const RAISONS = Object.freeze(['liasse-absente', 'liasse-perimee', 'fin-annee-en-erreur', 'fin-annee-incomplete', 'fin-annee-en-attente-papiers', 'fec-absent', 'fec-precedent-absent', 'fec-precedent-illisible',
  // compta/preuves/affectation.js (lot A77t)
  'affectation-a-prouver', 'affectation-sans-destination', 'affectation-sans-a-nouveaux',
  // compta/preuves/journal-plateformes.js
  'plateformes-en-erreur', 'plateformes-refusees', 'plateformes-incompletes', 'plateformes-solde-different',
  // compta/preuves/journal-autre-profil.js
  'autre-profil-en-erreur', 'autre-profil-refusees', 'autre-profil-incompletes',
  // compta/preuves/journal-gerants.js
  'gerants-en-erreur', 'gerants-refusees', 'gerants-incompletes', 'gerants-solde-inattendu',
  // compta/preuves/journal-conciergerie.js
  'conciergerie-en-erreur', 'conciergerie-refusees', 'conciergerie-incompletes', 'conciergerie-solde-inattendu',
  // compta/preuves/journal-tva-commissions.js
  'tva-commissions-en-erreur', 'tva-commissions-refusees', 'tva-commissions-incompletes', 'tva-inattendue', 'amortissements-superieurs',
  // compta/preuves/journal-lmnp.js
  'aucune-ligne-de-banque', 'classement-non-fourni', 'moteur-faux', 'banque-non-controlee', 'releve-manquant-ou-en-double', 'solde-fourni-different-du-releve', 'lignes-illisibles', 'lignes-en-double', 'classement-en-trop',
  'classement-en-double', 'detail-de-carte-illisible', 'ecritures-refusees', 'attente-non-soldee', 'virements-non-soldes', 'carte-non-soldee', 'lignes-a-prouver', 'sans-justificatif', 'decisions-refusees', 'non-rattache-illisible', 'papiers-lus-illisible', 'attente-incoherente', 'charges-incoherentes', 'echeances-de-pret-incompletes', 'capital-restant-du-different',
  'a-nouveaux-non-fournis', 'dettes-ou-creances-ouvertes', 'ecritures-de-fin-d-annee-non-fournies', 'achats-de-decembre-non-lus', 'operations-hors-comptes-suivis-non-lues', 'operations-hors-comptes-suivis-a-prouver', 'achats-de-decembre-a-prouver', 'achats-de-decembre-a-ecrire', 'achats-de-decembre-carte-lus', 'factures-de-decembre-non-payees-non-lues', 'factures-de-l-exercice-a-ecrire', 'factures-de-l-exercice-a-prouver', 'factures-de-l-exercice-lues', 'validation-dans-un-autre-lot',
  // compta/preuves/fec-comptes.js
  'journal-brouillon', 'raisons-du-journal', 'ecarts-sans-cause', 'ecarts-a-prouver', 'causes-refusees', 'causes-non-calculees', 'annulations-refusees', 'lignes-retirees-a-prouver', 'dates-eloignees']);

const entier = (/** @type {any} */ n) => (Number.isSafeInteger(n) && n >= 0 ? n : '?');

/** codes de la liste fermée, avec leur nombre @param {any} liste [{ code, nombre? }] @returns {{ code: string, nombre?: number }[]} */
export const codesPublics = (liste) => (Array.isArray(liste) ? liste : []).map((x) => {
  const code = x && RAISONS.includes(x.code) ? x.code : 'autre';
  return x && Number.isSafeInteger(x.nombre) && x.nombre >= 0 ? { code, nombre: x.nombre } : { code };
});
const dire = (/** @type {any} */ liste) => codesPublics(liste).map((x) => (x.nombre === undefined ? x.code : `${x.code} ${x.nombre}`)).join(', ') || 'aucune';

/**
 * Lignes du robot : { ecart: bloquant ou non, textes }.
 * @param {any} r réponse de op=journallmnp, ou null si l'op n'a pas été appelée (base ou jeu « classement » non rangés)
 */
export function messageJournalLmnp(r) {
  if (r === null) return { ecart: true, textes: ['ÉCART journal LMNP : non fait (base ou jeu « classement » non rangés)'] };
  const code = r && ARRETS.includes(r.code) ? r.code : 'autre';
  const textes = [], b = r && r.banque, f = r && r.fec;
  if (code === 'journal-fige-refuse') { const n = r.reecriture; textes.push(`journal LMNP figé : réécriture refusée, ${n ? `${entier(n.nouvelles)} nouvelles, ${entier(n.disparues)} disparues, ${entier(n.changees)} changées` : 'écarts non comptés'} ; journal validé gardé`); }
  if (b) textes.push(`journal LMNP : ${r.deja ? 'déjà rangé, ' : ''}${entier(r.ecritures)} écritures, ${entier(b.ecritures)} de banque pour ${entier(b.lignes)} lignes de l'exercice, ${entier(b.comptes_controles)}/${entier(b.comptes)} comptes de banque contrôlés, ${entier(r.a_prouver)} jambes à prouver, brouillon ; raisons : ${dire(r.raisons)}`);
  if (f) textes.push(`FEC du cabinet : ${entier(f.egaux)} comptes égaux sur ${entier(f.comptes)}, ${entier(f.prouves)} prouvés, ${entier(f.sans_cause)} avec un écart sans cause ; raisons : ${dire(f.raisons)}`);
  else if (b) textes.push('FEC du cabinet : non comparé');
  if (!r || r.ok !== true) textes.push(`ÉCART journal LMNP : ${code}`);
  if (r && r.verifie === false) textes.push('journal LMNP : contrôle complet non gardé'); // lot valider-fraicheur-1
  // lot factures-etat-1 : état des factures de l'année, nombres seulement ; une liste non faite n'arrête rien
  const x = r && r.factures;
  if (x) textes.push(x.ok === true ? `factures LMNP : ${entier(x.etats.payee)} payées, ${entier(x.etats['payee-ensuite'])} payées l'année suivante, ${entier(x.etats['non-payee'])} non payées, ${entier(x.etats['a-prouver'])} à prouver`
    : `factures LMNP : liste non faite (${/^[a-z-]{1,30}$/.test(String(x.code)) ? x.code : 'autre'})`);
  return { ecart: !r || r.ok !== true, textes };
}

/** Lot lmnp-fec-controle-2 : codes de op=journallmnp qui rangent quand même le journal avec ses écritures (api/_compta_journal_lmnp.js, fin de rangerJournalLmnp) */
export const RANGE_AVEC_ECRITURES = Object.freeze(['moteur-faux', 'fec-en-erreur', 'comparaison-en-erreur']);
/** le journal LMNP vient d'être rangé à ce passage (liste à permettre), ou le journal validé est resté en place après un refus (lot journal-fige-lmnp-1) : la forme du FEC peut être calculée @param {any} r réponse de op=journallmnp ou null */
export const journalRange = (r) => !!r && typeof r === 'object' && !Array.isArray(r) && (r.ok === true || (r.ok === false && (r.code === 'journal-fige-refuse' || RANGE_AVEC_ECRITURES.includes(r.code))));
