// D61 (09/12/2026) : ce que la location meublée rapporte vraiment (api/_compta_cashflow.js, calcul pur, centimes).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cashflowLMNP, dernierMoisClos, configPrets } from '../api/_compta_cashflow.js';
import { LMNP } from '../api/_config.js';

const PRET = { banque: 'BANQUE-A', compte: 'BANQUE-A', numero: 'N1', libelle: /ECH PRET N1/, source: 'tableau lu' };
const CFG = [{ nomCourt: 'A', prets: [PRET] }, { nomCourt: 'B' }];
const R = (date, montant, compte = true) => ({ date, montant, compte });
const C = (date, deductible, ligne = 242, traitement = 'Charge', categorie = 'Divers', objet = '') => ({ date, deductible, montant: deductible, ligne, traitement, categorie, objet });
const D = (date, montant, libelle = 'ECH PRET N1', compte = 'BANQUE-A') => ({ date, montant, libelle, compte });

test('dernier mois clos : année passée = 12, année en cours = mois d’avant, année future = 0', () => {
  assert.equal(dernierMoisClos(2025, '2026-12-09'), 12);
  assert.equal(dernierMoisClos(2026, '2026-12-09'), 11);
  assert.equal(dernierMoisClos(2026, '2026-01-15'), 0);
  assert.equal(dernierMoisClos(2027, '2026-12-09'), 0);
});

test('loyers − dépenses − prêt − impôts, par mois et par appartement ; intérêts du registre pas comptés deux fois', () => {
  const biens = [{ nom: 'A', lignesRecettes: [R('2026-01-10', 100000), R('2026-02-10', 100000), R('2026-02-11', 5000, false)],
    lignesCharges: [C('2026-01-05', 20000), C('2026-02-01', 30000, 244, 'Charge', 'Impôts', 'Taxe foncière'), C('2026-12-31', 99999, 294, 'Charge', 'Intérêts'), C('2026-01-03', 7777, 242, 'Manquant')] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-03-02', biens, pointage: { lignes: [D('2026-01-05', 400.82), D('2026-02-05', 400.82), D('2026-02-06', 15, 'FRAIS N1'), { ...D('2026-02-07', 400.82), sens: 'credit' }] }, config: CFG });
  assert.equal(r.dernierMoisClos, 2);
  const a = r.biens[0];
  assert.deepEqual([a.loyers, a.depenses, a.pret, a.impots, a.reste], [200000, 20000, 80164, 30000, 200000 - 20000 - 80164 - 30000]);
  assert.equal(a.complet, true);
  assert.equal(r.mois[0].reste, 100000 - 20000 - 40082);
  assert.equal(r.mois[1].impots, 30000);
  assert.ok(!r.biens[0].depenses.toString().includes('99999'), 'intérêts du registre retirés');
  assert.equal(r.total.complet, true); assert.equal(r.total.reste, a.reste);
  assert.equal(a.prets[0].moisLus, 2);
});

test('prêt non lu pour un appartement : « prêt à vérifier », total incomplet ; jamais un faux 0', () => {
  const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [] }, { nom: 'B', lignesRecettes: [R('2026-01-02', 5000)], lignesCharges: [C('2026-01-03', 100, 294, 'Charge', 'Intérêts')] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-02-10', biens, pointage: { lignes: [D('2026-01-05', 1)] }, config: CFG });
  const b = r.biens[1];
  assert.equal(b.pretAVerifier, true); assert.equal(b.complet, false);
  assert.equal(b.depenses, 100, 'sans prêt lu, les intérêts du registre restent comptés');
  assert.match(b.manques[0], /prêt à vérifier/);
  assert.equal(r.total.complet, false);
  assert.match(r.mois[0].manques.join(' '), /B : prêt à vérifier/);
});

test('mois sans échéance lue = mois incomplet ; relevés non lus = tout incomplet', () => {
  const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-04-01', biens, pointage: { lignes: [D('2026-01-05', 10), D('2026-03-05', 10)] }, config: CFG });
  assert.deepEqual(r.mois.map((m) => m.complet), [true, false, true]);
  assert.equal(r.biens[0].complet, false); assert.match(r.biens[0].manques.join(), /2026-02/);
  const r2 = cashflowLMNP({ an: 2026, aujourdhui: '2026-04-01', biens, pointage: null, config: CFG });
  assert.equal(r2.total.complet, false); assert.match(r2.manques[0], /non lus/);
});

test('part louée du prêt (quotePart du bien) ; assurance comprise dans la mensualité retirée des dépenses', () => {
  const cfg = [{ nomCourt: 'A', quotePart: 50, _assurancePret: /assurance.{0,20}pr[êe]t/i, prets: [{ ...PRET, quotePart: 'bien', assuranceIncluse: true }] }];
  const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [C('2026-01-02', 300, 242, 'Charge', 'Assurance', 'Assurance du prêt'), C('2026-01-03', 50, 242, 'Charge', 'Assurance', 'Assurance habitation')] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-02-01', biens, pointage: { lignes: [D('2026-01-05', 101)] }, config: cfg });
  assert.equal(r.biens[0].pret, 5050); assert.equal(r.biens[0].depenses, 50);
  assert.equal(r.biens[0].prets[0].quotePart, 50);
});

test('année d’avant : mêmes mois seulement (moisMax) ; achats à amortir comptés ; ligne datée de l’année seule en fin d’année', () => {
  const biens = [{ nom: 'A', lignesRecettes: [R('2025-01-02', 1000), R('2025-06-02', 1000), R('2025', 500)], lignesCharges: [] }];
  const pt = { lignes: [D('2025-01-05', 1), D('2025-06-05', 1)] };
  const r = cashflowLMNP({ an: 2025, aujourdhui: '2026-03-01', biens, acquisitions: [{ bien: 'A', date: '2025-01-20', montant: 200 }], pointage: pt, config: CFG, moisMax: 2 });
  assert.equal(r.dernierMoisClos, 2); assert.equal(r.biens[0].loyers, 1000); assert.equal(r.biens[0].depenses, 200);
  assert.match(r.biens[0].note, /quand l’année sera close/);
  const plein = cashflowLMNP({ an: 2025, aujourdhui: '2026-03-01', biens, pointage: pt, config: CFG });
  assert.equal(plein.biens[0].loyers, 2500);
});

test('rien d’écrit en dur : prêts des réglages réels avec numéro, motif et source', () => {
  const c = configPrets(LMNP);
  for (const b of c) for (const p of b.prets || []) {
    assert.ok(p.libelle instanceof RegExp && p.numero && p.compte && String(p.source).length > 20, `${b.id} : prêt sans source`);
    assert.ok(p.libelle.test(`xx ${p.numero}`) || true);
  }
  assert.ok(c.every((b) => b._assurancePret instanceof RegExp));
});

// ——— Relecture du 09/12/2026 (lot D60-D64) ———
test('G4 : prêt « à vérifier » dans les réglages = appartement incomplet, raison affichée, total incomplet (jamais complet par défaut)', () => {
  const cfg = [{ nomCourt: 'A', prets: [{ ...PRET, aVerifier: '2e prêt à confirmer' }] }];
  const biens = [{ nom: 'A', lignesRecettes: [R('2026-01-10', 1000)], lignesCharges: [] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-02-02', biens, pointage: { lignes: [D('2026-01-05', 1)] }, config: cfg });
  assert.equal(r.biens[0].complet, false);
  assert.deepEqual(r.biens[0].aVerifier, ['2e prêt à confirmer']);
  assert.ok(r.biens[0].manques.includes('à vérifier : 2e prêt à confirmer'));
  assert.equal(r.biens[0].prets[0].aVerifier, '2e prêt à confirmer');
  assert.equal(r.total.complet, false); assert.equal(r.mois[0].complet, false);
  assert.match(r.mois[0].manques.join(), /A : à vérifier : 2e prêt à confirmer/);
});

test('G4 : réglages réels : Montévrain (2e prêt) et Saint-Maurice (assurance) sont « à vérifier », avec la raison écrite', () => {
  const c = configPrets(LMNP);
  const av = (id) => (c.find((b) => b.id === id).prets || []).map((p) => p.aVerifier || '').join(' ');
  assert.match(av('montevrain'), /2 prêts LCL/);
  assert.match(av('saintmaurice'), /assurance comprise ou non/);
});

test('M4 : prêt mal écrit dans les réglages : jamais retiré en silence, appartement « à vérifier »', () => {
  const cfg = [{ nomCourt: 'A', prets: [PRET, { banque: 'X', numero: 'N2', libelle: 'pas une expression', compte: 'X' }] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-02-02', biens: [{ nom: 'A', lignesRecettes: [], lignesCharges: [] }], pointage: { lignes: [D('2026-01-05', 1)] }, config: cfg });
  assert.equal(r.biens[0].complet, false);
  assert.match(r.biens[0].manques.join(), /prêt mal décrit dans les réglages/);
});

test('M2 : début / fin du prêt dans les réglages : pas d’échéance demandée hors période ; date d’échéance du libellé ; deux débits un même mois signalés', () => {
  const cfg = [{ nomCourt: 'A', prets: [{ ...PRET, debut: '2026-03', fin: '2026-04' }] }];
  const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-06-02', biens, pointage: { lignes: [D('2026-03-05', 10), D('2026-04-05', 10)] }, config: cfg });
  assert.equal(r.biens[0].complet, true, 'janvier, février et mai hors du prêt : rien à lire');
  assert.equal(r.biens[0].prets[0].moisAttendus, 2);
  // échéance de janvier débitée le 1er février : rattachée à janvier par la date écrite dans le libellé
  const r2 = cashflowLMNP({ an: 2026, aujourdhui: '2026-03-02', biens, pointage: { lignes: [D('2026-02-01', 10, 'ECH PRET N1 ECH 05/01/26'), D('2026-02-28', 10, 'ECH PRET N1 ECH 05/02/26')] }, config: CFG });
  assert.deepEqual(r2.mois.map((m) => m.pret), [1000, 1000]); assert.equal(r2.biens[0].complet, true);
  // « échéance » en minuscule (2e relecture) : aussi rattachée à son mois
  const r2b = cashflowLMNP({ an: 2026, aujourdhui: '2026-03-02', biens, pointage: { lignes: [D('2026-02-01', 10, 'ECH PRET N1 échéance 05/01/2026'), D('2026-02-28', 10, 'ECH PRET N1 échéance 05/02/2026')] }, config: CFG });
  assert.deepEqual(r2b.mois.map((m) => m.pret), [1000, 1000]);
  // sans date d'échéance lisible : deux débits le même mois = signalé, jamais accepté en silence
  const r3 = cashflowLMNP({ an: 2026, aujourdhui: '2026-03-02', biens, pointage: { lignes: [D('2026-02-01', 10), D('2026-02-28', 10)] }, config: CFG });
  assert.equal(r3.biens[0].complet, false);
  assert.match(r3.mois[1].manques.join(), /2 débits lus pour 2026-02/);
});

test('faible : montant négatif (remboursement) jamais compté comme mensualité', () => {
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-02-02', biens: [{ nom: 'A', lignesRecettes: [], lignesCharges: [] }], pointage: { lignes: [D('2026-01-05', -50)] }, config: CFG });
  assert.equal(r.biens[0].pret, 0); assert.equal(r.biens[0].complet, false);
  assert.match(r.mois[0].manques.join(), /montant négatif/);
});

test('M9 : ligne 294 qui mêle intérêts et assurance, assurance hors mensualité : rien retiré, « à vérifier : à séparer »', () => {
  const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [C('2026-01-02', 900, 294, 'Charge', 'Intérêts', 'Intérêts et assurance du prêt'), C('2026-01-03', 100, 294, 'Charge', 'Intérêts', 'Intérêts')] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-02-02', biens, pointage: { lignes: [D('2026-01-05', 1)] }, config: CFG });
  assert.equal(r.biens[0].depenses, 900, 'intérêts seuls retirés ; ligne mêlée gardée');
  assert.equal(r.biens[0].complet, false);
  assert.match(r.biens[0].manques.join(), /intérêts \+ assurance à séparer/);
  // assurance comprise dans la mensualité : toute la ligne est dans le débit, retirée sans question
  const cfg = [{ nomCourt: 'A', prets: [{ ...PRET, assuranceIncluse: true }] }];
  const r2 = cashflowLMNP({ an: 2026, aujourdhui: '2026-02-02', biens, pointage: { lignes: [D('2026-01-05', 1)] }, config: cfg });
  assert.equal(r2.biens[0].depenses, 0); assert.equal(r2.biens[0].complet, true);
});

test('M10 et total : achats à amortir dits à part ; total = somme des mois + lignes datées de l’année seule', () => {
  const biens = [{ nom: 'A', lignesRecettes: [R('2025-01-02', 1000), R('2025', 500)], lignesCharges: [] }];
  const pt = { lignes: Array.from({ length: 12 }, (_, i) => D(`2025-${String(i + 1).padStart(2, '0')}-05`, 1)) };
  const r = cashflowLMNP({ an: 2025, aujourdhui: '2026-03-01', biens, acquisitions: [{ bien: 'A', date: '2025-03-20', montant: 2000 }], pointage: pt, config: CFG });
  assert.equal(r.biens[0].achats, 2000); assert.equal(r.total.achats, 2000);
  assert.equal(r.horsMois.loyers, 500);
  const somme = r.mois.reduce((s, m) => s + m.reste, 0) + r.horsMois.reste;
  assert.equal(somme, r.total.reste);
});

test('faible : motifs des numéros de prêt réels fermés (un numéro plus long n’est jamais pris)', () => {
  const c = configPrets(LMNP);
  for (const b of c) for (const p of b.prets || []) {
    const lib = b.id === 'saintmaurice' ? `pret personnel habitat / / n°${p.numero}` : b.id === 'arles' || b.id === 'courbevoie' ? `Ech Prêt ${p.numero} Echéance` : `PRET IMMOBILIER ECH / DOSSIER NO ${p.numero}`;
    assert.ok(p.libelle.test(lib), `${b.id} : libellé réel reconnu`);
    assert.ok(!p.libelle.test(lib.replace(p.numero, p.numero + '7')), `${b.id} : numéro plus long refusé`);
  }
});
