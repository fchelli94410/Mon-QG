// Lot nuits-booking-mois-1 (28/12/2026, étape 76) : relevés mensuels des réservations Booking, tous biens, un classeur par mois de départ.
// Données inventées (dépôt public) ; cas de docs/lancements/LOT-nuits-booking-mois-1.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { readFileSync } from 'node:fs';
import { faitsBookingMois, relevesUtiles, LECTEUR_MOIS } from '../compta/faits/booking-mois.js';
import { faitsReleveAnnuel, faitsBookingSejours } from '../compta/faits/releves-nuits.js';
import { jeuNuits } from '../compta/faits/nuits.js';
import { rangerNuits } from '../api/_compta_faits_nuits.js';
import { listerPiecesNuits } from '../api/_compta_pieces_nuits.js';
import { creerFaits } from '../api/_faits.js';

const AN = 2026, T0 = new Date('2027-01-20T00:00:00Z');
// ---------- petit classeur ----------
const crc = (/** @type {Buffer} */ b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
function zip(/** @type {Record<string, string>} */ fichiers) {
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
const TETE = ['Booking number', 'Invoice number', 'Booked on', 'Check-in', 'Check-out', 'Booker name', 'Guest name', 'Rooms', 'Persons', 'Room nights', 'Commission %', 'Original amount', 'Final amount', 'Commission amount', 'Payment fee', 'Status', 'Guest request', 'Currency', 'Hotel id', 'Property name', 'City', 'Country'];
/** @typedef {string | { n: string }} Cellule */
/** ligne d'une réservation ; { n } = cellule en nombre @returns {Cellule[]} */
const resa = (/** @type {Cellule} */ num, /** @type {Cellule} */ a, /** @type {Cellule} */ d, /** @type {number} */ nuits, statut = 'OK', hotel = '700001', facture = '55') => [num, facture, '1970-01-01T00:00', a, d, 'Voyageur Fictif', 'Voyageur Fictif', { n: '1' }, { n: '2' }, { n: String(nuits) }, '17.00', '100', '100', '17', '1', statut, '', 'EUR', hotel, 'Bien inventé', 'Ville', 'France'];
const lettre = (/** @type {number} */ i) => String.fromCharCode(65 + i);
const feuille = (/** @type {Cellule[][]} */ l) => `<worksheet><sheetData>${l.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => (v === '' ? '' : typeof v === 'string' ? `<c r="${lettre(x)}${y + 1}" t="inlineStr"><is><t>${v}</t></is></c>` : `<c r="${lettre(x)}${y + 1}"><v>${v.n}</v></c>`)).join('')}</row>`).join('')}</sheetData></worksheet>`;
const classeur = (/** @type {Cellule[][]} */ lignes, { tete = TETE, d1904 = false, feuille2 = /** @type {Cellule[][]} */ ([]) } = {}) => zip({
  'xl/workbook.xml': `<workbook><workbookPr${d1904 ? ' date1904="1"' : ''}/><sheets><sheet name="A" sheetId="1" r:id="r1"/><sheet name="B" sheetId="2" r:id="r2"/></sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Target="worksheets/sheet2.xml"/></Relationships>',
  'xl/worksheets/sheet1.xml': feuille([tete, ...lignes]), 'xl/worksheets/sheet2.xml': feuille(feuille2) });
const f = (/** @type {Buffer} */ octets, id = 'M1') => ({ octets, nom: 'x.xls', id, modifie: '2027-01-05T00:00:00Z' });
const champs = (/** @type {Buffer} */ o) => faitsBookingMois(f(o)).faits.map(([, v]) => ({ reference: v.reference, ...v.champs }));

test('lecture : classeur nommé .xls, deux établissements, valeurs utiles seulement', () => {
  const o = classeur([resa('901', '2026-03-02', '2026-03-05', 3), resa('902', '2026-03-10', '2026-03-12', 0, 'CANCELLED', '700002')]);
  assert.deepEqual(champs(o), [{ reference: '901', etablissement: '700001', statut: 'OK', arrivee: '2026-03-02', depart: '2026-03-05', nuits: 3, facture: 1 }, { reference: '902', etablissement: '700002', statut: 'CANCELLED', arrivee: '2026-03-10', depart: '2026-03-12', nuits: 0, facture: 1 }]);
  assert.ok(!/Fictif|inventé|17\.00/.test(JSON.stringify(faitsBookingMois(f(o)))), 'ni voyageur, ni montant, ni nom du bien');
  assert.deepEqual(champs(classeur([])), [], 'mois sans aucune réservation : lu, aucune ligne');
});

test('lecture : nombres et dates du tableur remis en texte seulement si exacts', () => {
  const [l] = champs(classeur([resa({ n: '6.0000000010000000E9' }, { n: '46083' }, '2026-03-05 00:00:00', 2)]));
  assert.equal(l.reference, '6000000001'); assert.equal(l.arrivee, '2026-03-02'); assert.equal(l.depart, '2026-03-05');
  assert.throws(() => champs(classeur([resa('901', { n: '46083' }, '2026-03-05', 3)], { d1904: true })), /1904/);
  assert.equal(champs(classeur([resa('901', '2026-03-02', '2026-03-05', 3)], { d1904: true })).length, 1, 'dates en texte : le calendrier ne compte pas');
  assert.throws(() => champs(classeur([resa({ n: '1.5' }, '2026-03-02', '2026-03-05', 3)])), /numéro/);
});

test('lecture : autre format, deux feuilles, colonne absente, ligne incomplète = relevé entier refusé', () => {
  assert.throws(() => champs(Buffer.from('<html>x</html>')), /pas un classeur/);
  assert.throws(() => champs(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1])), /pas un classeur/);
  assert.throws(() => champs(zip({ 'a.txt': 'x' })), /classeur/);
  const ok = resa('901', '2026-03-02', '2026-03-05', 3);
  assert.throws(() => champs(classeur([ok], { feuille2: [['x']] })), /plusieurs feuilles/);
  assert.throws(() => champs(classeur([ok], { tete: TETE.map((x) => (x === 'Status' ? 'Statut' : x)) })), /Status/);
  assert.throws(() => champs(classeur([ok, resa('', '2026-03-02', '2026-03-05', 3)])), /vide/);
  assert.throws(() => champs(classeur([[...ok, 'en trop']])), /décalée/);
  assert.throws(() => champs(classeur([resa('901', '2026-02-30', '2026-03-05', 3)])), /dates/);
  assert.throws(() => champs(classeur([resa('901', '2026-03-05', '2026-03-05', 0)])), /départ/);
});

// ---------- calcul ----------
const BIENS = [{ id: 'biena', nom: 'Bien A', nuits: { booking: ['700001'], directs: { [AN]: [] } } }, { id: 'bienb', nom: 'Bien B', nuits: { booking: ['700002'], directs: { [AN]: [] } } }];
const cfg = { biens: BIENS, abritel: { proprietes: {}, nuits: { statuts: { R: 'ok' } } }, airbnb: { annonces: {}, date_export: null, types: { R: {} }, nuits: { statuts: { ok: 'ok' }, sejour: ['R'] } }, autres: ['contrats'], pieces: { statuts: { OK: 'ok', CANCELLED: 'annulee', NO_SHOW: 'annulee' }, annonces: {}, codes_postaux: {} } };
const p2 = (/** @type {number} */ n) => String(n).padStart(2, '0');
/** relevé d'un mois : une nuit par bien, plus les lignes données */
const mois = (/** @type {string} */ m, /** @type {Cellule[][]} */ plus = [], { a = true, b = true } = {}) => classeur([...(a ? [resa(`1${m.replace('-', '')}`, `${m}-10`, `${m}-11`, 1)] : []), ...(b ? [resa(`2${m.replace('-', '')}`, `${m}-20`, `${m}-22`, 2, 'OK', '700002')] : []), ...plus]);
const piece = (/** @type {string | null} */ m, /** @type {Buffer | string} */ o, id = `M${m}`) => { const lu = typeof o === 'string' ? null : faitsBookingMois(f(o, id)); return { source: 'm', sorte: 'mois', plateforme: 'booking', id, modifie: null, version: 'v', mois: m, doc: lu ? lu.doc[0] : null, illisible: lu ? null : o, faits: lu ? lu.faits : [] }; };
const TOUS = [...Array.from({ length: 12 }, (_, i) => `${AN}-${p2(i + 1)}`), `${AN + 1}-01`];
/** les treize relevés, certains remplacés (null = absent) */
const annee = (/** @type {Record<string, Buffer | string | null>} */ autres = {}) => TOUS.filter((m) => autres[m] !== null).map((m) => piece(m, autres[m] ?? mois(m)));
const calcul = (/** @type {any[] | undefined} */ releves, /** @type {any[]} */ pieces = []) => jeuNuits(AN, { abritel: null, airbnb: null, pieces, ...(releves ? { releves_mois: releves } : {}) }, cfg, T0).jeu[1];
const bien = (/** @type {any} */ c, id = 'biena') => c.biens.find((/** @type {any} */ b) => b.bien === id);
const incomplets = (/** @type {any} */ b) => b.mois.filter((/** @type {any} */ m) => m.incomplet).map((/** @type {any} */ m) => m.mois);

test('calcul : tous les relevés là = année complète, chaque ligne à son bien', () => {
  const c = calcul(annee());
  assert.equal(bien(c).total, 12); assert.equal(bien(c, 'bienb').total, 24); assert.equal(bien(c).complet, true); assert.deepEqual(bien(c).aVerifier, []);
  assert.equal(c.entrees.releves_mois.length, 13); assert.ok(!JSON.stringify(c.entrees).includes('"faits"')); assert.equal(c.couverture.booking.plus_long, 30);
});

test('calcul : mois sans ligne du bien = pas prouvé à 0, dit dans « à fournir » seulement', () => {
  const c = calcul(annee({ '2026-02': mois('2026-02', [], { a: false }) })), b = bien(c);
  assert.deepEqual(incomplets(b), [1, 2]); assert.match(b.mois[1].aFournir[0], /février 2026 : aucune ligne de ce bien/); assert.deepEqual(b.aVerifier, []);
  assert.equal(bien(c, 'bienb').complet, true);
});

test('calcul : annulée, absent, statut inconnu, nuits différentes', () => {
  const b = bien(calcul(annee({ '2026-05': mois('2026-05', [resa('31', '2026-05-01', '2026-05-03', 0, 'CANCELLED'), resa('32', '2026-05-05', '2026-05-06', 0, 'NO_SHOW')]) })));
  assert.equal(b.mois[4].nuits, 1); assert.equal(b.mois[4].etat, 'ok');
  const x = bien(calcul(annee({ '2026-05': mois('2026-05', [resa('31', '2026-05-01', '2026-05-03', 2, 'AUTRE'), resa('32', '2026-05-15', '2026-05-17', 1)]) })));
  assert.equal(x.mois[4].nuits, 1); assert.equal(x.mois[4].aVerifier, 4); assert.equal(x.mois[4].etat, 'a-verifier');
});

test('calcul : séjour à cheval sur deux mois ou deux années : chaque nuit dans son mois', () => {
  const b = bien(calcul(annee({ '2026-09': mois('2026-09', [resa('41', '2026-08-30', '2026-09-02', 3)]), '2026-01': mois('2026-01', [resa('42', '2025-12-30', '2026-01-03', 4)]) })));
  assert.equal(b.mois[7].nuits, 3); assert.equal(b.mois[8].nuits, 2); assert.equal(b.mois[0].nuits, 3);
});

test('calcul : un séjour long lu allonge les relevés demandés', () => {
  const b = bien(calcul(annee({ '2026-06': mois('2026-06', [resa('43', '2026-04-15', '2026-06-05', 51)]) })));
  assert.deepEqual(incomplets(b), [12], 'le 31 décembre + 51 nuits demande février'); assert.match(b.mois[11].aFournir[0], /février 2027/);
  assert.deepEqual(incomplets(bien(calcul(annee({ '2026-06': mois('2026-06', [resa('43', '2026-04-15', '2026-06-05', 0, 'CANCELLED')]) })))), [], 'annulé : ne compte pas');
});

test('calcul : relevé manquant au milieu = tous les mois d\'avant incomplets (un séjour long peut y être écrit)', () => {
  const b = bien(calcul(annee({ '2026-06': null }))); assert.deepEqual(incomplets(b), [1, 2, 3, 4, 5, 6]); assert.match(b.mois[0].aFournir[0], /juin 2026/);
});

test('calcul : séjour maintenu avec 0 nuit écrite = à vérifier', () => {
  const b = bien(calcul(annee({ '2026-05': mois('2026-05', [resa('33', '2026-05-01', '2026-05-04', 0)]) }))); assert.equal(b.mois[4].nuits, 1); assert.equal(b.mois[4].aVerifier, 3);
});

test('calcul : relevé mal nommé refusé à chaque calcul, ses séjours pas comptés', () => {
  const p = annee(); const mars = /** @type {any} */ (p.find((x) => x.mois === '2026-03')); mars.mois = '2026-04'; p.splice(3, 1);
  const c = calcul(p), b = bien(c);
  assert.equal(b.mois[2].nuits, 0); assert.deepEqual(incomplets(b), [1, 2, 3, 4], 'le 31 janvier + 30 nuits demande mars'); assert.ok(b.aVerifier.some((/** @type {string} */ r) => /avril 2026 refusé/.test(r)));
});

test('calcul : ligne sans n° de facture = mois lu mais pas prouvé', () => {
  const b = bien(calcul(annee({ '2026-12': mois('2026-12', [resa('51', '2026-12-27', '2026-12-28', 1, 'OK', '700001', '')]) })));
  assert.equal(b.mois[11].nuits, 2); assert.equal(incomplets(b).length, 12, 'janvier suivant est lu : décembre est un trou'); assert.match(b.mois[11].aFournir[0], /facture/);
  assert.deepEqual(incomplets(bien(calcul(annee({ '2026-12': mois('2026-12', [resa('51', '2026-12-27', '2026-12-28', 1, 'OK', '700001', '')]), '2027-01': null })))), [11, 12], 'dernier relevé lu');
});

test('calcul : relevé attendu nommé ; copie comptée une fois ; deux versions différentes = à vérifier', () => {
  const b = bien(calcul(annee({ '2026-12': null, '2027-01': null })));
  assert.deepEqual(incomplets(b), [11, 12]); assert.match(b.mois[10].aFournir[0], /décembre 2026/); assert.match(b.mois[11].aFournir[0], /décembre 2026 ; .*janvier 2027/);
  const copie = bien(calcul([...annee(), piece('2026-03', mois('2026-03'), 'COPIE')]));
  assert.equal(copie.total, 12); assert.equal(copie.complet, true);
  const deux = bien(calcul([...annee(), piece('2026-03', mois('2026-03', [resa('61', '2026-03-01', '2026-03-03', 2)]), 'V2')]));
  assert.equal(deux.mois[2].nuits, 1); assert.equal(deux.mois[2].aVerifier, 2); assert.ok(deux.aVerifier.some((/** @type {string} */ r) => /deux versions/.test(r))); assert.deepEqual(incomplets(deux), [1, 2, 3]);
});

test('calcul : relevé illisible, nom sans mois, établissement inconnu : dits ; un mois inutile à l\'année ne gêne pas', () => {
  const b = bien(calcul(annee({ '2026-04': 'abîmé' })));
  assert.deepEqual(incomplets(b), [1, 2, 3, 4]); assert.ok(b.aVerifier.some((/** @type {string} */ r) => /avril 2026 illisible/.test(r)));
  assert.ok(bien(calcul([...annee(), piece(null, mois('2026-04'), 'N')])).aVerifier.some((/** @type {string} */ r) => /sans mois lisible/.test(r)));
  assert.ok(bien(calcul(annee({ '2026-04': mois('2026-04', [resa('71', '2026-04-01', '2026-04-02', 1, 'OK', '799999')]) }))).aVerifier.some((/** @type {string} */ r) => /établissement inconnu/.test(r)));
  const apres = (/** @type {any[]} */ l) => bien(calcul([...annee(), ...l]));
  assert.match(apres([piece('2027-02', 'abîmé')]).mois[11].aFournir[0], /février 2027 : illisible/); assert.match(apres([piece('2027-03', mois('2027-03'))]).mois[11].aFournir[0], /février 2027/);
  assert.equal(apres([piece('2027-02', mois('2027-02', [resa('72', '2027-02-01', '2027-02-02', 1, 'OK', '700001', '')]))]).complet, true, 'février en cours, pas facturé : normal');
});

const annuel = (/** @type {number} */ nuits, /** @type {number[]} */ q, faits = true) => { const lu = faitsReleveAnnuel('booking', f(Buffer.from([`Property ID,Total booked nights per year,${[1, 2, 3, 4].map((t) => `Number of paid bookings with check-out date in Q${t}`).join(',')}`, `700001,${nuits},${q.join(',')}`].join('\n')), 'A')); return { source: 'a', sorte: 'annuel', plateforme: 'booking', id: 'A', modifie: null, version: 'v', doc: faits ? lu.doc[0] : null, illisible: faits ? null : 'abîmé', faits: faits ? lu.faits : [] }; };
test('calcul : relevé fiscal annuel présent = lui seul juge ; égal aux relevés mensuels = année prouvée, même avec un mois vide', () => {
  const vide = annee({ '2026-02': mois('2026-02', [], { a: false }) });
  const b = bien(calcul(vide, [annuel(11, [2, 3, 3, 3])]));
  assert.equal(b.complet, true); assert.equal(b.preuves_annuelles[0].prouvee, true); assert.equal(b.total, 11);
  const ecart = bien(calcul(annee(), [annuel(13, [3, 3, 3, 3])])); assert.equal(ecart.complet, false); assert.ok(ecart.aVerifier.some((/** @type {string} */ r) => /relevé fiscal annuel/.test(r)));
  assert.equal(bien(calcul(annee(), [annuel(12, [3, 3, 3, 3], false)])).complet, false, 'illisible');
  const trou = bien(calcul(annee({ '2026-07': null }), [annuel(11, [3, 3, 2, 3])])); assert.equal(trou.complet, false, 'un relevé mensuel absent : rien à comparer'); assert.match(trou.aFournir[0], /juillet 2026/);
  // le relevé fiscal compte par date de départ : un séjour du Nouvel An n'est vu que dans le relevé de janvier suivant
  const sans = bien(calcul(annee({ '2027-01': null }), [annuel(12, [3, 3, 3, 3])])); assert.equal(sans.complet, false); assert.match(sans.aFournir[0], /janvier 2027/);
  assert.equal(bien(calcul(annee({ '2027-01': mois('2027-01', [resa('81', '2027-01-20', '2027-01-21', 1, 'OK', '700001', '-')]) }), [annuel(12, [3, 3, 3, 3])])).complet, false, 'janvier pas facturé');
  const vide1 = bien(calcul(annee({ '2027-01': classeur([]) }), [annuel(12, [3, 3, 3, 3])])); assert.equal(vide1.complet, false, 'janvier vide : pris trop tôt ?'); assert.match(vide1.aFournir[0], /janvier 2027/);
});

test('calcul : même séjour dans le CSV annuel et le relevé mensuel compté une fois ; différent = à vérifier', () => {
  const csv = (/** @type {string} */ depart, /** @type {number} */ n) => { const lu = faitsBookingSejours(f(Buffer.from(`Hotel id,Booking number,Check-in,Check-out,Room nights,Status\n700001,1202603,2026-03-10,${depart},${n},OK`), 'S')); return { source: 's', sorte: 'sejours', plateforme: 'booking', id: 'S', modifie: null, version: 'v', doc: lu.doc[0], illisible: null, faits: lu.faits }; };
  const b = bien(calcul(annee(), [csv('2026-03-11', 1)])); assert.equal(b.total, 12); assert.equal(b.complet, true); assert.equal(b.preuves_annuelles[0].sejours_lus, 12);
  assert.equal(bien(calcul(annee(), [csv('2026-03-12', 2)])).mois[2].etat, 'a-verifier');
  // un CSV annuel, même du bien, ne dispense d'aucun relevé mensuel attendu
  const sans = bien(calcul(annee({ '2027-01': null }), [csv('2026-03-11', 1), annuel(12, [3, 3, 3, 3])])); assert.equal(sans.complet, false); assert.equal(sans.preuves_annuelles[0].prouvee, false);
  // séjour que le relevé arrêté de son mois n'a pas
  const inconnu = csv('2026-03-11', 1); inconnu.faits = inconnu.faits.map(([k, v]) => [k, { ...v, reference: '999', champs: { ...v.champs, arrivee: '2026-03-15', depart: '2026-03-18', nuits: 3 } }]);
  const x = bien(calcul(annee(), [inconnu])); assert.equal(x.total, 12); assert.equal(x.mois[2].aVerifier, 3);
});

test('sans relevé mensuel (2025 et avant) : jeu sans aucun champ ni texte nouveau', () => {
  const c = calcul(undefined); assert.ok(!/mensuel|releves_mois/.test(JSON.stringify(c))); assert.ok(!('booking' in c.couverture));
  assert.match(bien(c).mois[0].aFournir[0], /relevé fiscal annuel Booking/);
});

// ---------- rangement ----------
const memoire = () => { /** @type {Map<string, any>} */ const m = new Map(); return { m,
  inserer: async (/** @type {[string, any][]} */ l) => { const s = new Set(); for (const [k, v] of l) if (!m.has(k)) { m.set(k, JSON.parse(JSON.stringify(v))); s.add(k); } return s; },
  lire: async (/** @type {string[]} */ c) => new Map(c.filter((k) => m.has(k)).map((k) => [k, m.get(k)])),
  tranche: async (/** @type {string} */ p, /** @type {number} */ n) => [...m].filter(([k]) => k.startsWith(p)).sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, n).map(([cle, valeur]) => ({ cle, valeur })) }; };
const REGLES = JSON.parse(readFileSync(new URL('../config/papiers-annee.json', import.meta.url), 'utf8')).nuits;
const nomDe = (/** @type {string} */ m) => `Booking - Relevé de réservations x - reservationstatements_${m}.xls`;

test('rangement : lu une fois ; dossier suivant borné ; renommage vu ; 2025 ne liste rien ; panne = rien d\'écrit', async () => {
  const base = memoire(), faits = creerFaits(base); let lus = 0; /** @type {string[]} */ const dossiers = [];
  /** @type {Record<string, { nom: string, id: string, modifie: string }[]>} */ const disque = { 26: TOUS.slice(0, 12).map((m) => ({ nom: nomDe(m), id: m, modifie: 'j1' })), 27: ['2027-01', '2027-06'].map((m) => ({ nom: nomDe(m), id: m, modifie: 'j1' })) };
  const lister = async (/** @type {string} */ _at, /** @type {string} */ d) => { dossiers.push(d); const x = /LMNP(\d\d)\/.*Booking relevés/.exec(d); return x ? disque[x[1]] || [] : []; };
  const d = { faits, config: cfg, at: 'jeton', piecesNuits: { sources: [] }, lister, telecharger: async (/** @type {string} */ _a, /** @type {string} */ id) => { lus++; return mois(id); }, maintenant: new Date('2026-12-01T00:00:00Z') };
  const r1 = await rangerNuits(AN, d);
  assert.equal(r1.relevesMois, 13); assert.equal(r1.relevesMoisIllisibles, 0); assert.equal(lus, 13, 'juin 2027 jamais ouvert'); assert.equal(r1.moisComplets, 24);
  const r2 = await rangerNuits(AN, d); assert.equal(r2.deja, true); assert.equal(r2.ecrites, 0); assert.equal(lus, 13);
  disque[27].push({ nom: nomDe('2027-07'), id: '2027-07', modifie: 'j1' }); assert.equal((await rangerNuits(AN, d)).deja, true, 'un mois inutile ne refait rien');
  disque[26][3].nom = nomDe('2026-05'); const r3 = await rangerNuits(AN, { ...d, maintenant: new Date('2026-12-02T00:00:00Z') });
  assert.equal(r3.deja, false); assert.equal(lus, 13, 'renommé : pas relu'); assert.ok((await faits.jeuActif('nuits', AN))?.valeur.biens[0].aVerifier.some((/** @type {string} */ r) => /mai 2026 refusé/.test(r)));
  const n = base.m.size; await assert.rejects(rangerNuits(AN, { ...d, lister: async () => { throw new Error('OneDrive 503'); } }), /503/); assert.equal(base.m.size, n);
  dossiers.length = 0; const r5 = await rangerNuits(2025, d); assert.equal(dossiers.length, 0); assert.ok(!('relevesMois' in r5));
});

test('réglages réels : fichiers du dossier reconnus, mois lu, nom sans mois gardé et dit', async () => {
  const noms = [nomDe('2026-03'), nomDe('2026-03').replace('.xls', ' (1).XLS'), 'Relevé de réservations mars.xls', 'facture.pdf'];
  const l = await listerPiecesNuits('j', AN, { piecesNuits: REGLES, lecteur: LECTEUR_MOIS, lister: async (/** @type {string} */ _a, /** @type {string} */ d) => (/2026$/.test(d) ? noms.map((nom, i) => ({ nom: nom.normalize('NFD'), id: `i${i}` })) : []) });
  assert.deepEqual(l.map((x) => x.mois), ['2026-03', '2026-03', null]);
  assert.deepEqual(relevesUtiles([{ mois: null }, { mois: '2025-12' }, { mois: '2026-01' }, { mois: '2027-03' }, { mois: '2027-04' }], AN, REGLES.mois_suivants).map((x) => x.mois), [null, '2026-01', '2027-03']);
});
