// Lot soldes-tiers-1 (29/12/2026, étape 77) : compte d'un gérant dont le solde du 1er janvier a été réglé l'année d'avant, et facture annuelle
// de conciergerie sans bien imprimé. Règles : lmnp-gerant-solde-papier et lmnp-facture-conciergerie-annuelle. Un essai au moins par cas de
// docs/lancements/LOT-soldes-tiers-1.json. Libellés de forme réelle ; montants (centimes), dates et noms inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ecrituresGerants } from '../compta/preuves/journal-gerants.js';
import { ouvertureRegleeAvant } from '../compta/preuves/journal-gerants-ouverture.js';
import { ecrituresConciergerie } from '../compta/preuves/journal-conciergerie.js';
import { biensDuPercu } from '../compta/preuves/journal-autre-profil.js';
import { restesIntermediaires, JEUX_PLATEFORMES } from '../compta/preuves/journal-plateformes.js';
import { REGLAGES, jugerJournal } from '../compta/preuves/journal-validable.js';
import { attenduDe } from '../compta/preuves/forme-journaux.js';
import { causeDe } from '../compta/preuves/causes.js';
import { VERSION_GERANT } from '../compta/faits/gerant.js';
import { VERSION_TAXE_TVA } from '../compta/faits/taxe-tva.js';
import { lecteurFacture } from '../compta/faits/factures.js';
import { copie, juste, sansLimite } from './monde-journaux-justes.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, G = req('../config/journal-gerants.json').gerants, AN = 2031;
const M = 'baltard-montevrain', REC = G[M].recapitulatif, K = LMNP.intermediaires[M], [PARKING, NU] = REC.lots_hors_lmnp;
const p2 = (k) => String(k).padStart(2, '0'), mois = (k) => `${AN}-${p2(k)}`;

/* ---------- un gérant à autres lots, douze mois ---------- */
const LOT = 57000, DEBUT = 41000, AUTRES = 70000; // inventé
let rang = 0;
const ligne = (classe, m, libelle, periode, x = {}) => ({ fait: `fait:gerant:${'a'.repeat(64)}:o${rang++}:${VERSION_GERANT}`, bien: 'montevrain', classe, sens: m < 0 ? 'debit' : 'credit', montant: Math.abs(m), libelle, date: null, periode, controlee: true, ...x });
const jeu = (lignes) => ({ version_code: VERSION_GERANT, hors_section: 0, sans_sens: 0, hors_colonne: 0, a_prouver: [], docs: [{ id: 'D', doc: `doc:${'a'.repeat(64)}:${VERSION_GERANT}` }], lignes });
/** @param {any} o debut ; janvier : [montant, date] des virements imprimés en janvier */
function monde(o = {}) {
  const debut = o.debut ?? DEBUT, premiers = o.janvier || (debut ? [[debut, `17/12/${AN - 1}`]] : []), lot = [], recap = [], classement = [], banque = [];
  for (let k = 1, avant = debut; k <= 12; k++) {
    const p = mois(k), vs = k === 1 ? premiers : [[avant, `15/${p2(k - 1)}/${AN}`]], verses = vs.reduce((t, v) => t + v[0], 0), fin = avant - verses + LOT;
    lot.push(ligne('compte', avant, '01 Solde de votre compte précédent', p), ...vs.map(([m, le]) => ligne('compte', -m, `02 REGLEMENT PAR VIREMENT DU ${le}`, p)),
      { ...ligne('memoire', 60000, `LOYER DU ${p2(k)}/${AN}`, p), sens: 'memoire', controlee: false }, ligne('recette', 60000, `${p2(k)}/${AN} ZORGLUB Ada`, p), ligne('depense', -3000, 'Nos honoraires de gestion', p), ligne('solde', fin, 'Soit à votre crédit la somme de', p)); // inventé
    recap.push(ligne('lots', fin, `${REC.lot} 1 rue Zorglub 00999`, p), ligne('lots', 0, `${PARKING} 1 rue Zorglub`, p), ligne('lots', AUTRES + k, `${NU} 1 rue Zorglub`, p), ligne('solde', fin + AUTRES + k, 'Soit à vous devoir la somme de', p));
    banque.push({ compte: 'BRED', releve: 'r', rang: k, montant: fin + AUTRES + k, date: `${p}-16`, libelle: 'VIR SEPA CABINET BALTARD' });
    classement.push({ statut: 'classee', id: `BRED|r|${k}#0`, compte: 'BRED', montant: fin + AUTRES + k, date: `${p}-16`, type: 'intermediaire', regle: 'baltard', journal_ok: true, pcg: null, bien: null });
    avant = fin;
  }
  return { an: AN, comptes: LMNP.intermediaires, exploitant: LMNP.exploitant, biensConnus: [{ id: 'montevrain', nom: 'Montévrain', type: 'bien' }], biensQuotePart: [], jeux: { [M]: { cle: 'jM', valeur: jeu(lot) }, [REC.jeu]: { cle: 'jR', valeur: jeu(o.recap ? o.recap(recap) : recap) } }, od: [], classement, banque, lignesAvecPiece: [], ouvertures: [], ...o.e };
}
const fam = (e) => { const r = ecrituresGerants(e); assert.equal(r.erreur, undefined); return r.familles.find((f) => f.famille === M); };
const credit = (e, montant, date, libelle, x = {}) => { const n = 90 + e.banque.length; e.banque.push({ compte: 'LCL', releve: 'z', rang: n, montant, date, libelle }); if (x.classe !== false) e.classement.push({ statut: 'classee', id: `LCL|z|${n}#0`, compte: 'LCL', montant, date, type: 'apport', regle: 'zorglub', journal_ok: true, pcg: '108000', bien: null }); return e; };

test('cas réel : solde du 1er janvier réglé l\'année d\'avant : fait vrai, rien à reprendre, attendu inchangé', () => {
  const f = fam(monde()); assert.deepEqual([f.soldes.debut, f.attendu, f.ouverture_reprise, f.ouverture_reglee_avant], [DEBUT, 0, false, true]);
  assert.equal(fam(monde({ janvier: [[30000, `17/12/${AN - 1}`], [11000, `20/12/${AN - 1}`]] })).ouverture_reglee_avant, true, 'deux virements dont la somme fait le solde'); // inventé
});

test('pièges du virement imprimé : autre montant, autre virement de janvier, date incomplète ou d\'une autre année : fait faux', () => {
  assert.equal(fam(monde({ janvier: [[40999, `17/12/${AN - 1}`]] })).ouverture_reglee_avant, false); // inventé
  assert.equal(fam(monde({ janvier: [[DEBUT, `17/12/${AN - 1}`], [500, `08/01/${AN}`]] })).ouverture_reglee_avant, false, 'autre virement daté de l\'exercice'); // inventé
  for (const le of [`DECEMBRE ${AN - 1}`, `31/02/${AN - 1}`, `17/12/${AN - 2}`, `02/01/${AN}`, 'x', `17/12/${AN - 1} 18/12/${AN - 1}`]) assert.equal(fam(monde({ janvier: [[DEBUT, le]] })).ouverture_reglee_avant, false, le);
});

test('à-nouveaux non lus ou ouverts, mois de récapitulatif absent, soldes non suivis, début négatif : fait faux', () => {
  for (const ouvertures of [null, [{ compte: K, debit: DEBUT, credit: 0 }]]) assert.equal(fam(monde({ e: { ouvertures } })).ouverture_reglee_avant, false);
  const manque = fam(monde({ recap: (ls) => ls.filter((l) => l.periode !== mois(4)) })); assert.deepEqual([manque.attendu, manque.ouverture_reglee_avant], [null, false]);
  const casse = monde(); casse.jeux[M].valeur.lignes.find((l) => l.periode === mois(5) && l.classe === 'solde').montant += 1; assert.equal(fam(casse).ouverture_reglee_avant, false);
  assert.equal(fam(monde({ debut: -5000, janvier: [[-5000, `17/12/${AN - 1}`]] })).ouverture_reglee_avant, false); // inventé
});

test('début imprimé à 0 : comparé comme avant, fait nouveau faux', () => {
  const f = fam(monde({ debut: 0 })); assert.deepEqual([f.ouverture_reprise, f.ouverture_reglee_avant], [true, false]);
});

test('crédit de janvier non rapproché, du montant du solde ou au nom du gérant, classé ou non : fait faux ; après le délai ou sans rapport : vrai', () => {
  const vu = (...x) => fam(credit(monde(), ...x)).ouverture_reglee_avant;
  assert.equal(vu(DEBUT, `${AN}-01-05`, 'VIR ZORGLUB'), false, 'montant du solde, autre règle');
  assert.equal(vu(DEBUT, `${AN}-01-05`, 'VIR ZORGLUB', { classe: false }), false, 'montant du solde, non classé');
  assert.equal(vu(99000, `${AN}-01-05`, 'VIR CABINET BALTARD'), false, 'au nom du gérant, autre règle'); // inventé
  assert.equal(vu(99000, `${AN}-01-05`, 'VIR CABINET BALTARD', { classe: false }), false); // inventé
  assert.equal(vu(DEBUT, `${AN}-01-16`, 'VIR ZORGLUB'), false, 'dernier jour du délai');
  assert.equal(vu(DEBUT, `${AN}-01-17`, 'VIR ZORGLUB'), true, 'après le délai'); assert.equal(vu(99000, `${AN}-01-05`, 'VIR ZORGLUB'), true); // inventé
});

test('sans relevé de janvier, ou entrées illisibles : jamais vrai, jamais une exception', () => {
  const x = { an: AN, debut: 500, virements: [{ periode: mois(1), sens: 'debit', montant: 500, controlee: true, libelle: `02 VIREMENT DU 17/12/${AN - 1}` }], payes: [{ virement: { id: 'A|r|1#0', date: `${AN}-01-16` } }], banque: [], classement: [], motif: /baltard/i, delai: 15 };
  assert.equal(ouvertureRegleeAvant(x), true);
  assert.equal(ouvertureRegleeAvant({ ...x, payes: [{ virement: { id: 'A|r|1#0', date: `${AN}-02-16` } }] }), false, 'aucun virement rapproché en janvier');
  for (const y of [{ banque: null }, { classement: 'x' }, { debut: null }, { debut: '500' }, { virements: [] }, { virements: [null] }, { payes: [] }]) assert.equal(ouvertureRegleeAvant({ ...x, ...y }), false, JSON.stringify(y));
  assert.equal(ouvertureRegleeAvant({ ...x, banque: [null], classement: [null] }), true);
});

/* ---------- le juge ---------- */
const RG = copie(REGLAGES); RG.journaux.lmnp.intermediaires = Object.fromEntries(Object.entries(RG.journaux.lmnp.intermediaires).filter(([f]) => f === M || f === 'conciergerie-arles' || JEUX_PLATEFORMES.includes(f)));
const vide = () => ({ debit: 0, credit: 0, solde: 0, statut: 'prouve', a_prouver: 0 }), DIT = /solde du 1er janvier réglé l'année d'avant/, ANNUELLE = /facture annuelle seule/;
const gerant = (x = {}) => ({ famille: M, gerant: true, etat: 'complete', biens: ['x'], soldes: { debut: DEBUT, fin: LOT, mois: 12, controle: 'egal', ecarts: [] }, attendu: 0, ouverture_reprise: false, ouverture_reglee_avant: true, autres_lots: { recapitulatifs: 12, rapproches: 12, restes: [], chaine: [] }, causes: [], ...x });
function juge(f, solde = 0) {
  const c = ecrituresConciergerie(conciergerie()).familles.find((x) => x.famille === ID), R = copie(RG); delete R.journaux.lmnp.intermediaires[ID];
  const Rg = f === ID ? copie(RG) : R; if (f === ID) delete Rg.journaux.lmnp.intermediaires[M];
  const v = juste('lmnp', { ...attenduDe('LMNP', AN, Rg.journaux), calcul: 'c' }), cfg = Rg.journaux.lmnp, k = f === ID ? C467 : K;
  v.journal.balance[k] = { ...vide(), solde }; v.gerants.familles = f && f !== ID ? [f] : []; v.conciergerie.familles = f === ID ? [c] : [];
  v.plateformes.restes = restesIntermediaires(cfg.intermediaires, v.journal.balance, [...v.gerants.familles, ...v.conciergerie.familles]);
  const r = sansLimite(jugerJournal({ entite: 'LMNP', an: AN, jour: `${AN + 1}-05-01`, a_jour: true, journal: v, comparaison: null }, Rg));
  return { dit: r.raisons.filter((x) => /restes\[\]\.(egal|imprime)/.test(x.champ)).map((x) => x.vu), attente: r.en_attente.par_raison.map((x) => [x.vu, x.nombre]) };
}
test('juge : égal au solde attendu = une fois en attente du relevé de l\'année d\'avant ; un centime d\'écart = bloque', () => {
  const r = juge(gerant()); assert.deepEqual(r.dit, []); assert.deepEqual(r.attente.filter(([v]) => DIT.test(v)).map((x) => x[1]), [1]);
  const e = juge(gerant(), 1); assert.deepEqual(e.dit, ['écart entre le solde du compte et le papier du gérant']); assert.ok(!e.attente.some(([v]) => DIT.test(v))); // inventé
});

test('juge : sans le fait nouveau, ou fait qui n\'est pas exactement vrai, ou autre condition manquante : pas comparé et à trancher, comme avant', () => {
  for (const x of [{ ouverture_reglee_avant: undefined }, { ouverture_reglee_avant: 'oui' }, { ouverture_reglee_avant: false }, { autres_lots: undefined }, { autres_lots: 'x' }, { attendu: null }, { attendu: 'x' }, { soldes: 'x' }, { ouverture_reprise: undefined }, { soldes: { debut: DEBUT, fin: LOT, mois: 11, controle: 'egal', ecarts: [] } }]) {
    const r = juge(gerant(x)); assert.ok(r.dit.some((v) => /pas comparé/.test(v)), JSON.stringify(x)); assert.ok(!r.attente.some(([v]) => DIT.test(v)));
  }
  const avant = juge(gerant({ ouverture_reprise: true, ouverture_reglee_avant: false })); assert.deepEqual(avant.dit, []); assert.ok(!avant.attente.some(([v]) => DIT.test(v)), 'ouverture reprise : comparé comme avant');
});

/* ---------- facture annuelle sans bien imprimé ---------- */
const ID = 'conciergerie-arles', C467 = LMNP.intermediaires[ID], SHA = '1'.repeat(64), DOC = `doc:${SHA}:conciergerie-v2`, SANS_BIEN = 'bien non noté sur la pièce', RESERVE = /bien non imprimé sur la facture : prouvé par le total perçu/;
const PIECE = { cle: 'a1#1', empreinte_fichier: SHA, domaine: 'lmnp', type: 'facture', theme: 'conciergerie', bien: null, bien_du_dossier: 'arles', vendeur: 'Conciergerie arlésienne', nom: 'x.pdf', remarque: `LOCATIONS année ${AN}`, date: `${AN}-12-31`, montant: 4400, montant_verifie: true, devise: 'EUR' }; // inventé
const TEXTE = { texte: `CONCIERGERIE ARLESIENNE\n13200 ARLES\nLOCATIONS année ${AN}`, complet: true, tronque: false, origine: 'texte' };
const BIENS = [{ id: 'arles', nom: 'Arles', type: 'bien' }, { id: 'saintmaurice', nom: 'Saint-Maurice', nomCourt: 'St Maurice', type: 'bien' }];
function conciergerie(o = {}) {
  const valeur = { version_code: 'conciergerie-v2', lignes: [{ doc: DOC, faits: [], bien: 'arles', periode: String(AN), date: `${AN}-12-31`, montants: { ttc: 4400, percu: o.percu ?? 77777 }, montant: 77777 }], docs: [{ id: 'a1', doc: DOC }, ...(o.docs || [])], a_prouver: [] }; // inventé
  return { an: AN, comptes: { [ID]: C467 }, comptesPieces: LMNP.comptes_pieces, biensConnus: BIENS, biensQuotePart: [], jeux: { [ID]: { cle: 'jC', valeur } }, od: [], classement: [], banque: [], pieces: o.pieces || [{ ...PIECE, ...o.piece }], piecesReliees: [], ouvertures: [], textes: { [SHA]: o.texte === undefined ? TEXTE : o.texte }, biensPercu: [{ bien: 'arles', jeu: ID, cle: 'jC' }], ...o.e };
}
const faire = (o) => { const e = conciergerie(o), avant = JSON.stringify(e.pieces), r = ecrituresConciergerie(e); assert.equal(r.erreur, undefined); assert.equal(JSON.stringify(e.pieces), avant, 'pièce d\'origine jamais modifiée'); return { od: r.od, f: r.familles[0], raison: (r.ecartees[0] || {}).raison }; };
const refuse = (o, raison, nom) => { const r = faire(o); assert.equal(r.od.length, 0, nom); if (raison instanceof RegExp) assert.match(r.raison, raison, nom); else assert.equal(r.raison, raison, nom); };

test('cas réel : bien prouvé par le total perçu : écrite au 622 contre son 467, à prouver, avec sa réserve ; solde en attente', () => {
  const { od } = faire(); assert.equal(od.length, 1); assert.equal(od[0].statut, 'a-prouver'); assert.deepEqual(od[0].lignes.map((l) => [l.compte, l.debit, l.credit]), [['622620', 4400, 0], [C467, 0, 4400]]); assert.match(od[0].lignes[0].raison, RESERVE); // inventé
  const r = juge(ID, -4400); assert.deepEqual(r.dit, []); assert.deepEqual(r.attente.filter(([v]) => ANNUELLE.test(v)).map((x) => x[1]), [1]); // inventé
  assert.equal(causeDe(/** @type {string} */ (od[0].lignes[0].raison.split(' ; ').find((x) => RESERVE.test(x)))), 'bien-non-lu');
  const note = faire({ piece: { bien: 'arles' }, e: { biensPercu: [] } }); assert.equal(note.od.length, 1); assert.doesNotMatch(note.od[0].lignes[0].raison, RESERVE, 'bien déjà noté : sans réserve ajoutée');
  assert.equal(faire({ piece: { bien_du_dossier: null } }).od.length, 1, 'dossier absent'); assert.match(faire({ e: { biensQuotePart: ['Arles'] } }).od[0].lignes[0].raison, /part privée à retirer au 31\/12/);
});

test('preuve refusée, d\'une autre clé, d\'un autre jeu, d\'un autre bien, illisible, ou total perçu nul : non écrite', () => {
  for (const biensPercu of [[], null, undefined, 'x', [null], [{ bien: 'arles', jeu: ID, cle: 'autre' }], [{ bien: 'arles', jeu: 'autre', cle: 'jC' }], [{ bien: 'saintmaurice', jeu: ID, cle: 'jC' }], [{ bien: 'arles', jeu: ID }]]) refuse({ e: { biensPercu } }, SANS_BIEN, JSON.stringify(biensPercu));
  for (const percu of [0, -5, 'x']) refuse({ percu }, SANS_BIEN);
  refuse({ e: { biensPercu: [{ bien: 'arles', jeu: ID }], jeux: { [ID]: { valeur: conciergerie().jeux[ID].valeur } } } }, SANS_BIEN, 'clé absente des deux côtés');
});

test('texte imprimé qui nomme un autre bien, absent, tronqué ou illisible : non écrite', () => {
  for (const nom of ['saint maurice', 'ST-MAURICE']) refuse({ texte: { ...TEXTE, texte: `${TEXTE.texte}\nAppartement ${nom}` } }, SANS_BIEN, nom);
  for (const texte of [null, {}, { ...TEXTE, texte: '' }, { ...TEXTE, tronque: true }, { ...TEXTE, complet: false }, { ...TEXTE, origine: 'ocr' }]) refuse({ texte }, SANS_BIEN);
  refuse({ e: { textes: null } }, SANS_BIEN);
});

test('bien prouvé, mais la pièce est jugée en entier : dossier d\'un autre bien, montant, exercice, devise, doute, entité', () => {
  for (const [piece, re] of [[{ bien_du_dossier: 'saintmaurice' }, /différent du dossier/], [{ bien_du_dossier: 'zorglub' }, /différent du dossier/], [{ bien: 'saintmaurice', bien_du_dossier: null }, /différent de celui de la facture/], [{ montant_verifie: false }, /non vérifié/], [{ montant: 4300 }, /./], [{ date: `${AN + 1}-01-05` }, /autre exercice/],
    [{ devise: 'USD' }, /devise/], [{ remarque: 'à vérifier' }, /à vérifier/], [{ domaine: 'fci' }, /autre entité/]]) refuse({ piece }, re, JSON.stringify(piece)); // inventé
});

test('doubles comptes et copies : au 401, reliée, copies notées différemment ou égales : non écrite', () => {
  refuse({ e: { od: [{ source: `dette-${AN}-a1#1` }] } }, /401/); refuse({ e: { piecesReliees: ['a1#1'] } }, /reliée/);
  refuse({ pieces: [PIECE, { ...PIECE, cle: 'b1#1', bien: 'arles' }], docs: [{ id: 'b1', doc: DOC }] }, /copies/);
  refuse({ pieces: [PIECE, { ...PIECE, cle: 'z9#1', empreinte_fichier: '9'.repeat(64) }], e: { piecesReliees: ['z9#1'] } }, /même montant ailleurs/);
});

test('facture mensuelle sans bien noté : jamais concernée', () => {
  const CL = 'cleerz-courbevoie', d = `doc:${SHA}:cleerz-v1`, valeur = { version_code: 'cleerz-v1', lignes: [{ doc: d, faits: [], bien: 'courbevoie', periode: `${AN}-03`, date: `${AN}-03-31`, montants: { ttc: 4400, percu: 5 }, montant: 5 }], docs: [{ id: 'a1', doc: d }], a_prouver: [] }; // inventé
  const r = ecrituresConciergerie(conciergerie({ piece: { bien_du_dossier: null, date: `${AN}-03-31` }, e: { comptes: { [CL]: '467099' }, biensConnus: [{ id: 'courbevoie', nom: 'Courbevoie', type: 'bien' }], jeux: { [CL]: { cle: 'jC', valeur } }, biensPercu: [{ bien: 'courbevoie', jeu: CL, cle: 'jC' }] } }));
  assert.equal(r.od.length, 0); assert.equal(r.ecartees[0].raison, SANS_BIEN);
});

/* ---------- preuve du total perçu ---------- */
const CFG = { taxe: { plateformes: { booking: { jeux: ['fb'], attendu: { type: 'Réservation', statut: 'ok', statut_paiement: 'by_booking' }, delaiBanque: 7, reglesBanque: ['booking'] } }, autresProfils: [{ bien: 'b1', nom: 'autres', releve: 'airbnb-autre-profil', regle: 'airbnb', annonce: '^Annonce', total: { jeu: 'concierge', etiquette: 'percu' } }] }, lecture: { devise: 'EUR', typesAirbnb: { 'Réservation': { frais: true } } } };
function entrees({ percu = 60000 + 14200, x = {}, conc = {}, taxe = {}, faitsBk } = {}) { // inventé
  const air = [{ date: `${AN}-05-15`, devise: 'EUR', champs: { type: 'Payout', verse: 60000 } }, { date: `${AN}-05-15`, devise: 'EUR', reference: 'HA1', libelle_imprime: 'Annonce Un', champs: { type: 'Réservation', statut: 'x', debut: `${AN}-05-12`, fin: `${AN}-05-15`, revenus_bruts: 71000, frais_service: 11000, montant_ligne: 60000 } }]; // inventé
  const bk = { reference: 'B1', devise: 'EUR', date: `${AN}-06-20`, montant: 17600, champs: { type: 'Réservation', statut: 'ok', statut_paiement: 'by_booking', arrivee: `${AN}-06-10`, depart: `${AN}-06-11`, versement: 'v1', taxe: -300, commission: -3050, frais: -50, net: 14200 } }; // inventé
  return { an: AN, comptes: LMNP.intermediaires, biensConnus: [{ id: 'b1', nom: Object.keys(req('../config/plan-comptable-lmnp.json').recettes)[0], type: 'bien' }], config: CFG, airbnbPrincipal: [], liasseFraiche: true, sejoursARecevoir: { an: AN, sejours: [], causes: [] }, od: [], piecesDebits: [], classement: [],
    jeux: { nuits: { cle: 'jN', valeur: {} }, fb: { cle: 'jF', valeur: { version_code: lecteurFacture('booking').version, docs: [], lignes: [], a_prouver: [] } }, concierge: { cle: 'jC', valeur: { revenu: 'percu', lignes: [{ bien: 'b1', montants: { percu } }], a_prouver: [], ...conc } } },
    taxeTva: { cle: 'jT', valeur: { version_code: VERSION_TAXE_TVA, cles_jeux: { nuits: 'jN', fb: 'jF', concierge: 'jC' }, entrees: { pieces: [] }, taxe_sejour: [], ...taxe } },
    pieces: [{ sorte: 'airbnb-autre-profil', bien: 'b1', doc: 'dA', jour: `${AN + 1}-06-01`, illisible: null, faits: air.map((v, i) => [`a${i}`, v]) }, { sorte: 'versements-booking', bien: 'b1', doc: 'dB', illisible: null, faits: faitsBk || [['k0', bk]] }], ...x };
}
test('total perçu égal aux versements : bien, jeu et clé rendus ; un centime, jeu périmé, export absent, facture à prouver : rien ; jamais une exception', () => {
  assert.deepEqual(biensDuPercu(entrees()), [{ bien: 'b1', jeu: 'concierge', cle: 'jC' }]);
  const sans = { centime: { percu: 74201 }, perime: { taxe: { version_code: 'x' } }, 'autre clé': { taxe: { cles_jeux: { nuits: 'jN', fb: 'jF', concierge: 'k' } } }, export: { x: { pieces: [] } }, liasse: { x: { liasseFraiche: false } }, classement: { x: { classement: null } }, facture: { conc: { a_prouver: [{ doc: 'd' }] } }, 'taxe absente': { x: { taxeTva: null } }, jeux: { x: { jeux: null } } }; // inventé
  for (const [nom, o] of Object.entries(sans)) assert.deepEqual(biensDuPercu(entrees(o)), [], nom);
  for (const e of [null, {}, { config: null }]) assert.deepEqual(biensDuPercu(e), []);
});
