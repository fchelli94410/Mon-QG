// Étape 5 : lecture des pièces jointes des mails par le robot « Classement » (compta/preuves/pj.js). Données fictives.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zipStocke } from '../api/_sites.js';
import { lirePieceJointe, porteMontant, partiesMime, texteBureau, extDe, jugerPiecesJointes } from '../compta/preuves/pj.js';
import { montantsDuMail } from '../api/_compta_mails.js';

const B = (/** @type {string} */ s) => Buffer.from(s, 'utf8');
// outils factices : le PDF « lu » est son contenu en texte ; complet seulement s'il ne contient pas le mot SCAN
const outils = {
  pdf: (/** @type {Buffer} */ o) => ({ texte: o.toString('utf8'), complet: !o.toString('utf8').includes('SCAN') }),
  image: (/** @type {Buffer} */ o) => o.toString('utf8'),
};

test('tableur xlsx : nombres flottants lus au centime, chaînes partagées lues, numéros de chaîne ignorés', () => {
  const xlsx = zipStocke([
    { nom: 'xl/sharedStrings.xml', donnees: B('<sst><si><t>Facture</t></si><si><r><t>Total </t></r><r><t>TTC</t></r></si></sst>') },
    { nom: 'xl/worksheets/sheet1.xml', donnees: B('<worksheet><row><c t="s"><v>0</v></c><c s="2"><v>26.439999999999998</v></c><c><v>12</v></c></row></worksheet>') },
  ]);
  const t = texteBureau(xlsx);
  assert.match(t, /Facture/); assert.match(t, /Total TTC/); assert.match(t, /26,44/);
  const lu = lirePieceJointe(xlsx, 'xlsx', outils);
  assert.equal(lu.complet, true);
  assert.ok(porteMontant(lu, 2644)); assert.ok(porteMontant(lu, 1200), 'entier d\'un tableur lu comme montant (prudence : « trouvé »)');
});

test('document docx : morceaux d\'un même nombre collés (« 45 » + « ,95 »)', () => {
  const docx = zipStocke([{ nom: 'word/document.xml', donnees: B('<w:document><w:body><w:p><w:r><w:t>Montant : 45</w:t></w:r><w:r><w:t>,95 €</w:t></w:r></w:p></w:body></w:document>') }]);
  assert.ok(porteMontant(lirePieceJointe(docx, 'docx', outils), 4595));
});

test('mail joint (MIME) : corps en quoted-printable et HTML, PDF joint en base64 lu, mail joint dans le mail joint', () => {
  const pdf = Buffer.from('Facture Total 1 234,56 EUR').toString('base64');
  const interne = ['Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: quoted-printable', '', '<p>Re=C3=A7u&nbsp;: 45,95&nbsp;&euro;</p>'].join('\r\n');
  const eml = [
    'Subject: =?utf-8?B?' + Buffer.from('Votre reçu').toString('base64') + '?=',
    'Content-Type: multipart/mixed; boundary="XYZ"', '', 'préambule',
    '--XYZ', 'Content-Type: text/plain; charset=utf-8', '', 'Bonjour', '',
    '--XYZ', 'Content-Type: application/pdf; name="f.pdf"', 'Content-Transfer-Encoding: base64', 'Content-Disposition: attachment; filename="f.pdf"', '', pdf,
    '--XYZ', 'Content-Type: message/rfc822', '', interne,
    '--XYZ--', '',
  ].join('\r\n');
  const m = partiesMime(B(eml));
  assert.ok(m.textes.some((t) => t.includes('Votre reçu')));
  assert.deepEqual(m.pieces.map((p) => p.ext), ['pdf', 'eml']);
  const lu = lirePieceJointe(B(eml), 'eml', outils);
  assert.equal(lu.complet, true);
  assert.ok(porteMontant(lu, 123456, montantsDuMail), 'montant du PDF joint');
  assert.ok(porteMontant(lu, 4595, montantsDuMail), 'montant du mail joint dans le mail joint (HTML, entités)');
  assert.ok(!porteMontant(lu, 4596, montantsDuMail));
});

test('zip : chaque fichier lu ; un fichier non lu (ancien format, scan partiel) rend la lecture non complète, avec sa cause', () => {
  const z = zipStocke([{ nom: 'a.csv', donnees: B('date;montant\n2025-03-10;45') }, { nom: 'b.xls', donnees: B('\xd0\xcf') }, { nom: 'c.pdf', donnees: B('SCAN page') }]);
  const lu = lirePieceJointe(z, 'zip', outils);
  assert.equal(lu.complet, false);
  assert.deepEqual(lu.causes, ['format non lu (xls)', 'PDF scanné non lu en entier']);
  assert.ok(porteMontant(lu, 4500), 'montant entier d\'un export csv');
});

test('images : l\'OCR prouve un montant présent, jamais son absence ; format inconnu, fichier abîmé = non lus ; signature S/MIME ignorée', () => {
  const ticket = B('MAGASIN EXEMPLE ticket de caisse article quantité prix TOTAL 45,95 EUR merci de votre visite');
  assert.ok(porteMontant(lirePieceJointe(ticket, 'jpg', outils), 4595));
  assert.deepEqual(lirePieceJointe(ticket, 'jpg', outils).causes, ['image lue par OCR (absence non prouvée)']);
  assert.deepEqual(lirePieceJointe(B('45,95'), 'png', outils).causes, ['image sans texte lisible']);
  assert.deepEqual(lirePieceJointe(B('x'), 'heic', outils).causes, ['format non lu (heic)']);
  assert.deepEqual(lirePieceJointe(B('x'), 'zzz', outils).causes, ['format non lu (autre)'], 'extension inconnue jamais écrite au journal');
  assert.deepEqual(lirePieceJointe(B('pas un zip'), 'docx', outils).causes, ['pièce jointe abîmée ou protégée']);
  assert.deepEqual(lirePieceJointe(B('x'), 'p7s', outils), { textes: [], complet: true, causes: [] });
  assert.deepEqual(lirePieceJointe(B('texte'), 'pdf', { ...outils, pdf: () => ({ texte: 'Facture 12,00', complet: true, ocr: true }) }).causes, ['PDF lu par OCR (absence non prouvée)']);
  assert.equal(extDe('Facture Mars.PDF'), 'pdf'); assert.equal(extDe('sans extension'), '');
});

test('MIME mal formé : séparateur absent, fin absente ou aucune partie = non lu ; partie sans en-têtes lue ; nom en morceaux (RFC 2231) réuni', () => {
  const sans = ['Content-Type: multipart/mixed; boundary="XYZ"', '', 'Total 45,95', ''].join('\r\n');
  assert.equal(lirePieceJointe(B(sans), 'eml', outils).complet, false);
  const tronque = ['Content-Type: multipart/mixed; boundary="XYZ"', '', '--XYZ', 'Content-Type: text/plain', '', 'Total 45,95'].join('\r\n');
  assert.equal(lirePieceJointe(B(tronque), 'eml', outils).complet, false);
  const vide = ['Content-Type: multipart/mixed; boundary="XYZ"', '', '--XYZ--', ''].join('\r\n');
  assert.equal(lirePieceJointe(B(vide), 'eml', outils).complet, false);
  const nu = ['Content-Type: multipart/mixed; boundary="XYZ"', '', '--XYZ', '', 'Total 45,95', '--XYZ', 'Content-Type: application/octet-stream', "Content-Disposition: attachment; filename*0*=utf-8''fac; filename*1*=ture.csv", 'Content-Transfer-Encoding: base64', '', Buffer.from('a;12,50').toString('base64'), '--XYZ--', ''].join('\r\n');
  const lu = lirePieceJointe(B(nu), 'eml', outils);
  assert.equal(lu.complet, true);
  assert.ok(porteMontant(lu, 4595), 'partie sans en-têtes lue');
  assert.deepEqual(partiesMime(B(nu)).pieces.map((p) => p.ext), ['csv']);
});

test('bureautique : formule de cellule écartée, cellule vide auto-fermée, saut de page docx, image collée = non lu', () => {
  const xlsx = zipStocke([{ nom: 'xl/worksheets/sheet1.xml', donnees: B('<worksheet><row><c r="A1" s="1"/><c r="B1"><f>B2*1.2</f><v>45.95</v></c></row></worksheet>') }]);
  const t = texteBureau(xlsx);
  assert.ok(porteMontant(lirePieceJointe(xlsx, 'xlsx', outils), 4595), t);
  const docx = zipStocke([{ nom: 'word/document.xml', donnees: B('<w:p><w:r><w:t>Total 45,95</w:t><w:br w:type="page"/><w:t>12</w:t></w:r></w:p>') }]);
  assert.ok(porteMontant(lirePieceJointe(docx, 'docx', outils), 4595));
  const colle = zipStocke([{ nom: 'word/document.xml', donnees: B('<w:p><w:t>voir image</w:t></w:p>') }, { nom: 'word/media/image1.png', donnees: B('png') }]);
  assert.equal(lirePieceJointe(colle, 'docx', outils).complet, false);
});

test('robot : pièces jointes par ligne (pièce partagée lue une fois, temps, erreur, montant illisible)', async () => {
  const lus = [];
  const lire = async (a) => { lus.push(a.pj); if (a.pj === 'err') throw new Error('x'); return lirePieceJointe(B(a.pj === 'p1' ? 'Total 45,95' : 'rien'), 'txt', outils); };
  const r = [
    { id: 'a', completSiLues: true, aLire: [{ m: 'm', pj: 'p1' }] },
    { id: 'b', completSiLues: true, aLire: [{ m: 'm', pj: 'p1' }, { m: 'm', pj: 'p2' }] },
    { id: 'c', completSiLues: true, aLire: [{ m: 'm', pj: 'err' }] },
    { id: 'd', completSiLues: true, aLire: [{ m: 'm', pj: 'p2' }] },
    { id: 'e', completSiLues: true, aLire: [{ m: 'm', pj: 'p3' }] },
    { id: 'f', completSiLues: false, complet: false, aLire: [{ m: 'm', pj: 'p4' }] },
  ];
  await jugerPiecesJointes(r, new Map([['a', 4595], ['b', 1200], ['c', 1], ['d', 1200]]), lire, () => false);
  const v = Object.fromEntries(r.map((x) => [x.id, [x.avecMontant, x.complet, x.causes]]));
  assert.deepEqual(v.a, [1, false, undefined]);
  assert.deepEqual(v.b, [0, true, undefined]);
  assert.deepEqual(v.c, [0, false, { 'pièce jointe injoignable': 1 }]);
  assert.deepEqual(v.d, [0, true, undefined]);
  assert.deepEqual(v.e, [0, false, { 'montant illisible': 1 }], 'ligne sans montant connu : jamais finie');
  assert.deepEqual(v.f, [undefined, false, undefined]);
  assert.equal(lus.filter((x) => x === 'p1').length, 1, 'pièce partagée lue une fois');
  const t = [{ id: 'a', completSiLues: true, aLire: [{ m: 'm', pj: 'q' }] }];
  await jugerPiecesJointes(t, new Map([['a', 4595]]), lire, () => true);
  assert.deepEqual([t[0].complet, t[0].causes], [false, { temps: 1 }]);
});

test('bureautique : toute partie lue (commentaire, zone de texte, notes, pied odt) ou pièce non lue (morceau HTML) ; encodage de transfert inconnu = non lu', () => {
  const base = { nom: 'xl/worksheets/sheet1.xml', donnees: B('<worksheet><row><c><v>1</v></c></row></worksheet>') };
  for (const nom of ['xl/comments1.xml', 'xl/drawings/drawing1.xml']) {
    const lu = lirePieceJointe(zipStocke([base, { nom, donnees: B('<x><t>Total 45,95</t></x>') }, { nom: '[Content_Types].xml', donnees: B('<Types/>') }, { nom: 'xl/styles.xml', donnees: B('<styleSheet/>') }]), 'xlsx', outils);
    assert.equal(lu.complet, true, nom); assert.ok(porteMontant(lu, 4595), nom);
  }
  const odt = zipStocke([{ nom: 'mimetype', donnees: B('application/vnd.oasis.opendocument.text') }, { nom: 'content.xml', donnees: B('<text:p>Facture</text:p>') }, { nom: 'styles.xml', donnees: B('<style:footer><text:p>Total 45,95</text:p></style:footer>') }]);
  assert.ok(porteMontant(lirePieceJointe(odt, 'odt', outils), 4595), 'pied de page odt');
  const mht = zipStocke([{ nom: 'word/document.xml', donnees: B('<w:p><w:t>x</w:t></w:p>') }, { nom: 'word/afchunk.mht', donnees: B('Total 45,95') }]);
  assert.equal(lirePieceJointe(mht, 'docx', outils).complet, false);
  const uu = ['Content-Type: multipart/mixed; boundary="XYZ"', '', '--XYZ', 'Content-Type: text/plain', 'Content-Transfer-Encoding: x-uuencode', '', 'begin 644 f', '--XYZ--', ''].join('\r\n');
  assert.equal(lirePieceJointe(B(uu), 'eml', outils).complet, false);
  const finCollee = ['Content-Type: multipart/mixed; boundary="XYZ"', '', '--XYZ', 'Content-Type: text/plain', '', 'x', '--XYZ--suite'].join('\r\n');
  assert.equal(lirePieceJointe(B(finCollee), 'eml', outils).complet, false);
});
