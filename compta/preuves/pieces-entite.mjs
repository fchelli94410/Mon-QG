#!/usr/bin/env node
// Robot « Journal de banque », étape « pièces et journal d'une entité » (lot C1, 21/12/2026, plan chelsy/plan-c1.md v3). Sans IA.
//   node compta/preuves/pieces-entite.mjs --an=2025 --entite=CHELSY
// 1. FEC de N-1 de l'entité en faits (op=fecfaits&entite, ouverture) ;
// 2. grand livre du cabinet, relevé annuel du DAT, factures, relevé du notaire et plaquette IS (liasse, lot C2-2a4b) en faits (op=piecesentite, même échange que les avis : l'appli renvoie les PDF
//    non rangés, le robot renvoie leur texte, pdftotext -layout ou OCR si scanné) ;
// 2 bis. ouverture de N+1 tirée du grand livre de N (op=ouvertureentite, lot ouverture-entites-2026-1) ;
// 3. journal en partie double de l'exercice et comparaison au grand livre (op=journalentite).
// Exercice pas encore à juger : 1, puis journal provisoire seulement (op=journalprovisoire, lot journal-provisoire-1).
// 4. forme du FEC tiré de ce journal (op=formefec, étape 71) : nombres d'erreurs par contrôle, jamais bloquant, sauf panne.
// Journal PUBLIC : comptes seulement, aucun montant ni nom. Code 1 si l'appli refuse ou si un contrôle du journal est faux.
import crypto from 'node:crypto';
import { appli, sansChiffre, texteDuPdf } from './charger.mjs';
import { estScan, texteOcrColonnes } from './ocr-colonnes.js';
import { aJuger, fecManquant, jourDuPassage } from './annee-en-cours.js';
import { controleAnouveauxActif, ligneControleOuverture, messageOuvertureEntite } from './ouverture-entite.js';
import { createRequire } from 'node:module';

const JOURNAL = createRequire(import.meta.url)('../../config/journal-entites.json'), CLASSEMENT = createRequire(import.meta.url)('../../config/classement-entites.json');

const TEXTES = ['textes', 'textes_deja', 'textes_non_lus', 'textes_masques', 'textes_non_gardes'];
export const SORTES = ['gl', 'dat', 'fac', 'not', 'liasse', 'sci', 'cc', 'jur']; // cc : lot chelsy-cc-sci-3 (relevé du compte courant chez une SCI)
/** sortes facultatives : sans réglage pour l'entité, sautées avec une ligne de journal (lot C2-2a4b) ; les autres sans réglage = erreur */
const FACULTATIVES = ['liasse', 'sci', 'dat', 'fac', 'not', 'jur', 'cc']; // jur : lot C2-FG1a-1 (attestation de détention du capital) ; sci : lot C2-SCI-A (comptes annuels des SCI dont l'entité est associée) ; dat, fac, not : lot FCI-B3-78a-1b (entité sans DAT, factures du cabinet ni notaire réglés)

/** @param {number} an @param {string} entite @param {string} sorte @param {typeof appli} [appel] @param {(m: string) => void} [log] @param {(o: Buffer) => string} [lire] @param {(o: Buffer) => string} [ocr] */
export async function rangerPieces(an, entite, sorte, appel = appli, log = console.log, lire = texteDuPdf, ocr = texteOcrColonnes) {
  const q = `op=piecesentite&an=${an}&entite=${entite}&sorte=${sorte}`;
  let r = await appel(q, {});
  for (let tour = 0; tour < 10 && r.ok && r.aLire && r.aLire.length; tour++) {
    const pieces = [];
    for (const x of r.aLire) {
      const octets = Buffer.from(String(x.pdf), 'base64');
      if (crypto.createHash('sha256').update(octets).digest('hex') !== x.empreinte) { log(`::error::${sorte} : empreinte du PDF reçu différente`); return 1; }
      let texte = lire(octets), origine = 'texte';
      if (estScan(texte)) { texte = ocr(octets); origine = 'ocr'; }
      pieces.push({ id: x.id, empreinte: x.empreinte, texte, ...(origine === 'ocr' ? { origine } : {}) });
    }
    const avant = new Set(r.aLire.map((/** @type {{ id: string }} */ x) => x.id));
    r = await appel(q, { pieces });
    if (r.ok && r.aLire && r.aLire.some((/** @type {{ id: string }} */ x) => avant.has(x.id))) { log(`::error::${sorte} ${an} : texte envoyé mais pièce toujours à lire`); return 1; }
  }
  if (!r.ok) { log(`::error::${sorte} ${entite} ${an} : ${sansChiffre(r.erreur)}`); return 1; }
  if (r.aLire && r.aLire.length) { log(`::error::${sorte} ${an} : pièces encore à lire après 10 lots`); return 1; }
  // lot plaquette-n1-texte-2 : compteurs du texte de la plaquette (sorte liasse), entiers seuls : jamais de texte ni de nom de fichier (journal public)
  const textes = TEXTES.filter((k) => Number.isInteger(r[k])).map((k) => `${k} ${r[k]}`).join(', ');
  log(`${sorte} ${entite} ${an} : ${r.pieces} pièce(s), ${r.faits} faits, ${r.aProuver} à prouver${r.deja ? ' (déjà rangé, rien relu)' : `, ${r.ecrites} clé(s) écrite(s)`}${textes ? ` ; ${textes}` : ''}`);
  return 0;
}

/** sorte réglée pour l'entité ; cc (lot chelsy-cc-sci-3) : au moins une SCI de pieces.<E>.sci.liste avec un réglage cc @param {any} cfg @param {string} entite @param {string} s */
const regle = (cfg, entite, s) => { const p = cfg.pieces && cfg.pieces[entite]; return s === 'cc' ? !!(p && p.sci && Array.isArray(p.sci.liste) && p.sci.liste.some((/** @type {any} */ x) => x && x.cc)) : !!(p && p[s]); };

/** @param {number} an @param {string} entite @param {typeof appli} [appel] @param {(m: string) => void} [log] @param {any} [cfg]
 * @param {boolean} [juger] lot annee-en-cours-1 : false = exercice pas encore à juger : FEC N-1 (jamais reçu = « manquant ») puis journal provisoire ; un FEC en échec arrête avant */
export async function journalEntite(an, entite, appel = appli, log = console.log, cfg = JOURNAL, juger = true) {
  const f = await appel(`op=fecfaits&an=${an - 1}&entite=${entite}`, {});
  if (!juger && fecManquant(f)) log(`FEC ${entite} ${an - 1} : manquant (jamais rangé)`);
  else if (!f.ok) { log(`::error::FEC ${entite} ${an - 1} : ${sansChiffre(f.erreur)}`); return 1; }
  else log(`FEC ${entite} ${an - 1} : ${f.lignes} lignes${f.deja ? ' (déjà rangé, rien relu)' : ''}`);
  if (!juger) { log(`pièces et journal définitif ${entite} ${an} : pas encore calculés, exercice pas encore à juger`); return journalProvisoire(an, entite, appel, log); }
  let c = 0, plaquetteEnErreur = false, jurEnErreur = false, glEnErreur = false;
  for (const s of SORTES) {
    if (FACULTATIVES.includes(s) && !regle(cfg, entite, s)) { log(`${s} ${entite} ${an} : aucun réglage, sautée`); continue; }
    const cs = await rangerPieces(an, entite, s, appel, log);
    if (s === 'gl' && cs) glEnErreur = true;
    if (s === 'liasse' && cs) plaquetteEnErreur = true;
    if (s === 'jur' && cs) jurEnErreur = true; // lot C2-FG1b-1 : conditions PME lues sur le jeu jur
    c = Math.max(c, cs);
  }
  // lot chelsy-an-controle-1 : plaquette N-1 d'une société sans inventaire (avec inventaire : rangée par rangerGrandLivre, jamais deux fois),
  // rangée avant le journal qui compare ses à-nouveaux ; panne = drapeau à part, sans effet sur l'ouverture suivante ni la liasse appli
  const plaquetteN1EnErreur = controleAnouveauxActif(entite, cfg, CLASSEMENT) ? !!(await rangerPieces(an - 1, entite, 'liasse', (q, corps) => appel(`${q}&precedente=1`, corps), log).catch((e) => { log(`plaquette ${entite} ${an - 1} : ${sansChiffre(e && e.message)}`); return 1; })) : false;
  return Math.max(c, await calculsEntite(an, entite, appel, log, cfg, { glEnErreur, plaquetteEnErreur, jurEnErreur, plaquetteN1EnErreur }));
}

/** Lot provisoire-depuis-base-2 : relevés rangés en base, jours et nombres seulement ; null si la réponse n'a pas ce contrôle. @param {any} r @param {boolean} classees */
export function phraseReleves(r, classees) {
  const jour = (/** @type {any} */ x) => /^\d{4}-\d\d-\d\d$/.test(String(x)), n = ['comptes', 'sansReleve', 'jourNonLu', 'relevesSansJour', 'coupes'];
  if (!r || !n.every((k) => Number.isInteger(r[k]) && r[k] >= 0) || r.repris !== classees || typeof r.ancienClassement !== 'boolean') return null;
  if (!(jour(r.premier) && jour(r.dernier)) && !(r.premier === null && r.dernier === null)) return null;
  const suite = `${r.sansReleve} compte(s) sans relevé sur ${r.comptes}, ${r.coupes} à la suite coupée, ${r.jourNonLu} au jour non lu, ${r.relevesSansJour} relevé(s) sans jour lu`;
  if (r.sansReleve === r.comptes) return `aucun relevé rangé en base ; ${suite}`;
  const jours = r.premier ? `rangés en base, derniers arrêtés entre le ${r.premier} et le ${r.dernier}` : 'rangés en base, aucun jour d\'arrêté lu';
  return `${jours}, ${r.repris ? `repris dans ce journal${r.ancienClassement ? ' par un classement aux règles plus anciennes' : ''}` : 'PAS encore dans ce journal'} ; ${suite}`;
}

/** Lot journal-provisoire-1 : journal d'un exercice en cours, parti de l'ouverture rangée en base. 0 = dit, 1 = contrôle faux, refus ou panne.
 * @param {number} an @param {string} entite @param {typeof appli} appel @param {(m: string) => void} log
 * @param {boolean} [depuisBase] passage « depuis la base » : l'appli doit avoir contrôlé la sauvegarde et les relevés, et dire leurs jours */
export async function journalProvisoire(an, entite, appel, log, depuisBase = false) {
  const titre = `journal provisoire ${entite} ${an}`, entier = (/** @type {any} */ n) => Number.isInteger(n) && n >= 0;
  /** @type {any} */ let j;
  try { j = await appel(`op=journalprovisoire&an=${an}&entite=${entite}`, {}); } catch { j = null; }
  if (j && j.ok === false && j.code === 'avant-premiere-annee') { log(`${titre} : sauté, exercice d'avant la première année ouverte par la base`); return 0; }
  if (j && j.ok === false && j.code === 'ouverture-absente' && j.attendue === false) { log(`${titre} : ouverture pas encore rangée, exercice ${an - 1} pas encore à juger`); return 0; }
  if (j && j.ok === false) { log(`::error::${titre} : ${sansChiffre(j.erreur)}${j.code === 'sauvegarde-ancienne' ? ' : sauvegarde trop ancienne, ou impossible à vérifier' : j.code === 'classement-perime' ? ' : passage complet nécessaire' : ''}${entier(j.refusees) ? `, ${j.refusees} écriture(s) refusée(s)` : ''}`); return 1; }
  const rendu486 = !!j && typeof j === 'object' && 'ouverts486' in j; // absent = appli plus ancienne que le robot
  const n = ['ecritures', 'extournes', 'papiers', 'lignesBanque', 'lignesAttendues', 'refusees', 'aProuver', ...(rendu486 ? ['ouverts486'] : []), ...(j && j.classees ? ['soldes', 'soldesEgaux', 'comptesSuivis', 'arretesFaux'] : [])];
  if (!j || j.ok !== true || j.provisoire !== true || typeof j.classees !== 'boolean' || typeof j.controlesOk !== 'boolean' || typeof j.equilibre !== 'boolean' || !n.every((k) => entier(j[k]))) { log(`::error::${titre} : réponse illisible`); return 1; }
  if (depuisBase) {
    const dit = phraseReleves(j.releves, j.classees);
    if (!dit) { log(`::error::${titre} : appli sans les contrôles de ce passage (sauvegarde, relevés), journal pas jugé`); return 1; }
    log(`relevés de banque ${entite} ${an} : ${dit}`);
  }
  const banque = j.classees ? `lignes de banque ${j.lignesBanque}/${j.lignesAttendues}, soldes de banque ${j.soldesEgaux}/${j.comptesSuivis} égaux (${j.soldes} contrôlés), ${j.arretesFaux} arrêté(s) faux, virements internes ${j.virementsSoldes === true ? 'soldés' : 'NON soldés'}`
    : 'lignes de banque pas encore classées, soldes de banque pas jugés';
  log(`${j.controlesOk ? '' : '::error::'}${titre} : ${j.ecritures} écritures, dont 1 d'ouverture, ${j.extournes} extourne(s), ${j.papiers} tirée(s) de papiers ; ${rendu486 ? `${j.ouverts486} compte(s) 486 (charges payées d'avance) non repris` : '486 : nombre non rendu'} ; ${banque} ; équilibre ${j.equilibre ? 'oui' : 'NON'}, ${j.refusees} refusée(s), ${j.aProuver} jambe(s) à prouver ; grand livre pas encore comparé${j.deja ? ' (déjà rangé)' : ''}`);
  return j.controlesOk ? 0 : 1;
}

/** Lot journal-fige-1 : ligne du robot pour un journal validé (nombres seuls). @param {number} an @param {string} entite @param {any} j réponse du rangement */
export function ligneFige(an, entite, j) {
  if (!j.refuse) return `journal ${entite} ${an} figé : journal validé gardé`;
  const r = j.reecriture;
  return `::error::journal ${entite} ${an} figé : réécriture refusée : ${r ? `${r.nouvelles} nouvelles, ${r.disparues} disparues, ${r.changees} changées` : 'écarts non comptés'}`;
}

/** Calculs qui lisent seulement la base, dans l'ordre : ouverture de N+1, journal, forme du FEC, liasse ; aussi pour un passage depuis la base
 * (lot societes-base, compta/preuves/societe-base.mjs). @param {number} an @param {string} entite @param {typeof appli} appel @param {(m: string) => void} log
 * @param {any} cfg @param {{ glEnErreur?: boolean, plaquetteEnErreur?: boolean, jurEnErreur?: boolean }} [rates] pièces non rangées à ce passage */
export async function calculsEntite(an, entite, appel, log, cfg, { glEnErreur = false, plaquetteEnErreur = false, jurEnErreur = false, plaquetteN1EnErreur = false } = {}) {
  let c = await ouvertureSuivante(an, entite, appel, log, glEnErreur || plaquetteEnErreur);
  const j = await appel(`op=journalentite&an=${an}&entite=${entite}`, {});
  if (!j.ok) { log(`::error::journal ${entite} ${an} : ${sansChiffre(j.erreur)}`); return 1; }
  // lot journal-fige-1 : journal validé figé ; nombres seuls (dépôt public), le robot continue (forme du FEC, liasse)
  if (j.fige) log(ligneFige(an, entite, j));
  log(`journal ${entite} ${an} : ${j.ecritures} écritures, lignes de banque ${j.lignesBanque}/${j.lignesAttendues}, équilibre ${j.equilibre ? 'oui' : 'NON'}, soldes de banque ${j.soldesEgaux}/${j.soldes}, ${j.arretes ? `arrêtés ${j.arretes.egaux}/${j.arretes.controles} égaux (${j.arretes.nonControles} non contrôlés sur ${j.arretes.total}), ` : ''}${j.refusees} refusée(s), ${j.aProuver} jambe(s) à prouver${Number.isInteger(j.repris) ? `, ${j.repris} solde(s) de départ repris des comptes approuvés` : ''} ; grand livre : ${j.comptes} comptes, ${j.egaux} égaux, ${j.ecarts} écarts (${j.sansCause} sans cause)`);
  if (j.ventes) log(j.ventes.lu ? `ventes ${entite} ${an} : ${j.ventes.documents} documents = ${j.ventes.copies} copie(s) + ${j.ventes.sans_numero_date} sans n° ou date + ${j.ventes.factures} facture(s) ; ${j.ventes.exercice} de l'exercice (${j.ventes.hors_exercice} hors exercice), ${j.ventes.ecrites} écrite(s), ${j.ventes.a_prouver} à prouver` : `ventes ${entite} ${an} : non lues`);
  if (j.verifie === false) log(`journal ${entite} ${an} : trace du calcul complet non gardée`); // lot valider-societe-1
  c = Math.max(c, j.controlesOk ? 0 : 1);
  const ln1 = ligneControleOuverture(an, entite, j, plaquetteN1EnErreur);
  if (ln1) log(ln1);
  if (plaquetteN1EnErreur && j.controleOuverture && !j.fige) c = Math.max(c, 1); // à-nouveaux du FEC comparés à une plaquette N-1 non rangée à ce passage
  c = Math.max(c, await formeFec(an, entite, appel, log));
  // lot C2-2b2 : cases de la liasse IS de l'appli, seulement si l'entité a une plaquette réglée, après un journal rangé
  if (!(cfg.pieces && cfg.pieces[entite] && cfg.pieces[entite].liasse)) { log(`liasse appli ${entite} ${an} : aucun réglage, sautée`); return c; }
  // plaquette non rangée à ce passage : la comparer à un ancien jeu donnerait des « justes » périmés
  if (plaquetteEnErreur) { log(`liasse appli ${entite} ${an} : plaquette non rangée à ce passage, sautée`); return 1; }
  if (jurEnErreur) { log(`liasse appli ${entite} ${an} : pièces juridiques non rangées à ce passage, sautée`); return 1; }
  const l = await appel(`op=liasseentite&an=${an}&entite=${entite}`, {});
  if (!l.ok) { log(`::error::liasse appli ${entite} ${an} : ${sansChiffre(l.erreur)}`); return 1; }
  const on = (/** @type {boolean} */ x) => (x ? 'oui' : 'non');
  log(`liasse appli ${entite} ${an} : ${l.justes} justes sur ${l.total}, ${l.a_prouver} à prouver${Number.isInteger(l.repris) ? `, ${l.repris} reprise(s) des comptes approuvés de l'an dernier` : ''}, ${l.ecarts} écart(s) (${l.sans_cause} sans cause), ${l.illisibles} illisible(s), ${l.causes_globales} cause(s) globale(s), journal ${on(l.journal)}, plaquette ${on(l.plaquette)}${l.deja ? ' (inchangé)' : ''}`);
  // lot e65-branche : ligne à part, seulement si l'appli rend le contrôle de format (serveur à jour) ; jamais bloquante
  if (typeof l.format === 'string') log(l.format === 'ok' ? `liasse appli ${entite} ${an} : format ok` : `::warning::liasse appli ${entite} ${an} : format : ${sansChiffre(l.format)}`);
  return c;
}

/** Lot ouverture-entites-2026-1 : ouverture de N+1 tirée du grand livre de N. 0 = dite, 1 = écart ou panne ; n'arrête jamais les étapes suivantes.
 * @param {number} an @param {string} entite @param {typeof appli} appel @param {(m: string) => void} log @param {boolean} piecesEnErreur grand livre ou plaquette non rangés à ce passage */
export async function ouvertureSuivante(an, entite, appel, log, piecesEnErreur) {
  const titre = `ouverture ${entite} ${an + 1}`;
  if (piecesEnErreur) { log(`${titre} : grand livre ou plaquette ${an} non rangés à ce passage, sautée`); return 1; }
  /** @type {any} */ let r;
  try { r = await appel(`op=ouvertureentite&an=${an}&entite=${entite}`, {}); } catch { r = null; }
  const m = messageOuvertureEntite(r);
  m.textes.forEach((t, i) => log(`${m.ecart && i === m.textes.length - 1 ? '::error::' : ''}${titre} : ${t}`));
  return m.ecart ? 1 : 0;
}

/** Étape 71 : forme du FEC. 0 = dit (erreurs de forme comprises, le journal est un brouillard), 1 = panne. @param {number} an @param {string} entite @param {typeof appli} appel @param {(m: string) => void} log */
export async function formeFec(an, entite, appel, log) {
  /** @type {any} */ let f;
  try { f = await appel(`op=formefec&an=${an}&entite=${entite}`, {}); } catch { f = null; }
  const mots = (/** @type {any} */ o) => Object.entries(o || {}).filter(([k, n]) => /^[a-z0-9-]{2,40}$/.test(k) && Number.isInteger(n) && Number(n) > 0).map(([k, n]) => `${k} ${n}`).join(', ') || 'aucune';
  if (!f || !f.ok) { log(`::error::forme du FEC ${entite} ${an} : ${f && /^[a-z-]{3,40}$/.test(String(f.code)) ? f.code : 'réponse illisible'}`); return 1; }
  if (f.code === 'journal-absent') { log(`forme du FEC ${entite} ${an} : aucun journal rangé, sautée`); return 0; }
  const objet = (/** @type {any} */ o) => !!o && typeof o === 'object' && !Array.isArray(o);
  if (!['forme-brouillard', 'forme-en-erreur'].includes(f.statut) || !Number.isInteger(f.ecritures) || !Number.isInteger(f.lignes) || ![f.erreurs, f.alertes, f.dits].every(objet) || (f.statut === 'forme-en-erreur') !== (Object.keys(f.erreurs).length > 0)) {
    log(`::error::forme du FEC ${entite} ${an} : réponse illisible`); return 1;
  }
  log(`forme du FEC ${entite} ${an} (forme seulement, ne prouve aucun montant) : ${f.statut}, ${f.ecritures} écritures, ${f.lignes} lignes ; erreurs : ${mots(f.erreurs)} ; alertes : ${mots(f.alertes)} ; dits : ${mots(f.dits)} ; ordre de validation non vérifiable et non transmissible (brouillard)${f.deja ? ' ; déjà rangé' : ''}`);
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const an = Number((process.argv.find((a) => a.startsWith('--an=')) || '').slice(5));
  const entite = String((process.argv.find((a) => a.startsWith('--entite=')) || '').slice(9)).toUpperCase();
  if (!Number.isInteger(an) || !/^[A-Z][A-Z0-9]{1,19}$/.test(entite)) { console.log('::error::--an=AAAA et --entite=E obligatoires'); process.exit(1); }
  // lot FCI-B2-2-1 : journal: false = FEC N-1 seulement (rangé par le robot « Journal de banque »), étape sautée (lot FCI-B3-78a-1b : FCI a son journal)
  if (!(JOURNAL.fec || {})[entite] || JOURNAL.fec[entite].journal === false) { console.log(`journal ${entite} : aucune configuration (config/journal-entites.json), étape sautée`); process.exit(0); }
  const juger = aJuger(an, jourDuPassage((process.argv.find((a) => a.startsWith('--date=')) || '').slice(7)), createRequire(import.meta.url)('../../config/annees-jugees.json'));
  journalEntite(an, entite, appli, console.log, JOURNAL, juger).then((c) => process.exit(c)).catch((e) => { console.log(`::error::pièces et journal : ${sansChiffre(e.message)}`); process.exit(1); });
}
