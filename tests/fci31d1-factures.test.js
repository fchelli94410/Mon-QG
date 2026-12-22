// Lot FCI-31d-1 (plan /mnt/project-files/refaire-zero/fci/plan-31d.md v2.1 « pro ») : factures émises lues en faits, contrôles de
// lecture et d'ensemble (copie, n° en double, doublon possible, autre exercice, séquence). Textes et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lireFactureEmise, faitsFactureEmise, lectureFactureEmise, nomFactureEmise, controlesEnsemble, montantImprime, RAISONS_FACTURES as R } from '../compta/faits/facture-emise.js';
import { entreeDe, rangerDocuments, LECTEURS } from '../api/_compta_faits_documents.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { chiffresSociete } from '../api/_config.js';

const sha = (s) => createHash('sha256').update(s).digest('hex');
const E0 = entreeDe('FCI', 'ventes'), E = { ...E0, siren: chiffresSociete('fci').siren }; // siren « societe » = fiche de la société
const SIREN = String(E.siren).replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3');
const O = { siren: E.siren, taux: E.taux };

/** modèle tableur, texte « -layout » @param {any} p */
const tableur = (p) => [
  ' EMETTEUR - 1 rue Exemple - 00000 Ville',
  `                                                   ${p.client ?? 'CLIENT ALPHA'}`,
  '                                                   2 rue du Client',
  '                                                   99999 Ailleurs',
  '                                    FACTURE',
  '        Date                 Numéro de facture              Votre référence',
  `        ${p.date ?? '12/03/2025'}            ${p.n ?? '101'}                     ${p.ref ?? 'REF0001'}`,
  '                              Prestation en Régie',
  '   Base HT        Taux TVA      Montant TVA            Total HT           ' + (p.ht ?? '1,234.50 €'), // inventé
  `   ${p.ht ?? '1,234.50 €'}       ${p.taux ?? '20.00'}       999.99 €             Total TVA          ${p.tva ?? '246.90 €'}`, // inventé
  `                                                         Total TTC          ${p.ttc ?? '1 481.40 €'}`, // inventé
  'Règlement : a reception de facture',
  `   EURL au capital - Siren ${p.siren ?? SIREN} 000 17 - RCS`
].join('\n');

/** modèle « FACTURE N° » @param {any} p */
const modele2 = (p) => [
  ' EMETTEUR CONSULTING                                   FACTURE N°' + (p.n ?? '102'),
  ' 1 rue Exemple                        Date d’émission : ' + (p.date ?? '15/04/2025'),
  '                                      Référence client : REF0002',
  '                                                     Facturé à :',
  '                                                       CLIENT BETA',
  '                                          3 rue Beta',
  '   Désignation        Quantité     Prix unitaire HT        Montant HT',
  '  Prestation',
  '                         3           100,00 EUR           300,00 EUR', // inventé
  '                                       TVA (20%)             60,00 EUR', // inventé
  '                                        Total TTC           360,00 EUR', // inventé
  `   EMETTEUR - SIREN : ${SIREN} 00017 - RCS`
].join('\n');

test('FCI31d1-1 : montants imprimés (séparateurs de milliers et décimale)', () => {
  assert.equal(montantImprime('1,234.50 €'), 123450); // inventé
  assert.equal(montantImprime('1 234.50'), 123450); // inventé
  assert.equal(montantImprime('1 234,50 EUR'), 123450); // inventé
  assert.equal(montantImprime('1234.50'), 123450); // inventé
  assert.equal(montantImprime('abc'), null);
});

test('FCI31d1-2 : modèle tableur lu (n°, date, client, référence, HT, TVA, TTC, taux)', () => {
  const lu = lireFactureEmise(tableur({}), O);
  assert.deepEqual(lu.aProuver, []);
  assert.deepEqual([lu.numero, lu.date, lu.client, lu.reference, lu.ht, lu.tva, lu.ttc, lu.taux], ['101', '2025-03-12', 'CLIENT ALPHA', 'REF0001', 123450, 24690, 148140, 2000]);
});

test('FCI31d1-3 : modèle « FACTURE N° » (HT = seule valeur de la colonne Montant HT)', () => {
  const lu = lireFactureEmise(modele2({}), O);
  assert.deepEqual(lu.aProuver, []);
  assert.deepEqual([lu.numero, lu.date, lu.client, lu.reference, lu.ht, lu.tva, lu.ttc, lu.taux], ['102', '2025-04-15', 'CLIENT BETA', 'REF0002', 30000, 6000, 36000, 2000]);
});

test('FCI31d1-4 : contrôles de lecture (raisons fermées)', () => {
  assert.ok(lireFactureEmise(tableur({ siren: '111 222 333' }), O).aProuver.includes(R.siren));
  assert.ok(lireFactureEmise(tableur({ date: '2/3/2025' }), O).aProuver.includes(R.ambigue), 'date ambiguë');
  assert.equal(lireFactureEmise(tableur({ date: '2/3/2025' }), O).date, null);
  assert.ok(lireFactureEmise(tableur({ client: '2 rue sans nom' }), O).aProuver.includes(R.client));
  assert.ok(lireFactureEmise(tableur({ ttc: '1 500.00 €' }), O).aProuver.includes(R.somme)); // inventé
  assert.ok(lireFactureEmise(tableur({ taux: '19.00' }), O).aProuver.includes(R.taux), 'taux non légal');
  // OCR : valeurs mêlées sur la ligne (« 274 777 ») = n° non lu, jamais deviné
  const ocr = tableur({ n: '104 777' });
  assert.ok(lireFactureEmise(ocr, O).aProuver.includes(R.numero));
  assert.equal(lireFactureEmise(ocr, O).numero, null);
});

test('FCI31d1-4b : relecture 1 : n° OCR douteux, avoir, montant tronqué, date hors calendrier, SIREN noyé, jamais devinés', () => {
  for (const n of ['1O2', '102A', '102 103']) {
    const lu = lireFactureEmise(modele2({ n }), O);
    assert.equal(lu.numero, null, n); assert.ok(lu.aProuver.includes(R.numero), n);
  }
  assert.ok(lireFactureEmise(tableur({ ht: '-1 000.00 €', tva: '-200.00 €', ttc: '-1 200.00 €' }), O).aProuver.includes(R.avoir)); // inventé
  assert.ok(lireFactureEmise(modele2({}).replace('FACTURE N°', 'AVOIR N°'), O).aProuver.includes(R.numero));
  assert.ok(lireFactureEmise(modele2({}) + '\nAVOIR sur facture', O).aProuver.includes(R.avoir));
  const tronque = lireFactureEmise(tableur({ ttc: '1.234 EUR' }), O);
  assert.equal(tronque.ttc, null); assert.ok(tronque.aProuver.includes(R.montants));
  assert.equal(lireFactureEmise(tableur({ ttc: '360,000 EUR' }), O).ttc, null);
  for (const date of ['31/02/2025', '45/13/2025', '00/00/2025']) {
    const lu = lireFactureEmise(tableur({ date }), O);
    assert.equal(lu.date, null, date); assert.ok(lu.aProuver.includes(R.date), date);
  }
  assert.ok(lireFactureEmise(tableur({ siren: `Tel 99${E.siren}11` }), O).aProuver.includes(R.siren));
});

/** modèle tableur avec l'en-tête des lignes de prestation (montants inventés) @param {any} p */
const complet = (p) => {
  const base = p.base ?? '1 000.00 €', tva = p.tva ?? '200.00 €'; // inventé
  return tableur({ ...p }).split('\n').flatMap((l) => (/Prestation en Régie/.test(l) ? [l, ...Array(p.entetes ?? 1).fill('   Désignation            Quantité      Prix Unitaire        Montant HT'), ...(p.lignes ?? [`Mission exemple /              1         ${base}         ${base}`, 'suite du texte 8000 contacts'])]
    : /Base HT/.test(l) ? [`   Base HT        Taux TVA      Montant TVA            Total HT           ${p.ht ?? base}`]
      : /Total TVA/.test(l) ? [`   ${base}       ${p.taux ?? '20.00'}       ${p.tvaTableau ?? tva}             Total TVA          ${tva}`, ...(p.tableauPlus ?? [])]
        : /Total TTC/.test(l) ? [`                                                         Total TTC          ${p.ttc ?? '1 200.00 €'}`] : [l])).join('\n'); // inventé
};

test('ventes-lecture-1 : date sans deux chiffres lue seulement si une seule lecture existe au calendrier', () => {
  for (const [d, attendu] of [['1/31/2025', '2025-01-31'], ['31/1/2025', '2025-01-31'], ['3/3/2025', '2025-03-03'], ['2/28/2025', '2025-02-28']]) {
    const lu = lireFactureEmise(tableur({ date: d }), O);
    assert.equal(lu.date, attendu, d); assert.deepEqual(lu.aProuver, [], d);
  }
  for (const d of ['2/3/2025', '12/3/2025', '1/2/2025']) { const lu = lireFactureEmise(tableur({ date: d }), O); assert.equal(lu.date, null, d); assert.deepEqual(lu.aProuver, [R.ambigue], d); }
  for (const d of ['12/31/2025', '2/30/2025', '0/5/2025', '1/31/25', '13/31/2025']) { const lu = lireFactureEmise(tableur({ date: d }), O); assert.equal(lu.date, null, d); assert.deepEqual(lu.aProuver, [R.date], d); }
});

test('ventes-lecture-1 : date lue autrement que jj/mm/aaaa : la date imprimée reste gardée dans le fait', () => {
  const t = tableur({ date: '1/31/2025' }), r = faitsFactureEmise({ texte: t, octetsSha: sha(t), nom: '2025-01-31 - Facture 101 - FCI.pdf', id: 'a', cfg: E });
  assert.equal(r.faits[0][1].date, '2025-01-31'); assert.equal(r.faits[0][1].champs.date_imprimee, '1/31/2025');
  const u = tableur({}), q = faitsFactureEmise({ texte: u, octetsSha: sha(u), nom: 'x', id: 'a', cfg: E });
  assert.equal('date_imprimee' in q.faits[0][1].champs, false);
});

test('ventes-lecture-1 : référence en plusieurs mots ; n° coupé, montant ou date en lettres jamais devinés', () => {
  const lu = lireFactureEmise(tableur({ ref: 'contrat REF0001' }), O);
  assert.deepEqual([lu.numero, lu.date, lu.reference, lu.aProuver], ['101', '2025-03-12', 'contrat REF0001', []]);
  for (const ref of ['45678', '2025-03', '2025/REF', '(REF1)', 'A']) { const u = lireFactureEmise(tableur({ ref }), O); assert.deepEqual([u.numero, u.reference, u.aProuver], ['101', ref, []], ref); } // lues comme en v1
  for (const p of [{ n: '10', ref: 'l REF0001' }, { n: '10', ref: 'O REF0001' }, { n: '10', ref: '1' }, { n: '10 1' }, { n: '10', ref: '1REF0001' }, { n: '10', ref: '1. REF0001' }, { n: '104 777' }, { ref: 'contrat 1 200.00 €' }, { ref: 'contrat 50 €' }, { ref: `contrat ${'x'.repeat(40)}` }, { ref: 'contrat     autre colonne' }, { date: 'Le 3 mars 2025' }, { date: 'mars 3', n: '2025' }]) { // inventé
    const x = lireFactureEmise(tableur(p), O);
    assert.equal(x.numero, null, JSON.stringify(p)); assert.ok(x.aProuver.includes(R.numero), JSON.stringify(p));
  }
});

test('ventes-lecture-1 : texte d\'un scan : date sans deux chiffres et référence en plusieurs mots jamais lues (un chiffre a pu être perdu)', () => {
  const lire = (p, origine) => { const t = tableur(p); return faitsFactureEmise({ texte: t, octetsSha: sha(t), nom: 'x', id: 'a', cfg: E, origine }); };
  for (const date of ['21/1/2025', '1/31/2025', '2/3/2025', '3/3/2025']) { const x = lire({ date }, 'ocr'); assert.deepEqual(x.aProuver, [R.ambigue], date); assert.equal('date' in x.faits[0][1], false, date); }
  for (const p of [{ ref: 'contrat REF0001' }, { n: '1', ref: 'OO REF0001' }, { n: '10', ref: 'll REF0001' }]) { const x = lire(p, 'ocr'); assert.equal(x.faits.length, 0, JSON.stringify(p)); assert.ok(x.aProuver.includes(R.numero)); }
  assert.deepEqual(lire({ date: '1/31/2025', ref: 'contrat REF0001' }, 'texte').aProuver, []);
  assert.deepEqual(lire({}, 'ocr').aProuver, []);
});

test('ventes-lecture-1 : Total HT contredit par tout le reste = Base HT imprimée ; Total HT lu gardé et signalé', async () => {
  const juste = lireFactureEmise(complet({}), O);
  assert.deepEqual([juste.ht, juste.htBasDePage, juste.aProuver], [100000, null, []]);
  const t = complet({ ht: '9 000.00 €' }), lu = lireFactureEmise(t, O); // inventé
  assert.deepEqual([lu.ht, lu.tva, lu.ttc, lu.htBasDePage, lu.aProuver], [100000, 20000, 120000, 900000, []]);
  const nom = '2025-03-12 - Facture 101 - FCI.pdf', r = faitsFactureEmise({ texte: t, octetsSha: sha(t), nom, id: 'a', cfg: E });
  assert.equal(r.faits[0][1].champs.ht_bas_de_page, 900000); assert.equal(r.faits[0][1].champs.ht, 100000);
  const faits = creerFaits(stockageMemoire());
  const jeu = await rangerDocuments('at', 2025, { documents: [{ id: 'a', empreinte: sha(t), texte: t }] },
    { faits, lister: async () => ({ ok: true, fichiers: [{ id: 'a', nom }] }), telecharger: async () => ({ empreinte: sha(t) }), classement: async () => ({ ok: true }), maintenant: new Date('2026-12-21T00:00:00Z') }, 'FCI', 'ventes');
  assert.equal(jeu.ok, true, jeu.erreur);
  const doc = (await faits.jeuActif('documents-fci-ventes', 2025)).valeur.docs[0];
  assert.equal(doc.ht_bas_de_page, 900000); assert.deepEqual(doc.a_prouver, []);
});

test('ventes-lecture-1 : une seule condition fausse = « HT + TVA différent du TTC », jamais remplacé', () => {
  const faux = { ht: '9 000.00 €' }; // inventé
  const cas = {
    'deux lignes de prestation': { lignes: ['Mission un      1      600.00 €      600.00 €', 'Mission deux      1      400.00 €      400.00 €'] }, // inventé
    'ligne différente de la base': { lignes: ['Mission un      1      900.00 €      900.00 €'] }, // inventé
    'aucune ligne chiffrée': { lignes: ['Mission un'] },
    'en-tête imprimé deux fois': { entetes: 2 },
    'en-tête absent': { entetes: 0 },
    'débours hors tableau': { ttc: '1 250.00 €' }, // inventé
    'TVA du tableau différente du Total TVA': { tvaTableau: '210.00 €' }, // inventé
    'tableau à deux taux': { tableauPlus: ['   100.00 €       10.00       10.00 €'] } // inventé
  };
  for (const [quoi, p] of Object.entries(cas)) { const lu = lireFactureEmise(complet({ ...faux, ...p }), O); assert.ok(lu.aProuver.includes(R.somme), quoi); assert.equal(lu.ht, 900000, quoi); assert.equal(lu.htBasDePage, null, quoi); }
  // TVA différente de base × taux (taux légal, somme juste) : HT non remplacé
  const t = lireFactureEmise(complet({ ...faux, tva: '100.00 €', ttc: '1 100.00 €' }), O); // inventé
  assert.ok(t.aProuver.includes(R.somme)); assert.equal(t.ht, 900000);
  // Total HT non lu : rien de changé
  const n = lireFactureEmise(complet({ ht: 'illisible' }), O);
  assert.equal(n.ht, null); assert.ok(n.aProuver.includes(R.montants));
});

test('FCI31d1-5 : faits et lecture tirée des faits ; nom du fichier contrôlé, jamais source', () => {
  const t = tableur({}), r = faitsFactureEmise({ texte: t, octetsSha: sha(t), nom: '2025-03-12 - Facture 101 - FCI.pdf', id: 'a', cfg: E });
  assert.deepEqual(r.aProuver, []); assert.equal(r.faits.length, 1);
  const lu = lectureFactureEmise(r.faits);
  assert.deepEqual([lu.numero, lu.date, lu.client, lu.ttc, lu.ht, lu.tva, lu.taux], ['101', '2025-03-12', 'CLIENT ALPHA', 148140, 123450, 24690, 2000]);
  assert.deepEqual(nomFactureEmise('2025-03-12 - Facture 101 - FCI.pdf', lu), []);
  assert.deepEqual(nomFactureEmise('2025-03-13 - Facture 101 - FCI.pdf', lu), [R.nom]);
  assert.deepEqual(nomFactureEmise('2025-03-12 - Facture 109 - FCI.pdf', lu), [R.nom]);
  assert.deepEqual(nomFactureEmise('2025 - Facture 101 - copie 2 - FCI.pdf', lu), []);
  assert.deepEqual(nomFactureEmise('2024 - Facture 101 - FCI.pdf', lu), [R.nom]);
});

test('FCI31d1-6 : contrôles d\'ensemble : copie, n° en double, doublon possible, autre exercice, ordre, n° manquants', () => {
  const l = (o) => ({ numero: '101', date: '2025-03-12', client: 'A', reference: 'R', ht: 100, tva: 20, ttc: 120, taux: 2000, ...o }); // inventé
  const lus = [
    { x: { doc: 'a', a_prouver: [] }, lu: l({}) },
    { x: { doc: 'b', a_prouver: [] }, lu: l({}) }, // copie de a
    { x: { doc: 'c', a_prouver: [] }, lu: l({ numero: '102', ht: 200, tva: 40, ttc: 240 }) },
    { x: { doc: 'd', a_prouver: [] }, lu: l({ numero: '102', client: 'B' }) }, // n° 102 en double
    { x: { doc: 'e', a_prouver: [] }, lu: l({ numero: '105' }) }, // doublon possible de a
    { x: { doc: 'f', a_prouver: [] }, lu: l({ numero: '99', date: '2025-06-01' }) }, // n° plus petit qu'une facture plus ancienne
    { x: { doc: 'g', a_prouver: [] }, lu: l({ numero: '50', date: '2024-12-30' }) }, // autre exercice
    { x: { doc: 'h', a_prouver: [] }, lu: l({ numero: '106', date: null }) }, // date ambiguë : isolée
    { x: { doc: 'j', a_prouver: [] }, lu: l({ numero: '98', date: '2024-02-01', client: 'D' }) }, // même n° qu'en 2024 : pas « en double » en 2025
    { x: { doc: 'k', a_prouver: [] }, lu: l({ numero: '98', date: '2025-01-05', client: 'E' }) },
    { x: { doc: 'i', a_prouver: [R.nom] }, lu: l({ numero: '10677', date: '2025-01-02', client: 'C' }) } // n° OCR douteux : hors séquence
  ];
  const r = controlesEnsemble(lus, 2025);
  const ap = Object.fromEntries(lus.map(({ x }) => [x.doc, x.a_prouver]));
  assert.deepEqual(r.copies, ['b']); assert.equal(lus[1].x.copie, true);
  assert.deepEqual(ap.a, [R.doublon]); assert.deepEqual(ap.b, []);
  assert.deepEqual(ap.c, [R.double]); assert.deepEqual(ap.d, [R.double]);
  assert.deepEqual(ap.e, [R.doublon]);
  assert.deepEqual(ap.f, [R.ordre]);
  assert.deepEqual(ap.g, [R.autre]); assert.deepEqual(ap.h, [], 'date ambiguë : ni doublon ni double, le jumeau lisible n\'est pas déclassé');
  assert.deepEqual(ap.k, []);
  assert.deepEqual(ap.i, [R.nom], 'n° douteux : ni ordre ni n° manquants');
  assert.deepEqual(r.manquants, ['100', '103', '104']);
});

test('ventes-portee-1 : n° porté par un document présent : pas manquant ; pièges : reste manquant', () => {
  const l = (o) => ({ numero: '101', date: '2025-03-12', client: 'A', reference: 'R', ht: 100, tva: 20, ttc: 120, taux: 2000, dateImprimee: null, ...o }); // inventé
  let k = 0;
  const doc = (nom, o, ap = []) => ({ x: { doc: `d${k++}`, nom, a_prouver: [...ap] }, lu: l(o) });
  const bords = () => [doc('2025 - Facture 101 - X.pdf', {}), doc('2025 - Facture 103 - X.pdf', { numero: '103', client: 'C', date: '2025-05-01' })];
  const manquants = (...plus) => controlesEnsemble([...bords(), ...plus], 2025).manquants;
  const sansDate = { numero: '102', date: null, dateImprimee: '2/3/2025' }, tordu = { numero: '10277', client: 'B', date: '2025-04-01' };
  assert.deepEqual(manquants(), ['102']);
  assert.deepEqual(manquants(doc('2025 - Facture 102 - X.pdf', sansDate, [R.ambigue])), [], 'document sans date, nom d\'accord');
  assert.deepEqual(manquants(doc('2025 - Facture 109 - X.pdf', sansDate, [R.ambigue, R.nom])), ['102'], 'nom différent');
  assert.deepEqual(manquants(doc('2025 - Facture 102 - X.pdf', { ...sansDate, dateImprimee: '2/3/2024' }, [R.ambigue])), ['102'], 'autre année');
  assert.deepEqual(manquants(doc('2025 - Facture 102 - X.pdf', { ...sansDate, dateImprimee: '31/02/2025' }, [R.date])), ['102'], 'date impossible');
  assert.deepEqual(manquants(doc('2025 - Facture 102 - X.pdf', { ...sansDate, dateImprimee: null }, [R.date])), ['102'], 'date lue deux fois');
  assert.deepEqual(manquants(doc('2025 - Facture 102 - X.pdf', tordu, [R.nom])), [], 'n° déformé');
  assert.deepEqual(manquants(doc('2025 - Facture 102 - X.pdf', tordu, [R.nom]), doc('2025 - Facture 102 - copie 2 - X.pdf', tordu, [R.nom])), [], 'copie identique : un seul document');
  assert.deepEqual(manquants(doc('2025 - Facture 102 - X.pdf', { ...tordu, numero: '150' }, [R.nom])), ['102'], 'autre facture dans ce fichier');
  assert.deepEqual(manquants(doc('2025 - Facture 102 - X.pdf', tordu, [R.nom]), doc('2025 - Facture 102 - copie 2 - X.pdf', { numero: null }, [R.numero])), ['102'], 'deux fichiers, dont un sans n° lu');
  assert.deepEqual(manquants(doc('2025 - Facture 102 - X.pdf', tordu, [R.nom]), doc('2025 - Facture 102 - copie 2 - X.pdf', { ...tordu, date: null }, [R.nom])), ['102'], 'deux fichiers, dont un sans date');
  assert.deepEqual(manquants(doc('2025 - Facture 102 - X.pdf', { ...tordu, numero: '10' }, [R.nom])), ['102'], 'n° lu plus court');
  assert.deepEqual(manquants(doc('2025 - Facture 102 - X.pdf', { ...tordu, date: null, dateImprimee: '2/3/2025' }, [R.nom])), ['102'], 'n° déformé et sans date');
  assert.deepEqual(manquants(doc('2025 - Facture 102 - X.pdf', { ...tordu, date: '2024-04-01' }, [R.nom])), ['102'], 'date hors exercice');
  assert.deepEqual(manquants(doc('2024 - Facture 102 - X.pdf', tordu, [R.nom])), ['102'], 'nom d\'une autre année');
  assert.deepEqual(manquants(doc('2025 - Facture 102 - X.pdf', tordu, [R.nom]), doc('2025 - Facture 109 - X.pdf', { ...sansDate, dateImprimee: null }, [R.date, R.nom])), ['102'], 'ce n° est lu ailleurs, sans date');
  // n° court : « 7 » lu « 75 » alors que la séquence va jusqu'à deux chiffres
  const court = [doc('2025 - Facture 6 - X.pdf', { numero: '6' }), doc('2025 - Facture 10 - X.pdf', { numero: '10', client: 'C', date: '2025-05-01' }), doc('2025 - Facture 7 - X.pdf', { ...tordu, numero: '75' }, [R.nom])];
  assert.deepEqual(controlesEnsemble(court, 2025).manquants, ['7', '8', '9']);
});

test('FCI31d1-7 : jeu documents-fci-ventes (rangerDocuments) : faits, raisons, copies, n° manquants, hors motif, 2e passage sans lecture', async () => {
  const t1 = tableur({}), t2 = tableur({}) + '\n', t3 = modele2({ n: '103' }), t4 = tableur({ n: '102', client: 'CLIENT GAMMA' });
  const textes = { a: t1, b: t2, c: t3, d: t4 };
  const fichiers = [{ id: 'a', nom: '2025-03-12 - Facture 101 - FCI.pdf' }, { id: 'b', nom: '2025-03-12 - Facture 101 - copie 2 - FCI.pdf' }, { id: 'c', nom: '2025-04-15 - Facture 103 - FCI.pdf' }, { id: 'd', nom: '2025-03-12 - Facture 102 - FCI.pdf' }];
  const faits = creerFaits(stockageMemoire());
  const d = { faits, lister: async () => ({ ok: true, fichiers, horsMotif: [{ id: 'x', nom: 'Fact 101.xlsx' }] }), telecharger: async (_, id) => ({ empreinte: sha(textes[id]) }), classement: async () => ({ ok: true }), maintenant: new Date('2026-12-21T00:00:00Z') };
  const env = { documents: Object.keys(textes).map((id) => ({ id, empreinte: sha(textes[id]), texte: textes[id] })) };
  const r = await rangerDocuments('at', 2025, env, d, 'FCI', 'ventes');
  assert.equal(r.ok, true, r.erreur); assert.equal(r.documents, 4); assert.equal(r.aProuver, 0, JSON.stringify(r.raisons));
  const j = (await faits.jeuActif('documents-fci-ventes', 2025)).valeur;
  assert.deepEqual(j.copies.length, 1); assert.deepEqual(j.numeros_manquants, []);
  assert.match(j.hors_motif[0].raison, /jamais une facture émise/);
  assert.match(j.regle, /factures émises/);
  assert.equal(j.complet, true);
  const r2 = await rangerDocuments('at', 2025, { documents: env.documents.map(({ id, empreinte }) => ({ id, empreinte })) }, d, 'FCI', 'ventes');
  assert.equal(r2.ok, true); assert.deepEqual(r2.aLire, []); assert.equal(r2.lus, 0);
  assert.ok(LECTEURS['facture-emise'].ensemble);
});

test('FCI31d1-8 : aucune valeur de l\'utilisateur dans le lecteur (noms, SIREN, montants : config seulement)', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../compta/faits/facture-emise.js', import.meta.url), 'utf8');
  assert.ok(!src.includes(String(E.siren)), 'SIREN en config seulement');
  assert.ok(!/\b\d{3,}[.,]\d\d\b/.test(src), 'aucun montant écrit');
});
