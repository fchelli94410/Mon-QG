// Lot A63a (action 63, 23/12/2026) : FEC du cabinet comparé compte par compte au journal de l'appli (compta/preuves/fec-comptes.js).
// Un test au moins par cas de docs/lancements/LOT-A63a.json. Chiffres, comptes, biens et pièces inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { comparerFec } from '../compta/preuves/fec-comptes.js';


const req = createRequire(import.meta.url);
const CFG = { comptes: { A: '512010', B: '512020' }, exploitant: '108000', carte: '467900', attente: '471000', virement_interne: '580000', delai_virement_jours: 5, delai_rapprochement_jours: 45 };
/** écriture : [source, date, [compte, montant signé (+ débit), statut?]…] */
const E = ([source, date, ...j]) => ({ source, date, lignes: j.map(([compte, m, statut = 'prouve']) => ({ compte, debit: Math.max(m, 0), credit: Math.max(-m, 0), statut })) });
const JR = (es, o = {}) => {
  // comme le vrai journal : chaque compte de banque est soldé par son virement de clôture, sauf ouvert: true
  const { ouvert, ...reste } = o, ecritures = es.map(E), balance = {}, b5 = (c) => ecritures.flatMap((e) => e.lignes).filter((y) => y.compte === c).reduce((s, y) => s + y.debit - y.credit, 0);
  if (!ouvert) for (const c of ['512010', '512020']) { const m = b5(c); if (m) ecritures.push(E([`passage-cloture|${c}`, `${ecritures[0].date.slice(0, 4)}-12-31`, [c, -m], ['108000', m]])); }
  for (const e of ecritures) for (const y of e.lignes) { const b = balance[y.compte] || (balance[y.compte] = { debit: 0, credit: 0, solde: 0 }); b.debit += y.debit; b.credit += y.credit; b.solde = b.debit - b.credit; }
  return { statut: 'brouillon', raisons: [], ecritures, balance, ...reste };
};
/** FEC du cabinet : [journal, numéro, date, [compte, montant signé]…] ; clé = c<écriture>-<rang> */
const F = (es) => es.flatMap(([journal, ecriture, date, ...j]) => j.map(([compte, m], i) => ({ cle: `${journal}${ecriture}-${i}`, journal, ecriture, date, compte, libelle: 'x', debit: Math.max(m, 0), credit: Math.max(-m, 0) })));
const PIECES = [{ id: 'p31', date: '2031-05-01' }, { id: 'p30', date: '2030-05-01' }];
const K = (type, lignes, o = {}) => ({ id: `k-${type}`, type, motif: 'motif écrit pour cet essai', piece: 'p31', lignes, ...o });
const R = (app, cab, o = {}) => comparerFec({ an: 2031, cfg: CFG, journal: JR(app, o.jr), fec: F(cab), pieces: PIECES, biensQuotePart: ['b1'], ...o });
const cpt = (r, c) => { assert.equal(r.erreur, undefined); return r.comptes.find((x) => x.compte === c); }, codes = (r) => r.raisons.map((x) => x.code);
const refusee = (r, re) => { assert.equal(r.erreur, undefined); assert.ok(r.causes_refusees.length >= 1); for (const x of r.causes_refusees) assert.match(x.raison, re); assert.ok(r.compteurs.sans_cause > 0); };
const ACHAT = ['s1', '2031-03-05', ['512010', -900], ['606000', 900]], ACHAT_C = ['HA', '1', '2031-03-04', ['606000', 900], ['108000', -900]];

test('compte égal : « égal » et « prouvé » séparés', () => {
  let r = R([ACHAT], [ACHAT_C]);
  assert.deepEqual([cpt(r, '606000').etat, cpt(r, '606000').prouve, cpt(r, '108000').etat, cpt(r, '108000').prouve], ['egal', true, 'egal', true]); assert.equal(r.compteurs.sans_cause, 0); assert.equal(r.compteurs.comptes_de_passage, 1);
  r = R([['s1', '2031-03-05', ['512010', -900], ['606000', 900, 'a-prouver']]], [ACHAT_C]); assert.deepEqual([cpt(r, '606000').etat, cpt(r, '606000').prouve], ['egal', false]);
});

test('écart : lignes restées seules des deux côtés, somme au centime, montant de la cause jamais saisi', () => {
  const app = [ACHAT, ['s2', '2031-04-05', ['512010', -50], ['606000', 50]]], cab = [ACHAT_C, ['HA', '2', '2031-06-01', ['606000', 70], ['108000', -70]]];
  let r = R(app, cab), c = cpt(r, '606000');
  assert.equal(c.etat, 'ecart'); assert.deepEqual(c.ecart, { debit: -20, credit: 0, solde: -20 }); assert.deepEqual(c.sans_cause, { nombre: 2, solde: -20, lignes: ['appli:s2#1', 'cabinet:HA2-0'] }); assert.equal(r.compteurs.sans_cause, 2);
  assert.equal(r.comptes.reduce((s, x) => s + x.ecart.solde, 0), 0);
  r = R(app, cab, { causes: [K('oubli', ['appli:s2#0', 'appli:s2#1'], { montant: 99999 }), K('mauvaise-annee', ['cabinet:HA2-0', 'cabinet:HA2-1'], { piece: 'p30' })] }); c = cpt(r, '606000');
  assert.deepEqual(c.causes.map((k) => [k.type, k.statut, k.debit, k.credit, k.solde]), [['mauvaise-annee', 'explique', -70, 0, -70], ['oubli', 'explique', 50, 0, 50]]); assert.equal(c.sans_cause.nombre, 0); assert.equal(r.compteurs.sans_cause, 0); assert.equal(r.fini, false);
  r = R(app, cab, { causes: [K('oubli', ['appli:s2#0', 'appli:s2#1'])] }); assert.equal(cpt(r, '606000').sans_cause.solde, -70); assert.equal(r.compteurs.sans_cause, 2);
});

const SEUL = [['s2', '2031-04-05', ['512010', -50], ['606000', 50]]], L2 = ['appli:s2#0', 'appli:s2#1'];
const avec = (causes, o = {}) => R([ACHAT, ...SEUL], [ACHAT_C], { causes, ...o });
test('cause refusée : hors liste, « divers », sans motif, ligne inconnue ou citée deux fois', () => {
  refusee(avec([K('divers', L2)]), /liste fermée/); refusee(avec([K('oubli', L2, { motif: 'court' })]), /motif/); refusee(avec([K('oubli', L2, { motif: 'divers divers divers' })]), /motif/); refusee(avec([K('oubli', [])]), /aucune ligne/);
  refusee(avec([K('oubli', [...L2, 'appli:zz#0'])]), /inconnue/); refusee(avec([K('oubli', [L2[0], L2[0], L2[1]])]), /citée deux fois/);
  const r = avec([K('oubli', L2), K('a-prouver', L2)]); refusee(r, /citée deux fois/); assert.equal(r.causes_refusees.length, 2);
  refusee(avec([K('oubli', L2, { id: 'z' }), K('oubli', L2, { id: 'z' })]), /./); refusee(avec([null, 5]), /illisible/);
});

test('cause sans pièce, pièce inconnue, ligne à prouver : « à prouver », jamais expliquée', () => {
  for (const o of [{ piece: undefined }, { piece: 'absente' }]) { const r = avec([K('oubli', L2, o)]); assert.equal(cpt(r, '606000').causes[0].statut, 'a-prouver'); assert.deepEqual([r.compteurs.sans_cause, r.compteurs.a_prouver], [0, 2]); assert.ok(codes(r).includes('ecarts-a-prouver')); }
  const r = R([ACHAT, ['s2', '2031-04-05', ['512010', -50], ['606000', 50, 'a-prouver']]], [ACHAT_C], { causes: [K('oubli', L2)] }); assert.equal(cpt(r, '606000').causes[0].statut, 'a-prouver');
  assert.equal(cpt(avec([K('a-prouver', L2)]), '606000').causes[0].statut, 'a-prouver'); assert.equal(cpt(avec([K('oubli', L2)]), '606000').causes[0].statut, 'explique');
});

test('toute cause est de somme nulle, 108 compris', () => { refusee(avec([K('oubli', [L2[1]])]), /somme/); });

test('oubli et double : un seul côté ; mauvaise année : date de la pièce', () => {
  const cab = [ACHAT_C, ['HA', '2', '2031-06-01', ['606000', 70], ['108000', -70]]], C2 = ['cabinet:HA2-0', 'cabinet:HA2-1'], app = [ACHAT];
  refusee(R(app, cab, { causes: [K('oubli', C2)] }), /oubli/); refusee(avec([K('double', L2)]), /double/);
  assert.equal(R(app, cab, { causes: [K('mauvaise-annee', C2, { piece: 'p30' })] }).compteurs.sans_cause, 0); refusee(R(app, cab, { causes: [K('mauvaise-annee', C2)] }), /année/); refusee(R(app, cab, { causes: [K('mauvaise-annee', C2, { piece: 'x' })] }), /année/);
  assert.equal(avec([K('mauvaise-annee', L2)]).compteurs.sans_cause, 0); refusee(avec([K('mauvaise-annee', L2, { piece: 'p30' })]), /année/);
  // oubli entre deux comptes sans le 108 : pas un oubli
  refusee(R([ACHAT, ['s3', '2031-12-31', ['681000', 50], ['281000', -50]]], [ACHAT_C], { causes: [K('oubli', ['appli:s3#0', 'appli:s3#1'])] }), /108/);
});

test('vente nette contre vente brute et commission : somme nulle, effet nul sur le résultat', () => {
  const app = [['s1', '2031-03-05', ['512010', 90], ['622000', 10], ['706000', -100]]], cab = [['VE', '1', '2031-03-05', ['108000', 90], ['706000', -90]]], L = ['appli:s1#1', 'appli:s1#2', 'cabinet:VE1-1'];
  const r = R(app, cab, { causes: [K('brut-ou-net', L)] }); assert.equal(r.compteurs.sans_cause, 0); assert.equal(cpt(r, '706000').causes[0].solde, -10); assert.equal(cpt(r, '622000').causes[0].solde, 10); assert.equal(r.resultat.passage[0].effet, 0); assert.equal(cpt(r, '108000').etat, 'egal');
  // un oubli (606 contre 108) ne passe ni en « brut ou net » ni en « classement »
  refusee(avec([K('brut-ou-net', L2)]), /deux côtés/); refusee(avec([K('classement', L2)]), /deux côtés/);
  const deux = [...[ACHAT_C], ['HA', '9', '2031-06-01', ['606000', 20], ['108000', -20]]], X = [...L2, 'cabinet:HA9-0', 'cabinet:HA9-1'];
  refusee(R([ACHAT, ...SEUL], deux, { causes: [K('brut-ou-net', X)] }), /classe 7/); refusee(R([['s1', '2031-03-05', ['606000', 50], ['108000', -50]]], [['VE', '1', '2031-03-05', ['108000', 20], ['706000', -20]]], { causes: [K('brut-ou-net', ['appli:s1#0', 'appli:s1#1', 'cabinet:VE1-0', 'cabinet:VE1-1'])] }), /résultat/); refusee(R([ACHAT, ...SEUL], deux, { causes: [K('classement', X)] }), /108/);
});

test('classement : mêmes débits et crédits des deux côtés', () => {
  const app = [['s1', '2031-03-05', ['512010', -900], ['615000', 900]]];
  let r = R(app, [ACHAT_C], { causes: [K('classement', ['appli:s1#1', 'cabinet:HA1-0'])] }); assert.equal(r.compteurs.sans_cause, 0); assert.equal(r.resultat.passage[0].effet, 0);
  r = R([['s1', '2031-03-05', ['512010', -900], ['606300', 900]]], [ACHAT_C], { correspondance: { 606300: '606000' } }); assert.equal(cpt(r, '606000').etat, 'egal'); assert.deepEqual(cpt(r, '606000').origines, ['606000', '606300']);
  refusee(R([['s1', '2031-03-05', ['512010', -900], ['213000', 900]]], [ACHAT_C], { causes: [K('classement', ['appli:s1#1', 'cabinet:HA1-0'])] }), /résultat/);
});

test('charge ou immobilisation : effet sur le résultat affiché', () => {
  const app = [['s1', '2031-03-05', ['512010', -900], ['213000', 900]]], L = ['appli:s1#1', 'cabinet:HA1-0'];
  const r = R(app, [ACHAT_C], { causes: [K('charge-ou-immobilisation', L)] }); assert.equal(r.compteurs.sans_cause, 0); assert.equal(r.resultat.passage[0].effet, 900); assert.deepEqual([r.resultat.cabinet, r.resultat.appli], [-900, 0]);
  refusee(R([['s1', '2031-03-05', ['512010', -900], ['615000', 900]]], [ACHAT_C], { causes: [K('charge-ou-immobilisation', L)] }), /immobilisation \(20/);
});

test('clé, prêt, amortissement : comptes et bien exigés', () => {
  const cab = [ACHAT_C], app = [['s1', '2031-03-05', ['512010', -900], ['606000', 300], ['108000', 600]]], L = ['appli:s1#1', 'cabinet:HA1-0', 'appli:s1#2'];
  assert.equal(R(app, cab, { causes: [K('cle', L, { bien: 'b1' })] }).compteurs.sans_cause, 0); refusee(R(app, cab, { causes: [K('cle', L, { bien: 'b2' })] }), /bien/); refusee(avec([K('cle', L2, { bien: 'b1' })]), /deux côtés/);
  const p = [ACHAT, ['s2', '2031-04-05', ['164000', -50], ['661000', 50]]]; assert.equal(R(p, cab, { causes: [K('pret', L2)] }).compteurs.sans_cause, 0); refusee(avec([K('pret', L2)]), /prêt/);
  const d = [ACHAT, ['s2', '2031-12-31', ['281000', -50], ['681000', 50]]]; assert.equal(R(d, cab, { causes: [K('amortissement', L2)] }).compteurs.sans_cause, 0); refusee(avec([K('amortissement', L2)]), /28/);
});

test('arrondi : par paire, moins d\'un euro, jamais sur la somme', () => {
  const cab = (n) => [['HA', '1', '2031-03-04', ['606000', 900 + n], ['108000', -900 - n]]], L = ['appli:s1#0', 'appli:s1#1', 'cabinet:HA1-0', 'cabinet:HA1-1'];
  assert.equal(R([ACHAT], cab(99), { causes: [K('arrondi', L)] }).compteurs.sans_cause, 0); refusee(R([ACHAT], cab(100), { causes: [K('arrondi', L)] }), /euro/);
  // grosses lignes qui se compensent : somme nulle, jamais un arrondi
  refusee(R([['s1', '2031-03-05', ['606000', 5000], ['615000', -5000]]], [['HA', '1', '2031-03-05', ['606000', 9000], ['615000', -9000]]], { causes: [K('arrondi', L)] }), /euro/); refusee(avec([K('arrondi', L2)]), /paire/);
});

test('regroupement : une ligne contre plusieurs, même compte, même sens, sommes égales', () => {
  const app = [ACHAT, ...SEUL], cab = [['HA', '1', '2031-03-31', ['606000', 950], ['108000', -950]]], a = K('regroupement', ['appli:s1#1', 'appli:s2#1', 'cabinet:HA1-0'], { id: 'a' }), b = K('regroupement', ['appli:s1#0', 'appli:s2#0', 'cabinet:HA1-1'], { id: 'b' });
  let r = R(app, cab, { causes: [a, b] }), c = cpt(r, '606000'); assert.equal(c.etat, 'egal-lignes-differentes'); assert.equal(c.prouve, false); assert.equal(c.causes.length, 1); assert.equal(r.compteurs.sans_cause, 0);
  r = R(app, cab); assert.equal(cpt(r, '606000').etat, 'egal-lignes-differentes'); assert.equal(r.compteurs.sans_cause, 2);
  refusee(R(app, cab, { causes: [K('regroupement', [...a.lignes, ...b.lignes])] }), /même compte/);
});

test('charge en double chez le cabinet : une cause ne vide pas un écart', () => {
  const cab = [ACHAT_C, ['HA', '2', '2031-03-04', ['606000', 900], ['108000', -900]]];
  let r = R([ACHAT], cab, { causes: [K('double', ['cabinet:HA2-0', 'cabinet:HA2-1'])] }); assert.equal(r.compteurs.sans_cause, 0); assert.equal(cpt(r, '606000').ecart.solde, -900);
  r = R([ACHAT], [ACHAT_C], { causes: [K('mauvaise-annee', ['cabinet:HA1-0', 'cabinet:HA1-1'], { piece: 'p30' })] }); assert.equal(r.compteurs.sans_cause, 2); assert.deepEqual(cpt(r, '606000').sans_cause.lignes, ['appli:s1#1']);
});

test('date la plus proche d\'abord ; date éloignée comptée', () => {
  const r = R([ACHAT, ['s2', '2031-11-05', ['512010', -900], ['606000', 900]]], [['HA', '1', '2031-11-01', ['606000', 900], ['108000', -900]]]); assert.deepEqual(cpt(r, '606000').sans_cause.lignes, ['appli:s1#1']); assert.equal(r.dates_eloignees.length, 0);
  const d = R([ACHAT], [['HA', '1', '2031-11-01', ['606000', 900], ['108000', -900]]]); assert.equal(cpt(d, '606000').etat, 'egal'); assert.equal(d.dates_eloignees.length, 2); assert.ok(codes(d).includes('dates-eloignees'));
});

test('compte d\'un seul côté : écart entier, jamais prouvé', () => {
  const r = R([ACHAT, ['s2', '2031-12-31', ['681000', 5], ['281000', -5]]], [ACHAT_C, ['OD', '1', '2031-12-31', ['635000', 7], ['401000', -7]]]);
  assert.equal(cpt(r, '681000').cabinet, null); assert.equal(cpt(r, '635000').appli, null); for (const c of ['681000', '281000', '635000', '401000']) assert.deepEqual([cpt(r, c).etat, cpt(r, c).prouve, cpt(r, c).sans_cause.nombre], ['ecart', false, 1]);
});

test('écritures de passage et lignes personnelles : retirées, solde du 108 inchangé ; à prouver = listées', () => {
  const app = [['passage-ouverture|A', '2031-01-01', ['512010', 1000], ['108000', -1000]], ACHAT, ['s2', '2031-04-05', ['512010', -30], ['108000', 30]], ['passage-cloture|A', '2031-12-31', ['512010', -70], ['108000', 70]]];
  let r = R(app, [ACHAT_C]); assert.deepEqual([cpt(r, '108000').etat, cpt(r, '108000').prouve, cpt(r, '108000').appli.solde], ['egal', true, -900]); assert.equal(r.compteurs.ecritures_retirees, 3); assert.equal(cpt(r, '512010'), undefined);
  app[2] = ['s2', '2031-04-05', ['512010', 30], ['108000', -30, 'a-prouver']]; app[3] = ['passage-cloture|A', '2031-12-31', ['512010', -130], ['108000', 130]]; r = R(app, [ACHAT_C]);
  assert.deepEqual(r.retirees_a_prouver, [{ source: 's2', montant: 30 }]); assert.equal(cpt(r, '108000').etat, 'egal'); assert.equal(cpt(r, '108000').prouve, false); assert.ok(codes(r).includes('lignes-retirees-a-prouver'));
});

test('virements internes : retirés par paire ; seul ou trop loin = écart', () => {
  const v = (d) => [ACHAT, ['v1', '2031-05-01', ['512010', -40], ['580000', 40]], ['v2', d, ['512020', 40], ['580000', -40]]];
  assert.equal(cpt(R(v('2031-05-03'), [ACHAT_C]), '580000'), undefined); assert.equal(cpt(R(v('2031-05-03'), [ACHAT_C]), '108000').etat, 'egal');
  const r = R(v('2031-05-20'), [ACHAT_C]); assert.equal(cpt(r, '580000').etat, 'ecart'); assert.equal(cpt(r, '580000').sans_cause.nombre, 2); assert.equal(cpt(R(v('2031-05-03').slice(0, 2), [ACHAT_C]), '580000').etat, 'ecart');
});

test('carte soldée remplacée comme les 512 ; non soldée, attente : écart', () => {
  const carte = [['s1#1', '2031-03-01', ['467900', -900], ['606000', 900]], ['s1', '2031-03-30', ['512010', -900], ['467900', 900]]];
  let r = R(carte, [ACHAT_C]); assert.equal(cpt(r, '467900'), undefined); assert.equal(cpt(r, '108000').etat, 'egal');
  r = R(carte.slice(0, 1), [ACHAT_C]); assert.equal(cpt(r, '467900').sans_cause.nombre, 1);
  r = R([ACHAT, ['s2', '2031-04-01', ['512010', -5], ['471000', 5, 'a-prouver']]], [ACHAT_C]); assert.equal(cpt(r, '471000').sans_cause.nombre, 1);
});

test('banque non contrôlée : comparaison incomplète, 108 jamais prouvé', () => {
  const r = R([ACHAT], [ACHAT_C], { jr: { raisons: [{ code: 'banque-non-controlee' }] } }); assert.ok(codes(r).includes('banque-non-controlee')); assert.equal(cpt(r, '108000').prouve, false); assert.equal(cpt(r, '606000').prouve, true);
});

test('écritures annulées : groupe retiré seulement s\'il fait zéro compte par compte', () => {
  const cab = (m) => [ACHAT_C, ['VE', '8', '2031-02-01', ['108000', 500], ['706000', -500]], ['VE', '9', '2031-02-03', ['108000', -m], ['706000', m]]], g = [{ cote: 'cabinet', ecritures: ['VE|8', 'VE|9'] }];
  let r = R([ACHAT], cab(500), { annulees: g }); assert.equal(cpt(r, '706000'), undefined); assert.equal(cpt(r, '108000').etat, 'egal'); assert.equal(r.annulees_refusees.length, 0);
  r = R([ACHAT], cab(300), { annulees: g }); assert.equal(r.annulees_refusees.length, 1); assert.equal(cpt(r, '706000').ecart.solde, 200); assert.ok(codes(r).includes('annulations-refusees'));
  for (const x of [[{ cote: 'cabinet', ecritures: ['VE|8', 'VE|7'] }], [...g, ...g], [{ cote: 'autre', ecritures: [] }], [null]]) assert.ok(R([ACHAT], cab(500), { annulees: x }).annulees_refusees.length >= 1);
  const app = [ACHAT, ['x1', '2031-02-01', ['512010', 500], ['471000', -500]], ['x2', '2031-02-03', ['512010', -500], ['471000', 500]]]; assert.equal(cpt(R(app, [ACHAT_C], { annulees: [{ cote: 'appli', ecritures: ['x1', 'x2'] }] }), '471000'), undefined);
});

test('comptes 10, 11, 12 ensemble, 108 toujours seul ; à-nouveaux repris = copie, jamais prouvés', () => {
  const app = [['ouverture-2031', '2031-01-01', ['213000', 100], ['120000', -40], ['101000', -60]]], cab = [['AN', '1', '2031-01-01', ['213000', 100], ['101000', -100]]];
  let r = R(app, cab), c = cpt(r, '10-11-12'); assert.equal(c.ecart.solde, 0); assert.deepEqual(c.origines, ['101000', '120000']); assert.equal(cpt(r, '213000').etat, 'egal'); assert.equal(cpt(r, '213000').prouve, false);
  assert.equal(cpt(R(app, cab, { ouverturesProuvees: true }), '213000').prouve, true); assert.equal(cpt(R([ACHAT], [ACHAT_C]), '10-11-12'), undefined);
});

test('FEC ou journal illisible, absent, hostile : erreur, jamais une comparaison partielle ni une exception', () => {
  const bon = F([ACHAT_C]), ko = (fec, re = /./) => { const r = comparerFec({ an: 2031, cfg: CFG, journal: JR([ACHAT]), fec }); assert.match(r.erreur, re); assert.equal(r.comptes, undefined); };
  ko(null); ko([]); ko([...bon, null]); ko([{ ...bon[0], compte: '60' }, bon[1]], /illisible/); ko([{ ...bon[0], debit: 9.5 }, bon[1]], /illisible/); ko([{ ...bon[0], date: '2030-12-31' }, bon[1]], /exercice/); ko([bon[0], { ...bon[1], cle: bon[0].cle }], /double/); ko([bon[0]], /déséquilibrée/);
  ko([{ ...bon[0], debit: 0, credit: -900 }, bon[1]], /illisible/); ko([{ ...bon[0], debit: 1000, credit: 100 }, bon[1]], /illisible/); ko([{ ...bon[0], ecriture: null }, bon[1]], /illisible/);
  for (const journal of [null, { erreur: 'x' }, {}, JR([]), JR([ACHAT, ACHAT]), JR([ACHAT], { balance: {} }), JR([['s1', '2031-03-05', ['512010', -900], ['606000', 901]]])]) assert.ok(comparerFec({ an: 2031, cfg: CFG, journal, fec: bon }).erreur);
  assert.ok(comparerFec(null).erreur); assert.ok(comparerFec({ an: 2031, cfg: {}, journal: JR([ACHAT]), fec: bon }).erreur);
});

test('résultat : passage du cabinet à l\'appli cause par cause, à prouver tant que brouillon ; aucun sous-total « corrigé »', () => {
  const r = avec([K('oubli', L2)]); assert.deepEqual([r.resultat.cabinet, r.resultat.appli, r.resultat.sans_cause], [-900, -950, 0]); assert.deepEqual(r.resultat.passage, [{ id: 'k-oubli', type: 'oubli', statut: 'explique', effet: -50 }]); assert.equal(r.resultat.statut, 'a-prouver'); assert.deepEqual(Object.keys(r.resultat).sort(), ['appli', 'cabinet', 'passage', 'sans_cause', 'statut']);
  assert.equal(avec([]).resultat.sans_cause, -50); assert.ok(codes(r).includes('journal-brouillon')); assert.equal(r.fini, false);
  
});

test('ordre des entrées sans effet ; autre exercice', () => {
  const app = [ACHAT, ...SEUL, ['s3', '2031-05-05', ['512010', -900], ['606000', 900]]], cab = [ACHAT_C, ['HA', '2', '2031-06-01', ['606000', 70], ['108000', -70]]], causes = [K('oubli', L2), K('double', ['cabinet:HA2-0', 'cabinet:HA2-1']), K('divers', ['x'])];
  const a = R(app, cab, { causes }), b = comparerFec({ an: 2031, cfg: CFG, journal: { ...JR(app), ecritures: JR(app).ecritures.reverse() }, fec: F(cab).reverse(), causes: [...causes].reverse(), pieces: [...PIECES].reverse(), biensQuotePart: ['b1'] }); assert.deepEqual(a, b);
  assert.match(comparerFec({ an: 2032, cfg: CFG, journal: JR([ACHAT]), fec: F([ACHAT_C]) }).erreur, /exercice/);
});

// Essais de la relecture indépendante
const VALIDE = { jr: { statut: 'valide' } };
test('écriture annulée ou virement retirés avec une jambe à prouver : listés, 108 jamais prouvé ; groupes admis rendus', () => {
  const x = [ACHAT, ['x1', '2031-02-01', ['512010', 500], ['471000', -500, 'a-prouver']], ['x2', '2031-12-03', ['512010', -500], ['471000', 500, 'a-prouver']]], annulees = [{ cote: 'appli', ecritures: ['x2', 'x1'] }];
  let r = R(x, [ACHAT_C], { annulees, ...VALIDE }); assert.equal(cpt(r, '471000'), undefined); assert.equal(r.retirees_a_prouver.length, 2); assert.equal(cpt(r, '108000').prouve, false); assert.equal(r.fini, false); assert.deepEqual(r.annulees, [{ ecritures: ['appli|x1', 'appli|x2'], jours: 305 }]);
  r = R([ACHAT, ['v1', '2031-05-01', ['512010', -40], ['580000', 40, 'a-prouver']], ['v2', '2031-05-02', ['512020', 40], ['580000', -40]]], [ACHAT_C]); assert.deepEqual(r.retirees_a_prouver, [{ source: 'v1', montant: 40 }]); assert.equal(cpt(r, '108000').prouve, false);
});

test('correspondance du 108 : le doute suit ; autre classe ou 108 mêlé : refusée', () => {
  const cab = [['HA', '1', '2031-03-04', ['606000', 900], ['108100', -900]]], correspondance = { 108000: '108100' };
  assert.equal(cpt(R([ACHAT], cab, { correspondance }), '108100').prouve, true); assert.equal(cpt(R([ACHAT], cab, { correspondance, jr: { raisons: [{ code: 'banque-non-controlee' }] } }), '108100').prouve, false);
  assert.equal(cpt(R([ACHAT, ['s2', '2031-04-05', ['512010', 30], ['108000', -30, 'a-prouver']]], cab, { correspondance }), '108100').prouve, false);
  for (const c of [{ 213000: '606000' }, { 101000: '108000' }, { 108000: '101000' }, { 606000: 'x' }]) assert.match(R([ACHAT], [ACHAT_C], { correspondance: c }).erreur, /correspondance/);
});

test('fini et résultat prouvé : seulement sans aucune raison ouverte', () => {
  const ok = R([ACHAT], [ACHAT_C], VALIDE); assert.deepEqual([ok.fini, ok.resultat.statut, ok.raisons.length], [true, 'prouve', 0]); assert.deepEqual(ok.choix, { '77(a)': 1 });
  const non = (r, code) => { assert.equal(r.erreur, undefined); assert.equal(r.fini, false, code); assert.equal(r.resultat.statut, 'a-prouver'); assert.ok(codes(r).includes(code), code); };
  non(avec([K('a-prouver', L2)], VALIDE), 'ecarts-a-prouver'); non(avec([], VALIDE), 'ecarts-sans-cause'); assert.equal(avec([K('oubli', L2)], VALIDE).fini, true);
  non(R([ACHAT], [ACHAT_C], { jr: { statut: 'valide', raisons: [{ code: 'banque-non-controlee' }] } }), 'banque-non-controlee'); non(R([ACHAT], [ACHAT_C], { jr: { statut: 'valide', raisons: undefined } }), 'banque-non-controlee');
  non(R([ACHAT], [ACHAT_C], { ...VALIDE, causes: [K('divers', ['x'])] }), 'causes-refusees'); non(R([ACHAT], [ACHAT_C], { ...VALIDE, annulees: [{ cote: 'cabinet', ecritures: ['a', 'b'] }] }), 'annulations-refusees');
  non(R([['s1', '2031-03-05', ['512010', -900], ['606000', 900, 'a-prouver']]], [ACHAT_C], VALIDE), 'lignes-a-prouver'); non(R([ACHAT, ['s2', '2031-04-05', ['512010', 30], ['108000', -30, 'a-prouver']]], [ACHAT_C], VALIDE), 'lignes-retirees-a-prouver');
  assert.equal(R([['s1', '2031-03-05', ['512010', -900], ['606000', 900, 'reliee']]], [ACHAT_C], VALIDE).fini, true);
});

test('double : une autre ligne du cabinet de même montant et de même classe est exigée ; motif de plusieurs mots', () => {
  const c = (m, compte = '606000') => [ACHAT_C, ['HA', '2', '2031-06-01', [compte, m], ['108000', -m]]], k = [K('double', ['cabinet:HA2-0', 'cabinet:HA2-1'])];
  refusee(R([ACHAT], c(700), { causes: k }), /aucune autre ligne/); assert.equal(R([ACHAT], c(900, '615000'), { causes: k }).compteurs.sans_cause, 0); refusee(R([ACHAT], c(900, '213000'), { causes: k }), /aucune autre ligne/);
  refusee(avec([K('oubli', L2, { motif: 'aaaaaaaaaaaaaaaaaaaa' })]), /motif/);
});

test('pièce au même identifiant deux fois : non fournie, quel que soit l\'ordre', () => {
  for (const pieces of [[...PIECES, { id: 'p31', date: '2030-01-01' }], [{ id: 'p31', date: '2030-01-01' }, ...PIECES]]) { assert.equal(cpt(avec([K('oubli', L2)], { pieces }), '606000').causes[0].statut, 'a-prouver'); refusee(avec([K('mauvaise-annee', L2)], { pieces }), /année/); }
});

test('virements : montants opposés seulement, la paire la plus proche d\'abord', () => {
  const v = (s, d, c, m) => [s, d, [c, -m], ['580000', m]];
  assert.equal(cpt(R([ACHAT, v('v1', '2031-05-01', '512010', 40), v('v2', '2031-05-02', '512020', -41)], [ACHAT_C]), '580000').sans_cause.nombre, 2);
  const r = R([ACHAT, v('v1', '2031-05-01', '512010', 40), v('v2', '2031-05-05', '512020', -40), v('v3', '2031-05-02', '512020', -40)], [ACHAT_C]); assert.deepEqual(cpt(r, '580000').sans_cause.lignes, ['appli:v2#1']);
});

test('chaque contrôle de cause, refusé pour sa seule raison', () => {
  const app = (...j) => [['s1', '2031-03-05', ...j]], cab = (...j) => [['HA', '1', '2031-03-05', ...j]], A = (...n) => n.map((i) => `appli:s1#${i}`), H = (...n) => n.map((i) => `cabinet:HA1-${i}`);
  // classement : solde égal, débits et crédits différents
  refusee(R(app(['606000', 50], ['615000', -50]), cab(['606000', 70], ['615000', -70]), { causes: [K('classement', [...A(0, 1), ...H(0, 1)])] }), /débits et crédits/);
  // clé : jambe 108 absente ; 108 seul
  refusee(R(app(['606000', 50], ['615000', -50]), cab(['606000', 70], ['615000', -70]), { causes: [K('cle', [...A(0, 1), ...H(0, 1)], { bien: 'b1' })] }), /jambe 108/);
  refusee(R(app(['606000', 50], ['108000', -30], ['108000', -20]), cab(['606000', 50], ['108000', -50]), { causes: [K('cle', [...A(1, 2), ...H(1)], { bien: 'b1' })] }), /108 seul/); refusee(R(app(['606000', 50], ['108000', -30], ['108000', -20]), cab(['606000', 50], ['108000', -50]), { causes: [K('pret', [...A(1, 2), ...H(1)])] }), /prêt/);
  // brut ou net, charge ou immobilisation : comptes permis
  refusee(R(app(['213000', 50], ['108000', -50]), cab(['215000', 50], ['108000', -50]), { causes: [K('brut-ou-net', [...A(0), ...H(0)])] }), /comptes 6, 7/); refusee(R(app(['213000', 50], ['401000', -50]), cab(['606000', 50], ['411000', -50]), { causes: [K('charge-ou-immobilisation', [...A(0, 1), ...H(0, 1)])] }), /immobilisation \(20/);
  // regroupement : deux contre deux ; arrondi : deux lignes du même côté
  refusee(R(app(['606000', 50], ['606000', 20], ['108000', -70]), cab(['606000', 40], ['606000', 30], ['108000', -70]), { causes: [K('regroupement', [...A(0, 1), ...H(0, 1)])] }), /une ligne contre plusieurs/);
  refusee(R(app(['606000', 50], ['108000', -20], ['108000', -30]), cab(['606000', 51], ['108000', -51]), { causes: [K('arrondi', [...A(0, 1, 2), ...H(0, 1)])] }), /paire/);
  // mauvaise année : lignes des deux côtés
  refusee(R(app(['606000', 50], ['108000', -50]), cab(['606000', 70], ['108000', -70]), { causes: [K('mauvaise-annee', [...A(0, 1), ...H(0, 1)])] }), /année/);
});

test('journal de l\'appli hors exercice, déséquilibré, à montant négatif ; numéro d\'écriture illisible', () => {
  const fec = F([ACHAT_C]), e = (journal, f = fec) => comparerFec({ an: 2031, cfg: CFG, journal, fec: f }).erreur;
  assert.match(e(JR([['s1', '2030-03-05', ['512010', -900], ['606000', 900]]])), /exercice/); assert.match(e(JR([['s1', '2031-03-05', ['512010', -900], ['606000', 901]]])), /déséquilibrée/);
  const j = JR([ACHAT]); j.ecritures[0].lignes[0] = { ...j.ecritures[0].lignes[0], debit: -900, credit: 0 }; assert.match(e(j), /illisible/);
  for (const ecriture of [' ', NaN, 1.5]) assert.match(e(JR([ACHAT]), fec.map((l) => ({ ...l, ecriture }))), /illisible/);
});

test('réglages réels : la configuration du journal porte les délais demandés', () => {
  const cfg = req('../config/journal-entites.json').lmnp; for (const k of ['delai_virement_jours', 'delai_rapprochement_jours']) assert.ok(Number.isInteger(cfg[k]) && cfg[k] > 0, k);
});

test('double : la jumelle ne doit être citée par aucune cause ; crédit, côté et montant exacts', () => {
  const cab = [ACHAT_C, ['HA', '2', '2031-06-01', ['606000', 900], ['108000', -900]]], k = (n, id) => K('double', [`cabinet:HA${n}-0`, `cabinet:HA${n}-1`], { id });
  let r = R([ACHAT], cab, { causes: [k(1, 'a'), k(2, 'b')], ...VALIDE }); refusee(r, /citée par aucune cause/); assert.equal(r.causes_refusees.length, 2); assert.equal(r.fini, false);
  assert.equal(R([ACHAT], cab, { causes: [k(2, 'b')] }).causes_refusees.length, 0);
  // jumelle seulement chez l'appli, ou au crédit : refusée
  assert.match(R([ACHAT], [ACHAT_C], { causes: [k(1, 'a')] }).causes_refusees[0].raison, /aucune autre ligne/);
  assert.match(R([ACHAT], [ACHAT_C, ['HA', '3', '2031-06-01', ['606000', -900], ['108000', 900]]], { causes: [k(1, 'a')] }).causes_refusees[0].raison, /aucune autre ligne/);
  refusee(R([ACHAT], [['HA', '1', '2031-03-04', ['606000', 900], ['108000', -900], ['108000', 5], ['108000', -5]]], { causes: [K('double', ['cabinet:HA1-2', 'cabinet:HA1-3'])] }), /double/);
});

test('compte de banque non soldé, sans raison du journal : 108 jamais prouvé, jamais fini', () => {
  const r = R([ACHAT], [ACHAT_C], { jr: { statut: 'valide', ouvert: true } }); assert.ok(codes(r).includes('banque-non-controlee')); assert.equal(cpt(r, '108000').prouve, false); assert.equal(r.fini, false);
});

test('toute raison du journal empêche « fini » ; statut inconnu jamais prouvé', () => {
  for (const x of [{ code: 'lignes-non-classees' }, null, 'x']) { const r = R([ACHAT], [ACHAT_C], { jr: { statut: 'valide', raisons: [x] } }); assert.deepEqual(r.raisons, [{ code: 'raisons-du-journal', nombre: 1 }]); assert.equal(r.fini, false); }
  for (const s of ['autre', undefined, 'a-prouver']) assert.equal(cpt(R([['s1', '2031-03-05', ['512010', -900], ['606000', 900, s ?? null]]], [ACHAT_C]), '606000').prouve, false);
});

test('correspondance : deux premiers chiffres égaux exigés', () => {
  for (const c of [{ 164000: '101000' }, { 606000: '615000' }, { 60: '606000' }]) assert.match(R([ACHAT], [ACHAT_C], { correspondance: c }).erreur, /correspondance/);
  assert.equal(R([ACHAT], [ACHAT_C], { correspondance: { 606000: '606000' } }).erreur, undefined);
});

test('à-nouveau copié, cité ou annulé : à prouver tant que l\'ouverture n\'est pas prouvée', () => {
  const app = [ACHAT, ['ouverture-2031', '2031-01-01', ['213000', 50], ['108000', -50]]], causes = [K('oubli', ['appli:ouverture-2031#0', 'appli:ouverture-2031#1'])];
  assert.equal(cpt(R(app, [ACHAT_C], { causes }), '213000').causes[0].statut, 'a-prouver'); assert.equal(cpt(R(app, [ACHAT_C], { causes, ouverturesProuvees: true }), '213000').causes[0].statut, 'explique');
  const x = [...app, ['s9', '2031-02-01', ['213000', -50], ['108000', 50]]], annulees = [{ cote: 'appli', ecritures: ['ouverture-2031', 's9'] }];
  assert.equal(R(x, [ACHAT_C], { annulees }).retirees_a_prouver.length, 1); assert.equal(R(x, [ACHAT_C], { annulees, ouverturesProuvees: true }).retirees_a_prouver.length, 0);
});

test('virement interne : deux comptes différents, délai à la limite', () => {
  const v = (d, c) => [ACHAT, ['v1', '2031-05-01', ['512010', -40], ['580000', 40]], ['v2', d, [c, 40], ['580000', -40]]];
  assert.equal(cpt(R(v('2031-05-02', '512010'), [ACHAT_C]), '580000').sans_cause.nombre, 2);
  assert.equal(cpt(R(v('2031-05-06', '512020'), [ACHAT_C]), '580000'), undefined); assert.equal(cpt(R(v('2031-05-07', '512020'), [ACHAT_C]), '580000').sans_cause.nombre, 2);
  // rapprochement : 45 jours permis, 46 comptés
  const d = (x) => R([['s1', '2031-03-01', ['512010', -900], ['606000', 900]]], [['HA', '1', x, ['606000', 900], ['108000', -900]]]).dates_eloignees; assert.equal(d('2031-04-15').length, 0); assert.equal(d('2031-04-16').length, 2); assert.deepEqual([...new Set(d('2031-04-16').map((y) => y.jours))], [46]);
});

test('oubli : jamais le 108 seul, une seule écriture par cause', () => {
  const app = [ACHAT, ['s2', '2031-04-05', ['108000', -20], ['108000', 20], ['606000', 5], ['401000', -5]], ['s3', '2031-05-05', ['512010', -7], ['615000', 7]]];
  refusee(R(app, [ACHAT_C], { causes: [K('oubli', ['appli:s2#0', 'appli:s2#1'])] }), /108 seul/); refusee(R([...app, ...SEUL.map((e) => ['s4', ...e.slice(1)])], [ACHAT_C], { causes: [K('oubli', ['appli:s4#0', 'appli:s4#1', 'appli:s3#0', 'appli:s3#1'])] }), /une seule écriture/);
});

test('brut ou net : produit exigé, 467 permis ; prêt : 616 permis ; clé : même compte des deux côtés', () => {
  const app = (...j) => [['s1', '2031-03-05', ...j]], cab = (...j) => [['HA', '1', '2031-03-05', ...j]], X = ['appli:s1#0', 'appli:s1#1', 'cabinet:HA1-0', 'cabinet:HA1-1'], ok = (r) => { assert.equal(r.erreur, undefined); assert.deepEqual(r.causes_refusees, []); };
  refusee(R(app(['606000', 50], ['615000', -50]), cab(['606000', 70], ['615000', -70]), { causes: [K('brut-ou-net', X)] }), /classe 7/);
  ok(R(app(['467100', 100], ['706000', -100]), cab(['108000', 100], ['706000', -100]), { causes: [K('brut-ou-net', ['appli:s1#0', 'cabinet:HA1-0', 'appli:s1#1', 'cabinet:HA1-1'])] }));
  ok(R(app(['616000', 50], ['108000', -50]), cab(['616000', 70], ['108000', -70]), { causes: [K('pret', X)] }));
  refusee(R(app(['606000', 50], ['108000', -50]), cab(['615000', 70], ['108000', -70]), { causes: [K('cle', X, { bien: 'b1' })] }), /même compte/);
});

test('charge ou immobilisation, dans les deux sens ; jamais des montants différents', () => {
  const L = ['appli:s1#1', 'cabinet:HA1-0'], imm = [['HA', '1', '2031-03-04', ['213000', 900], ['108000', -900]]]; const r = R([ACHAT], imm, { causes: [K('charge-ou-immobilisation', L)] }); assert.equal(r.compteurs.sans_cause, 0); assert.equal(r.resultat.passage[0].effet, -900);
  refusee(R([ACHAT], [['HA', '1', '2031-03-04', ['213000', 700], ['108000', -700]]], { causes: [K('charge-ou-immobilisation', ['appli:s1#0', ...L, 'cabinet:HA1-1'])] }), /immobilisation \(20/);
});

test('comptes 11 avec 10 et 12 ; regroupement d\'une ligne contre une refusé ; identifiant de cause en double ; motif', () => {
  const r = R([['ouverture-2031', '2031-01-01', ['213000', 100], ['110000', -100]]], [['AN', '1', '2031-01-01', ['213000', 100], ['101000', -100]]]); assert.equal(cpt(r, '10-11-12').etat, 'egal');
  assert.match(R([ACHAT], [ACHAT_C], { causes: [K('regroupement', ['appli:s1#1', 'cabinet:HA1-0'])] }).causes_refusees[0].raison, /une ligne contre plusieurs/);
  const a = avec([K('oubli', L2, { id: 'z' }), K('a-prouver', ['appli:s1#1'], { id: 'z' })]); assert.equal(a.causes_refusees.length, 2); assert.match(a.causes_refusees[0].raison, /double/);
  for (const [motif, bon] of [['un mot de 14 ca', true], ['un mot de 13 c', false], ['quatorze lettres', false], ['Divers achats de mai', false]]) assert.equal(avec([K('oubli', L2, { motif })]).causes_refusees.length, bon ? 0 : 1, motif);
});

test('groupe annulé déjà retiré ; lignes à zéro sans effet ; compteurs', () => {
  const app = [ACHAT, ['p1', '2031-02-01', ['512010', 30], ['108000', -30]], ['p2', '2031-02-02', ['512010', -30], ['108000', 30]]], r = R(app, [ACHAT_C], { annulees: [{ cote: 'appli', ecritures: ['p1', 'p2'] }] }); assert.match(r.annulees_refusees[0].raison, /déjà retirée/);
  const z = R([['s1', '2031-03-05', ['512010', -900], ['606000', 900], ['615000', 0]]], [ACHAT_C], VALIDE); assert.equal(cpt(z, '615000'), undefined); assert.equal(z.fini, true);
  const c = R([ACHAT, ...SEUL, ['s5', '2031-12-31', ['681000', 5], ['281000', -5]]], [ACHAT_C], { causes: [K('oubli', L2), K('a-prouver', ['appli:s5#0', 'appli:s5#1'])] }).compteurs;
  assert.deepEqual(c, { comptes: 4, egaux: 0, prouves: 0, ecarts: 4, sans_cause: 0, a_prouver: 2, comptes_de_passage: 1, carte_soldee: false, ecritures_retirees: 1 });
});

test('objet hostile : { erreur }, jamais une exception', () => {
  const { proxy, revoke } = Proxy.revocable({}, {}); revoke(); const jette = Object.defineProperty({}, 'an', { get() { throw proxy; } });
  for (const e of [proxy, jette, { an: 2031, cfg: CFG, journal: proxy, fec: [] }]) assert.equal(typeof comparerFec(e).erreur, 'string');
});

test('un seul élément faux suffit : ligne à prouver parmi d\'autres, compte non annulé, compte d\'un seul côté, paire d\'un euro, écriture citée deux fois', () => {
  assert.equal(cpt(R([ACHAT, ['s2', '2031-04-05', ['512010', -50], ['606000', 50, 'a-prouver']]], [ACHAT_C, ['HA', '2', '2031-04-05', ['606000', 50], ['108000', -50]]]), '606000').prouve, false);
  const x = [ACHAT, ['x1', '2031-02-01', ['512010', 500], ['471000', -500]], ['x2', '2031-02-03', ['512010', -500], ['606000', 500]], ['x3', '2031-02-04', ['512010', 500], ['606000', -500]]];
  assert.match(R(x, [ACHAT_C], { annulees: [{ cote: 'appli', ecritures: ['x1', 'x2'] }] }).annulees_refusees[0].raison, /partielle/);
  assert.match(R(x, [ACHAT_C], { annulees: [{ cote: 'appli', ecritures: ['x2', 'x3'] }, { cote: 'appli', ecritures: ['x3', 'x1'] }] }).annulees_refusees[0].raison, /deux fois/);
  const app = (...j) => [['s1', '2031-03-05', ...j]], cab = (...j) => [['HA', '1', '2031-03-05', ...j]], L = (a, k) => [...Array(a).keys()].map((i) => `appli:s1#${i}`).concat([...Array(k).keys()].map((i) => `cabinet:HA1-${i}`));
  refusee(R(app(['606000', 50], ['615000', 20], ['108000', -70]), cab(['606000', 90], ['108000', -90]), { causes: [K('cle', L(3, 2), { bien: 'b1' })] }), /même compte/);
  refusee(R(app(['606000', 1100], ['615000', 440], ['108000', -1540]), cab(['606000', 1000], ['615000', 500], ['108000', -1500]), { causes: [K('arrondi', L(3, 3))] }), /euro/);
  for (const k of ['comptes', 'exploitant', 'virement_interne', 'delai_virement_jours', 'delai_rapprochement_jours']) assert.match(R([ACHAT], [ACHAT_C], { cfg: { ...CFG, [k]: undefined } }).erreur, /configuration/, k);
});

test('mauvaise année : une seule écriture par cause ; liste exigée ; écriture de l\'appli sans ligne', () => {
  const cab = [ACHAT_C, ['HA', '2', '2031-06-01', ['606000', 70], ['108000', -70]], ['VE', '3', '2031-06-02', ['706000', -70], ['108000', 70]]];
  refusee(R([ACHAT], cab, { causes: [K('mauvaise-annee', ['cabinet:HA2-0', 'cabinet:HA2-1', 'cabinet:VE3-0', 'cabinet:VE3-1'], { piece: 'p30' })] }), /une seule écriture/); refusee(R([ACHAT], cab, { causes: [K('mauvaise-annee', ['cabinet:HA2-0', 'cabinet:VE3-0'], { piece: 'p30' })] }), /une seule écriture/);
  for (const o of [{ causes: {} }, { annulees: 'x' }]) assert.match(R([ACHAT], [ACHAT_C], o).erreur, /liste exigée/);
  const j = JR([ACHAT]); j.ecritures.push({ source: 'vide', date: '2031-05-01', lignes: [] }); assert.match(comparerFec({ an: 2031, cfg: CFG, journal: j, fec: F([ACHAT_C]) }).erreur, /illisible/);
});

test('charge ou immobilisation : ni dotation, ni intérêts, ni amortissement, ni dépôt ; chaque côté dans une seule classe', () => {
  const app = (...j) => [['s1', '2031-03-05', ...j]], cab = (...j) => [['HA', '1', '2031-03-05', ...j]], k = (...lignes) => ({ causes: [K('charge-ou-immobilisation', lignes)] });
  for (const [a, b] of [['681000', '281000'], ['661000', '275000'], ['606000', '281000'], ['681000', '213000']]) refusee(R(app(['512010', -50], [a, 50]), cab(['108000', -50], [b, 50]), k('appli:s1#1', 'cabinet:HA1-1')), /immobilisation \(20/);
  // une part en immobilisation du côté de la charge, ou une part en charge du côté de l'immobilisation
  refusee(R(app(['606000', 50], ['213000', 20], ['108000', -70]), cab(['213000', 50], ['108000', -50]), k('appli:s1#0', 'appli:s1#1', 'appli:s1#2', 'cabinet:HA1-0', 'cabinet:HA1-1')), /immobilisation \(20/);
  refusee(R(app(['606000', 50], ['108000', -50]), cab(['213000', 50], ['615000', 20], ['108000', -70]), k('appli:s1#0', 'appli:s1#1', 'cabinet:HA1-0', 'cabinet:HA1-1', 'cabinet:HA1-2')), /immobilisation \(20/);
});

test('double : crédit d\'un autre montant, ou 108 pris pour jumelle : refusé ; arrondi à la baisse ; 46 hors du brut ou net', () => {
  const vente = (m) => ['VE', '2', '2031-06-01', ['706000', -m], ['108000', m]], k = { causes: [K('double', ['cabinet:VE2-0', 'cabinet:VE2-1'])] };
  refusee(R([ACHAT], [ACHAT_C, vente(80), ['VE', '3', '2031-06-03', ['706000', -90], ['108000', 90]]], k), /aucune autre ligne/); assert.deepEqual(R([ACHAT], [ACHAT_C, vente(80), ['VE', '3', '2031-06-03', ['706000', -80], ['108000', 80]]], k).causes_refusees, []);
  refusee(R([ACHAT], [ACHAT_C, ['BQ', '2', '2031-06-01', ['164000', 80], ['108000', -80]], ['BQ', '3', '2031-06-01', ['108000', 80], ['401000', -80]]], { causes: [K('double', ['cabinet:BQ2-0', 'cabinet:BQ2-1'])] }), /aucune autre ligne/);
  const L = ['appli:s1#0', 'appli:s1#1', 'cabinet:HA1-0', 'cabinet:HA1-1'], a = [['s1', '2031-03-05', ['606000', 900], ['108000', -900]]];
  for (const n of [1000, 800]) refusee(R(a, [['HA', '1', '2031-03-05', ['606000', n], ['108000', -n]]], { causes: [K('arrondi', L)] }), /euro/); refusee(R([['s1', '2031-03-05', ['606000', 900], ['606000', 5], ['108000', -905]]], [ACHAT_C], { causes: [K('arrondi', ['appli:s1#0', 'appli:s1#1', 'appli:s1#2', 'cabinet:HA1-1'])] }), /somme|paire/);
  refusee(R([['s1', '2031-03-05', ['462000', 90], ['706000', -90]]], [['VE', '1', '2031-03-05', ['108000', 90], ['706000', -90]]], { causes: [K('brut-ou-net', ['appli:s1#0', 'cabinet:VE1-0'])] }), /467/);
  // égal en total mais lignes différentes : compté parmi les écarts
  const g = R([ACHAT, ...SEUL], [['HA', '1', '2031-03-31', ['606000', 950], ['108000', -950]]]).compteurs; assert.deepEqual([g.comptes, g.egaux, g.ecarts], [2, 0, 2]);
});

// Lot 63h2 : achat compté par le cabinet en charge et en immobilisation (docs/lancements/LOT-63h2-charge-et-immobilisation.json)
const CI = (lignes, jumelles, o = {}) => K('charge-et-immobilisation', lignes, { jumelles, ...o }), H = (n, i) => `cabinet:HA${n}-${i}`;
/** appareil : immobilisation (HA 2) et charge dans le compte rendu du gérant (HA 3) ; l'appli l'a une fois */
const APPAREIL = ['HA', '2', '2031-03-10', ['218400', 380], ['108000', -380]], RENDU = ['HA', '3', '2031-03-01', ['706000', -680], ['614000', 380], ['622600', 60], ['108000', 240]];
const TENU = (compte) => [ACHAT, ['s2', '2031-03-01', ['706000', -680], ['622600', 60], ['108000', 620]], ['s3', '2031-03-10', [compte, 380], ['108000', -380]]];
const CAB2 = [ACHAT_C, APPAREIL, RENDU], refus1 = (r, re) => { assert.equal(r.erreur, undefined); assert.equal(r.causes_refusees.length, 1); assert.match(r.causes_refusees[0].raison, re); };

test('charge et immobilisation chez le cabinet : admise dans les deux sens, chiffres identiques', () => {
  for (const [tenu, trop, cause] of [['614000', '218400', CI([H(2, 0), H(2, 1)], [H(3, 1)])], ['218400', '614000', CI([H(3, 1), H(2, 1)], [H(2, 0)])]]) {
    const avant = R(TENU(tenu), CAB2), r = R(TENU(tenu), CAB2, { causes: [cause] });
    assert.deepEqual(r.causes_refusees, []); assert.deepEqual([cpt(avant, trop).sans_cause.nombre, cpt(r, trop).sans_cause.nombre, cpt(r, tenu).sans_cause.nombre], [1, 0, 0]);
    assert.deepEqual(r.comptes.map((c) => [c.compte, c.ecart]), avant.comptes.map((c) => [c.compte, c.ecart])); assert.deepEqual([r.resultat.appli, r.resultat.cabinet, r.fini], [avant.resultat.appli, avant.resultat.cabinet, avant.fini]);
    const montree = (x) => x.comptes.flatMap((c) => c.causes)[0]; assert.deepEqual([montree(r).statut, montree(r).jumelles], ['explique', cause.jumelles]);
    assert.equal(montree(R(TENU(tenu), CAB2, { causes: [{ ...cause, piece: null }] })).statut, 'a-prouver');
  }
});

/** trois immobilisations et une charge groupée du même total */
const TROIS = [ACHAT_C, ['HA', '2', '2031-07-22', ['218100', 1100], ['108000', -1100]], ['HA', '3', '2031-07-24', ['218400', 40], ['108000', -40]], ['HA', '4', '2031-07-29', ['218400', 860], ['108000', -860]], ['VE', '5', '2031-07-31', ['615200', 2000], ['108000', -2000]]];
test('trois immobilisations et une charge groupée : une ligne contre plusieurs, au centime', () => {
  const immos = [H(2, 0), H(3, 0), H(4, 0)], charge = ['cabinet:VE5-0', 'cabinet:VE5-1'], S = (causes, cab = TROIS) => R([ACHAT], cab, { causes });
  for (const c of [CI(charge, immos), CI([...immos, H(2, 1), H(3, 1), H(4, 1)], [charge[0]])]) assert.deepEqual(S([c]).causes_refusees, []);
  refus1(S([CI(charge, immos.slice(0, 2))]), /totaux/); refus1(S([CI(charge, immos)], TROIS.map((x) => (x[1] === '3' ? ['HA', '3', '2031-07-24', ['218400', 41], ['108000', -41]] : x))), /totaux/);
  const deux = [ACHAT_C, ...['2', '3'].map((n) => ['HA', n, '2031-07-22', ['218400', 50], ['108000', -50]]), ...['4', '5'].map((n) => ['HA', n, '2031-07-22', ['615200', 50], ['108000', -50]])];
  refus1(S([CI([H(2, 0), H(3, 0), H(2, 1), H(3, 1)], [H(4, 0), H(5, 0)])], deux), /une ligne contre/);
});

test('charge et immobilisation : jamais une ligne de l\'appli, ni deux charges, ni un avoir, ni un amortissement', () => {
  const avecAppli = [...TENU('614000'), ['s4', '2031-03-10', ['218400', 380], ['108000', -380]]];
  refus1(R(avecAppli, [ACHAT_C, RENDU], { causes: [CI(['appli:s4#0', 'appli:s4#1'], [H(3, 1)])] }), /cabinet seulement/);
  refus1(R(avecAppli, CAB2, { causes: [CI([H(2, 0), H(2, 1)], ['appli:s3#0'])] }), /jumelle/);
  const S = (a, b, sa = 1, sb = 1) => R([ACHAT], [ACHAT_C, ['HA', '2', '2031-06-01', [a, 80 * sa], ['108000', -80 * sa]], ['HA', '3', '2031-06-01', [b, 80 * sb], ['108000', -80 * sb]]], { causes: [CI([H(2, 0), H(2, 1)], [H(3, 0)])] });
  for (const [a, b] of [['606000', '615200'], ['218400', '218100'], ['218400', '681100'], ['606000', '281800'], ['606000', '271000'], ['606000', '401000'], ['471000', '218400'], ['606000', '108000']]) refus1(S(a, b), /charge.*immobilisation|jumelle/);
  for (const a of ['606000', '654000']) for (const b of ['201000', '213400', '231000']) assert.deepEqual([S(a, b).causes_refusees, S(b, a).causes_refusees], [[], []], a + b); // inventé
  refus1(S('606000', '218400', -1, -1), /débit/); refus1(S('606000', '218400', 1, -1), /débit/); refus1(S('606000', '218400', -1, 1), /débit/);
});

test('jumelles : inconnue, répétée, citée, partagée ou croisée : refusée ; champ interdit aux autres types', () => {
  const S = (...causes) => R(TENU('614000'), CAB2, { causes }), L = [H(2, 0), H(2, 1)], J = H(3, 1);
  for (const j of [undefined, null, [], J, {}, [J, J], ['cabinet:HA9-0'], [null], [H(2, 0)], [H(3, 3)], [J, H(3, 3)]]) refus1(S(CI(L, j)), /jumelle|une inscription en charge/);
  refus1(S(CI([], [J])), /aucune ligne/);
  refus1(R([ACHAT], [ACHAT_C, APPAREIL, RENDU, ['HA', '4', '2031-03-01', ['108000', 7], ['108000', -7]]], { causes: [CI([H(4, 0), H(4, 1)], [J])] }), /charge|inconnue/);
  for (const jumelles of [[J], [], null]) refus1(S(K('double', L, { jumelles })), /jumelles : réservées/);
  assert.equal(S(CI(L, [J], { id: 'a' }), CI([J, H(3, 3)], [H(2, 0)], { id: 'b' })).causes_refusees.length, 2);
  // croisées, chacune équilibrée : l'achat ne disparaît pas en entier
  const seule = ['HA', '3', '2031-03-01', ['614000', 380], ['108000', -380]], P = [H(3, 0), H(3, 1)], X = (causes, plus = []) => R([ACHAT], [ACHAT_C, APPAREIL, seule, ...plus], { causes });
  assert.deepEqual(X([CI(L, [H(3, 0)], { id: 'a' })]).causes_refusees, []); assert.deepEqual(X([CI(P, [H(2, 0)], { id: 'b' })]).causes_refusees, []);
  const croisees = X([CI(L, [H(3, 0)], { id: 'a' }), CI(P, [H(2, 0)], { id: 'b' })]); assert.deepEqual(croisees.causes_refusees.map((x) => x.id), ['a', 'b']); assert.deepEqual([cpt(croisees, '218400').sans_cause.nombre, cpt(croisees, '614000').sans_cause.nombre], [1, 1]);
  // une seule immobilisation ne justifie pas deux charges
  const autre = ['HA', '4', '2031-03-05', ['614000', 380], ['108000', -380]], partagee = X([CI(P, [H(2, 0)], { id: 'a' }), CI([H(4, 0), H(4, 1)], [H(2, 0)], { id: 'b' })], [autre]);
  assert.deepEqual(partagee.causes_refusees.map((x) => x.id), ['a', 'b']); for (const x of partagee.causes_refusees) assert.match(x.raison, /jumelle/);
});

test('charge et immobilisation : 108 de l\'une des deux écritures, au crédit ; dates au plus au délai réglé', () => {
  const autre = ['HA', '4', '2031-03-05', ['616000', 380], ['108000', -380]], envers = ['HA', '5', '2031-03-05', ['108000', 5], ['616000', -5]];
  refus1(R([ACHAT], [...CAB2, autre], { causes: [CI([H(2, 0), H(4, 1)], [H(3, 1)])] }), /108/);
  refus1(R([ACHAT], [ACHAT_C, RENDU, ['HA', '2', '2031-03-10', ['218400', 380], ['108000', -385], ['108000', 5]], envers], { causes: [CI([H(2, 0), H(2, 1), H(2, 2)], [H(3, 1)])] }), /108/);
  refus1(R([ACHAT], CAB2, { causes: [CI([H(2, 0)], [H(3, 1)])] }), /somme non nulle/);
  const S = (d, cab = TROIS) => R([ACHAT], cab.map((x) => (x[1] === '2' ? ['HA', '2', d, ...x.slice(3)] : x)), { causes: [CI(['cabinet:VE5-0', 'cabinet:VE5-1'], [H(2, 0), H(3, 0), H(4, 0)])] });
  assert.deepEqual([S('2031-06-16').causes_refusees, S('2031-09-14').causes_refusees], [[], []]); refus1(S('2031-06-15'), /dates/); refus1(S('2031-09-15'), /dates/);
});

test('« double » inchangé : deux fois la même charge admis, charge et immobilisation refusé ; le nouveau type refuse le vrai doublon', () => {
  const cab = [ACHAT_C, ['HA', '2', '2031-03-09', ['606000', 900], ['108000', -900]]], L = [H(2, 0), H(2, 1)];
  assert.deepEqual(R([ACHAT], cab, { causes: [K('double', L)] }).causes_refusees, []); refus1(R([ACHAT], cab, { causes: [CI(L, [H(1, 0)])] }), /charge/);
  refus1(R(TENU('614000'), CAB2, { causes: [K('double', L)] }), /^double/);
  // facture passée une fois seule et une fois dans une ligne groupée de charge : ni l'un ni l'autre
  const groupee = [ACHAT_C, ['HA', '2', '2031-06-25', ['615200', 330], ['108000', -330]], ['VE', '3', '2031-06-30', ['615200', 1930], ['108000', -1930]]];
  refus1(R([ACHAT], groupee, { causes: [K('double', L)] }), /^double/); refus1(R([ACHAT], groupee, { causes: [CI(L, ['cabinet:VE3-0'])] }), /charge/);
});
