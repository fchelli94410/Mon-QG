// Lot fec-forme-2025-1 (étape 71, partie 2025) : paiement non relié dit sans changer la date de pièce ; affectation et extourne d'ouverture
// de la location meublée = pièces internes. Un test au moins par cas de docs/lancements/LOT-fec-forme-2025-1.json. Sources, dates et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { formeFec, VERSION_FORME_FEC } from '../compta/preuves/forme-fec.js';
import { cfgFormeLmnp } from '../api/_compta_fec_forme.js';

const req = createRequire(import.meta.url), JE = req('../config/journal-entites.json'), LM = JE.lmnp, COMMUNS = JE.journaux_communs, AN = 2031, SIREN = '000000000'; // inventé
const OD = req('../config/fin-lmnp.json').regularisation.journal_od;
const L = (compte, m) => ({ compte, aux: null, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, statut: 'prouve' });
const D = (m) => `${AN}-${m}`;
const E = (journal, date, source, plus = {}) => ({ journal, num: 'x', date, piece: 'P1', lib: 'ZORGLUB', source, origine: 'od', lignes: [L('627000', 5), L(LM.attente, -5)], ...plus });
const AN_E = (code) => ({ journal: code, num: `${code}-000001`, date: D('01-01'), piece: 'AN', lib: 'À-nouveaux', source: `ouverture-${AN}`, origine: 'ouverture', lignes: [L('213000', 50), L(LM.exploitant, -50)] });
function forme(es, cfg = cfgFormeLmnp(LM, AN)) {
  const par = {}, ouv = (cfg.ouverture || {}).code || LM.ouverture.code;
  const tri = [AN_E(ouv), ...es].map((e) => { par[e.journal] = (par[e.journal] || 0) + 1; return { ...e, num: `${e.journal}-${String(par[e.journal]).padStart(6, '0')}` }; });
  return formeFec({ an: AN, journal: { ecritures: tri }, cfg, communs: COMMUNS, fecAvant: [], siren: SIREN });
}
const PNR = (papier = 'relevé du paiement') => ({ cas: 'paiement-non-relie', papier });
const AC = 'AC';

test('version : forme-fec-9 ou plus récente', () => assert.match(VERSION_FORME_FEC, /^forme-fec-(9|[1-9]\d+)$/)); // lot fec-libelles-lmnp-1 : forme-fec-10

test("Écriture AC de Chelsy non payée (pieceManque cas paiement-non-relie, papier dit) avec une date de pièce lue", () => {
  const r = forme([E(AC, D('03-10'), 'achat|1', { pieceDate: D('03-02'), pieceManque: PNR() })]);
  assert.equal(r.dits['date-piece-lue'], 2); assert.equal(r.alertes['piece-manque-et-date'], undefined); assert.equal(r.erreurs['date-piece-non-rangee'], undefined);
  assert.deepEqual(r.pieces_a_relier, [{ journal: AC, num: `${AC}-000001`, cas: 'paiement-non-relie', papier: 'relevé du paiement' }]);
  const h = forme([E(AC, D('03-10'), 'achat|1', { pieceDate: `${AN - 1}-12-02`, pieceManque: PNR() }), E(AC, D('03-10'), 'achat|2', { pieceDate: D('04-02'), pieceManque: PNR() })]); // hors exercice, après l'écriture
  assert.equal(h.dits['date-piece-lue'], 4); assert.equal(h.alertes['date-piece-avant-exercice'], 2); assert.equal(h.alertes['date-piece-apres-ecriture'], 2); assert.equal(h.pieces_a_relier.length, 2);
});

test('Même écriture sans date de pièce lue', () => {
  const r = forme([E(AC, D('03-10'), 'achat|1', { pieceManque: PNR() })]);
  assert.equal(r.erreurs['date-piece-non-rangee'], 2); assert.equal(r.erreurs['date-piece-paiement-non-relie'], undefined); assert.equal(r.alertes['piece-manque-illisible'], undefined);
  assert.deepEqual(r.pieces_a_relier, [{ journal: AC, num: `${AC}-000001`, cas: 'paiement-non-relie', papier: 'relevé du paiement' }]);
});

test('pieceManque paiement-non-relie avec papier vide ou cas inconnu', () => {
  for (const m of [PNR(''), PNR('  '), { cas: 'zorglub', papier: 'x' }, { cas: 'paiement-non-relie' }, 'paiement-non-relie']) {
    const r = forme([E(AC, D('03-10'), 'achat|1', { pieceManque: m })]);
    assert.equal(r.erreurs['date-piece-non-rangee'], 2, JSON.stringify(m)); assert.equal(r.alertes['piece-manque-illisible'], 2); assert.equal(r.pieces_a_relier, undefined);
    const d = forme([E(AC, D('03-10'), 'achat|1', { pieceDate: D('03-02'), pieceManque: m })]);
    assert.equal(d.dits['date-piece-lue'], 2); assert.equal(d.alertes['piece-manque-et-date'], 2); assert.equal(d.pieces_a_relier, undefined);
  }
});

test('pieceManque releve-non-relie et lecture-ia (FCI)', () => {
  for (const cas of ['releve-non-relie', 'lecture-ia']) {
    const d = forme([E(AC, D('03-10'), 'achat|1', { pieceDate: D('03-02'), pieceManque: { cas, papier: 'x' } })]);
    assert.equal(d.alertes['piece-manque-et-date'], 2); assert.equal(d.pieces_a_relier, undefined);
    const s = forme([E(AC, D('03-10'), 'achat|1', { pieceManque: { cas, papier: 'x' } })]);
    assert.equal(s.erreurs[`date-piece-${cas}`], 2); assert.equal(s.erreurs['date-piece-non-rangee'], undefined); assert.equal(s.pieces_a_relier.length, 1);
  }
});

test("LMNP : écriture d'affectation du résultat N-1 (source exactement « affectation|<an> », journal des OD lu dans config/fin-lmnp.json › regularisation.journal_od)", () => {
  const r = forme([E(OD, D('01-01'), `affectation|${AN}`)]);
  assert.equal(r.dits['date-piece-interne'], 2); assert.equal(r.erreurs['date-piece-non-rangee'], undefined); assert.deepEqual(r.alertes, {});
});

test("LMNP : extourne au 1er janvier d'une charge à payer de N-1 (source « extourne-ouverture-<an-1>-… », même journal des OD)", () => {
  const r = forme([E(OD, D('01-01'), `extourne-ouverture-${AN - 1}-AC-12`), E(OD, D('01-01'), `extourne-ouverture-${AN - 1}-x`)]);
  assert.equal(r.dits['date-piece-interne'], 4); assert.equal(r.erreurs['date-piece-non-rangee'], undefined);
});

test('LMNP : écriture « tva-commission » (pièce = facture de commission) et écritures PG des intermédiaires, CB carte', () => {
  const es = [E(OD, D('05-31'), 'tva-commission|x'), E('PG', D('05-31'), 'plateforme|x'), E('PG', D('05-31'), 'gerant|x'), E('PG', D('05-31'), 'conciergerie|x'), E(LM.journal_carte.code, D('04-06'), 'b|r|2#0')];
  const r = forme(es); assert.equal(r.erreurs['date-piece-non-rangee'], 2 * es.length); assert.equal(r.dits['date-piece-interne'], undefined);
});

test("Source proche sans être la nature : « affectation-x », « affectation|<an-1> », « affectation|<an>x », « extourne-x », extourne d'une autre année « extourne-ouverture-<an-2>-… », bon début dans un autre journal", () => {
  const es = [E(OD, D('01-01'), 'affectation-x'), E(OD, D('01-01'), `affectation|${AN - 1}`), E(OD, D('01-01'), `affectation|${AN}x`), E(OD, D('01-01'), `affectation|${AN}|`), E(OD, D('01-01'), 'extourne-x'),
    E(OD, D('01-01'), `extourne-ouverture-${AN - 2}-AC-1`), E(OD, D('01-01'), `extourne-ouverture-${AN}-AC-1`), E(OD, D('01-01'), 'extourne-ouverture-'), E(`${OD}2`, D('01-01'), `affectation|${AN}`), E(`${OD}2`, D('01-01'), `extourne-ouverture-${AN - 1}-AC-1`)];
  const r = forme(es); assert.equal(r.erreurs['date-piece-non-rangee'], 2 * es.length); assert.equal(r.dits['date-piece-interne'], undefined);
});

test("Contrôle commun des champs obligatoires avec une erreur date-piece-non-rangee d'un paiement non relié", () => {
  const r = forme([E(AC, D('03-10'), 'achat|1', { pieceManque: PNR() })]);
  assert.equal(r.erreurs['fec-obligatoires'], undefined);
});

test('Sociétés (FCI, Chelsy) : liste natures_pieces de leur config', () => {
  for (const e of ['FCI', 'CHELSY']) {
    const cfg = JE.entites[e]; assert.ok(cfg, e);
    assert.ok(!JSON.stringify(cfg.natures_pieces || []).includes('affectation'), e);
    const r = forme([E(OD, D('01-01'), `affectation|${AN}`)], structuredClone(cfg)); assert.equal(r.erreurs['natures-pieces-illisibles'], undefined, e);
    assert.equal(r.dits['date-piece-interne'], undefined, e);
    const p = forme([E(AC, D('03-10'), 'achat|1', { pieceDate: D('03-02'), pieceManque: PNR() })], structuredClone(cfg)); // config réelle de la société
    assert.equal(p.alertes['piece-manque-et-date'], undefined, e); assert.equal(p.pieces_a_relier.length, 1, e);
  }
  const n = cfgFormeLmnp(LM, AN).natures_pieces.find((x) => x.exacts);
  assert.deepEqual(n, { nature: 'interne', journal: OD, exacts: [`affectation|${AN}`], debuts: [`extourne-ouverture-${AN - 1}-`] });
});

test('Champ « exacts » mal formé (vide, texte vide, pas une liste) ou entrée sans « debuts » ni « exacts »', () => {
  const base = cfgFormeLmnp(LM, AN);
  for (const mal of [{ exacts: [] }, { exacts: [''] }, { exacts: 'affectation' }, { exacts: [1] }, { debuts: undefined, exacts: undefined }, { debuts: [], exacts: [`affectation|${AN}`] }]) {
    const cfg = structuredClone(base); const x = { nature: 'interne', journal: OD, debuts: ['zz'], ...mal }; for (const k of Object.keys(x)) if (x[k] === undefined) delete x[k];
    cfg.natures_pieces = [x];
    const r = forme([E(OD, D('01-01'), `affectation|${AN}`)], cfg); assert.equal(r.erreurs['natures-pieces-illisibles'], 1, JSON.stringify(mal)); assert.equal(r.dits['date-piece-interne'], undefined);
  }
  const ok = structuredClone(base); ok.natures_pieces = [{ nature: 'interne', journal: OD, exacts: [`affectation|${AN}`] }]; // exacts seul : lisible
  assert.equal(forme([E(OD, D('01-01'), `affectation|${AN}`)], ok).dits['date-piece-interne'], 2);
});
