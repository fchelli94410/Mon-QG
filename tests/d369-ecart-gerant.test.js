// D369 (16/12/2026, coordinateur 18 h 12, règle d'expert-comptable) : conciergerie dont le versement reçu diffère du « montant dû »
// de son rapport. Loyer et retenues = rapport (pièce) ; crédits qui nomment la conciergerie (mot entier), libres, dans la fenêtre
// du versement + 5 jours, candidats d'aucun autre versement = versement reçu ; la différence est un « écart gérant ».
// Année et noms fictifs (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { rapprocherLoyers } = await import('../api/_compta_paiements.js');

const credit = (date, euros, libelle, compte = 'COMMUN') => ({ date, montant: euros, sens: 'credit', libelle, compte });
const V = (mois, du, au, centimes) => ({ id: `concz|${mois}`, payeur: 'concz', du, au, centimes });
const RELEVES = {
  versements: [V('2031-02', '2031-03-01', '2031-03-10', 45600), V('2031-03', '2031-04-01', '2031-04-10', 18848)],
  lignes: [
    { payeur: 'concz', bien: 'A', mois: '2031-02', loyer: 66903, retenues: 21303, versement: 'concz|2031-02' },
    { payeur: 'concz', bien: 'A', mois: '2031-03', loyer: 30000, retenues: 11152, versement: 'concz|2031-03' }
  ]
};
const LOYERS = [
  { id: 'A|0', bien: 'A', date: '2031-02', source: 'Concz', objet: 'encaissé février', montant: 66903 },
  { id: 'A|1', bien: 'A', date: '2031-03', source: 'Concz', objet: 'encaissé mars', montant: 30000 }
];
const RET = [
  { id: 'A|r0', bien: 'A', date: '2031-02', fournisseur: 'Concz', justificatif: 'rapport', montant: 21303 },
  { id: 'A|r1', bien: 'A', date: '2031-03', fournisseur: 'Concz', justificatif: 'rapport', montant: 11152 }
];
const run = (credits, ecartGerant = /concz/i) => rapprocherLoyers({ loyers: LOYERS, retenues: RET, credits, retenu: /concz/i, parReleve: /concz/i, ecartGerant, an: 2031, releves: RELEVES });
const FEV = [credit('2031-03-12', 185.02, 'VIR INST DE: SAS CONCZ'), credit('2031-03-12', 284.74, 'VIR INST DE: SAS CONCZ')];
const MARS = credit('2031-04-01', 188.48, 'VIR RECU DE: SAS CONCZ VERSEMENT MAR');

test('BLOQUANT D369 : versement reçu en 2 fois, 2 jours après la fenêtre, différent du rapport → loyer prouvé, écart = reçu − rapport', () => {
  const out = run([...FEV, MARS]);
  const f = out.get('A|0');
  assert.equal(f && f.comment, 'releve');
  assert.equal(f.ecartGerant, 46976 - 45600);
  assert.equal(f.credits.length, 2);
  assert.ok(out.retenuesPrises && out.retenuesPrises.has('A|r0'), 'retenues du rapport déduites');
  const m = out.get('A|1'); // mois juste : inchangé, sans écart
  assert.equal(m && m.comment, 'releve');
  assert.equal(m.ecartGerant, undefined);
});

test('BLOQUANT D369 : payeur hors liste ecartGerant, ou aucun crédit qui le nomme → rien prouvé (inchangé)', () => {
  assert.equal(run([...FEV, MARS], null).get('A|0'), undefined);
  assert.equal(run([...FEV, MARS], /autre/i).get('A|0'), undefined);
  assert.equal(run([credit('2031-03-12', 469.76, 'VIR INST DE: SAS AUTRE'), MARS]).get('A|0'), undefined);
});

test('relecture D369 : crédit hors fenêtre + 5 jours, ou payeur seulement dans un autre mot → rien', () => {
  assert.equal(run([credit('2031-03-16', 469.76, 'VIR DE: SAS CONCZ'), MARS]).get('A|0'), undefined);
  assert.equal(run([credit('2031-03-12', 469.76, 'VIR DE: XCONCZY'), MARS]).get('A|0'), undefined);
});

test('relecture D369 : crédit au centime d\'un autre versement jamais pris pour l\'écart ; crédit candidat de deux versements → rien', () => {
  // le crédit de mars (exact) reste à mars
  const out = run([...FEV, MARS]);
  assert.deepEqual(out.get('A|1').credits.map((c) => c.c), [18848]);
  // fenêtres qui se chevauchent : un crédit qui tombe dans les deux fenêtres ouvertes = rien pour aucun
  const R2 = { versements: [V('2031-02', '2031-03-01', '2031-03-10', 45600), V('2031-03', '2031-03-05', '2031-03-20', 99999)], lignes: RELEVES.lignes.map((l) => ({ ...l })) };
  const o2 = rapprocherLoyers({ loyers: LOYERS, retenues: RET, credits: [credit('2031-03-08', 469.76, 'VIR CONCZ')], retenu: /concz/i, parReleve: /concz/i, ecartGerant: /concz/i, an: 2031, releves: R2 });
  assert.equal(o2.get('A|0'), undefined);
});

test('relecture D369 : écart négatif admis ; écart > 25 % du relevé, crédit sur le compte d\'un autre bien, ou crédit dans la fenêtre d\'un autre versement → rien', () => {
  const neg = run([credit('2031-03-04', 430.00, 'VIR CONCZ'), MARS]).get('A|0');
  assert.equal(neg && neg.ecartGerant, 43000 - 45600);
  assert.equal(run([credit('2031-03-04', 700.00, 'VIR CONCZ'), MARS]).get('A|0'), undefined);
  const o = rapprocherLoyers({ loyers: LOYERS, retenues: RET, credits: [credit('2031-03-04', 469.76, 'VIR CONCZ', 'CPT-B'), MARS], retenu: /concz/i, parReleve: /concz/i, ecartGerant: /concz/i, an: 2031, releves: RELEVES, biensDe: (c) => (c === 'CPT-B' ? ['B'] : null) });
  assert.equal(o.get('A|0'), undefined);
  const R3 = { versements: [V('2031-02', '2031-03-01', '2031-03-10', 45600), V('2031-03', '2031-03-11', '2031-03-20', 18848)], lignes: RELEVES.lignes.map((l) => ({ ...l })) };
  const o3 = rapprocherLoyers({ loyers: LOYERS, retenues: RET, credits: [credit('2031-03-12', 469.76, 'VIR CONCZ'), credit('2031-03-13', 188.48, 'VIR CONCZ')], retenu: /concz/i, parReleve: /concz/i, ecartGerant: /concz/i, an: 2031, releves: R3 });
  assert.equal(o3.get('A|0'), undefined);
});
