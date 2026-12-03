// 20/11 : un PDF qui contient son texte est lu gratuitement, sans Gemini ni Claude.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { lireContenu, typeDuTexte } = await import('../api/_pj.js');

function pdf(texte) {
  const content = `BT /F1 10 Tf 20 700 Td (${texte}) Tj ET`;
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let s = '%PDF-1.4\n'; const off = [];
  objs.forEach((o, i) => { off.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = s.length;
  s += `xref\n0 6\n0000000000 65535 f \n${off.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(s);
}
const TEXTE = 'Tableau d amortissement du pret immobilier : echeance du 07/12/2026, interets 354,53, capital restant du 282 712,33, assurance 88,33, montant echeance 1 355,26';

test('PDF avec texte : lu sans service payant, type reconnu', async () => {
  process.env.GEMINI_API_KEY = ''; process.env.ANTHROPIC_API_KEY = '';
  const r = await lireContenu('application/pdf', pdf(TEXTE));
  assert.equal(r.lu_par, 'texte du PDF (gratuit)');
  assert.equal(r.type, 'tableau d’amortissement de prêt');
  assert.match(r.texte, /354,53/);
  const c = await lireContenu('application/pdf', pdf(TEXTE), { complet: true });
  assert.match(c.texte_complet, /^=== Page 1 ===\n.*354,53/s);
});

test('PDF presque vide (scan) : renvoyé aux lecteurs d’images', async () => {
  process.env.GEMINI_API_KEY = ''; process.env.ANTHROPIC_API_KEY = '';
  const r = await lireContenu('application/pdf', pdf('x'));
  assert.equal(r.erreur, 'Lecture impossible.');
});

test('type deviné par mots', () => {
  assert.equal(typeDuTexte('Grands-livres des comptes généraux'), 'grand livre comptable');
  assert.equal(typeDuTexte('rien de connu'), 'document');
});

test('03/12 : scan avec une couche de chiffres seulement (code-barres) = renvoyé à l’OCR', async () => {
  process.env.GEMINI_API_KEY = ''; process.env.ANTHROPIC_API_KEY = '';
  const r = await lireContenu('application/pdf', pdf('260303 0206330001 0011 11365000001 000001 054122027857'));
  assert.equal(r.erreur, 'Lecture impossible.');
});

test('03/12 : vraie page = au moins 40 lettres', async () => {
  const { texteVrai } = await import('../api/_pj.js');
  assert.equal(texteVrai('260303 0206330001 0011 11365000001 000001 054122027857'), false);
  assert.equal(texteVrai(TEXTE), true);
});
