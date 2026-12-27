// Lot FCI-31c-2a (plan /mnt/project-files/refaire-zero/fci/plan-31c2.md v2 relu « pro ») : notes de frais et relevés de km lus une
// fois en faits (compta/faits/note-frais.js, compta/faits/texte-office.js), entrée de documents « frais » (dossier {an} et ses
// sous-dossiers, fichiers hors motif listés non lus, couverture « aucune »), robot (texte par extension, catdoc, non lus) et MOYEN
// reportés du lot 31c-1. Données INVENTÉES (aucun montant, nom ni n° réel).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import zlib from 'node:zlib';
import fs from 'node:fs';
import { lireNoteFrais, faitsNoteFrais, lectureNoteFrais } from '../compta/faits/note-frais.js';
import { texteOffice, texteTableur, texteDocx } from '../compta/faits/texte-office.js';
import { entreeDe, rangerDocuments, listerDocuments, dossiersEntree, NON_LUS } from '../api/_compta_faits_documents.js';
import { telechargerReleve, compteSuivi } from '../api/_compta_journal.js';
const dossierEntree = (e, an) => dossiersEntree(e, an)[0].chemin; // lot achats-fci-dossiers-1 : liste de dossiers, un seul ici
import { texteDocument } from '../compta/preuves/charger.mjs';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const sha = (t) => createHash('sha256').update(t).digest('hex');

// ---------- petit zip (méthode deflate) pour fabriquer des docx / xlsm de test ----------
const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
function zip(fichiers) {
  const loc = [], cen = []; let off = 0;
  for (const [nom, contenu] of Object.entries(fichiers)) {
    const d = Buffer.from(contenu), z = zlib.deflateRawSync(d), n = Buffer.from(nom), c = crc(d);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt32LE(c, 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(n.length, 26);
    const e = Buffer.alloc(46); e.writeUInt32LE(0x02014b50, 0); e.writeUInt16LE(20, 4); e.writeUInt16LE(20, 6); e.writeUInt16LE(8, 10); e.writeUInt32LE(c, 16); e.writeUInt32LE(z.length, 20); e.writeUInt32LE(d.length, 24); e.writeUInt16LE(n.length, 28); e.writeUInt32LE(off, 42);
    loc.push(h, n, z); cen.push(e, n); off += 30 + n.length + z.length;
  }
  const cd = Buffer.concat(cen), fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(cen.length / 2, 8); fin.writeUInt16LE(cen.length / 2, 10); fin.writeUInt32LE(cd.length, 12); fin.writeUInt32LE(off, 16);
  return Buffer.concat([...loc, cd, fin]);
}
const c = (ref, v, s = false) => (s ? `<c r="${ref}" t="s"><v>${v}</v></c>` : `<c r="${ref}"><v>${v}</v></c>`);
const row = (n, cells) => `<row r="${n}">${cells.join('')}</row>`;
// relevé de km inventé : taux 0,500 €/km ; 2 trajets (10 + 7 km) = 8,50 €
const SS = ['Date', 'Kms', 'Description', 'TOTAL', 'Taux / Km :', 'client a', 'client b'];
const kmXlsm = ({ km2 = '7', total = '8.5', taux = '0.5', date2 = '45660', d1904 = false } = {}) => zip({
  '[Content_Types].xml': '<Types/>',
  'xl/workbook.xml': `<workbook><workbookPr${d1904 ? ' date1904="1"' : ''}/><sheets><sheet name="FRAIS" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
  'xl/sharedStrings.xml': `<sst>${SS.map((x) => `<si><t>${x}</t></si>`).join('')}</sst>`,
  'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${[
    row(15, [c('D15', 0, true), c('E15', 1, true), c('F15', 2, true), c('L15', 3, true)]),
    row(16, [c('D16', '45658'), c('E16', '10'), c('F16', 5, true), c('I16', '5'), c('L16', '5')]),
    row(17, [c('D17', '45659'), c('L17', '0')]),
    row(18, [c('D18', date2), c('E18', km2), c('F18', 6, true), c('I18', '3.5'), c('L18', '3.5')]),
    row(47, [c('L47', total)]),
    row(49, [c('H49', 4, true), c('I49', taux)]),
    row(50, [c('K50', 3, true), c('L50', total)])
  ].join('')}</sheetData></worksheet>`,
  'xl/vbaProject.bin': 'macro binaire ignorée'
}); // inventé
const docx = (paras) => zip({ '[Content_Types].xml': '<Types/>', 'word/document.xml': `<w:document><w:body>${paras.map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join('')}</w:body></w:document>` });

test('FCI31c2a-1 : relevé de km : cellules en cache lues, macros ignorées, Σ km × taux = total, dates du tableur', () => {
  const t = texteTableur(kmXlsm());
  assert.match(t, /^#date1904=0/);
  assert.ok(!t.includes('macro'));
  const lu = lireNoteFrais(t);
  assert.equal(lu.forme, 'releve-km');
  assert.deepEqual(lu.aProuver, []);
  assert.equal(lu.taux, 500); assert.equal(lu.total, 850); assert.equal(lu.kmTotal, 17); // inventé
  assert.deepEqual(lu.trajets.map((x) => [x.date, x.km]), [['2025-01-01', 10], ['2025-01-03', 7]]); // inventé
  const f = faitsNoteFrais({ texte: t, octetsSha: sha('x'), nom: '2025-01 - Frais km janvier 2025 - FCI.xlsm', id: 'i' });
  const l = lectureNoteFrais(f.faits);
  assert.equal(l.mois, '2025-01'); assert.equal(l.total, 850); assert.equal(l.km, 17); assert.equal(l.lignes.length, 2); // inventé
  assert.ok(!JSON.stringify(f.faits).includes('client'), 'aucune description (client) dans les faits');
  // système 1904
  assert.equal(lireNoteFrais(texteTableur(kmXlsm({ d1904: true }))).trajets[0].date, '2029-01-02');
});

test('FCI31c2a-2 : relevé de km : contrôles (total, km non entier, taux, plusieurs mois, sans taux)', () => {
  const ko = (o, re) => assert.ok(lireNoteFrais(texteTableur(kmXlsm(o))).aProuver.some((m) => re.test(m)), String(re));
  ko({ total: '8.51' }, /km × taux/); // inventé
  ko({ km2: '7.5' }, /non entier/);
  ko({ taux: '0.5005' }, /taux/);
  ko({ date2: '45700' }, /plusieurs mois/);
  ko({ total: '8.5555' }, /total imprimé illisible/); // inventé (lot 31c-2a bis : 3 décimales lues, 4 illisibles)
  assert.ok(lireNoteFrais('#date1904=0\nA1=x').aProuver.some((m) => /forme non reconnue/.test(m)));
});

const NOTE_DOC = 'FRAIS FCI 01/2025\nCheque :\n15/01 Repas client 12.50\n16/01 Transport\n3\n22/01 Fourniture 4.5\n29/01/25 Poste 2 22.00'; // inventé
test('FCI31c2a-3 : note de frais (.doc) : en-tête, lignes, total = dernier montant, Σ lignes = total', () => {
  const lu = lireNoteFrais(NOTE_DOC);
  assert.equal(lu.forme, 'note'); assert.deepEqual(lu.aProuver, []);
  assert.equal(lu.mois, '2025-01'); assert.equal(lu.total, 2200); // inventé
  assert.deepEqual(lu.lignes.map((l) => [l.date, l.montant, l.libelle]), [['2025-01-15', 1250, 'Repas client'], ['2025-01-16', 300, 'Transport'], ['2025-01-22', 450, 'Fourniture'], ['2025-01-29', 200, 'Poste']]); // inventé
  const f = faitsNoteFrais({ texte: NOTE_DOC, octetsSha: sha('n'), nom: '2025-01 - Note de frais janvier 2025 - FCI.doc', id: 'i' });
  const l = lectureNoteFrais(f.faits);
  assert.equal(l.forme, 'note'); assert.equal(l.mois, '2025-01'); assert.equal(l.total, 2200); assert.equal(l.lignes.length, 4); // inventé
  assert.ok(f.faits.every(([, v]) => Number.isInteger(v.montant ?? 0)));
});

test('FCI31c2a-4 : note de frais (.docx) : « 6 .10 » et « 101. » = montants corrigés, acceptés seulement si Σ = total', () => {
  const t = texteDocx(docx(['Frais octobre 2025 (virement)', '04/10/25', 'Repas', '101.', '05/10/25', 'Transport', '6 .10', '30/10/25', 'Péage', '2.90', '110.00 €'])); // inventé
  const lu = lireNoteFrais(t);
  assert.deepEqual(lu.aProuver, []); assert.equal(lu.mois, '2025-10'); assert.equal(lu.total, 11000); // inventé
  assert.deepEqual(lu.lignes.map((l) => [l.montant, l.corrige]), [[10100, true], [610, true], [290, false]]); // inventé
  const f = faitsNoteFrais({ texte: t, octetsSha: sha('d'), nom: 'n', id: 'i' });
  assert.deepEqual(f.faits.filter(([, v]) => v.champs.etiquette === 'depense').map(([, v]) => v.champs.corrige), [1, 1, 0]);
  // somme différente : document à prouver, « montant corrigé non confirmé »
  const k = lireNoteFrais(t.replace('110.00 €', '111.00 €')); // inventé
  assert.ok(k.aProuver.some((m) => /montant corrigé non confirmé/.test(m)));
  assert.ok(lireNoteFrais('FRAIS FCI 01/2025\n15/01 Repas 1.00\n16/01 Taxi 2.00\n4.00').aProuver.some((m) => /^somme des lignes différente/.test(m))); // inventé
});

test('FCI31c2a-5 : note : lignes illisibles, total absent, en-tête absent ou double, montant hors ligne', () => {
  const ko = (t, re) => assert.ok(lireNoteFrais(t).aProuver.some((m) => re.test(m)), String(re));
  ko('FRAIS FCI 01/2025\n15/01 Repas\n16/01 Taxi 2.00 3.00', /sans montant/); // inventé
  ko('FRAIS FCI 01/2025\n15/01 Repas 1.00', /total imprimé non lu/); // inventé
  ko('FRAIS FCI 01/2025\n35/01 Repas 1.00\n16/01 Taxi 2.00 3.00', /date d'une ligne illisible/); // inventé
  ko('FRAIS FCI 01/2025\n15/01 Repas 1.00 2.00 3.00', /plusieurs montants/); // inventé
  ko('FRAIS FCI 01/2025 5.00\n15/01 Repas 1.00 1.00', /hors d'une ligne/); // inventé
  ko('FRAIS FCI 01/2025 Frais FCI 02/2025\n15/01 Repas 1.00 1.00', /en-tête/); // inventé
  ko('Déplacements de mars\n15/03 Paris', /forme non reconnue/);
  ko('Frais de mars\n15/03 Repas 1.00 1.00', /forme non reconnue/); // inventé (31c-2a bis : « 15/03 » n'est jamais une année)
  ko('', /texte vide/);
  // relecture 1 (MOYEN 1) : date sans année hors du mois imprimé, ou après le mois : jamais devinée
  // lot 31c-2a bis : date sans année hors du mois imprimé = ligne gardée SANS date (jamais une année supposée)
  assert.deepEqual(lireNoteFrais('FRAIS FCI 12/2025\n02/01 Repas 1.00\n03/12 Taxi 2.00 3.00').lignes.map((l) => [l.date, l.jour]), [[null, '02/01'], ['2025-12-03', undefined]]); // inventé
  ko('Frais mars 2025\n01/04/25 Repas 1.00\n03/03 Taxi 2.00 3.00', /après la période imprimée/); // inventé
  assert.deepEqual(lireNoteFrais('Frais octobre 2025\n13/09/25 Fourniture 1.00\n03/10 Taxi 2.00 3.00').aProuver, []); // inventé : dépense du mois précédent datée avec son année
  // OCR : jamais une preuve
  assert.ok(faitsNoteFrais({ texte: NOTE_DOC, octetsSha: sha('n'), nom: 'n', id: 'i', origine: 'ocr' }).aProuver.some((m) => /OCR/.test(m)));
});

// ---------- entrée « frais » ----------
test('FCI31c2a-6 : entrée frais : dossier {an}, sous-dossiers, motif, couverture aucune, aucun chiffre fixe', () => {
  const e = entreeDe('FCI', 'frais');
  assert.deepEqual([e.lecteur, e.compte, e.couverture, e.familles, e.sousDossiers, e.listerTout], ['note-frais', 'fci-ca-courant', 'aucune', [7], true, true]);
  assert.equal(dossierEntree(e, 2027), '214 - Factures fournisseurs et frais/FRAIS 2027');
  assert.ok(!/20\d\d/.test(e.dossier), 'année jamais écrite en config');
  const m = new RegExp(e.motif);
  for (const n of ['2025-01 - Frais km janvier 2025 - FCI.xlsm', '2025-01 - Note de frais janvier 2025 - FCI.doc', '2025-03 - Déplacements mars 2025 - FCI.docx', '2025-08 - Note de frais août 2025 - FCI.pdf']) assert.ok(m.test(n), n);
  for (const n of ['2025-01-21 - Microsoft 365 - FCI.pdf', '2025-07 - Justificatifs note de frais juin-juillet 2025 - FCI.pdf']) assert.ok(!m.test(n), n);
  assert.deepEqual(NON_LUS, ['format non lu', 'outil absent', 'fichier illisible']);
});

const graph = (arbre, parentDe = {}) => {
  const vus = [];
  const f = async (u) => {
    const x = decodeURIComponent(String(u)); vus.push(x);
    const m = /root:\/(.*):\/children/.exec(x);
    if (m) {
      const n = arbre[m[1]];
      if (!n) return new Response('', { status: 404 });
      return new Response(JSON.stringify({ value: [...(n.dossiers || []).map((d) => ({ name: d, id: `d-${d}`, folder: {} })), ...(n.fichiers || []).map(([nom, id]) => ({ name: nom, id, file: {} }))] }), { status: 200 });
    }
    const it = /items\/([^?/]+)\?\$select=name,parentReference/.exec(x);
    if (it) return new Response(JSON.stringify({ name: parentDe[it[1]][1], parentReference: { path: `/drive/root:/${parentDe[it[1]][0]}` } }), { status: 200 });
    return new Response(Buffer.from('contenu'), { status: 200 });
  };
  return { f, vus };
};

test('FCI31c2a-7 : liste : dossier de l\'exercice + sous-dossiers d\'un niveau ; hors motif rendus à part ; téléchargement limité à un niveau', async () => {
  const e = entreeDe('FCI', 'frais'), cpt = compteSuivi(e.compte), base = `${cpt.racine}/${dossierEntree(e, 2025)}`;
  const km = '2025-01 - Frais km janvier 2025 - FCI.xlsm', just = '2025-01-21 - Facture - FCI.pdf';
  const avant = globalThis.fetch;
  try {
    let g = graph({ [base]: { dossiers: ['0125', '0225'], fichiers: [] }, [`${base}/0125`]: { fichiers: [[km, 'k1'], [just, 'j1']] }, [`${base}/0225`]: { fichiers: [] } });
    globalThis.fetch = g.f;
    const l = await listerDocuments('at', 2025, 'FCI', 'frais');
    assert.deepEqual(l.fichiers.map((x) => x.id), ['k1']);
    assert.deepEqual(l.horsMotif, [{ id: 'j1', nom: just }]);
    assert.ok(!g.vus.some((u) => /FRAIS 2026|FRAIS 2024/.test(u)), 'seul le dossier de l\'exercice');
    // téléchargement : le dossier ou un sous-dossier direct ; deux niveaux, autre exercice ou autre dossier refusés
    for (const [p, bon] of [[`${base}/0125`, true], [base, true], [`${base}/0125/x`, false], [`${cpt.racine}/${dossierEntree(e, 2024)}/0125`, false], [`${base}0125`, false]]) {
      g = graph({}, { k1: [p, km] }); globalThis.fetch = g.f;
      const t = telechargerReleve('at', e.compte, 'k1', false, e.motif, dossierEntree(e, 2025), true);
      if (bon) assert.equal((await t).nom, km, p); else await assert.rejects(t, /hors des relevés/, p);
    }
    // sans « un niveau » (entrée pret-pge) : sous-dossier toujours refusé
    g = graph({}, { k1: [`${base}/0125`, km] }); globalThis.fetch = g.f;
    await assert.rejects(telechargerReleve('at', e.compte, 'k1', false, e.motif, dossierEntree(e, 2025)), /hors des relevés/);
  } finally { globalThis.fetch = avant; }
});

const serveur = (textes, fichiers, horsMotif = []) => {
  const faits = creerFaits(stockageMemoire());
  return { faits, d: { faits, lister: async () => ({ ok: true, fichiers, horsMotif }), telecharger: async (_, id) => ({ empreinte: sha(textes[id]) }), classement: async () => ({ ok: true }), maintenant: new Date('2026-12-21T00:00:00Z') } };
};

test('FCI31c2a-8 : jeu documents-fci-frais : lus, non lus avec raison, hors motif, aucun trou, 2e passage sans lecture', async () => {
  const textes = { n: NOTE_DOC, k: texteTableur(kmXlsm()), x: 'binaire' };
  const fichiers = [{ id: 'k', nom: '2025-01 - Frais km janvier 2025 - FCI.xlsm' }, { id: 'n', nom: '2025-01 - Note de frais janvier 2025 - FCI.doc' }, { id: 'x', nom: '2025-02 - Note de frais février 2025 - FCI.doc' }];
  const hors = [{ id: 'j', nom: '2025-01-21 - Facture - FCI.pdf' }];
  const s = serveur(textes, fichiers, hors);
  const env = { documents: [{ id: 'k', empreinte: sha(textes.k), texte: textes.k }, { id: 'n', empreinte: sha(textes.n), texte: textes.n }, { id: 'x', empreinte: sha(textes.x), nonLu: 'outil absent' }] };
  const r = await rangerDocuments('at', 2025, env, s.d, 'FCI', 'frais');
  assert.equal(r.ok, true, r.erreur); assert.equal(r.documents, 2); assert.equal(r.lus, 2); assert.equal(r.aProuver, 0); assert.equal(r.trous, 0);
  assert.equal(r.nonLus, 1); assert.equal(r.horsMotif, 1); assert.equal(r.complet, false, 'un fichier non lu = incomplet');
  const j = (await s.faits.jeuActif('documents-fci-frais', 2025)).valeur;
  assert.deepEqual(j.non_lus, [{ id: 'x', nom: fichiers[2].nom, raison: 'non lu : outil absent' }]);
  assert.match(j.hors_motif[0].raison, /non lu : nom hors motif/);
  assert.deepEqual(j.docs.map((d) => [d.forme, d.mois, d.lignes]), [['releve-km', '2025-01', 2], ['note', '2025-01', 4]]);
  assert.deepEqual(j.trous, []); assert.deepEqual(j.couverture, []);
  // 1er appel du passage suivant : le non lu est redemandé, les lus ne le sont pas ; tous lus = complet
  const r2 = await rangerDocuments('at', 2025, { documents: env.documents.map(({ id, empreinte }) => ({ id, empreinte })) }, s.d, 'FCI', 'frais');
  assert.deepEqual(r2.aLire, [sha(textes.x)]);
  const s3 = serveur(textes, fichiers.slice(0, 2));
  await rangerDocuments('at', 2025, { documents: env.documents.slice(0, 2) }, s3.d, 'FCI', 'frais');
  const r3 = await rangerDocuments('at', 2025, { documents: env.documents.slice(0, 2).map(({ id, empreinte }) => ({ id, empreinte })) }, s3.d, 'FCI', 'frais');
  assert.equal(r3.lus, 0); assert.equal(r3.complet, true); assert.equal(r3.ecrites, 0);
  // mois du nom différent du mois imprimé : à prouver
  const s4 = serveur(textes, [{ id: 'n', nom: '2025-02 - Note de frais février 2025 - FCI.doc' }]);
  const r4 = await rangerDocuments('at', 2025, { documents: [env.documents[1]] }, s4.d, 'FCI', 'frais');
  assert.equal(r4.aProuver, 1); assert.equal(r4.complet, false);
  // lot 31c-2a bis : raisons comptées par phrase fixe (journal du robot, sans nom ni montant) ; note de deux mois nommée par l'un des deux
  assert.deepEqual(r4.raisons, { 'mois du nom du fichier différent du mois imprimé': 1 });
  const deux = 'Frais FCI JUIN juillet 25\n05/06 Repas 1.00\n18/07 Taxi 2.00 3.00'; // inventé
  for (const nom of ['2025-06 - Note de frais juin et juillet 2025 - FCI.doc', '2025-07 - Note de frais juin-juillet 2025 - FCI.doc']) {
    const s5 = serveur({ ...textes, d: deux }, [{ id: 'd', nom }]);
    const r5 = await rangerDocuments('at', 2025, { documents: [{ id: 'd', empreinte: sha(deux), texte: deux }] }, s5.d, 'FCI', 'frais');
    assert.equal(r5.aProuver, 0, JSON.stringify(r5.raisons)); assert.deepEqual(r5.raisons, {});
  }
  // raison hors liste, ou texte + nonLu : refusé
  for (const bad of [{ id: 'x', empreinte: sha(textes.x), nonLu: 'autre' }, { id: 'x', empreinte: sha(textes.x), nonLu: 'outil absent', texte: 't' }]) {
    assert.equal((await rangerDocuments('at', 2025, { documents: [bad] }, serveur(textes, fichiers).d, 'FCI', 'frais')).ok, false);
  }
});

test('FCI31c2a-9 : robot : texte par extension ; .doc par catdoc ; outil absent, format non lu, illisible ; jamais un texte vide', () => {
  const o = { pdf: () => 'texte du pdf assez long pour ne pas être un scan '.repeat(10), ocr: () => 'ocr', doc: () => 'texte doc' };
  assert.deepEqual(texteDocument(Buffer.from('x'), 'a.doc', o), { texte: 'texte doc' });
  assert.equal(texteDocument(kmXlsm(), 'a.xlsm', o).texte.startsWith('#date1904=0'), true);
  assert.match(texteDocument(docx(['Frais octobre 2025']), 'a.docx', o).texte, /Frais octobre/);
  assert.deepEqual(texteDocument(Buffer.from('a;b'), 'a.csv', o), { texte: 'a;b' });
  assert.deepEqual(texteDocument(Buffer.from('x'), 'a.xls', o), { nonLu: 'format non lu' });
  assert.deepEqual(texteDocument(Buffer.from('x'), 'a.doc', { doc: () => { const e = new Error('x'); /** @type {any} */ (e).code = 'ENOENT'; throw e; } }), { nonLu: 'outil absent' });
  assert.deepEqual(texteDocument(Buffer.from('x'), 'a.doc', { doc: () => '  ' }), { nonLu: 'fichier illisible' });
  assert.deepEqual(texteDocument(Buffer.from('pas un zip'), 'a.docx', o), { nonLu: 'fichier illisible' });
  assert.deepEqual(texteDocument(Buffer.from('  '), 'a.csv', o), { nonLu: 'fichier illisible' }); // relecture 1 (MOYEN 2)
  assert.deepEqual(texteDocument(docx([]), 'a.docx', o), { nonLu: 'fichier illisible' });
  // texte supprimé en suivi des modifications : non lu
  const del = zip({ 'word/document.xml': '<w:document><w:body><w:p><w:del w:id="1"><w:r><w:delText>supprime</w:delText></w:r></w:del><w:r><w:t>garde</w:t></w:r></w:p></w:body></w:document>' });
  assert.equal(texteDocx(del), 'garde');
  assert.throws(() => texteOffice(Buffer.from('x'), 'pptx'), /format non lu/);
  const src = fs.readFileSync(new URL('../.github/workflows/compta-journal.yml', import.meta.url), 'utf8');
  assert.match(src, /apt-get install[^\n]*catdoc/);
  const ch = fs.readFileSync(new URL('../compta/preuves/charger.mjs', import.meta.url), 'utf8');
  assert.match(ch, /&entree=\$\{encodeURIComponent\(e\.id\)\}&an=\$\{an\}/);
});

// ---------- MOYEN reportés du lot 31c-1 ----------
const TABLEAU_SANS_LIGNE = `ANNEXE TABLEAU D’AMORTISSEMENT
Votre Prêt numéro 99990000004321 doit faire l’objet d’un remboursement selon une périodicité mensuelle, le 4 de chaque mois, à compter
du 04/11/2024 jusqu’au 04/02/2025 selon l’échéancier suivant :`; // inventé
test('FCI31c2a-10 : contrat : tableau lu sans ligne = exercice incomplet ; entrée contrat sans fichier = trou « document absent »', async () => {
  const nom = '2021-05-04 - Avenant PGE CA avec tableau d\'amortissement - FCI.pdf';
  const s = serveur({ a: TABLEAU_SANS_LIGNE }, [{ id: 'a', nom }]);
  const r = await rangerDocuments('at', 2025, { documents: [{ id: 'a', empreinte: sha(TABLEAU_SANS_LIGNE), texte: TABLEAU_SANS_LIGNE }] }, s.d, 'FCI', 'pret-pge');
  assert.equal(r.aProuver, 1); assert.equal(r.complet, false);
  const s2 = serveur({}, []);
  const r2 = await rangerDocuments('at', 2025, { documents: [] }, s2.d, 'FCI', 'pret-pge');
  assert.equal(r2.complet, false); assert.equal(r2.trous, 1);
  assert.equal((await s2.faits.jeuActif('documents-fci-pret-pge', 2025)).valeur.trous[0].raison, 'document absent');
});

test('FCI31c2a-11 : aucune valeur propre à l\'utilisateur dans le code des lecteurs', () => {
  for (const f of ['../compta/faits/note-frais.js', '../compta/faits/texte-office.js']) {
    const src = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.ok(!/\b20\d\d\b/.test(src.replace(/\/\/.*$/gm, '')), `${f} : aucune année fixe`);
    assert.ok(!/FCI|Chelli|franck/i.test(src.replace(/\/\/.*$/gm, '')), `${f} : aucun nom`);
  }
});

// ---------- lot 31c-2a bis : formes vues sur les vraies notes et relevés 2025 (valeurs inventées) ----------
const kmDeuxFeuilles = (total) => zip({
  '[Content_Types].xml': '<Types/>',
  'xl/workbook.xml': '<workbook><sheets><sheet name="FRAIS" sheetId="1" r:id="rId1"/><sheet name="CLIENTS" sheetId="2" r:id="rId2"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
  'xl/sharedStrings.xml': `<sst>${[...SS, 'Repas', 'Transport'].map((x) => `<si><t>${x}</t></si>`).join('')}</sst>`,
  'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${[
    row(15, [c('D15', 0, true), c('E15', 1, true), c('F15', 2, true), c('L15', 3, true)]),
    row(16, [c('D16', '45658'), c('E16', '10'), c('L16', '5.95')]),
    row(18, [c('D18', '45660'), c('E18', '7'), c('L18', '4.165')]),
    row(49, [c('H49', 4, true), c('I49', '0.595')]),
    row(50, [c('K50', 3, true), c('L50', total)])
  ].join('')}</sheetData></worksheet>`,
  // feuille « clients » : colonnes Kms / Description / … / Transport (D) / Repas (E) : jamais lue comme des trajets
  'xl/worksheets/sheet2.xml': `<worksheet><sheetData>${[
    row(1, [c('A1', 1, true), c('B1', 2, true), c('D1', 8, true), c('E1', 7, true)]),
    row(16, [c('A16', '50'), c('B16', 5, true)]),
    row(60, [c('A60', '44'), c('B60', 6, true), c('E60', 7, true)])
  ].join('')}</sheetData></worksheet>`
}); // inventé

test('FCI31c2a-bis-1 : relevé de km : seule la feuille de l\'en-tête est lue ; total au millième imprimé arrondi au centime', () => {
  const lu = lireNoteFrais(texteTableur(kmDeuxFeuilles('10.115'))); // inventé : 17 km × 0,595
  assert.deepEqual(lu.aProuver, []);
  assert.equal(lu.total, 1012); assert.equal(lu.totalMillieme, 10115); assert.equal(lu.kmTotal, 17); // inventé
  assert.deepEqual(lu.trajets.map((t) => [t.date, t.km]), [['2025-01-01', 10], ['2025-01-03', 7]]);
  const f = faitsNoteFrais({ texte: texteTableur(kmDeuxFeuilles('10.115')), octetsSha: sha('k2'), nom: 'n', id: 'i' }); // inventé
  const k = f.faits.find(([, v]) => v.champs.etiquette === 'releve-km')[1];
  assert.equal(k.montant, 1012); assert.equal(k.champs.total_millieme, 10115); // inventé
  assert.ok(lireNoteFrais(texteTableur(kmDeuxFeuilles('10.116'))).aProuver.some((m) => /km × taux/.test(m))); // inventé
  assert.ok(lireNoteFrais(texteTableur(kmDeuxFeuilles('10.1155'))).aProuver.some((m) => /total imprimé illisible/.test(m))); // inventé
  assert.ok(lireNoteFrais(texteTableur(kmDeuxFeuilles('10.114999999999998'))).aProuver.length === 0); // inventé : bruit de virgule flottante du tableur
});

test('FCI31c2a-bis-2 : en-têtes : année sur 2 chiffres, mois abrégé, deux mois, « Déplacement » ; « Virement le » n\'est pas une dépense', () => {
  const a = lireNoteFrais('FRAIS FCI mars 25\nVirement le 31/03\n06/03 Repas 2.10\n07/03 Taxi 1.00 3.10'); // inventé
  assert.deepEqual(a.aProuver, []); assert.equal(a.mois, '2025-03'); assert.equal(a.virement, '31/03');
  assert.deepEqual(a.lignes.map((l) => [l.date, l.montant]), [['2025-03-06', 210], ['2025-03-07', 100]]); // inventé
  const f = faitsNoteFrais({ texte: 'FRAIS FCI mars 25\nVirement le 31/03\n06/03 Repas 2.10\n07/03 Taxi 1.00 3.10', octetsSha: sha('v'), nom: 'n', id: 'i' }); // inventé
  assert.equal(f.faits.find(([, v]) => v.champs.etiquette === 'note')[1].champs.virement_imprime, '31/03');
  assert.equal(lireNoteFrais('FRAIS FCI DEC 25\n02/12 Repas 1.00 1.00').mois, '2025-12'); // inventé
  assert.equal(lireNoteFrais('Frais fevr. 2025\n02/02 Repas 1.00 1.00').mois, '2025-02'); // inventé
  const d = lireNoteFrais('Frais FCI JUIN juillet 25\n05/06 Repas 1.00\n18/07 Taxi 2.00 3.00'); // inventé
  assert.deepEqual(d.aProuver, []); assert.deepEqual(d.moisImprimes, ['2025-06', '2025-07']);
  assert.deepEqual(d.lignes.map((l) => l.date), ['2025-06-05', '2025-07-18']);
  assert.deepEqual(lireNoteFrais('Note de frais juin-juillet 2025\n05/06 Repas 1.00 1.00').moisImprimes, ['2025-06', '2025-07']); // inventé
  assert.equal(lireNoteFrais('Déplacement mai  2025\n12/05 Repas 1.00 1.00').mois, '2025-05'); // inventé
  assert.ok(lireNoteFrais('Frais FCI JUIN juillet 25\n02/08/25 Taxi 2.00 2.00').aProuver.some((m) => /après la période imprimée/.test(m))); // inventé
  assert.ok(lireNoteFrais('Frais juillet juin 2025\n02/07 Taxi 2.00 2.00').aProuver.some((m) => /forme non reconnue/.test(m))); // inventé : mois à l'envers
  const l = lectureNoteFrais(faitsNoteFrais({ texte: 'Frais FCI JUIN juillet 25\n05/06 Repas 1.00\n18/07 Taxi 2.00 3.00', octetsSha: sha('d2'), nom: 'n', id: 'i' }).faits); // inventé
  assert.deepEqual(l.moisImprimes, ['2025-06', '2025-07']); assert.equal(l.mois, '2025-06');
});

test('FCI31c2a-bis-3 : espace insécable dans « 6 .10 » ; date sans année hors des mois imprimés gardée sans date, jamais supposée', () => {
  const t = texteDocx(docx(['Frais octobre 2025 (virement)', '05/10/25', 'Transport', '6\u00a0.10', '30/10/25', 'Péage', '2.90', '9.00 €'])); // inventé
  const lu = lireNoteFrais(t);
  assert.deepEqual(lu.aProuver, []); assert.deepEqual(lu.lignes.map((l) => [l.montant, l.corrige]), [[610, true], [290, false]]); // inventé
  const n = 'FRAIS FCI DEC 25\n03/09 Fourniture 1.00\n02/12 Repas 2.00\nTotal 3.00'; // inventé
  const k = lireNoteFrais(n);
  assert.deepEqual(k.aProuver, []);
  assert.deepEqual(k.lignes.map((x) => [x.date, x.jour, x.montant]), [[null, '03/09', 100], ['2025-12-02', undefined, 200]]); // inventé
  const f = faitsNoteFrais({ texte: n, octetsSha: sha('j'), nom: 'n', id: 'i' });
  const dep = f.faits.filter(([, v]) => v.champs.etiquette === 'depense').map(([, v]) => v);
  assert.equal('date' in dep[0], false); assert.equal(dep[0].champs.jour_imprime, '03/09');
  const st = stockageMemoire(); const fa = creerFaits(st);
  assert.doesNotThrow(() => fa.verifierFait ? fa.verifierFait(dep[0]) : null);
  const l = lectureNoteFrais(f.faits);
  assert.deepEqual(l.lignes.map((x) => [x.date, x.jour]), [[null, '03/09'], ['2025-12-02', null]]);
  assert.ok(lireNoteFrais('FRAIS FCI DEC 25\n31/02 Fourniture 1.00 1.00').aProuver.some((m) => /illisible/.test(m))); // inventé : jour impossible
});
