// D343 (coordinateur 16/12 4 h 51 : « point 46 (blocs) ») : l'état récapitulatif du gérant rangé sous le nom « CRG recap <gérant>
// <compte> » (à côté du CRG du compte) est lu comme les autres comptes-rendus : sans lui, le mois dont le virement ne tombe pas sur
// la somme des CRG lus (Montévrain janvier, août, octobre 2026) restait sans preuve. Comptes et montants fictifs (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { lireCompteRenduGerance } = await import('../api/_compta_releve_gerance.js');

const g = JSON.parse(readFileSync(new URL('../config/lmnp.json', import.meta.url), 'utf8')).nuits.versements.gerance;
const re = new RegExp(g.re, 'i');
const nom = g.payeur.charAt(0).toUpperCase() + g.payeur.slice(1);

test('BLOQUANT D343 : « AAAA-MM - X Studio CRG recap <gérant> 00001.pdf » est lu comme un compte-rendu ; le CRG du compte aussi ; un autre papier non', () => {
  assert.ok(re.test(`2031-08 - X Studio CRG recap ${nom} 00001.pdf`));
  assert.ok(re.test(`2031-08 - X Studio CRG ${nom} 00001.pdf`));
  assert.ok(!re.test(`2031-08 - X Studio recap ${nom} 00001.pdf`));
  assert.ok(!re.test(`2031-08 - X Studio CRG recap ${nom} 00001.docx`));
});

test('BLOQUANT D343 : état récapitulatif seul : virement = Σ des comptes au centime, date « Fait le » lue', () => {
  const t = `001 00001 Fait le : 25/08/2031\nCOMPTE-RENDU DE GERANCE\nEtat récapitulatif de vos comptes\n00001 1 rue Fictive 629.81 €\n00002 1 rue Fictive 0.00 €\n00003 1 rue Fictive 840.12 €\nFolio 1 Soit à vous devoir la somme de\nRèglement par virement de\n1 469.93 €`;
  const r = lireCompteRenduGerance(t, 'recap.pdf');
  assert.deepEqual(r.erreurs, []);
  assert.equal(r.faitLe, '2031-08-25');
  assert.equal(r.versement.centimes, 146993);
  assert.equal(r.comptes.length, 3);
});

test('BLOQUANT D343 relecture : récapitulatif seul avec un compte au débit : sens lu sur le CRG de ce compte dans un autre fichier ; CRG absent ou différent → rien', async () => {
  const { normaliserReleves } = await import('../api/_compta_releves.js');
  const t = `001 00001 Fait le : 15/10/2031\nCOMPTE-RENDU DE GERANCE\nEtat récapitulatif de vos comptes\n00001 1 rue Fictive 483.32 €\n00002 1 rue Fictive 25.94 €\n00003 1 rue Fictive 482.81 €\nFolio 1 Soit à vous devoir la somme de\nRèglement par virement de\n940.19 €`;
  const rc = lireCompteRenduGerance(t, 'recap.pdf');
  assert.deepEqual(rc.erreurs, [], 'récapitulatif seul : pas d’erreur, sens à lire ailleurs');
  assert.equal(rc.signeInconnu, true);
  const crg = (compte, verse) => ({ fichier: `crg ${compte}`, mois: '2031-10', lots: [{ compte, loyer: Math.max(verse, 0) + 1000, retenues: 1000 - Math.min(verse, 0), autres: [], verse }], comptes: [], erreurs: [] });
  const B = [{ id: 'g', nom: 'G' }], R = { versements: { gerance: { type: 'gerance', payeur: 'agencez', comptes: { g: ['00001'] } } } };
  const ok = normaliserReleves({ biens: B, regles: R, gerance: [crg('00001', 48332), crg('00002', -2594), crg('00003', 48281), rc] });
  assert.ok(ok.versements.some((v) => v.centimes === 94019 && v.du === '2031-10-13'), 'récapitulatif pris avec le sens lu sur les CRG');
  // D363 : CRG d'un compte hors LMNP manquant : son sens est le seul qui fait le virement lu (même papier) → pris
  const horsLmnp = normaliserReleves({ biens: B, regles: R, gerance: [crg('00001', 48332), crg('00003', 48281), rc] });
  assert.ok(horsLmnp.versements.some((v) => v.centimes === 94019 && v.du === '2031-10-13'), 'compte hors LMNP sans CRG : sens unique qui fait le virement');
  // CRG du compte du bien suivi manquant : rien
  const manque = normaliserReleves({ biens: B, regles: R, gerance: [crg('00002', -2594), crg('00003', 48281), rc] });
  assert.ok(!manque.versements.some((v) => v.du === '2031-10-13'), 'CRG du compte du bien manquant : récapitulatif inutilisable');
  assert.ok(manque.erreurs.some((e) => /somme des comptes/.test(e)));
  // relecture D363 : CRG hors LMNP présent mais de montant différent : jamais remplacé par la somme
  const contredit = normaliserReleves({ biens: B, regles: R, gerance: [crg('00001', 48332), crg('00002', -2500), crg('00003', 48281), rc] });
  assert.ok(!contredit.versements.some((v) => v.centimes === 94019), 'CRG lu qui contredit : rien');
  // deux comptes hors LMNP sans CRG, deux sens possibles (même montant) : rien
  const t2 = `001 00001 Fait le : 15/10/2031\nCOMPTE-RENDU DE GERANCE\nEtat récapitulatif de vos comptes\n00001 1 rue Fictive 483.32 €\n00002 1 rue Fictive 25.94 €\n00003 1 rue Fictive 25.94 €\nFolio 1 Soit à vous devoir la somme de\nRèglement par virement de\n483.32 €`;
  const deux = normaliserReleves({ biens: B, regles: R, gerance: [crg('00001', 48332), lireCompteRenduGerance(t2, 'recap2.pdf')] });
  assert.ok(!deux.versements.some((v) => v.centimes === 48332 && v.du === '2031-10-13'), 'deux sens possibles : rien');
  const faux = normaliserReleves({ biens: B, regles: R, gerance: [crg('00001', 48332), crg('00002', 2594), crg('00003', 48281), rc] });
  assert.ok(!faux.versements.some((v) => v.centimes === 94019), 'compte lu au crédit : la somme ne tombe pas, rien');
});
