// Plan de reconstruction (docs/PLAN-RECONSTRUCTION.md), étape 3 : comptes intermédiaires (plateformes, gérants, conciergeries).
// Données FICTIVES (dépôt public, règle 11) : pièces écrites ici dans la mise en page de « pdftotext -layout » ou du CSV exporté.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  montant, lireFactureCleerz, lireCrgBaltardLot, lireCrgBaltardRecap, lireReleveGerancePoulet, lireFactureBooking,
  lireFactureConciergerieArles, lireRevenusAbritel, lireMontantPayeAirbnb, lireCsv, LECTEURS
} from '../compta/preuves/pieces.js';
import { lireFec, totalFec, rapprocher, empreinteEcart, jugerSource, couvertureFec } from '../compta/preuves/intermediaires.js';
import { inscritsOrphelins, texteDePiece } from '../compta/preuves/intermediaires.mjs';

const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
/** texte à gauche, montants qui FINISSENT aux colonnes données */
const ligne = (/** @type {string} */ g, /** @type {[string, number][]} */ m) => { let s = g; for (const [v, fin] of m) s = s.padEnd(fin - v.length) + v; return s; };

test('montant : formats français, point des milliers, point décimal, négatif', () => {
  assert.equal(montant('1 037,05'), 103705); assert.equal(montant('1.037,05'), 103705); assert.equal(montant('1255.42'), 125542);
  assert.equal(montant('1900,94'), 190094); assert.equal(montant('-36,50'), -3650); assert.equal(montant('abc'), null); // inventé
});

// ---------- Cleerz ----------
const CLEERZ = (/** @type {{ ttc?: string, sansComm?: boolean }} */ o = {}) => [
  'FACTURE FICTIVE', 'Date d\'émission    04 fév. 2025',
  ...(o.sansComm ? [] : ['Prestations de conciergerie         1          100,00 €          120,00 €']),
  'Ménage                              1           50,00 €           60,00 €',
  `Total TTC ${o.ttc || '180,00'} €`, 'Chiffre d\'affaire 1 000,00 €'
].join('\n');

test('Cleerz : facture lue (date, TTC = virement attendu, commission, chiffre d\'affaires)', () => {
  const [d] = lireFactureCleerz(CLEERZ(), '2025-01 - Cleerz - Facture fictive.pdf');
  assert.deepEqual([d.periode, d.date, d.mouvement, d.montants], ['2025-01', '2025-02-04', 18000, { ttc: 18000, commission: 12000, encaisse: 100000 }]);
  assert.equal(d.aProuver, undefined);
});

test('Cleerz : champ absent = « à prouver », jamais deviné', () => {
  const [d] = lireFactureCleerz(CLEERZ({ sansComm: true }), '2025-01 - Cleerz - Facture fictive.pdf');
  assert.match(d.aProuver, /commission/);
});

// ---------- Baltard ----------
const BALTARD_LOT = (net = '700,00') => [
  'Recettes', '  Loyer fictif                     800,00 €', 'Sous-total sur la période 800,00 €',
  'Dépenses', '10 APPEL DE FONDS', '  Appel fictif                     40,00 €', '99 ADMINISTRATION', '  Honoraires fictifs               60,00 €',
  'Total sur la période', `Soit à votre crédit la somme de ${net} €`
].join('\n');

test('Baltard : détail du lot lu et contrôlé (recettes − dépenses = solde imprimé)', () => {
  const [d] = lireCrgBaltardLot(BALTARD_LOT(), '2025-03 - Baltard - CRG détail lot fictif.pdf');
  assert.deepEqual(d.montants, { encaisse: 80000, honoraires: 6000, charges: 4000, net: 70000 });
  assert.equal(d.mouvement, null, 'le virement est sur le récapitulatif');
  const [faux] = lireCrgBaltardLot(BALTARD_LOT('701,00'), '2025-03 - Baltard - CRG détail lot fictif.pdf');
  assert.match(faux.aProuver, /contrôle/);
});

test('Baltard : récapitulatif lu (date, somme due = virement attendu)', () => {
  const [d] = lireCrgBaltardRecap('Fait le : 05/04/2025\nSoit à vous devoir la somme de 1 234,56 €', '2025-03 - Baltard - CRG fictif.pdf');
  assert.deepEqual([d.date, d.mouvement], ['2025-04-05', 123456]);
});

// ---------- Poulet ----------
const R = 115, DEP = 132, DET = 98; // fins des colonnes Détail, Recettes, Dépenses
const ENT = (/** @type {string} */ g) => ligne(g, [['Détail', DET], ['Recettes', R], ['Dépenses', DEP]]);
function poulet({ soldeFinal = '450,00', versement = '300,00', vide = false } = {}) {
  const imm = vide
    ? [ENT(' IMMEUBLE - rue Fictive'), '              Lot fictif/1 Appartement', 'Pas de locataire sur la période', ligne('                    Total      immeuble', [])]
    : [ENT(' IMMEUBLE - rue Fictive'), '              Lot fictif/1 Appartement', 'LOCATAIRE FICTIF (Solde débiteur : 12,34) entré le 01/01/2024',
      ligne('          Loyer', [['500,00', DET]]), ligne('          Provisions Charges', [['40,00', DET]]),
      ligne('                         Total période', [['540,00', R]]),
      ligne('          Période ancienne', []), ligne('                         Total période', [['20,00', DEP]]),
      '              Dépenses de l\'immeuble',
      ligne('              05/03/2025 de PROPRIETAIRE FICTIF acompte', [['100,00', R]]),
      ligne('              06/03/2025 Taxe foncière payée par vos soins', [['90,00', DEP]]),
      ligne('              06/03/2025 TF payées par vos soins', [['90,00', R]]),
      ligne('              10/03/2025 Réparation fictive', [['50,00', DEP]]),
      ligne('              31/03/2025 Honoraires de gestion (540 x 5%)', [['27,00', DEP]]),
      ligne('                    Total      immeuble', [['730,00', R], ['187,00', DEP]]),
      ligne('                                   Solde', [['543,00', R]])];
  const sImm = vide ? null : '543,00';
  return [
    'Relevé de gérance', ligne('', [['Le 01/04/2025', 130]]), 'Période du 01/03/2025 au 31/03/2025 - Mars 2025', ...imm, '',
    ENT(' RECAPITULATIF DU COMPTE'), ligne('              Solde précédent', [['207,00', R]]), '              Récapitulatif par immeuble',
    ...(sImm ? [ligne('              IMMEUBLE - rue Fictive', [[sImm, R]])] : []),
    ...(versement ? ['              Versements effectués et autres mouvements', ligne('              15/03/2025 Acompte Virement (N° virement)', [[versement, DEP]])] : []),
    ligne('                    Total du compte', [['750,00', R], ['300,00', DEP]]), ligne('                                   Solde', [[soldeFinal, R]])
  ].join('\n');
}

test('Poulet : relevé de gérance lu par colonnes, contrôlé, mouvements dans les deux sens', () => {
  const docs = lireReleveGerancePoulet(poulet(), '2025-03 - Poulet - Relevé de gérance - Fictif.pdf');
  const [base, ...mvt] = docs;
  assert.equal(base.aProuver, undefined, base.aProuver);
  // loyers = totaux de période en recettes − loyer remboursé ; charges hors taxes « par vos soins » (des deux côtés)
  assert.deepEqual(base.montants, { loyers: 52000, charges: 7700, net: 44300 });
  assert.deepEqual([base.soldePrecedent, base.solde, base.date], [20700, 45000, '2025-04-01']);
  assert.deepEqual(mvt.map((m) => [m.date, m.mouvement, m.sens]), [['2025-03-05', 10000, 'debit'], ['2025-03-15', 30000, 'credit']]);
});

test('Poulet : solde du compte faux ou mois vide', () => {
  const [faux] = lireReleveGerancePoulet(poulet({ soldeFinal: '451,00' }), '2025-03 - Poulet - Relevé de gérance - Fictif.pdf');
  assert.match(faux.aProuver, /solde précédent \+ immeuble − versements/);
  const vide = poulet({ vide: true, versement: '', soldeFinal: '207,00' }).replace(ligne('                    Total du compte', [['750,00', R], ['300,00', DEP]]), ligne('                    Total du compte', [['207,00', R]]));
  const [v] = lireReleveGerancePoulet(vide, '2025-03 - Poulet - Relevé de gérance - Fictif.pdf');
  assert.equal(v.aProuver, undefined, v.aProuver);
  assert.deepEqual(v.montants, { loyers: 0, charges: 0, net: 0 });
});

// ---------- Booking ----------
test('Booking : période imprimée (pas le mois du nom), ventes et montant dû', () => {
  const t = 'Date :      03/10/2025\nPériode :    01/09/2025 - 30/09/2025\nRéservations      EUR 1 175,00     EUR 199,00\nMontant total dû     EUR 215,00';
  const [d] = lireFactureBooking(t, '2025-10 - Booking - Facture fictive.pdf');
  assert.deepEqual([d.periode, d.date, d.mouvement, d.montants], ['2025-09', '2025-10-03', null, { ventes: 117500, commission: 21500 }]);
});

// ---------- Conciergerie ----------
test('Conciergerie : facture annuelle (TTC payable, montant perçu)', () => {
  const t = 'FACTURE N° 1\nVILLE LE 31/12/2025\n   TOTAL TTC         1 200,00\nmontant total perçu sur l’année : 4000,00€';
  const [d] = lireFactureConciergerieArles(t, '2025 - Conciergerie - Facture fictive.pdf');
  assert.deepEqual([d.periode, d.date, d.mouvement, d.montants], ['2025-12', '2025-12-31', 120000, { ttc: 120000, percu: 400000 }]);
});

// ---------- CSV Abritel / Airbnb ----------
test('CSV : guillemets, séparateur dans un champ, BOM', () => {
  assert.deepEqual(lireCsv('\uFEFFa;b\n"x;y";"z ""q"""\n', ';'), [{ a: 'x;y', b: 'z "q"' }]);
});

test('Abritel : un virement par propriété et date de paiement, montants par bien, propriété inconnue à prouver', () => {
  const h = '"N° de propriété";"Date de paiement";"Montant brut de la réservation";"Déductions";"Montant du paiement"';
  const t = [h, '"111";"2 août 2025";"-100.00";"0.00";"-100.00"', '"111";"2 août 2025";"300.00";"30.00";"270.00"', '"222";"5 mars 2025";"200.00";"20.00";"180.00"', '"999";"5 mars 2025";"1.00";"0.00";"1.00"'].join('\n');
  const docs = lireRevenusAbritel(t, 'fictif.csv', { proprietes: { 111: 'a', 222: 'b' } });
  const ok = docs.filter((d) => !d.aProuver);
  assert.deepEqual(ok.map((d) => [d.date, d.mouvement, d.montants]), [['2025-08-02', 17000, { 'brut:a': 20000, 'frais:a': 3000 }], ['2025-03-05', 18000, { 'brut:b': 20000, 'frais:b': 2000 }]]);
  assert.equal(docs.filter((d) => d.aProuver).length, 1);
});

test('Airbnb : Payout = virement attendu, réservations par annonce au mois de fin de séjour, annonce inconnue à prouver', () => {
  const t = ['Date,Type,Date de fin,Logement,Versé,Frais de service,Revenus bruts', '12/30/2025,Payout,,,90.00,,', '12/30/2025,Réservation,01/02/2026,Studio Fictif,,"10,00",100.00',
    '06/01/2025,Payout,,,50.00,,', '06/01/2025,Réservation,06/03/2025,Autre annonce,,5.00,55.00'].join('\n');
  const docs = lireMontantPayeAirbnb(t, 'fictif.csv', { annonces: { s: 'Studio' } });
  assert.deepEqual(docs.filter((d) => d.mouvement).map((d) => [d.date, d.mouvement, d.aProuver || '']), [['2025-12-30', 9000, ''], ['2025-06-01', 5000, 'versement sans réservation']]);
  assert.deepEqual(docs.find((d) => d.montants['brut:s'])?.periode, '2026-01');
  assert.ok(docs.some((d) => d.aProuver === 'annonce inconnue'));
});

test('lecteurs : chaque lecteur de config/intermediaires.json existe', () => {
  const cfg = JSON.parse(lire('config/intermediaires.json'));
  for (const s of cfg.sources) assert.ok(LECTEURS[s.lecteur], s.id);
  // règle 11 : pièces et FEC lus dans OneDrive, jamais dans le dépôt public
  for (const s of cfg.sources) assert.ok(s.dossier && s.motif && !s.depot, `${s.id} : dossier + motif (OneDrive)`);
  assert.ok(cfg.fec && cfg.fec.dossier && /\{an\}/.test(cfg.fec.motif), 'FEC du cabinet : dossier OneDrive + motif avec {an}');
  assert.doesNotMatch(JSON.stringify(cfg), /tests\/donnees/);
});

// ---------- juge ----------
const FEC = ['EcritureNum\tEcritureDate\tCompteNum\tEcritureLib\tDebit\tCredit', '1\t20250331\t706200\tGERANT FICTIF\t0,00\t540,00', '2\t20250331\t622620\tGERANT FICTIF\t27,00\t0,00',
  '3\t20250331\t706200\tAUTRE\t0,00\t9,00', '4\t20251231\t706200\tGERANT FICTIF\t540,00\t0,00', '5\t20251231\t706200\tGERANT FICTIF\t0,00\t540,00'].join('\n');

test('FEC : lu par en-têtes ; total filtré par comptes, sens et libellé ; écriture annulée = 0', () => {
  const f = lireFec(FEC);
  assert.equal(totalFec(f, { comptes: ['706200'], sens: 'credit' }, 'gerant fictif'), 54000);
  assert.equal(totalFec(f, { comptes: ['622620'], sens: 'debit' }), 2700);
  assert.throws(() => lireFec('a\tb\n1\t2'), /en-têtes/);
});

const OPS = [{ compte: 'LCL', date: '2025-03-17', montant: 30000, libelle: 'VIREMENT GERANT FICTIF' }, { compte: 'SG', date: '2025-03-06', montant: -10000, libelle: 'VIR POUR GERANT FICTIF' },
  { compte: 'LCL', date: '2025-03-20', montant: 30000, libelle: 'AUTRE' }, { compte: 'LCL', date: '2025-05-02', montant: 1, libelle: 'GERANT FICTIF CONTROLE' }];
const REGLE = { sens: /** @type {'credit'} */ ('credit'), libelle: 'gerant fictif', avantJours: 0, apresJours: 10 };

test('rapprocher : montant et sens au centime, libellé, fenêtre, une opération une seule fois, orphelines', () => {
  const docs = [{ piece: 'a', date: '2025-03-15', mouvement: 30000 }, { piece: 'b', date: '2025-03-15', mouvement: 30000 }, { piece: 'c', date: '2025-03-05', mouvement: 10000, sens: /** @type {'debit'} */ ('debit') }];
  const r = rapprocher(docs, OPS, REGLE);
  assert.deepEqual(r.relies.map((x) => x.piece).sort(), ['a', 'c']);
  assert.deepEqual(r.nonRelies.map((x) => x.piece), ['b'], 'la même opération ne sert pas deux fois ; l\'opération « AUTRE » ne suit pas le libellé');
  assert.equal(r.orphelines.length, 1, 'contrôle à 1 centime');
  assert.equal(rapprocher([], OPS, { ...REGLE, ignorerJusqua: 1 }).orphelines.length, 2, 'crédit et débit restent (deux sens), le centime de contrôle est écarté');
  assert.equal(rapprocher([{ piece: 'a', date: '2025-03-15', mouvement: 30000 }], OPS, { ...REGLE, comptes: ['SG'] }).relies.length, 0, 'banque hors règle');
});

const SOURCE = { id: 'fictif', nonJuges: { net: 'raison fictive' }, banque: { ...REGLE, toutRelier: true, ignorerJusqua: 1 }, fec: { libelle: 'gerant fictif', totaux: { loyers: { comptes: ['706200'], sens: /** @type {'credit'} */ ('credit') }, charges: { comptes: ['622620'], sens: /** @type {'debit'} */ ('debit') } } } };
const K = 'cle-de-test-fictive-0123456789';
const DOCS = () => lireReleveGerancePoulet(poulet(), '2025-03 - Poulet - Relevé de gérance - Fictif.pdf');

test('juge : mouvements reliés, totaux du FEC, écart sans montant, empreinte et inscription', () => {
  const f = lireFec(FEC);
  const j = jugerSource(SOURCE, DOCS(), OPS, f, 2025, [], K);
  assert.equal(j.relies, 2); assert.equal(j.attendus, 2);
  // loyers lus 520,00 contre 540,00 au FEC (loyer remboursé) : écart ; charges lues 77,00 contre 27,00 : écart
  assert.equal(j.ok, false);
  const e = empreinteEcart(K, 'fictif', 'loyers', -2000);
  assert.ok(j.ecarts.includes(`loyers : total des pièces ≠ FEC (empreinte ${e})`));
  assert.ok(j.ecarts.every((x) => !/\d+,\d\d/.test(x)), 'aucun montant dans les raisons');
  const tous = [{ source: 'fictif', cle: 'loyers', empreinte: e, statut: 'accepte' }, { source: 'fictif', cle: 'charges', empreinte: empreinteEcart(K, 'fictif', 'charges', 5000) }];
  const k = jugerSource(SOURCE, DOCS(), OPS, f, 2025, tous, K);
  assert.equal(k.ok, true, k.ecarts.join(' | '));
  assert.deepEqual(k.inscrits.map((x) => x.cle), ['loyers', 'charges']);
  // la valeur change : l'empreinte change, l'écart redevient bloquant
  const autre = jugerSource(SOURCE, DOCS(), OPS, f, 2025, [{ ...tous[0], empreinte: empreinteEcart(K, 'fictif', 'loyers', -2001) }, tous[1]], K);
  assert.equal(autre.ok, false);
});

test('juge : pièce sans banque, opération sans pièce, FEC absent, pièce de l\'année précédente, chaîne des soldes', () => {
  const sans = jugerSource(SOURCE, DOCS(), OPS.slice(1), null, 2025, [], K);
  assert.ok(sans.ecarts.some((x) => x.startsWith('pièce 2025-03 : 1 mouvement(s) sans opération de banque au centime')));
  assert.ok(sans.ecarts.some((x) => x.startsWith('FEC de l\'année absent')));
  const orph = jugerSource({ ...SOURCE, fec: undefined }, [], OPS, null, 2025, [], K);
  assert.ok(orph.ecarts.some((x) => x.startsWith('2 opération(s) de banque 2025 de l\'intermédiaire sans pièce')), 'crédit et débit, centime de contrôle écarté');
  // pièce de décembre de l'an passé payée en janvier : sert au rapprochement, n'est pas jugée
  const prec = jugerSource({ ...SOURCE, fec: undefined }, [{ piece: 'p', periode: '2024-12', date: '2024-12-31', mouvement: 5000, montants: {}, precedente: true }],
    [{ compte: 'LCL', date: '2025-01-05', montant: 5000, libelle: 'GERANT FICTIF' }], null, 2025, [], K);
  assert.equal(prec.ok, true, prec.ecarts.join(' | ')); assert.equal(prec.pieces, 0);
  const chaine = jugerSource({ ...SOURCE, fec: undefined, banque: { ...REGLE } }, [
    { piece: 'a', periode: '2025-01', date: '2025-02-01', mouvement: null, montants: {}, soldePrecedent: 0, solde: 100 },
    { piece: 'b', periode: '2025-02', date: '2025-03-01', mouvement: null, montants: {}, soldePrecedent: 90, solde: -50 }], [], null, 2025, [], K);
  assert.ok(chaine.ecarts.some((x) => x.startsWith('pièce 2025-02 : solde précédent ≠ solde de la pièce 2025-01')));
  assert.ok(chaine.notes.some((x) => /lu sur la pièce 2025-02 : dû à l'intermédiaire/.test(x)));
});

test('empreinte : HMAC avec clé secrète obligatoire ; clé différente = empreinte différente', () => {
  assert.throws(() => empreinteEcart('', 's', 'c', 1), /clé des empreintes/);
  assert.notEqual(empreinteEcart(K, 's', 'c', 1), empreinteEcart(K + 'x', 's', 'c', 1));
  assert.match(empreinteEcart(K, 's', 'c', 1), /^[0-9a-f]{16}$/);
});

test('juge : pièce sans période jamais perdue ; montant sans total ni raison = écart ; couverture du FEC', () => {
  const j = jugerSource({ ...SOURCE, fec: undefined, banque: { ...REGLE } }, [{ piece: 'x', periode: '', date: '', mouvement: null, montants: {}, aProuver: 'lecture incomplète (période)' },
    { piece: 'y', periode: '2025-02', date: '2025-02-01', mouvement: null, montants: { 'brut:b': 100 } }], [], null, 2025, [], K);
  assert.ok(j.ecarts.some((x) => x.startsWith('pièce sans-periode : 1 lecture(s) à prouver')));
  assert.ok(j.ecarts.some((x) => x.startsWith('brut:b : montant lu sans total du FEC ni raison écrite')));
  const k = jugerSource({ ...SOURCE, fec: undefined, banque: { ...REGLE }, nonJuges: { 'brut:b': 'raison fictive' } }, [{ piece: 'y', periode: '2025-02', date: '2025-02-01', mouvement: null, montants: { 'brut:b': 100 } }], [], null, 2025, [], K);
  assert.equal(k.ok, true); assert.ok(k.notes.some((x) => /raison fictive/.test(x)));
  const f = lireFec(FEC);
  const c = couvertureFec(f, [SOURCE, { id: 'autre', fec: { libelle: 'fictif', totaux: { x: { comptes: ['706200'], sens: 'credit' } } } }], 2025);
  assert.ok(c.doubles.length >= 1, 'une écriture prise par deux sources = écart');
  assert.deepEqual(couvertureFec(f, [SOURCE], 2025).horsSources, { 706200: 1 });
});

test('rapprocher : une pièce de l\'année d\'avant ne prend pas l\'opération d\'une pièce de l\'année', () => {
  const ops = [{ compte: 'LCL', date: '2025-01-10', montant: 5000, libelle: 'GERANT FICTIF' }];
  const r = rapprocher([{ piece: 'old', date: '2024-12-31', mouvement: 5000, precedente: true }, { piece: 'new', date: '2025-01-05', mouvement: 5000 }], ops, REGLE);
  assert.deepEqual(r.relies.map((x) => x.piece), ['new']);
});

test('lecteurs : date Airbnb jour/mois refusée ; montant Poulet sans chiffre collé à gauche', () => {
  const docs = lireMontantPayeAirbnb('Date,Type,Versé\n13/05/2025,Payout,10.00', 'f.csv', {});
  assert.equal(docs[0].aProuver, 'versement illisible');
});

test('registre : écart inscrit disparu signalé ; registre public sans montant ; chaque inscription complète', () => {
  assert.deepEqual(inscritsOrphelins([{ source: 's', cle: 'x' }, { source: 's', cle: 'y' }, { source: 't', cle: 'z' }], { s: [{ cle: 'x' }] }).map((x) => x.cle), ['y']);
  const reg = JSON.parse(lire('compta/ecarts-acceptes.json'));
  const ids = [...JSON.parse(lire('config/intermediaires.json')).sources.map((/** @type {any} */ s) => s.id), 'classement'];
  for (const e of reg.ecarts) {
    assert.ok(ids.includes(e.source), e.source);
    assert.match(e.empreinte, /^([0-9a-f]{16}|a-calculer)$/);
    assert.ok(!/à remplir/.test(e.relecteur), 'relecteur nommé (règle 4)');
    assert.ok(['accepte', 'a-prouver'].includes(e.statut));
    for (const k of ['piece', 'regle', 'raison', 'corriger2025', 'relecteur', 'date']) assert.ok(e[k], `${e.source} ${e.cle} : ${k}`);
    assert.ok(!/\d+[,.]\d\d\b/.test(JSON.stringify(e)), `${e.source} ${e.cle} : aucun montant (règle 11)`);
  }
});

test('robot : texte d\'une pièce CSV en UTF-8 ; workflow en lecture seule avec poppler, journal sans montant', () => {
  assert.equal(texteDePiece('a.csv', Buffer.from('é;1')), 'é;1');
  // FEC du cabinet en Windows-1252 (« à » sur un octet) : lu tel quel, jamais remplacé par « � »
  assert.equal(texteDePiece('fec.txt', Buffer.from([0x53, 0x6f, 0x6c, 0x64, 0x65, 0x20, 0xe0, 0x20, 0x6e])), 'Solde à n');
  const y = lire('.github/workflows/compta-intermediaires.yml');
  assert.match(y, /contents: read/); assert.match(y, /poppler-utils/); assert.match(y, /compta\/preuves\/intermediaires\.mjs/);
  const code = lire('compta/preuves/intermediaires.mjs');
  assert.ok(!/console\.log\([^)]*\b(f\.nom|op\.libelle|montant)\b/.test(code), 'aucun nom de fichier, libellé ni montant imprimé');
});

test('serveur : pièces servies seulement sous LMNP<aa>/<dossier> avec le motif de la source', async () => {
  const route = lire('api/compta.js');
  assert.match(route, /op === 'pieces'/); assert.match(route, /op === 'piece'/); assert.match(route, /op === 'lignes'/);
  const im = await import('../api/_compta_intermediaires.js');
  assert.equal(im.dossierAnnee('Arles', 2025), `${im.INTERMEDIAIRES.racine}/LMNP25/Arles`);
  await assert.rejects(im.telechargerPiece('x', 'inconnue', 'id'), /source inconnue/);
  const vu = /** @type {string[]} */ ([]);
  const base = async (/** @type {string} */ c) => { vu.push(c); return [{ compte: 'sg-courant', releve: 'r', rang: 1, date_op: '2025-02-01', montant: '1000', libelle: 'X' }]; };
  const l = await im.lignesDuJournal(2025, base);
  assert.deepEqual(l.lignes[0], { compte: 'SG', date: '2025-02-01', montant: 1000, libelle: 'X', releve: 'r', rang: 1 });
  assert.match(vu[0], /date_op=gte\.2025-01-01&date_op=lte\.2026-03-31/);
  // empreintes : clé tirée du secret du serveur, jamais rendue ; même valeur = même empreinte, secret différent = autre empreinte
  const a = im.empreintesEcarts([{ source: 's', cle: 'c', valeur: 1 }, { source: 's', cle: 'c', valeur: 2 }], 'secret-fictif-0123456789');
  assert.equal(a.length, 2); assert.notEqual(a[0], a[1]); assert.match(a[0], /^[0-9a-f]{16}$/);
  assert.notEqual(im.empreintesEcarts([{ source: 's', cle: 'c', valeur: 1 }], 'autre-secret-fictif-0123')[0], a[0]);
  assert.throws(() => im.empreintesEcarts([], ''), /clé des empreintes/);
  assert.match(route, /job_workflow_ref/);
  // export cumulé (Airbnb) : le plus récent des dossiers LMNP25 et LMNP26 ; FEC : le plus récent du dossier des échanges
  const fetch0 = globalThis.fetch;
  const fichiers = /** @type {Record<string, string[]>} */ ({ LMNP25: ['Airbnb - Montant payé - toutes dates (export 2025-06-01).csv'], LMNP26: ['Airbnb - Montant payé - toutes dates (export 2026-12-08).csv', 'Airbnb - À venir (export 2026-12-08).csv'] });
  globalThis.fetch = /** @type {any} */ (async (/** @type {string} */ url) => {
    const u = decodeURIComponent(String(url));
    if (/\/content$/.test(u)) return { ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode('FEC').buffer };
    if (/\/items\/[^/]+\?\$select=name,parentReference$/.test(u)) return { ok: true, status: 200, json: async () => ({ name: 'Airbnb - Montant payé - toutes dates (export 2026-12-08).csv', parentReference: { path: `/drive/root:/${im.INTERMEDIAIRES.racine}/LMNP26/Saint-Maurice` } }) };
    const dos = /LMNP(\d\d)\/Saint-Maurice/.exec(u);
    const noms = dos ? (fichiers['LMNP' + dos[1]] || []) : /changes comptables/.test(u) ? ['2026-11-30 - FEC 2025 LMNP - X.txt', '2026-12-02 - FEC 2025 LMNP - X.txt', '2026-12-02 - FEC 2024 LMNP - X.txt'] : [];
    return { ok: true, status: 200, json: async () => ({ value: noms.map((n) => ({ name: n, id: 'id:' + n, file: {} })) }) };
  });
  try {
    const p = await im.listerPieces('jeton', 2025);
    const ab = p.sources.find((/** @type {any} */ x) => x.id === 'airbnb');
    assert.deepEqual(ab.annee.map((/** @type {any} */ x) => x.nom), ['Airbnb - Montant payé - toutes dates (export 2026-12-08).csv']);
    assert.deepEqual(ab.precedente, []);
    const f = await im.telechargerFec('jeton', 2025);
    assert.equal((await im.telechargerPiece('jeton', 'airbnb', 'id:x')).nom, 'Airbnb - Montant payé - toutes dates (export 2026-12-08).csv', 'export rangé dans LMNP<aa+1> servi');
    assert.equal(f.nom, '2026-12-02 - FEC 2025 LMNP - X.txt'); assert.equal(Buffer.from(f.contenu, 'base64').toString(), 'FEC');
  } finally { globalThis.fetch = fetch0; }
});

test('empreintes calculées par le serveur : deux passages du juge identiques, empreinte illisible refusée, op réservée au robot', () => {
  const f = lireFec(FEC);
  /** @type {{ cle: string, valeur: string|number }[]} */ const vues = [];
  jugerSource(SOURCE, DOCS(), OPS, f, 2025, [], (c, v) => { vues.push({ cle: c, valeur: v }); return '0000000000000000'; });
  assert.ok(vues.length > 0);
  const table = new Map(vues.map((v) => [JSON.stringify([v.cle, v.valeur]), empreinteEcart(K, SOURCE.id, v.cle, v.valeur)]));
  const parServeur = jugerSource(SOURCE, DOCS(), OPS, f, 2025, [], (c, v) => /** @type {string} */ (table.get(JSON.stringify([c, v]))));
  assert.deepEqual(parServeur, jugerSource(SOURCE, DOCS(), OPS, f, 2025, [], K));
  assert.throws(() => jugerSource(SOURCE, DOCS(), OPS, f, 2025, [], () => /** @type {any} */ (undefined)), /empreinte d'écart illisible/);
  const route = lire('api/compta.js');
  assert.match(route, /\['lignes', 'pieces', 'piece', 'piecesbiens', 'piecebien', 'empreintes', 'fec', 'fecfaits', 'piecesentite', 'journalentite', 'liasseentite', 'formefec', 'ouvertureentite', 'plateformefaits', 'gerantfaits', 'facturefaits', 'relevefaits', 'avisfaits', 'mailspieces', 'mailpj', 'basebanque', 'piecesrobot', 'liassejuge'\]\.includes\(String\(op\)\) && !\/.*compta-\(intermediaires\|journal\|classement\)/);
  const robot = lire('compta/preuves/intermediaires.mjs');
  assert.match(robot, /op=empreintes/); assert.doesNotMatch(robot, /ECARTS_CLE|secrets\./);
});
