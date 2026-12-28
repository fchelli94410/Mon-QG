// Étape 5 du plan de reconstruction, juge des lignes « pièce » : chaque ligne reçoit un verdict écrit.
//   reliée     : une pièce d'un seul bien, part hors bien lue quand elle vient des factures, bien sans quote-part à prouver ;
//   à prouver « aucune-piece » : rien dans les dossiers des biens ET fouille des mails finie sans le montant → prudence « non déductible » ;
//   à prouver : tout le reste, avec sa raison de la liste fermée (lot A-3b-2, config/pieces-juge.json ; jamais deviné).
// Et la fouille des mails : un mail dont le texte ou une pièce jointe porte le montant exact empêche « sans pièce ».
// Données fictives (dépôt public, règle 11).
import test from 'node:test';
import assert from 'node:assert/strict';
import { jugerPieces, relireParOcr, paiementsDuTexte, horsAnneeParNom, horsAnneeFichier, texteDExport, montantsDExport } from '../compta/preuves/relier.js';
import { readFileSync } from 'node:fs';
import { requetesMails, verdictMails, fouillerMails, montantsDuMail } from '../api/_compta_mails.js';

const lignes = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map((id) => ({ id }));
const r = {
  reliees: [
    { ligne: 'a', dossier: 'Arles', piece: 'p1', plusieurs: false, par: 'nom', hors: null },
    { ligne: 'b', dossier: 'Arles', piece: 'p2', plusieurs: false, par: 'facture', hors: 0 },
    { ligne: 'c', dossier: 'Arles', piece: 'p3', plusieurs: false, par: 'somme', hors: null },
    { ligne: 'd', dossier: 'Arles', piece: null, plusieurs: true, par: null, hors: null },
    { ligne: 'e', dossier: 'Saint-Maurice', piece: 'p4', plusieurs: false, par: 'nom', hors: null },
  ],
  ambigues: [{ ligne: 'f', dossiers: ['Arles', 'Courbevoie'] }],
  candidats: [{ ligne: 'g', dossiers: ['Arles'] }],
  sansPiece: [{ ligne: 'h' }, { ligne: 'i' }, { ligne: 'j' }],
};

test('verdict de chaque ligne « pièce » : reliée par sa règle, ou à prouver avec sa raison (aucune pièce après fouille compris)', () => {
  const mails = new Map([['h', { complet: true, avecMontant: 0 }], ['i', { complet: true, avecMontant: 1 }], ['j', { complet: false, avecMontant: 0 }]]);
  const v = jugerPieces(lignes, r, { mails, quotePartAProuver: ['Saint-Maurice'], dossiersComplets: true });
  const de = (id) => v.verdicts.find((x) => x.ligne === id);
  assert.deepEqual([de('a').verdict, de('a').regle], ['reliee', 'piece-nom-mot']);
  assert.deepEqual([de('b').verdict, de('b').regle], ['reliee', 'facture-datee-mot']);
  assert.deepEqual([de('c').verdict, de('c').raison], ['aProuver', 'part-hors-bien-non-lue']);
  assert.deepEqual([de('d').verdict, de('d').raison], ['aProuver', 'plusieurs-pieces']);
  assert.deepEqual([de('e').verdict, de('e').raison], ['aProuver', 'quote-part']);
  assert.deepEqual([de('f').verdict, de('f').raison], ['aProuver', 'plusieurs-biens']);
  assert.deepEqual([de('g').verdict, de('g').raison], ['aProuver', 'montant-seul']);
  assert.deepEqual([de('h').verdict, de('h').raison, de('h').prudence], ['aProuver', 'aucune-piece', 'non-deductible']);
  assert.deepEqual([de('i').verdict, de('i').raison], ['aProuver', 'montant-dans-un-mail']);
  assert.deepEqual([de('j').verdict, de('j').raison], ['aProuver', 'mails-non-finis']);
  assert.deepEqual(v.compte, { reliee: 2, aProuver: 8 });
});

test('règle 2 : pièces rangées non toutes lues (scan, temps, dossier en erreur) = jamais « aucune pièce »', () => {
  const mails = new Map([['h', { complet: true, avecMontant: 0 }]]);
  const v = jugerPieces(lignes, r, { mails, dossiersComplets: false });
  assert.ok(!v.verdicts.some((x) => x.raison === 'aucune-piece'));
  assert.equal(v.verdicts.find((x) => x.ligne === 'h').raison, 'pieces-non-toutes-lues');
});

test('règle 2 : sans fouille des mails, aucune ligne ne passe en « aucune pièce »', () => {
  const v = jugerPieces(lignes, r, { dossiersComplets: true });
  assert.ok(!v.verdicts.some((x) => x.raison === 'aucune-piece'));
  assert.equal(v.verdicts.find((x) => x.ligne === 'h').raison, 'mails-non-fouilles');
});

test('une ligne absente du résultat du rapprochement est « à prouver », jamais perdue', () => {
  const v = jugerPieces([{ id: 'z' }], { reliees: [], ambigues: [], candidats: [], sansPiece: [] }, {});
  assert.deepEqual(v.verdicts, [{ ligne: 'z', verdict: 'aProuver', raison: 'non-rapprochee' }]);
});

test('recherches Outlook d\'une ligne : mots du libellé et montant écrit à la française, dans la fenêtre de dates', () => {
  const q = requetesMails({ date: '2025-03-10', montant: -123456, libelle: 'PRLV SEPA FOURNISSEUR MARTIN' });
  assert.deepEqual(q.mots, ['fournisseur', 'martin', '1234,56', '1234.56', '1 234,56', '1.234,56', '1,234.56']);
  assert.deepEqual([q.du, q.au], ['2025-01-19', '2025-03-20']);
  assert.deepEqual(requetesMails({ date: '2025-03-10', montant: -4595, libelle: 'CB X' }).mots, ['45,95', '45.95']);
});

test('verdict d\'une fouille de mails : montant exact au centime dans le texte ou une pièce jointe ; pièce illisible = non finie', () => {
  assert.deepEqual(verdictMails(4595, [{ textes: ['Total 45,95 €'] }, { textes: ['rien'] }], { coupee: false }), { mails: 2, avecMontant: 1, complet: true });
  assert.deepEqual(verdictMails(4595, [{ textes: ['Total 145,95 €'] }], { coupee: false }), { mails: 1, avecMontant: 0, complet: true });
  assert.deepEqual(verdictMails(4595, [{ textes: ['x'], illisible: true, causes: ['PDF scanné'] }], { coupee: false }), { mails: 1, avecMontant: 0, complet: false, causes: { 'PDF scanné': 1 } });
  assert.deepEqual(verdictMails(4595, [], { coupee: true }), { mails: 0, avecMontant: 0, complet: false, causes: { 'recherche coupée': 1 } });
});

// faux Graph : une recherche rend les mails donnés ; les pièces jointes sont listées par le faux lecteur
async function avecGraph(reponse, f) {
  const avant = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => reponse, arrayBuffer: async () => new ArrayBuffer(4) });
  try { return await f(); } finally { globalThis.fetch = avant; }
}
const mail = (x) => ({ id: 'm1', internetMessageId: 'i1', subject: 'Votre commande', receivedDateTime: '2025-03-08T10:00:00Z', body: { content: 'merci' }, ...x });
const outils = (pjs) => ({ fin: Date.now() + 60000, textePDF: async () => null, textePDFBrut: async () => [], listerPJ: async () => pjs });
const ligne = { date: '2025-03-10', montant: -4595, libelle: 'CB X' };

test('fouille des mails : une pièce jointe non PDF (photo, mail joint, lien en ligne) laisse la fouille non finie', async () => {
  const r1 = await avecGraph({ value: [mail({ hasAttachments: true })] }, () => fouillerMails('j', ligne, outils([{ id: 'a', nom: 'ticket.jpg', taille_ko: 200, inline: false, fichier: true }])));
  assert.equal(r1.complet, false);
  const r2 = await avecGraph({ value: [mail({ hasAttachments: true })] }, () => fouillerMails('j', ligne, outils([{ id: 'a', nom: 'facture.pdf', taille_ko: 0, inline: false, fichier: false }])));
  assert.equal(r2.complet, false);
});

test('fouille des mails : liste avec une page suivante = coupée ; montant dans le texte du mail = trouvé ; rien = finie', async () => {
  assert.equal((await avecGraph({ value: [mail()], '@odata.nextLink': 'x' }, () => fouillerMails('j', ligne, outils([])))).complet, false);
  assert.deepEqual(await avecGraph({ value: [mail({ body: { content: 'Total payé 45,95 EUR' } })] }, () => fouillerMails('j', ligne, outils([]))), { mails: 1, avecMontant: 1, complet: true });
  assert.deepEqual(await avecGraph({ value: [mail()] }, () => fouillerMails('j', ligne, outils([]))), { mails: 1, avecMontant: 0, complet: true });
});

test('montants d\'un mail : écritures française et anglaise (« 1,234.56 »), jamais une date', () => {
  for (const t of ['Total 1,234.56 USD', '$1,234.56', 'Total 1 234,56 €', 'Total 1234.56']) assert.ok(montantsDuMail(t).has(123456), t);
  assert.ok(!montantsDuMail('le 12.03.2025').has(1203));
});

test('fouille des mails : pièces jointes rendues au robot (PDF inline compris) ; petite image inline (logo) ignorée ; lien en ligne = non finie', async () => {
  const r = await avecGraph({ value: [mail({ hasAttachments: false })] }, () => fouillerMails('j', ligne, outils([{ id: 'a', nom: 'Facture.PDF', taille_ko: 50, inline: true, image: false, fichier: true, genre: 'fichier' }, { id: 'b', nom: 'transfert', taille_ko: 9, inline: false, image: false, fichier: false, genre: 'mail' }])));
  assert.deepEqual(r, { mails: 1, avecMontant: 0, complet: false, completSiLues: true, aLire: [{ m: 'm1', pj: 'a', ext: 'pdf', ko: 50, genre: 'fichier' }, { m: 'm1', pj: 'b', ext: 'eml', ko: 9, genre: 'mail' }] });
  assert.equal((await avecGraph({ value: [mail()] }, () => fouillerMails('j', ligne, outils([{ id: 'l', nom: 'logo.png', taille_ko: 8, inline: true, image: true, fichier: true }])))).complet, true);
  const grande = await avecGraph({ value: [mail()] }, () => fouillerMails('j', ligne, outils([{ id: 'p', nom: 'ticket.jpg', taille_ko: 900, inline: true, image: true, fichier: true }])));
  assert.equal(grande.complet, false); assert.equal(grande.aLire.length, 1);
  // montant déjà dans le texte du mail : pièces jointes inutiles
  assert.deepEqual(await avecGraph({ value: [mail({ body: { content: 'Total 45,95 €' } })] }, () => fouillerMails('j', ligne, outils([{ id: 'a', nom: 'f.pdf', taille_ko: 5, inline: false, fichier: true }]))), { mails: 1, avecMontant: 1, complet: true });
  // lien vers un fichier en ligne : non lu, fouille non finie, rien rendu à lire
  const lien = await avecGraph({ value: [mail()] }, () => fouillerMails('j', ligne, outils([{ id: 'a', nom: 'f.pdf', taille_ko: 0, inline: false, fichier: false, genre: 'lien' }, { id: 'b', nom: 'g.pdf', taille_ko: 5, inline: false, fichier: true }])));
  assert.equal(lien.complet, false); assert.equal(lien.aLire, undefined); assert.deepEqual(lien.causes, { 'mail joint ou lien en ligne': 1 });
});

test('liste des pièces des biens : fichiers hors motif, sous-dossiers et raccourcis non lus comptés ; dossier de l\'année jugée absent = erreur', async () => {
  const { listerPiecesBiens } = await import('../api/_compta_intermediaires.js');
  const avant = globalThis.fetch;
  const vus = [];
  globalThis.fetch = async (url) => {
    const u = decodeURIComponent(String(url));
    vus.push(u);
    const rep = (value) => ({ ok: true, status: 200, json: async () => ({ value }) });
    if (u.includes('/LMNP26/')) return { ok: false, status: 404, json: async () => ({}) }; // année suivante pas encore créée : permis
    if (u.includes('/LMNP25/Arles:')) return { ok: false, status: 404, json: async () => ({}) }; // année jugée absente : erreur
    if (u.includes('/LMNP25/')) return rep([{ name: '2025-03 - X - Facture.pdf', id: 'a', file: {} }, { name: 'photo.jpg', id: 'b', file: {} }, { name: 'Sous', id: 'c', folder: {} }, { name: 'Partagé', id: 'd', remoteItem: {} }]);
    return rep([]);
  };
  try {
    const r = await listerPiecesBiens('j', 2025);
    const n = JSON.parse(readFileSync(new URL('../config/intermediaires.json', import.meta.url), 'utf8')).piecesBiens.dossiers.filter((d) => d !== 'Arles').length; // dossiers de l'année jugée qui répondent (Arles absent)
    // un niveau de sous-dossier lu dans LMNP<aa>/<bien> ; au-delà, compté non lu
    assert.equal(r.pieces.length, 2 * n);
    assert.equal(r.horsNom.length, 2 * n);
    assert.ok(r.horsNom.every((x) => x.nom === 'photo.jpg' && x.lmnp === 2025));
    assert.equal(r.dossiersNonLus, 3 * n);
    assert.equal(r.dossiersEnErreur, 1);
  } finally { globalThis.fetch = avant; }
});

const LONG = 'Facture du fournisseur, texte lisible de la page ';
test('OCR page par page : seule la page scannée est relue et remplacée, jamais une 2e copie d\'une page lue', () => {
  const vues = [];
  const r = relireParOcr(`${LONG}un\f\f`, 2, (i) => { vues.push(i); return `${LONG}deux (OCR)`; });
  assert.deepEqual(vues, [1]);
  assert.deepEqual(r, { texte: `${LONG}un\f${LONG}deux (OCR)`, relues: 1, nonLues: 0, vierges: 0, pagesVierges: [], pagesNonLues: [] }); // lot constat-pages-1
});

test('OCR page par page : page scannée illisible = non lue, même si une autre page a du texte (règle 2)', () => {
  assert.deepEqual(relireParOcr(`${LONG}un\f`, 2, () => 'x').nonLues, 1);
  assert.deepEqual(relireParOcr('', 5, () => `${LONG}ocr`, 3), { texte: [1, 2, 3].map(() => `${LONG}ocr`).concat(['', '']).join('\f'), relues: 3, nonLues: 2, vierges: 0, pagesVierges: [], pagesNonLues: [4, 5] }); // lot constat-pages-1 : numéros des pages
  assert.equal(relireParOcr('', null, () => '').nonLues, 1);
});

test('PDF mixte relu par OCR : une facture déjà lue n\'est pas comptée deux fois (pas de « somme » inventée)', () => {
  const motifs = JSON.parse(readFileSync(new URL('../config/intermediaires.json', import.meta.url), 'utf8')).piecesBiens.paiements;
  const page1 = 'Date 10.03.2025 Référence de paiement ABC123456 Total à payer 100,00 € ' + LONG;
  const r = relireParOcr(`${page1}\f`, 2, () => `${LONG}conditions générales`);
  const p = paiementsDuTexte(r.texte, motifs);
  assert.ok(!p.some((x) => x.montant === 20000), JSON.stringify(p));
});

test('fichier au nom non daté : hors de l\'année seulement par une date de pièce en tête du nom, hors fenêtre, sans période ni autre année proche', () => {
  for (const n of ['2026-04 - CBV Justif Cleerz X.png', '2026-05-01 - Avis.pdf', '2026-06 - releve.pdf']) assert.equal(horsAnneeParNom(n, 2025), true, n);
  // relectures : dans le doute, le fichier est lu (noms réels du relevé du 20/12 et cas d'essai)
  for (const n of [
    'Attestation PNO 2024-2025.pdf', 'Bail 2023-2025.pdf', 'Releve_2024-2025.csv', 'Taxe fonciere-2025 avis 2026-09.pdf', '12-2025 releve 2024.pdf',
    'Facture FA2027.pdf', 'Devis n 1987.pdf', 'Relevé 06-2026.pdf', 'AXA habitation Arles - Avis d\'échéance 2026-05-01.pdf', 'alldocuments_2026-05.zip',
    'Charges du 01-10-2024 au 30-09-2025.pdf', '2026-02 Facture Cleerz F-554.pdf', 'Factures mai 2026.zip', 'TABLEAU D\'AMORTISSEMENT (83 700€).pdf',
    '2026-10 Historique compte copro Matera Montevrain.pdf', 'Airbnb - Montant payé - toutes dates (export 2026-12-08).csv',
    '2026-12-16 - Airbnb - Montant payé - toutes dates (profil X) - Arles.csv', 
    'Facture2025 2026-05.pdf', 'LMNP2025_2026-06.pdf', 'Scan_20250315_2026-05.pdf', '2026-06 Appel de fonds exercice 25-26.pdf',
    '2026-03-28 au 04-03 - Lot A tickets.pdf', 'Airbnb - À venir (export 2026-12-08).csv',
    '2021-11-15 10-07.pdf', '2026-12-18 - Pièce jointe à classer (image002) - Courbevoie.png', '2026-10 Revenus Booking.com Arles.csv',
    '2026-10 - Revenus Airbnb.csv', '2021-07-21 - MTV Documents achat (archive).zip', '2022-01-05 - Rib - X.docx', '2026-06 releve.pdf',
  ]) assert.equal(horsAnneeParNom(n, 2025), false, n);
  // rangé dans le dossier de l'année jugée : jamais hors de l'année par son nom (mail daté de 2026 rangé dans LMNP25)
  assert.equal(horsAnneeFichier({ nom: '2026-08-06 - RE 144 MAL LECLERC.msg', lmnp: 2025 }, 2025), false);
  assert.equal(horsAnneeFichier({ nom: '2026-08-06 - RE 144 MAL LECLERC.msg', lmnp: 2026 }, 2025), true);
});

test('montant d\'une ligne sans pièce écrit dans une pièce au nom non daté : à prouver, jamais « aucune pièce »', () => {
  const mails = new Map([['h', { complet: true, avecMontant: 0 }]]);
  const v = jugerPieces(lignes, r, { mails, dossiersComplets: true, presents: new Set(['h']) });
  assert.deepEqual(v.verdicts.find((x) => x.ligne === 'h'), { ligne: 'h', verdict: 'aProuver', raison: 'nom-non-date' });
});

test('exports csv/txt : UTF-16 marqué lu, octets nuls sans marque = non lu ; montants entiers ou à 1 décimale lus', () => {
  assert.equal(texteDExport(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('Total;45,95', 'utf16le')])), 'Total;45,95');
  assert.equal(texteDExport(Buffer.from([0x41, 0, 0x42])), null);
  const m = montantsDExport('date;montant\n2025-03-10;45\n2025-03-11;12.5\n2025-03-12;7,25');
  for (const v of [4500, 1250, 725]) assert.ok(m.has(v), String(v));
});

test('fouille des mails : causes d\'une fouille non finie (mots fixes, sans contenu) ; pages suivantes lues', async () => {
  const r1 = await avecGraph({ value: [mail({ hasAttachments: true })] }, () => fouillerMails('j', ligne, outils([{ id: 'a', nom: 'ticket.jpg', taille_ko: 200, inline: false, image: true, fichier: true }, { id: 'b', nom: 'x.xlsx', taille_ko: 20, inline: false, image: false, fichier: true }])));
  assert.deepEqual(r1.aLire.map((x) => x.ext), ['jpg', 'xlsx']);
  assert.deepEqual(r1.causes, undefined);
  // 1re page avec lien vers la suite, 2e page sans : non coupée, mails des deux pages lus
  const avant = globalThis.fetch;
  let n = 0;
  globalThis.fetch = async () => { n++; const page = n % 2 === 1 ? { value: [mail({ id: `m${n}`, internetMessageId: `i${n}` })], '@odata.nextLink': 'https://x/suite' } : { value: [mail({ id: `m${n}`, internetMessageId: `i${n}` })] }; return { ok: true, status: 200, json: async () => page }; };
  try { const r2 = await fouillerMails('j', ligne, outils([])); assert.equal(r2.complet, true); assert.ok(r2.mails >= 2); } finally { globalThis.fetch = avant; }
});

test('fouille des mails : 4 pages lues avec encore une suite, ou page suivante en erreur = recherche coupée, jamais finie', async () => {
  const avant = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ value: [mail()], '@odata.nextLink': 'https://x/suite' }) });
    const r1 = await fouillerMails('j', ligne, outils([]));
    assert.equal(r1.complet, false);
    assert.ok(r1.causes['recherche coupée']);
    let n = 0;
    globalThis.fetch = async () => (++n === 1 ? { ok: true, status: 200, json: async () => ({ value: [mail()], '@odata.nextLink': 'https://x/suite' }) } : { ok: false, status: 500, json: async () => ({}) });
    // erreur : soit coupée, soit levée (l'op la rend « non finie », cause « erreur Outlook »)
    assert.equal(await fouillerMails('j', ligne, outils([])).then((x) => x.complet, () => false), false);
  } finally { globalThis.fetch = avant; }
});

test('Outlook trop sollicité (429) : nouvelle tentative après Retry-After ; cause d\'erreur en mots fixes avec le code HTTP', async () => {
  const { causeErreur } = await import('../api/_compta_mails.js');
  assert.equal(causeErreur(new Error('Outlook 429')), 'erreur Outlook (429)');
  assert.equal(causeErreur(Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' })), 'erreur Outlook (délai)');
  assert.equal(causeErreur(new Error('x')), 'erreur Outlook (autre)');
  const avant = globalThis.fetch;
  let n = 0;
  globalThis.fetch = async () => (++n === 1 ? { ok: false, status: 429, headers: { get: () => '1' }, json: async () => ({}) } : { ok: true, status: 200, json: async () => ({ value: [mail()] }) });
  try {
    const r = await fouillerMails('j', ligne, outils([]));
    assert.equal(r.complet, true); assert.ok(n >= 2);
  } finally { globalThis.fetch = avant; }
});
