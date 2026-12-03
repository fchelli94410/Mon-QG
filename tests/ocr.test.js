// 03/12 : les scans sont lus gratuitement par Tesseract (plus de Gemini ni de crédit Anthropic).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
const { lireContenu, champs, fermerLecteur } = await import('../api/_pj.js');
after(() => fermerLecteur());

const LIGNES = ['Attestation prêt habitat locatif', 'Le 18 février 2026', 'N° crédit 00002512920 signé le 09.02.2021', 'Intérêts 161,76 EUR   Assurance 92,76 EUR', 'Crédit Agricole Ile-de-France'];
function png(lignes = LIGNES, flou = false) {
  const c = createCanvas(1240, 900); const x = c.getContext('2d');
  x.fillStyle = '#fbfaf6'; x.fillRect(0, 0, 1240, 900); x.fillStyle = '#222'; x.font = '30px sans-serif';
  if (flou) { x.filter = 'blur(6px)'; }
  lignes.forEach((l, i) => x.fillText(l, 70, 120 + i * 80));
  return c.toBuffer('image/png');
}
// PDF « scan » : une page qui ne contient qu'une image JPEG (comme Genius Scan), plus une couche de chiffres sans mots.
function pdfScan(jpg, w, h) {
  const content = `q 595 0 0 ${Math.round(595 * h / w)} 0 0 cm /Im0 Do Q BT /F1 6 Tf 10 10 Td (260303 020633 0001 0011 11365 000001) Tj ET`;
  const parts = [], off = [];
  const objs = [`<< /Type /Catalog /Pages 2 0 R >>`, `<< /Type /Pages /Kids [3 0 R] /Count 1 >>`,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /XObject << /Im0 5 0 R >> /Font << /F1 6 0 R >> >> >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, null, `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`];
  let len = 0; const push = (b) => { parts.push(b); len += b.length; };
  push(Buffer.from('%PDF-1.4\n'));
  objs.forEach((o, i) => {
    off.push(len);
    if (o) push(Buffer.from(`${i + 1} 0 obj\n${o}\nendobj\n`));
    else { push(Buffer.from(`${i + 1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`)); push(jpg); push(Buffer.from('\nendstream\nendobj\n')); }
  });
  const x = len;
  push(Buffer.from(`xref\n0 7\n0000000000 65535 f \n${off.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`));
  return Buffer.concat(parts);
}
function jpg(lignes) {
  const c = createCanvas(1240, 1754); const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 1240, 1754); x.fillStyle = '#111'; x.font = '30px sans-serif';
  lignes.forEach((l, i) => x.fillText(l, 90, 200 + i * 70));
  return c.toBuffer('image/jpeg', 90);
}

test('image scannée : lue par Tesseract, sans clé Gemini ni Anthropic, champs devinés', async () => {
  delete process.env.GEMINI_API_KEY; delete process.env.ANTHROPIC_API_KEY;
  const r = await lireContenu('image/png', png());
  assert.equal(r.lu_par, 'Tesseract (gratuit)');
  assert.match(r.texte, /161,76/);
  assert.match(r.texte, /2512920/);
  assert.equal(r.emetteur, 'Crédit Agricole');
  assert.equal(r.date, '2026-02-18');
  assert.ok(r.confiance >= 70, 'confiance ' + r.confiance);
  assert.equal(r._images, undefined, 'lecture sûre : pas d’image jointe');
});

test('PDF scanné avec couche de chiffres : rendu en image puis lu, texte complet page par page', async () => {
  const r = await lireContenu('application/pdf', pdfScan(jpg(LIGNES), 1240, 1754), { complet: true });
  assert.equal(r.lu_par, 'Tesseract (gratuit)');
  assert.match(r.texte_complet, /^=== Page 1 ===\n/);
  assert.match(r.texte_complet, /92,76/);
});

test('scan illisible : l’image part avec le texte pour que Claude la lise (forfait)', async () => {
  const r = await lireContenu('image/png', png(LIGNES, true));
  assert.ok(Array.isArray(r._images) && r._images.length === 1);
  assert.equal(r._images[0].mimeType, 'image/jpeg');
  assert.match(r.a_verifier, /lis toi-même/);
});

test('HEIC : cause claire', async () => {
  const r = await lireContenu('image/heic', Buffer.from('x'));
  assert.equal(r.erreur, 'Lecture impossible.');
  assert.match(r.causes.join(' '), /HEIC/);
});

test('champs devinés : date en chiffres, montant après « total »', () => {
  const c = champs('Facture EDF du 05/11/2026\nTotal à payer : 1 234,56 €');
  assert.equal(c.date, '2026-11-05'); assert.equal(c.montant, '1 234,56 €'); assert.equal(c.emetteur, 'EDF'); assert.equal(c.type, 'facture');
});

test('outil MCP : les images sortent du JSON et deviennent du contenu image', async () => {
  const { sortirImages } = await import('../api/mcp.js');
  const raw = { lus: [{ nom: 'a.pdf', _images: [{ data: 'AAA', mimeType: 'image/jpeg' }] }] };
  const im = sortirImages(raw);
  assert.equal(im.length, 1); assert.equal(raw.lus[0]._images, undefined);
});
