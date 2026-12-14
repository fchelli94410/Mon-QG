// D196 (15/12/2026) : factures Booking prises dans les mails (PDF joint), bien lu dans le PDF. Texte réel des PDF du 03/12 et du 08/12.
import test from 'node:test';
import assert from 'node:assert/strict';
const { destination, nomFichier, bienParIdentifiant } = await import('../api/_lmnp_mails.js');
const { LMNP } = await import('../api/_config.js');

const mail = (sujet, jour = '2026-12-03T12:38:36Z') => ({ subject: sujet, receivedDateTime: jour, from: { emailAddress: { address: 'noreply@booking.com', name: 'noreply@booking.com' } } });
const PDF_COURBEVOIE = "Modern Loft Courbevoie Quick Access to La Défense\nIdentifiant de l'hébergement : 16012647\nNuméro de facture : 1669682716\nPériode : 01/11/2026 - 30/11/2026\nDescription Ventes de nuitées Commission\nMontant total dû EUR 209,41";
const PDF_STMAURICE = "Individual entrepreneur franck chelli\nIdentifiant de l'hébergement : 6526564\nNuméro de facture : 1670173451\nMontant total dû EUR 45,00";
const idDe = (nom) => String(((LMNP.biens.find((b) => b.nomCourt === nom) || {}).nuits || {}).booking || '');

test('D196 : le bien vient de « Identifiant de l\'hébergement » et de config (nuits › booking)', () => {
  const f = bienParIdentifiant({ motif: /Identifiant de l.h[ée]bergement\s*:\s*(\d+)/i, plateforme: 'booking' });
  assert.equal(f(PDF_COURBEVOIE), idDe('Courbevoie') === '16012647' ? 'Courbevoie' : null);
  assert.equal(f(PDF_STMAURICE), idDe('Saint-Maurice') === '6526564' ? 'Saint-Maurice' : null);
  assert.equal(f("Identifiant de l'hébergement : 999"), null); // inconnu : jamais deviné
  assert.equal(f('rien'), null);
});

test('D196 : facture Booking du mail rangée dans le dossier du bien, type gardé malgré le nom « invoice-… »', () => {
  const m = mail('Booking.com Invoice 1669682716');
  const d = /** @type {any} */ (destination(m, 'MERCI DE NE PAS RÉPONDRE invoice-1669682716.pdf ' + PDF_COURBEVOIE, 'invoice-1669682716.pdf'));
  assert.equal(d.bien, 'Courbevoie');
  assert.match(d.dossier, /LMNP26\/Courbevoie$/);
  assert.equal(nomFichier(m, d, { nom: 'invoice-1669682716.pdf' }), '2026-12-03 - Facture commission Booking (invoice-1669682716) - Courbevoie.pdf');
  // le document attendu « Facture commission Booking » (motif @BOOKING) reconnaît ce nom
  assert.match('Facture commission Booking (invoice-1669682716)', LMNP.motifs.BOOKING);
});

test('D196 : PDF illisible (pas d\'identifiant) : « Justificatifs à classer », pas de bien deviné', () => {
  const d = /** @type {any} */ (destination(mail('Booking.com Invoice 1'), 'texte sans numéro', 'invoice-1.pdf'));
  assert.equal(d.bien, null);
  assert.match(d.dossier, /Justificatifs à classer$/);
});

test('D196 : autre mail Booking (promo, alerte) : pas une facture, la règle ne le prend pas', () => {
  assert.equal(destination(mail('franck, voici comment votre prochain déplacement pourrait être amélioré'), PDF_STMAURICE, ''), null);
  assert.equal(destination(mail('Booking.com - Votre attention est requise'), '', ''), null);
});

test('D196 (relecture) : facture d\'indemnisation sans « commission » : « Facture Booking » ; deux biens différents : à classer', () => {
  const m = mail('Booking.com Invoice 1670173451', '2026-12-08T09:10:37Z');
  const d = /** @type {any} */ (destination(m, PDF_STMAURICE + ' D11 - Indemnisation/Frais de réclamation', 'invoice-1670173451.pdf'));
  assert.equal(d.bien, 'Saint-Maurice');
  assert.equal(nomFichier(m, d, { nom: 'invoice-1670173451.pdf' }), '2026-12-08 - Facture Booking (invoice-1670173451) - Saint-Maurice.pdf');
  const f = bienParIdentifiant({ motif: /Identifiant de l.h[ée]bergement\s*:\s*(\d+)/i, plateforme: 'booking' });
  assert.equal(f(PDF_STMAURICE + '\n' + PDF_COURBEVOIE), null);
  assert.equal(f(PDF_STMAURICE + '\n' + PDF_STMAURICE), 'Saint-Maurice');
  assert.equal(f(PDF_STMAURICE + "\nIdentifiant de l'hébergement : 999"), null);
});

test('D196 (relecture) : PDF lu seulement pour un mail du bon sujet, temps compté, PDF réutilisé pour l\'envoi', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../api/_lmnp_mails.js', import.meta.url), 'utf8');
  assert.match(src, /regleDe\.lirePdf && \(!regleDe\.sujet \|\| regleDe\.sujet\.test\(m\.subject \|\| ''\)\)/);
  assert.match(src, /if \(Date\.now\(\) > debutTri \+ 40000\) \{ reportes\+\+; continue; \}/);
  assert.match(src, /let buf = pdfLus\.get\(c\.pj\.id\)/);
});
