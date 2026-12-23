// 20/11 : un PDF qui contient son texte est lu gratuitement, sans Gemini ni Claude.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
const { lireContenu, typeDuTexte, fermerLecteur } = await import('../api/_pj.js');
after(() => fermerLecteur());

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
const TEXTE = 'Tableau d amortissement du pret immobilier : echeance du 07/12/2026, interets 316,54, capital restant du 282 712,33, assurance 88,33, montant echeance 1 317,27'; // inventé

test('PDF avec texte : lu sans service payant, type reconnu', async () => {
  process.env.GEMINI_API_KEY = ''; process.env.ANTHROPIC_API_KEY = '';
  const r = await lireContenu('application/pdf', pdf(TEXTE));
  assert.equal(r.lu_par, 'texte du PDF (gratuit)');
  assert.equal(r.type, 'tableau d’amortissement de prêt');
  assert.match(r.texte, /316,54/);
  const c = await lireContenu('application/pdf', pdf(TEXTE), { complet: true });
  assert.match(c.texte_complet, /^=== Page 1 ===\n.*316,54/s);
});

test('PDF presque vide (scan) : renvoyé à l’OCR', async () => {
  const r = await lireContenu('application/pdf', pdf('x'));
  assert.equal(r.lu_par, 'Tesseract (gratuit)');
});

test('type deviné par mots', () => {
  assert.equal(typeDuTexte('Grands-livres des comptes généraux'), 'grand livre comptable');
  assert.equal(typeDuTexte('rien de connu'), 'document');
});

test('03/12 : scan avec une couche de chiffres seulement (code-barres) = renvoyé à l’OCR', async () => {
  process.env.GEMINI_API_KEY = ''; process.env.ANTHROPIC_API_KEY = '';
  const r = await lireContenu('application/pdf', pdf('260303 0206330001 0011 11365000001 000001 054122027857'));
  assert.equal(r.lu_par, 'Tesseract (gratuit)');
});

test('03/12 : vraie page = au moins 40 lettres', async () => {
  const { texteVrai } = await import('../api/_pj.js');
  assert.equal(texteVrai('260303 0206330001 0011 11365000001 000001 054122027857'), false);
  assert.equal(texteVrai(TEXTE), true);
});

// 08/12 (point 1) : bilans Chelsy 2015-2018 : vrai texte, mais une page sans mots les envoyait à l'OCR (texte vide)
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
test('08/12 : PDF à vrai texte avec une page blanche : le texte du PDF est gardé si l’OCR lit moins', async () => {
  const BILAN = 'Societe CHELSY INVEST Comptes annuels Bilan Actif Bilan Passif Compte de Resultat exercice du 01/01/2015 au 31/12/2015 total du bilan 26 745 euros';
  const r = await lireContenu('application/pdf', pdf2(BILAN));
  assert.match(r.texte, /CHELSY INVEST/); // texte du PDF, ou OCR s'il lit autant (ici le rendu marche ; sur Vercel il rendait vide)
});
test('08/12 : choix texte du PDF contre OCR', async () => {
  const { garderTextePdf } = await import('../api/_pj.js');
  const brut = ['Societe CHELSY INVEST Comptes annuels Bilan Actif Bilan Passif', ''];
  assert.equal(garderTextePdf(brut, { texte: '' }), true); // OCR vide (cas réel des bilans Chelsy)
  assert.equal(garderTextePdf(brut, null), true); // OCR en échec
  assert.equal(garderTextePdf(brut, { texte: brut[0] + ' et encore du texte lu sur la page scannee' }), false); // OCR lit plus
  assert.equal(garderTextePdf(['123 456', ''], { texte: '' }), false); // couche de chiffres seulement (code-barres)
});
