// Lot FCI-34-471-causes-1 (29/12/2026, fiche docs/lancements/LOT-FCI-34-471-causes-1.json, avis avant code G1, M1 à M8, FAIBLE) :
// vraies causes des deux lignes restées au compte d'attente. (C1) le segment « relevés de ces comptes non jugés ici » des familles
// 6/10/11 est jugé : relevés de l'exercice des autres comptes suivis complets (jeu actif complet, compte prouvé par lignesSoldes, chaque
// relevé du jeu au journal de banque à la version du lecteur, chaque ligne lue d'un de ces relevés), sinon « relevés de <id> incomplets » ;
// (C2) texte générique de la famille admis seulement par une entrée de leve_attente qui porte raison_famille_admise = { autres_preuves,
// recherche notée }, familles 4 et 10 seulement ; famille 4 : recherche de l'entrée strictement plus récente que toutes les dates
// (gabarit JJ/MM/AAAA seul) de la recherche de famille. Un test par cas de la fiche et par panne. Données INVENTÉES (aucun nom, n° ni
// montant réel) sauf la config réelle lue telle quelle. Rouge test par test (FAIBLE F2) : les nouveaux exports sont lus par leur présence.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../compta/faits/banque-entite.js';
import * as J from '../compta/faits/journal-entite.js';
import * as R from '../api/_compta_faits_releves.js';
import { journalDe, VERSION_JOURNAL } from '../compta/faits/journal.js';
import { compterEtape38 } from '../compta/faits/liasse-etape38.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';

const AN = 2030; // inventé
const fn = (/** @type {any} */ m, /** @type {string} */ n) => { assert.equal(typeof m[n], 'function', `export ${n} absent`); return m[n]; };
const cst = (/** @type {any} */ m, /** @type {string} */ n) => { assert.ok(m[n] !== undefined, `export ${n} absent`); return m[n]; };
const NON_JUGES = 'aucune ligne de montant opposé lue dans les autres comptes suivis (relevés de ces comptes non jugés ici)';

// ---------- classement (banque-entite.js) ----------
const CFGC = { regles: [ // inventé
  { id: 'av', libelle: 'avance', famille: 10, categorie: { type: 'societe' } },
  { id: 'pr', libelle: 'prevoy', famille: 4, categorie: { type: 'piece' } },
  { id: 'lo', libelle: 'loyer', famille: 6, categorie: { type: 'piece' } },
  { id: 'ge', libelle: 'gerant', famille: 11, categorie: { type: 'piece' } }
], recherches: { [AN]: { 4: 'dossiers cherchés le 01/11/2030, puis mails 2029-2030 le 15/11/2030 : rien (inventé)' } } };
const L = (/** @type {string} */ id, /** @type {number} */ montant, /** @type {string} */ libelle, date = `${AN}-07-18`) => ({ id, compte: 'k0', date, montant, libelle }); // inventé
const ETAT_OK = { k1: { complet: true, cle: 'jeu:releves:2030:a' }, k2: { complet: true, cle: 'jeu:releves-x:2030:b' } }; // inventé
const juger = (/** @type {any[]} */ lignes, /** @type {any} */ autresEtat, autres = /** @type {any[]} */ ([])) => B.jugerBanqueEntite(/** @type {any} */ ({ an: AN, lignes, autres, cfg: CFGC, ...(autresEtat === undefined ? {} : { autresEtat }) }));
const raisonDe = (/** @type {any} */ j, /** @type {string} */ id) => j.lignes.find((/** @type {any} */ l) => l.id === id).raison;

test('471c-1 (cas réel 1, C1) : famille 10 sans ligne en face, relevés des autres comptes complets : raison = texte générique calculé par la seule fonction exportée', () => {
  const gen = fn(B, 'raisonGenerique');
  const r = raisonDe(juger([L('d', -3000, 'Virement avance')], ETAT_OK), 'd'); // inventé
  assert.equal(r, gen(10, CFGC, AN));
  assert.equal(r, `${B.RAISONS[10]} ; ${cst(B, 'SEGMENT_AUTRES_COMPLETS')}`);
  assert.equal(cst(B, 'SEGMENT_AUTRES_COMPLETS'), 'aucune ligne de montant opposé dans les autres comptes suivis (relevés de l\'exercice complets)');
  // familles sans segment : texte = raisonFamille (recherche de famille comprise pour la 4)
  assert.equal(gen(4, CFGC, AN), B.raisonFamille(4, CFGC, AN));
});

test('471c-2 (cas 4, état non fourni) : texte d\'aujourd\'hui gardé octet pour octet, champ autres_releves absent du jeu', () => {
  fn(B, 'raisonGenerique');
  assert.equal(raisonDe(juger([L('d', -3000, 'Virement avance')], undefined), 'd'), `${B.RAISONS[10]} ; ${NON_JUGES}`);
  const e = { lignes: [L('d', -3000, 'Virement avance')], releves: 'jeu:releves-fci:2030:x' }; // inventé
  const a = B.jeuBanqueEntite('FCI', AN, e, new Date('2030-12-30T10:00:00Z'));
  assert.equal(a.jeu[1].autres_releves, undefined);
});

test('471c-3 (cas 3) : un autre compte suivi aux relevés incomplets : segment « relevés de <id> incomplets », jamais « complets »', () => {
  fn(B, 'raisonGenerique');
  const r = raisonDe(juger([L('d', -3000, 'Virement avance')], { ...ETAT_OK, k2: { complet: false, cle: null } }), 'd');
  assert.equal(r, `${B.RAISONS[10]} ; aucune ligne de montant opposé lue dans les autres comptes suivis (relevés de k2 incomplets)`);
  const r2 = raisonDe(juger([L('d', -3000, 'Virement avance')], { k2: { complet: false, cle: null }, k1: { complet: 'oui', cle: 'x' } }), 'd');
  assert.match(r2, /\(relevés de k1, k2 incomplets\)$/);
});

test('471c-4 (cas 5) : ligne de montant opposé trouvée : segment « candidate non prouvée » inchangé, même avec les relevés complets', () => {
  fn(B, 'raisonGenerique');
  const autres = [{ id: 'k1|s|1', compte: 'k1', date: `${AN}-07-18`, montant: 3000, libelle: 'Virement recu (inventé)' }];
  const r = raisonDe(juger([L('d', -3000, 'Virement avance')], ETAT_OK, autres), 'd');
  assert.equal(r, `${B.RAISONS[10]} ; ligne de montant opposé trouvée (k1), candidate non prouvée`);
});

test('471c-5 (M6) : le jeu du classement porte les clés des relevés lus pour les autres comptes ; une nouvelle clé change la clé du jeu', () => {
  fn(B, 'raisonGenerique');
  const e = { lignes: [L('d', -3000, 'Virement avance')], releves: 'jeu:releves-fci:2030:x' }; // inventé
  const t = new Date('2030-12-30T10:00:00Z');
  const a = B.jeuBanqueEntite('FCI', AN, { ...e, autresEtat: ETAT_OK }, t);
  const b = B.jeuBanqueEntite('FCI', AN, { ...e, autresEtat: { ...ETAT_OK, k2: { complet: true, cle: 'jeu:releves-x:2030:c' } } }, t);
  assert.deepEqual(a.jeu[1].autres_releves, { k1: 'jeu:releves:2030:a', k2: 'jeu:releves-x:2030:b' });
  assert.notEqual(a.jeu[0], b.jeu[0]);
  assert.match(a.jeu[1].regle, /relevés de l'exercice complets/);
  assert.equal(a.jeu[1].version_code, 'banque-entite-18');
});

test('471c-6 (cas 12, loyer famille 6) : seul le segment de fin change, statut et montant inchangés', () => {
  fn(B, 'raisonGenerique');
  const x = juger([L('l', -800, 'Prlv loyer bureau')], ETAT_OK).lignes[0], y = juger([L('l', -800, 'Prlv loyer bureau')], undefined).lignes[0]; // inventé
  assert.equal(x.statut, y.statut); assert.equal(x.montant, y.montant);
  assert.equal(x.raison.replace(/ ; [^;]*$/, ''), y.raison.replace(/ ; [^;]*$/, ''));
  assert.notEqual(x.raison, y.raison);
});

// ---------- jugement des relevés des autres comptes (api/_compta_faits_releves.js) ----------
const S1 = '1'.repeat(64), S2 = '2'.repeat(64), S3 = '3'.repeat(64); // inventé
/** jeu actif inventé des relevés d'une entité */
const jeuR = (/** @type {string} */ cle, /** @type {any} */ o = {}) => ({ cle, valeur: { complet: true, a_prouver: [], compteurs: {}, comptes: [{ compte: 'k1', banque: 'X', solde_31_12: 10, solde_ouverture: 0, releves: [S1, S2] }], docs: [{ doc: `doc:${S1}:v`, compte: 'k1' }, { doc: `doc:${S2}:v`, compte: 'k1' }], ...o } }); // inventé
const COMPTES = [{ id: 'k1', entites: ['E1'], debut: `${AN}-01-01`, fin: null }]; // inventé
const ligneK1 = (/** @type {string} */ sha) => ({ id: `k1|${sha}|1`, compte: 'k1', date: `${AN}-03-01`, montant: 5, libelle: 'x (inventé)' });

test('471c-7 (G1, cas 13) : jeu complet de deux relevés, lignes d\'un seul relevé au journal de banque à la version du lecteur : incomplets ; les deux : complets', () => {
  const jg = fn(R, 'jugerAutresReleves');
  const jeux = new Map([['E1', jeuR('jeu:releves-e1:2030:a')]]);
  assert.deepEqual(jg({ an: AN, comptes: COMPTES, jeux, journal: new Set([S1]), lignes: [ligneK1(S1)] }), { k1: { complet: false, cle: 'jeu:releves-e1:2030:a' } });
  assert.deepEqual(jg({ an: AN, comptes: COMPTES, jeux, journal: new Set([S1, S2]), lignes: [ligneK1(S1), ligneK1(S2)] }), { k1: { complet: true, cle: 'jeu:releves-e1:2030:a' } });
});

test('471c-8 (cas 4) : ligne lue d\'un relevé absent du jeu complet : incomplets', () => {
  const jg = fn(R, 'jugerAutresReleves');
  const jeux = new Map([['E1', jeuR('jeu:releves-e1:2030:a')]]);
  assert.equal(jg({ an: AN, comptes: COMPTES, jeux, journal: new Set([S1, S2]), lignes: [ligneK1(S3)] }).k1.complet, false);
});

test('471c-9 (cas 3) : jeu absent, jeu non complet, point à prouver du compte ou solde non calculé : incomplets', () => {
  const jg = fn(R, 'jugerAutresReleves');
  const j = (/** @type {any} */ v) => jg({ an: AN, comptes: COMPTES, jeux: new Map([['E1', v]]), journal: new Set([S1, S2]), lignes: [] }).k1;
  assert.deepEqual(j(null), { complet: false, cle: null });
  assert.equal(j(jeuR('c', { complet: false })).complet, false);
  assert.equal(j(jeuR('c', { a_prouver: [{ compte: 'k1', raison: 'trou (inventé)' }] })).complet, false);
  assert.equal(j(jeuR('c', { comptes: [{ compte: 'k1', banque: 'X', solde_31_12: null, solde_ouverture: 0, releves: [] }] })).complet, false);
  assert.equal(j(jeuR('c', { docs: [] })).complet, false, 'compte sans relevé dans le jeu');
  assert.equal(j(jeuR('c')).complet, true);
});

test('471c-10 (M8, cas 15) : compte servi par deux entités : un seul jeu présent et complet = complets ; l\'autre jeu le porte non prouvé = incomplets', () => {
  const jg = fn(R, 'jugerAutresReleves');
  const comptes = [{ id: 'k1', entites: ['E1', 'E2'], debut: `${AN}-01-01`, fin: null }];
  const ok = jeuR('jeu:releves-e1:2030:a');
  assert.equal(jg({ an: AN, comptes, jeux: new Map([['E1', ok], ['E2', null]]), journal: new Set([S1, S2]), lignes: [] }).k1.complet, true);
  const r = jg({ an: AN, comptes, jeux: new Map([['E1', ok], ['E2', jeuR('jeu:releves-e2:2030:b', { complet: false })]]), journal: new Set([S1, S2]), lignes: [] }).k1;
  assert.deepEqual(r, { complet: false, cle: 'jeu:releves-e2:2030:b' });
});

test('471c-11 (panne réponse illisible) : jeu sans champ complet lisible, a_prouver non tableau, compte absent de comptes[] : incomplets, sans erreur', () => {
  const jg = fn(R, 'jugerAutresReleves');
  const j = (/** @type {any} */ v) => jg({ an: AN, comptes: COMPTES, jeux: new Map([['E1', v]]), journal: new Set([S1, S2]), lignes: [] }).k1.complet;
  assert.equal(j(jeuR('c', { complet: 'oui' })), false);
  assert.equal(j(jeuR('c', { a_prouver: 'rien' })), false);
  assert.equal(j(jeuR('c', { comptes: [] })), false);
  assert.equal(j({ cle: 'c', valeur: null }), false);
  // compte hors de l'exercice : pas jugé
  assert.deepEqual(jg({ an: AN, comptes: [{ ...COMPTES[0], debut: `${AN + 1}-01-01` }], jeux: new Map(), journal: new Set(), lignes: [] }), {});
});

test('471c-12 (lecture une fois) : etatAutresComptes lit le jeu de chaque entité une fois et le journal de banque une fois ; rangerClassementEntite range autres_releves', async () => {
  const ea = fn(R, 'etatAutresComptes');
  const faits = creerFaits(stockageMemoire());
  const lus = /** @type {string[]} */ ([]);
  const espion = { ...faits, jeuActif: async (/** @type {string} */ n, /** @type {number} */ a) => { lus.push(n); return faits.jeuActif(n, a); } };
  let appels = 0;
  const journal = async (/** @type {string[]} */ shas) => { appels++; return new Map(shas.map((s) => [s, { releve: {}, lignes: [] }])); };
  const etat = await ea(2025, 'FCI', espion, [], journal);
  assert.equal(new Set(lus).size, lus.length, lus.join(','));
  assert.ok(appels <= 1);
  assert.ok(Object.keys(etat).length > 0); assert.ok(Object.values(etat).every((/** @type {any} */ x) => x.complet === false && x.cle === null), 'aucun jeu en base : incomplets');
  // chaîne serveur : relevés de l'entité complets, autres absents : raison « incomplets », clés tracées (null)
  const sha = 'a'.repeat(64);
  const rel = { regle: 'r', version_code: 'v', complet: true, docs: [{ doc: `doc:${sha}:v1`, compte: 'fci-ca-courant' }], a_prouver: [], compteurs: {} };
  await faits.ajouter([[cleJeu('releves-fci', 2025, rel), rel], [cleFin('releves-fci', 2025, new Date('2026-12-21T09:00:00Z')), { jeu: cleJeu('releves-fci', 2025, rel) }]]);
  const jb = async () => new Map([[sha, { releve: {}, lignes: [{ rang: 1, date_op: '2025-07-18', montant: -100, libelle: 'Virement solde dette (inventé)' }] }]]);
  const r = await R.rangerClassementEntite(2025, 'FCI', { faits, journal: jb, autres: async () => [], maintenant: new Date('2026-12-21T10:00:00Z') });
  assert.equal(r.ok, true);
  const c = await faits.jeuActif('classement-fci', 2025);
  assert.ok(c && c.valeur.autres_releves && Object.values(c.valeur.autres_releves).every((x) => x === null));
  const iR = c.valeur.colonnes.indexOf('raison');
  assert.match(c.valeur.lignes[0][iR], /relevés de .* incomplets\)$/);
});

// ---------- admission du texte générique (journal-entite.js) ----------
const RECH = { date: '2030-12-01', ou: 'fichier', ref: '/mnt/project-files/essai/recherche-inventee.md', resultat: 'non trouvé', candidats_non_lus: 0, couverture: 'complète' }; // inventé
const ADM = { autres_preuves: 'convention ou reconnaissance de dette et relevé de l\'autre société, autres preuves possibles cherchées', recherche: RECH }; // inventé
const E10 = { exercice: AN, regle: 'av', cas: 'attente-decompte-dette', papier: 'décompte de l\'administrateur (inventé)', recherche: RECH, raison_famille_admise: ADM }; // inventé
const E4 = { exercice: AN, regle: 'pr', cas: 'attente-appel-assureur', papier: 'décision de rémunération (inventé)', recherche: RECH, raison_famille_admise: ADM }; // inventé

test('471c-13 (M5) : dates de la recherche de famille : gabarit JJ/MM/AAAA seul, plage d\'années ignorée ; date sans année, ISO, mois en lettres = illisible', () => {
  const dd = fn(J, 'derniereDateRecherche');
  assert.equal(dd('cherché le 21/12/2030, puis mails 2029-2030 le 22/12/2030 : rien'), '2030-12-22');
  assert.equal(dd('cherché le 21/12 : rien'), null);
  assert.equal(dd('cherché le 2030-12-21 : rien'), null);
  assert.equal(dd('cherché le 21 décembre 2030 : rien'), null);
  assert.equal(dd('cherché le 21/12/2030 et en décembre 2030'), null);
  assert.equal(dd('cherché le 31/02/2030'), null);
  assert.equal(dd('non notée pour l\'exercice'), null);
  assert.equal(dd(undefined), null);
});

test('471c-14 (cas réel 2, cas 7) : famille 4 : admise seulement si la recherche de l\'entrée est strictement plus récente que la recherche de famille', () => {
  const ok = fn(J, 'raisonFamilleAdmise');
  const o = B.raisonFamille(4, CFGC, AN);
  assert.equal(ok(o, E4, 4, CFGC, AN), true);
  assert.equal(ok(o, { ...E4, recherche: { ...RECH, date: '2030-11-15' } }, 4, CFGC, AN), false, 'même jour');
  assert.equal(ok(o, { ...E4, recherche: { ...RECH, date: '2030-11-02' } }, 4, CFGC, AN), false, 'plus ancienne');
  const iso = { ...CFGC, recherches: { [AN]: { 4: 'cherché le 2030-11-01 (inventé)' } } };
  assert.equal(ok(B.raisonFamille(4, iso, AN), E4, 4, iso, AN), false, 'date ISO');
  const sans = { ...CFGC, recherches: {} };
  assert.equal(ok(B.raisonFamille(4, sans, AN), E4, 4, sans, AN), false, 'non notée');
});

test('471c-15 (M2, cas 6) : drapeau true seul, objet incomplet, recherche non notée, autres_preuves avec chiffre ou « ; », autre exercice : rien d\'admis', () => {
  const ok = fn(J, 'raisonFamilleAdmise');
  const o = B.raisonGenerique(10, CFGC, AN);
  assert.equal(ok(o, E10, 10, CFGC, AN), true);
  for (const d of [true, undefined, {}, { autres_preuves: ADM.autres_preuves }, { ...ADM, recherche: { ...RECH, candidats_non_lus: 1 } }, { ...ADM, autres_preuves: 'relevé de 2030' }, { ...ADM, autres_preuves: 'a ; b c d e f g' }, { ...ADM, autres_preuves: '  ' }])
    assert.equal(ok(o, { ...E10, raison_famille_admise: d }, 10, CFGC, AN), false, JSON.stringify(d));
  assert.equal(ok(o, { ...E10, exercice: AN - 1 }, 10, CFGC, AN), false);
});

test('471c-16 (M3, cas 14) : drapeau sur une ligne de famille 6 ou 11 : rien d\'admis', () => {
  const ok = fn(J, 'raisonFamilleAdmise');
  assert.deepEqual(cst(J, 'FAMILLES_TEXTE_GENERIQUE'), [4, 10]);
  for (const f of [6, 11]) assert.equal(ok(B.raisonGenerique(f, CFGC, AN), E10, f, CFGC, AN), false, String(f));
});

test('471c-17 (cas 8) : texte générique suivi d\'un autre segment, ou « non jugés ici », ou « incomplets » : égalité exacte refusée', () => {
  const ok = fn(J, 'raisonFamilleAdmise');
  const g = B.raisonGenerique(10, CFGC, AN);
  for (const o of [`${g} ; montant différent d'une échéance`, `${B.RAISONS[10]} ; ${NON_JUGES}`, `${B.RAISONS[10]} ; aucune ligne de montant opposé lue dans les autres comptes suivis (relevés de k2 incomplets)`, `${B.RAISONS[10]} ; ligne de montant opposé trouvée (k1), candidate non prouvée`, g.slice(0, 40)])
    assert.equal(ok(o, E10, 10, CFGC, AN), false, o);
});

// ---------- chaîne du journal (journalEntite) ----------
const ATT = '471000';
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const T = { regles: ['pr', 'av'], noms: { 'NOM CONNU': '646001' } }; // inventé
const CFGJ = { attente: ATT, virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { b: '512001' }, journaux: { b: { code: 'BQ1' } }, contreparties: { pr: ATT, av: ATT }, compte_libelle: [T] }; // inventé
const OUV = { lignes: [{ compte: '101300', debit: 0, credit: 100000, statut: 'prouve' }, { compte: '512001', debit: 100000, credit: 0, statut: 'prouve' }] }; // inventé
const lgR = (/** @type {string} */ id, /** @type {string} */ regle, /** @type {number} */ montant, /** @type {string} */ raison, /** @type {number} */ famille, date = `${AN}-07-18`) => [id, 'b', date, montant, 'Virement vers un tiers', regle, 'piece', famille, 'a-prouver', raison, null, null]; // inventé
/** journal de l'entité ; « regles » = règles de classement de l'entité (inventées, ou celles de la config réelle par entite) */
const journal = (/** @type {any[]} */ lignes, /** @type {any} */ leve, an = AN, entite = 'ZZZ', regles = /** @type {any} */ (CFGC)) => J.journalEntite(/** @type {any} */ ({ an, entite, reglesClassement: regles, cfg: { ...CFGJ, ...(leve ? { leve_attente: { [ATT]: leve } } : {}) }, classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, ouverture: OUV }));
const ecr = (/** @type {any} */ r, /** @type {string} */ id) => r.journal.ecritures.find((/** @type {any} */ x) => String(x.source) === id);
const jambe = (/** @type {any} */ r, /** @type {string} */ id) => ecr(r, id).lignes.find((/** @type {any} */ y) => y.compte === ATT);
const jeu = (/** @type {any} */ r) => ({ ...r.journal, statuts: r.statuts, controles: { ...r.journal.controles, ok: true } });
const une = (/** @type {string} */ raison, /** @type {any} */ j) => compterEtape38({ 'X|1': { statut: 'a-prouver', raison } }, { cases: [{ formulaire: 'X', case: '1' }] }, { journal: j });
const DEP = `dépend de compte ${ATT} à prouver`;

test('471c-18 (cas réel 1, chaîne) : dette famille 10, relevés complets, entrée avec drapeau et décompte trouvé : pièce posée « à ranger en base », jamais « lu » ; raison d\'origine gardée en texte ; en attente', () => {
  const g = fn(B, 'raisonGenerique')(10, CFGC, AN);
  const E = { ...E10, trouve: { quoi: 'décompte du cabinet (inventé)', ou: 'mail' } };
  const r = journal([lgR('d', 'av', -3000, g, 10)], [E]);
  const m = ecr(r, 'd').pieceManque;
  assert.equal(m?.cas, 'attente-decompte-dette');
  assert.match(m.papier, /décompte du cabinet \(inventé\) trouvé \(mail\), à ranger en base$/);
  assert.doesNotMatch(m.papier, / lu /);
  assert.equal(m.raison_origine, g);
  assert.equal(m.recherche, `${J.texteRecherche(RECH)}, décompte du cabinet (inventé) trouvé (mail), à ranger en base`);
  assert.equal(jambe(r, 'd').statut, 'a-prouver'); assert.equal(jambe(r, 'd').raison, J.RAISON_SANS_TIERS);
  assert.equal(une(DEP, jeu(r)).en_attente, 1);
});

test('471c-19 (cas réel 2, chaîne, config réelle de l\'entité) : assureur famille 4, recherche de famille datée et dépassée : admise, la recherche de l\'entrée est écrite, plus celle de la famille', () => {
  const R4 = B.reglesDe('FCI'), o = B.raisonFamille(4, R4, 2025);
  const E = { ...E4, exercice: 2025, recherche: { ...RECH, date: '2026-12-28' }, trouve: { quoi: 'appel de cotisation (inventé)', ou: 'mail' } };
  const r = journal([lgR('v', 'pr', -2000, o, 4, '2025-07-02')], [E], 2025, 'FCI', null); // null : règles de la config réelle de l'entité
  const m = ecr(r, 'v').pieceManque;
  assert.equal(m?.cas, 'attente-appel-assureur');
  assert.match(m.recherche, /^recherche du 2026-12-28 /);
  assert.ok(!JSON.stringify(jambe(r, 'v')).includes(String(R4.recherches[2025][4])), 'recherche de famille plus écrite sur la jambe');
  assert.equal(m.raison_origine, o, 'gardée en texte seulement (FAIBLE F4)');
  assert.equal(une(DEP, jeu(r)).en_attente, 1);
});

test('471c-20 (cas 6, chaîne) : entrée sans drapeau : raison d\'origine remise en tête de la jambe, aucune pièce, bloquante', () => {
  const g = B.raisonGenerique(10, CFGC, AN);
  const { raison_famille_admise, ...sans } = E10; void raison_famille_admise;
  const r = journal([lgR('d', 'av', -3000, g, 10)], [sans]);
  assert.equal(ecr(r, 'd').pieceManque, undefined);
  assert.ok(jambe(r, 'd').raison.startsWith(g), jambe(r, 'd').raison);
  assert.equal(une(DEP, jeu(r)).bloquantes, 1);
});

test('471c-21 (cas 9) : une seule des deux lignes admise : le compte d\'attente reste bloquant', () => {
  const g = B.raisonGenerique(10, CFGC, AN), o4 = B.raisonFamille(4, CFGC, AN);
  const { raison_famille_admise, ...sans } = E4; void raison_famille_admise;
  const r = journal([lgR('d', 'av', -3000, g, 10), lgR('v', 'pr', -2000, o4, 4, `${AN}-07-02`)], [E10, sans]);
  assert.equal(ecr(r, 'd').pieceManque?.cas, 'attente-decompte-dette');
  assert.equal(ecr(r, 'v').pieceManque, undefined);
  const c = une(DEP, jeu(r)); assert.equal(c.bloquantes, 1); assert.equal(c.en_attente, 0);
});

test('471c-22 (cas 4 et 11) : état non fourni ou entité sans entrée leve_attente (Chelsy) : aucune pièce, rien d\'admis', () => {
  fn(B, 'raisonGenerique');
  const r = journal([lgR('d', 'av', -3000, `${B.RAISONS[10]} ; ${NON_JUGES}`, 10)], [E10]);
  assert.equal(ecr(r, 'd').pieceManque, undefined);
  const c = journal([lgR('d', 'av', -3000, B.raisonGenerique(10, CFGC, AN), 10)], null);
  assert.equal(ecr(c, 'd').pieceManque, undefined);
});

// cas 10 (jambe d'à-nouveau ou jambe prouvée au compte d'attente) : liasse-entite.js › jambesAttenteNommees non touché, prouvé par
// cg-27 à cg-30 de tests/fci-34-attente-cg.test.js (cause d'origine « nature inconnue », bloquante), relancés par npm test.

test('471c-24 (config réelle, M4, versions) : deux entrées de l\'exercice avec drapeau lisible, dette avec « trouve » (mail) ; banque-entite-17 et journal-8', () => {
  const F = journalDe('FCI'), E = F.leve_attente[F.attente];
  for (const x of E) {
    assert.equal(J.rechercheNotee(x.raison_famille_admise?.recherche), true, x.cas);
    assert.ok(typeof x.raison_famille_admise.autres_preuves === 'string' && !/[\d;{}]/.test(x.raison_famille_admise.autres_preuves), x.cas);
  }
  const D = E.find((/** @type {any} */ x) => x.cas === 'attente-decompte-dette');
  assert.equal(D.trouve.ou, 'mail');
  assert.ok(!/\d/.test(D.trouve.quoi));
  assert.equal(B.VERSION_BANQUE_ENTITE, 'banque-entite-18');
  assert.equal(VERSION_JOURNAL, 'journal-17');
});
