// D241 (15/12/2026) : op=registre-ligne : écrire une recette ou corriger une ligne du registre LMNP depuis l'appli
// (session connectée), sans le connecteur Claude. Contrôles purs du corps ; données fictives (année 2031).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const O = await import('../api/_compta_registre_op.js');

test('registre-ligne : action connue et motif obligatoire (10 caractères)', () => {
  assert.ok(O.registreLigneValide({}).erreur);
  assert.ok(O.registreLigneValide({ action: 'effacer', motif: 'motif assez long' }).erreur, 'aucune suppression');
  assert.ok(O.registreLigneValide({ action: 'recette', motif: 'court' }).erreur);
  assert.ok(O.registreLigneValide({ action: 'recette', motif: 'x'.repeat(301) }).erreur);
});

test('registre-ligne : recette → champs D226 seulement, motif ajouté à la remarque (trace)', () => {
  const v = /** @type {any} */ (O.registreLigneValide({ action: 'recette', an: 2031, date: '2031-11', bien: 'Appart A', source: 'Gérant', objet: 'Loyer novembre', montant: 594, compte: 'Oui', remarque: 'relevé du gérant de novembre', motif: 'loyer oublié, relevé lu', pirate: 'x' }));
  assert.equal(v.action, 'recette');
  assert.equal(v.an, 2031);
  assert.equal(v.args.montant, 594);
  assert.equal(v.args.pirate, undefined);
  assert.equal(v.args.motif, 'loyer oublié, relevé lu');
  assert.match(v.args.remarque, /^relevé du gérant de novembre ; écran Compta, motif : loyer oublié/);
});

test('registre-ligne : correction → motif ajouté à la raison ; date hors de l’année refusée', () => {
  const v = /** @type {any} */ (O.registreLigneValide({ action: 'corriger', onglet: 'Charges', date: '2031-07', bien: 'Appart B', objet: 'Ménage juillet', montant: 217, deductible: 217, raison: 'facture F-1 : 7 x 31 = 217', motif: 'montant faux corrigé' }));
  assert.equal(v.action, 'corriger');
  assert.equal(v.an, null);
  assert.equal(v.args.deductible, 217);
  assert.match(v.args.raison, /^facture F-1 : 7 x 31 = 217 ; écran Compta, motif : montant faux corrigé$/);
  assert.ok(O.registreLigneValide({ action: 'corriger', an: 2030, date: '2031-07', motif: 'montant faux corrigé' }).erreur);
  assert.ok(O.registreLigneValide({ action: 'recette', an: 'deux', date: '2031-07', motif: 'montant faux corrigé' }).erreur);
});

test('registre-ligne : route branchée dans home.js, POST et session (guard) exigés', () => {
  const home = fs.readFileSync(new URL('../api/home.js', import.meta.url), 'utf8');
  assert.match(home, /op === 'registre-ligne'\) return \(await import\('\.\/_compta_registre_op\.js'\)\)\.opRegistreLigne/);
  const src = fs.readFileSync(new URL('../api/_compta_registre_op.js', import.meta.url), 'utf8');
  assert.match(src, /if \(!guard\(req, res\)\) return;/);
  assert.match(src, /req\.method !== 'POST'/);
});

test('registre-ligne (relecture D241) : la pièce lue est exigée avant la trace ; action héritée refusée ; refus 423 rendu tel quel', () => {
  const m = 'motif assez long';
  assert.ok(O.registreLigneValide({ action: 'recette', date: '2031-11', motif: m }).erreur, 'recette sans remarque');
  assert.ok(O.registreLigneValide({ action: 'corriger', date: '2031-07', raison: 'x', motif: m }).erreur, 'raison trop courte');
  assert.ok(O.registreLigneValide({ action: 'constructor', motif: m }).erreur);
  assert.ok(O.registreLigneValide({ action: 'toString', motif: m }).erreur);
  const src = fs.readFileSync(new URL('../api/_compta_registre_op.js', import.meta.url), 'utf8');
  assert.match(src, /st === 423\) return send\(res, 423/);
});
