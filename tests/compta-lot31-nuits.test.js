// Lot 31 (21/12/2026, plan v3 jugé « pro » + ajouts M1 à M5) : nuits louées par bien et par mois, depuis la BASE (faits des
// jeux « abritel » et « airbnb », aucun CSV relu). Tests écrits AVANT le code. Règle de comptage importée de
// api/_lmnp_nuits.js › compterBien (jamais recopiée) ; couverture de chaque plateforme MESURÉE dans les faits (moisCouvert
// étendu : branche « abritel », marge Airbnb mesurée, jamais 2 jours par défaut) ; propriété ou annonce → bien = config/
// intermediaires.json ; plateformes de chaque bien = config/lmnp.json › biens[].nuits. Données inventées (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { faitsAbritel } from '../compta/faits/abritel.js';
import { faitsAirbnb } from '../compta/faits/airbnb.js';
import { jeuNuits, sejoursAbritelFaits, sejoursAirbnbFaits, VERSION_NUITS } from '../compta/faits/nuits.js';
import { moisCouvert, compterBien } from '../api/_lmnp_nuits.js';
import { rangerNuits, lignesNuits } from '../api/_compta_faits_nuits.js';
import { memeBien } from '../api/_meme_bien.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { chercherBase } from '../api/_compta_base.js';

const lire = (/** @type {string} */ p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const AN = 2031;
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const longue = (/** @type {string} */ iso) => { const [a, m, j] = iso.split('-'); return `${Number(j)} ${MOIS[Number(m) - 1]} ${a}`; };

// ---------- Abritel : export « Revenus » fictif ----------
const TETE_AB = '"N° de propriété";"N° du logement";"Adresse";"N° de réservation";"Traveler First Name";"Traveler Last Name";"Statut de réservation";"Arrivée";"Départ";"Nuitées";"Date de paiement";"Montant brut de la réservation";"Déductions";"Montant du paiement";"Lodging Tax Owner Remits";"Impôts retenus";"Devise de paiement"';
/** @param {{ prop?: string, resa: string, statut?: string, arr: string, dep: string, nuits?: string, paye: string|null, net?: string }} x */
const lAb = (x) => `"${x.prop || '900001'}";"1";"1 rue Fictive";"${x.resa}";"Prénomfictif";"Nomfictif";"${x.statut || 'Réservée'}";"${longue(x.arr)}";"${longue(x.dep)}";"${x.nuits ?? ''}";"${x.paye ? longue(x.paye) : ''}";"${x.net || '100.00'}";"0.00";"${x.net || '100.00'}";"0.00";"0.00";"EUR"`;
const csvAb = (/** @type {string[]} */ lignes) => [TETE_AB, ...lignes].join('\r\n') + '\r\n';
const exportAb = (/** @type {string[]} */ lignes, id = 'AB1', modifie = '2032-01-20T10:00:00Z') => { const r = faitsAbritel({ octets: Buffer.from(csvAb(lignes)), nom: `${AN} - Abritel Revenus .csv`, id, modifie }); return { doc: r.doc[0], id, modifie, faits: r.faits }; };
const SOURCE_AB = { id: 'abritel', annee: 'paiement', devise: 'EUR', proprietes: { 900001: 'bien-a', 900002: 'bien-b' }, nuits: { statuts: { 'Réservée': 'ok', 'Annulée': 'annulee' }, ecart_annees_avant: 1 } };
const COMP_OK = { 'brut:bien-a': { export: 1, fec: 1, ecart: 0 }, 'frais:bien-a': { export: 0, fec: 0, ecart: 0 } };

// ---------- Airbnb : export « Montant payé » fictif ----------
const TETE_AI = 'Date,Arrivée au plus tard le,Type,Code de confirmation,Statut de la réservation,Date de réservation,Date de début,Date de fin,Nuits,Voyageur,Numéro à contacter,Adultes,Enfants,Bébés,Logement,Détails,Code de référence,Devise,Montant,Versé,Frais de service,Frais de Versement sur carte bancaire,Frais de ménage,Frais pour les animaux,Revenus bruts,Taxes reversées par Airbnb,Année des revenus';
const us = (/** @type {string} */ iso) => { const [a, m, j] = iso.split('-'); return `${m}/${j}/${a}`; };
const lAi = (/** @type {string} */ date, /** @type {string} */ code, /** @type {string} */ deb, /** @type {string} */ fin, nuits = '2', statut = 'Ancien voyageur', type = 'Réservation', logement = 'Studio Fictif Centre') =>
  `${us(date)},,${type},${code},${statut},01/01/${AN},${us(deb)},${us(fin)},${nuits},Prénomfictif Nomfictif,+33 6 00 00 00 00,2,0,0,${logement},,,EUR,100.00,,"${type === 'Réservation' ? '10.00' : ''}",,10.00,,100.00,1.00,${AN}`;
const exportAi = (/** @type {string[]} */ lignes, nom = 'Airbnb - Montant payé - toutes dates (export 2032-01-15).csv') => { const r = faitsAirbnb({ octets: Buffer.from([TETE_AI, ...lignes].join('\r\n') + '\r\n'), nom, id: 'AI1', modifie: '2032-01-15T10:00:00Z' }); return { doc: r.doc[0], nom, faits: r.faits }; };
const SOURCE_AI = { id: 'airbnb', annee: 'fin', devise: 'EUR', date_export: String.raw`\(export (\d{4}-\d\d-\d\d)\)`, annonces: { 'bien-a': 'Studio Fictif' },
  types: { 'Réservation': { frais: true }, 'Régularisation de la résolution': { frais: false }, 'Versement de résolution': { frais: false } },
  nuits: { statuts: { 'Ancien voyageur': 'ok', 'Séjour en cours': 'ok', 'Confirmée': 'ok', 'À venir': 'ok' }, sejour: ['Réservation'] } };

const BIEN_A = { id: 'biena', nom: 'Bien A', nuits: { abritel: true } };
const BIEN_AI = { id: 'biena', nom: 'Bien A', nuits: { abritel: true, airbnb: ['Studio Fictif Centre'] } };
const cfg = (/** @type {any} */ o = {}) => ({ biens: [BIEN_A], abritel: SOURCE_AB, airbnb: SOURCE_AI, autres: [], ...o });
const T0 = new Date('2032-02-01T00:00:00Z');
/** @param {{ ab?: any[], ai?: any, comparaison?: any, config?: any }} o */
const calcul = (o) => jeuNuits(AN, { abritel: { jeux: ['jeu:abritel:2031:x'], comparaison: o.comparaison ?? COMP_OK, exports: o.ab || [] }, airbnb: { jeu: 'jeu:airbnb:2031:y', export: o.ai ?? null } }, o.config || cfg(), T0).jeu[1];
const bienDe = (/** @type {any} */ c, id = 'biena') => c.biens.find((/** @type {any} */ b) => b.bien === id);

// Lignes Abritel de base : paiement 1 jour après l'arrivée ; une ligne de 2030 (export de l'an d'avant lu) ; un paiement tardif de 2032
const BASE_AB = [
  lAb({ resa: 'HA-P', arr: '2030-12-10', dep: '2030-12-12', nuits: '2', paye: '2030-12-11' }),
  lAb({ resa: 'HA-1', arr: '2031-03-03', dep: '2031-03-06', nuits: '3', paye: '2031-03-04' }),
  lAb({ resa: 'HA-Z', arr: '2032-01-10', dep: '2032-01-12', nuits: '2', paye: '2032-01-11' })
];

test('lot 31 : config — statuts en liste fermée, plateformes du bien lues dans config/lmnp.json, abritel: true sur les biens reliés, version du jeu', () => {
  const inter = JSON.parse(lire('config/intermediaires.json')), lmnp = JSON.parse(lire('config/lmnp.json'));
  const ab = inter.sources.find((/** @type {any} */ s) => s.id === 'abritel'), ai = inter.sources.find((/** @type {any} */ s) => s.id === 'airbnb');
  for (const s of [ab, ai]) {
    assert.ok(s.nuits && s.nuits.statuts && Object.keys(s.nuits.statuts).length, `${s.id} : statuts absents`);
    for (const v of Object.values(s.nuits.statuts)) assert.ok(['ok', 'annulee'].includes(String(v)));
  }
  assert.deepEqual(ai.nuits.sejour.filter((/** @type {string} */ t) => !Object.hasOwn(ai.types, t)), [], 'types séjour pris dans la liste fermée des types');
  const relies = Object.values(ab.proprietes);
  for (const b of lmnp.biens.filter((/** @type {any} */ x) => x.nuits)) assert.equal(!!b.nuits.abritel, relies.some((x) => memeBien(x, b.id)), `${b.id} : abritel: true seulement si intermediaires.json le relie`);
  assert.equal(lmnp.biens.find((/** @type {any} */ b) => b.id === 'saintmaurice').nuits.abritel, true);
  assert.ok(Array.isArray(lmnp.nuits.faits.autres) && lmnp.nuits.faits.autres.length, 'contrats et location perso : aFournir écrit en config');
  assert.equal(JSON.parse(lire('config/lecteurs.json')).nuits, VERSION_NUITS);
  assert.ok(memeBien('saint-maurice', 'saintmaurice') && memeBien('Saint Maurice', 'saint-maurice') && !memeBien(null, 'x') && !memeBien('arles', 'courbevoie'));
});

test('lot 31 : moisCouvert étendu — branche « abritel » (écart mesuré, début prouvé) ; marge Airbnb 0 respectée (jamais 2 par défaut)', () => {
  const s = { type: 'abritel', ecart: 1, paiementMax: '2031-04-02', moisDebut: 2 };
  assert.equal(moisCouvert(s, AN, 3), true, 'séjours de mars payés au plus tard le 01/04 ; paiement lu le 02/04');
  assert.equal(moisCouvert({ ...s, paiementMax: '2031-04-01' }, AN, 3), false, 'paiement le jour même de la borne : pas prouvé');
  assert.equal(moisCouvert(s, AN, 4), false);
  assert.equal(moisCouvert(s, AN, 1), false, 'janvier avant le début prouvé');
  assert.equal(moisCouvert({ ...s, ecart: null }, AN, 3), false, 'écart non mesuré : jamais couvert');
  assert.equal(moisCouvert({ ...s, erreur: true }, AN, 3), false);
  assert.equal(moisCouvert({ ...s, ecart: -3 }, AN, 3), true, 'paiement avant l\'arrivée : borne = fin du mois');
  assert.equal(moisCouvert({ type: 'airbnb', exportLe: '2031-04-01', marge: 1 }, AN, 3), true, 'marge mesurée 1 jour');
  assert.equal(moisCouvert({ type: 'airbnb', exportLe: '2031-04-01', marge: 0 }, AN, 3), true, 'marge 0 mesurée respectée');
  assert.equal(moisCouvert({ type: 'sans-fait' }, AN, 3), false, 'plateforme sans fait : jamais couverte');
  // compterBien étendu : aFournir peut dépendre du mois (texte écrit, jamais vide)
  const r = compterBien({ sejours: [], sources: [{ type: 'sans-fait', nom: 'x', aFournir: (/** @type {number} */ m) => `pièce du mois ${m}` }] }, AN);
  assert.equal(r.mois[2].aFournir[0], 'pièce du mois 3');
});

test('lot 31 : Abritel — un séjour par réservation (lignes de paiement et de remboursement regroupées), statut lu, annulée = 0', () => {
  const e = exportAb([...BASE_AB,
    lAb({ resa: 'HA-1', arr: '2031-03-03', dep: '2031-03-06', nuits: '3', paye: '2031-03-20', net: '-30.00' }), // remboursement partiel : même séjour
    lAb({ resa: 'HA-2', statut: 'Annulée', arr: '2031-05-01', dep: '2031-05-04', nuits: '0', paye: '2031-05-02' }),
    lAb({ resa: 'HA-3', statut: 'Bloquée', arr: '2031-06-01', dep: '2031-06-03', nuits: '2', paye: '2031-06-02' })]);
  const c = calcul({ ab: [e] });
  const b = bienDe(c);
  assert.equal(b.mois[2].nuits, 3, 'HA-1 compté une fois');
  assert.equal(b.mois[4].nuits, 0, 'annulée : 0 nuit');
  assert.equal(b.mois[5].nuits, 0); assert.equal(b.mois[5].aVerifier, 2, 'statut hors de la liste fermée : à vérifier, jamais compté');
  assert.ok(b.alertes.some((/** @type {any} */ a) => a.code === 'statut_inconnu'));
  assert.equal(b.total, 3);
});

test('lot 31 : Abritel — dates divergentes ou statuts différents d\'une ligne à l\'autre = douteux (M5) ; propriété inconnue = à prouver', () => {
  const e = exportAb([...BASE_AB,
    lAb({ resa: 'HA-4', arr: '2031-07-01', dep: '2031-07-04', nuits: '3', paye: '2031-07-02' }), lAb({ resa: 'HA-4', arr: '2031-07-01', dep: '2031-07-05', nuits: '4', paye: '2031-07-10', net: '20.00' }),
    lAb({ resa: 'HA-5', arr: '2031-08-01', dep: '2031-08-03', nuits: '2', paye: '2031-08-02' }), lAb({ resa: 'HA-5', statut: 'Annulée', arr: '2031-08-01', dep: '2031-08-03', nuits: '2', paye: '2031-08-09', net: '-100.00' }),
    lAb({ prop: '999999', resa: 'HA-6', arr: '2031-09-01', dep: '2031-09-03', nuits: '2', paye: '2031-09-02' })]);
  const c = calcul({ ab: [e] }), b = bienDe(c);
  assert.equal(b.mois[6].nuits, 0); assert.equal(b.mois[6].aVerifier, 4, 'toutes les nuits des deux versions à vérifier');
  assert.equal(b.mois[7].nuits, 0); assert.equal(b.mois[7].aVerifier, 2, 'Réservée puis Annulée : douteux');
  assert.ok(c.a_prouver.some((/** @type {any} */ x) => /propriété inconnue/.test(x.raison)));
  assert.ok(b.aVerifier.some((/** @type {string} */ x) => /propriété inconnue/.test(x)), 'propriété inconnue : à vérifier sur chaque bien Abritel');
  assert.ok(b.mois.every((/** @type {any} */ m) => m.etat !== 'ok'));
});

test('lot 31 : nuits à cheval sur deux années ; plus de 30 nuits = moyenne durée hors du compteur', () => {
  const e = exportAb([...BASE_AB, lAb({ resa: 'HA-7', arr: '2031-12-30', dep: '2032-01-02', nuits: '3', paye: '2031-12-31' }),
    lAb({ resa: 'HA-8', arr: '2031-04-01', dep: '2031-05-11', nuits: '40', paye: '2031-04-02' })]);
  const c = calcul({ ab: [e] }), b = bienDe(c);
  assert.equal(b.mois[11].nuits, 2, '30 et 31 décembre');
  assert.equal(b.mois[3].nuits, 0); assert.equal(b.mois[3].nuitsMoyenneDuree, 30); assert.equal(b.mois[4].nuitsMoyenneDuree, 10);
  const c2 = jeuNuits(AN + 1, { abritel: { jeux: ['jeu:abritel:2032:x'], comparaison: { 'brut:bien-a': { export: 1, fec: 1, ecart: 0 } }, exports: [e] }, airbnb: { jeu: null, export: null } }, cfg(), T0).jeu[1];
  assert.equal(bienDe(c2).mois[0].nuits, 1 + 2, '1er janvier 2032 (HA-7) + HA-Z');
});

test('lot 31 : couverture Abritel MESURÉE — la ligne négative n\'élargit pas l\'écart ; décembre incomplet sans l\'export suivant', () => {
  const sans = exportAb(BASE_AB.slice(0, 2).concat([lAb({ resa: 'HA-9', arr: '2031-10-01', dep: '2031-10-03', nuits: '2', paye: '2031-10-02' }),
    lAb({ resa: 'HA-9', arr: '2031-10-01', dep: '2031-10-03', nuits: '2', paye: '2031-12-25', net: '-10.00' })]));
  const r = sejoursAbritelFaits(AN, [sans], SOURCE_AB);
  assert.equal(r.couverture.ecart, 1, 'écart arrivée → paiement mesuré sur les lignes positives seulement (le remboursement à +85 jours ignoré)');
  assert.equal(r.couverture.paiementMax, '2031-10-02', 'dernier paiement positif lu');
  const b = bienDe(calcul({ ab: [sans] }));
  assert.equal(b.mois[8].incomplet, false, 'septembre : paiement lu après le 01/10');
  assert.equal(b.mois[9].incomplet, true); assert.equal(b.mois[11].incomplet, true, 'décembre : aucun paiement de l\'année suivante');
  assert.ok(b.mois[11].aFournir.some((/** @type {string} */ x) => /Abritel/.test(x) && /après le 01\/01\/2032/.test(x)));
  const avec = bienDe(calcul({ ab: [exportAb(BASE_AB)] }));
  assert.equal(avec.mois[11].incomplet, false, 'export de l\'année suivante lu (paiement du 11/01/2032)');
});

test('lot 31 : début de l\'année — export de l\'an d\'avant absent = janvier incomplet ; écart FEC non nul = mois avant le 1er paiement incomplets (M3)', () => {
  const sansPrec = exportAb(BASE_AB.slice(1));
  let b = bienDe(calcul({ ab: [sansPrec] }));
  assert.equal(b.mois[0].incomplet, true); assert.ok(b.mois[0].aFournir.some((/** @type {string} */ x) => /année précédente/.test(x)));
  assert.equal(b.mois[1].incomplet, false, 'février : début prouvé par les totaux égaux au FEC');
  b = bienDe(calcul({ ab: [exportAb(BASE_AB)] }));
  assert.equal(b.mois[0].incomplet, false, 'export de l\'an d\'avant lu : janvier couvert');
  b = bienDe(calcul({ ab: [exportAb(BASE_AB)], comparaison: { 'brut:bien-a': { export: 2, fec: 1, ecart: 1 } } }));
  assert.deepEqual(b.mois.slice(0, 3).map((/** @type {any} */ m) => m.incomplet), [true, true, false], 'début non prouvé : janvier et février (avant le 1er paiement de mars) incomplets');
  b = bienDe(calcul({ ab: [exportAb(BASE_AB)], comparaison: {} }));
  assert.equal(b.mois[1].incomplet, true, 'aucun total comparé au FEC : début non prouvé');
});

test('lot 31 : Airbnb — types non séjour exclus avant le regroupement, type inconnu à prouver, marge mesurée, date de l\'export lue dans le nom', () => {
  const e = exportAi([lAi('2031-03-04', 'HM1', '2031-03-03', '2031-03-05'), lAi('2031-03-20', 'HM1', '2031-03-03', '2031-03-05', '2', 'Ancien voyageur', 'Régularisation de la résolution'),
    lAi('2031-06-02', 'HM2', '2031-06-01', '2031-06-03', '2', 'Annulée'), lAi('2031-07-02', 'HM3', '2031-07-01', '2031-07-03', '2', 'Ancien voyageur', 'Type Nouveau')]);
  const r = sejoursAirbnbFaits(AN, e, SOURCE_AI);
  assert.equal(r.exportLe, '2032-01-15'); assert.equal(r.marge, 2, 'écart arrivée → date de la ligne le plus grand (1 jour) + 1, mesuré');
  assert.deepEqual(r.sejours.filter((/** @type {any} */ s) => s.code === 'HM1').length, 1, 'la régularisation n\'est pas un séjour');
  assert.ok(r.aProuver.some((/** @type {any} */ x) => /type de ligne inconnu/.test(x.raison)));
  const AVEC_AI = cfg({ biens: [BIEN_AI] });
  const b = bienDe(calcul({ ab: [exportAb(BASE_AB)], ai: e, config: AVEC_AI }));
  assert.equal(b.mois[2].nuits, 3 + 2, 'mars : Abritel 3 + Airbnb 2');
  assert.equal(b.mois[5].aVerifier, 2, 'statut Airbnb hors de la liste fermée (« Annulée » non lue sur un vrai export) : à vérifier');
  const sansDate = sejoursAirbnbFaits(AN, exportAi([lAi('2031-03-04', 'HM1', '2031-03-03', '2031-03-05')], 'Airbnb - Montant payé.csv'), SOURCE_AI);
  assert.equal(sansDate.exportLe, null);
  const bs = bienDe(calcul({ ab: [exportAb(BASE_AB)], ai: exportAi([lAi('2031-03-04', 'HM1', '2031-03-03', '2031-03-05')], 'Airbnb - Montant payé.csv'), config: AVEC_AI }));
  assert.ok(bs.mois.every((/** @type {any} */ m) => m.incomplet), 'date d\'export illisible : aucun mois couvert');
});

test('lot 31 : marge Airbnb non mesurable = à prouver (jamais 2 jours par défaut) ; Airbnb absent de la base = incomplet', () => {
  const e = exportAi([`,,Réservation,HM9,Ancien voyageur,01/01/${AN},03/03/${AN},03/05/${AN},2,X Y,+33,2,0,0,Studio Fictif Centre,,,EUR,100.00,,"10.00",,10.00,,100.00,1.00,${AN}`]);
  const r = sejoursAirbnbFaits(AN, e, SOURCE_AI);
  assert.equal(r.marge, null, 'aucune ligne datée : marge non mesurable');
  const b = bienDe(calcul({ ab: [exportAb(BASE_AB)], ai: e, config: cfg({ biens: [BIEN_AI] }) }));
  assert.ok(b.mois.every((/** @type {any} */ m) => m.incomplet)); assert.ok(b.aFournir.some((/** @type {string} */ x) => /marge.*non mesurable/.test(x)));
  const b2 = bienDe(calcul({ ab: [exportAb(BASE_AB)], ai: null, config: cfg({ biens: [BIEN_AI] }) }));
  assert.ok(b2.mois.every((/** @type {any} */ m) => m.incomplet)); assert.ok(b2.aFournir.some((/** @type {string} */ x) => /Airbnb/.test(x)));
});

test('lot 31 : plateformes du bien (config/lmnp.json) — Booking, conciergerie, « manque » sans fait = incomplet avec aFournir ; contrats écrits en config', () => {
  const biens = [{ id: 'biena', nom: 'Bien A', nuits: { abritel: true, booking: ['111'], conciergerie: ['Annonce X'], manque: ['autre plateforme'] } }];
  const c = calcul({ ab: [exportAb(BASE_AB)], config: cfg({ biens, autres: ['contrats de location : aucune pièce rangée'] }) });
  const b = bienDe(c);
  assert.ok(b.mois.every((/** @type {any} */ m) => m.incomplet));
  for (const mot of [/Booking/, /conciergerie/, /autre plateforme/, /contrats/]) assert.ok(b.aFournir.some((/** @type {string} */ x) => mot.test(x)), String(mot));
  assert.deepEqual(b.plateformes, ['abritel', 'booking', 'conciergerie', 'autre plateforme']);
  // aucune plateforme Airbnb listée pour ce bien : aucune source Airbnb, mais une annonce Airbnb lue pour lui = à vérifier
  const c2 = calcul({ ab: [exportAb(BASE_AB)], ai: exportAi([lAi('2031-03-04', 'HM1', '2031-03-03', '2031-03-05')]), config: cfg({ biens: [{ id: 'biena', nom: 'Bien A', nuits: { abritel: true } }] }) });
  assert.ok(bienDe(c2).aVerifier.some((/** @type {string} */ x) => /absente de config\/lmnp\.json/.test(x)));
});

test('lot 31 : jeu « nuits » = JSON sûr à empreinte stable, sans dépendre de la date du passage', () => {
  const ent = { abritel: { jeux: ['jeu:abritel:2031:x'], comparaison: COMP_OK, exports: [exportAb(BASE_AB)] }, airbnb: { jeu: null, export: null } };
  const a = jeuNuits(AN, ent, cfg(), T0), b = jeuNuits(AN, ent, cfg(), new Date('2032-03-01T00:00:00Z'));
  assert.equal(a.jeu[0], b.jeu[0]); assert.equal(a.jeu[0], cleJeu('nuits', AN, a.jeu[1]));
  assert.equal(a.fin[0], cleFin('nuits', AN, T0)); assert.equal(a.fin[1].jeu, a.jeu[0]);
  assert.equal(a.jeu[1].version_code, VERSION_NUITS);
  assert.throws(() => jeuNuits(AN, ent, cfg({ abritel: { ...SOURCE_AB, nuits: undefined } }), T0), /statuts/);
});

test('lot 31 : rangerNuits (même robot, après les plateformes) — 1er passage écrit jeu + fin ; 2e passage sans changement = 0 lecture, 0 écriture ; chercher_base table « nuits »', async () => {
  const faits = creerFaits(stockageMemoire());
  const ab = exportAb(BASE_AB.slice(1)), ai = exportAi([lAi('2031-03-04', 'HM1', '2031-03-03', '2031-03-05')]);
  // jeux des plateformes déjà rangés (faits + jeu + fin), comme après op=plateformefaits
  const jeuAb = { docs: [{ doc: ab.doc, id: ab.id, modifie: ab.modifie }], comparaison: COMP_OK, lignes: [], a_prouver: [] };
  const jeuAi = { docs: [{ doc: ai.doc, id: 'AI1', nom: ai.nom, modifie: '2032-01-15T10:00:00Z' }], lignes: [], a_prouver: [] };
  const kAb = cleJeu('abritel', AN, jeuAb), kAi = cleJeu('airbnb', AN, jeuAi);
  await faits.ajouter([...ab.faits, ...ai.faits, [kAb, jeuAb], [kAi, jeuAi]]);
  const PASSE = new Date('2026-12-01T00:00:00Z'); // une fin n'est jamais datée dans le futur (api/_faits.js)
  await faits.ajouter([[cleFin('abritel', AN, PASSE), { jeu: kAb }], [cleFin('airbnb', AN, PASSE), { jeu: kAi }]]);
  const config = cfg({ biens: [BIEN_AI] });
  const r1 = await rangerNuits(AN, { faits, config, maintenant: PASSE });
  assert.equal(r1.ok, true); assert.equal(r1.deja, false); assert.equal(r1.ecrites, 2); assert.equal(r1.biens, 1);
  assert.ok(!JSON.stringify(r1).match(/HA-|HM1|Studio/), 'réponse en comptes seulement (journal public)');
  let lus = 0; const espion = { ...faits, faitsDuDoc: async (/** @type {any[]} */ ...x) => { lus++; return /** @type {any} */ (faits.faitsDuDoc)(...x); } };
  const r2 = await rangerNuits(AN, { faits: /** @type {any} */ (espion), config, maintenant: new Date('2026-12-01T00:10:00Z') });
  assert.equal(r2.deja, true); assert.equal(r2.ecrites, 0); assert.equal(lus, 0, '2e passage : rien relu');
  // chercher_base : nuits par bien et par mois, complet ou incomplet
  const v = await lignesNuits(AN, faits);
  assert.equal(v.jeu, (await faits.jeuActif('nuits', AN))?.cle);
  const depot = { etatLire: async () => null };
  const cb = await chercherBase({ table: 'nuits', an: AN, bien: 'bien-a', mois: `${AN}-03` }, { depot, faits });
  assert.equal(cb.nombre, 1); assert.equal(cb.lignes[0].nuits, 5); assert.equal(cb.lignes[0].complet, true); assert.equal(cb.lignes[0].bien, 'biena');
  const tout = await chercherBase({ table: 'nuits', an: AN }, { depot, faits });
  assert.equal(tout.nombre, 12); assert.ok(tout.lignes.some((/** @type {any} */ l) => l.complet === false && l.a_fournir.length));
  assert.ok(Array.isArray(tout.biens) && tout.biens[0].total === 5);
  assert.match(String((await chercherBase({ table: 'nuits', an: AN, bien: 'inconnu' }, { depot, faits })).erreur), /bien inconnu/);
  assert.match(String((await chercherBase({ table: 'nuits', an: AN + 5 }, { depot, faits })).note), /aucun passage/);
});

test('lot 31 : branchements — robot après les plateformes, route réservée au robot, outil chercher_base, fichiers ≤ 700 lignes', () => {
  const robot = lire('compta/preuves/intermediaires.mjs');
  assert.ok(robot.indexOf('op=nuitsfaits') > robot.indexOf('op=plateformefaits'), 'nuits après les jeux des plateformes');
  const route = lire('api/compta.js');
  assert.match(route, /op === 'nuitsfaits'[^\n]*compta-intermediaires\\\.yml/);
  assert.match(lire('api/_outils_notes.js'), /'nuits', 'soldes', 'classement'\]/);
  for (const f of ['api/_compta_base.js', 'api/_compta_faits_nuits.js', 'api/_lmnp_nuits.js', 'api/_meme_bien.js']) assert.ok(lire(f).split('\n').length <= 700, f);
  assert.doesNotMatch(lire('api/_compta_base.js'), /const memeBien =/, 'memeBien déplacé dans un module commun');
  for (const f of ['compta/faits/nuits.js', 'api/_compta_faits_nuits.js']) assert.doesNotMatch(lire(f), /readFileSync|\.csv['"]|lireCSV/, `${f} : aucun CSV relu, seulement les faits`);
});

// ---------- Lot 31b (21/12/2026) : régularisations anciennes hors de la mesure ; plus petit écart (paiement avant l'arrivée) ----------
test('lot 31b : config — seuil de la mesure de l\'écart écrit en config avec sa raison ; « Annulée » dit supposé ; absent = erreur', () => {
  const ab = JSON.parse(lire('config/intermediaires.json')).sources.find((/** @type {any} */ s) => s.id === 'abritel');
  assert.ok(Number.isInteger(ab.nuits.ecart_annees_avant) && ab.nuits.ecart_annees_avant >= 0, 'nuits.ecart_annees_avant : entier écrit en config');
  assert.match(String(ab.nuits._ecart_annees_avant), /régularisation/, 'raison du seuil écrite');
  assert.match(String(ab._nuits), /Annulée[^.]*supposé/, 'source du libellé « Annulée » exacte : supposé, à voir sur un vrai export');
  assert.throws(() => sejoursAbritelFaits(AN, [exportAb(BASE_AB)], { ...SOURCE_AB, nuits: { statuts: SOURCE_AB.nuits.statuts } }), /ecart_annees_avant/);
  assert.match(lire('docs/PLAN-RECONSTRUCTION.md'), /marge Airbnb mesurée depuis l'arrivée/);
  assert.match(lire('docs/PLAN-RECONSTRUCTION.md'), /Lot 31b/);
});

test('lot 31b : lignes de régularisation (arrivée avant l\'année d\'avant) hors de la mesure, comptées dans la couverture ; mois couverts', () => {
  const e = exportAb([...BASE_AB,
    lAb({ resa: 'HA-R1', arr: '2026-05-01', dep: '2026-05-03', nuits: '2', paye: '2031-06-15', net: '40.00' }),
    lAb({ resa: 'HA-R2', arr: '2025-08-01', dep: '2025-08-04', nuits: '3', paye: '2031-07-01', net: '-25.00' })]);
  const r = sejoursAbritelFaits(AN, [e], SOURCE_AB);
  assert.equal(r.couverture.ecart, 1, 'la régularisation de 2026 payée en 2031 n\'entre pas dans l\'écart');
  assert.equal(r.couverture.regularisations, 2, 'nombre de lignes de régularisation rendu');
  const c = calcul({ ab: [e] }), b = bienDe(c);
  assert.equal(c.couverture.abritel.regularisations, 2);
  assert.ok(b.mois.every((/** @type {any} */ m) => !m.incomplet), 'aucun mois incomplet à cause des régularisations');
  assert.ok(!JSON.stringify(b.aFournir).match(/20(3[3-9]|4\d)/), 'aucune date lointaine dans aFournir');
  // une arrivée de l'année d'avant reste mesurée
  const r2 = sejoursAbritelFaits(AN, [exportAb([...BASE_AB, lAb({ resa: 'HA-L', arr: '2030-11-01', dep: '2030-11-03', nuits: '2', paye: '2031-01-15' })])], SOURCE_AB);
  assert.equal(r2.couverture.ecart, 75, 'arrivée de l\'année d\'avant : mesurée');
  assert.equal(r2.couverture.regularisations, 0);
  // seuil lu en config : 0 = seulement l'exercice jugé
  const r3 = sejoursAbritelFaits(AN, [exportAb([...BASE_AB, lAb({ resa: 'HA-L', arr: '2030-11-01', dep: '2030-11-03', nuits: '2', paye: '2031-01-15' })])], { ...SOURCE_AB, nuits: { ...SOURCE_AB.nuits, ecart_annees_avant: 0 } });
  assert.equal(r3.couverture.ecart, 1); assert.equal(r3.couverture.regularisations, 2, 'HA-P (2030) et HA-L hors de la mesure');
});

test('lot 31b : plus petit écart mesuré — paiement avant l\'arrivée : mois touchables par un paiement de l\'an d\'avant incomplets, sauf export de l\'an d\'avant lu', () => {
  const avance = lAb({ resa: 'HA-N', arr: '2031-03-20', dep: '2031-03-22', nuits: '2', paye: '2031-03-10' });
  const r = sejoursAbritelFaits(AN, [exportAb([...BASE_AB.slice(1), avance])], SOURCE_AB);
  assert.equal(r.couverture.ecartMin, -10, 'plus petit écart mesuré, jamais ramené à 0');
  assert.equal(r.couverture.ecart, 1);
  let b = bienDe(calcul({ ab: [exportAb([...BASE_AB.slice(1), avance])] }));
  assert.deepEqual(b.mois.slice(0, 3).map((/** @type {any} */ m) => m.incomplet), [true, true, false], 'février : un séjour arrivé dès le 02/01 a pu être payé fin décembre');
  assert.ok(b.mois[1].aFournir.some((/** @type {string} */ x) => /année précédente/.test(x) && /avant l'arrivée/.test(x)));
  b = bienDe(calcul({ ab: [exportAb([...BASE_AB, avance])] }));
  assert.equal(b.mois[0].incomplet, false, 'export de l\'an d\'avant lu : janvier et février couverts');
  assert.equal(b.mois[1].incomplet, false);
  const c = calcul({ ab: [exportAb([...BASE_AB, avance])] });
  assert.equal(c.couverture.abritel.ecart_min, -10);
  // écart minimal positif : rien ne change (février couvert sans l'export de l'an d'avant)
  b = bienDe(calcul({ ab: [exportAb(BASE_AB.slice(1))] }));
  assert.equal(b.mois[1].incomplet, false);
});
