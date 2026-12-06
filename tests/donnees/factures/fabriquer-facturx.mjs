// Fabrique tests/donnees/factures/facture-facturx.pdf (06/12/2026, COL10) : un PDF Factur-X minimal de test.
// Une page lisible + le XML CII de facture-cii.xml rangé dedans sous le nom factur-x.xml, comme l'exige Factur-X :
// fichier joint déclaré dans /Names /EmbeddedFiles et dans /AF du catalogue (/AFRelationship /Data, /Subtype /text#2Fxml),
// métadonnées XMP avec l'espace fx (DocumentFileName, DocumentType, ConformanceLevel), en-tête PDF 1.7.
// Lancer : node tests/donnees/factures/fabriquer-facturx.mjs (le PDF produit est gardé dans le dépôt).
import fs from 'node:fs';
import zlib from 'node:zlib';

const ICI = new URL('.', import.meta.url).pathname;
const xml = fs.readFileSync(ICI + 'facture-cii.xml');
const comprime = zlib.deflateSync(xml);

const texte = [
  'FACTURE FX-2026-0042 du 15/10/2026',
  'Fournisseur Test et Fils SAS - SIREN 123456782',
  'Client : Societe Cliente Test SARL',
  'Total HT 123,45 EUR - TVA 20 % 24,69 EUR - Total TTC 148,14 EUR'
];
const contenu = 'BT /F1 11 Tf 50 780 Td 14 TL\n' + texte.map((l) => `(${l}) Tj T*`).join('\n') + '\nET\n';

const xmp = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"><pdfaid:part>3</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance></rdf:Description>
<rdf:Description rdf:about="" xmlns:fx="urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#">
<fx:DocumentType>INVOICE</fx:DocumentType><fx:DocumentFileName>factur-x.xml</fx:DocumentFileName>
<fx:Version>1.0</fx:Version><fx:ConformanceLevel>BASIC WL</fx:ConformanceLevel></rdf:Description>
</rdf:RDF></x:xmpmeta>
<?xpacket end="w"?>`;

const objets = [
  '<< /Type /Catalog /Pages 2 0 R /Metadata 6 0 R /Names << /EmbeddedFiles << /Names [(factur-x.xml) 7 0 R] >> >> /AF [7 0 R] >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  Buffer.concat([Buffer.from(`<< /Length ${Buffer.byteLength(contenu)} >>\nstream\n`), Buffer.from(contenu), Buffer.from('\nendstream')]),
  Buffer.concat([Buffer.from(`<< /Type /Metadata /Subtype /XML /Length ${Buffer.byteLength(xmp)} >>\nstream\n`), Buffer.from(xmp), Buffer.from('\nendstream')]),
  '<< /Type /Filespec /F (factur-x.xml) /UF (factur-x.xml) /Desc (Factur-X) /AFRelationship /Data /EF << /F 8 0 R /UF 8 0 R >> >>',
  Buffer.concat([
    Buffer.from(`<< /Type /EmbeddedFile /Subtype /text#2Fxml /Filter /FlateDecode /Length ${comprime.length} /Params << /Size ${xml.length} /ModDate (D:20261015000000Z) >> >>\nstream\n`),
    comprime,
    Buffer.from('\nendstream')
  ])
];

const morceaux = [Buffer.from('%PDF-1.7\n%\xE2\xE3\xCF\xD3\n', 'latin1')];
let taille = morceaux[0].length;
const positions = [];
objets.forEach((o, i) => {
  positions.push(taille);
  const b = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), Buffer.isBuffer(o) ? o : Buffer.from(o), Buffer.from('\nendobj\n')]);
  morceaux.push(b);
  taille += b.length;
});
const xref = ['xref', `0 ${objets.length + 1}`, '0000000000 65535 f ', ...positions.map((p) => `${String(p).padStart(10, '0')} 00000 n `)].join('\n');
morceaux.push(Buffer.from(`${xref}\ntrailer\n<< /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${taille}\n%%EOF\n`));
fs.writeFileSync(ICI + 'facture-facturx.pdf', Buffer.concat(morceaux));
console.log('facture-facturx.pdf écrit');
