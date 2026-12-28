// Lot a-prouver-raisons-2 (étape 77, lot V, 28/12/2026) : « lignes-a-prouver » et « attente-non-soldee » levées seulement quand chaque ligne
// à prouver non choisie est un papier attendu (même juge classerAttente), nombre et solde rangés égaux ; ces lignes passent en en_attente,
// jamais prouvées. Écrit avant le code : un essai par cas réel et par panne de docs/lancements/LOT-a-prouver-raisons-2.json, un par limite.
// Montants (centimes), dates, comptes, empreintes et identifiants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { REGLAGES, jugerJournal, CODES_ATTENTE } from '../compta/preuves/journal-validable.js';
import { attenduDe } from '../compta/preuves/forme-journaux.js';
import { JEUX_PLATEFORMES, restesIntermediaires } from '../compta/preuves/journal-plateformes.js';
import { copie, juste, sansLimite } from './monde-journaux-justes.js';

const req = createRequire(import.meta.url), CAUSES = req('../config/causes.json');
const AN = 2031, CALCUL = 'c'.repeat(64), APRES = `${AN + 1}-01-01`, FIN = `${AN}-12-31`; // inventé
const PF = copie(REGLAGES); PF.journaux.lmnp.intermediaires = Object.fromEntries(Object.entries(PF.journaux.lmnp.intermediaires).filter(([f]) => JEUX_PLATEFORMES.includes(f)));
const RUBRIQUES = ['dotations', 'interets-courus', 'sejours-a-recevoir', 'charges-d-avance', 'dettes-fournisseurs', 'sorties', 'produits-constates-avance', 'versements-en-transit', 'part-privee'];
const H = (c) => c.repeat(64); // inventé
const SRC = (n, c = 'a') => `A|${H(c)}|${n}`; // inventé : forme banque compte|relevé|rang
const ligne = (compte, debit = 0, credit = 0, statut = 'reliee', causes) => ({ compte, aux: null, debit, credit, statut, raison: null, ...(causes ? { causes: causes.map((code) => ({ code, ref: null })) } : {}) });
const ecriture = (source, lignes, date = `${AN}-05-04`) => ({ source, date, origine: 'banque', lignes }); // inventé
const vide = () => ({ debit: 0, credit: 0, solde: 0, statut: 'prouve', a_prouver: 0 });
const soldes = (cfg) => Object.entries(cfg.comptes).map(([compte, num]) => ({ compte, num, date: FIN, attendu: 5, journal: 5, egal: true })); // inventé
function meuble(R = PF) {
  const v = juste('lmnp', { ...attenduDe('LMNP', AN, R.journaux), calcul: CALCUL }), cfg = R.journaux.lmnp;
  v.calcul = CALCUL;
  v.journal.ecritures = [ecriture('A|r|0', [ligne('512010', 700), ligne('706000', 0, 700)])]; // inventé
  v.journal.prets = R.prets.filter((p) => p.comptes.length).map((p) => ({ pret: p.id, compte: p.comptes[0], etat: 'partage', complet: true, ecart_restant_du: 0 }));
  v.journal.balance = Object.fromEntries(['512010', '706000', '471000', ...R.prets.flatMap((p) => [...p.comptes, ...(p.compte_differes ? [p.compte_differes] : [])]), '164800', '168840'].map((c) => [c, vide()])); // inventé
  v.journal.controles_banque.soldes = soldes(cfg);
  v.journal.controles_banque.releves = Object.keys(cfg.comptes).map((compte, i) => ({ compte, releve: 'r', etat: i ? 'juste' : 'à cheval', fin: FIN }));
  v.fin_annee.familles = RUBRIQUES.map((famille) => ({ famille, etat: 'complete' }));
  const fam = Object.keys(cfg.intermediaires).map((famille) => ({ famille, etat: 'complete', biens: ['x'] }));
  v.plateformes.familles = fam.filter((f) => JEUX_PLATEFORMES.includes(f.famille)); v.gerants.familles = fam.filter((f) => !JEUX_PLATEFORMES.includes(f.famille)); v.conciergerie.familles = [];
  v.plateformes.restes = restesIntermediaires(cfg.intermediaires, {}, v.plateformes.familles).map((r) => ({ ...r, ...(JEUX_PLATEFORMES.includes(r.famille) ? { du: 0, ecart: 0, du_statut: 'lue', du_raisons: [], du_attente: [], du_dit: 'x' } : { attendu: 0, egal: true, imprime: null }) }));
  return v;
}
function societe() {
  const v = juste('societe', { ...attenduDe('FCI', AN, REGLAGES.journaux) }), cfg = REGLAGES.journaux.entites.FCI;
  v.ecritures = [ecriture('S|r|0', [ligne('512001', 700), ligne('706000', 0, 700)])]; // inventé
  v.balance = { 512001: vide(), 706000: vide(), 471000: vide() }; // inventé
  v.controles.soldes_banque = soldes(cfg);
  v.controles.arretes = { total: 12, controles: 12, egaux: 12, ecarts: [], non_controles: [] }; // inventé
  return v;
}
const comparaison = () => { const f = juste('fec-lmnp', { an: AN, calcul: CALCUL }); f.calcul = CALCUL; return f; };
const M = (journal, recherche) => sansLimite(jugerJournal({ entite: 'LMNP', an: AN, jour: APRES, a_jour: true, journal, comparaison: comparaison(), ...(recherche === undefined ? {} : { recherche }) }, PF)); // lot hors-suivis-a-prouver-1 : limite jugée à part
/** une ligne au 471 à prouver (débit m), son autre côté à la banque */
const att = (v, source, causes, m = 9, statut = 'a-prouver') => { v.journal.ecritures.push(ecriture(source, [ligne('512010', 0, m), ligne('471000', m, 0, statut, causes)])); }; // inventé
/** recherche rangée : lignes {id, etat, complet, close, avec} */
const RL = (id, o = {}) => ({ id, ligne: H('e'), etat: 'aucune-piece', complet: true, close: true, avec: 0, ...o }); // inventé
const R = (lignes, o = {}) => ({ v: 1, requetes: 'q1', dossiers: true, pages_blanches: false, lignes, ...o }); // inventé
const CODE = 'compte d\'attente, référence de la ligne en face non rangée', CHOIX = 'compte d\'attente, choix comptable à faire', RECH = 'compte d\'attente, recherche du papier à faire';
const PAP = 'papier attendu', OCR = 'papier attendu, montant non vérifié sur la pièce (lu par OCR ou non lu), à confirmer';
const du471 = (r) => r.raisons.filter((x) => x.champ === '.journal.ecritures[].lignes[].compte' && x.exige === 'aucune ligne au compte d\'attente');
const vus = (r) => du471(r).map((x) => `${x.vu}(${x.nombre})${x.permanent ? 'P' : ''}`);
/** une seule ligne jugée : sa raison ou son attente */
const seul = (causes, recherche, o = {}) => { const v = meuble(); att(v, o.source || SRC(1), causes, 9, o.statut); return M(v, recherche); }; // inventé


const LAP = 'lignes-a-prouver', ANS = 'attente-non-soldee', FNP = 'factures-de-decembre-non-payees-non-lues';
const ENDROITS = ['dossiers lus', 'mails fouillés en entier', 'fenêtre close'];
/** raisons du journal jugées bloquantes par leur code */
const codesB = (r) => r.raisons.filter((x) => x.champ === '.journal.raisons[].code').map((x) => x.vu);
/** une charge à prouver (débit m) payée par la banque */
const charge = (v, source, causes, m = 7, o = {}) => { v.journal.ecritures.push(ecriture(source, [ligne('512010', 0, m), ligne(o.compte || '606000', o.credit ? 0 : m, o.credit ? m : 0, o.statut || 'a-prouver', causes)])); }; // inventé
/** raisons rangées du journal : celles du monde juste, plus les codes donnés */
const raisons = (v, ...x) => { v.journal.raisons.push(...x); return v; };
/** journal type du cas 1 : 2 charges et 2 lignes d'attente papier, recherche finie pour les 4 */
function cas1() {
  const v = meuble(); charge(v, SRC(1), ['nature-non-lue'], 7); charge(v, SRC(2), ['nature-non-lue'], 8); att(v, SRC(3), ['nature-non-lue'], 9); att(v, SRC(4), ['nature-non-lue'], 10); // inventé
  v.journal.balance['471000'].solde = 19; v.journal.balance['471000'].debit = 19; // inventé
  raisons(v, { code: LAP, nombre: 4 }, { code: ANS });
  return { v, rech: R([1, 2, 3, 4].map((n) => RL(`${SRC(n)}#0`, { ligne: H(String(n)) })) ) };
}
const plein = (o = {}) => ({ v: 1, requetes: 'q1', dossiers: true, pages_blanches: false, lignes: [], ...o }); // inventé

test('cas 1 : charges et attente papier, recherche finie : les deux raisons levées, chaque ligne une fois en attente, prêt, jamais validable', () => {
  const { v, rech } = cas1(); const r = M(v, rech);
  assert.deepEqual(codesB(r), []); assert.deepEqual(r.raisons, []);
  assert.equal(r.validable, false); assert.equal(r.pret, true);
  assert.equal(r.en_attente.nombre, 4); assert.equal(r.en_attente.montant, 34); // inventé
  assert.deepEqual(r.en_attente.par_raison, [{ vu: PAP, nombre: 4, montant: 34 }]); // inventé
  assert.deepEqual(r.en_attente.lignes, [1, 2, 3, 4].map((n) => ({ empreintes: [H(String(n))], endroits: ENDROITS })));
  assert.ok(!JSON.stringify(r.en_attente).includes('A|'), 'jamais la source (nom de la banque)');
});

test('cas 2 : une ligne de choix (charge-ou-immobilisation) parmi des papiers : lignes-a-prouver reste, pret faux', () => {
  const { v, rech } = cas1(); charge(v, SRC(5), ['charge-ou-immobilisation'], 3); v.journal.raisons.find((x) => x.code === LAP).nombre = 5; // inventé
  rech.lignes.push(RL(`${SRC(5)}#0`)); const r = M(v, rech);
  assert.ok(codesB(r).includes(LAP)); assert.equal(r.pret, false); assert.equal(r.en_attente.lignes.length, 2, 'seules les lignes du compte d\'attente');
});

test('cas 3 : recherche pas finie (mails non finis, fenêtre ouverte) : jamais papier, lignes-a-prouver reste', () => {
  for (const o of [{ etat: 'mails-non-finis', complet: false }, { close: false }]) {
    const { v, rech } = cas1(); rech.lignes[0] = RL(`${SRC(1)}#0`, o); const r = M(v, rech);
    assert.ok(codesB(r).includes(LAP), JSON.stringify(o)); assert.equal(r.en_attente.nombre, 2);
  }
});

test('cas 4 : sans cause, cause inconnue, débit et crédit nuls ou tous deux positifs, source hors banque : code, rien levé', () => {
  const variantes = [
    (v) => charge(v, SRC(5), undefined), (v) => charge(v, SRC(5), ['cause-inventee']),
    (v) => v.journal.ecritures.push(ecriture(SRC(5), [ligne('606000', 0, 0, 'a-prouver', ['nature-non-lue'])])),
    (v) => v.journal.ecritures.push(ecriture(SRC(5), [ligne('606000', 2, 2, 'a-prouver', ['nature-non-lue'])])),
    (v) => charge(v, 'od|fin|1', ['nature-non-lue']),
  ];
  for (const [i, f] of variantes.entries()) {
    const { v, rech } = cas1(); f(v); v.journal.raisons.find((x) => x.code === LAP).nombre = 5; rech.lignes.push(RL(`${SRC(5)}#0`), RL('od|fin|1#0'));
    const r = M(v, rech); assert.ok(codesB(r).includes(LAP), `variante ${i}`); assert.equal(r.pret, false);
  }
});

test('cas 5 et panne donnée absente : recherche absente, autre version, schéma faux : rien levé', () => {
  for (const rech of [undefined, null, plein({ v: 2 }), { v: 1, lignes: 'x' }]) {
    const { v } = cas1(); const r = M(v, rech);
    assert.ok(codesB(r).includes(LAP)); assert.ok(codesB(r).includes(ANS)); assert.equal(r.pret, false);
    assert.equal(r.en_attente.lignes, undefined);
  }
});

test('cas 6 : raison lignes-a-prouver sans aucune ligne à prouver : reste', () => {
  const v = raisons(meuble(), { code: LAP, nombre: 1 }); delete v.journal.balance['471000']; const r = M(v, plein());
  assert.deepEqual(codesB(r), [LAP]);
});

test('cas 7 : ligne d\'attente lettrée en paire et les autres papier : attente-non-soldee levée ; une restante non papier : reste', () => {
  const { v, rech } = cas1();
  v.journal.ecritures.push(ecriture('A|' + H('f') + '|8', [ligne('512010', 0, 5), ligne('471000', 5, 0)]), ecriture('A|' + H('f') + '|9', [ligne('512010', 5), ligne('471000', 0, 5)])); // inventé
  v.lettrage = { comptes: [{ compte: '471000', groupes: [{ sources: ['A|' + H('f') + '|8', 'A|' + H('f') + '|9'] }], sans_lettre: { lignes: 0 } }] };
  let r = M(v, rech); assert.ok(!codesB(r).includes(ANS)); assert.ok(!codesB(r).includes(LAP));
  const b = cas1(); att(b.v, SRC(6), ['bien-non-lu'], 2); b.v.journal.balance['471000'].solde = 21; b.v.journal.raisons.find((x) => x.code === LAP).nombre = 5; b.rech.lignes.push(RL(`${SRC(6)}#0`)); // inventé
  r = M(b.v, b.rech); assert.ok(codesB(r).includes(ANS)); assert.ok(codesB(r).includes(LAP));
});

test('cas 8 : autre raison bloquante (achats-de-decembre-non-lus) : inchangée, pret faux', () => {
  const { v, rech } = cas1(); v.journal.raisons = v.journal.raisons.filter((x) => x.code !== 'achats-de-decembre-carte-lus'); raisons(v, { code: 'achats-de-decembre-non-lus' });
  const r = M(v, rech); assert.ok(codesB(r).includes('achats-de-decembre-non-lus')); assert.ok(!codesB(r).includes(LAP)); assert.equal(r.pret, false); assert.equal(r.validable, false);
});

test('cas 9 et limite 4 : le papier arrive (reliee) : la ligne sort de en_attente au calcul suivant ; tout relié : validable', () => {
  const { v, rech } = cas1(); v.journal.ecritures[1].lignes[1].statut = 'reliee'; v.journal.raisons.find((x) => x.code === LAP).nombre = 3;
  let r = M(v, rech); assert.equal(r.en_attente.nombre, 3); assert.equal(r.en_attente.lignes.length, 3); assert.equal(r.pret, true);
  const w = meuble(); charge(w, SRC(1), ['nature-non-lue'], 7, { statut: 'reliee' }); delete w.journal.balance['471000'];
  r = M(w, rech); assert.equal(r.validable, true); assert.equal(r.en_attente.nombre, 0); assert.equal(r.en_attente.lignes, undefined);
});

test('cas 10 : montant-incertain (OCR) : lignes-a-prouver reste', () => {
  const { v, rech } = cas1(); charge(v, SRC(5), ['montant-incertain'], 3); v.journal.raisons.find((x) => x.code === LAP).nombre = 5; rech.lignes.push(RL(`${SRC(5)}#0`, { etat: 'piece-nom-mot', complet: false, close: false })); // inventé
  const r = M(v, rech); assert.ok(codesB(r).includes(LAP)); assert.equal(r.pret, false);
});

test('cas 11 : lignes choisies exclues par leur source ; nombre rangé = lignes non choisies : levée', () => {
  const { v, rech } = cas1(); charge(v, SRC(5), ['bien-non-lu'], 3); charge(v, SRC(6), undefined, 2); // inventé
  v.journal.sans_justificatif.comptees = [{ source: SRC(5), compte: '606000', montant: 3 }]; v.journal.sans_justificatif.non_comptees = [{ source: `${SRC(6)}#0`, montant: 2 }]; // inventé
  raisons(v, { code: 'sans-justificatif', nombre: 2 });
  const r = M(v, rech); assert.deepEqual(codesB(r), []); assert.equal(r.en_attente.nombre, 4); assert.equal(r.pret, true);
});

test('cas 12 : nombre rangé différent des lignes trouvées : rien levé', () => {
  for (const n of [3, 5, 0, -1, 1.5, '4', undefined]) {
    const { v, rech } = cas1(); const x = v.journal.raisons.find((y) => y.code === LAP); if (n === undefined) delete x.nombre; else x.nombre = n;
    const r = M(v, rech); assert.ok(codesB(r).includes(LAP), String(n)); assert.equal(r.en_attente.nombre, 2, String(n));
  }
});

test('cas 13 : à prouver d\'OD, d\'à-nouveaux, de prêt, de part de carte sans cause : code, une sorte de source à la fois', () => {
  for (const s of ['od|fin|1', 'ouverture|2030|1', 'pret|p1|3', `${SRC(5)}#1`]) {
    const { v, rech } = cas1(); charge(v, s, undefined, 3); v.journal.raisons.find((x) => x.code === LAP).nombre = 5; rech.lignes.push(RL(s.includes('#') ? s : `${s}#0`)); // inventé
    const r = M(v, rech); assert.ok(codesB(r).includes(LAP), s);
  }
});

test('cas 14 : ligne d\'attente papier comptée une seule fois', () => {
  const { v, rech } = cas1(); const r = M(v, rech);
  assert.equal(r.en_attente.par_raison[0].nombre, 4); assert.equal(new Set(r.en_attente.lignes.map((x) => x.empreintes[0])).size, 4);
});

test('cas 15 : solde du compte d\'attente différent de la somme signée de ses lignes papier : attente-non-soldee reste', () => {
  for (const s of [18, -19, 20, undefined, '19']) {
    const { v, rech } = cas1(); if (s === undefined) delete v.journal.balance['471000'].solde; else v.journal.balance['471000'].solde = s;
    const r = M(v, rech); assert.ok(codesB(r).includes(ANS), String(s));
  }
});

test('cas 16 : société : lignes-a-prouver reste, recherche jamais appliquée', () => {
  const v = societe(); v.ecritures.push(ecriture(SRC(1), [ligne('512001', 0, 9), ligne('606000', 9, 0, 'a-prouver', ['nature-non-lue'])])); // inventé
  const r = jugerJournal({ entite: 'FCI', an: AN, jour: APRES, a_jour: true, journal: v, recherche: R([RL(`${SRC(1)}#0`)]) }, REGLAGES);
  assert.equal(r.validable, false); assert.equal(r.pret, false); assert.deepEqual(r.en_attente, { nombre: 0, montant: 0, par_raison: [] });
});

test('cas 17 : toutes les lignes papier mais factures de décembre non payées non lues : reste, permanente, pret faux', () => {
  const { v, rech } = cas1(); raisons(v, { code: FNP });
  const r = jugerJournal({ entite: 'LMNP', an: AN, jour: APRES, a_jour: true, journal: v, comparaison: comparaison(), recherche: rech }, PF);
  const x = r.raisons.find((y) => y.vu === FNP); assert.ok(x); assert.equal(x.permanent, true);
  assert.ok(!codesB(r).includes(LAP)); assert.equal(r.pret, false); assert.equal(r.validable, false);
});

test('cas 18 : montant non vérifié au compte d\'attente parmi des papiers : lignes-a-prouver reste, attente comptée une fois comme avant', () => {
  const { v, rech } = cas1(); att(v, SRC(5), ['montant-incertain'], 5); v.journal.balance['471000'].solde = 24; v.journal.raisons.find((x) => x.code === LAP).nombre = 5; // inventé
  rech.lignes.push(RL(`${SRC(5)}#0`, { etat: 'piece-nom-mot', complet: false, close: false }));
  const r = M(v, rech); assert.ok(codesB(r).includes(LAP)); assert.ok(codesB(r).includes(ANS));
  assert.deepEqual(r.en_attente.par_raison, [{ vu: PAP, nombre: 2, montant: 19 }, { vu: OCR, nombre: 1, montant: 5 }]); // inventé
});

test('cas 19 : « X » et « X#0 » = une ligne ; deux choix pour une ligne ou choix sans ligne : la raison reste', () => {
  const ok = cas1(); charge(ok.v, SRC(5), ['bien-non-lu'], 3); ok.v.journal.sans_justificatif.comptees = [{ source: `${SRC(5)}#0`, compte: '606000', montant: 3 }]; raisons(ok.v, { code: 'sans-justificatif', nombre: 1 }); // inventé
  assert.ok(!codesB(M(ok.v, ok.rech)).includes(LAP));
  for (const choix of [[`${SRC(5)}#0`, SRC(5)], [`${SRC(5)}#0`, SRC(9)], [7]]) {
    const { v, rech } = cas1(); charge(v, SRC(5), ['bien-non-lu'], 3); v.journal.sans_justificatif.comptees = choix.map((source) => ({ source, compte: '606000', montant: 3 })); // inventé
    const r = M(v, rech); assert.ok(codesB(r).includes(LAP), JSON.stringify(choix));
  }
});

test('cas 20 : part de carte « #k » papier : levée si la recherche porte la part, sinon recherche à faire', () => {
  const p = `${SRC(5)}#2`;
  const a = cas1(); charge(a.v, p, ['nature-non-lue'], 3); a.v.journal.raisons.find((x) => x.code === LAP).nombre = 5; a.rech.lignes.push(RL(p, { ligne: H('9') })); // inventé
  let r = M(a.v, a.rech); assert.ok(!codesB(r).includes(LAP)); assert.equal(r.en_attente.nombre, 5);
  const b = cas1(); charge(b.v, p, ['nature-non-lue'], 3); b.v.journal.raisons.find((x) => x.code === LAP).nombre = 5;
  r = M(b.v, b.rech); assert.ok(codesB(r).includes(LAP));
});

test('cas 21 : encaissement papier au compte d\'attente : les deux raisons restent, la ligne reste comptée comme avant', () => {
  const { v, rech } = cas1(); v.journal.ecritures.push(ecriture(SRC(5), [ligne('512010', 4), ligne('471000', 0, 4, 'a-prouver', ['nature-non-lue'])])); // inventé
  v.journal.balance['471000'].solde = 15; v.journal.raisons.find((x) => x.code === LAP).nombre = 5; rech.lignes.push(RL(`${SRC(5)}#0`)); // inventé
  const r = M(v, rech); assert.ok(codesB(r).includes(LAP)); assert.ok(codesB(r).includes(ANS)); assert.equal(r.en_attente.par_raison[0].nombre, 3);
});

test('cas 22 : raison présente deux fois : reste', () => {
  for (const code of [LAP, ANS]) { const { v, rech } = cas1(); raisons(v, code === LAP ? { code, nombre: 4 } : { code }); assert.ok(codesB(M(v, rech)).includes(code), code); }
});

test('cas 23 : ligne papier sur 472 : ne compte pas pour attente-non-soldee', () => {
  const { v, rech } = cas1(); v.journal.ecritures.push(ecriture(SRC(5), [ligne('512010', 0, 3), ligne('472000', 3, 0, 'a-prouver', ['nature-non-lue'])])); v.journal.balance['472000'] = { debit: 3, credit: 0, solde: 3, statut: 'a-prouver', a_prouver: 1 }; // inventé
  v.journal.balance['471000'].solde = 22; v.journal.raisons.find((x) => x.code === LAP).nombre = 5; rech.lignes.push(RL(`${SRC(5)}#0`)); // inventé
  const r = M(v, rech); assert.ok(codesB(r).includes(ANS)); assert.ok(!codesB(r).includes(LAP));
});

test('cas 24 : journal d\'aujourd\'hui (OD sans cause, factures posée) : rien levé', () => {
  const { v, rech } = cas1(); charge(v, 'od|fin-annee|1', undefined, 3); charge(v, 'gerant|x|1', undefined, 2); v.journal.raisons.find((x) => x.code === LAP).nombre = 6; raisons(v, { code: FNP }); // inventé
  const r = jugerJournal({ entite: 'LMNP', an: AN, jour: APRES, a_jour: true, journal: v, comparaison: comparaison(), recherche: rech }, PF);
  assert.ok(r.raisons.some((x) => x.vu === LAP)); assert.ok(r.raisons.some((x) => x.vu === FNP)); assert.equal(r.pret, false);
});

test('panne réponse illisible : journal, choix, jambe ou raison illisibles : rien levé, jamais d\'exception', () => {
  const casses = [(v) => { v.journal.sans_justificatif.comptees = 'x'; }, (v) => { v.journal.ecritures.push(null, 7, { lignes: [null] }); }, (v) => { v.journal.raisons.push(null, { code: 3 }); }, (v) => { v.journal.balance['471000'] = null; }];
  for (const [i, f] of casses.entries()) { const { v, rech } = cas1(); f(v); let r; assert.doesNotThrow(() => { r = M(v, rech); }, `cas ${i}`); assert.equal(r.validable, false); }
  const { v, rech } = cas1(); v.journal.sans_justificatif.comptees = [{ source: 7 }]; assert.ok(codesB(M(v, rech)).includes(LAP));
});

test('limites 1 à 3 : seule « papier attendu » lève ; jamais prouvée ; validable faux tant qu\'une ligne est en attente', () => {
  const { v, rech } = cas1(); const r = M(v, rech);
  assert.equal(r.validable, false); assert.equal(r.pret, true); assert.ok(r.en_attente.par_raison.every((x) => x.vu === PAP));
  assert.ok(!JSON.stringify(r).includes('prouv'), 'aucune ligne dite prouvée');
});

test('limite 5 : un seul mécanisme (en_attente), aucun fichier public ne lit cette sortie', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const lus = readdirSync(new URL('../public/', import.meta.url), { recursive: true }).filter((f) => /\.(js|html)$/.test(String(f))).filter((f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8').includes('jugerJournal'));
  assert.deepEqual(lus, []);
});

test('relecture : ligne de banque (512) à prouver de cause papier : jamais papier, la raison reste', () => {
  const { v, rech } = cas1(); v.journal.ecritures.push(ecriture(SRC(5), [ligne('512010', 3, 0, 'a-prouver', ['nature-non-lue']), ligne('706000', 0, 3)])); v.journal.raisons.find((x) => x.code === LAP).nombre = 5; rech.lignes.push(RL(`${SRC(5)}#0`)); // inventé
  const r = M(v, rech); assert.ok(codesB(r).includes(LAP)); assert.equal(r.en_attente.nombre, 2);
});

test('relecture : sources en double (deux écritures de même source, ou deux lignes papier d\'une écriture) : rien levé', () => {
  const a = cas1(); charge(a.v, SRC(1), ['nature-non-lue'], 7); a.v.journal.raisons.find((x) => x.code === LAP).nombre = 5; // inventé
  let r = M(a.v, a.rech); assert.ok(codesB(r).includes(LAP)); assert.equal(r.en_attente.nombre, 2);
  const b = cas1(); b.v.journal.ecritures.push(ecriture(SRC(5), [ligne('606000', 3, 0, 'a-prouver', ['nature-non-lue']), ligne('471000', 3, 0, 'a-prouver', ['nature-non-lue']), ligne('512010', 0, 6)])); // inventé
  b.v.journal.balance['471000'].solde = 22; b.v.journal.raisons.find((x) => x.code === LAP).nombre = 6; b.rech.lignes.push(RL(`${SRC(5)}#0`)); // inventé
  r = M(b.v, b.rech); assert.ok(codesB(r).includes(LAP)); assert.equal(r.en_attente.lignes.length, 3, 'ligne du 471 une fois, la charge de même source jamais ajoutée');
});
