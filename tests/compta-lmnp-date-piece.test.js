// Lot lmnp-date-piece-1 (étape 77 c6) : date de pièce distincte de la date d'écriture dans la forme du FEC LMNP.
// Un test au moins par cas et par panne de docs/lancements/LOT-lmnp-date-piece-1.json. Pièces, sources, dates et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { formeFec } from '../compta/preuves/forme-fec.js';
import { cfgFormeLmnp } from '../api/_compta_fec_forme.js';
import { ecrituresFinAnnee } from '../compta/preuves/journal-fin-annee.js';
import { construireJournal, journalDe } from '../compta/faits/journal.js';

const req = createRequire(import.meta.url), JE = req('../config/journal-entites.json'), LM = JE.lmnp, COMMUNS = JE.journaux_communs, AN = 2031, SIREN = '000000000'; // inventé
const BQ = Object.values(LM.comptes), B1 = Object.keys(LM.journaux)[0], CODE = (k) => LM.journaux[k].code;
const L = (compte, m) => ({ compte, aux: null, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, statut: 'prouve' });
let n = 0;
const E = (journal, date, source, plus = {}) => ({ journal, num: `${journal}-${String(++n).padStart(6, '0')}`, date, piece: `P${n}`, lib: 'ZORGLUB', source, origine: 'od', lignes: [L('627000', 5), L(LM.attente, -5)], ...plus });
const D = (m) => `${AN}-${m}`;
const AN_E = () => ({ journal: LM.ouverture.code, num: `${LM.ouverture.code}-000001`, date: D('01-01'), piece: 'AN', lib: 'À-nouveaux', source: `ouverture-${AN}`, origine: 'ouverture', lignes: [L('213000', 50), L(LM.exploitant, -50)] });
/** forme d'une liste d'écritures (numéros refaits par journal, dans l'ordre des dates) */
function forme(es, o = {}) {
  const par = {}, tri = [...es].sort((a, b) => (a.origine === 'ouverture' ? -1 : b.origine === 'ouverture' ? 1 : a.date.localeCompare(b.date)));
  for (const e of tri) { par[e.journal] = (par[e.journal] || 0) + 1; e.num = `${e.journal}-${String(par[e.journal]).padStart(6, '0')}`; }
  return formeFec({ an: AN, journal: { ecritures: tri }, cfg: o.cfg || cfgFormeLmnp(LM, AN), communs: COMMUNS, fecAvant: [], siren: SIREN });
}
const PS = LM.passage.code, EP = LM.journal_prets.code;

test('cas 1 et 7 : banque = date du relevé, à-nouveaux inchangés ; aucun dit nouveau', () => {
  const r = forme([AN_E(), { ...E(CODE(B1), D('02-03'), `${B1}|r|1`), origine: 'banque', lignes: [L('627000', 5), L(BQ[0], -5)] }]);
  assert.equal(r.erreurs['date-piece-non-rangee'], undefined); assert.deepEqual(r.dits, { 'date-piece-enregistrement': 2, 'libelle-propre': 1 }); assert.deepEqual(r.alertes, {}); // lot fec-libelles-lmnp-1 : le 512 de passage porte le libellé de son journal
});

test('cas 2 : échéance de prêt (journal des prêts, « echeance| » ou « echeance-differee| ») = date de l\'échéancier, dite', () => {
  const r = forme([AN_E(), E(EP, D('03-05'), `echeance|${B1}|x`), E(EP, D('04-05'), 'echeance-differee|p1|x')]);
  assert.equal(r.dits['date-piece-echeancier'], 4); assert.equal(r.erreurs['date-piece-non-rangee'], undefined);
  assert.equal(forme([AN_E(), E('OD', D('03-05'), `echeance|${B1}|x`)]).erreurs['date-piece-non-rangee'], 2); // autre journal
});

test('cas 3, 4 et 5 : dotations, régularisations 1648 et 418, passage PS = pièces internes, date conventionnelle dite', () => {
  const r = forme([AN_E(), E('PS', D('01-01'), 'passage-ouverture|x', { journal: PS }), E('OD', D('12-31'), `dotation-${AN}-C1`), E('OD', D('12-31'), 'regul-1648-a'), E('OD', D('12-31'), 'regul-418-b'), E(PS, D('12-31'), 'passage-cloture|x')]);
  assert.equal(r.dits['date-piece-interne'], 10); assert.equal(r.erreurs['date-piece-non-rangee'], undefined); assert.deepEqual(r.alertes, {});
});

test('cas 6 et 14 : dette 401 de clôture : date de la facture lue posée par la fin d\'année, prise par la forme ; refus inchangés', () => {
  const P = (o = {}) => ({ cle: 'f#1', domaine: 'lmnp', type: 'facture', theme: 'conciergerie', bien: 'b1', bien_du_dossier: 'b1', vendeur: 'ZORGLUB', remarque: 'conciergerie + ménage + consommables', date: D('12-10'), montant: 9000, devise: 'EUR', montant_verifie: true, ...o }); // inventé
  const T = (o = {}) => ({ cle: 'f#1', vendeur: 'ZORGLUB', type: 'facture', date: D('12-10'), bien: 'b1', montant: 9000, compte: '401', statut: 'prouvee-par-le-paiement', paiement: { ligne: 'x', compte: 'c', date: `${AN + 1}-01-19` }, ...o }); // inventé
  const R = (dettes) => ({ an: AN, version: 'x', statut: 'a-prouver', dettes, a_part: [], annee_suivante: [], anterieures: { nb: 0, total: 0 }, comptes: [{ compte: '401', calcul: dettes.reduce((s, d) => s + d.montant, 0), fec: 7 }, { compte: '408', calcul: 0, fec: 0 }] });
  const F = (t) => ecrituresFinAnnee({ an: AN, dettes: R([t]), pieces: [P()], biensConnus: [{ id: 'b1', nom: 'Bien Un', type: 'bien' }], comptesPieces: LM.comptes_pieces, piecesReliees: [], biensQuotePart: [] });
  const o = F(T()).od[0]; assert.equal(o.date, D('12-31')); assert.equal(o.pieceDate, D('12-10')); assert.match(o.source, /^dette-/);
  const r = forme([AN_E(), { ...o, origine: 'od', num: 'x' }]); assert.equal(r.dits['date-piece-lue'], 2); assert.equal(r.erreurs['date-piece-non-rangee'], undefined); assert.deepEqual(Object.keys(r.alertes).filter((k) => k.startsWith('date-piece')), []);
  for (const d of [null, `${AN - 1}-12-10`]) assert.deepEqual(F(T({ date: d })).od, [], String(d)); // absente ou autre exercice : refus inchangé
  const faux = F(T({ date: D('02-30') })).od[0]; assert.equal(faux.pieceDate, D('02-30')); // impossible : posée telle quelle
  const f2 = forme([AN_E(), { ...faux, origine: 'od' }]); assert.equal(f2.alertes['date-piece-illisible'], 2); assert.equal(f2.erreurs['date-piece-non-rangee'], 2);
});

test('cas 8, 9 et 10 : carte, conciergerie, gérant, plateforme, autre profil, source inconnue ou faux ami : date-piece-non-rangee', () => {
  const faux = [E(LM.journal_carte.code, D('04-06'), `${B1}|r|2#0`), E('OD', D('05-31'), 'conciergerie|x'), E('OD', D('05-31'), 'gerant|x'), E('OD', D('05-07'), 'plateforme|x'), E('OD', D('05-07'), 'autre-profil|x'), E('OD', D('06-01'), 'zorglub'),
    E('OD', D('12-31'), `dotations-${AN}-C1`), E('OD', D('12-31'), `dotation-${AN - 1}-C1`), E('OD', D('12-31'), 'regulX'), E('OD', D('12-31'), 'regul-401-x'), E(EP, D('03-05'), 'echeance'), E(`${PS}2`, D('12-31'), 'passage-cloture|x'), E('OD', D('12-31'), 'passage-cloture|x')];
  const r = forme([AN_E(), ...faux]); assert.equal(r.erreurs['date-piece-non-rangee'], 2 * faux.length); assert.equal(r.dits['date-piece-interne'], undefined); assert.equal(r.dits['date-piece-echeancier'], undefined);
});

test('cas 11, 12 et 21 : date rangée gardée ; après l\'écriture ou avant l\'exercice = alerte ; sur une pièce interne, la date lue gagne', () => {
  const r = forme([AN_E(), E('OD', D('12-31'), 'x1', { pieceDate: `${AN + 1}-01-15` }), E('OD', D('03-01'), 'x2', { pieceDate: `${AN - 1}-12-20` }), E('OD', D('12-31'), `dotation-${AN}-C1`, { pieceDate: D('12-30') })]);
  assert.equal(r.dits['date-piece-lue'], 6); assert.equal(r.dits['date-piece-interne'], undefined); assert.deepEqual(r.alertes, { 'date-piece-apres-ecriture': 2, 'date-piece-avant-exercice': 2 }); assert.equal(r.erreurs['date-piece-non-rangee'], undefined);
});

test('cas 13 et 19 : date présente illisible = alerte et absente ; null, absente ou vide = absente sans alerte', () => {
  for (const pd of [D('02-30'), `31/12/${AN}`, 20311231, { d: 1 }, `${AN}-1-5`]) {
    const r = forme([AN_E(), E('OD', D('06-01'), 'x', { pieceDate: pd }), E('OD', D('12-31'), `dotation-${AN}-C1`, { pieceDate: pd })]);
    assert.equal(r.alertes['date-piece-illisible'], 4, String(pd)); assert.equal(r.erreurs['date-piece-non-rangee'], 2); assert.equal(r.dits['date-piece-interne'], 2);
  }
  for (const pd of [null, undefined, '']) { const r = forme([AN_E(), E('OD', D('06-01'), 'x', { pieceDate: pd })]); assert.deepEqual(r.alertes, {}); assert.equal(r.erreurs['date-piece-non-rangee'], 2); }
  const cfg = { comptes: { A: '512010' }, journaux: { A: { code: 'BA', lib: 'Banque A' } }, contreparties: { r: '627000' }, attente: '471000', virement_interne: '580000', ouverture: { code: 'AN', lib: 'À-nouveaux' } };
  const j = construireJournal({ an: AN, cfg, banque: [], od: [{ journal: 'OD', date: D('06-01'), piece: 'p', lib: 'x', source: 's', lignes: [L('627000', 5), L('471000', -5)] }], pieces: [], soldes: {} });
  assert.ok(j.ecritures.length, JSON.stringify(j.refusees)); assert.ok(j.ecritures.every((e) => e.pieceDate === null));
  const r = formeFec({ an: AN, journal: j, cfg: cfgFormeLmnp(LM, AN), communs: COMMUNS, fecAvant: [], siren: SIREN }); assert.equal(r.alertes['date-piece-illisible'], undefined); assert.equal(r.erreurs['date-piece-non-rangee'], 2);
});

test('cas 15 : sociétés (config sans liste) : forme identique, même avec les sources des pièces internes', () => {
  const cfg = journalDe(Object.keys(JE.entites || {})[0] || 'FCI') || { journaux: {}, ouverture: LM.ouverture };
  const es = () => [AN_E(), E('OD', D('12-31'), `dotation-${AN}-C1`), E(EP, D('03-05'), 'echeance|x')];
  const r = forme(es(), { cfg }), sans = forme(es(), { cfg: { ...cfgFormeLmnp(LM, AN), natures_pieces: undefined } });
  assert.equal(r.erreurs['date-piece-non-rangee'], 4); assert.equal(sans.erreurs['date-piece-non-rangee'], 4); assert.equal(r.erreurs['natures-pieces-illisibles'], undefined); assert.deepEqual(r.alertes, {});
});

test('cas 16 : libellé du journal PG lu quand la config le porte ; absent : rien ne change', () => {
  const pg = { ...structuredClone(LM), journal_intermediaires: { code: 'PG', lib: 'Plateformes et gérants' } };
  assert.equal(forme([AN_E(), E('PG', D('05-07'), 'plateforme|x')], { cfg: cfgFormeLmnp(pg, AN) }).erreurs['journal-sans-libelle'], undefined);
  const sans = { ...structuredClone(LM) }; delete sans.journal_intermediaires;
  assert.equal(forme([AN_E(), E('PG', D('05-07'), 'plateforme|x')], { cfg: cfgFormeLmnp(sans, AN) }).erreurs['journal-sans-libelle'], 2);
});

test('cas 17 et 18 : erreur de date de pièce = forme-en-erreur, jamais transmissible ; seules les familles datées sortent de l\'erreur', () => {
  const es = () => [AN_E(), E(EP, D('03-05'), 'echeance|x'), E('OD', D('12-31'), `dotation-${AN}-C1`), E('OD', D('12-31'), 'regul-418-b'), E(PS, D('12-31'), 'passage-cloture|x'), E('OD', D('12-31'), 'dette-x', { pieceDate: D('12-10') }), E(LM.journal_carte.code, D('04-06'), 'c'), E('OD', D('05-31'), 'gerant|x')];
  const r = forme(es()), avant = forme(es(), { cfg: { ...cfgFormeLmnp(LM, AN), natures_pieces: undefined } });
  assert.equal(r.statut, 'forme-en-erreur'); assert.equal(r.transmissible, false); assert.equal(r.erreurs['date-piece-non-rangee'], 4);
  assert.equal(avant.erreurs['date-piece-non-rangee'] - r.erreurs['date-piece-non-rangee'], 8); // échéance, dotation, régularisation, passage (la dette, lue, sort dans les deux)
});

test('cas 20 : liste des natures mal formée : ignorée en entier, erreur, jamais une date conventionnelle', () => {
  const base = cfgFormeLmnp(LM, AN);
  for (const l of ['x', [null], [{ nature: 'interne', journal: null, debuts: [''] }], [{ nature: 'autre', journal: null, debuts: ['a'] }], [{ nature: 'interne', journal: '', debuts: ['a'] }], [{ nature: 'interne', journal: null, debuts: [] }], [...base.natures_pieces, { nature: 'interne', journal: 3, debuts: ['a'] }]]) {
    const r = forme([AN_E(), E('OD', D('12-31'), `dotation-${AN}-C1`), E('OD', D('06-01'), 'zorglub')], { cfg: { ...base, natures_pieces: l } });
    assert.equal(r.erreurs['natures-pieces-illisibles'], 1, JSON.stringify(l)); assert.equal(r.erreurs['date-piece-non-rangee'], 4); assert.equal(r.dits['date-piece-interne'], undefined);
  }
});
