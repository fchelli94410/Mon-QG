// Lot A-3a (21/12/2026, feuille de route actions 55 et 56) : taxe de séjour et TVA de la location meublée, depuis les jeux déjà
// rangés en base (aucun document relu). Tests écrits AVANT le code. Données INVENTÉES (dépôt public) : biens « b1 », « b2 »,
// montants finissant par « // inventé ».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jeuTaxeTva, statutTva, controle445, regles706, messageTaxeTva, VERSION_TAXE_TVA } from '../compta/faits/taxe-tva.js';
import { faitsAirbnb, VERSION_AIRBNB } from '../compta/faits/airbnb.js';
import { faitsAbritel, VERSION_ABRITEL } from '../compta/faits/abritel.js';
import { rangerTaxeTva, configTaxeTva } from '../api/_compta_faits_taxe.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';

const json = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
const MAINTENANT = new Date('2026-12-21T00:00:00Z');
const AN = 2025;

// ---------- configuration inventée (même forme que config/taxe-tva.json) ----------
const TAXE = {
  plateformes: {
    airbnb: { type: 'export', jeu: 'airbnb', lecteur: 'airbnb', champs: { taxes_reversees: { role: 'plateforme', dansBrut: 'controle' }, taxes_sejour: { role: 'inconnu', dansBrut: null } } },
    abritel: { type: 'export', jeu: 'abritel', lecteur: 'abritel', champs: { impots_retenus: { role: 'inconnu', dansBrut: null }, lodging_tax_remits: { role: 'inconnu', dansBrut: null } } },
    booking: { type: 'facture', jeux: ['booking-x'], etiquettes: {} },
    conciergerie: { type: 'facture', parBien: { b2: ['concierge-b2'] }, etiquettes: {} }
  },
  manque: 'aucune source rangée',
  reversement: { regles: ['taxe-sejour-commune'] },
  motif706: 's[ée]jour|taxe de s'
};
const TVA = {
  seuil: 3, prestations: ['petit_dejeuner', 'nettoyage', 'linge', 'reception'], comptes: '^445',
  biens: { b1: { statut: 'exonere', prestations: {}, source: 'règle inventée', motif: 'bail inventé sans prestation' }, b2: { statut: 'exonere', prestations: {}, source: 'règle inventée', motif: 'bail inventé sans prestation' } }
};
const BIENS = [
  { id: 'b1', nom: 'Bien un', nuits: { abritel: true, airbnb: ['Annonce Un'], booking: ['111'] } },
  { id: 'b2', nom: 'Bien deux', nuits: { airbnb: ['Annonce Deux'], conciergerie: ['Annonce Deux'], manque: ['autres plateformes'] } },
  { id: 'b3', nom: 'Bien trois' }
];
const CONFIG = { biens: BIENS, taxe: TAXE, tva: TVA, versions: { airbnb: VERSION_AIRBNB, abritel: VERSION_ABRITEL } };
// rôles Abritel définis par une pièce de la plateforme (chemin inventé) : seul cas où « utilisateur » / « plateforme » sans contrôle ligne à ligne compte
const TAXE_PIECES = { ...TAXE, plateformes: { ...TAXE.plateformes, abritel: { ...TAXE.plateformes.abritel, champs: { impots_retenus: { role: 'plateforme', dansBrut: null, piece: 'Plateformes/inventee/definitions.pdf' }, lodging_tax_remits: { role: 'utilisateur', dansBrut: true, piece: 'Plateformes/inventee/definitions.pdf' } } } } };
const CONFIG_PIECES = { ...CONFIG, taxe: TAXE_PIECES };

// ---------- faits Airbnb (lecteur réel, export inventé) ----------
const TETE_AI = 'Date,Arrivée au plus tard le,Type,Code de confirmation,Statut de la réservation,Date de réservation,Date de début,Date de fin,Nuits,Voyageur,Numéro à contacter,Adultes,Enfants,Bébés,Logement,Détails,Code de référence,Devise,Montant,Versé,Frais de service,Frais de Versement sur carte bancaire,Frais de ménage,Frais pour les animaux,Revenus bruts,Taxes reversées par Airbnb,Année des revenus';
/** ligne de réservation : montant = ce qui revient à l'utilisateur */
const resa = (/** @type {string} */ code, /** @type {string} */ logement, /** @type {string} */ brut, /** @type {string} */ frais, /** @type {string} */ montant, /** @type {string} */ taxe) =>
  `06/01/2025,,Réservation,${code},Ancien voyageur,05/01/2025,05/28/2025,05/30/2025,2,Prénomfictif Nomfictif,+33 6 00 00 00 00,2,0,0,${logement},,,EUR,${montant},,${frais},,,,${brut},${taxe},2025`; // inventé
const csvAi = (/** @type {string[]} */ lignes, tete = TETE_AI) => '\uFEFF' + [tete, ...lignes].join('\r\n') + '\r\n';
const FA = { id: 'A1', nom: 'Airbnb - Montant payé - toutes dates (export 2026-12-08).csv', modifie: '2026-12-08T10:00:00Z' };

/** entrée « airbnb » telle que la lit le module : lignes du jeu + faits par clé */
function entreeAirbnb(/** @type {string} */ csv, /** @type {string} */ bien = 'b1', /** @type {string[]} */ type = []) {
  const { faits } = faitsAirbnb({ octets: Buffer.from(csv), ...FA });
  const resas = faits.filter(([, v]) => v.champs.type !== 'Payout');
  return {
    jeu: 'jeu:airbnb:2025:' + '1'.repeat(64),
    lignes: resas.map(([cle, v], i) => ({ fait: cle, bien, type: type[i] || v.champs.type, brut: v.champs.revenus_bruts, frais: v.champs.frais_service, reservation: v.reference, date: '2025-05-30', mois: '2025-05' })),
    faits: Object.fromEntries(resas)
  };
}

// ---------- faits Abritel (lecteur réel, export inventé) ----------
const TETE_AB = '"N° de propriété";"N° du logement";"Adresse";"N° de réservation";"Traveler First Name";"Traveler Last Name";"Statut de réservation";"Arrivée";"Départ";"Nuitées";"Date de paiement";"Montant brut de la réservation";"Déductions";"Montant du paiement";"Lodging Tax Owner Remits";"Impôts retenus";"Devise de paiement"';
const ligneAb = (/** @type {string} */ resaN, /** @type {string} */ brut, /** @type {string} */ ded, /** @type {string} */ net, /** @type {string} */ owner, /** @type {string} */ retenus) =>
  `"111";"9";"1 rue Fictive";"${resaN}";"Prénomfictif";"Nomfictif";"Réservée";"1 mars 2025";"3 mars 2025";"2";"2 mars 2025";"${brut}";"${ded}";"${net}";"${owner}";"${retenus}";"EUR"`;
const csvAb = (/** @type {string[]} */ l, tete = TETE_AB) => [tete, ...l].join('\r\n') + '\r\n';
function entreeAbritel(/** @type {string} */ csv, bien = 'b1') {
  const { faits } = faitsAbritel({ octets: Buffer.from(csv), id: 'B1', nom: '2025 - Abritel Revenus .csv', modifie: '2026-01-01T00:00:00Z' });
  return { jeu: 'jeu:abritel:2025:' + '2'.repeat(64), lignes: faits.map(([cle, v]) => ({ fait: cle, bien, brut: v.champs.brut, frais: v.champs.deductions, paiement: v.champs.paiement, reservation: v.reference, date: v.date, mois: '2025-03' })), faits: Object.fromEntries(faits) };
}

const statut = (/** @type {any} */ j, /** @type {string} */ bien, /** @type {string} */ pl) => j.taxe_sejour.find((/** @type {any} */ x) => x.bien === bien && x.plateforme === pl);

test('lecteurs : colonnes de taxe gardées telles qu\'imprimées (vide = null), colonne absente = champ absent ; liste des colonnes de taxe lues', () => {
  const ai = faitsAirbnb({ octets: Buffer.from(csvAi([resa('HMA', 'Annonce Un', '100.00', '3.00', '97.00', '4.40')])), ...FA }).faits; // inventé
  assert.equal(ai[0][1].champs.taxes_reversees, 440);
  assert.equal(ai[0][1].champs.montant_ligne, 9700);
  assert.equal(ai[0][1].champs.colonnes_taxe, 'taxes_reversees');
  const vide = faitsAirbnb({ octets: Buffer.from(csvAi([resa('HMA', 'Annonce Un', '100.00', '3.00', '97.00', '')])), ...FA }).faits; // inventé
  assert.equal(vide[0][1].champs.taxes_reversees, null);
  const sans = faitsAirbnb({ octets: Buffer.from(csvAi([resa('HMA', 'Annonce Un', '100.00', '3.00', '97.00', '0').replace(/,0,2025$/, ',2025')], TETE_AI.replace(',Taxes reversées par Airbnb', ''))), ...FA }).faits; // inventé
  assert.equal(Object.hasOwn(sans[0][1].champs, 'taxes_reversees'), false);
  assert.equal(sans[0][1].champs.colonnes_taxe, '');
  const ab = faitsAbritel({ octets: Buffer.from(csvAb([ligneAb('HA-1', '200.00', '20.00', '180.00', '3.00', '0.00')])), id: 'B', nom: 'x.csv' }).faits; // inventé
  assert.deepEqual([ab[0][1].champs.lodging_tax_remits, ab[0][1].champs.impots_retenus, ab[0][1].champs.colonnes_taxe], [300, 0, 'impots_retenus,lodging_tax_remits']);
  const abSans = faitsAbritel({ octets: Buffer.from(csvAb([ligneAb('HA-1', '200.00', '20.00', '180.00', '', '').replace(';"";""', '')], TETE_AB.replace(';"Lodging Tax Owner Remits";"Impôts retenus"', ''))), id: 'B', nom: 'x.csv' }).faits; // inventé
  assert.equal(abSans[0][1].champs.colonnes_taxe, '');
  const abIll = faitsAbritel({ octets: Buffer.from(csvAb([ligneAb('HA-1', '200.00', '20.00', '180.00', '3,x', '0.00')])), id: 'B', nom: 'x.csv' }).faits; // inventé
  assert.deepEqual([abIll[0][1].champs.lodging_tax_remits, abIll[0][1].champs.taxe_illisible, abIll[0][1].champs.brut], [null, 'lodging_tax_remits', 20000]); // inventé
});

test('action 55 : chaque réservation imprime une taxe reversée par Airbnb et Revenus bruts − frais = Montant → « plateforme », 0 taxe dans le 706', () => {
  const ai = entreeAirbnb(csvAi([resa('HMA', 'Annonce Un', '100.00', '3.00', '97.00', '4.40'), resa('HMB', 'Annonce Un', '50.00', '1.50', '48.50', '2.20')])); // inventé
  const { jeu } = jeuTaxeTva(AN, { airbnb: ai }, CONFIG, MAINTENANT);
  const s = statut(jeu[1], 'b1', 'airbnb');
  assert.equal(s.statut, 'plateforme');
  assert.equal(s.taxe_plateforme, 660); // inventé
  assert.deepEqual([s.reservations, s.avec_taxe], [2, 2]);
  assert.equal(jeu[1].taxe_dans_706.length, 0);
  assert.equal(jeu[1].a_prouver_706.filter((/** @type {any} */ x) => !x.couple).length, 0);
  assert.ok(jeu[0].startsWith('jeu:taxe-tva:2025:'));
});

test('action 55 : taxe reversée par Airbnb mais Revenus bruts − frais ≠ Montant → rôle « plateforme » non vérifié : à prouver, 706 à prouver (jamais 0 deviné)', () => {
  const ai = entreeAirbnb(csvAi([resa('HMA', 'Annonce Un', '104.40', '3.00', '97.00', '4.40')])); // inventé
  const j = jeuTaxeTva(AN, { airbnb: ai }, CONFIG, MAINTENANT).jeu[1];
  assert.equal(statut(j, 'b1', 'airbnb').statut, 'a-prouver');
  assert.match(statut(j, 'b1', 'airbnb').raison, /ligne à ligne/);
  assert.equal(j.a_prouver_706.filter((/** @type {any} */ x) => !x.couple).length, 1);
  assert.match(j.a_prouver_706[0].raison, /Montant/);
});

test('action 55 : à prouver — faits sans colonnes de taxe (ancienne version du lecteur), export sans colonne, taxes à 0, une partie seulement, colonne ambiguë', () => {
  const ai = entreeAirbnb(csvAi([resa('HMA', 'Annonce Un', '100.00', '3.00', '97.00', '4.40')])); // inventé
  const ancien = { ...ai, faits: Object.fromEntries(Object.entries(ai.faits).map(([k, v]) => { const c = { ...v.champs }; delete c.colonnes_taxe; delete c.taxes_reversees; return [k.replace(/:[^:]+$/, ':airbnb-v1'), { ...v, champs: c }]; })) };
  ancien.lignes = ai.lignes.map((l) => ({ ...l, fait: l.fait.replace(/:[^:]+$/, ':airbnb-v1') }));
  assert.match(statut(jeuTaxeTva(AN, { airbnb: ancien }, CONFIG, MAINTENANT).jeu[1], 'b1', 'airbnb').raison, /version du lecteur/);
  const sans = entreeAirbnb(csvAi([resa('HMA', 'Annonce Un', '100.00', '3.00', '97.00', '0').replace(/,0,2025$/, ',2025')], TETE_AI.replace(',Taxes reversées par Airbnb', ''))); // inventé
  const s1 = statut(jeuTaxeTva(AN, { airbnb: sans }, CONFIG, MAINTENANT).jeu[1], 'b1', 'airbnb');
  assert.equal(s1.statut, 'a-prouver'); assert.match(s1.raison, /aucune colonne de taxe/);
  const zero = entreeAirbnb(csvAi([resa('HMA', 'Annonce Un', '100.00', '3.00', '97.00', '0.00')])); // inventé
  assert.match(statut(jeuTaxeTva(AN, { airbnb: zero }, CONFIG, MAINTENANT).jeu[1], 'b1', 'airbnb').raison, /à 0 ou vides/);
  const partie = entreeAirbnb(csvAi([resa('HMA', 'Annonce Un', '100.00', '3.00', '97.00', '4.40'), resa('HMB', 'Annonce Un', '50.00', '1.50', '48.50', '')])); // inventé
  const s2 = statut(jeuTaxeTva(AN, { airbnb: partie }, CONFIG, MAINTENANT).jeu[1], 'b1', 'airbnb');
  assert.equal(s2.statut, 'a-prouver'); assert.match(s2.raison, /1\/2/);
  const amb = entreeAirbnb(csvAi([resa('HMA', 'Annonce Un', '100.00', '3.00', '97.00', '4.40')], TETE_AI.replace('Taxes reversées par Airbnb', 'Taxes de séjour'))); // inventé
  const j3 = jeuTaxeTva(AN, { airbnb: amb }, CONFIG, MAINTENANT).jeu[1];
  assert.match(statut(j3, 'b1', 'airbnb').raison, /rôle de la colonne non défini par une pièce de la plateforme/);
  assert.equal(j3.a_prouver_706.filter((/** @type {any} */ x) => !x.couple).length, 1);
  for (const s of j3.taxe_sejour) assert.ok(['plateforme', 'utilisateur', 'a-prouver'].includes(s.statut));
  assert.ok(!JSON.stringify(j3).includes('probable'));
});

test('action 55 : rôle défini par une pièce (config inventée) : taxe à reverser par l\'utilisateur dans le brut → écart bloquant « taxe dans le 706 » ; reversement en banque égal → « utilisateur »', () => {
  const ab = entreeAbritel(csvAb([ligneAb('HA-1', '200.00', '20.00', '180.00', '3.00', '0.00')])); // inventé
  const j = jeuTaxeTva(AN, { abritel: ab }, CONFIG_PIECES, MAINTENANT).jeu[1];
  const s = statut(j, 'b1', 'abritel');
  assert.equal(s.statut, 'a-prouver'); assert.match(s.raison, /reversement en banque/);
  assert.equal(s.taxe_utilisateur, 300); // inventé
  assert.deepEqual(j.taxe_dans_706.map((/** @type {any} */ x) => [x.bien, x.plateforme, x.montant]), [['b1', 'abritel', 300]]); // inventé
  const classement = { jeu: 'jeu:classement:2025:' + '3'.repeat(64), lignes: [{ id: 'L1', regle: 'taxe-sejour-commune', bien: 'b1', montant: -300, pcg: '637800', type: 'lmnp' }] }; // inventé
  const j2 = jeuTaxeTva(AN, { abritel: ab, classement }, CONFIG_PIECES, MAINTENANT).jeu[1];
  assert.equal(statut(j2, 'b1', 'abritel').statut, 'utilisateur');
  assert.equal(statut(j2, 'b1', 'abritel').reversements, 300); // inventé
  const autre = { ...classement, lignes: [{ ...classement.lignes[0], montant: -299 }] }; // inventé
  assert.equal(statut(jeuTaxeTva(AN, { abritel: ab, classement: autre }, CONFIG_PIECES, MAINTENANT).jeu[1], 'b1', 'abritel').statut, 'a-prouver');
  const ret = entreeAbritel(csvAb([ligneAb('HA-1', '200.00', '20.00', '180.00', '0.00', '3.00')])); // inventé
  const j3 = jeuTaxeTva(AN, { abritel: ret }, CONFIG_PIECES, MAINTENANT).jeu[1];
  assert.equal(statut(j3, 'b1', 'abritel').statut, 'plateforme');
  assert.equal(j3.a_prouver_706.filter((/** @type {any} */ x) => !x.couple).length, 1, 'impôts retenus : présence dans le brut non lue');
});

test('action 55 : test bloquant « 0 taxe de séjour dans le 706 » : ligne classée au 706 par une règle de reversement = écart', () => {
  const classement = { jeu: 'jeu:classement:2025:' + '3'.repeat(64), lignes: [{ id: 'L1', regle: 'taxe-sejour-commune', bien: 'b1', montant: 300, pcg: '706300', type: 'lmnp' }] }; // inventé
  const j = jeuTaxeTva(AN, { classement }, CONFIG, MAINTENANT).jeu[1];
  assert.equal(j.taxe_dans_706.length, 1); assert.match(j.taxe_dans_706[0].raison, /706/);
  // règles de classement de la config : aucune vers un 706 avec un motif de taxe de séjour
  assert.deepEqual(regles706({ regles: [{ id: 'x', libelle: 'mairie taxe de sejour', categorie: { type: 'lmnp', compte: '706300' } }] }, TAXE).map((r) => r.id), ['x']);
  assert.deepEqual(regles706({ regles: [{ id: 'y', libelle: 'loyer', categorie: { type: 'lmnp', compte: '706300' } }, { id: 'taxe-sejour-commune', libelle: 'commune', categorie: { type: 'lmnp', compte: '706100' } }] }, TAXE).map((r) => r.id), ['taxe-sejour-commune']);
});

test('action 55 : factures sans étiquette de taxe, bien sans facture, plateforme « manque », jeu absent = à prouver avec la raison ; bien sans plateforme listé à part', () => {
  const factures = {
    'booking-x': { jeu: 'jeu:booking-x:2025:' + '4'.repeat(64), lignes: [{ bien: 'b1', montants: { ventes: 1000, commission: 150 } }] }, // inventé
    'concierge-b2': { jeu: 'jeu:concierge-b2:2025:' + '5'.repeat(64), lignes: [] }
  };
  const j = jeuTaxeTva(AN, { factures }, CONFIG, MAINTENANT).jeu[1];
  assert.match(statut(j, 'b1', 'booking').raison, /commission, ventes/);
  assert.match(statut(j, 'b2', 'conciergerie').raison, /aucune facture/);
  assert.match(statut(j, 'b2', 'autres plateformes').raison, /aucune source/);
  assert.match(statut(j, 'b2', 'airbnb').raison, /jeu « airbnb » absent/);
  assert.deepEqual(j.taxe_sejour.map((/** @type {any} */ x) => `${x.bien}×${x.plateforme}`).sort(), ['b1×abritel', 'b1×airbnb', 'b1×booking', 'b2×airbnb', 'b2×autres plateformes', 'b2×conciergerie']);
  assert.deepEqual(j.sans_plateforme, ['b3']);
  for (const s of j.taxe_sejour) if (s.statut === 'a-prouver') assert.ok(s.raison && s.raison.length > 10);
});

test('action 56 : statut TVA : assujetti seulement si 3 prestations sur 4 ont une pièce ; sinon exonéré par la règle ; statut écrit ≠ preuves = erreur', () => {
  const p = (/** @type {string} */ x) => ({ piece: `Biens/x/${x}.pdf` });
  assert.equal(statutTva({ statut: 'assujetti', prestations: { nettoyage: p('a'), linge: p('b'), reception: p('c') }, source: 's' }, TVA).statut, 'assujetti');
  assert.equal(statutTva({ statut: 'exonere', prestations: { nettoyage: p('a'), linge: p('b') }, source: 's', motif: 'm' }, TVA).statut, 'exonere');
  assert.equal(statutTva({ statut: 'exonere', prestations: { nettoyage: p('a'), linge: { piece: '' }, reception: {} }, source: 's', motif: 'm' }, TVA).prouvees, 1);
  assert.throws(() => statutTva({ statut: 'assujetti', prestations: { nettoyage: p('a'), linge: p('b') }, source: 's' }, TVA), /assujetti/);
  assert.throws(() => statutTva({ statut: 'exonere', prestations: { nettoyage: p('a'), linge: p('b'), petit_dejeuner: p('c') }, source: 's', motif: 'm' }, TVA), /exonere/);
  assert.throws(() => statutTva({ statut: 'exonere', prestations: {} }, TVA), /source/);
  assert.throws(() => statutTva({ statut: 'exonere', prestations: { sauna: p('a') }, source: 's' }, TVA), /prestation inconnue/);
});

test('action 56 : test bloquant « 0 compte 445 en LMNP sauf bien assujetti prouvé »', () => {
  const tva = { ...TVA, biens: { ...TVA.biens, b2: { statut: 'assujetti', prestations: { nettoyage: { piece: 'a.pdf' }, linge: { piece: 'b.pdf' }, reception: { piece: 'c.pdf' } }, source: 's' } } };
  const lignes = [{ id: 'L1', pcg: '445660', bien: 'b1', montant: -100 }, { id: 'L2', pcg: '445660', bien: 'b2', montant: -100 }, { id: 'L3', pcg: '445710', bien: null, montant: 100 }, { id: 'L4', pcg: '606300', bien: 'b1', montant: -100 }]; // inventé
  assert.deepEqual(controle445(lignes, tva).map((x) => x.id), ['L1', 'L3']);
  const j = jeuTaxeTva(AN, { classement: { jeu: 'jeu:classement:2025:' + '3'.repeat(64), lignes } }, CONFIG, MAINTENANT).jeu[1];
  assert.deepEqual(j.comptes_445.map((/** @type {any} */ x) => x.id), ['L1', 'L2', 'L3'], 'config : b2 exonéré');
  assert.deepEqual(j.tva.map((/** @type {any} */ x) => [x.bien, x.statut]), [['b1', 'exonere'], ['b2', 'exonere']]);
});

test('vraie config : chaque bien LMNP a un statut TVA écrit avec sa source, cohérent avec ses pièces ; règle citée (article + URL) ; aucune règle de classement 445 ni taxe de séjour au 706', () => {
  const lmnp = json('config/lmnp.json'), cfg = json('config/taxe-tva.json'), cl = json('config/classement.json');
  const biens = lmnp.biens.filter((/** @type {any} */ b) => b.type === 'bien').map((/** @type {any} */ b) => b.id);
  assert.deepEqual(Object.keys(cfg.tva.biens).sort(), [...biens].sort());
  for (const id of biens) { const r = statutTva(cfg.tva.biens[id], cfg.tva); assert.ok(['exonere', 'assujetti', 'a-prouver'].includes(r.statut), id); }
  assert.match(cfg.tva.texte, /261 D 4°/);
  assert.match(cfg.tva.legifrance, /^https:\/\/www\.legifrance\.gouv\.fr\//);
  assert.match(cfg.tva.bofip, /^https:\/\/bofip\.impots\.gouv\.fr\/.*BOI-TVA-CHAMP-10-10-50-20/);
  const regles445 = cl.regles.filter((/** @type {any} */ r) => /^445/.test(String(r.categorie && r.categorie.compte)));
  for (const r of regles445) assert.equal(statutTva(cfg.tva.biens[r.categorie.bien] || { statut: 'a-prouver', prestations: {}, source: 'x', raison: 'x' }, cfg.tva).statut, 'assujetti', r.id);
  assert.deepEqual(regles706(cl, cfg.taxeSejour), [], 'règle de classement qui met une taxe de séjour au 706');
  assert.ok(!JSON.stringify(cfg).toLowerCase().includes('probable'));
  // chaque bien × plateforme de la config a un statut (aucun oublié), même sans aucun jeu en base
  const j = jeuTaxeTva(AN, {}, configTaxeTva(), MAINTENANT).jeu[1];
  const attendus = lmnp.biens.filter((/** @type {any} */ b) => b.nuits).length;
  assert.equal(new Set(j.taxe_sejour.map((/** @type {any} */ x) => x.bien)).size, attendus);
  for (const s of j.taxe_sejour) { assert.equal(s.statut, 'a-prouver'); assert.ok(s.raison.length > 10); }
});

test('rangerTaxeTva : lit les jeux actifs (airbnb, abritel, factures, classement, fec), range le jeu « taxe-tva » ; 2e passage = rien écrit', async () => {
  const faits = creerFaits(stockageMemoire());
  const ai = entreeAirbnb(csvAi([resa('HMA', 'Annonce Un', '100.00', '3.00', '97.00', '4.40')])); // inventé
  const [, , sha, , version] = Object.keys(ai.faits)[0].split(':'); // document entier relu en base (séjours à cheval)
  const jeuAi = { lignes: ai.lignes, regle: 'inventé', docs: [{ doc: `doc:${sha}:${version}`, nom: '2026-12-16 - export.csv' }], config: { annonces: { b1: '^Annonce Un' }, date_export: '^(\\d{4}-\\d\\d-\\d\\d)' } };
  const kAi = cleJeu('airbnb', AN, jeuAi);
  await faits.ajouter([...Object.entries(ai.faits).map(([k, v]) => /** @type {[string, any]} */ ([k, v])), [kAi, jeuAi], [cleFin('airbnb', AN, new Date('2026-12-20T00:00:00Z')), { jeu: kAi }]]);
  const d = { faits, config: /** @type {any} */ ({ ...CONFIG, lecture: { devise: 'EUR', typesAirbnb: { 'Réservation': { frais: true } } } }), maintenant: MAINTENANT };
  const r1 = await rangerTaxeTva(AN, d);
  assert.equal(r1.ok, true); assert.equal(r1.deja, false);
  assert.equal(r1.plateforme, 1); assert.equal(r1.dans706, 0); assert.equal(r1.comptes445, 0);
  const actif = await faits.jeuActif('taxe-tva', AN);
  assert.equal(statut(actif.valeur, 'b1', 'airbnb').statut, 'plateforme');
  assert.equal(actif.valeur.version_code, VERSION_TAXE_TVA);
  const r2 = await rangerTaxeTva(AN, d);
  assert.equal(r2.deja, true); assert.equal(r2.ecrites, 0);
  await assert.rejects(() => rangerTaxeTva(0, d), /année/);
  // document de l'export introuvable en base : jamais « plateforme »
  const perdu = { ...jeuAi, docs: [] }, kP = cleJeu('airbnb', AN, perdu), quand = new Date('2026-12-21T00:00:00Z');
  await faits.ajouter([[kP, perdu], [cleFin('airbnb', AN, quand), { jeu: kP }]]);
  await rangerTaxeTva(AN, { ...d, maintenant: new Date(MAINTENANT.getTime() + 6e4) });
  assert.match(statut((await faits.jeuActif('taxe-tva', AN)).valeur, 'b1', 'airbnb').raison, /introuvable en base/);
});

test('journal du robot « Classement » : comptes seulement ; 706, 445 ou bien sans statut TVA = ÉCART bloquant ; à prouver seul = non bloquant', () => {
  const sc = (/** @type {string} */ x) => x.replace(/\d/g, '#');
  const ok = { ok: true, couples: 6, plateforme: 1, utilisateur: 0, aProuver: 5, dans706: 0, aProuver706: 1, tvaBiens: 5, tvaAssujettis: 0, tvaManquants: 0, comptes445: 0, fec445: 0 };
  assert.equal(messageTaxeTva(ok, sc).ecart, false);
  assert.equal(messageTaxeTva({ ...ok, dans706: 1 }, sc).ecart, true);
  assert.equal(messageTaxeTva({ ...ok, comptes445: 2 }, sc).ecart, true);
  assert.equal(messageTaxeTva({ ...ok, tvaManquants: 1 }, sc).ecart, true);
  assert.equal(messageTaxeTva({ ok: false, erreur: 'boum 12,50' }, sc).ecart, true); // inventé
  assert.ok(!messageTaxeTva({ ok: false, erreur: 'boum 12,50' }, sc).texte.includes('12')); // inventé
  assert.equal(messageTaxeTva({ ok: true, deja: true, ecrites: 0 }, sc).ecart, false);
});
