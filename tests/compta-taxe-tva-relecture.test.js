// Lot A-3a, corrections de la relecture indépendante (« non », 21/12/2026). Tests écrits AVANT le code. Données INVENTÉES
// (dépôt public) : biens « b1 », « b2 », montants finissant par « // inventé ».
// GRAVE : rôle d'une colonne de taxe = « plateforme » seulement si la règle est vérifiée ligne à ligne sur l'export (brut − frais
//   = Montant imprimé), ou défini par une pièce de la plateforme (chemin en config) ; sinon « inconnu » : à prouver, jamais
//   « plateforme » ni écart 706 bloquant.
// MOYEN 1 et 2 : taxe illisible (Airbnb, Abritel) = champ « taxe_illisible », seule la taxe est à prouver ; brut, frais, nuits
//   inchangés ; l'export reste lu.
// MOYEN 3 : statut TVA « a-prouver » (avec sa raison) ; « exonere » seulement avec un motif lu ; non bloquant pour le robot.
// FAIBLE : comptes 445 du FEC dans la ligne du journal (compté, non bloquant), aussi quand le jeu est déjà rangé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jeuTaxeTva, statutTva, controle445, messageTaxeTva } from '../compta/faits/taxe-tva.js';
import { faitsAirbnb, jeuAirbnb, VERSION_AIRBNB } from '../compta/faits/airbnb.js';
import { faitsAbritel, VERSION_ABRITEL } from '../compta/faits/abritel.js';
import { rangerTaxeTva, configTaxeTva } from '../api/_compta_faits_taxe.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin, cleDoc } from '../api/_faits.js';

const json = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
const MAINTENANT = new Date('2026-12-21T00:00:00Z');
const AN = 2025;
const statut = (/** @type {any} */ j, /** @type {string} */ bien, /** @type {string} */ pl) => j.taxe_sejour.find((/** @type {any} */ x) => x.bien === bien && x.plateforme === pl);

// ---------- export Airbnb inventé (mise en page de l'export réel) ----------
const TETE_AI = 'Date,Arrivée au plus tard le,Type,Code de confirmation,Statut de la réservation,Date de réservation,Date de début,Date de fin,Nuits,Voyageur,Numéro à contacter,Adultes,Enfants,Bébés,Logement,Détails,Code de référence,Devise,Montant,Versé,Frais de service,Frais de Versement sur carte bancaire,Frais de ménage,Frais pour les animaux,Revenus bruts,Taxes reversées par Airbnb,Année des revenus';
const resa = (/** @type {string} */ code, /** @type {string} */ brut, /** @type {string} */ frais, /** @type {string} */ montant, /** @type {string} */ taxe) =>
  `06/01/2025,,Réservation,${code},Ancien voyageur,05/01/2025,05/28/2025,05/30/2025,2,Prénomfictif Nomfictif,+33 6 00 00 00 00,2,0,0,Studio Fictif Centre,,,EUR,${montant},,${frais},,,,${brut},${taxe},2025`; // inventé
/** ligne « Payout » à la largeur de l'en-tête @param {string} tete */
const payout = (tete) => tete.split(',').map((n) => ({ Date: '06/01/2025', 'Arrivée au plus tard le': '06/01/2025', Type: 'Payout', Devise: 'EUR', 'Versé': '97.00' })[n] ?? '').join(','); // inventé
const csvAi = (/** @type {string[]} */ l, tete = TETE_AI) => '\uFEFF' + [tete, payout(tete), ...l].join('\r\n') + '\r\n';
const FA = { id: 'A1', nom: 'Airbnb - Montant payé - toutes dates (export 2026-12-08).csv', modifie: '2026-12-08T10:00:00Z' };
const SOURCE_AI = { id: 'airbnb', annee: 'fin', devise: 'EUR', date_export: String.raw`\(export (\d{4}-\d\d-\d\d)\)`, types: { 'Réservation': { frais: true } }, annonces: { b1: 'Studio Fictif' } };

const TETE_AB = '"N° de propriété";"N° du logement";"Adresse";"N° de réservation";"Traveler First Name";"Traveler Last Name";"Statut de réservation";"Arrivée";"Départ";"Nuitées";"Date de paiement";"Montant brut de la réservation";"Déductions";"Montant du paiement";"Lodging Tax Owner Remits";"Impôts retenus";"Devise de paiement"';
const ligneAb = (/** @type {string} */ n, /** @type {string} */ owner, /** @type {string} */ retenus) =>
  `"111";"9";"1 rue Fictive";"${n}";"Prénomfictif";"Nomfictif";"Réservée";"1 mars 2025";"3 mars 2025";"2";"2 mars 2025";"200.00";"20.00";"180.00";"${owner}";"${retenus}";"EUR"`; // inventé
const csvAb = (/** @type {string[]} */ l) => [TETE_AB, ...l].join('\r\n') + '\r\n';

/** entrée « airbnb » du module taxe : lignes du jeu (comme jeuAirbnb) + faits */
function entreeAirbnb(/** @type {string} */ csv) {
  const { faits } = faitsAirbnb({ octets: Buffer.from(csv), ...FA });
  const resas = faits.filter(([, v]) => v.champs.type !== 'Payout');
  return { jeu: 'jeu:airbnb:2025:' + '1'.repeat(64), lignes: resas.map(([cle, v]) => ({ fait: cle, bien: 'b1', type: v.champs.type, brut: v.champs.revenus_bruts, frais: v.champs.frais_service })), faits: Object.fromEntries(resas) };
}
function entreeAbritel(/** @type {string} */ csv) {
  const { faits } = faitsAbritel({ octets: Buffer.from(csv), id: 'B1', nom: '2025 - Abritel Revenus .csv', modifie: '2026-01-01T00:00:00Z' });
  return { jeu: 'jeu:abritel:2025:' + '2'.repeat(64), lignes: faits.map(([cle, v]) => ({ fait: cle, bien: 'b1', brut: v.champs.brut, frais: v.champs.deductions })), faits: Object.fromEntries(faits) };
}

// ---------- config inventée ----------
const TVA = { seuil: 3, prestations: ['petit_dejeuner', 'nettoyage', 'linge', 'reception'], comptes: '^445',
  biens: { b1: { statut: 'exonere', prestations: {}, source: 'règle inventée', motif: 'bail inventé sans prestation' }, b2: { statut: 'a-prouver', prestations: {}, source: 'règle inventée', raison: 'prestations de la conciergerie inventée non lues' } } };
const taxeAvec = (/** @type {any} */ abritel) => ({
  plateformes: {
    airbnb: { type: 'export', jeu: 'airbnb', lecteur: 'airbnb', champs: { taxes_reversees: { role: 'plateforme', dansBrut: 'controle' } } },
    abritel: { type: 'export', jeu: 'abritel', lecteur: 'abritel', champs: abritel }
  },
  manque: 'aucune source rangée', reversement: { regles: [] }, motif706: 's[ée]jour'
});
const config = (/** @type {any} */ abritel) => ({ biens: [{ id: 'b1', nom: 'Bien un', nuits: { abritel: true, airbnb: ['Studio Fictif'] } }, { id: 'b2', nom: 'Bien deux' }], taxe: taxeAvec(abritel), tva: TVA, versions: { airbnb: VERSION_AIRBNB, abritel: VERSION_ABRITEL } });
const INCONNU = { impots_retenus: { role: 'inconnu', dansBrut: null }, lodging_tax_remits: { role: 'inconnu', dansBrut: null } };

test('GRAVE : colonne Abritel de rôle « inconnu » non nulle → à prouver (rôle non défini par une pièce), jamais « plateforme » ni écart 706 bloquant', () => {
  for (const [owner, ret] of [['3.00', '0.00'], ['0.00', '3.00']]) { // inventé
    const j = jeuTaxeTva(AN, { abritel: entreeAbritel(csvAb([ligneAb('HA-1', owner, ret)])) }, config(INCONNU), MAINTENANT).jeu[1];
    const s = statut(j, 'b1', 'abritel');
    assert.equal(s.statut, 'a-prouver');
    assert.match(s.raison, /rôle de la colonne non défini par une pièce de la plateforme/);
    assert.equal(j.taxe_dans_706.length, 0);
    assert.equal(j.a_prouver_706.filter((/** @type {any} */ x) => !x.couple).length, 1);
    assert.match(j.a_prouver_706[0].raison, /pièce de la plateforme/);
  }
});

test('GRAVE : rôle « plateforme » ou « utilisateur » écrit en config sans contrôle ligne à ligne ni pièce = traité « inconnu »', () => {
  const sansPiece = { impots_retenus: { role: 'plateforme', dansBrut: null }, lodging_tax_remits: { role: 'utilisateur', dansBrut: true } };
  for (const [owner, ret] of [['3.00', '0.00'], ['0.00', '3.00']]) { // inventé
    const j = jeuTaxeTva(AN, { abritel: entreeAbritel(csvAb([ligneAb('HA-1', owner, ret)])) }, config(sansPiece), MAINTENANT).jeu[1];
    assert.equal(statut(j, 'b1', 'abritel').statut, 'a-prouver');
    assert.match(statut(j, 'b1', 'abritel').raison, /pièce de la plateforme/);
    assert.equal(j.taxe_dans_706.length, 0);
  }
});

test('GRAVE : vraie config : rôle « plateforme » seulement avec contrôle ligne à ligne (dit dans sa source) ou pièce ; « utilisateur » seulement avec pièce ; Abritel « inconnu »', () => {
  const cfg = json('config/taxe-tva.json');
  for (const [pl, p] of Object.entries(/** @type {Record<string, any>} */ (cfg.taxeSejour.plateformes))) {
    for (const [k, c] of Object.entries(/** @type {Record<string, any>} */ (p.champs || {}))) {
      const piece = typeof c.piece === 'string' && c.piece.trim() !== '';
      if (c.role === 'plateforme') assert.ok(piece || (c.dansBrut === 'controle' && /ligne à ligne/.test(c._source)), `${pl}.${k}`);
      else if (c.role === 'utilisateur') assert.ok(piece, `${pl}.${k}`);
      else assert.equal(c.role, 'inconnu', `${pl}.${k}`);
      if (c.dansBrut === true) assert.ok(piece, `${pl}.${k} : « dans le brut » sans pièce`);
    }
  }
  for (const c of Object.values(/** @type {Record<string, any>} */ (cfg.taxeSejour.plateformes.abritel.champs))) assert.equal(c.role, 'inconnu');
});

test('MOYEN 1 : taxe ou Montant Airbnb illisible → « taxe_illisible », jamais « illisible » : brut, frais, nuits et lignes du jeu identiques à v1 ; seule la taxe est à prouver', () => {
  const bon = csvAi([resa('HMA', '100.00', '3.00', '97.00', '4.40')]); // inventé
  const ill = csvAi([resa('HMA', '100.00', '3.00', '9x7', '4x40')]); // inventé
  const sans = csvAi([resa('HMA', '100.00', '3.00', '97.00', '').replace(/,,2025$/, ',2025')], TETE_AI.replace(',Taxes reversées par Airbnb', '')); // inventé (forme v1 : sans colonne de taxe)
  const fb = faitsAirbnb({ octets: Buffer.from(ill), ...FA }).faits[1][1];
  assert.equal(Object.hasOwn(fb.champs, 'illisible'), false);
  assert.deepEqual(String(fb.champs.taxe_illisible).split(',').sort(), ['montant_ligne', 'taxes_reversees']);
  assert.deepEqual([fb.champs.taxes_reversees, fb.champs.montant_ligne], [null, null]);
  const jeuDe = (/** @type {string} */ csv) => { const a = faitsAirbnb({ octets: Buffer.from(csv), ...FA }); return jeuAirbnb(AN, [{ doc: a.doc[0], ...FA, faits: a.faits, courant: true }], SOURCE_AI, { fec: null, jeuFec: null }, MAINTENANT).jeu[1]; };
  const proj = (/** @type {any} */ j) => ({ lignes: j.lignes.map((/** @type {any} */ l) => [l.bien, l.brut, l.frais, l.reservation, l.date]), a_prouver: j.a_prouver.length, par_bien: j.par_bien });
  assert.deepEqual(proj(jeuDe(ill)), proj(jeuDe(sans)));
  assert.deepEqual(proj(jeuDe(ill)), proj(jeuDe(bon)));
  const f = (/** @type {string} */ csv) => faitsAirbnb({ octets: Buffer.from(csv), ...FA }).faits[1][1].champs;
  assert.deepEqual([f(ill).revenus_bruts, f(ill).frais_service, f(ill).nuits, f(ill).debut, f(ill).fin], [f(sans).revenus_bruts, f(sans).frais_service, f(sans).nuits, f(sans).debut, f(sans).fin]);
  const s = statut(jeuTaxeTva(AN, { airbnb: entreeAirbnb(ill) }, config(INCONNU), MAINTENANT).jeu[1], 'b1', 'airbnb');
  assert.equal(s.statut, 'a-prouver'); assert.match(s.raison, /illisible/);
});

test('MOYEN 2 : taxe Abritel illisible → null + « taxe_illisible », l\'export reste lu (brut, déductions, paiement) ; taxe à prouver', () => {
  const csv = csvAb([ligneAb('HA-1', '3,x', '0.00'), ligneAb('HA-2', '1.00', '0.00')]); // inventé
  const { faits } = faitsAbritel({ octets: Buffer.from(csv), id: 'B', nom: 'x.csv' });
  assert.equal(faits.length, 2);
  assert.deepEqual([faits[0][1].champs.lodging_tax_remits, faits[0][1].champs.taxe_illisible, faits[0][1].champs.brut, faits[0][1].champs.deductions, faits[0][1].champs.paiement], [null, 'lodging_tax_remits', 20000, 2000, 18000]); // inventé
  assert.equal(Object.hasOwn(faits[1][1].champs, 'taxe_illisible'), false);
  const s = statut(jeuTaxeTva(AN, { abritel: entreeAbritel(csv) }, config(INCONNU), MAINTENANT).jeu[1], 'b1', 'abritel');
  assert.equal(s.statut, 'a-prouver'); assert.match(s.raison, /illisible/);
});

test('MOYEN 3 : statut TVA « a-prouver » (raison écrite), « exonere » seulement avec un motif ; a-prouver = statut écrit (pas « sans statut ») ; 445 sur un bien à prouver = écart', () => {
  assert.equal(statutTva(TVA.biens.b2, TVA).statut, 'a-prouver');
  assert.equal(statutTva(TVA.biens.b2, TVA).raison, TVA.biens.b2.raison);
  assert.throws(() => statutTva({ statut: 'a-prouver', prestations: {}, source: 's' }, TVA), /raison/);
  assert.throws(() => statutTva({ statut: 'exonere', prestations: {}, source: 's' }, TVA), /motif/);
  const p = (/** @type {string} */ x) => ({ piece: `Biens/x/${x}.pdf` });
  assert.throws(() => statutTva({ statut: 'a-prouver', prestations: { nettoyage: p('a'), linge: p('b'), reception: p('c') }, source: 's', raison: 'r' }, TVA), /assujetti/);
  const cfg = config(INCONNU);
  const j = jeuTaxeTva(AN, { classement: { jeu: 'jeu:classement:2025:' + '3'.repeat(64), lignes: [{ id: 'L1', pcg: '445660', bien: 'b2', montant: -100 }] } }, cfg, MAINTENANT).jeu[1]; // inventé
  assert.deepEqual(j.tva_manquants, []);
  assert.deepEqual(j.tva.map((/** @type {any} */ x) => [x.bien, x.statut]), [['b1', 'exonere'], ['b2', 'a-prouver']]);
  assert.deepEqual(controle445([{ id: 'L1', pcg: '445660', bien: 'b2' }], TVA).map((x) => x.id), ['L1']);
  assert.deepEqual(j.comptes_445.map((/** @type {any} */ x) => x.id), ['L1']);
});

test('MOYEN 3 : vraie config : bien confié à une conciergerie = « a-prouver » (prestations non lues) ; « exonere » = motif écrit ; aucun bien sans statut', () => {
  const lmnp = json('config/lmnp.json'), cfg = json('config/taxe-tva.json');
  const concierge = (/** @type {any} */ b) => /concierg/i.test(String(b.gestion || '')) || Boolean(b.nuits && (Array.isArray(b.nuits.conciergerie) && b.nuits.conciergerie.length || /concierg/i.test(JSON.stringify(b.nuits.manque || []))));
  const biens = lmnp.biens.filter((/** @type {any} */ b) => b.type === 'bien');
  assert.ok(biens.some(concierge));
  for (const b of biens) {
    const e = cfg.tva.biens[b.id];
    const r = statutTva(e, cfg.tva);
    if (concierge(b)) { assert.equal(r.statut, 'a-prouver', b.id); assert.match(e.raison, /concierg/i, b.id); }
    if (r.statut === 'exonere') assert.ok(typeof e.motif === 'string' && e.motif.length > 20, b.id);
  }
  const j = jeuTaxeTva(AN, {}, configTaxeTva(), MAINTENANT).jeu[1];
  assert.deepEqual(j.tva_manquants, []);
});

test('MOYEN 3 et FAIBLE : journal du robot : TVA à prouver et comptes 445 du FEC affichés, comptés, non bloquants', () => {
  const sc = (/** @type {string} */ x) => x.replace(/\d/g, '#');
  const ok = { ok: true, couples: 6, plateforme: 1, utilisateur: 0, aProuver: 5, dans706: 0, aProuver706: 1, tvaBiens: 5, tvaAssujettis: 0, tvaAProuver: 3, tvaManquants: 0, comptes445: 0, fec445: 2 };
  const m = messageTaxeTva(ok, sc);
  assert.equal(m.ecart, false);
  assert.match(m.texte, /3 à prouver/);
  assert.match(m.texte, /FEC.*445.*2.*non bloquant/);
  assert.equal(messageTaxeTva({ ...ok, fec445: null }, sc).ecart, false);
  assert.match(messageTaxeTva({ ...ok, fec445: null }, sc).texte, /FEC.*non lu/);
});

test('FAIBLE : jeu déjà rangé : la réponse garde les comptes (TVA à prouver, FEC 445) pour la ligne du journal', async () => {
  const faits = creerFaits(stockageMemoire());
  const fecJeu = { doc: cleDoc('a'.repeat(64), 'fec-v1'), regle: 'inventé' };
  const kf = cleJeu('fec', AN, fecJeu);
  await faits.ajouter([[kf, fecJeu], [cleFin('fec', AN, new Date('2026-12-20T00:00:00Z')), { jeu: kf }]]);
  const d = { faits, config: config(INCONNU), maintenant: MAINTENANT };
  const r1 = await rangerTaxeTva(AN, d);
  assert.equal(r1.deja, false); assert.equal(r1.tvaAProuver, 1); assert.equal(r1.fec445, 0);
  const r2 = await rangerTaxeTva(AN, d);
  assert.equal(r2.deja, true); assert.equal(r2.ecrites, 0);
  assert.deepEqual([r2.couples, r2.tvaAProuver, r2.fec445], [r1.couples, 1, 0]);
  assert.match(messageTaxeTva(r2, (x) => x).texte, /FEC.*445/);
});
