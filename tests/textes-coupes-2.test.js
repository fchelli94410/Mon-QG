// Lot textes-coupes-2 (29/12/2026) : un texte coupé (OCR arrêté, lecture courte tronquée, OCR en échec) n'est jamais
// rangé comme complet ; un texte OCR rangé complet que contredit une lecture coupée (moins de pages que son total) repasse
// incomplet, texte gardé. Valeurs inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { depotMemoire } from '../api/_pieces.js';
import { garderTextes, CLE_TEXTE } from '../api/_compta_base.js';
import { lireContenu, marqueCoupe } from '../api/_pj.js';

const S = (c) => c.repeat(64);
const pages = (n) => Array.from({ length: n }, (_, i) => `=== Page ${i + 1} ===\nligne inventee ${i + 1}`).join('\n\n');
const lu = (d, s) => d.etat.get(CLE_TEXTE + s);

test('cas 0 et 6 : scan lu en entier, PDF à couche texte : complet=true comme avant', async () => {
  const d = depotMemoire();
  await garderTextes({ nom: 'a.pdf', empreinte: S('a'), texte_complet: pages(3), confiance: 90 }, d);
  await garderTextes({ nom: 'b.pdf', empreinte: S('b'), _texte: true, _texteEntier: 'Facture inventee total 1,00' }, d);
  assert.equal(lu(d, S('a')).complet, true); assert.equal(lu(d, S('b')).complet, true);
  assert.equal(lu(d, S('a')).pages_lues, undefined);
});

test('cas 1 : OCR complet coupé (7 sur 20) : complet=false avec pages_lues et pages_total', async () => {
  const d = depotMemoire();
  await garderTextes({ nom: 'c.pdf', empreinte: S('c'), texte_complet: pages(7), coupe: true, pages_lues: 7, pages_total: 20 }, d);
  const t = lu(d, S('c'));
  assert.equal(t.complet, false); assert.equal(t.pages_lues, 7); assert.equal(t.pages_total, 20);
});

test('cas 2 et 3 : incomplet puis coupé plus long = inchangé ; puis lecture entière = remplacé', async () => {
  const d = depotMemoire();
  await garderTextes({ nom: 'c.pdf', empreinte: S('c'), texte_complet: pages(2), coupe: true, pages_lues: 2, pages_total: 9 }, d);
  assert.equal((await garderTextes({ nom: 'c.pdf', empreinte: S('c'), texte_complet: pages(5), coupe: true, pages_lues: 5, pages_total: 9 }, d)).gardes, 0);
  assert.equal(lu(d, S('c')).pages_lues, 2);
  assert.equal((await garderTextes({ nom: 'c.pdf', empreinte: S('c'), texte_complet: pages(9) }, d)).gardes, 1);
  assert.equal(lu(d, S('c')).complet, true); assert.equal(lu(d, S('c')).pages_lues, undefined);
});

test('cas 7 et 8 : lus[] coupé rangé incomplet ; coupe non booléenne vraie = comme avant ; pages non entières non recopiées', async () => {
  const d = depotMemoire();
  await garderTextes({ lus: [{ nom: 'd.pdf', empreinte: S('d'), texte_complet: pages(1), coupe: true, pages_lues: '1', pages_total: 4 }] }, d);
  assert.equal(lu(d, S('d')).complet, false); assert.equal(lu(d, S('d')).pages_lues, undefined);
  for (const [k, v] of [['e', 'oui'], ['f', false], ['1', 1]]) {
    await garderTextes({ nom: 'x.pdf', empreinte: S(k), texte_complet: pages(1), coupe: v }, d);
    assert.equal(lu(d, S(k)).complet, true, String(v));
  }
});

test('cas 11 : OCR rangé complet avec moins d’en-têtes que le total d’une lecture coupée : repasse incomplet, texte gardé', async () => {
  const d = depotMemoire();
  await garderTextes({ nom: 'g.pdf', empreinte: S('2'), texte_complet: pages(7) }, d); // rangé complet (avant le lot : coupe ignorée)
  assert.equal(lu(d, S('2')).complet, true);
  const avant = lu(d, S('2')).texte;
  assert.equal((await garderTextes({ nom: 'g.pdf', empreinte: S('2'), texte_complet: pages(3), coupe: true, pages_lues: 3, pages_total: 20 }, d)).gardes, 1);
  const t = lu(d, S('2'));
  assert.equal(t.complet, false); assert.equal(t.pages_total, 20); assert.equal(t.texte, avant);
  assert.equal((await garderTextes({ nom: 'g.pdf', empreinte: S('2'), texte_complet: pages(20) }, d)).gardes, 1); // lecture entière ensuite
  assert.equal(lu(d, S('2')).complet, true);
});

test('cas 12 : jamais rétrogradé (en-têtes = total, robot, origine texte, tronqué, incomplet sans coupe, pages non entières)', async () => {
  const d = depotMemoire();
  const coupe20 = (s) => ({ nom: 'h.pdf', empreinte: s, texte_complet: pages(3), coupe: true, pages_lues: 3, pages_total: 20 });
  await garderTextes({ nom: 'h.pdf', empreinte: S('3'), texte_complet: pages(20) }, d);
  d.etat.set(CLE_TEXTE + S('4'), { nom: 'h.pdf', origine: 'ocr', par: 'robot inventé', complet: true, texte: pages(2), tronque: false, longueur: 1 });
  d.etat.set(CLE_TEXTE + S('5'), { nom: 'h.pdf', origine: 'texte', complet: true, texte: 'texte du pdf invente', tronque: false, longueur: 1 });
  d.etat.set(CLE_TEXTE + S('6'), { nom: 'h.pdf', origine: 'ocr', complet: true, texte: pages(2), tronque: true, longueur: 1 });
  for (const k of ['3', '4', '5', '6']) { await garderTextes(coupe20(S(k)), d); assert.equal(lu(d, S(k)).complet, true, k); }
  await garderTextes({ nom: 'i.pdf', empreinte: S('7'), texte_complet: pages(2) }, d);
  await garderTextes({ nom: 'i.pdf', empreinte: S('7'), texte_complet: pages(1), incomplet: true, pages_total: 20 }, d);
  await garderTextes({ nom: 'i.pdf', empreinte: S('7'), texte_complet: pages(1), coupe: true, pages_total: '20' }, d);
  assert.equal(lu(d, S('7')).complet, true);
});

test('pannes : erreur, empreinte mal formée, texte vide : rien rangé', async () => {
  const d = depotMemoire();
  assert.equal((await garderTextes({ nom: 'j.pdf', empreinte: S('8'), erreur: 'illisible', coupe: true }, d)).gardes, 0);
  assert.equal((await garderTextes({ nom: 'j.pdf', empreinte: 'abc', texte_complet: 'x', coupe: true }, d)).gardes, 0);
  assert.equal((await garderTextes({ nom: 'j.pdf', empreinte: S('9'), texte_complet: '  ', coupe: true }, d)).gardes, 0);
});

test('marqueCoupe (suite de la branche couche texte) : cas 1, 4, 5, 13, 14, 15', () => {
  assert.deepEqual(marqueCoupe(null, true), { incomplet: true }); // OCR en échec : jamais « coupe » (message du relevé)
  assert.deepEqual(marqueCoupe(null, false), { incomplet: true });
  assert.deepEqual(marqueCoupe({ texte_complet: 'x', coupe: true, pages_lues: 7, pages_total: 20 }, true), { coupe: true, pages_lues: 7, pages_total: 20 });
  assert.deepEqual(marqueCoupe({ texte: 'x', coupe: true, pages_lues: 3, pages_total: '20' }, false), { coupe: true, pages_lues: 3 });
  assert.deepEqual(marqueCoupe({ texte_complet: 'y'.repeat(5000) }, true), {}); // lecture complète non coupée : comme avant
  assert.deepEqual(marqueCoupe({ texte: 'y'.repeat(4000) }, false), { incomplet: true }); // lecture courte tronquée par champs()
  assert.deepEqual(marqueCoupe({ texte: 'y'.repeat(3999) }, false), {});
});

// pdf2 : même construction que tests/lirepdf.test.js:53 (page à texte + page blanche)
function pdf2(texte) {
  const c1 = `BT /F1 10 Tf 20 700 Td (${texte}) Tj ET`, c2 = '';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${c1.length} >>\nstream\n${c1}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 7 0 R >>', `<< /Length ${c2.length} >>\nstream\n${c2}\nendstream`];
  let s = '%PDF-1.4\n'; const off = [];
  objs.forEach((o, i) => { off.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = s.length;
  s += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(s);
}
const TEXTE = 'Societe inventee Comptes annuels Bilan Actif Bilan Passif Compte de Resultat exercice invente total du bilan';

for (const complet of [true, false]) {
  test(`cas 5 et 16 de bout en bout (complet=${complet}) : couche texte + OCR sans temps : incomplet, rangé complet=false`, async () => {
    const r = await lireContenu('application/pdf', pdf2(TEXTE), { complet, fin: Date.now() });
    assert.equal(r.incomplet, true); assert.equal(r.coupe, undefined);
    assert.equal(typeof r._texteEntier, 'string');
    const d = depotMemoire();
    assert.equal((await garderTextes({ ...r, nom: 'k.pdf', empreinte: S('0') }, d)).gardes, 1);
    assert.equal(lu(d, S('0')).complet, false);
  });
}
