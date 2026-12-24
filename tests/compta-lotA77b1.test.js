// Lot A77b1 (action 77, 24/12/2026) : champ « biens » sur la ligne de contrepartie des écritures de banque et d'achat de carte.
// Un test au moins par cas et par panne de docs/lancements/LOT-A77b1.json. Biens, règles, libellés et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { jugerForme } from '../compta/preuves/forme-journaux.js';
import { juste as journalJuste } from './monde-journaux-justes.js';
const req = createRequire(import.meta.url), JE = req('../config/journal-entites.json');

const CFGC = {
  prets: [], quotesParts: {},
  regles: [
    { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000', bien: 'b1' } },
    { id: 'charge-gp', sens: 'debit', categorie: { type: 'lmnp', compte: '614000', bien: 'grand-port' } },
    { id: 'charge-fisc', sens: 'debit', categorie: { type: 'lmnp', compte: '614000', bien: 'fisc' } },
    { id: 'charge-zorg', sens: 'debit', categorie: { type: 'lmnp', compte: '614000', bien: 'zorg' } },
    { id: 'sansbien', sens: 'debit', categorie: { type: 'lmnp', compte: '614000' } },
    { id: 'vie', categorie: { type: 'perso', raison: 'vie privée Dupont' } },
    { id: 'piece', categorie: { type: 'piece' } }
  ]
};
const CFG = { comptes: { A: '512010' }, journaux: { A: { code: 'BA', lib: 'Banque A' } }, contreparties: {}, attente: '471000', virement_interne: '580000',
  ouverture: { code: 'AN', lib: 'À-nouveaux' }, exploitant: '108000', carte: '467900', passage: { code: 'PS', lib: 'Passage' }, journal_carte: { code: 'CB', lib: 'Carte' }, intermediaires: {}, delai_virement_jours: 5,
  comptes_pieces: JE.lmnp.comptes_pieces, journal_prets: { code: 'EP', lib: 'Prêts' }, interets: '661900', assurance_pret: '616900' };
const BIENS = [{ id: 'b1', nom: 'Bien Un', type: 'bien' }, { id: 'b2', nom: 'Bien Deux', type: 'bien' }, { id: 'grandport', nom: 'Grand-Port', type: 'bien' }, { id: 'fisc', nom: 'Fisc', type: 'fiscal' }];
const AN_VIDE = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }];
const L = (rang, montant, o = {}) => ({ compte: 'A', releve: 'r1', rang, date: '2031-03-10', montant, libelle: `ZORGLUB ${rang}`, ...o });
const id = (l, part = 0) => `${l.compte}|${l.releve}|${l.rang}#${part}`;
const C = (l, regle, o = {}, part = 0) => {
  const k = CFGC.regles.find((r) => r.id === regle)?.categorie || {};
  return { id: id(l, part), compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle, type: k.type ?? null, pcg: k.compte ?? null, bien: k.bien ?? null, statut: k.type === 'piece' ? 'piece-attendue' : 'classee', raison: null, journal_ok: true, ...o };
};
const V = (...vs) => ({ ok: true, sha: 'x', parLigne: new Map(vs.map((v) => [v.ligne, [v]])) });
const verdict = (l, o = {}, part = 0) => ({ ligne: id(l, part), verdict: 'reliee', montant_ocr: false, ...o });
const J = (banque, classement, o = {}) => journalLmnp({ an: 2031, banque, classement, cfgClassement: CFGC, cfg: CFG, ouvertures: AN_VIDE, biensQuotePart: [], biensConnus: BIENS, ...o });
const ecr = (j, source) => j.ecritures.filter((e) => e.source === source);
const contre = (j, l) => { const e = ecr(j, `${l.compte}|${l.releve}|${l.rang}`); assert.equal(e.length, 1); return e[0].lignes[1]; };
/** biens d'une ligne de banque seule : règle, options de l'unité, verdict (objet) ou verdicts entiers (o.verdicts) */
const biens = (regle, u = {}, v = null, o = {}) => { const l = L(1, -1200); return contre(J([l], [C(l, regle, u)], { verdicts: v ? V(verdict(l, v)) : V(), ...o }), l).biens; };

test('cas 0 : bien de règle écrit avec un tiret : identifiant de la table, jamais la chaîne brute', () => {
  assert.deepEqual(biens('charge-gp'), ['grandport']);
  assert.deepEqual(biens('sansbien', { bien: 'Grand Port' }), ['grandport']);
  assert.deepEqual(biens('charge'), ['b1']);
});

test('cas 1 : ligne reliée à deux pièces de deux biens : les deux, triés, sans doublon', () => {
  assert.deepEqual(biens('sansbien', {}, { biens: ['grandport', 'b2'], pieces: ['p1', 'p2'] }), ['b2', 'grandport']);
  assert.deepEqual(biens('charge', {}, { biens: ['b1', 'Bien Un'], pieces: ['p1', 'p2'] }), ['b1']);
});

test('cas 2 : champ biens du verdict pas une liste, ou absent avec pièces : [] ; absent sans pièces : règle et unité', () => {
  assert.deepEqual(biens('charge', {}, { biens: 'b1', pieces: ['p1'] }), []);
  assert.deepEqual(biens('charge', {}, { verdict: 'a-prouver', pieces: ['p1'] }), []);
  assert.deepEqual(biens('charge', {}, { verdict: 'a-prouver' }), ['b1']);
  assert.deepEqual(biens('charge', {}, { verdict: 'annule', pieces: [] }), ['b1']);
  assert.deepEqual(biens('sansbien', {}, { biens: [], pieces: ['p1'] }), []);
  assert.deepEqual(biens('sansbien', {}, { verdict: 'a-prouver' }), []);
});

test('cas 3 : la règle dit un bien, la pièce un autre : les deux', () => {
  assert.deepEqual(biens('charge', {}, { biens: ['b2'], pieces: ['p1'] }), ['b1', 'b2']);
});

test('cas 4 : bien inconnu de la table ou d\'un autre type : [] pour toute la ligne', () => {
  assert.deepEqual(biens('charge', {}, { biens: ['zorg'], pieces: ['p1'] }), []);
  assert.deepEqual(biens('charge-zorg'), []);
  assert.deepEqual(biens('charge-fisc'), []);
  assert.deepEqual(biens('sansbien', {}, { biens: ['b1', 'Fisc'], pieces: ['p1', 'p2'] }), []);
});

test('cas 5 et 13 : achat de carte : biens de la part sur la contrepartie, rien sur la ligne de carte ni sur le prélèvement', () => {
  const a = L(1, -300), ach = [C(a, 'charge-gp', { montant: -400, date_achat: '2031-02-20' }, 1), C(a, 'vie', { montant: 100, date_achat: '2031-02-25' }, 2)];
  const j = J([a], ach, { verdicts: V() });
  const e = ecr(j, id(a, 1))[0]; assert.equal(e.journal, 'CB');
  assert.deepEqual(e.lignes[1].biens, ['grandport']);
  assert.equal(Object.hasOwn(e.lignes[0], 'biens'), false);
  assert.deepEqual(ecr(j, id(a, 2))[0].lignes[1].biens, []);
  assert.equal(contre(j, a).compte, '467900');
  assert.deepEqual(contre(j, a).biens, []);
  const p = J([a], [C(a, 'charge-gp', { montant: -400, date_achat: '2030-12-28' }, 1), ach[1]], { verdicts: V() }), q = ecr(p, id(a, 1))[0].lignes[1];
  assert.equal(q.compte, '108000');
  assert.deepEqual(q.biens, ['grandport']);
});

test('cas 6 : ligne non classée ou classée en double : compte d\'attente, biens []', () => {
  const l = L(1, -1200), m = L(2, -500);
  const j = J([l, m], [C(m, 'charge'), C(m, 'charge-gp')], { verdicts: V() });
  assert.equal(contre(j, l).compte, '471000');
  assert.deepEqual(contre(j, l).biens, []);
  assert.equal(contre(j, m).compte, '471000');
  assert.deepEqual(contre(j, m).biens, []);
});

test('cas 7 et 11 : verdicts illisibles, absents ou en double : biens []', () => {
  assert.deepEqual(biens('charge', {}, null, { verdicts: { ok: false, raison: 'verdicts périmés', sha: null } }), []);
  assert.deepEqual(biens('charge', {}, null, { verdicts: undefined }), []);
  const l = L(1, -1200), v = verdict(l, { biens: ['b1'], pieces: ['p1'] });
  const j = J([l], [C(l, 'charge')], { verdicts: { ok: true, sha: 'x', parLigne: new Map([[v.ligne, [v, { ...v }]]]) } });
  assert.deepEqual(contre(j, l).biens, []);
});

test('cas 8 : écritures hors banque et carte (à-nouveaux, OD…) : aucun champ biens ; ligne de banque 512 : aucun champ', () => {
  const l = L(1, -1200), j = J([l], [C(l, 'charge')], { verdicts: V() });
  const autres = j.ecritures.filter((e) => e.origine !== 'banque' && !(e.origine === 'od' && e.journal === 'CB'));
  assert.ok(autres.length > 0);
  for (const e of autres) for (const x of e.lignes) assert.equal(Object.hasOwn(x, 'biens'), false, e.journal);
  assert.equal(Object.hasOwn(ecr(j, 'A|r1|1')[0].lignes[0], 'biens'), false);
});

test('cas 9 : le bien ne change ni montant, ni compte, ni statut, ni raison ; l\'empreinte suit les biens', () => {
  const l = L(1, -1200), faire = (b) => J([l], [C(l, 'sansbien')], { verdicts: V(verdict(l, { biens: [b], pieces: ['p1'] })) });
  const a = faire('b1'), b = faire('b2');
  assert.deepEqual(contre(a, l).biens, ['b1']);
  assert.deepEqual(contre(b, l).biens, ['b2']);
  const sans = (j) => JSON.stringify({ ...j, empreinte: null, ecritures: j.ecritures.map((e) => ({ ...e, lignes: e.lignes.map(({ biens: _b, ...x }) => x) })) });
  assert.equal(sans(a), sans(b));
  assert.notEqual(a.empreinte, b.empreinte);
});

test('cas 10 : plus de pièces que de biens distincts sans bien de règle : [] ; contrat : bien de la règle ; avec bien de règle : union', () => {
  assert.deepEqual(biens('sansbien', {}, { biens: ['b1'], pieces: ['p1', 'p2'] }), []);
  assert.deepEqual(biens('sansbien', {}, { biens: ['b1', 'b2'], pieces: ['p1', 'p2'] }), ['b1', 'b2']);
  assert.deepEqual(biens('charge', {}, { contrat: true, biens: [], pieces: ['c1'] }), ['b1']);
  assert.deepEqual(biens('charge', {}, { biens: ['b2'], pieces: ['p1', 'p2'] }), ['b1', 'b2']);
});

test('cas 12 : décision « sans justificatif » : biens de l\'unité, jamais le bien déclaré par l\'utilisateur', () => {
  const l = L(1, -3490), u = C(l, 'piece', { raison: 'pièce attendue : aucune', pieces: [] }), v = V(verdict(l, { verdict: 'a-prouver', raison: 'aucune pièce', pieces: [] }));
  const d = { compte: u.compte, date: u.date, date_achat: null, montant: u.montant, libelle: 'lib', choix: 'compter', bien: 'b1', nature: 'fournitures', annee_charge: 2031, le: '2032-01-02T10:00:00.000Z' };
  const cfg = { ...JE.lmnp, ...CFG, intermediaires: {} };
  const j = J([l], [u], { cfg, od: [], pieces: [], verdicts: v, decisions: { [u.id]: d }, libelles: { [u.id]: 'lib' } });
  assert.match(String(contre(j, l).raison), /sans justificatif/);
  assert.deepEqual(contre(j, l).biens, []);
  const k = J([l], [{ ...u, bien: 'Bien Deux' }], { cfg, od: [], pieces: [], verdicts: v, decisions: { [u.id]: d }, libelles: { [u.id]: 'lib' } });
  assert.deepEqual(contre(k, l).biens, ['b2']);
});

test('cas 14 et 18 : pièce reliée en attente ou unité « à prouver » : biens lus, montant et statut inchangés', () => {
  assert.deepEqual(biens('piece', { statut: 'piece-reliee', bien: 'Bien Un' }, { biens: ['b1'], pieces: ['p1'] }), ['b1']);
  const l = L(1, -1200), j = J([l], [C(l, 'charge', { statut: 'a-prouver', raison: 'pièce à trancher' })], { verdicts: V() }), x = contre(j, l);
  assert.deepEqual(x.biens, ['b1']);
  const k = J([l], [C(l, 'charge', { statut: 'a-prouver', raison: 'pièce à trancher' })], { verdicts: V(), biensConnus: [] }), y = contre(k, l);
  assert.deepEqual([x.compte, x.debit, x.statut], [y.compte, y.debit, y.statut]);
});

test('cas 15 : bien de règle et pièces de domaines différents ou verdict perso avec pièces : []', () => {
  assert.deepEqual(biens('charge', {}, { verdict: 'a-prouver', pieces: ['p1', 'p2'] }), []);
  assert.deepEqual(biens('charge', {}, { verdict: 'perso', pieces: ['p1'] }), []);
});

test('cas 16 : bien de règle et une pièce reliée sans bien lu : bien de la règle', () => {
  assert.deepEqual(biens('charge', {}, { biens: [], pieces: ['p1'] }), ['b1']);
});

test('cas 17 : aucun verdict alors que l\'unité porte des pièces : [] ; sans pièces : règle', () => {
  assert.deepEqual(biens('charge', { pieces: ['p1'] }), []);
  assert.deepEqual(biens('charge', { pieces: [] }), ['b1']);
});

test('pannes : bien illisible, table absente : [] sans exception ni montant changé', () => {
  assert.deepEqual(biens('sansbien', { bien: 5 }), []);
  assert.deepEqual(biens('sansbien', {}, { biens: [7], pieces: ['p1'] }), []);
  assert.deepEqual(biens('charge', {}, null, { biensConnus: undefined }), []);
  assert.deepEqual(biens('charge', {}, null, { biensConnus: [] }), []);
});

test('forme des journaux : biens rempli ou vide n\'est pas un champ inconnu', () => {
  const ATTENDU = { an: 2031, entite: 'ZORG', cloture: '2031-12-31', comptes: 1, arretes: true, ventes: true, calcul: 'c'.repeat(64), a_jour: true };
  for (const b of [['b1'], []]) {
    const v = journalJuste('lmnp', ATTENDU), e = v.journal.ecritures[0];
    e.lignes.push({ ...e.lignes[0], biens: b });
    assert.deepEqual(jugerForme(v, 'lmnp', ATTENDU).inconnus, []);
  }
});

test('cas 6 (suite, relecture) : classement différent des règles ou règle inconnue : biens [] ; parts d\'un prélèvement de carte à zéro : biens de la part', () => {
  assert.deepEqual(biens('charge', { pcg: '606100' }), []);
  assert.deepEqual(biens('charge-gp', { type: 'perso' }), []);
  assert.deepEqual(biens('inconnue', { bien: 'b1', pcg: '614000', type: 'lmnp' }), []);
  const a = L(1, 0), j = J([a], [C(a, 'charge-gp', { montant: -50, date_achat: '2031-03-01' }, 1), C(a, 'charge', { montant: 50, date_achat: '2031-03-01' }, 2)], { verdicts: V() });
  assert.equal(j.compteurs.achats_carte, 2);
  assert.deepEqual(ecr(j, id(a, 1))[0].lignes[1].biens, ['grandport']);
  assert.deepEqual(ecr(j, id(a, 2))[0].lignes[1].biens, ['b1']);
});

test('validation commune (après fusion de journal-corrections-2) : biens connu, son changement classé « preuve », jamais comptable', async () => {
  const { comparerJournaux } = await import('../compta/faits/validation.js');
  const l = L(1, -1200), faire = (b) => J([l], [C(l, 'sansbien')], { verdicts: V(verdict(l, { biens: [b], pieces: ['p1'] })) }).ecritures;
  const a = faire('b1'), b = faire('b2');
  assert.equal(comparerJournaux({ ecritures: a }, { ecritures: a }).erreur, undefined);
  const r = comparerJournaux({ ecritures: a }, { ecritures: b });
  assert.equal(r.erreur, undefined);
  assert.deepEqual(r.preuve, ['A|r1|1']);
  assert.deepEqual([r.comptable.length, r.descriptif.length], [0, 0]);
});
