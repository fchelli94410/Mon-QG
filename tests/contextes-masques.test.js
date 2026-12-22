// Lot contextes-masques (22/12/2026, point C17) : la lecture d'une pièce ne recopie plus un mot de passe ou un code d'accès dans la
// base. Un test par cas de docs/lancements/LOT-contextes-masques.json ; toutes les valeurs sont inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { montantsDuTexte, contextesDuTexte } from '../api/_verite.js';
import { masquerAcces, masquerSurPlace, masquerTexte, reduirePoints } from '../api/_secret.js';
import { ligneScan } from '../api/_scans.js';
import { lignesMasquees } from '../api/_compta_scans.js';

const CODE = 'ABRICOTIERVE', VALEUR = 'Tournesolbz'; // inventés
const sans = (v, ...secrets) => { const t = JSON.stringify(v); for (const s of secrets) for (let i = 0; i + 5 <= s.length; i++) assert.ok(!t.includes(s.slice(i, i + 5)), `morceau de secret gardé : ${t}`); };

test('relevé : code et mot de passe collés sous un montant seul sur sa ligne', () => {
  const r = contextesDuTexte(`Solde\n123,45\nVos identifiants internet : Code d'accès : ${CODE}Mot de passe : ${VALEUR}\nSuite`);
  sans(r, CODE, VALEUR);
  assert.equal(r.find((x) => x.c === 12345).dessus, 'Solde');
  assert.match(r.find((x) => x.c === 12345).suite, /^Vos identifiants internet : Code d'accès : ••••/);
});
test('libellé hors de la fenêtre gardée : la valeur est cachée quand même', () => {
  const t = `Vos identifiants, à garder : Mot de passe : ${VALEUR} ${'x'.repeat(190)} 12,34`;
  sans(contextesDuTexte(t), VALEUR);
  sans(contextesDuTexte(`12,34\n${'y'.repeat(58)} Mot de passe : ${VALEUR}`), VALEUR); // coupé à 80 signes au milieu de la valeur
});
test('secret avant le montant ou sur la ligne du dessus', () => {
  sans(contextesDuTexte(`Code d'accès : ${CODE} Mot de passe : ${VALEUR} Total 12,34 €`), CODE, VALEUR);
  sans(contextesDuTexte(`Mot de passe : ${VALEUR}\n12,34`), VALEUR);
  assert.ok(montantsDuTexte(`Mot de passe : ${VALEUR} Total 12,34 €`).includes(1234), 'un montant avec centimes ou € reste lu');
});
test('valeur à la ligne qui suit son libellé', () => {
  sans(contextesDuTexte(`Code d'accès :\n${CODE}\nMot de passe :\n${VALEUR}\n12,34\nFin`), VALEUR);
});
test('pièce sans secret : contextes identiques', () => {
  assert.deepEqual(contextesDuTexte('Montant HT   100,00 €\nTVA 20 %   20,00 €\nTotal\n120,00\nréférence'), [
    { c: 10000, avant: 'Montant HT ', suite: 'TVA 20 % 20,00 € Total 120,00 référence' }, { c: 2000, avant: 'TVA ', faible: 'pourcent' },
    { c: 2000, avant: 'TVA 20 % ' }, { c: 12000, avant: '', dessus: 'Total', suite: 'référence' }]);
});
test('mot de passe en chiffres : ni montant, ni contexte', () => {
  const t = 'Mot de passe : 482913\nTotal 12,34 €';
  assert.deepEqual(montantsDuTexte(t), [1234]);
  assert.deepEqual(contextesDuTexte(t).map((x) => x.c), [1234]);
  sans(contextesDuTexte(t), '482913');
});
test('mot de passe en chiffres : toutes les formes de libellé', () => {
  for (const l of ['PIN : ', 'Code confidentiel : ', 'Code wifi : ', 'Code de la porte : ', 'Mot de passe Free : ', 'Mot de passe est ', 'MOT DE PASSE (portail) : ', 'Mot de passe : ', "Code d'accès : ", 'Mot de passe :\n'])
    for (const v of ['482913', '4829 1357']) assert.deepEqual([montantsDuTexte(l + v), contextesDuTexte(l + v)], [[], []], l + v);
});
test('codes de déclaration autour d’un montant : libellés intacts', () => {
  assert.equal(contextesDuTexte('Code 1AJ 45 000\n12,00 €').at(-1).dessus, 'Code 1AJ 45 000');
  assert.equal(contextesDuTexte('12,00\nCode 45 000')[0].suite, 'Code 45 000');
  assert.equal(contextesDuTexte('• TVA\n20,00 €')[0].dessus, '• TVA');
});
test('deux libellés en colonne puis leurs deux valeurs', () => {
  const t = `Code d'accès :\nMot de passe :\n${CODE}\n${VALEUR}\n12,34`;
  sans([contextesDuTexte(t), masquerAcces(t), masquerTexte(t).texte], CODE, VALEUR);
  sans(lignesMasquees(t.split('\n').map((l) => [l, 1])), CODE, VALEUR);
});
test('champ code vide, pluriel, accent faux', () => {
  sans([masquerAcces(`Code d'accès :\nMot de passe : ${VALEUR}`), masquerAcces(`Codes d'accès : ${VALEUR}`), masquerAcces(`Code d'accés : ${VALEUR}`)], VALEUR);
});
test('codes de déclaration : montants et contextes gardés', () => {
  for (const t of ['Code 1AJ 45 000', 'code 5HQ 12 500', 'Code 45 000']) {
    assert.ok(montantsDuTexte(t).length, t);
    assert.equal(contextesDuTexte(t).length > 0, true, t);
  }
  assert.ok(montantsDuTexte('Code 1AJ 45 000').includes(4500000));
});
test('un vrai montant près d’un mot ambigu reste lu', () => {
  assert.deepEqual(montantsDuTexte('Pass Navigo 4500'), [450000]);
  assert.deepEqual(montantsDuTexte('Mot de passe : 4500 €'), [450000]);
});
test('mot-clé collé au mot précédent : caché avec « : », sinon laissé', () => {
  sans(contextesDuTexte(`12,34\n482913Mot de passe : ${VALEUR}`), VALEUR);
  assert.ok(!masquerTexte(`482913Mot de passe : ${VALEUR}`).texte.includes(VALEUR));
  assert.equal(masquerTexte('ConnexionMot de passe oublié').texte, 'ConnexionMot de passe oublié');
});
test('masque sur place : même longueur, mêmes espaces, stable', () => {
  for (const t of [`a  Mot de passe :  ${VALEUR}\n\nb`, `Code d'accès : ${CODE}Mot de passe : ${VALEUR}\n12,34`, 'rien à cacher 12,34', '', 'mdp: a b\tc. Appeler Paul']) {
    const m = masquerSurPlace(t);
    assert.equal(m.length, t.length);
    assert.equal(m.replace(/\S/g, 'x'), t.replace(/\S/g, 'x'));
    assert.equal(reduirePoints(m).includes('\uE000'), false);
    assert.equal(masquerSurPlace(m), m);
  }
  assert.equal(masquerSurPlace(null), '');
});
test('« seul » et « suite » décidés sur le texte d’origine', () => {
  const r = contextesDuTexte(`Mot de passe\n34 567 €\nréférence`);
  assert.equal(r[0].suite, 'référence');
});
test('texte vide, nul ou d’un autre type : liste vide', () => {
  for (const t of ['', null, undefined]) { assert.deepEqual(contextesDuTexte(t), []); assert.deepEqual(montantsDuTexte(t), []); }
});
test('long texte : une seule recherche de secrets par texte', () => {
  const t = 'Loyer du mois 123,45 €\n'.repeat(20000), d = performance.now();
  contextesDuTexte(`${t}Mot de passe : ${VALEUR}`);
  assert.ok(performance.now() - d < 8000, 'moins de 8 s');
});
test('place des lignes d’un scan : libellé puis valeur sur la ligne suivante', () => {
  const r = lignesMasquees([['Mot de passe :', 1, 2], [VALEUR, 3, 4], ['Total 12,34', 5, 6]]);
  sans(r, VALEUR);
  assert.deepEqual(r.map((l) => l.slice(1)), [[1, 2], [3, 4], [5, 6]]);
  assert.equal(r[2][0], 'Total 12,34');
  assert.deepEqual(lignesMasquees([]), []);
  assert.equal(lignesMasquees([['a\nb', 1], ['c\0', 2]]).length, 2);
});
test('index des documents : accès cachés, reste du texte gardé', () => {
  const texte = `Relevé\nCode d'accès : ${CODE}\nMot de passe : ${VALEUR}\nCode article 123456 12,50 €\nCode d'accès : ${CODE} Mot de passe : ${VALEUR} Madame, Monsieur`;
  const l = ligneScan({ id: 'fichier:1' }, { dossier: 'a', nom: 'b.pdf', texte }, '2026-12-22');
  sans([l.texte, l.meta.ocr_texte], CODE, VALEUR);
  assert.match(l.texte, /Code article 123456 12,50 €/);
  assert.match(l.texte, /•••• Madame, Monsieur$/);
  assert.equal(masquerAcces('Mot de passe oublié ? Code postal : 13000'), 'Mot de passe oublié ? Code postal : 13000');
  assert.ok(!masquerAcces(`Code d’accès : ${CODE}Mot de passe : ${VALEUR}`).includes(VALEUR));
});
