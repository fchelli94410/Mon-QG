// Lot A24g (action 24) : dettes fournisseurs prouvées par le paiement après la clôture (401, 408), cas de docs/lancements/LOT-A24g.json.
// Vendeurs, dates et montants INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dettesCloture, dettesClotureSur } from '../compta/preuves/dettes-cloture.js';
import { finLmnpBase } from '../compta/preuves/fin-lmnp.js';
import { lignesSuivantes } from '../api/_compta_lignes_suivantes.js';

const M = 40000, BIENS = [{ id: 'bx', nomCourt: 'Bx', type: 'bien' }, { id: 'tout', type: 'commun' }];
/** @param {string} k @param {any} [x] */
const P = (k, x = {}) => ({ cle: `${k}#1`, fichier: k, empreinte_fichier: `e-${k}`, domaine: 'lmnp', type: 'facture', vendeur: 'Menages Dupin', date: '2025-12-30', montant: M, bien: 'bx', page: 1, montant_verifie: true, ...x });
/** @param {string} id @param {string} date @param {any} [x] */
const D = (id, date, x = {}) => ({ id, compte: 'banque-a', date, montant: -M, libelle: 'VIR EMIS POUR: Menages Dupin dec', ...x });
const LOIN = D('z', '2026-03-20', { montant: -5, libelle: 'PAIN' });
const calcul = (/** @type {any[]} */ pieces, /** @type {any[]} */ apres, /** @type {any} */ e = {}) => /** @type {any} */ (dettesCloture({ an: 2025, fec: [], soldes: { 401: 0, 408: 0 }, journauxOuverture: ['AN'], pieces,
  liens: pieces.map((p) => ({ piece: p.cle, ligne: null })), lignes: [], suivantes: [...apres, LOIN], biens: BIENS, quotePart: [], immobilisations: [], textes: new Map(), banqueComplete: true, parts: {}, ...e }));
const cpt = (/** @type {any} */ r, /** @type {string} */ c) => r.comptes.find((/** @type {any} */ x) => x.compte === c);
/** rien de compté, la raison est écrite avec le montant */
const hors = (/** @type {any} */ r, /** @type {RegExp} */ re) => { assert.deepEqual([r.dettes, cpt(r, '401').calcul, cpt(r, '408').calcul], [[], 0, 0]); assert.ok(r.a_part.some((/** @type {any} */ x) => 'montant' in x && x.raisons.some((/** @type {string} */ y) => re.test(y))), JSON.stringify(r.a_part)); };
const od = (/** @type {string} */ cle, /** @type {string} */ compte, /** @type {number} */ credit, /** @type {any} */ x = {}) => ({ cle, journal: 'OD', date: '2025-12-31', compte, libelle: 'HONORAIRES', debit: 0, credit, ...x });

test('A24g : facture de l’exercice et un seul débit au centime au nom du vendeur après la clôture : dette comptée une fois', () => {
  const r = calcul([P('a')], [D('L1', '2026-01-19')]);
  assert.deepEqual(r.dettes.map((/** @type {any} */ d) => [d.cle, d.compte, d.montant, d.paiement.ligne, d.statut]), [['a#1', '401', M, 'L1', 'prouvee-par-le-paiement']]);
  assert.deepEqual([cpt(r, '401').calcul, cpt(r, '401').ecart, cpt(r, '401').statut, r.a_part], [M, M, 'a-prouver', []]); assert.match(cpt(r, '401').limites.join(), /provisoire/);
});

test('A24g : relevés lus moins de 35 jours après le débit : à prouver, ligne de banque citée, dernière date lue écrite', () => {
  const r = calcul([P('a')], [D('L1', '2026-01-19')], { suivantes: [D('L1', '2026-01-19'), D('z', '2026-02-22', { montant: -5 })] });
  hors(r, /pas encore lus assez loin/); assert.deepEqual([r.a_part[0].paiement.ligne, r.releves_lus_jusquau], ['L1', { 'banque-a': '2026-02-22' }]);
  hors(calcul([P('a')], [], { suivantes: [D('L1', '2026-01-19'), D('z', '2026-03-20', { compte: 'banque-b', montant: -5 })] }), /pas encore lus assez loin/); // autre compte lu plus loin : sans effet
  assert.equal(calcul([P('a')], [], { suivantes: [D('L1', '2026-01-19'), D('z', '2026-02-23', { montant: -5 })] }).dettes.length, 1);
});

test('A24g : sans débit après la clôture, montant différent, autre vendeur ou crédit : jamais comptée, jamais dite impayée', () => {
  for (const l of [[], [D('L1', '2026-01-19', { montant: -M + 1 })], [D('L1', '2026-01-19', { libelle: 'VIR EMIS POUR: Martin' })], [D('L1', '2026-01-19', { montant: M })], [D('L1', '2026-04-01')], [D('L1', '2025-12-31')]]) { const r = calcul([P('a')], l); hors(r, /aucun paiement trouvé après la clôture/); assert.doesNotMatch(JSON.stringify(r), /impayé/); }
});

test('A24g : montant récurrent (débit dans l’exercice avant ou après la facture, autre pièce, deux débits) : à prouver', () => {
  const ok = [D('L1', '2026-01-19')];
  for (const d of ['2025-12-31', '2025-12-01', '2025-01-02']) hors(calcul([P('a')], ok, { lignes: [D('x', d)] }), /récurrent/);
  for (const d of ['2026-02-19', '2026-04-19']) hors(calcul([P('a')], [...ok, D('L2', d)]), /récurrent/);
  for (const b of [{ date: '2025-12-31' }, { date: '2026-01-30', vendeur: 'SARL DUPIN' }, { date: '2025-02-01' }, { type: 'autre' }, { date: null }]) { const r = calcul([P('a'), P('b', b)], ok); assert.equal(r.dettes.length, 0); assert.deepEqual(r.a_part.find((/** @type {any} */ x) => x.cle === 'a#1').doubles, ['b#1']); }
  assert.equal(calcul([P('a'), P('b', { vendeur: 'Martin' }), P('c', { montant: 7 })], ok).dettes.length, 1);
});

test('A24g : débit à plus de 90 jours de la facture, ou par carte : à prouver', () => {
  hors(calcul([P('a', { date: '2025-02-10' })], [D('L1', '2026-02-10')]), /trop éloigné/);
  assert.equal(calcul([P('a', { date: '2025-10-21' })], [D('L1', '2026-01-19')]).dettes.length, 1); hors(calcul([P('a', { date: '2025-10-20' })], [D('L1', '2026-01-19')]), /trop éloigné/);
  for (const libelle of ['CARTE X1 31/12 MENAGES DUPIN', 'Menages Dupin', 'PSC CB1234 MENAGES DUPIN', 'VIRGINIE MENAGES DUPIN']) hors(calcul([P('a')], [D('L1', '2026-01-02', { libelle })]), /ni un virement ni un prélèvement/);
  for (const libelle of ['Prélèvement MENAGES DUPIN', 'Prlv Menages Dupin', '000001 VIR EUROPEEN EMIS POUR: SARL Ménages-Dupin']) assert.equal(calcul([P('a')], [D('L1', '2026-01-02', { libelle })]).dettes.length, 1, libelle);
});

test('A24g : libellé qui ne porte qu’une partie du nom, ou un même débit pour deux factures : à prouver', () => {
  for (const libelle of ['VIR EMIS POUR: Dupin', 'VIR MENAGES DUPINET', 'VIR MENAGES MARTIN']) hors(calcul([P('a')], [D('L1', '2026-01-19', { libelle })]), /tous les mots du vendeur/);
  const r = calcul([P('a', { vendeur: 'Dupin' }), P('b', { vendeur: 'Martin' })], [D('L1', '2026-01-19', { libelle: 'VIR Dupin Martin' })]); hors(r, /même débit/); assert.equal(r.a_part.length, 2);
});

test('A24g : pièce déjà reliée, entière, partielle ou par un gérant : jamais une dette ; lien absent ou en double : à prouver', () => {
  const ok = [D('L1', '2026-01-19')];
  for (const l of [{ ligne: 'x' }, { lignes: ['x', 'y'] }, { ligne: null, gerant: { source: 'g' } }]) assert.deepEqual([calcul([P('a')], ok, { liens: [{ piece: 'a#1', ...l }] }).dettes, calcul([P('a')], ok, { liens: [{ piece: 'a#1', ...l }] }).a_part], [[], []]);
  hors(calcul([P('a')], ok, { liens: [] }), /lien de paiement/); hors(calcul([P('a')], ok, { liens: [{ piece: 'a#1' }, { piece: 'a#1' }] }), /lien de paiement/);
});

test('A24g : bien, quote-part, immobilisation, montant, vendeur, plateforme, date : à part avec la raison', () => {
  const ok = [D('L1', '2026-01-19')];
  hors(calcul([P('a')], ok, { quotePart: ['Bx'] }), /part à prouver/); hors(calcul([P('a')], ok, { parts: { bx: { taux: null } } }), /part à prouver/); hors(calcul([P('a')], ok, { immobilisations: ['a#1'] }), /immobilisation/);
  for (const bien of [null, 'ailleurs', 'tout']) hors(calcul([P('a', { bien })], ok), /bien non lu/);
  for (const x of [{ montant: 0 }, { montant: -5 }, { montant: null }, { montant_verifie: false }]) hors(calcul([P('a', x)], ok), /montant non vérifié/);
  for (const vendeur of [null, 'SARL']) hors(calcul([P('a', { vendeur })], ok), /vendeur non lu/); hors(calcul([P('a', { date: null })], ok), /date de la pièce/);
  const ids = JSON.parse(readFileSync(new URL('../config/intermediaires.json', import.meta.url), 'utf8')).sources.filter((/** @type {any} */ s) => s.plateforme).map((/** @type {any} */ s) => s.id.split('-')[0]);
  assert.ok(ids.length >= 2); for (const id of ids) hors(calcul([P('a', { vendeur: `${id}.com B.V.` })], [D('L1', '2026-01-19', { libelle: `VIR ${id} com` })]), /pas une dette/);
});

test('A24g : ticket, avis, assurance, avoir, devis, autre entité, autre exercice : hors du calcul ; appel de fonds du dernier mois cité', () => {
  const ok = [D('L1', '2026-01-19')];
  for (const x of [{ type: 'ticket' }, { type: 'avis-impot' }, { type: 'assurance' }, { type: 'avoir' }, { type: 'devis' }, { type: 'attestation' }, { type: 'tableau-pret' }, { domaine: 'perso' }, { date: '2024-12-30' }]) { const r = calcul([P('a', x)], ok); assert.deepEqual([r.dettes, r.a_part, cpt(r, '401').calcul], [[], [], 0]); }
  hors(calcul([P('a', { type: 'appel-fonds', date: '2025-12-18' })], ok), /syndic/);
  const v = calcul([P('a', { date: '2025-03-01', montant: 100 }), P('b', { date: '2025-11-30', montant: 50 })], []); assert.deepEqual([v.anterieures.nb, v.anterieures.total, v.a_part], [2, 150, []]); assert.match(v.anterieures.cause, /jamais dites dues/);
});

test('A24g : 408 : pièce de l’année suivante qui imprime l’exercice citée, jamais comptée ; les autres non citées', () => {
  const t = (/** @type {string} */ texte, complet = true) => ({ textes: new Map([['e-a', { texte, complet }]]) }), p = P('a', { date: '2026-04-10', type: 'appel-fonds' });
  const r = calcul([p], [D('L1', '2026-03-19')], t('solde de charges 01/01/2025-31/12/2025')); assert.deepEqual([r.dettes, r.a_part, cpt(r, '408').calcul, r.annee_suivante.map((/** @type {any} */ x) => [x.cle, x.montant, x.date])], [[], [], 0, [['a#1', M, '2026-04-10']]]); assert.match(r.annee_suivante[0].raisons[0], /à prouver/);
  for (const e of [t('charges 2026'), t('réf 120254'), t('2025', false), {}]) assert.deepEqual(calcul([p], [], e).annee_suivante, []);
});

test('A24g : écart par compte = somme des causes ; écriture rapprochée, sans pièce, solde non expliqué, reprise et ouverture jamais citées', () => {
  const ok = [D('L1', '2026-01-19')], c8 = cpt(calcul([], [], { fec: [od('h', '408100', 700)], soldes: { 401: 0, 408: 700 } }), '408');
  assert.deepEqual([c8.calcul, c8.ecart, c8.causes.map((/** @type {any} */ x) => [x.nature, x.cle, x.montant])], [0, -700, [['cabinet', 'h', -700]]]); assert.match(c8.causes[0].cause, /à prouver/);
  const m = cpt(calcul([P('a')], ok, { fec: [od('v', '401', M, { date: '2025-12-30' })], soldes: { 401: M, 408: 0 } }), '401'); assert.deepEqual([m.ecart, m.causes, m.rapprochees.map((/** @type {any} */ x) => x.ecriture)], [0, [], ['v']]);
  const s = cpt(calcul([P('a')], ok, { fec: [od('v', '401', 700, { date: '2025-06-30' })], soldes: { 401: 700, 408: 0 } }), '401'); assert.deepEqual([s.ecart, s.causes.map((/** @type {any} */ x) => [x.nature, x.montant])], [M - 700, [['appli', M], ['solde', -700]]]); assert.match(s.causes[0].cause, /n'est pas expliquée/);
  const fec = [od('o', '408', 500, { journal: 'AN', date: '2025-01-01' }), od('x', '408', 0, { date: '2025-04-01', debit: 500 }), od('p', '408', 300), od('q', '408', 0, { debit: 300 }), od('r', '408', 300)];
  assert.deepEqual(cpt(calcul([], [], { fec, soldes: { 401: 0, 408: 300 } }), '408').causes.map((/** @type {any} */ x) => [x.cle, x.montant]), [['r', -300]]);
});

test('A24g : autre exercice ; aucun nom ni année dans le code', () => {
  const l = (/** @type {string} */ id, /** @type {string} */ d, /** @type {any} */ x) => D(id, d, x); assert.equal(calcul([P('a', { date: '2028-12-30' })], [], { an: 2028, suivantes: [l('L', '2029-01-19', {}), l('z', '2029-03-01', { montant: -5 })] }).dettes.length, 1);
  for (const f of ['compta/preuves/dettes-cloture.js', 'api/_compta_lignes_suivantes.js']) assert.doesNotMatch(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/^\/\/.*$/gm, ''), /20(?:2|3)\d|\b(?:edf|sfr|orange|airbnb|booking)\b/i);
});

test('A24g : pannes : FEC, immobilisations, banques, liens absents : raison, aucun total ; base muette : le reste est rangé', async () => {
  const ok = [D('L1', '2026-01-19')], xs = [P('a')], f = calcul(xs, ok, { fec: null, soldes: {} }); assert.deepEqual(f.comptes.map((/** @type {any} */ c) => [c.fec, c.ecart]), [[null, null], [null, null]]); assert.match(cpt(f, '401').limites.join(), /solde non comparé/);
  for (const [e, re] of /** @type {[any, RegExp][]} */ ([[{ immobilisations: null }, /immobilisations non lue/], [{ banqueComplete: false }, /banque de l'exercice non complète/], [{ suivantes: null }, /année suivante non lue/], [{ suivantes: [] }, /année suivante non lue/], [{ liens: null }, /liens de paiement non lus/], [{ lignes: null }, /liens de paiement non lus/]])) { const r = calcul(xs, ok, e), c = cpt(r, '401'); assert.deepEqual([r.dettes, r.a_part.length], [[], 1]); assert.deepEqual([c.calcul, c.ecart], [null, null]); assert.match(c.limites.join(), re); }
  assert.match(calcul(xs, ok, { suivantes: null }).a_part[0].raisons.join(), /non lue/); assert.match(dettesClotureSur({ an: 2025 }, null).erreur, /en panne/);
  const e = { fx: null, an: 2025, fec: [], lignes: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], pieces: xs, liens: [{ piece: 'a#1', ligne: null }], lireTextes: async () => new Map() }, muet = async () => { throw new Error('saturée'); };
  const t = await finLmnpBase({ ...e, lireTextes: muet }); assert.match(t.dettes_cloture.erreur, /non lus/); assert.ok(t.sejours_a_recevoir && t.dotations);
  const b = await finLmnpBase({ ...e, lireSuivantes: muet }); assert.ok(b.erreurs.some((/** @type {string} */ x) => /année suivante non lue/.test(x))); assert.match(b.dettes_cloture.erreur, /année suivante non lue/); assert.ok(b.charges_avance && b.sources.versions.some((/** @type {string} */ v) => /^dettes-cloture/.test(v)));
  const a = await finLmnpBase({ ...e, fec: [od('h', '408100', 700), od('i', '622600', 0, { debit: 700 })], lireSuivantes: async () => ok }); assert.deepEqual(a.dettes_cloture.comptes.map((/** @type {any} */ c) => c.fec), [0, 700]); assert.deepEqual(a.dettes_cloture.releves_lus_jusquau, { 'banque-a': '2026-01-19' });
});

test('A24g : lecture de la banque suivante : de janvier à mai, comptes de l’entité, toutes les pages ; réponse illisible = erreur', async () => {
  /** @type {string[]} */ const vus = [], l = { id: 7, compte: 'c', date_op: '2026-01-19', montant: '-40000', libelle: null };
  const r = await lignesSuivantes(2025, { base: async (c) => { vus.push(c); return vus.length === 1 ? Array(1000).fill(l) : [l]; } });
  assert.deepEqual([r.length, r[0]], [1001, { id: '7', compte: 'c', date: '2026-01-19', montant: -M, libelle: '' }]); assert.match(vus[0], /date_op=gte\.2026-01-01&date_op=lte\.2026-05-31/); assert.match(vus[1], /offset=1000/);
  await assert.rejects(lignesSuivantes(2025, { base: async () => null }), /illisibles/);
});

test('A24g : la banque d’après la clôture ne change que dettes_cloture (acquisitions, complétude, cessions, impôts identiques)', async () => {
  const fec = [od('h', '408100', 700), od('i', '622600', 0, { debit: 700 })];
  const fx = { jeuActif: async () => null, faitsDuDoc: async () => [], etatLire: async () => null }; // base des faits lisible, sans jeu
  const e = { fx, an: 2025, fec, lignes: [D('x', '2025-12-01', { montant: -7 })], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], pieces: [P('a')], liens: [{ piece: 'a#1', ligne: null }], lireTextes: async () => new Map() };
  const [sans, avec] = await Promise.all([finLmnpBase(e), finLmnpBase({ ...e, lireSuivantes: async () => [D('L1', '2026-01-19'), LOIN] })]);
  assert.notDeepEqual(avec.dettes_cloture, sans.dettes_cloture); assert.equal(avec.acquisitions.erreur, undefined); assert.ok(Array.isArray(avec.acquisitions.acquisitions) && avec.completude && avec.cessions);
  // lot A58d : les immeubles disent si cette banque a été lue, rien d'autre ne change
  assert.equal(avec.immeubles.banque_suivante, 'lue'); assert.equal(sans.immeubles.banque_suivante, 'non-lue'); assert.deepEqual({ ...avec.immeubles, banque_suivante: 'non-lue' }, sans.immeubles);
  const { dettes_cloture: _a, immeubles: _c, ...x } = avec, { dettes_cloture: _b, immeubles: _d, ...y } = sans; assert.deepEqual(x, y);
});
