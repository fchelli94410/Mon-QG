// Lot A-5a-2a2e (MOYEN et FAIBLE de la relecture du lot A-5a-2a2d ; acquisitions-13 ; module non branché) : mots d'annulation complétés
// (remb, refund, restitution, trop perçu, ristourne) et comparés à partir d'un début de mot, jamais au milieu ; motifs de loyer en mots
// entiers ; ligne de paiement classée en charge (classe 6) jamais preuve d'un achat ; complétude des relevés et des comptes rendus
// jusqu'au 31/12 + fenetre_jours exigée ; crédits FEC 758/775 au nom du vendeur = mouvement inverse ; repère « plateforme » lu dans un
// champ dédié. Une seule règle de prudence (mouvementsInverses étendue). Données inventées : aucun montant, nom ni compte réel (dépôt
// public) ; chaque montant porte la marque « inventé ». Tests vus en échec avant le code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { acquisitionsLmnp, controlerAcquisitions, VERSION_ACQUISITIONS } from '../compta/preuves/acquisitions.js';
import { b2, c2, fec, par, lignes, forcer } from './aide-acquisitions.js';

const CFG0 = JSON.parse(readFileSync(new URL('../config/fin-lmnp.json', import.meta.url), 'utf8'));
const CFG = CFG0.acquisitions, MI = CFG.mouvements_inverses;
const INTER = JSON.parse(readFileSync(new URL('../config/intermediaires.json', import.meta.url), 'utf8'));
const SRC = readFileSync(new URL('../compta/preuves/acquisitions.js', import.meta.url), 'utf8');

/** f1 payé par banque, avec une ligne de banque en plus @param {any} x @param {any} [o] */
const banque = (x, o = {}) => { const e = { ...b2, ...o, lignes: [...lignes, { id: 'LR', type: 'lmnp', date: '2025-04-20', ...x }] }; return { e, r: acquisitionsLmnp(e) }; };
/** f1 payé par banque, avec un fait de gérant en plus @param {any} x */
const gerant = (x) => { const g = { fait: 'k9', controlee: true, bien: 'by', date: '2025-04-01', ...x }; const e = { ...b2, lignesGerant: [g] }; return { e, r: acquisitionsLmnp(e) }; };
/** f1 avec des lignes FEC en plus @param {any[]} xs */
const auFec = (...xs) => { const e = { ...b2, fec: [...fec, ...xs.map((x, k) => ({ cle: `fx${k}`, journal: 'OD', ecriture: `ex${k}`, date: '2025-09-01', debit: 0, credit: 0, ...x }))] }; return { e, r: acquisitionsLmnp(e) }; };
const bloque = (/** @type {any} */ r, /** @type {string} */ raison, /** @type {string} */ msg) => {
  const a = par(r, 'f1'); assert.equal(a.statut, 'a-prouver', msg); assert.ok(a.raisons.includes(raison), `${msg} : ${a.raisons}`);
};
const prouvee = (/** @type {any} */ r, /** @type {string} */ msg) => assert.equal(par(r, 'f1').statut, 'prouvee', `${msg} : ${par(r, 'f1').raisons}`);

test('A-5a-2a2e : référence, b2 (relevés et comptes rendus complets jusqu\'au 31/12 + fenêtre) = prouvée', () => {
  prouvee(acquisitionsLmnp(b2), 'référence');
  assert.equal(VERSION_ACQUISITIONS, 'acquisitions-20'); // lot A-5a-6 : version suivante (bien lu dans l'écriture, St/Ste)
});

test('A-5a-2a2e (MOYEN 1) : mots d\'annulation complétés (config), comparés à partir d\'un début de mot après normalisation', () => {
  for (const m of ['remb', 'refund', 'restitution', 'trop percu', 'ristourne']) assert.ok(MI.mots_annulation.includes(m), m);
  assert.ok(typeof MI.mots_annulation_source === 'string' && /sous-chaîne/.test(MI.mots_annulation_source));
  const libs = ['VIR AIRBNB REMB', 'AIRBNB REFUND', 'LOYER RESTITUTION', 'LOYER TROP PERCU', 'LOYER TROP PERÇU', 'LOYER TROP-PERÇU', 'LOYER RISTOURNE',
    'AIRBNB REMBT', 'LOYER Refunded', 'LOYER Ristournes', 'LOYER RESTITUTIONS'];
  for (const libelle of libs) {
    const { e, r } = banque({ montant: 80000, pcg: '706000', libelle, bien: 'by' }); // inventé : autre montant que l'achat
    bloque(r, 'remboursement-possible', libelle);
    assert.ok(c2(forcer(r, 'f1', {}), { lignes: e.lignes }).some((y) => y.startsWith('f1')), `contrôle ${libelle}`);
  }
  bloque(gerant({ montant: 80000, classe: 'recette', sens: 'credit', libelle: 'LOYER RISTOURNE' }).r, 'remboursement-gerant-possible', 'gérant ristourne'); // inventé
  bloque(gerant({ montant: 80000, classe: 'recette', sens: 'credit', libelle: 'LOYER TROP PERCU' }).r, 'remboursement-gerant-possible', 'gérant trop perçu'); // inventé
  // 1re relecture « non » du lot A-5a-2a2e (GRAVE) : mots d'annulation cherchés en SOUS-CHAÎNE dans le libellé net sans espaces
  // (prudence : un mot collé bloque, même au milieu d'un autre mot)
  for (const libelle of ['AIRBNB VIRREMBOURSEMENT', 'LOYER AUTOREMBOURSEMENT', 'LOYER RESAANNULEE', 'LOYER DEREGULARISATION', 'LOYER VIRRBT',
    'AIRBNB CONTREAVOIR', 'LOYER TROPPERCU', 'AIRBNB PREREMB', 'AIRBNB EREFUND', 'LOYER SAVOIRFAIRE']) {
    const { e, r } = banque({ montant: 80000, pcg: '706000', libelle, bien: 'by' }); // inventé : autre montant que l'achat
    bloque(r, 'remboursement-possible', libelle);
    assert.ok(c2(forcer(r, 'f1', {}), { lignes: e.lignes }).some((y) => y.startsWith('f1')), `contrôle ${libelle}`);
  }
  bloque(gerant({ montant: 80000, classe: 'recette', sens: 'credit', libelle: 'LOYER VIRREMBOURSEMENT' }).r, 'remboursement-gerant-possible', 'gérant collé'); // inventé
  prouvee(banque({ montant: 80000, pcg: '706000', libelle: 'LOYER TROPICAL PERCU', bien: 'by' }).r, 'trop au début d\'un autre mot'); // inventé
});

test('A-5a-2a2e (MOYEN 2) : motifs de loyer (mots et plateformes) en MOTS ENTIERS, jamais en sous-chaîne', () => {
  for (const libelle of ['VIR EMPLOYER', 'RELOCATIONS', 'VIR AIRBNBXYZ', 'VIR XAIRBNB', 'SEJOURNE', 'NUITEESX']) {
    const { e, r } = banque({ montant: 80000, pcg: '706000', libelle, bien: 'by' }); // inventé
    bloque(r, 'remboursement-possible', libelle);
    assert.ok(c2(forcer(r, 'f1', {}), { lignes: e.lignes }).some((y) => y.startsWith('f1')), `contrôle ${libelle}`);
  }
  bloque(gerant({ montant: 80000, classe: 'recette', sens: 'credit', libelle: 'EMPLOYER' }).r, 'remboursement-gerant-possible', 'gérant employer'); // inventé
  // mots entiers : toujours un loyer
  prouvee(banque({ montant: 80000, pcg: '706000', libelle: 'VIR AIRBNB PAYOUT', bien: 'by' }).r, 'plateforme mot entier'); // inventé
  prouvee(banque({ montant: 80000, pcg: '706000', libelle: 'LOYER-VILLEQRS', bien: 'by' }).r, 'loyer séparé par un tiret'); // inventé
  prouvee(banque({ montant: 80000, pcg: '706000', libelle: 'Séjour du mois', bien: 'by' }).r, 'séjour accentué'); // inventé
  assert.ok(!/motifs_loyer\.mots\.some\(\(\/\*\* @type \{string\} \*\/ x\) => n\.includes/.test(SRC), 'sous-chaîne encore dans le code');
});

test('A-5a-2a2e (MOYEN 3) : une ligne de paiement classée en charge (classe 6) ne prouve jamais un achat immobilisé', () => {
  for (const pcg of ['615200', '606300', '6']) {
    const ls = [{ ...lignes[0], pcg }];
    const e = { ...b2, lignes: ls };
    const r = acquisitionsLmnp(e);
    bloque(r, 'paiement-ligne-en-charge', pcg);
    assert.ok(c2(forcer(r, 'f1', {}), { lignes: ls }).some((y) => y.startsWith('f1')), `contrôle ${pcg}`);
  }
  // classe lue dans la config (comptes_charge), jamais en dur
  prouvee(acquisitionsLmnp({ ...b2, lignes: [{ ...lignes[0], pcg: '615200' }], cfg: { ...CFG, comptes_charge: ['7'] } }), 'config lue');
});

test('A-5a-2a2e (MOYEN 4) : relevés et comptes rendus prouvés complets jusqu\'au 31/12 + fenetre_jours (config), sinon à prouver avec la date', () => {
  const sans = { ...b2 }; delete (/** @type {any} */ (sans)).relevesCompletsJusquau;
  const r = acquisitionsLmnp(sans);
  bloque(r, 'releves-incomplets', 'relevés non fournis');
  assert.ok(r.raisons.includes('releves-incomplets'));
  // lot A23c : exigée au 31/12 (la fenêtre de chaque achat est jugée à part)
  assert.deepEqual(r.completude.textes, ['relevés incomplets jusqu\'au 31/12']);
  assert.equal(r.completude.exigee, '2025-12-31');
  assert.ok(r.comptes.every((/** @type {any} */ c) => !c.egal && c.causes.includes('releves-incomplets')));
  for (const d of ['2025-12-30', '2025-12-32', '31/12/2025', null, 20251231]) bloque(acquisitionsLmnp({ ...b2, relevesCompletsJusquau: d }), 'releves-incomplets', String(d)); // inventé : date
  prouvee(acquisitionsLmnp({ ...b2, relevesCompletsJusquau: '2025-12-31' }), 'jusqu\'au 31/12 exactement');
  prouvee(acquisitionsLmnp({ ...b2, relevesCompletsJusquau: '2026-06-30' }), 'au-delà');
  const sansG = { ...b2 }; delete (/** @type {any} */ (sansG)).comptesRendusCompletsJusquau;
  const rg = acquisitionsLmnp(sansG);
  bloque(rg, 'comptes-rendus-incomplets', 'comptes rendus non fournis');
  assert.deepEqual(rg.completude.textes, ['comptes rendus incomplets jusqu\'au 31/12']);
  bloque(acquisitionsLmnp({ ...b2, comptesRendusCompletsJusquau: '2025-12-01' }), 'comptes-rendus-incomplets', 'comptes rendus courts');
  // lot A23c : le délai (fenetre_jours) ne change plus la date exigée, seulement la fenêtre de chaque achat
  const r30 = acquisitionsLmnp({ ...b2, relevesCompletsJusquau: '2025-12-30', cfg: { ...CFG, fenetre_jours: 30 } });
  assert.deepEqual(r30.completude.textes, ['relevés incomplets jusqu\'au 31/12']);
  assert.equal(par(r30, 'f1').fenetre.fin, '2025-05-09');
  // contrôle : refait la complétude depuis les entrées
  assert.ok(c2(forcer(r, 'f1', {}), { relevesCompletsJusquau: undefined }).some((y) => y.startsWith('f1')), 'contrôle relevés');
  assert.ok(c2(acquisitionsLmnp(b2), { relevesCompletsJusquau: '2025-12-01' }).length, 'contrôle : entrées du contrôle différentes = manquement');
  assert.deepEqual(c2(r, { relevesCompletsJusquau: undefined }), []);
  assert.ok(Object.keys(CFG.raisons).includes('releves-incomplets') && Object.keys(CFG.raisons).includes('comptes-rendus-incomplets'));
});

test('A-5a-2a2e (MOYEN 5) : crédit FEC 758 ou 775 au nom du vendeur = mouvement inverse lié (contre-passation-possible)', () => {
  assert.deepEqual([...MI.comptes_credit_vendeur].sort(), ['758', '775']);
  assert.ok(typeof MI.comptes_credit_vendeur_source === 'string' && MI.comptes_credit_vendeur_source.length > 40);
  for (const compte of ['758000', '775000', '7580']) {
    for (const libelle of ['ZORGLUB REGUL', 'VIR ZORGLUBSAS', 'ZORGL']) {
      const { e, r } = auFec({ compte, libelle, credit: 500 }); // inventé
      bloque(r, 'contre-passation-possible', `${compte} ${libelle}`);
      assert.ok(c2(forcer(r, 'f1', {}), { fec: e.fec }).some((y) => y.startsWith('f1')), `contrôle ${compte}`);
    }
  }
  // sans le nom du vendeur, ou au débit : pas lié par cette règle
  prouvee(auFec({ compte: '758000', libelle: 'PRODUITS DIVERS', credit: 500 }).r, '758 sans vendeur'); // inventé
  prouvee(auFec({ compte: '775000', libelle: 'ZORGLUB', debit: 500 }).r, '775 au débit'); // inventé
  prouvee(auFec({ compte: '706000', libelle: 'ZORGLUB', credit: 500 }).r, 'autre compte de produits hors liste'); // inventé
});

test('A-5a-2a2e (FAIBLE 6) : repère « plateforme » lu dans un champ dédié de config/intermediaires.json, jamais dans un texte', () => {
  const PL = MI.motifs_loyer.plateformes;
  assert.equal(PL.champ, 'plateforme');
  assert.ok(!('intermediaire_contient' in PL));
  assert.ok(!/intermediaire_contient|s\.intermediaire/.test(SRC), 'repère pris dans le texte de l\'intermédiaire');
  const marquees = INTER.sources.filter((/** @type {any} */ s) => s[PL.champ] === true);
  assert.ok(marquees.length >= 1);
  for (const s of marquees) assert.ok(s.banque && s.banque.sens === 'credit' && typeof s.banque.libelle === 'string', s.id);
  // config de test : « (plateforme) » dans le nom sans le champ = pas une plateforme ; champ sans le mot = plateforme
  const cfg = { ...CFG, mouvements_inverses: { ...MI, motifs_loyer: { ...MI.motifs_loyer, plateformes: { ...PL, fichier: 'tests/donnees/acquisitions-plateformes.json' } } } };
  bloque(banque({ montant: 80000, pcg: '706000', libelle: 'VIR ZAPNUIT PAYOUT', bien: 'by' }, { cfg }).r, 'remboursement-possible', 'nom seul'); // inventé
  prouvee(banque({ montant: 80000, pcg: '706000', libelle: 'VIR KIPNUIT PAYOUT', bien: 'by' }, { cfg }).r, 'champ dédié'); // inventé
});

test('A-5a-2a2e : une seule règle de prudence (mouvementsInverses), liste fermée config ↔ code des clés mouvements_inverses', () => {
  assert.equal((SRC.match(/function mouvementsInverses\(/g) || []).length, 1);
  const lues = new Set([...SRC.matchAll(/\bMI\.([a-z_]+)/g)].map((m) => m[1]));
  assert.deepEqual([...lues].sort(), Object.keys(MI).filter((k) => !k.endsWith('_source')).sort());
  const MAX = Number('700'); // règle du dépôt (fichiers ≤ 700 lignes), pas un montant
  assert.ok(SRC.split('\n').length <= MAX, `acquisitions.js : ${SRC.split('\n').length} lignes`);
  assert.equal(typeof controlerAcquisitions, 'function');
});

test('A-5a-2a2e : tout montant de ce fichier porte la marque « inventé »', () => {
  const t = readFileSync(new URL(import.meta.url), 'utf8').split('\n');
  const nombres = (/** @type {string} */ l) => /\b\d{3,}\b/.test(l.replace(/'(?:[^'\\]|\\.)*'/g, "''").replace(/\/\/.*$/, ''));
  assert.deepEqual(t.map((l, i) => [i + 1, l]).filter(([, l]) => nombres(String(l)) && !/\/\/ inventé(\s*$| :)/.test(String(l))), []);
});
