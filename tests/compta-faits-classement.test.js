// Lot base 4b (21/12/2026, plan de la base v4, lot 4, famille F4) : le classement des lignes de banque rangé en JEU « classement »
// (api/_faits.js), EN PLUS du JSON base-banque:<an> (inchangé). Tests écrits AVANT le code.
// Le jeu ne porte que ce que les règles versionnées (config/classement.json, VERSION_CLASSEMENT) produisent, recalculé par le
// serveur avec LA fonction du robot (compta/preuves/classement.js › classer) ; ligne non classée ou en exception = « à prouver »
// (jamais un type deviné) ; ligne du journal de banque de l'exercice sans classement = compteur bloquant ; 2e passage identique =
// 0 clé ; règles changées = nouveau jeu + nouvelle fin, l'ancien gardé ; une erreur du jeu ne casse jamais base-banque.
// Données INVENTÉES (dépôt public) : comptes, libellés, montants et règles fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jeuClassement, empreinteConfig, messageJeu, ligneEnBase, VERSION_JEU_CLASSEMENT } from '../compta/faits/classement.js';
import { rangerClassement, chercherClassement } from '../api/_compta_faits_classement.js';
import { creerFaits, stockageMemoire, PREFIXES_FAITS, cleJeu, cleFin } from '../api/_faits.js';
import { VERSION_CLASSEMENT } from '../compta/preuves/classement.js';
import { rangerBanque, chercherBase } from '../api/_compta_base.js';
import { depotMemoire } from '../api/_pieces.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const AN = 2025;
/** règles fictives : même forme que config/classement.json */
const CFG = { version: 'essai', regles: [
  { id: 'r-loyer', sens: 'credit', libelle: '^VIR PLATEFORME', categorie: { type: 'intermediaire', source: 'plat' }, source: 'essai' },
  { id: 'r-eau', sens: 'debit', libelle: '^PRLV EAU', categorie: { type: 'lmnp', compte: '606100', bien: 'biena' }, source: 'essai' },
  { id: 'r-courses', sens: 'debit', libelle: '^CB EPICERIE', categorie: { type: 'perso', raison: 'courses' }, source: 'essai' },
  { id: 'r-unique', sens: 'debit', libelle: '^CHQ UNIQUE', categorie: { type: 'lmnp', compte: '615000', exception: true, piece: 'dossier/piece.pdf' }, source: 'essai' }
] };
const SOURCES = [{ id: 'plat', proprietes: { 4321: 'bienb' } }];
/** journal de banque fictif de l'exercice (comme api/_compta_intermediaires.js › lignesDuJournal) */
const JOURNAL = [
  { compte: 'BQ1', releve: 'e1', rang: 1, date: '2025-02-03', montant: 15000, libelle: 'VIR PLATEFORME 4321 SEJOUR' },
  { compte: 'BQ1', releve: 'e1', rang: 2, date: '2025-02-10', montant: -2500, libelle: 'PRLV EAU FICTIVE' },
  { compte: 'BQ1', releve: 'e1', rang: 3, date: '2025-03-01', montant: -1200, libelle: 'CB EPICERIE DU COIN' },
  { compte: 'BQ1', releve: 'e2', rang: 1, date: '2026-01-05', montant: -999, libelle: 'PRLV EAU FICTIVE' } // exercice suivant : hors jeu
];
/** lignes envoyées par le robot à basebanque (forme de compta/preuves/classement.mjs › enBase) */
const ROBOT = [
  { id: 'BQ1|e1|1#0', compte: 'BQ1', date: '2025-02-03', montant: 15000, libelle: 'VIR PLATEFORME 4321 SEJOUR', regle: 'r-loyer', type: 'intermediaire', pcg: null, bien: 'bienb' },
  { id: 'BQ1|e1|2#0', compte: 'BQ1', date: '2025-02-10', montant: -2500, libelle: 'PRLV EAU FICTIVE', regle: 'r-eau', type: 'lmnp', pcg: '606100', bien: 'biena' },
  { id: 'BQ1|e1|3#0', compte: 'BQ1', date: '2025-03-01', montant: -1200, libelle: 'CB EPICERIE DU COIN', regle: 'r-courses', type: 'perso', pcg: null, bien: null }
];
const MAINTENANT = new Date('2025-12-20T10:00:00.000Z');
const calcul = (/** @type {any} */ lignes, /** @type {any} */ journal = JOURNAL, cfg = CFG) => jeuClassement(AN, { lignes, journal, cfg, sources: SOURCES }, MAINTENANT);
/** stockage en mémoire qui compte les clés écrites */
function compte() {
  const s = stockageMemoire();
  const vu = { ecrites: 0, appels: 0 };
  return { vu, s: { ...s, async inserer(/** @type {any} */ p) { vu.appels++; const r = await s.inserer(p); vu.ecrites += r.size; return r; } } };
}
const opts = (/** @type {any} */ faits, extra = {}) => ({ faits, journal: async () => ({ ok: true, lignes: JOURNAL }), cfg: CFG, sources: SOURCES, ...extra });

test('jeu complet sur lignes fictives : règle, type, compte, bien par ligne ; version et empreinte des règles ; compteurs par type', () => {
  const { jeu, fin } = calcul(ROBOT);
  const j = jeu[1];
  assert.match(jeu[0], /^jeu:classement:2025:[0-9a-f]{64}$/);
  assert.equal(j.regle_version, VERSION_CLASSEMENT);
  assert.equal(j.version_code, VERSION_JEU_CLASSEMENT);
  assert.equal(j.config_sha, empreinteConfig(CFG));
  assert.match(j.config_sha, /^[0-9a-f]{64}$/);
  assert.deepEqual(j.lignes.map((/** @type {any} */ l) => [l.id, l.regle, l.type, l.pcg, l.bien, l.statut]), [
    ['BQ1|e1|1#0', 'r-loyer', 'intermediaire', null, 'bienb', 'classee'],
    ['BQ1|e1|2#0', 'r-eau', 'lmnp', '606100', 'biena', 'classee'],
    ['BQ1|e1|3#0', 'r-courses', 'perso', null, null, 'classee']]);
  assert.deepEqual(j.par_type, { intermediaire: 1, lmnp: 1, perso: 1 });
  assert.deepEqual(j.a_prouver, []);
  assert.deepEqual(j.lignes_sans_classement, []);
  assert.equal(j.complet, true);
  assert.deepEqual(j.compteurs, { lignes: 3, journal: 3, a_prouver: 0, sans_classement: 0, pieces_attendues: 0, repli_lignes: 0, repli_depenses_non_deduites: 0, repli_recettes_comptees: 0, repli_depenses_centimes: 0, repli_recettes_centimes: 0, repli_a_verifier: 0,
    pieces_sans_preuve: 0, reliees: 0, a_categoriser: 0, a_categoriser_centimes: 0, quote_part_a_prouver: 0, annulees: 0, annulees_centimes: 0, perso: 0, perso_centimes: 0, hors_lmnp: 0, hors_lmnp_centimes: 0 }); // A-16 : compteurs par statut
  assert.equal(fin[1].jeu, jeu[0]);
  assert.match(fin[0], /^fin:classement:2025:/);
  // aucune date de passage dans le jeu : même entrée = même clé
  assert.equal(calcul(ROBOT).jeu[0], jeu[0]);
});

test('ligne non classée → à prouver avec sa raison, jamais un type deviné ; exception d\'une ligne → à prouver', () => {
  const journal = [...JOURNAL, { compte: 'BQ1', releve: 'e1', rang: 4, date: '2025-04-01', montant: -700, libelle: 'LIBELLE INCONNU' },
    { compte: 'BQ1', releve: 'e1', rang: 5, date: '2025-04-02', montant: -800, libelle: 'CHQ UNIQUE' }];
  const lignes = [...ROBOT, { id: 'BQ1|e1|4#0', compte: 'BQ1', date: '2025-04-01', montant: -700, libelle: 'LIBELLE INCONNU', regle: null, type: null, pcg: null, bien: null },
    { id: 'BQ1|e1|5#0', compte: 'BQ1', date: '2025-04-02', montant: -800, libelle: 'CHQ UNIQUE', regle: 'r-unique', type: 'lmnp', pcg: '615000', bien: null }];
  const j = calcul(lignes, journal).jeu[1];
  const nc = j.lignes.find((/** @type {any} */ l) => l.id === 'BQ1|e1|4#0');
  assert.deepEqual([nc.regle, nc.type, nc.pcg, nc.statut], [null, null, null, 'a-prouver']);
  assert.match(nc.raison, /aucune règle/);
  assert.equal(j.lignes.find((/** @type {any} */ l) => l.id === 'BQ1|e1|5#0').statut, 'a-prouver');
  assert.deepEqual(j.a_prouver.map((/** @type {any} */ x) => x.ligne), ['BQ1|e1|4#0', 'BQ1|e1|5#0']);
  assert.match(j.a_prouver[1].raison, /exception/);
  assert.equal(j.par_type.non_classee, 1);
  assert.equal(j.complet, false);
});

test('compteur bloquant : ligne du journal de l\'exercice sans classement ; ligne envoyée hors journal ou différente ; classement ≠ règles', () => {
  // ligne 3 du journal non envoyée
  let j = calcul(ROBOT.slice(0, 2)).jeu[1];
  assert.deepEqual(j.lignes_sans_classement, ['BQ1|e1|3']);
  assert.equal(j.compteurs.sans_classement, 1);
  assert.equal(j.complet, false);
  // ligne inconnue du journal, montant différent du journal, classement envoyé différent de ce que donnent les règles
  j = calcul([...ROBOT.slice(0, 1), { ...ROBOT[1], montant: -2600 }, { ...ROBOT[2], regle: 'r-eau', type: 'lmnp', pcg: '606100' },
    { id: 'BQ9|zz|1#0', compte: 'BQ9', date: '2025-05-05', montant: -100, libelle: 'PRLV EAU FICTIVE', regle: 'r-eau', type: 'lmnp', pcg: '606100', bien: 'biena' }]).jeu[1];
  const raisons = Object.fromEntries(j.a_prouver.map((/** @type {any} */ x) => [x.ligne, x.raison]));
  assert.match(raisons['BQ1|e1|2#0'], /journal de banque/);
  assert.match(raisons['BQ1|e1|3#0'], /règles/);
  assert.match(raisons['BQ9|zz|1#0'], /absente du journal/);
  // le jeu garde le classement des RÈGLES, jamais celui envoyé
  assert.equal(j.lignes.find((/** @type {any} */ l) => l.id === 'BQ1|e1|3#0').regle, 'r-courses');
  assert.equal(j.complet, false);
  // carte ventilée : parts dont la somme = la ligne du journal
  const journal = [{ compte: 'BQ1', releve: 'e3', rang: 1, date: '2025-06-30', montant: -3000, libelle: 'PRLV DEPENSES CARTE' }];
  const parts = [{ id: 'BQ1|e3|1#1', compte: 'BQ1', date: '2025-06-30', date_achat: '2025-06-10', montant: -1000, libelle: 'CB EPICERIE A', regle: 'r-courses', type: 'perso', pcg: null, bien: null },
    { id: 'BQ1|e3|1#2', compte: 'BQ1', date: '2025-06-30', date_achat: '2025-06-12', montant: -2000, libelle: 'PRLV EAU X', regle: 'r-eau', type: 'lmnp', pcg: '606100', bien: 'biena' }];
  assert.equal(calcul(parts, journal).jeu[1].complet, true);
  const faux = calcul([parts[0], { ...parts[1], montant: -1900 }], journal).jeu[1];
  assert.match(faux.a_prouver[0].raison, /somme des parts/);
});

test('2e passage identique : 0 clé écrite ; règles changées : nouveau jeu + nouvelle fin, ancien gardé', async () => {
  const { vu, s } = compte();
  const faits = creerFaits(s);
  const r1 = await rangerClassement(AN, ROBOT, opts(faits, { maintenant: new Date('2025-12-20T10:00:00.000Z') }));
  assert.equal(r1.classement.ecrites, 2);
  assert.equal(r1.classement.complet, true);
  const avant = vu.ecrites, appels = vu.appels;
  const r2 = await rangerClassement(AN, ROBOT, opts(faits, { maintenant: new Date('2025-12-21T10:00:00.000Z') }));
  assert.deepEqual([r2.classement.ecrites, r2.classement.deja, vu.ecrites - avant, vu.appels - appels], [0, true, 0, 0]);
  const ancien = (await faits.jeuActif('classement', AN)).cle;
  // règles changées (même résultat ligne à ligne, autre version des règles) : nouveau jeu, nouvelle fin
  const cfg2 = { ...CFG, version: 'essai-2' };
  const r3 = await rangerClassement(AN, ROBOT, opts(faits, { cfg: cfg2, maintenant: new Date('2025-12-22T10:00:00.000Z') }));
  assert.equal(r3.classement.ecrites, 2);
  const actif = await faits.jeuActif('classement', AN);
  assert.notEqual(actif.cle, ancien);
  assert.equal(actif.valeur.config_sha, empreinteConfig(cfg2));
  assert.equal((await faits.lire([ancien])).has(ancien), true, 'ancien jeu gardé');
  assert.equal((await faits.tranche('fin:classement:2025:')).length, 2);
  // retour aux anciennes règles : le jeu existe déjà, seule une fin est écrite
  const r4 = await rangerClassement(AN, ROBOT, opts(faits, { maintenant: new Date('2025-12-23T10:00:00.000Z') }));
  assert.equal(r4.classement.ecrites, 1);
  assert.equal((await faits.jeuActif('classement', AN)).cle, ancien);
});

test('erreurs du jeu rendues, jamais levées : base des faits absente, journal illisible, écriture refusée', async () => {
  assert.match((await rangerClassement(AN, ROBOT, opts(null))).erreur_jeu, /pas branchée/);
  assert.match((await rangerClassement(AN, ROBOT, opts(creerFaits(stockageMemoire()), { journal: async () => { throw new Error('panne'); } }))).erreur_jeu, /panne/);
  const casse = creerFaits({ ...stockageMemoire(), async inserer() { throw new Error('base 500'); } });
  assert.match((await rangerClassement(AN, ROBOT, opts(casse))).erreur_jeu, /base 500/);
});

/** dépôt mémoire de api/_compta_base.js, avec le stockage des faits et le journal injectés */
const depotAvec = (/** @type {any} */ faits, journal = async () => ({ ok: true, lignes: JOURNAL })) => Object.assign(depotMemoire([]), { faits, journalBanque: journal });
const o = (/** @type {any} */ d) => ({ depot: d, porte: async () => ({ ok: true }), maintenant: () => '2025-12-20T10:00:00.000Z' });

test('basebanque : base-banque écrit comme avant ET jeu « classement » rangé ; erreur du jeu = base-banque rangé quand même, erreur rendue', async () => {
  const faits = creerFaits(stockageMemoire());
  const d = depotAvec(faits);
  const r = await rangerBanque({ an: AN, lignes: ROBOT }, o(d));
  assert.equal(r.ok, true);
  assert.equal(r.lignes, 3);
  assert.equal(d.etat.get('base-banque:2025').lignes.length, 3);
  assert.equal(r.erreur_jeu, undefined);
  // règles réelles du dépôt (libellés fictifs) : le jeu est rangé, la ligne du journal a son classement
  assert.deepEqual([r.classement.ecrites, r.classement.lignes, r.classement.sans_classement], [2, 3, 0]);
  assert.ok((await faits.jeuActif('classement', AN)).valeur.lignes.length === 3);
  // aucune clé de faits écrite par le dépôt (seul api/_faits.js les écrit)
  assert.deepEqual([...d.etat.keys()].filter((k) => PREFIXES_FAITS.some((p) => k.startsWith(p))), []);
  // erreur du jeu : la banque est rangée, la réponse garde ses champs, l'erreur est dite
  const casse = creerFaits({ ...stockageMemoire(), async inserer() { throw new Error('base 500'); } });
  const d2 = depotAvec(casse);
  const r2 = await rangerBanque({ an: AN, lignes: ROBOT }, o(d2));
  assert.equal(r2.ok, true);
  assert.equal(d2.etat.get('base-banque:2025').lignes.length, 3);
  assert.match(r2.erreur_jeu, /base 500/);
  assert.equal(r2.classement, undefined);
  for (const k of ['pieces', 'reliees', 'sans_lien', 'verdicts']) assert.ok(k in r2, k);
});

test('aucune clé de faits écrite hors api/_faits.js dans les fichiers du lot', () => {
  for (const f of ['compta/faits/classement.js', 'api/_compta_faits_classement.js', 'api/_compta_base.js']) {
    assert.doesNotMatch(lire(f).replace(/^\s*\/\/.*$/gm, ''), /['"`](doc|fait|jeu|fin):/, f);
  }
});

test('chercher_base table « classement » : lignes du jeu actif filtrées par type, bien, mois, q ; sans jeu = note', async () => {
  const faits = creerFaits(stockageMemoire());
  const d = depotAvec(faits);
  let r = await chercherBase({ table: 'classement', an: AN }, { depot: d, faits });
  assert.equal(r.nombre, 0);
  assert.match(r.note, /aucun passage/);
  await rangerBanque({ an: AN, lignes: ROBOT }, o(d)); // base-banque (libellés) ; jeu refait ci-dessous avec les règles fictives
  await rangerClassement(AN, ROBOT, opts(faits, { maintenant: new Date(Date.now() + 1000) }));
  r = await chercherBase({ table: 'classement', an: AN }, { depot: d, faits });
  assert.equal(r.nombre, 3);
  assert.equal(r.complet, true);
  assert.equal(r.regle_version, VERSION_CLASSEMENT);
  assert.deepEqual(r.par_type, { intermediaire: 1, lmnp: 1, perso: 1 });
  assert.equal((await chercherBase({ table: 'classement', an: AN, type: 'lmnp' }, { depot: d, faits })).lignes[0].regle, 'r-eau');
  assert.equal((await chercherBase({ table: 'classement', an: AN, bien: 'bienb' }, { depot: d, faits })).nombre, 1);
  assert.equal((await chercherBase({ table: 'classement', an: AN, mois: '2025-03' }, { depot: d, faits })).nombre, 1);
  const q = await chercherBase({ table: 'classement', an: AN, q: 'epicerie' }, { depot: d, faits });
  assert.deepEqual(q.lignes.map((/** @type {any} */ l) => l.id), ['BQ1|e1|3#0']);
  assert.equal(q.somme_centimes, -1200);
  assert.deepEqual((await chercherBase({ table: 'classement', an: AN, verdict: 'reliee' }, { depot: d, faits })).filtres_ignores, ['verdict']);
});

test('robot « Classement » : erreur du jeu affichée comme ÉCART, sans chiffre', () => {
  assert.equal(messageJeu({ ok: true, classement: { ecrites: 0, deja: true, lignes: 3, a_prouver: 0, sans_classement: 0, complet: true } }, (x) => x).ecart, false);
  const m = messageJeu({ ok: true, erreur_jeu: 'base 500 ligne 1234' }, (x) => x.replace(/\d+/g, '…'));
  assert.equal(m.ecart, true);
  assert.match(m.texte, /^ÉCART jeu « classement »/);
  assert.doesNotMatch(m.texte, /\d/);
  assert.equal(messageJeu({ ok: false, erreur: 'x' }, (x) => x), null);
  // branché dans le robot
  assert.match(lire('compta/preuves/classement.mjs'), /messageJeu\(bb/);
});

test('outil chercher_base : table « classement » dans l\'enum ; api/_compta_base.js ≤ 700 lignes', async () => {
  assert.ok(lire('api/_outils_notes.js').includes("'soldes', 'classement']"));
  assert.ok(lire('api/_compta_base.js').split('\n').length <= 700);
});

// ——— Relecture 1 (21/12/2026) : tests écrits AVANT les corrections, données inventées ———
const CFG_P = { ...CFG, regles: [...CFG.regles, { id: 'r-quinc', sens: 'debit', libelle: '^CB QUINCAILLERIE', categorie: { type: 'piece', raison: 'catégorie lue sur la pièce' }, source: 'essai' }] };
const JOURNAL_P = [...JOURNAL, { compte: 'BQ1', releve: 'e1', rang: 6, date: '2025-05-02', montant: -4200, libelle: 'CB QUINCAILLERIE FICTIVE' }];
const ROBOT_P = [...ROBOT, { id: 'BQ1|e1|6#0', compte: 'BQ1', date: '2025-05-02', montant: -4200, libelle: 'CB QUINCAILLERIE FICTIVE', regle: 'r-quinc', type: 'piece', pcg: null, bien: null }];

test('G1 : ligne « pièce attendue » jamais « classee » ; jeu complet seulement sans pièce attendue (classement_complet à part)', () => {
  const j = calcul(ROBOT_P, JOURNAL_P, CFG_P).jeu[1];
  const p = j.lignes.find((/** @type {any} */ l) => l.id === 'BQ1|e1|6#0');
  assert.equal(p.statut, 'piece-attendue');
  assert.equal(p.type, 'piece');
  assert.equal(j.compteurs.pieces_attendues, 1);
  assert.equal(j.compteurs.a_prouver, 0);
  assert.equal(j.classement_complet, true);
  assert.equal(j.complet, false);
  // sans pièce attendue : complet
  const k = calcul(ROBOT).jeu[1];
  assert.deepEqual([k.classement_complet, k.complet], [true, true]);
});

test('G1 : robot « Classement » ne dit « complet » que si le jeu est complet ; pièces attendues citées', () => {
  const pas = messageJeu({ ok: true, classement: { ecrites: 2, deja: false, lignes: 4, a_prouver: 0, sans_classement: 0, pieces_attendues: 1, classement_complet: true, complet: false } }, (x) => x);
  assert.doesNotMatch(pas.texte, /, complet/);
  assert.match(pas.texte, /1 pièce\(s\) attendue\(s\)/);
  assert.match(pas.texte, /incomplet/);
  const oui = messageJeu({ ok: true, classement: { ecrites: 0, deja: true, lignes: 3, a_prouver: 0, sans_classement: 0, pieces_attendues: 0, classement_complet: true, complet: true } }, (x) => x);
  assert.match(oui.texte, /, complet$/);
});

test('G1 + M1 : chercher_base « classement » : incomplet cite les pièces attendues ; somme des seules lignes classées', async () => {
  const faits = creerFaits(stockageMemoire());
  const d = depotAvec(faits, async () => ({ ok: true, lignes: JOURNAL_P }));
  await rangerBanque({ an: AN, lignes: ROBOT_P }, o(d));
  // ligne à prouver en plus : montant différent du journal
  const envoi = [...ROBOT_P.slice(0, 1), { ...ROBOT_P[1], montant: -2600 }, ...ROBOT_P.slice(2)];
  await rangerClassement(AN, envoi, opts(faits, { cfg: CFG_P, journal: async () => ({ ok: true, lignes: JOURNAL_P }), maintenant: new Date(Date.now() + 1000) }));
  const r = await chercherBase({ table: 'classement', an: AN }, { depot: d, faits });
  assert.equal(r.complet, false);
  assert.equal(r.classement_complet, false);
  assert.match(r.incomplet, /1 ligne\(s\) « pièce attendue »/);
  const v = Object.fromEntries(r.lignes.map((/** @type {any} */ l) => [l.id, l.montant_verifie]));
  assert.deepEqual(v, { 'BQ1|e1|1#0': true, 'BQ1|e1|2#0': false, 'BQ1|e1|3#0': true, 'BQ1|e1|6#0': false });
  assert.equal(r.somme_centimes, 15000 - 1200);
  assert.equal(r.somme_non_verifiee_centimes, -2600 - 4200);
  assert.match(r.montant_est, /classée/);
  // la ligne pièce attendue ne porte pas « non vérifié sur le texte » (texte d'une pièce) mais sa vraie raison
  assert.doesNotMatch(String(r.lignes.find((/** @type {any} */ l) => l.id === 'BQ1|e1|6#0').verification), /sur le texte/);
});

test('M2 : filtre inconnu = erreur claire, jamais 0 ligne / 0 € en silence', async () => {
  const faits = creerFaits(stockageMemoire());
  const d = depotAvec(faits);
  await rangerBanque({ an: AN, lignes: ROBOT }, o(d));
  await rangerClassement(AN, ROBOT, opts(faits, { maintenant: new Date(Date.now() + 1000) }));
  const c = (/** @type {any} */ a) => chercherBase({ table: 'classement', an: AN, ...a }, { depot: d, faits });
  assert.match((await c({ type: 'lmpn' })).erreur, /type inconnu/);
  assert.match((await c({ theme: '999999' })).erreur, /theme inconnu/);
  assert.match((await c({ bien: 'bienz' })).erreur, /bien inconnu/);
  assert.match((await c({ mois: '2024-03' })).erreur, /hors de l'exercice/);
  // filtres connus : réponse normale, même à 0 ligne (type non_classee permis, theme d'une règle sans ligne)
  assert.equal((await c({ type: 'non_classee' })).nombre, 0);
  assert.equal((await c({ theme: '615000' })).nombre, 0);
  assert.equal((await c({ theme: '606100' })).nombre, 1);
  assert.equal((await c({ bien: 'biena' })).nombre, 1);
});

test('jeu d\'une ancienne version du code : jamais lu comme sûr (relancer le robot)', async () => {
  const faits = creerFaits(stockageMemoire());
  const d = depotAvec(faits);
  const { jeu } = calcul(ROBOT);
  const vieux = { ...jeu[1], version_code: 'classement-jeu-1' };
  const cle = cleJeu('classement', AN, vieux);
  await faits.ajouter([[cle, vieux], [cleFin('classement', AN, MAINTENANT), { jeu: cle }]]);
  const r = await chercherClassement(AN, {}, '', faits, d);
  assert.match(String(r.erreur), /ancienne version/);
});

test('F1 : le robot calcule le bien sur le libellé sans pied, comme le serveur', () => {
  const sources = [{ id: 'plat', proprietes: { 4321: 'bienb', 9876: 'bienc' } }];
  const u = { id: 'BQ1|e1|1', part: 0, compte: 'BQ1', date: '2025-02-03', montant: 15000, libelle: 'VIR PLATEFORME 4321 SEJOUR | Page 1 / 2 | 9876 RUE FICTIVE', regle: 'r-loyer', categorie: { type: 'intermediaire', source: 'plat' } };
  const l = ligneEnBase(u, sources);
  assert.equal(l.libelle, 'VIR PLATEFORME 4321 SEJOUR');
  assert.equal(l.bien, 'bienb');
  assert.equal(l.id, 'BQ1|e1|1#0');
  assert.match(lire('compta/preuves/classement.mjs'), /ligneEnBase\(/);
});

test('F2 : rangerBanque ne lève jamais à cause du jeu (base des faits qui lève à la lecture)', async () => {
  const d = Object.assign(depotMemoire([]), { journalBanque: async () => ({ ok: true, lignes: JOURNAL }) });
  Object.defineProperty(d, 'faits', { get() { throw new Error('faits cassés'); } });
  // la base des faits est relue ailleurs (liens, verdicts) : seul compte ici que le jeu rende erreur_jeu sans lever
  let r;
  try { r = await rangerBanque({ an: AN, lignes: ROBOT }, o(d)); } catch (e) { assert.fail(`levé : ${/** @type {any} */ (e).message}`); }
  assert.match(String(r.erreur_jeu), /faits cassés/);
  assert.equal(d.etat.get('base-banque:2025').lignes.length, 3);
});
