// Lot A24d (action 24) : charges payées d'avance (486), cas de docs/lancements/LOT-A24d.json. Vendeurs, dates et montants INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chargesAvance, chargesAvanceSur, periodesImprimees, textesALire } from '../compta/preuves/charges-avance.js';
import { finLmnpBase } from '../compta/preuves/fin-lmnp.js';

const FEC = [{ cle: 'z1', journal: 'BQ', date: '2025-06-01', compte: '512000', libelle: 'X', debit: 1, credit: 0 }, { cle: 'z2', journal: 'BQ', date: '2025-06-01', compte: '706000', libelle: 'X', debit: 0, credit: 1 }]; // inventé
const BIENS = [{ id: 'bx', nomCourt: 'Bx', type: 'bien' }, { id: 'by', nomCourt: 'By', type: 'bien' }, { id: 'tout', type: 'commun' }];
const ASSUR = 'Avis Période du remercions. 01/05/2025 au 30/04/2026 _ ; contrat renouvelé, travaux exclus';
/** une pièce, son texte et son débit @param {string} k @param {any} [x] */
const P = (k, { texte = ASSUR, complet = true, montant = 36500, date = '2025-04-10', paye = '2025-04-20', lignes, lien, ...p } = {}) => ({ // inventé
  piece: { cle: `${k}#1`, fichier: k, empreinte_fichier: `e-${k}`, domaine: 'lmnp', type: 'facture', vendeur: `Vendeur${k}`, date, montant, bien: 'bx', page: 1, montant_verifie: true, ...p },
  texte: texte === null ? undefined : { texte, complet },
  lignes: lignes || (paye ? [{ id: `L${k}`, date: paye, montant: -montant }] : []),
  lien: lien === undefined ? { piece: `${k}#1`, ligne: paye ? `L${k}` : null, regle: null } : lien });
const calcul = (xs, e = {}) => chargesAvance({ an: 2025, fec: FEC, journauxOuverture: ['AN'], pieces: xs.map((x) => x.piece), liens: xs.map((x) => x.lien).filter(Boolean), lignes: xs.flatMap((x) => x.lignes), lignesGerant: [], biens: BIENS,
  quotePart: [], immobilisations: [], textes: new Map(xs.map((x) => [x.piece.empreinte_fichier, x.texte])), parts: {}, ...e });
const hors = (r, re, n = 1) => { assert.deepEqual([r.total, r.retenues.length, r.a_part.length], [0, 0, n]); for (const x of r.a_part) assert.ok(x.raisons.some((y) => re.test(y)), x.raisons.join(' | ')); };

test('A24d : assurance annuelle payée en une fois : prorata en jours, un seul arrondi, « à prouver », pièce et paiement cités', () => {
  const r = calcul([P('a')]), x = r.retenues[0]; // du 01/05/2025 au 30/04/2026 : 365 jours, 120 après
  assert.deepEqual([r.total, x.avance, x.jours, x.jours_apres, x.cle, x.paiement, x.statut, r.statut], [12000, 12000, 365, 120, 'a#1', 'La', 'a-prouver', 'a-prouver']);
  assert.deepEqual([r.fec, r.ecart, r.a_part.length], [0, 12000, 0]);
  assert.match(r.cause_ecart, /non passée par le cabinet, à prouver/); assert.match(r.cause_ecart, /effet d'ouverture.*ne pas porter au résultat/);
  assert.equal(calcul([P('a', { montant: 10001 })]).total, 3288); // 10001 × 120/365 = 3287,99 // inventé
  assert.equal(calcul([P('a', { montant_verifie: false })]).total, 12000); // débit entier égal au montant de la pièce
});

test('A24d : abonnement : points, barres, majuscules, deux chiffres = 20AA ; deux mois au même prix = deux pièces', () => {
  for (const t of ['période du 16.12.2025 au 15.01.2026', 'FORFAITS DU 16/12/25 AU 15/01/26']) assert.equal(calcul([P('o', { texte: t, date: '2025-12-17', paye: '2025-12-27', montant: 3100 })]).total, 1500);
  const a = P('n', { texte: 'du 16/11/2025 au 15/12/2025', date: '2025-11-17', paye: '2025-11-27', montant: 3100, vendeur: 'Opérateur' }), b = P('d', { texte: 'du 16/12/2025 au 15/01/2026', date: '2025-12-17', paye: '2025-12-27', montant: 3100, vendeur: 'Opérateur' });
  const r = calcul([a, b]); assert.deepEqual([r.total, r.a_part.length, r.periode_finie], [1500, 0, { nb: 1, total: 3100 }]);
});

test('A24d : période finie dans l’exercice, une ou plusieurs : aucun effet, comptée ; texte incomplet : à part', () => {
  const r = calcul([P('a', { texte: 'du 01/11/2025 au 30/11/2025' }), P('b', { texte: 'du 01/07/2025 au 30/09/2025 et du 01/10/2025 au 31/12/2025', montant: 500 })]);
  assert.deepEqual([r.total, r.a_part.length, r.periode_finie], [0, 0, { nb: 2, total: 37000 }]);
  hors(calcul([P('a', { texte: 'du 01/11/2025 au 30/11/2025', complet: false })]), /texte incomplet/);
});

test('A24d : eau, électricité, gaz : jamais de prorata', () => {
  for (const m of ['120 kWh', '14 m³', '14 m3']) hors(calcul([P('e', { texte: `${ASSUR} ${m}` })]), /consommation mêlés/);
});

test('A24d : appel de fonds avec travaux, ALUR, solde, report, arriéré, trop-perçu, avoir ou régularisation : à part ; sans mention : retenu', () => {
  for (const m of ['Fonds travaux', 'loi ALUR', 'Cotisation fonds de travaux', 'Solde antérieur', 'Report', 'Arriérés', 'Trop-perçu', 'Avoir', 'Régularisation de charges', 'solde créditeur', 'ancien solde', 'impayés antérieurs']) hors(calcul([P('s', { type: 'appel-fonds', texte: `Provision du 01/12/2025 au 28/02/2026 ${m}` })]), /non isolé/);
  assert.equal(calcul([P('s', { type: 'appel-fonds', texte: 'Provision du 01/12/2025 au 28/02/2026', montant: 9000 })]).total, 5900);
  for (const m of ['solde antérieur', 'loi ALUR', 'fonds de travaux', 'ancien solde', 'solde impayé']) hors(calcul([P('f', { texte: `${ASSUR} ${m}` })]), /non isolé/);
});

test('A24d : plusieurs pièces dans un fichier : la période de SA page ; page inconnue : à part', () => {
  const texte = 'du 01/12/2025 au 28/02/2026\fdu 01/12/2025 au 31/12/2025';
  const a = P('f', { texte, montant: 9000 }), b = P('f', { texte, montant: 700 }); b.piece = { ...b.piece, cle: 'f#2', page: 2 }; b.lien = { piece: 'f#2', ligne: 'Lb' }; b.lignes = [{ id: 'Lb', date: '2025-12-02', montant: -700 }];
  const r = calcul([a, b]); assert.deepEqual([r.total, r.retenues[0].cle, r.periode_finie.nb], [5900, 'f#1', 1]);
  for (const page of [null, 7]) { const c = { ...a, piece: { ...a.piece, page } }; const s = calcul([c, b]); assert.equal(s.total, 0); assert.match(s.a_part[0].raisons[0], /page de la pièce inconnue/); }
});

test('A24d : deux périodes dont une après le 31/12 : à part', () => hors(calcul([P('p', { texte: 'du 18/09/25 au 17/11/25 puis du 18/11/25 au 18/01/26' })]), /plusieurs périodes/));

test('A24d : texte absent, vide ou coupé : à part avec son montant', () => {
  for (const [x, re] of [[{ texte: null }, /texte absent/], [{ texte: ' ' }, /texte absent/], [{ complet: false }, /texte incomplet/]]) { const r = calcul([P('t', x)]); hors(r, re); assert.equal(r.a_part[0].montant, 36500); }
});

test('A24d : dates voisines, en lettres : pas une période ; impossible, inversée, plus de 366 jours : illisible', () => {
  // lot periode-en-lettres-1 : les périodes en lettres sont lues (trois formes) ; les dates voisines restent non lues ;
  // une période en lettres lue à côté de celle de l'assurance = plusieurs périodes (avant : « toutes lettres »)
  assert.deepEqual(periodesImprimees('17/12/2025 01/12/2025 ; du 01 décembre au 31 décembre 2025'), [{ du: '2025-12-01', au: '2025-12-31' }]);
  assert.deepEqual(periodesImprimees('17/12/2025 01/12/2025'), []);
  for (const t of ['31/02/2025 au 01/03/2026', '30/04/2026 au 01/05/2025', '01/05/2025 au 30/04/2027']) { assert.equal(periodesImprimees(t), null); hors(calcul([P('i', { texte: t })]), /période illisible/); }
  for (const t of ['du 1er décembre au 31 décembre 2025', '1 janvier 2025 au 31 décembre 2025']) assert.equal(calcul([P('l', { texte: t })]).periode_finie.nb, 1);
  for (const t of [ASSUR + ' puis du 01 octobre au 31 déc. 2025', ASSUR + ' puis du 1er au 31 décembre 2025']) hors(calcul([P('l', { texte: t })]), /plusieurs périodes/);
  hors(calcul([P('l', { texte: ASSUR + ' puis du 16 au 31 décembre inclus' })]), /toutes lettres/);
  // avis d'assurance ordinaire : « garantie » datée et « impayé » sans somme due ne l'écartent pas
  for (const t of ['Période de garantie du 01/12/2025 au 30/11/2026', ASSUR + ' Garantie loyers impayés : non souscrite. En cas d’impayé']) assert.equal(calcul([P('a', { type: 'assurance', texte: t })]).retenues.length, 1, t);
  hors(calcul([P('g', { texte: 'Garantie du 10/11/2025 au 09/11/2026' })]), /garantie/);
  assert.equal(calcul([P('a', { texte: ASSUR + ' garantie de 5 milliard à 6 milliards' })]).total, 12000);
  assert.deepEqual(periodesImprimees('du 01/02/2028 au 31/01/2029'), [{ du: '2028-02-01', au: '2029-01-31' }]); // 366 jours
});

test('A24d : pièces sans période : une ligne, nombre et total, rien n’est dit juste', () => {
  const r = calcul([P('a', { texte: 'ménage', montant: 100 }), P('b', { texte: 'taxe foncière', montant: 250, type: 'avis-impot' })]);
  assert.deepEqual([r.periode_absente, r.a_part.length, r.total, r.statut], [{ nb: 2, total: 350 }, 0, 0, 'a-prouver']);
});

test('A24d : paiement par mois, partiel, par un gérant, après le 31/12, avant l’exercice, ligne partagée ou absent : à part', () => {
  const l = (id, montant, date = '2025-04-20') => ({ id, date, montant });
  for (const x of [{ paye: null }, { lien: null }, { lignes: [l('La', -3000)] }, { lignes: [l('La', -36500, '2026-01-03')] }, { lignes: [l('La', -36500, '2024-12-30')] }, { lignes: [l('La', 36500)] }, { lignes: [] },
    { lignes: [l('L1', -18250), l('L2', -18250)], lien: { piece: 'a#1', lignes: ['L1', 'L2'] } }, { lien: { piece: 'a#1', gerant: { source: 'g', faits: ['f1'] } } }]) hors(calcul([P('a', x)]), /paiement non prouvé entier/);
  const b = P('b', { texte: 'x', montant: 50 }); b.lien = { piece: 'b#1', ligne: 'La' };
  assert.equal(calcul([P('a'), b]).total, 0);
});

test('A24d : double possible : même montant et même période, ou même vendeur si une période manque : les deux clés, rien au total', () => {
  const r = calcul([P('a'), P('b', { vendeur: 'Autre' })]); hors(r, /double possible/, 2); assert.deepEqual(r.a_part.map((x) => x.doubles), [['b#1'], ['a#1']]);
  const s = calcul([P('a', { vendeur: 'Assureur (agence)' }), P('b', { vendeur: 'ASSUREUR SA', texte: 'sans date' })]); assert.deepEqual([s.total, s.a_part[0].doubles], [0, ['b#1']]);
});

test('A24d : immobilisation : jamais au 486 ; liste non lue : aucun total', () => {
  hors(calcul([P('a')], { immobilisations: ['a#1'] }), /immobilisation/);
  const r = calcul([P('a')], { immobilisations: null }); assert.deepEqual([r.total, r.ecart, r.retenues.length], [null, null, 0]); assert.match(r.cause_ecart, /immobilisations non lue/);
});

test('A24d : assurance qui couvre deux lots : écartée par le réglage du bien, même sans mention sur la page ; bien en quote-part, inconnu ou commun', () => {
  hors(calcul([P('a')], { parts: { bx: { taux: null } } }), /part à prouver/);
  hors(calcul([P('a')], { quotePart: ['Bx'] }), /part à prouver/); hors(calcul([P('a')], { quotePart: undefined }), /part à prouver/);
  for (const bien of [null, 'ailleurs', 'tout']) hors(calcul([P('a', { bien })]), /bien de la pièce non lu/);
  for (const m of ['studio + F2', 'lots n° 75 et 76', 'lot 75, lot 76']) hors(calcul([P('a', { texte: `${ASSUR} ${m}` })]), /plusieurs lots/);
  // vraie configuration : tout bien nommé dans les quotes-parts du classement est à part
  const cfg = JSON.parse(readFileSync(new URL('../config/classement.json', import.meta.url), 'utf8')).quotesParts, biens = JSON.parse(readFileSync(new URL('../config/lmnp.json', import.meta.url), 'utf8')).biens;
  const colle = (x) => String(x).normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, ''), vus = biens.filter((b) => Object.keys(cfg).map(colle).includes(colle(b.id)));
  assert.ok(vus.length >= 2);
  for (const b of vus) hors(calcul([P('a', { bien: b.id })], { biens, parts: cfg }), /part à prouver/);
});

test('A24d : autre entité, devis, attestation, tableau de prêt : hors champ, texte pas lu', () => {
  const xs = [P('a', { domaine: 'perso' }), P('b', { type: 'devis' }), P('c', { type: 'attestation' }), P('d', { type: 'tableau-pret' }), P('e'), P('e')];
  assert.deepEqual(textesALire(xs.map((x) => x.piece)), ['e-e']);
  const r = calcul(xs.slice(0, 4)); assert.deepEqual([r.total, r.a_part, r.periode_absente.nb], [0, [], 0]);
});

test('A24d : pièce datée après la clôture, même payée avant, ou avant l’exercice : à part', () => {
  hors(calcul([P('a', { date: '2026-01-05', paye: '2025-12-20' })]), /après la clôture/); hors(calcul([P('a', { date: '2024-12-28' })]), /avant l’exercice/); hors(calcul([P('a', { date: null })]), /date de la pièce non lue/);
});

test('A24d : 401 et 408 : solde du FEC, aucun calcul, jamais un écart nul ; 486 du FEC comparé', () => {
  const fec = [...FEC, { cle: 'h', journal: 'OD', date: '2025-12-31', compte: '408100', libelle: 'HONORAIRES', debit: 0, credit: 700 }, { cle: 'i', journal: 'OD', date: '2025-12-31', compte: '622600', libelle: 'HONORAIRES', debit: 700, credit: 0 }]; // inventé
  const r = calcul([P('a')], { fec }); assert.deepEqual(r.non_calcules.map((x) => [x.compte, x.fec, x.calcule, x.ecart, x.statut]), [['401', 0, null, null, 'a-prouver'], ['408', 700, null, null, 'a-prouver']]);
  assert.match(r.non_calcules[0].cause, /des dettes connues peuvent y manquer/);
  const g = [...FEC, { cle: 'h', journal: 'OD', date: '2025-12-31', compte: '486000', libelle: 'CCA', debit: 5000, credit: 0 }, { cle: 'i', journal: 'OD', date: '2025-12-31', compte: '616000', libelle: 'CCA', debit: 0, credit: 5000 }]; // inventé
  const s = calcul([P('a')], { fec: g }); assert.deepEqual([s.fec, s.ecart], [5000, 7000]); assert.match(s.cause_ecart, /différentes du calcul/);
});

test('A24d : autre exercice et année bissextile : mêmes règles ; aucun nom ni année dans le code', () => {
  const x = P('a', { texte: 'du 01/03/2027 au 29/02/2028', date: '2027-02-10', paye: '2027-02-20', montant: 36600 }); // 366 jours, 60 après
  assert.equal(calcul([x], { an: 2027, fec: FEC.map((l) => ({ ...l, date: '2027-06-01' })) }).total, 6000);
  const code = readFileSync(new URL('../compta/preuves/charges-avance.js', import.meta.url), 'utf8').replace(/^\/\/.*$/gm, '');
  assert.doesNotMatch(code, /20(?:2|3)\d|\b(?:axa|edf|sfr|orange)\b/i);
});

test('A24d : pannes : FEC absent, entrée illisible, base muette : jamais une exception ni un zéro dit juste', async () => {
  const r = calcul([P('a')], { fec: null }); assert.deepEqual([r.fec, r.ecart, r.total], [null, null, 12000]); assert.match(r.cause_ecart, /solde non comparé/); assert.equal(r.non_calcules[1].fec, null);
  assert.match(chargesAvanceSur({ an: 2025 }).erreur, /en panne/);
  const e = { fx: null, an: 2025, fec: FEC, lignes: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], pieces: [P('a').piece] };
  const ko = await finLmnpBase({ ...e, lireTextes: async () => { throw new Error('saturée'); } }), sans = await finLmnpBase(e);
  assert.match(ko.charges_avance.erreur, /non lus/); assert.ok(ko.sejours_a_recevoir && ko.dotations); assert.equal(ko.sources.textes_pieces, 'non-lu'); assert.notEqual(ko.sources_sha, sans.sources_sha);
  /** @type {string[][]} */ const demandes = [];
  const ok = await finLmnpBase({ ...e, lireTextes: async (es) => { demandes.push(es); return new Map([['e-a', { texte: ASSUR, complet: true }]]); } });
  assert.equal(demandes.length, 1); assert.equal(demandes[0][0], 'e-a'); // lot A58d : les preuves des immeubles suivent, lues dans la même demande
  assert.equal(ok.charges_avance.total, null); assert.equal(ok.sources_sha, sans.sources_sha); // acquisitions non calculées ici : aucun total
});
