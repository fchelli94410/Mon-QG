// Lot FCI-71g (étape 71, 24/12/2026) : date de lettrage du FEC définitif = date d'écriture la plus tardive du groupe soldé
// (compte|tiers|code), calculée sur les seules lignes écrites ; groupe non soldé : code et date vides. Brouillard inchangé.
// Un test par cas et par panne de docs/lancements/LOT-FCI-71g.json. Données inventées (comptes, tiers, montants, dates).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { genererFEC, parseFEC } from '../api/_fec.js';
import { datesLettrage, ecrituresVersFec } from '../compta/faits/journal.js';
import { controleConformiteFEC } from '../api/_fec_conformite.js';

const AN = 2030;
const ec = (num, date, lignes) => ({ journal: 'OD', num, date, piece: num, lib: 'L', lignes }); // inventé
const vte = (num, date, ttc, code, aux = 'C1') => ec(num, date, [{ compte: '411000', aux, auxLib: 'Client', debit: ttc, credit: 0, lettrage: code }, { compte: '706000', debit: 0, credit: ttc }]);
const enc = (num, date, m, code, aux = 'C1') => ec(num, date, [{ compte: '512000', debit: m, credit: 0 }, { compte: '411000', aux, auxLib: 'Client', debit: 0, credit: m, lettrage: code }]);
const cols = (texte) => texte.split('\n').filter(Boolean).slice(1).map((l) => l.split('\t')).filter((c) => c[4] === '411000').map((c) => [c[2], c[13], c[14]]);

test('cas 1 : facture soldée par un ou deux encaissements : DateLet = date la plus tardive du groupe, sur chaque ligne', () => {
  const { texte, erreurs } = genererFEC([vte('V1', `${AN}-03-31`, 1200, 'F1'), enc('B1', `${AN}-04-10`, 700, 'F1'), enc('B2', `${AN}-05-02`, 500, 'F1')], { an: AN });
  assert.deepEqual(erreurs, []);
  assert.deepEqual(cols(texte), [['V1', 'F1', `${AN}0502`], ['B1', 'F1', `${AN}0502`], ['B2', 'F1', `${AN}0502`]]);
});

test('cas 2 : groupe non soldé : code et date vides dans le FEC définitif', () => {
  const { texte } = genererFEC([vte('V1', `${AN}-03-31`, 1200, 'F1'), enc('B1', `${AN}-04-10`, 700, 'F1')], { an: AN });
  assert.deepEqual(cols(texte), [['V1', '', ''], ['B1', '', '']]);
});

test('cas 3 : encaissement daté avant la facture : DateLet = date de la facture', () => {
  const { texte } = genererFEC([enc('B1', `${AN}-02-01`, 1200, 'F1'), vte('V1', `${AN}-03-31`, 1200, 'F1')], { an: AN });
  assert.deepEqual(cols(texte).map((x) => x[2]), [`${AN}0331`, `${AN}0331`]);
});

test('cas 4 et cas « deux tiers » : même code sur deux tiers ou deux comptes = groupes distincts ; seul le soldé garde code et date ; conformité OK', () => {
  const es = [vte('V1', `${AN}-03-31`, 1200, 'F1', 'C1'), enc('B1', `${AN}-04-10`, 1200, 'F1', 'C1'), vte('V2', `${AN}-03-31`, 900, 'F1', 'C2')];
  const { texte } = genererFEC(es, { an: AN });
  assert.deepEqual(cols(texte), [['V1', 'F1', `${AN}0410`], ['B1', 'F1', `${AN}0410`], ['V2', '', '']]);
  const c = controleConformiteFEC(texte, { an: AN });
  assert.equal(c.controles.find((x) => x.id === 'lettrage').ok, true);
  assert.deepEqual(parseFEC(texte).erreurs || [], []);
});

test('cas 5 : sans code de lettrage (location meublée) : sortie identique à l\'ancienne écriture', () => {
  const es = [ec('A1', `${AN}-01-05`, [{ compte: '606000', debit: 10, credit: 0 }, { compte: '512000', debit: 0, credit: 10 }])]; // inventé
  const { texte } = genererFEC(es, { an: AN });
  assert.equal(texte, ['JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise',
    `OD\tOD\tA1\t${AN}0105\t606000\t\t\t\tA1\t${AN}0105\tL\t0,10\t0,00\t\t\t${AN}0105\t\t`, `OD\tOD\tA1\t${AN}0105\t512000\t\t\t\tA1\t${AN}0105\tL\t0,00\t0,10\t\t\t${AN}0105\t\t`].join('\n') + '\n');
});

test('cas 6 et « à cheval sur deux exercices » : écriture hors exercice non écrite : groupe rejugé sans elle, vidé', () => {
  const { texte, erreurs } = genererFEC([vte('V1', `${AN}-12-20`, 1200, 'F1'), enc('B1', `${AN + 1}-01-10`, 1200, 'F1')], { an: AN });
  assert.equal(erreurs.length, 1);
  assert.deepEqual(cols(texte), [['V1', '', '']]);
});

test('cas 7 : brouillard inchangé : aucune date de lettrage écrite', () => {
  const { texte } = genererFEC([vte('V1', `${AN}-03-31`, 1200, 'F1'), enc('B1', `${AN}-04-10`, 1200, 'F1')], { an: AN, brouillard: true });
  assert.deepEqual(cols(texte).map((x) => x[2]), ['', '']);
});

test('cas « même date » : DateLet = cette date', () => {
  const { texte } = genererFEC([vte('V1', `${AN}-03-31`, 1200, 'F1'), enc('B1', `${AN}-03-31`, 1200, 'F1')], { an: AN });
  assert.deepEqual(cols(texte).map((x) => x[2]), [`${AN}0331`, `${AN}0331`]);
});

test('cas « ligne à zéro » : une seule ligne non nulle : non soldé, vidé', () => {
  const z = ec('Z1', `${AN}-03-31`, [{ compte: '411000', aux: 'C1', debit: 0, credit: 0, lettrage: 'F1' }, { compte: '706000', debit: 0, credit: 0 }]);
  const { texte } = genererFEC([z, vte('V1', `${AN}-03-31`, 0, 'F1')], { an: AN });
  assert.ok(cols(texte).every((x) => x[1] === '' && x[2] === ''));
});

test('cas « compte illisible » : ligne sautée par genererFEC, groupe jugé sur les lignes écrites', () => {
  const b = ec('B1', `${AN}-04-10`, [{ compte: '512000', debit: 1200, credit: 0 }, { compte: 'X', aux: 'C1', debit: 0, credit: 1200, lettrage: 'F1' }]);
  const { texte } = genererFEC([vte('V1', `${AN}-03-31`, 1200, 'F1'), b], { an: AN });
  assert.deepEqual(cols(texte), [['V1', '', '']]);
});

test('cas « appelants » : FEC de contrôle (ecrituresVersFec) pose la date ; datesLettrage réexportée par journal.js', () => {
  const es = [vte('V1', `${AN}-03-31`, 1200, 'F1'), enc('B1', `${AN}-04-10`, 1200, 'F1')];
  assert.deepEqual(cols(ecrituresVersFec(es, { an: AN }).texte).map((x) => x[2]), [`${AN}0410`, `${AN}0410`]);
  const d = datesLettrage(es.flatMap((e) => e.lignes.map((l) => ({ ...l, date: e.date }))));
  assert.equal(d.get('411000|C1|F1'), `${AN}-04-10`);
});
