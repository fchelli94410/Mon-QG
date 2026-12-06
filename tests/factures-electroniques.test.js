// 06/12 (COL10) : factures électroniques reçues (Factur-X, UBL, CII) : chiffres lus dans le XML, fiche de la pièce créée
// comme les autres (qg_pieces), fichier d'origine jamais modifié. Fichiers de test : tests/donnees/factures/.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { lireFactureElectronique, lireFactureXml, sirenDe, xmlsDuPdf, texteFacture } from '../api/_facturx.js';
import { lireContenu, lirePJ } from '../api/_pj.js';
import { remplirFiches, depotMemoire, LISIBLE, CLE_FACTURE } from '../api/_pieces.js';

const DOSSIER = new URL('./donnees/factures/', import.meta.url).pathname;
const lire = (nom) => fs.readFileSync(DOSSIER + nom);
const empreinte = (b) => crypto.createHash('sha256').update(b).digest('hex');
const CII = { numero: 'FX-2026-0042', date: '2026-10-15', fournisseur: 'Fournisseur Test & Fils SAS', siren: '123456782', ht: 12345, tva: 2469, ttc: 14814 };

test('CII, UBL et Factur-X : fournisseur, n°, date, HT, TVA, TTC et SIREN lus dans le XML', () => {
  const cii = lireFactureElectronique({ buf: lire('facture-cii.xml'), nom: 'facture-cii.xml' }).facture;
  assert.deepEqual({ ...cii, format: undefined, devise: undefined, avoir: undefined }, { ...CII, format: undefined, devise: undefined, avoir: undefined });
  assert.equal(cii.format, 'CII');
  const ubl = lireFactureElectronique({ buf: lire('facture-ubl.xml'), type: 'application/xml' }).facture;
  assert.equal(ubl.format, 'UBL');
  assert.deepEqual([ubl.numero, ubl.date, ubl.fournisseur, ubl.siren, ubl.ht, ubl.tva, ubl.ttc], ['UBL-2026-007', '2026-11-03', 'Fournisseur UBL SARL', '123456782', 5000, 1000, 6000]);
  const fx = lireFactureElectronique({ buf: lire('facture-facturx.pdf'), nom: 'facture.pdf' }).facture;
  assert.equal(fx.format, 'Factur-X');
  assert.equal(fx.numero, CII.numero);
  assert.equal(fx.ttc, CII.ttc);
  assert.equal(fx.ecart, undefined, 'HT + TVA = TTC');
});

test('Factur-X de test conforme : XML déclaré comme fichier joint « factur-x.xml » (lu aussi par pdf.js) et métadonnées fx', async () => {
  const { getDocumentProxy } = await import('unpdf');
  const doc = await getDocumentProxy(new Uint8Array(lire('facture-facturx.pdf')));
  const joints = await doc.getAttachments();
  assert.deepEqual([...(joints instanceof Map ? joints.keys() : Object.keys(joints || {}))], ['factur-x.xml']);
  const pdf = lire('facture-facturx.pdf').toString('latin1');
  assert.match(pdf, /\/AFRelationship \/Data/);
  assert.match(pdf, /\/Subtype \/text#2Fxml/);
  assert.match(pdf, /<fx:DocumentFileName>factur-x\.xml<\/fx:DocumentFileName>/);
  assert.equal(xmlsDuPdf(lire('facture-facturx.pdf')).length, 1);
});

test('SIREN tiré d’un SIRET ou d’un n° de TVA, clé fausse refusée', () => {
  assert.equal(sirenDe('12345678200002'), '123456782');
  assert.equal(sirenDe('FR11 123 456 782'), '123456782');
  assert.equal(sirenDe('123456789'), null);
  assert.equal(sirenDe('abc'), null);
});

test('jamais deviné : facture incomplète, XML étranger, PDF sans XML, écart HT + TVA ≠ TTC dit', () => {
  const xml = lire('facture-cii.xml').toString('utf8');
  assert.match(lireFactureXml(xml.replace('<ram:ID>FX-2026-0042</ram:ID>', '')).erreur, /incomplète.*numero/);
  assert.match(lireFactureXml('<a><b>1</b></a>').erreur, /pas une facture/);
  assert.match(lireFactureXml('<a><b>1</a>').erreur, /illisible/);
  assert.equal(lireFactureElectronique({ buf: Buffer.from('%PDF-1.4\n1 0 obj\n<< >>\nendobj\n'), nom: 'x.pdf' }), null);
  assert.equal(lireFactureElectronique({ buf: Buffer.from('bonjour'), nom: 'photo.jpg', type: 'image/jpeg' }), null);
  const ecart = lireFactureXml(xml.replace('<ram:GrandTotalAmount>148.14', '<ram:GrandTotalAmount>148.15')).facture;
  assert.equal(ecart.ecart, 1);
  assert.match(texteFacture(ecart), /écart 0,01 €/);
});

test('lecture d’une pièce (mail ou OneDrive) : XML et Factur-X lus, le fichier d’origine reste intact', async () => {
  for (const [nom, type] of [['facture-ubl.xml', 'application/octet-stream'], ['facture-cii.xml', 'text/xml'], ['facture-facturx.pdf', 'application/pdf']]) {
    const buf = lire(nom), avant = empreinte(buf);
    const lu = /** @type {any} */ (await lireContenu(type, buf, { nom }));
    assert.equal(lu.erreur, undefined, nom);
    assert.equal(lu.type, 'facture');
    assert.ok(lu.facture && lu.facture.ttc > 0, nom);
    assert.match(lu.texte, /Total TTC/);
    assert.equal(empreinte(buf), avant, `${nom} modifié pendant la lecture`);
  }
  const pasFacture = /** @type {any} */ (await lireContenu('application/xml', Buffer.from('<a/>'), { nom: 'x.xml' }));
  assert.match(pasFacture.erreur, /pas une facture/);
});

test('pièce jointe XML d’un mail lue par lire_piece_jointe (avant : « aucune pièce jointe PDF ou image »)', async () => {
  const xml = lire('facture-ubl.xml'), vrai = globalThis.fetch;
  globalThis.fetch = /** @type {any} */ (async (url) => {
    if (/\/attachments\?/.test(url)) return new Response(JSON.stringify({ value: [{ '@odata.type': '#microsoft.graph.fileAttachment', id: 'p1', name: 'facture.xml', size: xml.length, contentType: 'application/octet-stream', isInline: false }] }));
    return new Response(xml);
  });
  try {
    const r = /** @type {any} */ (await lirePJ('t', { messageId: 'm1' }));
    assert.equal(r.lus.length, 1);
    assert.equal(r.lus[0].facture.numero, 'UBL-2026-007');
  } finally { globalThis.fetch = vrai; }
});

test('robot des pièces : la facture électronique a sa fiche comme les autres, détail gardé à côté, fichier d’origine intact', async () => {
  assert.ok(LISIBLE.test('Facture.XML'));
  const docs = [{ id: 'logiciel', nom: 'Factures du logiciel', freq: 'mois' }];
  const fichiers = ['facture-facturx.pdf', 'facture-ubl.xml'].map((nom, i) => ({ id: 'od' + i, nom, modifie: '2026-11-05T10:00:00Z', bien: 'fci:frais', docs, biens: [] }));
  const bufs = new Map(fichiers.map((f) => [f.id, lire(f.nom)]));
  const avant = new Map([...bufs].map(([k, b]) => [k, empreinte(b)]));
  const depot = depotMemoire();
  const consignes = [];
  const ia = async (t) => { consignes.push(t); return { out: { type_doc: 'logiciel', periode: null, montant: 1, fournisseur: 'deviné', confiance: 0.9 } }; };
  const r = await remplirFiches(fichiers, { depot, lire: (f) => lireContenu(/\.pdf$/.test(f.nom) ? 'application/pdf' : 'application/xml', bufs.get(f.id), { nom: f.nom }), ia });
  assert.equal(r.lues, 2);
  assert.deepEqual(r.erreurs, []);
  const fx = depot.lignes.get('od0'), ubl = depot.lignes.get('od1');
  assert.deepEqual([fx.nom, fx.type_doc, fx.fournisseur, fx.montant_centimes, fx.periode, fx.source], ['facture-facturx.pdf', 'logiciel', CII.fournisseur, CII.ttc, '2026-10', 'contenu']);
  assert.deepEqual([ubl.fournisseur, ubl.montant_centimes, ubl.periode], ['Fournisseur UBL SARL', 6000, '2026-11']);
  assert.equal(fx.facture, undefined, 'la table qg_pieces garde ses colonnes');
  assert.deepEqual(depot.factures.get(CLE_FACTURE + 'od0'), { format: 'Factur-X', avoir: false, devise: 'EUR', ...CII });
  assert.equal(depot.factures.get(CLE_FACTURE + 'od1').siren, '123456782');
  assert.ok(consignes.every((c) => /Facture électronique/.test(c)), 'l’IA reçoit les chiffres du XML');
  for (const [k, b] of bufs) assert.equal(empreinte(b), avant.get(k));
});

// 06/12 relecture de 80dfd35 (G2, M1, M5, M6, M7)
import zlib from 'node:zlib';
import { ficheFacture } from '../api/_pieces.js';
import { XML_MAX } from '../api/_facturx.js';

const ciiTexte = () => lire('facture-cii.xml').toString('utf8');
const pdfAvec = (flux) => Buffer.concat([Buffer.from(`%PDF-1.7\n1 0 obj\n<< /Type /EmbeddedFile /Filter /FlateDecode /Length ${flux.length} >>\nstream\n`), flux, Buffer.from('\nendstream\nendobj\n')]);

test('G2 : bombe de décompression dans un PDF : XML ignoré au-delà de 5 Mo, jamais tout décompressé', () => {
  assert.equal(XML_MAX, 5e6);
  const bombe = zlib.deflateSync(Buffer.alloc(XML_MAX + 1000, 32));
  assert.deepEqual(xmlsDuPdf(pdfAvec(bombe)), []);
  assert.equal(xmlsDuPdf(pdfAvec(zlib.deflateSync(Buffer.from(ciiTexte())))).length, 1);
});

test('M1 : entité hors Unicode (&#x110000;) : XML illisible, pas de plantage', () => {
  assert.match(lireFactureXml(ciiTexte().replace('Fournisseur Test &amp; Fils', 'Fournisseur &#x110000;')).erreur, /illisible/);
  assert.match(lireFactureXml(ciiTexte().replace('Fournisseur Test &amp; Fils', 'Fournisseur &#0;')).erreur, /illisible/);
});

test('M5 : devise étrangère sans montant en euros ; avoir (381 ou TTC négatif) en négatif sans case ; plus de 2 décimales signalé', () => {
  const usd = lireFactureXml(ciiTexte().replace('<ram:InvoiceCurrencyCode>EUR', '<ram:InvoiceCurrencyCode>USD').replace('currencyID="EUR"', 'currencyID="USD"')).facture;
  assert.match(usd.alertes.join(), /devise USD/);
  assert.equal(ficheFacture({ periode: null }, usd).montant_centimes, null);
  const avoir = lireFactureXml(ciiTexte().replace('<ram:TypeCode>380', '<ram:TypeCode>381')).facture;
  const f = ficheFacture({ periode: null, type_doc: 'logiciel' }, avoir);
  assert.deepEqual([f.montant_centimes, f.type_doc, f.confiance], [-14814, null, 0]);
  const negatif = lireFactureXml(ciiTexte().replace(/>123\.45</g, '>-123.45<').replace('>24.69<', '>-24.69<').replace('>148.14<', '>-148.14<')).facture;
  assert.equal(negatif.avoir, true);
  assert.equal(ficheFacture({}, negatif).montant_centimes, -14814);
  const dec = lireFactureXml(ciiTexte().replace('<ram:GrandTotalAmount>148.14', '<ram:GrandTotalAmount>148.141')).facture;
  assert.match(dec.alertes.join(), /TTC à plus de 2 décimales \(148\.141\)/);
  assert.match(texteFacture(dec), /Attention : TTC à plus de 2 décimales/);
  assert.equal(lireFactureXml(ciiTexte()).facture.alertes, undefined);
});

test('M6 : date impossible refusée ; racine sans l’espace de noms de la norme refusée', () => {
  assert.match(lireFactureXml(ciiTexte().replace('20261015', '20261345')).erreur, /incomplète.*date/);
  const ubl = lire('facture-ubl.xml').toString('utf8');
  assert.match(lireFactureXml(ubl.replace('2026-11-03', '2026-02-30')).erreur, /incomplète.*date/);
  assert.match(lireFactureXml(ubl.replace('xsd:Invoice-2"', 'xsd:Autre-2"')).erreur, /pas une facture/);
  assert.match(lireFactureXml(ciiTexte().replace('CrossIndustryInvoice:100"', 'Autre:100"')).erreur, /pas une facture/);
  assert.match(lireFactureXml('<Invoice><ID>1</ID></Invoice>').erreur, /pas une facture/);
});

test('M7 : clé du n° de TVA français contrôlée ; Luhn sur les 14 chiffres du SIRET', () => {
  assert.equal(sirenDe('FR32123456782'), null);
  assert.equal(sirenDe('FRAB123456782'), null);
  assert.equal(sirenDe('12345678200015'), null);
  assert.equal(sirenDe('12345678200002'), '123456782');
});

// 06/12 (2e relecture) : plafond total par PDF, devise en minuscules, date UBL avec fuseau, SIRET de La Poste
import { TOTAL_MAX } from '../api/_facturx.js';
test('plafond de 10 Mo décompressés pour tout le PDF : les XML suivants sont ignorés', () => {
  assert.equal(TOTAL_MAX, 1e7);
  const flux = (b) => Buffer.concat([Buffer.from(`<< /Type /EmbeddedFile /Filter /FlateDecode /Length ${b.length} >>\nstream\n`), b, Buffer.from('\nendstream\nendobj\n')]);
  const gros = zlib.deflateSync(Buffer.alloc(4.5e6, 32)), xml = zlib.deflateSync(Buffer.from(ciiTexte()));
  const pdf = (...l) => Buffer.concat([Buffer.from('%PDF-1.7\n'), ...l.map((b, i) => Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), flux(b)]))]);
  assert.equal(xmlsDuPdf(pdf(gros, gros, xml)).length, 3, '9 Mo + le XML : sous le plafond');
  assert.equal(xmlsDuPdf(pdf(gros, gros, gros, xml)).length, 2, 'le 3e gros flux dépasse : lui et la suite sont ignorés');
});
test('devise « eur » en minuscules = EUR ; date UBL avec fuseau acceptée ; SIRET de La Poste accepté', () => {
  const eur = lireFactureXml(ciiTexte().replace('<ram:InvoiceCurrencyCode>EUR', '<ram:InvoiceCurrencyCode>eur').replace('currencyID="EUR"', 'currencyID="eur"')).facture;
  assert.equal(eur.devise, 'EUR');
  assert.equal(eur.alertes, undefined);
  assert.equal(eur.tva, 2469);
  const ubl = lire('facture-ubl.xml').toString('utf8');
  assert.equal(lireFactureXml(ubl.replace('<cbc:IssueDate>2026-11-03', '<cbc:IssueDate>2026-01-15Z')).facture.date, '2026-01-15');
  assert.equal(lireFactureXml(ubl.replace('<cbc:IssueDate>2026-11-03', '<cbc:IssueDate>2026-01-15+01:00')).facture.date, '2026-01-15');
  assert.match(lireFactureXml(ubl.replace('<cbc:IssueDate>2026-11-03', '<cbc:IssueDate>2026-01-15T10')).erreur, /date/);
  assert.equal(sirenDe('35600000000010'), '356000000');
  assert.equal(sirenDe('35600000000011'), null);
});

test('G2 bis (relecture de 3a39d2b) : un flux coupé compte aussi dans le plafond de 10 Mo du PDF', () => {
  const coupe = zlib.deflateSync(Buffer.alloc(4.9e6, 32)).subarray(0, -20); // décompresse ~4,9 Mo puis s’arrête (flux abîmé)
  const bon = zlib.deflateSync(Buffer.from(ciiTexte()));
  assert.equal(xmlsDuPdf(Buffer.concat([pdfAvec(coupe), pdfAvec(bon)])).length, 1, 'un flux coupé ne bloque pas le XML suivant');
  assert.deepEqual(xmlsDuPdf(Buffer.concat([pdfAvec(coupe), pdfAvec(coupe), pdfAvec(bon)])), [], 'deux flux coupés épuisent le plafond : rien de plus n’est décompressé');
});
