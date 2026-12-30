// Lot hors-suivis-a-prouver-1 (étape 77, 28/12/2026) : la raison posée d'office « opérations hors comptes suivis non lues » devient une limite
// listée « à prouver », sans montant, jamais prouvée : jugerJournal la compte en attente (validable faux, prêt possible). L'ancien code bloque
// toujours ; son absence aussi. Écrit avant le code : un essai par cas réel et par panne de docs/lancements/LOT-hors-suivis-a-prouver-1.json.
// Montants (centimes), dates, comptes et identifiants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { REGLAGES, jugerJournal } from '../compta/preuves/journal-validable.js';
import { attenduDe, LISTE } from '../compta/preuves/forme-journaux.js';
import { JEUX_PLATEFORMES, restesIntermediaires } from '../compta/preuves/journal-plateformes.js';
import { RAISONS } from '../compta/preuves/journal-message.js';
import { VERSION_JOURNAL_LMNP } from '../compta/preuves/journal-lmnp.js';
import { copie, juste } from './monde-journaux-justes.js';
/** lot achats-decembre-carte-1 : la partie B (factures de décembre non payées) est jugée dans tests/achats-decembre-carte-1.test.js ; retirée ici */
const sansLimiteB = (/** @type {any} */ r) => { const raisons = r.raisons.filter((/** @type {any} */ x) => !['factures-de-decembre-non-payees-non-lues', 'factures de décembre non payées non dites'].includes(x.vu)); return { ...r, raisons, validable: !raisons.length && !r.en_attente.nombre, pret: !raisons.length && r.en_attente.nombre > 0 }; };

const req = createRequire(import.meta.url), FORME = req('../config/forme-journaux.json');
const AN = 2031, CALCUL = 'c'.repeat(64), APRES = `${AN + 1}-01-01`, FIN = `${AN}-12-31`; // inventé
const NOUVEAU = 'operations-hors-comptes-suivis-a-prouver', ANCIEN = 'operations-hors-comptes-suivis-non-lues';
const TEXTE = 'opérations sur des comptes non suivis : non vues, à prouver';
const PF = copie(REGLAGES); PF.journaux.lmnp.intermediaires = Object.fromEntries(Object.entries(PF.journaux.lmnp.intermediaires).filter(([f]) => JEUX_PLATEFORMES.includes(f)));
const RUBRIQUES = ['dotations', 'interets-courus', 'sejours-a-recevoir', 'charges-d-avance', 'dettes-fournisseurs', 'sorties', 'produits-constates-avance', 'versements-en-transit', 'part-privee'];
const H = (c) => c.repeat(64); // inventé
const ligne = (compte, debit = 0, credit = 0, statut = 'reliee', causes) => ({ compte, aux: null, debit, credit, statut, raison: null, ...(causes ? { causes: causes.map((code) => ({ code, ref: null })) } : {}) });
const ecriture = (source, lignes, date = `${AN}-05-04`) => ({ source, date, origine: 'banque', lignes }); // inventé
const vide = () => ({ debit: 0, credit: 0, solde: 0, statut: 'prouve', a_prouver: 0 });
const soldes = (cfg) => Object.entries(cfg.comptes).map(([compte, num]) => ({ compte, num, date: FIN, attendu: 5, journal: 5, egal: true })); // inventé
/** journal LMNP juste, avec les raisons données */
function meuble(raisons = [{ code: NOUVEAU }, { code: 'achats-de-decembre-carte-lus' }]) { // lot achats-decembre-carte-1 : achats de carte lus
  const v = juste('lmnp', { ...attenduDe('LMNP', AN, PF.journaux), calcul: CALCUL }), cfg = PF.journaux.lmnp;
  v.calcul = CALCUL;
  v.journal.ecritures = [ecriture('A|r|0', [ligne('512010', 700), ligne('706000', 0, 700)])]; // inventé
  v.journal.prets = PF.prets.filter((p) => p.comptes.length).map((p) => ({ pret: p.id, compte: p.comptes[0], etat: 'partage', complet: true, ecart_restant_du: 0 }));
  v.journal.balance = Object.fromEntries(['512010', '706000', ...PF.prets.flatMap((p) => [...p.comptes, ...(p.compte_differes ? [p.compte_differes] : [])]), '164800', '168840'].map((c) => [c, vide()])); // inventé
  v.journal.controles_banque.soldes = soldes(cfg);
  v.journal.controles_banque.releves = Object.keys(cfg.comptes).map((compte, i) => ({ compte, releve: 'r', etat: i ? 'juste' : 'à cheval', fin: FIN }));
  v.fin_annee.familles = RUBRIQUES.map((famille) => ({ famille, etat: 'complete' }));
  const fam = Object.keys(cfg.intermediaires).map((famille) => ({ famille, etat: 'complete', biens: ['x'] }));
  v.plateformes.familles = fam.filter((f) => JEUX_PLATEFORMES.includes(f.famille)); v.gerants.familles = fam.filter((f) => !JEUX_PLATEFORMES.includes(f.famille)); v.conciergerie.familles = [];
  v.plateformes.restes = restesIntermediaires(cfg.intermediaires, {}, v.plateformes.familles).map((r) => ({ ...r, ...(JEUX_PLATEFORMES.includes(r.famille) ? { du: 0, ecart: 0, du_statut: 'lue', du_raisons: [], du_attente: [], du_dit: 'x' } : { attendu: 0, egal: true }) }));
  v.journal.raisons = raisons;
  return v;
}
const comparaison = () => { const f = juste('fec-lmnp', { an: AN, calcul: CALCUL }); f.calcul = CALCUL; return f; };
/** ajoute une ligne au compte d'attente (et le compte à la balance) */
const au471 = (v, source, causes) => { v.journal.balance['471000'] = vide(); v.journal.ecritures.push(ecriture(source, [ligne('512010', 0, 9), ligne('471000', 9, 0, 'a-prouver', causes)])); }; // inventé
const M = (journal) => sansLimiteB(jugerJournal({ entite: 'LMNP', an: AN, jour: APRES, a_jour: true, journal, comparaison: comparaison() }, PF));

test('cas 1 : seule la limite hors comptes suivis : en attente, sans montant mesuré, validable faux, prêt', () => {
  const r = M(meuble());
  assert.deepEqual(r.raisons, []);
  assert.equal(r.validable, false); assert.equal(r.pret, true);
  assert.deepEqual(r.en_attente, { nombre: 1, montant: 0, par_raison: [{ vu: TEXTE, nombre: 1, montant: 0, mesure: false }] });
});

test('cas 2 : une autre raison bloquante (achats de décembre) bloque toujours ; prêt faux', () => {
  const r = M(meuble([{ code: NOUVEAU }, { code: 'achats-de-decembre-non-lus' }])); // ancien code des achats : bloquant
  assert.ok(r.raisons.some((x) => x.vu === 'achats-de-decembre-non-lus'));
  assert.equal(r.validable, false); assert.equal(r.pret, false);
});

test('cas 3 : journal rangé avant le lot (ancien code) : bloquant et permanent, rien en attente', () => {
  const r = M(meuble([{ code: ANCIEN }]));
  const x = r.raisons.find((y) => y.vu === ANCIEN);
  assert.ok(x && x.permanent === true);
  assert.equal(r.en_attente.nombre, 0); assert.equal(r.validable, false); assert.equal(r.pret, false);
});

test('panne : ni l\'ancienne ni la nouvelle raison dans un journal LMNP : bloquant (signal absent = bloque)', () => {
  const r = M(meuble([]));
  assert.ok(r.raisons.some((x) => x.champ === '.journal.raisons[].code' && x.vu === 'opérations hors comptes suivis non dites'));
  assert.equal(r.validable, false); assert.equal(r.pret, false);
});

test('cas 4 : dépense hors comptes connue par un papier, écrite avec sa raison : jugée comme avant, jamais fondue dans la limite', () => {
  const v = meuble();
  au471(v, `A|${H('a')}|3`, ['charge-ou-immobilisation']); // inventé
  const r = M(v);
  assert.ok(r.raisons.some((x) => x.vu === 'compte d\'attente, choix comptable à faire'));
  assert.deepEqual(r.en_attente.par_raison.map((x) => x.vu), [TEXTE]);
  assert.equal(r.pret, false);
});

test('cas 5 : la limite ne s\'additionne jamais comme un montant ; le total reste celui des papiers mesurés', () => {
  const v = meuble();
  au471(v, `A|${H('a')}|4`, ['nature-non-lue']); // inventé
  const rech = { v: 1, requetes: 'q1', dossiers: true, pages_blanches: false, lignes: [{ id: `A|${H('a')}|4#0`, ligne: H('e'), etat: 'aucune-piece', complet: true, close: true, avec: 0 }] }; // inventé
  const r = sansLimiteB(jugerJournal({ entite: 'LMNP', an: AN, jour: APRES, a_jour: true, journal: v, comparaison: comparaison(), recherche: rech }, PF));
  assert.equal(r.en_attente.nombre, 2); assert.equal(r.en_attente.montant, 9); // inventé
  assert.equal(r.en_attente.par_raison.find((x) => x.vu === TEXTE).mesure, false);
  assert.equal(r.pret, true); assert.equal(r.validable, false);
});

test('cas 6 : journal de société : la limite n\'existe pas, rien en attente de plus', () => {
  const v = juste('societe', { ...attenduDe('FCI', AN, REGLAGES.journaux) });
  const r = jugerJournal({ entite: 'FCI', an: AN, jour: APRES, a_jour: true, journal: v }, REGLAGES);
  assert.ok(!r.en_attente.par_raison.some((x) => x.vu === TEXTE));
  assert.ok(!r.raisons.some((x) => x.vu === 'opérations hors comptes suivis non dites'));
});

test('codes et versions : nouveau code non bloquant pour la forme, ancien bloquant et permanent, connus des messages ; journal recalculé', () => {
  const c = FORME.journaux.lmnp.exigences['.journal.raisons[].code'];
  assert.equal(c.valeurs[NOUVEAU], 'N'); assert.equal(c.valeurs[ANCIEN], 'B');
  assert.ok(c.permanent.includes(ANCIEN) && !c.permanent.includes(NOUVEAU));
  assert.ok(RAISONS.includes(NOUVEAU) && RAISONS.includes(ANCIEN));
  assert.equal(VERSION_JOURNAL_LMNP, 'journal-lmnp-37'); // lot dates-pieces-cb-tva-1 : 36 → 37 ; // lot achats-decembre-carte-1 : 23 → 24 ; fusion virements-2026-1 : 24 → 25 ; fusion causes-rangees-2 : 25 → 26 ; lot dette-reglee-2 : 26 → 27
  assert.ok(LISTE.journaux.lmnp);
});
