// D355 (16/12/2026, suite de D344) : une recette du registre comptée (Oui) avec sa part hors location (lignes « Non » du même bien,
// même source, même date) est prouvée en trésorerie par UN crédit lu = leur somme au centime, à 3 jours près, dont le libellé nomme
// la source, et seul possible. Jamais la part « Non » comptée ; jamais un crédit d'un autre montant. Année et noms fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { rapprocherLoyers } = await import('../api/_compta_paiements.js');

const cre = (montant, libelle, date = '2031-05-22') => ({ date, montant, sens: 'credit', libelle, compte: 'Banque X' });
const oui = { id: 'r', bien: 'B', date: '2031-05-22', source: 'Assureur Z', objet: 'Indemnité, part location', montant: 43950 };
const non = { bien: 'B', date: '2031-05-22', source: 'Assureur Z', objet: 'Indemnité, part perso', montant: 24614 };

test('BLOQUANT D355 : part location + part perso = un crédit qui nomme la source → recette prouvée', () => {
  const r = rapprocherLoyers({ loyers: [oui], persos: [non], credits: [cre(685.64, 'VIR INST DE ASSUREUR Z SA', '2031-05-23')], an: 2031 }).get('r');
  assert.ok(r); assert.equal(r.comment, 'credit'); assert.equal(r.credits.length, 1);
});

test('BLOQUANT D355 : sans part perso, autre montant, autre date, autre source, source absente du libellé, ou 2 crédits = rien', () => {
  const run = (o) => rapprocherLoyers({ loyers: [oui], persos: [non], credits: [cre(685.64, 'VIR INST DE ASSUREUR Z SA')], an: 2031, ...o }).get('r');
  assert.equal(run({ persos: [] }), undefined);
  assert.equal(run({ credits: [cre(685.65, 'VIR ASSUREUR Z')] }), undefined);
  assert.equal(run({ credits: [cre(685.64, 'VIR ASSUREUR Z', '2031-05-27')] }), undefined, 'plus de 3 jours');
  assert.equal(run({ persos: [{ ...non, date: '2031-05-21' }] }), undefined, 'part perso d\'une autre date');
  assert.equal(run({ persos: [{ ...non, source: 'Autre' }] }), undefined, 'autre source');
  assert.equal(run({ credits: [cre(685.64, 'VIR INST DE MONSIEUR Y')] }), undefined, 'source non nommée');
  assert.equal(run({ credits: [cre(685.64, 'VIR ASSUREUR Z A'), cre(685.64, 'VIR ASSUREUR Z B', '2031-05-21')] }), undefined, 'deux crédits possibles');
  assert.equal(run({ persos: [{ ...non, bien: 'C' }] }), undefined, 'autre bien');
});

test('BLOQUANT D355 : source de 3 lettres en mot entier (pas dans un autre mot)', () => {
  const o = { ...oui, source: 'Zyx' }, n = { ...non, source: 'Zyx' };
  assert.equal(rapprocherLoyers({ loyers: [o], persos: [n], credits: [cre(685.64, 'VIR INST DE ZYX FRANCE')], an: 2031 }).get('r').comment, 'credit');
  assert.equal(rapprocherLoyers({ loyers: [o], persos: [n], credits: [cre(685.64, 'VIR INST DE ZYXO FRANCE')], an: 2031 }).get('r'), undefined);
});

test('BLOQUANT D355 : recette dont la référence (n° de sinistre) est dans le libellé du crédit, même montant, source nommée → prouvée', () => {
  const r = { id: 'r', bien: 'C', date: '2031-05-28', source: 'Zyx', objet: 'Indemnité sinistre 19114957573', montant: 32998 };
  const ok = (c) => rapprocherLoyers({ loyers: [r], credits: [c], an: 2031 }).get('r');
  assert.equal(ok(cre(329.98, 'VIREMENT ZYX FRANCE / 0000019114957573', '2031-05-28')).comment, 'credit');
  assert.equal(ok(cre(329.98, 'VIREMENT ZYX FRANCE / 0000019114957574', '2031-05-28')), undefined, 'autre référence');
  assert.equal(ok(cre(329.97, 'VIREMENT ZYX FRANCE / 19114957573', '2031-05-28')), undefined, 'autre montant');
  assert.equal(ok(cre(329.98, 'VIREMENT W / 19114957573', '2031-05-28')), undefined, 'source absente');
  assert.equal(rapprocherLoyers({ loyers: [{ ...r, objet: 'Indemnité sinistre' }], credits: [cre(329.98, 'VIREMENT ZYX 19114957573')], an: 2031 }).get('r'), undefined, 'pas de référence au registre');
});
