// Lot dates-papiers-2 (étape 77) : date imprimée du papier sur les écritures des plateformes, des conciergeries et des gérants.
// Un test au moins par cas de docs/lancements/LOT-dates-papiers-2.json. Papiers, dates, noms et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { formeFec } from '../compta/preuves/forme-fec.js';
import { cfgFormeLmnp } from '../api/_compta_fec_forme.js';
import { construireJournal } from '../compta/faits/journal.js';
import { dateDansPeriode, dateDuPapier } from '../compta/preuves/piece-ecriture.js';
import { ouvertureGerant } from '../compta/preuves/journal-gerants-ouverture.js';
import { ecrituresPlateformes } from '../compta/preuves/journal-plateformes.js';
import { ecrituresConciergerie } from '../compta/preuves/journal-conciergerie.js';
import { ecrituresGerants } from '../compta/preuves/journal-gerants.js';
import { VERSION_AIRBNB } from '../compta/faits/airbnb.js';
import { VERSION_ABRITEL } from '../compta/faits/abritel.js';
import { VERSION_TAXE_TVA } from '../compta/faits/taxe-tva.js';
import { VERSION_GERANT } from '../compta/faits/gerant.js';
import { lecteurFacture } from '../compta/faits/factures.js';

const req = createRequire(import.meta.url), JE = req('../config/journal-entites.json'), LMNP = JE.lmnp, G = req('../config/journal-gerants.json'), PLAN = req('../config/plan-comptable-lmnp.json').recettes;
const AN = 2031, sha = (x) => createHash('sha256').update(x).digest('hex'), S = sha('pdf'), p2 = (k) => String(k).padStart(2, '0');
const REF = { type: 'compte-rendu', doc: 'CR', page: null, ligne: null };
/** papier de gérant de mars ; o : champs du texte gardé ou du document changés */
const lire = (texte, o = {}, periode = `${AN}-03`) => dateDuPapier(o.ref === undefined ? REF : o.ref, o.docs || [{ id: 'CR', doc: `doc:${S}:${VERSION_GERANT}`, texte_sha: o.sha || sha(texte) }], o.textes || { [S]: { texte, complet: true, tronque: false, origine: 'texte', ...o.garde } }, periode);
const BLANC = ' '.repeat(40), LIB = 'Libellé          ZORGLUB Ada            GERANCE ZORGLUB';
/** tête du compte rendu : date seule à droite, Libellé, Période */
const tete = (jour, du = `01/03/${AN}`, au = `31/03/${AN}`) => `${BLANC}Le ${jour}\n${LIB}\nPériode du ${du} au ${au} - Mars ${AN}\n`;
const recap = (jour) => `Référence : 001 00012       Fait le : ${jour}                FRANCE\n Soit à vous régler 10,00\n`; // inventé
const CORPS = `  ZORGLUB Ada entré le 21/08/2029\n  05/03/${AN}  Loyer   600,00\n`, HAVRE = `${tete(`02/04/${AN}`)}${CORPS}`; // inventé

test('gérant : date à sa place exacte, malgré les dates de période, d\'entrée et d\'opération ; récapitulatif', () => {
  assert.deepEqual(lire(HAVRE), { pieceDate: `${AN}-04-02` });
  assert.deepEqual(lire(recap(`15/03/${AN}`)), { pieceDate: `${AN}-03-15` });
  assert.deepEqual(lire(`${HAVRE}\f${tete(`02/04/${AN}`)}`.replace('\f', '\n\f\n')), { pieceDate: `${AN}-04-02` }); // la même date deux fois
  assert.deepEqual(lire(HAVRE.replace(/\n/g, '\r\n')), { pieceDate: `${AN}-04-02` }); assert.deepEqual(lire(HAVRE.normalize('NFD')), { pieceDate: `${AN}-04-02` });
});

test('gérant : texte masqué, empreinte différente ou OCR : la date à sa place exacte est lue', () => {
  assert.deepEqual(lire(`${HAVRE}  Mot de passe : ••••\n`, { sha: sha('avant masque') }), { pieceDate: `${AN}-04-02` }); assert.deepEqual(lire(HAVRE, { garde: { origine: 'ocr' } }), { pieceDate: `${AN}-04-02` });
  for (const t of [HAVRE.replace(`02/04/${AN}`, `O2/04/${AN}`), HAVRE.replace('Libellé', 'Libelle'), HAVRE.replace('Période', 'Periode')]) assert.deepEqual(lire(t), {}, t);
});

test('gérant : texte gardé tronqué ou incomplet : rien (une seconde date coupée ne se verrait pas)', () => {
  for (const garde of [{ tronque: true }, { complet: false }]) for (const t of [HAVRE, recap(`15/03/${AN}`)]) assert.deepEqual(lire(t, { garde }), {}, JSON.stringify(garde));
});

test('gérant : deux dates, date impossible, hors du mois de la période et du suivant, autre période imprimée : rien', () => {
  for (const t of [`${tete(`02/04/${AN}`)}${tete(`03/04/${AN}`)}`, `${tete(`02/04/${AN}`)}${recap(`15/03/${AN}`)}`, `${tete(`02/05/${AN}`, `01/04/${AN}`, `30/04/${AN}`)}${tete(`02/04/${AN}`)}`,
    tete(`30/02/${AN}`), tete(`31/04/${AN}`), tete(`28/02/${AN}`), tete(`01/05/${AN}`), tete(`02/04/${AN + 1}`), recap(`28/02/${AN}`), recap(`02/05/${AN}`),
    tete(`02/04/${AN}`, `01/02/${AN}`, `28/02/${AN}`), tete(`02/04/${AN}`, `01/02/${AN}`), tete(`02/04/${AN}`, `01/03/${AN}`, `30/04/${AN}`), tete(`02/04/${AN}`, `01/03/${AN - 1}`)]) assert.deepEqual(lire(t), {}, t);
  assert.deepEqual(lire(tete(`30/04/${AN}`)), { pieceDate: `${AN}-04-30` }); assert.deepEqual(lire(tete(`01/03/${AN}`)), { pieceDate: `${AN}-03-01` }); // bornes comprises
  assert.deepEqual(lire(tete(`02/01/${AN + 1}`, `01/12/${AN}`, `31/12/${AN}`), {}, `${AN}-12`), { pieceDate: `${AN + 1}-01-02` });
  for (const p of [null, '2031', `${AN}-13`]) assert.equal(dateDansPeriode(`${AN}-03-05`, p, 12), false);
});

test('gérant : « Le » ou « Fait le » ailleurs qu\'à la place exacte, ou papier qui n\'imprime que son mois : rien', () => {
  const j = `12/03/${AN}`, P = `Période du 01/03/${AN} au 31/03/${AN}\n`;
  for (const t of [`${BLANC}Le ${j}\n${CORPS}`, `${BLANC}Le ${j}\n${P}`, `${BLANC}Le ${j}\n${LIB}\n\n${P}`, `Le ${j}\n${LIB}\n${P}`, `${LIB}\n${P} Départ du locataire\n${BLANC}Le ${j}\n${CORPS}`, `${BLANC}Le ${j} reçu\n${LIB}\n${P}`, `${BLANC}Le ${j}/2\n${LIB}\n${P}`, `Entrée ${BLANC}Le ${j}\n${LIB}\n${P}`,
    `Fait le : ${j}\n${P}`, `Bail signé       Fait le : ${j}\n`, `Etat des lieux\n   Fait le : ${j}\n${P}`, `Référence : 001 00012       Fait le ${j}\n`, `Référence : 001 00012       Fait le :\n ${j} Plombier 40,00\n`, `Référence : 001 00012 Fait le : ${j}\n`, `Référence : bail       Fait le : ${j}\n`, `Référence : 001\n       Fait le : ${j}\n`, `Référence : 001       Fait le : ${j}1\n`, `Ma Référence : 001       Fait le : ${j}\n`,
    `  COMPTE RENDU   Tél. 01.00.00.00.00.\n  Période :        MARS ${AN}\n 02 REGLEMENT PAR VIREMENT DU 15/02/${AN}    500,00\n  Appel de Fonds 01/03/${AN}   40,00\n`, 'Page de garde\n', '']) assert.deepEqual(lire(t), {}, t); // inventé
});

test('gérant : pièce inconnue, texte absent, document en double : rien', () => {
  const d = { id: 'CR', doc: `doc:${S}:${VERSION_GERANT}`, texte_sha: null };
  for (const o of [{ ref: null }, { ref: { ...REF, doc: 'X' } }, { textes: {} }, { textes: { [S]: null } }, { textes: { [S]: { texte: 12 } } }, { docs: [d, { ...d }] }, { docs: [{ id: 'CR', doc: 'autre' }] }]) assert.deepEqual(lire(HAVRE, o), {}, JSON.stringify(o));
});

test('ouverture du compte du gérant : date imprimée du compte rendu de janvier, écriture au 1er janvier', () => {
  const l = { controlee: true, sens: 'credit', montant: 700, periode: `${AN}-01` }; // inventé
  const x = { an: AN, id: 'g', compte: '467000', exploitant: '108000', janvier: [l], debuts: new Map([[`${AN}-01`, 700]]), ouvertures: [], relies: [{ imprime: { periode: `${AN}-01`, montant: 700 }, ligne: { montant: 700 } }], estOuverture: () => true, place: () => REF, piece: () => 'p', journal: 'PG', journalLib: 'PG', dater: () => ({ pieceDate: `${AN}-02-03` }) }; // inventé
  const r = ouvertureGerant(x);
  assert.ok(r.od, String(r.raison)); assert.equal(r.od.date, `${AN}-01-01`); assert.equal(r.od.pieceDate, `${AN}-02-03`);
});

// gérants, de bout en bout : douze comptes rendus (période seule) et douze récapitulatifs (« Fait le »)
const NOMS = ['JANVIER', 'FÉVRIER', 'MARS', 'AVRIL', 'MAI', 'JUIN', 'JUILLET', 'AOÛT', 'SEPTEMBRE', 'OCTOBRE', 'NOVEMBRE', 'DÉCEMBRE'];
/** tête datée du 2 du mois, période imprimée du mois k */
const datee = (k) => tete(`02/${p2(k)}/${AN}`, `01/${p2(k)}/${AN}`, `28/${p2(k)}/${AN}`);
const M = 'baltard-montevrain', REC = G.gerants[M].recapitulatif;
function gerants(entete = (k) => `Période : ${NOMS[k - 1]} ${AN}\n`, recapitulatif = (k) => recap(`1${k % 5}/${p2(k)}/${AN}`), travaux = 0) {
  const lignes = [], lots = [], dl = [], dr = [], textes = {}, classement = [], banque = []; let avant = 0;
  for (let k = 1; k <= 12; k++) {
    const p = `${AN}-${p2(k)}`, le = `15/${p2(k)}/${AN}`, brut = 60000, hon = 4200, tr = k === 7 ? travaux : 0, fin = brut - hon - tr, autre = 70000 + k, s1 = sha(`lot${k}`), s2 = sha(`rec${k}`), t1 = `${entete(k)} loyer 600,00\n honoraires 42,00\n`, t2 = recapitulatif(k); // inventé
    const f = (n, s = s1) => `fait:gerant:${s}:o${n}:${VERSION_GERANT}`, l = (fait, classe, m, libelle, o = {}) => ({ fait, bien: 'montevrain', classe, sens: m < 0 ? 'debit' : 'credit', montant: Math.abs(m), libelle, date: null, periode: p, controlee: true, ...o });
    lignes.push(l(f(1), 'compte', avant, '01 Solde de votre compte précédent', avant ? {} : { sens: 'credit' }), l(f(2), 'compte', -avant, `02 REGLEMENT PAR VIREMENT DU ${le}`), l(f(3), 'memoire', brut, `LOYER DU ${p2(k)}/${AN}`, { sens: 'memoire' }),
      l(f(t1.indexOf('600,00')), 'recette', brut, `${p2(k)}/${AN} ZORGLUB Ada`), l(f(t1.indexOf('42,00')), 'depense', -hon, 'Nos honoraires de gestion'), ...(tr ? [l(f(5), 'depense', -tr, 'ZORGLUB SARL')] : []), l(f(9), 'solde', fin, 'Solde')); // inventé
    lots.push(l(f(1, s2), 'lots', fin, `${REC.lot} 1 rue Zorglub`), l(f(2, s2), 'lots', autre, `${REC.lots_hors_lmnp[1]} 1 rue Zorglub`), l(f(3, s2), 'solde', fin + autre, 'Soit à vous régler'));
    dl.push({ id: `LOT-${k}`, doc: `doc:${s1}:${VERSION_GERANT}`, texte_sha: sha(t1) }); dr.push({ id: `REC-${k}`, doc: `doc:${s2}:${VERSION_GERANT}`, texte_sha: sha(t2) });
    textes[s1] = { texte: t1, complet: true, tronque: false, origine: 'texte' }; textes[s2] = { texte: t2, complet: true, tronque: false, origine: 'texte' };
    classement.push({ statut: 'classee', id: `BRED|r|${k}#0`, montant: fin + autre, date: `${p}-16`, type: 'intermediaire', regle: 'baltard', journal_ok: true, pcg: null, bien: null }); banque.push({ compte: 'BRED', releve: 'r', rang: k, montant: fin + autre, date: `${p}-16`, libelle: 'VIR IMMO BALTARD' });
    avant = fin;
  }
  const v = { version_code: VERSION_GERANT, hors_section: 0, sans_sens: 0, hors_colonne: 0, a_prouver: [] }, jeux = { 'poulet-le-havre': null, [M]: { cle: 'jM', valeur: { ...v, lignes, docs: dl } }, [REC.jeu]: { cle: 'jR', valeur: { ...v, lignes: lots, docs: dr } } };
  const r = ecrituresGerants({ an: AN, comptes: LMNP.intermediaires, exploitant: LMNP.exploitant, biensConnus: [{ id: 'montevrain', nom: 'Montévrain', type: 'bien' }], biensQuotePart: [], jeux, od: [], classement, banque, lignesAvecPiece: [], ouvertures: [], textes, ...(travaux ? { attente: LMNP.attente } : {}) });
  assert.equal(r.erreur, undefined); return r.od;
}
const sansDate = (od) => od.map(({ pieceDate: _d, ...o }) => o);

test('gérants de bout en bout : récapitulatif daté du papier, pas du virement ; compte rendu sans date : rien ; rien d\'autre ne change', () => {
  const od = gerants(), lots = od.filter((o) => o.source.startsWith('gerant-lots|')), lignes = od.filter((o) => o.source.startsWith('gerant|')); assert.equal(lots.length, 12); assert.equal(lignes.length, 24);
  for (const o of lots) { const k = Number(o.date.slice(5, 7)); assert.equal(o.pieceDate, `${AN}-${p2(k)}-1${k % 5}`); assert.equal(o.date, `${AN}-${p2(k)}-16`); }
  for (const o of lignes) assert.ok(!('pieceDate' in o) && !('pieceManque' in o));
  const dates = gerants(datee), muet = gerants(undefined, () => 'illisible\n'), autreMois = gerants(undefined, (k) => recap(`15/${p2(k < 11 ? k + 2 : 1)}/${AN}`));
  for (const o of dates.filter((x) => x.source.startsWith('gerant|'))) assert.equal(o.pieceDate, `${o.date.slice(0, 7)}-02`);
  for (const o of [...muet, ...autreMois]) assert.ok(!('pieceDate' in o));
  const nu = (x) => sansDate(x).map(({ piece_ref: _r, source: c, ...o }) => [c.split('|')[0], o]); assert.deepEqual(nu(muet), nu(od)); assert.deepEqual(nu(dates), nu(od));
});

test('gérants : écriture au compte d\'attente datée du papier aussi', () => {
  const en = (x) => gerants(x, undefined, 1000).filter((o) => o.attente_gerant); // inventé
  const [o] = en(datee); assert.ok(o); assert.deepEqual([o.date, o.pieceDate], [`${AN}-07-31`, `${AN}-07-02`]);
  const [x] = en(undefined); assert.ok(x); assert.ok(!('pieceDate' in x));
});

// plateformes
const [N1, N2] = Object.keys(PLAN), BIENS = [{ id: 'b1', nom: N1, type: 'bien' }, { id: 'b2', nom: N2, type: 'bien' }], VBK = lecteurFacture('booking').version;
function plateformes({ airbnb = [], abritel = [], booking = [], faits }) {
  const sj = [...airbnb.map((l) => ['airbnb', l]), ...abritel.map((l) => ['abritel', l])].map(([plateforme, l]) => ({ plateforme, code: l.reservation, arrivee: `${AN}-03-05`, depart: `${AN}-03-08`, bien: l.bien }));
  const r = ecrituresPlateformes({ an: AN, comptes: LMNP.intermediaires, biensConnus: BIENS, liasseFraiche: true, sejoursARecevoir: { an: AN, sejours: [], causes: [] }, od: [], classement: [], banque: [], piecesDebits: [], ouvertures: [],
    taxeTva: { cle: 'jT', valeur: { version_code: VERSION_TAXE_TVA, a_prouver_706: [], taxe_dans_706: [], cles_jeux: { abritel: 'jB' }, taxe_sejour: [] } },
    jeux: { airbnb: { cle: 'jA', valeur: { version_code: VERSION_AIRBNB, lignes: airbnb, a_prouver: [] } }, abritel: { cle: 'jB', valeur: { version_code: VERSION_ABRITEL, lignes: abritel, a_prouver: [] } }, 'booking-saint-maurice': { cle: 'jK', valeur: { version_code: VBK, lignes: booking, a_prouver: [], docs: booking.map((l) => ({ id: `id-${l.doc}`, doc: l.doc })) } } },
    nuits: { cle: 'jN', valeur: { entrees: { airbnb: 'jA', abritel: ['jB'] }, biens: [...new Set(sj.map((s) => s.bien))].map((bien) => ({ bien, mois: [{ reservations: sj.filter((s) => s.bien === bien) }] })) } }, faits: new Map(faits || []) });
  assert.equal(r.erreur, undefined); return r.od;
}

test('Airbnb : colonne « Date » du fait, jamais la fin du séjour ; fait non chargé, date impossible ou loin du séjour (jour et mois inversés) : rien', () => {
  const ligne = { fait: 'a', bien: 'b1', mois: `${AN}-03`, date: `${AN}-03-08`, reservation: 'Ra', type: 'Réservation', brut: 10000, frais: 1500 }, fait = (date) => [['a', { date, champs: { colonnes_taxe: 'taxes_sejour', taxes_sejour: null, debut: `${AN}-03-05`, fin: `${AN}-03-08`, montant_ligne: 8500 } }]]; // inventé
  const de = (faits) => plateformes({ airbnb: [ligne], faits })[0], o = de(fait(`${AN}-03-06`)); assert.equal(o.pieceDate, `${AN}-03-06`); assert.equal(o.date, `${AN}-03-08`);
  for (const x of plateformes({ airbnb: [ligne], faits: [] })) assert.ok(!('pieceDate' in x));
  assert.equal(de(fait(`${AN}-04-05`)).pieceDate, `${AN}-04-05`); // un mois après l'arrivée, compris
  for (const f of [fait(null), fait(`${AN}-02-30`), fait(`${AN}-06-03`), fait(`${AN}-04-06`), fait(`${AN}-03-04`), [['a', { ...fait(`${AN}-03-06`)[0][1], champs: { ...fait(`${AN}-03-06`)[0][1].champs, debut: null } }]]]) { const x = de(f); assert.ok(x); assert.ok(!('pieceDate' in x)); }
});

test('Abritel : date de paiement imprimée', () => {
  const ligne = { fait: 'b', bien: 'b2', mois: `${AN}-04`, date: `${AN}-04-02`, reservation: 'Rb', brut: 8000, frais: 800, paiement: 7200 }; // inventé
  const de = (date) => plateformes({ abritel: [ligne], faits: [['b', { date, champs: { statut: 'Réservée', colonnes_taxe: 'impots_retenus', impots_retenus: 0, arrivee: `5 mars ${AN}`, depart: `8 mars ${AN}` } }]] })[0]; assert.equal(de(`${AN}-04-02`).pieceDate, `${AN}-04-02`);
  for (const d of [`${AN}-02-30`, null]) assert.ok(!('pieceDate' in de(d)));
});

test('Booking : facture de décembre datée de janvier suivant, gardée ; écriture au 31 décembre ; date avant la période ou plus d\'un an après : rien', () => {
  const ligne = (date) => ({ doc: 'd1', bien: 'b1', periode: `${AN}-12`, date, montants: { ventes: 20000, commission: 3000 }, montant: 20000, faits: [] }); // inventé
  const de = (d) => plateformes({ booking: [ligne(d)] })[0]; assert.equal(de(`${AN + 1}-01-03`).pieceDate, `${AN + 1}-01-03`); assert.equal(de(`${AN + 1}-01-03`).date, `${AN}-12-31`);
  for (const d of [`${AN}-11-30`, `${AN + 2}-01-03`, `${AN}-02-30`, null, undefined]) assert.ok(!('pieceDate' in de(d)), String(d));
});

test('conciergerie : date imprimée de la facture, même si la pièce notée porte une autre date ; document inconnu : rien', () => {
  const E = '3'.repeat(64), doc = `doc:${E}:cleerz-v1`, lignes = [{ doc, bien: 'courbevoie', periode: `${AN}-03`, date: `${AN}-04-04`, montants: { ttc: 4600 } }]; // inventé
  const de = (docs, date = `${AN}-04-04`) => ecrituresConciergerie({ an: AN, comptes: { 'cleerz-courbevoie': '467010' }, comptesPieces: LMNP.comptes_pieces, biensConnus: [{ id: 'courbevoie', nom: 'Courbevoie', type: 'bien' }], biensQuotePart: [], jeux: { 'cleerz-courbevoie': { cle: 'k', valeur: { version_code: 'cleerz-v1', a_prouver: [], lignes: [{ ...lignes[0], date }], docs } } }, od: [], classement: [], banque: [],
    pieces: [{ cle: 'F3#1', empreinte_fichier: E, domaine: 'lmnp', type: 'facture', theme: 'conciergerie', bien: 'courbevoie', bien_du_dossier: 'courbevoie', vendeur: 'CLEERZ', nom: 'x.pdf', remarque: 'conciergerie', date: `${AN}-04-05`, montant: 4600, montant_verifie: true, devise: 'EUR' }], piecesReliees: [], ouvertures: [], textes: {} }); // inventé
  const o = de([{ id: 'F3', nom: 'x.pdf', doc }]).od[0]; assert.equal(o.pieceDate, `${AN}-04-04`); assert.equal(o.date, `${AN}-03-31`); assert.match(o.lignes[0].raison, /date de la pièce différente/);
  const sans = de([{ id: '', nom: 'x.pdf', doc }]).od; assert.equal(sans.length, 1); assert.equal(sans[0].piece_ref, null); assert.ok(!('pieceDate' in sans[0]));
});

// forme du FEC
const L = (compte, m) => ({ compte, aux: null, debit: m > 0 ? m : 0, credit: m < 0 ? -m : 0, statut: 'prouve' });
const EC = (n, plus) => ({ journal: 'OD', num: `OD-${String(n).padStart(6, '0')}`, date: `${AN}-05-31`, piece: `P${n}`, lib: 'ZORGLUB', source: `gerant|${n}`, origine: 'od', lignes: [L('627000', 5), L(LMNP.attente, -5)], ...plus });
const forme = (...plus) => formeFec({ an: AN, journal: { ecritures: [{ journal: LMNP.ouverture.code, num: `${LMNP.ouverture.code}-000001`, date: `${AN}-01-01`, piece: 'AN', lib: 'À-nouveaux', source: `ouverture-${AN}`, origine: 'ouverture', lignes: [L('213000', 50), L(LMNP.exploitant, -50)] }, ...plus.map((x, i) => EC(i + 1, x))] }, cfg: cfgFormeLmnp(LMNP, AN), communs: JE.journaux_communs, fecAvant: [], siren: '000000000' }); // inventé

test('forme du FEC : date de papier lue ; postérieure à l\'écriture = alerte, pas erreur ; papier sans date = erreur, comme avant', () => {
  const r = forme({ pieceDate: `${AN}-05-02` }, { pieceDate: `${AN + 1}-01-03` }, {});
  assert.equal(r.dits['date-piece-lue'], 4); assert.equal(r.erreurs['date-piece-non-rangee'], 2); assert.ok(Object.keys(r.alertes).length > 0); assert.equal(Object.keys(forme({ pieceDate: `${AN}-05-02` }).alertes).length, 0);
});

test('journal construit : date recopiée telle quelle sur l\'écriture', () => {
  const od = [{ pieceDate: `${AN}-05-02` }, {}].map((x, i) => ({ journal: 'OD', date: `${AN}-06-0${i + 1}`, piece: 'p', lib: 'x', source: `s${i}`, lignes: [L('627000', 5), L('471000', -5)], ...x }));
  const { ecritures: es } = construireJournal({ an: AN, cfg: LMNP, banque: [], od, pieces: [], soldes: {} }); assert.equal(es.length, 2);
  assert.equal(es[0].pieceDate, `${AN}-05-02`); assert.equal(es[1].pieceDate, null);
});
