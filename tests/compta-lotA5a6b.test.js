// Lot A-5a-6, correction de la 1re relecture (22/12/2026) : tests écrits AVANT le code.
//  G1 : FEC des archives : plusieurs candidats de CONTENU différent (empreinte) pour l'année, ou plusieurs SIREN = rien rangé, erreur
//       bloquante (jamais « le plus récent par nom ») ; copies identiques = un seul candidat ; SIREN attendu lu en config
//       (config/plan-comptable-lmnp.json › siren), jamais écrit dans le code.
//  M1 : un mouvement inverse n'est ÉCARTÉ que par le bien lu sur SON PROPRE libellé (jamais par une autre ligne de son écriture).
//  M2 : écriture récapitulative (lignes de dates, dates de pièce ou PieceRef différentes) : le bien n'est pas propagé entre ses lignes.
//  FAIBLE : vendeur collé cherché aussi avec St/Ste développés.
// Données inventées : aucun montant, nom, bien ni SIREN réel (dépôt public) ; chaque montant porte la marque « inventé ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { acquisitionsLmnp } from '../compta/preuves/acquisitions.js';
import { choisirFec } from '../api/_compta_intermediaires.js';
import { rangerFec } from '../api/_compta_faits_fec.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { fec, biens, base, b2, par, c2, forcer } from './aide-acquisitions.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const INTER = JSON.parse(lire('../config/intermediaires.json'));
const dArchive = `${INTER.racine}/${INTER.fec.archives[0].dossier}`;
const lister = (/** @type {any[]} */ l) => async (/** @type {string} */ _at, /** @type {string} */ d) => (d === dArchive ? l : []);
/** contenus inventés par id @param {Record<string, string>} m */
const tele = (m) => async (/** @type {string} */ _at, /** @type {string} */ id) => Buffer.from(m[id]);
const S1 = '000000001', S2 = '000000002'; // SIREN inventés

test('A-5a-6b G1 : même année, nom avec et sans préfixe de date, contenus différents = erreur bloquante (jamais le plus récent par nom)', async () => {
  const l = [{ nom: `2026-02-09 - ${S1}FEC20241231 - X.txt`, id: 'A' }, { nom: `${S1}FEC20241231.txt`, id: 'B' }];
  await assert.rejects(() => choisirFec('j', 2024, { lister: lister(l), telecharger: tele({ A: 'un', B: 'deux' }), siren: null }), /plusieurs FEC/);
  // ordre inverse de la liste : même refus
  await assert.rejects(() => choisirFec('j', 2024, { lister: lister([...l].reverse()), telecharger: tele({ A: 'un', B: 'deux' }), siren: null }), /plusieurs FEC/);
});

test('A-5a-6b G1 : deux copies identiques (même empreinte) = un seul candidat, choisi sans dépendre de l\'ordre', async () => {
  const l = [{ nom: `2026-02-09 - ${S1}FEC20241231 - X.txt`, id: 'A' }, { nom: `${S1}FEC20241231.txt`, id: 'B' }];
  const a = await choisirFec('j', 2024, { lister: lister(l), telecharger: tele({ A: 'pareil', B: 'pareil' }), siren: null });
  const b = await choisirFec('j', 2024, { lister: lister([...l].reverse()), telecharger: tele({ A: 'pareil', B: 'pareil' }), siren: null });
  assert.ok(a && b); assert.equal(a.id, b.id);
  // un seul fichier : rien téléchargé pour le choisir
  const seul = await choisirFec('j', 2024, { lister: lister([l[1]]), telecharger: async () => { throw new Error('téléchargé'); }, siren: null });
  assert.equal(seul?.id, 'B');
});

test('A-5a-6b G1 : deux SIREN pour l\'année = erreur bloquante, même à contenu identique ; SIREN attendu de la config respecté', async () => {
  const l = [{ nom: `${S1}FEC20241231.txt`, id: 'A' }, { nom: `${S2}FEC20241231.txt`, id: 'B' }];
  await assert.rejects(() => choisirFec('j', 2024, { lister: lister(l), telecharger: tele({ A: 'pareil', B: 'pareil' }), siren: null }), /SIREN/);
  // SIREN attendu (config) différent de celui du seul candidat = erreur bloquante
  await assert.rejects(() => choisirFec('j', 2024, { lister: lister([l[1]]), telecharger: tele({ B: 'x' }), siren: S1 }), /SIREN/);
  assert.equal((await choisirFec('j', 2024, { lister: lister([l[0]]), telecharger: tele({ A: 'x' }), siren: S1 }))?.id, 'A');
  // le SIREN attendu vient de la config (jamais écrit dans le code ; dépôt public)
  const code = lire('../api/_compta_intermediaires.js');
  assert.match(code, /plan-comptable-lmnp\.json/);
  assert.doesNotMatch(code.replace(/\\d\{9\}/g, ''), /\b\d{9}\b/, 'aucun SIREN écrit dans le code');
});

test('A-5a-6b G1 : rangerFec avec des archives ambiguës = ok false, pas « absent » (bloquant au robot), rien écrit', async () => {
  const faits = creerFaits(stockageMemoire());
  const choisir = async () => { await choisirFec('j', 2024, { lister: lister([{ nom: `${S1}FEC20241231.txt`, id: 'A' }, { nom: `${S2}FEC20241231.txt`, id: 'B' }]), telecharger: tele({ A: 'a', B: 'b' }), siren: null }); };
  const r = await rangerFec('j', 2024, { faits, choisir, telecharger: async () => { throw new Error('jamais'); } });
  assert.equal(r.ok, false); assert.notEqual(r.absent, true); assert.match(r.erreur, /plusieurs FEC|SIREN/);
  assert.equal((await faits.tranche('fait:fec:')).length, 0);
});

const L = (/** @type {string} */ cle, /** @type {string} */ ecriture, /** @type {string} */ compte, /** @type {string} */ libelle, /** @type {number} */ debit, /** @type {number} */ credit, o = {}) =>
  ({ cle, journal: 'OD', date: '2025-01-01', compte, libelle, debit, credit, ecriture, ...o });

test('A-5a-6b M1 : crédit « REGULARISATION » dont une autre ligne de l\'écriture nomme un autre bien = contre-passation-possible (jamais écarté)', () => {
  const x = [L('rg1', 'erg', '213400', 'REGULARISATION', 0, 1000, { date: '2025-09-01' }), L('rg2', 'erg', '108000', 'APPORT BOURGXYZ', 1000, 0, { date: '2025-09-01' })]; // inventé
  const e = { ...b2, fec: [...fec, ...x] };
  const a = par(acquisitionsLmnp(e), 'f1');
  assert.equal(a.statut, 'a-prouver'); assert.ok(a.raisons.includes('contre-passation-possible'), String(a.raisons));
  assert.ok(c2(forcer(acquisitionsLmnp(e), 'f1', {}), { fec: e.fec }).some((y) => y.startsWith('f1')), 'contrôle');
  // le bien lu sur SON libellé écarte toujours (comportement d'avant inchangé)
  const y = [L('rg3', 'erg2', '213400', 'REGULARISATION BOURGXYZ', 0, 1000, { date: '2025-09-01' })]; // inventé
  assert.ok(!par(acquisitionsLmnp({ ...b2, fec: [...fec, ...y] }), 'f1').raisons.includes('contre-passation-possible'));
});

const SAINTS = [...biens, { id: 'sz', nom: 'Saint-Zorglub', nomCourt: 'Saint-Zorglub' }];

test('A-5a-6b M2 : écriture récapitulative (dates, dates de pièce ou PieceRef différentes) : bien non propagé entre ses lignes', () => {
  const avec = (/** @type {any} */ o2) => par(acquisitionsLmnp({ ...base, biens: SAINTS, fec: [
    L('t2', 'e7', '213400', 'TOITURE', 200000, 0, { piece_ref: 'P1', piece_date: '20250101' }), // inventé
    L('t3', 'e7', '108000', 'ST ZORGLUB INTEGRATION', 0, 200000, { piece_ref: 'P1', piece_date: '20250101', ...o2 })] }), 't2').bien; // inventé
  assert.equal(avec({}), 'sz', 'même pièce, même date : propagé');
  assert.equal(avec({ date: '2025-01-02' }), null, 'dates d\'écriture différentes');
  assert.equal(avec({ piece_ref: 'P2' }), null, 'PieceRef différentes');
  assert.equal(avec({ piece_date: '20250102' }), null, 'dates de pièce différentes');
  // PieceRef transmise par la base aux acquisitions (lignes du FEC lues dans les faits)
  assert.match(lire('../api/_compta_base.js'), /piece_ref: v\.reference \?\? null/);
});

test('A-5a-6b FAIBLE : vendeur collé cherché aussi avec St/Ste développés (crédit au nom du vendeur jamais écarté)', () => {
  // vendeur inventé « SAINTGLOP » ; crédit d'un autre bien sur un autre compte, libellé « ST GLOP » : nom du vendeur abrégé
  const pieces = [{ cle: 'p1', domaine: 'lmnp', type: 'facture', vendeur: 'SAINTGLOP SASU', date: '2025-03-05', montant: 123456, montant_verifie: true, bien: 'by' }]; // inventé
  const f = fec.map((l) => (l.cle === 'f1' || l.cle === 'f1b' ? { ...l, libelle: 'SAINTGLOP VILLEQRS' } : l));
  const e0 = { ...b2, pieces, fec: f, lignes: [{ ...b2.lignes[0], libelle: 'VIR SAINTGLOP' }] };
  assert.equal(par(acquisitionsLmnp(e0), 'f1').statut, 'prouvee', 'référence');
  const e = { ...e0, fec: [...f, L('sg1', 'esg', '213400', 'AVOIR ST GLOP BOURGXYZ', 0, 1000, { date: '2025-09-01' })] }; // inventé
  assert.ok(par(acquisitionsLmnp(e), 'f1').raisons.includes('contre-passation-possible'));
});
