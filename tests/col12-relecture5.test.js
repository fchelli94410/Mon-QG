// 07/12 (COL12, 5e relecture) : relecture de l'historique annuel des versements d'une plateforme. Un test par cas relevé.
// 1. fichier texte (PDF) : « lu » seulement si la somme des versements lus égale AU CENTIME le total annoncé (ou chaque total
//    du mois) ; pas de total ou somme différente = non lu « range le CSV de la plateforme » ; les milliers à espace
//    (« 2 450,00 », le « 2 » peut être une colonne nuits) ne sont acceptés qu'à cette condition ;
// 2. CSV : nombre de cellules d'une ligne ≠ en-tête = non lu (« 1 450,50 » non protégé dans un CSV à virgules) ; liste de
//    réservations (ni Type ni colonne de versement) = pas un historique ; textes recopiés tronqués à 100 caractères ;
// 3. un seul historique par bien, plateforme et année : CSV lu = PDF ignoré ; deux fichiers lus du même type = non lu ;
// 4. « Total 1 740,50 € » accepté ; Total brut / frais ignorés ; « + 450,00 » positif ; Paiement, Payment sent,
//    Reversement, Transfer to <nom> ; xlsx lu par colonnes (« nombre: » des cellules numériques, dates Excel en n° de série).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireHistoriqueVersements as L } from '../api/_historique_versements.js';
import { jugerEntreesLMNP } from '../api/_lmnp_entrees.js';
import { texteXlsx } from '../api/_compta.js';

const H = 'Historique des versements, édité le 31/12/2026\n';
const V = (r) => ('erreur' in r ? r.erreur : r.versements.map((v) => [v.date, v.centimes]));
const CSV = /range le CSV de la plateforme/;
const nonLu = (t, re, o) => { const r = L(t, o); assert.match(r.erreur || `lu : ${JSON.stringify(r)}`, re); assert.match(r.erreur, CSV); };

// ---------- 1. texte : le total annoncé décide ----------
test('relecture 5 : « 15/03/2026 2 450,00 € Versement » sans total = non lu, avec le message « range le CSV »', () => {
  nonLu(H + '15/03/2026 2 450,00 € Versement', /aucun total annoncé/);
});
test('relecture 5 : « 15/03/2026 2 450,00 € Versement » avec « Total : 2 450,00 € » = lu 2 450,00', () => {
  assert.deepEqual(V(L(H + '15/03/2026 2 450,00 € Versement\nTotal : 2 450,00 €')), [['2026-03-15', 245000]]);
});
test('relecture 5 : « 15/03/2026 2 450,00 € Versement » avec « Total : 450,00 € » (le 2 était les nuits) = non lu', () => {
  nonLu(H + '15/03/2026 2 450,00 € Versement\nTotal : 450,00 €', /total annoncé \(450\.00 €\) différent/);
});
test('relecture 5 : « Versement du 15/03/2026 : 2 450,00 € » sans total = non lu', () => {
  nonLu(H + 'Versement du 15/03/2026 : 2 450,00 €', /aucun total annoncé/);
});
test('relecture 5 : « Studio 2 450,00 » (espace insécable, logement « Studio ») : sans total non lu, total différent non lu', () => {
  const t = H + 'Versement 15/03/2026 Studio 2\u00a0450,00 €';
  nonLu(t, /aucun total annoncé/, { neutres: ['Studio'] });
  nonLu(t + '\nTotal : 450,00 €', /différent/, { neutres: ['Studio'] });
});
test('relecture 5 : PDF à plusieurs versements sans total = non lu (jamais lu à moitié)', () => {
  nonLu(H + 'Versement du 13/03/2026 1 100,00 €\nVersement du 06/08/2026 640,50 €', /aucun total annoncé/);
});
test('relecture 5 : totaux par mois égaux aux versements du mois = lu', () => {
  const t = H + 'Versement 15/03/2026 450,00 €\nVersement 20/03/2026 50,00 €\nTotal mars 2026 : 500,00 €\nVersement 20/04/2026 300,00 €\nTotal avril 2026 : 300,00 €';
  assert.deepEqual(V(L(t)), [['2026-03-15', 45000], ['2026-03-20', 5000], ['2026-04-20', 30000]]);
});
test('relecture 5 : total d’un mois différent de ses versements = non lu', () => {
  nonLu(H + 'Versement 15/03/2026 450,00 €\nTotal mars 2026 : 400,00 €\nVersement 20/04/2026 300,00 €\nTotal avril 2026 : 300,00 €', /total de 2026-03 annoncé \(400\.00 €\) différent/);
});
test('relecture 5 : mois avec versements mais sans total quand les autres mois en ont un = non lu', () => {
  nonLu(H + 'Versement 15/03/2026 450,00 €\nTotal mars 2026 : 450,00 €\nVersement 20/04/2026 300,00 €', /versements de 2026-04 sans total du mois/);
});
test('relecture 5 : « Total 1 740,50 € » (espace ordinaire après « Total ») accepté comme total', () => {
  const r = L(H + 'Versement 15/03/2026 1 740,50 €\nTotal 1 740,50 €');
  assert.deepEqual(V(r), [['2026-03-15', 174050]]);
  assert.equal(r.totalAnnonce, 174050);
});
test('relecture 5 : « Total brut » et « Total frais » ignorés, seul « Total versé » contrôle', () => {
  const r = L(H + 'Versement 15/03/2026 450,00 €\nTotal brut 500,00 €\nTotal frais 50,00 €\nTotal versé 450,00 €');
  assert.deepEqual(V(r), [['2026-03-15', 45000]]);
  assert.equal(r.totalAnnonce, 45000);
});
test('relecture 5 : « Total frais » seul n’est pas un total de contrôle = non lu (aucun total annoncé)', () => {
  nonLu(H + 'Versement 15/03/2026 450,00 €\nTotal frais 50,00 €', /aucun total annoncé/);
});
test('relecture 5 : « + 450,00 € » accepté, positif', () => {
  assert.deepEqual(V(L(H + 'Versement 15/03/2026 + 450,00 €\nTotal : 450,00 €')), [['2026-03-15', 45000]]);
});
test('relecture 5 : Abritel « Paiement » = mot de versement', () => {
  assert.deepEqual(V(L(H + 'Paiement 15/03/2026 450,00 € Payé\nTotal : 450,00 €')), [['2026-03-15', 45000]]);
});
test('relecture 5 : Vrbo « Payment sent » = mot de versement', () => {
  assert.deepEqual(V(L(H + 'Payment sent Mar 15, 2026 €450.00\nTotal : 450,00 €')), [['2026-03-15', 45000]]);
});
test('relecture 5 : Cleerz « Reversement propriétaire » = mot de versement', () => {
  assert.deepEqual(V(L(H + 'Cleerz - Reversement propriétaire 31/03/2026 1 234,56 €\nTotal : 1 234,56 €')), [['2026-03-31', 123456]]);
});
test('relecture 5 : Airbnb « Transfer to <nom du titulaire> » : le nom n’empêche pas la lecture', () => {
  assert.deepEqual(V(L(H + 'Mar 15, 2026 Payout Transfer to Jean Martin, IBAN ****1234 (EUR) €450.00\nTotal : 450,00 €')), [['2026-03-15', 45000]]);
});
test('relecture 5 : plus de 200 nombres sur une ligne = non lu (borne contre le coût au carré)', () => {
  const r = L(H + 'Versement 15/03/2026 ' + Array.from({ length: 201 }, () => '1').join(' a ') + '\nTotal : 1,00 €');
  assert.match(r.erreur || 'lu', /ligne 2/);
});
test('relecture 5 : ligne de plus de 5000 caractères avec des chiffres = non lu, vite', () => {
  const t0 = Date.now(), r = L(H + 'Versement 15/03/2026 ' + 'ab1 '.repeat(2000) + '450,00 €\nTotal : 450,00 €');
  assert.match(r.erreur || 'lu', /ligne 2/);
  assert.ok(Date.now() - t0 < 1000);
});

// ---------- 2. CSV ----------
test('relecture 5 : CSV à virgules, montant français non protégé « 1 450,50 » = non lu (cellules ≠ en-tête)', () => {
  assert.match(L('Date,Type,Paid Out\n03/15/2026,Payout,1 450,50\n03/20/2026,Payout,300,00').erreur, /ligne 2 : 4 cellules pour 3 colonnes d'en-tête/);
});
test('relecture 5 : CSV à points-virgules avec une cellule de trop = non lu', () => {
  assert.match(L('Date;Type;Détails;Versé;Devise\n15/03/2026;Versement;Virement;compte;450,00;EUR').erreur, /6 cellules pour 5 colonnes/);
});
test('relecture 5 : liste de réservations « Montant net » sans colonne Type ni de versement = pas un historique, non lu', () => {
  const t = 'Numéro de réservation;Date;Client;Montant;Commission;Montant net\n4012345678;15/03/2026;Jo;500,00;75,00;425,00';
  assert.match(L(t).erreur, /pas un historique de versements/);
});
test('relecture 5 : type inconnu très long recopié tronqué à 100 caractères dans le message', () => {
  const r = L(`Date;Type;Versé\n2026-03-15;Versement;450,00\n2026-03-16;${'X'.repeat(300)};5,00\n`);
  assert.match(r.erreur, /type « X+… » inconnu|type « X+ » inconnu/);
  assert.ok(r.erreur.length < 250, r.erreur);
});
test('relecture 5 : devise très longue recopiée tronquée à 100 caractères', () => {
  const r = L(`Date;Type;Devise;Versé\n2026-03-15;Versement;${'Y'.repeat(300)};450\n`);
  assert.match(r.erreur, /devise/);
  assert.ok(r.erreur.length < 250, r.erreur);
});
test('relecture 5 : cellule numérique xlsx « nombre:450.5 » et date Excel en n° de série 46096 = 15/03/2026', () => {
  assert.deepEqual(V(L('Date;Type;Versé\nnombre:46096;Versement;nombre:450.5\n')), [['2026-03-15', 45050]]);
});
test('relecture 5 : cellule numérique xlsx à plus de 2 décimales = non lu', () => {
  assert.match(L('Date;Type;Versé\nnombre:46096;Versement;nombre:450.123\n').erreur || 'lu', /ligne 2/);
});

// xlsx minimal (zip « stocké », sans CRC : le lecteur ne le vérifie pas)
function zip(entrees) {
  const locaux = [], centraux = [];
  let dec = 0;
  for (const [n, contenu] of entrees) {
    const nom = Buffer.from(n), d = Buffer.from(contenu);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt16LE(0x800, 6);
    l.writeUInt32LE(d.length, 18); l.writeUInt32LE(d.length, 22); l.writeUInt16LE(nom.length, 26);
    locaux.push(l, nom, d);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x800, 8);
    c.writeUInt32LE(d.length, 20); c.writeUInt32LE(d.length, 24); c.writeUInt16LE(nom.length, 28); c.writeUInt32LE(dec, 42);
    centraux.push(c, nom);
    dec += 30 + nom.length + d.length;
  }
  const cd = Buffer.concat(centraux), f = Buffer.alloc(22);
  f.writeUInt32LE(0x06054b50, 0); f.writeUInt16LE(entrees.length, 8); f.writeUInt16LE(entrees.length, 10); f.writeUInt32LE(cd.length, 12); f.writeUInt32LE(dec, 16);
  return Buffer.concat([...locaux, cd, f]);
}
const XLSX = zip([
  ['xl/workbook.xml', '<workbook><sheets><sheet name="Versements" sheetId="1"/></sheets></workbook>'],
  ['xl/sharedStrings.xml', '<sst><si><t>Date</t></si><si><t>Type</t></si><si><t>Versé</t></si><si><t>Référence</t></si><si><t>Versement</t></si></sst>'],
  ['xl/worksheets/sheet1.xml', '<worksheet><sheetData>'
    + '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c></row>'
    + '<row r="2"><c r="A2"><v>46096</v></c><c r="B2" t="s"><v>4</v></c><c r="C2"><v>450.5</v></c></row>'
    + '<row r="3"><c r="A3"><v>46101</v></c><c r="B3" t="s"><v>4</v></c><c r="C3"><v>1200</v></c></row>'
    + '</sheetData></worksheet>']
]);
test('relecture 5 : xlsx lu par colonnes : chaque cellule à sa place, lignes de même largeur, nombres marqués', () => {
  assert.equal(texteXlsx(XLSX, { colonnes: true }), '=== Feuille Versements ===\nDate;Type;Versé;Référence\nnombre:46096;Versement;nombre:450.5;\nnombre:46101;Versement;nombre:1200;');
});
test('relecture 5 : xlsx de bout en bout : 450.5 et 1200 lus aux dates Excel 15/03 et 20/03/2026', () => {
  assert.deepEqual(V(L(texteXlsx(XLSX, { colonnes: true }))), [['2026-03-15', 45050], ['2026-03-20', 120000]]);
});

// ---------- 3. un seul historique par bien, plateforme et année ----------
const bk = (date, montant) => ({ compte: 'BRED', date, montant, libelle: 'VIR BOOKING.COM BV', sens: 'credit' });
const P26 = 'LMNP26/Saint-Maurice/2026 - Booking - Historique des versements - Saint-Maurice.pdf';
const C26 = 'LMNP26/Saint-Maurice/2026 - Booking - Historique des versements - Saint-Maurice.csv';
const C26b = 'LMNP26/Saint-Maurice/2026 - Booking - Historique des versements (copie) - Saint-Maurice.csv';
const csv = 'Date;Type;Versé\n15/03/2026;Versement;300,00\n';
const juger = (historiques) => jugerEntreesLMNP({ entrees: [bk('2026-03-16', 300)], recettes: [], versements: Object.keys(historiques), historiques, auj: '2026-12-01' });
test('relecture 5 : PDF illisible + CSV lu du même historique : PDF ignoré, rien ne bloque', () => {
  const r = juger({ [P26]: 'Historique, édité le 31/12/2026\nVersement du 15/03/2026 300,00 €', [C26]: csv });
  assert.equal(r.lignes[0].statut, 'classée');
  assert.equal(r.bloquant, false);
  assert.deepEqual(r.historiquesNonLus, []);
});
test('relecture 5 : PDF lu + CSV lu du même historique : compté une seule fois (CSV), aucun écart', () => {
  const r = juger({ [P26]: 'Historique, édité le 31/12/2026\nVersement du 15/03/2026 300,00 €\nTotal : 300,00 €', [C26]: csv });
  assert.equal(r.lignes[0].statut, 'classée');
  assert.match(r.lignes[0].lib, /Saint-Maurice\.csv/);
  assert.equal(r.historiques.length, 1);
  assert.deepEqual(r.ecarts, []);
});
test('relecture 5 : deux CSV lus du même bien, plateforme et année = non lu « garde un seul fichier »', () => {
  const r = juger({ [C26]: csv, [C26b]: csv });
  assert.notEqual(r.lignes[0].statut, 'classée');
  assert.match(JSON.stringify(r.historiquesNonLus), /garde un seul fichier/);
});
