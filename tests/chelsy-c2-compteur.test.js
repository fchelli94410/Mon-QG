// Lot chelsy-c2-compteur (28/12/2026, fiche docs/lancements/LOT-chelsy-c2-compteur.json, avis avant code M1 à M6) : compteur de
// l'étape 38 = justes / en attente d'un papier NOMMÉ (liste fermée config/liasse-attente.json, commune à toutes les sociétés) /
// bloquantes. Règle 2 des 8 règles (28/12) : un papier manquant ne bloque la fin d'aucune étape, il est mis en attente.
// Données inventées ; les textes des raisons sont rendus par les vraies constantes et les vrais fichiers (M4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { compterCases, idCase, LIASSE_CASES } from '../compta/faits/liasse-cases.js';
import { compterEtape38, LIASSE_ATTENTE, verifierAttente, decouperRaison } from '../compta/faits/liasse-etape38.js';
import { RAISONS_SCI, QUOI_SCI } from '../compta/faits/compte-sci.js';
import { RAISONS_TIERS } from '../compta/faits/notaire-tiers.js';
import { RAISONS as RAISONS_BANQUE } from '../compta/faits/banque-entite.js';
import { affectationN1 } from '../compta/faits/affectation.js';
import { jeuJur } from '../compta/faits/juridique.js';
import { preuvePvSci, RAISON_QP_CONTREPARTIE, PAPIER_QP_CONTREPARTIE, DECISION_PERTE } from '../compta/faits/od-fin.js';
import { casesEntite, VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';
import { journalDe } from '../compta/faits/journal.js';
import { LIASSE_IS } from '../api/_config.js';
import { chercherLiasseEntite } from '../api/_compta_liasse_entite.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';

const req = createRequire(import.meta.url);
const ENT = req('../config/journal-entites.json').entites;
const src = (/** @type {string} */ f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const AN = 2029; // inventé
const L = { cases: [{ formulaire: '2033-A', case: '010' }, { formulaire: '2033-A', case: '012' }, { formulaire: '2033-A', case: '014' }, { formulaire: '2033-B', case: '210' }] };
const [A, B, C, D] = L.cases.map((c) => idCase(c.formulaire, c.case));
const ap = (/** @type {string} */ raison) => ({ statut: 'a-prouver', raison });
const ok = { statut: 'juste' };
const e38 = (/** @type {any} */ statuts, /** @type {any} */ ctx = {}) => compterEtape38(statuts, L, ctx);
const etat = (/** @type {any} */ r, /** @type {string} */ id) => (r.bloquantes_ids.includes(id) ? 'bloquante' : r.papiers.some((/** @type {any} */ p) => p.cases_en_attente.includes(id)) ? 'attente' : 'autre');
const papiersDe = (/** @type {any} */ r, /** @type {string} */ id) => r.papiers.filter((/** @type {any} */ p) => p.cases.includes(id)).map((/** @type {any} */ p) => p.id).sort();
const somme = (/** @type {any} */ r) => assert.equal(r.justes + r.en_attente + r.bloquantes, r.total);
const SCI = (/** @type {string} */ detail) => `${QUOI_SCI('sci-x')} : ${RAISONS_SCI.HISTO(detail)}`; // identifiant inventé

test('c2c-1 : liste fermée commune, aucune clé par société, chargée et contrôlée', () => {
  const brut = req('../config/liasse-attente.json');
  assert.deepEqual(Object.keys(brut).filter((k) => !k.startsWith('_')).sort(), ['contextes', 'papiers', 'version']);
  const noms = Object.keys(ENT).map((k) => k.toLowerCase());
  const texte = JSON.stringify(brut).toLowerCase();
  for (const n of noms) assert.ok(!new RegExp(`"${n}"`).test(texte), `clé ou valeur propre à une société : ${n}`);
  assert.ok(LIASSE_ATTENTE.papiers.length >= 8);
  for (const p of LIASSE_ATTENTE.papiers) { assert.match(p.id, /^P-[A-Z0-9-]+$/); assert.ok(p.papier.trim() && p.source.trim()); }
  assert.deepEqual(LIASSE_ATTENTE.papiers.map((p) => p.id).sort(), ['P-AIDES-238BIS', 'P-ATTESTATION', 'P-BANQUE-TIERS', 'P-CONV-CC', 'P-CONV-DAT', 'P-FEC-HISTO', 'P-NOTAIRE', 'P-OPTION-IS', 'P-PRELEVEMENTS', 'P-PROVISIONS-ND', 'P-PV-APPROB', 'P-PV-SCI', 'P-RELEVES-BANQUE', 'P-SOUSCRIPTION', 'P-TVA-DECL', 'P-REGIME-ZONE', 'P-JEI', 'P-OUTREMER', 'P-TONNAGE', 'P-BREVETS', 'P-SIIC', 'P-39DECIES', 'P-TRANSFERT-DEFICITS', 'P-QP-CONTREPARTIE', 'P-APPEL-ASSUREUR', 'P-DECOMPTE-DETTE', 'P-PORTEFEUILLE', 'P-CREDIT-BAIL', 'P-IMMOS-VEHICULES', 'P-CI-OUTREMER', 'P-2033D-N1', 'P-CFE', 'P-DSN', 'P-GROUPE', 'P-PROD-IMMO', 'P-KBIS-A-JOUR'].sort()); // lot liasse-attente-cases-3 : dix papiers du groupe G3 ; lot chelsy-qp-prouve-1 : P-QP-PAIEMENT retiré (code mort) ; lot FCI-34-attente-cg-1 : deux papiers des lignes du compte d'attente ; lot chelsy-cc-sci-3 : P-QP-PAIEMENT
});

test('c2c-2 : liste illisible refusée au chargement (erreur claire)', () => {
  const bon = { version: 'v', papiers: [{ id: 'P-X', papier: 'p', source: 's', motifs: ['^a$'] }], contextes: [] };
  assert.doesNotThrow(() => verifierAttente(bon));
  assert.throws(() => verifierAttente(null), /liasse-attente/);
  assert.throws(() => verifierAttente({ ...bon, version: '' }), /version/);
  assert.throws(() => verifierAttente({ ...bon, papiers: [] }), /papiers/);
  assert.throws(() => verifierAttente({ ...bon, papiers: [{ ...bon.papiers[0], papier: ' ' }] }), /papier/);
  assert.throws(() => verifierAttente({ ...bon, papiers: [{ ...bon.papiers[0], source: '' }] }), /source/);
  assert.throws(() => verifierAttente({ ...bon, papiers: [bon.papiers[0], bon.papiers[0]] }), /double/);
  assert.throws(() => verifierAttente({ ...bon, papiers: [{ ...bon.papiers[0], motifs: ['^a('] }] }), /motif/);
  assert.throws(() => verifierAttente({ ...bon, papiers: [{ ...bon.papiers[0], motifs: ['a'] }] }), /ancré/);
  assert.throws(() => verifierAttente({ ...bon, papiers: [{ ...bon.papiers[0], motifs: [] }] }), /motif/);
  assert.throws(() => verifierAttente({ ...bon, fci: {} }), /clé/);
});

test('c2c-3 : découpage sur « ; » hors parenthèses et guillemets ; vide ou non texte = illisible', () => {
  assert.deepEqual(decouperRaison('a ; b (c ; d) ; « e ; f »'), ['a', 'b (c ; d)', '« e ; f »']);
  assert.equal(decouperRaison(''), null);
  assert.equal(decouperRaison('a ;  ; b'), null);
  assert.equal(decouperRaison(/** @type {any} */ (3)), null);
  const r = e38({ [A]: ap('a ; ; b'), [B]: { statut: 'a-prouver', raison: /** @type {any} */ (null) }, [C]: ok, [D]: ok });
  assert.deepEqual(r.bloquantes_ids.sort(), [A, B]);
});

test('c2c-4 : R-HISTO « FEC non rangé » sous ses trois formes = en attente (P-FEC-HISTO), le « ; » entre parenthèses ne coupe pas', () => {
  const formes = [
    'FEC 2027 non rangé ; FEC de 2024-2026 non lus (lecture arrêtée au premier exercice manquant)', // inventé
    'FEC 2027 non rangé ; FEC de 2026 non lus (lecture arrêtée au premier exercice manquant)', // inventé
    'FEC 2026 non rangé', // inventé
    'FEC de 2025-2027 non rangés', // inventé
    'FEC de 2027 non rangés', // inventé
    'FEC de 2025-2027 non rangés ; premier exercice lu (2028) ouvert débiteur sans solde ≤ 0 ensuite', // inventé
    `FEC ${AN - 1} non rangé : solde de départ de ${AN} non lu`
  ];
  for (const f of formes) {
    const r = e38({ [A]: ap(SCI(f)), [B]: ok, [C]: ok, [D]: ok });
    assert.equal(etat(r, A), 'attente', f); assert.deepEqual(papiersDe(r, A), ['P-FEC-HISTO']); somme(r);
  }
  // M4 : gabarits lus dans le vrai fichier (un changement de texte casse ce test)
  const s = src('compta/faits/compte-sci.js');
  for (const t of ['non rangé${arret > premier ? ` ; FEC de ${premier}${arret - 1 > premier ? `-${arret - 1}` : \'\'} non lus (lecture arrêtée au premier exercice manquant)` : \'\'}`', 'non rangés`', 'non rangé` : rupture || `FEC ${an - 1} sans lien avec le journal`} : solde de départ de ${an} non lu`',
    'RAISONS_SCI.HISTO(`FEC ${an - 1} non rangé : solde de départ de ${an} non lu`)', 'premier exercice lu (${segment[0].an}) ouvert débiteur sans solde ≤ 0 ensuite']) assert.ok(s.includes(t), t);
});

test('c2c-5 : autres détails R-HISTO = bloquants (jugement ou contrôle, pas un papier)', () => {
  for (const d of ['subdivision 4670001 de la SCI déjà mouvementée dans l\'exercice : solde de la SCI réparti, non jugé', // inventé
    `à-nouveau ${AN} du journal différent de la clôture du FEC ${AN - 1} pour le compte 4550001`, // inventé
    `FEC ${AN - 1} illisible pour le compte 4550001`, `compte 4550001 absent du FEC ${AN - 1} du cabinet : solde de départ non lu`, // inventé
    `à-nouveaux de ${AN} lus dans l'ouverture rangée, pas dans le FEC ${AN - 1} du cabinet : solde de départ du compte et de ses subdivisions non rapproché`,
    'solde de l\'historique différent du solde du journal', `chaîne des à-nouveaux rompue en ${AN - 2} : solde de départ de ${AN} non lu`,
    `FEC 2026 non rangé ; chaîne des à-nouveaux rompue en 2027 après le dernier solde ≤ 0 ; premier exercice lu (2027) ouvert débiteur sans solde ≤ 0 ensuite`, // inventé
    `premier exercice lu (2025) ouvert débiteur sans solde ≤ 0 ensuite`]) { // inventé
    const r = e38({ [A]: ap(SCI(d)), [B]: ok, [C]: ok, [D]: ok });
    assert.equal(etat(r, A), 'bloquante', d); somme(r);
  }
});

test('c2c-6 : conventions de config/journal-entites.json (lues, jamais recopiées) : contexte + papier = attente ; contexte seul = bloquant', () => {
  let vus = 0;
  for (const cfg of Object.values(ENT)) {
    const cap = /** @type {Record<string, string>} */ (cfg.comptes_a_prouver || {});
    for (const [n, r] of Object.entries(cap)) {
      const res = e38({ [A]: ap(`compte ${n} : ${r}`), [B]: ok, [C]: ok, [D]: ok }, { comptes_a_prouver: cap });
      if (/convention du DAT non rangée$/.test(r)) { assert.equal(etat(res, A), 'attente', n); assert.deepEqual(papiersDe(res, A), ['P-CONV-DAT']); vus++; }
      else if (/; convention non rangée$/.test(r)) { assert.equal(etat(res, A), 'attente', n); assert.deepEqual(papiersDe(res, A), ['P-CONV-CC']); vus++; }
      else assert.equal(etat(res, A), 'bloquante', n); // ex. quote-part de perte sans PV (FAIBLE : bloquant par défaut)
      // contexte seul, ou contexte d'un autre compte que « compte <n> : », ou sans le réglage : jamais en attente
      const ctx = decouperRaison(r)?.[0] || '';
      assert.equal(etat(e38({ [A]: ap(`compte ${n} : ${ctx}`), [B]: ok, [C]: ok, [D]: ok }, { comptes_a_prouver: cap }), A), 'bloquante');
      assert.equal(etat(e38({ [A]: ap(`${ctx} ; convention non rangée`), [B]: ok, [C]: ok, [D]: ok }, { comptes_a_prouver: cap }), A), 'bloquante');
      assert.equal(etat(e38({ [A]: ap(`compte ${n} : ${r}`), [B]: ok, [C]: ok, [D]: ok }), A), 'bloquante');
    }
  }
  assert.ok(vus >= 1, 'au moins une convention lue dans la config');
});

test('c2c-7 : deux raisons, un papier et « lot suivant » = bloquante, le papier reste cité', () => {
  const r = e38({ [A]: ap('convention non rangée ; immobilisations, amortissements, provisions, déficits : lot suivant'), [B]: ok, [C]: ok, [D]: ok });
  assert.equal(etat(r, A), 'bloquante'); assert.deepEqual(papiersDe(r, A), ['P-CONV-CC']);
  assert.deepEqual(r.papiers.find((/** @type {any} */ p) => p.id === 'P-CONV-CC').cases_en_attente, []);
  assert.deepEqual(r.segments_hors_liste, ['immobilisations, amortissements, provisions, déficits : lot suivant']);
  for (const x of ['aucune règle de compte pour cette case (config/liasse_is.json) : valeur non calculée', 'case sans compte (R6) : effectifs, valeur ajoutée, CVAE à lire sur pièce',
    'imposition en N-1 non contrôlée (2033-B N-1 non lue)', 'IS et récapitulation de la 2065 : lot C2-3', 'compte 2740001 crédité dans l\'année, classement possible en 2740001 / 2670001 (config alternatives) : remboursement = sortie d\'actif possible']) // inventé
    assert.equal(etat(e38({ [A]: ap(x), [B]: ok, [C]: ok, [D]: ok }), A), 'bloquante', x);
});

test('c2c-8 : « dépend de <case> à prouver » : même état que la case citée (règle du pire) ; absente ou boucle = bloquante', () => {
  let r = e38({ [A]: ap(`dépend de ${B} à prouver`), [B]: ap('convention du DAT non rangée'), [C]: ok, [D]: ok });
  assert.equal(etat(r, A), 'attente'); assert.deepEqual(papiersDe(r, A), ['P-CONV-DAT']); somme(r); assert.equal(r.en_attente, 2);
  r = e38({ [A]: ap(`dépend de ${B} à prouver ; convention non rangée`), [B]: ap('lot suivant'), [C]: ok, [D]: ok });
  assert.equal(etat(r, A), 'bloquante');
  r = e38({ [A]: ap(`dépend de ${B} à prouver`), [B]: { statut: 'ecart', raison: 'écart' }, [C]: ok, [D]: ok });
  assert.equal(etat(r, A), 'bloquante');
  r = e38({ [A]: ap('dépend de 2033-Z|999 à prouver ; convention non rangée'), [B]: ok, [C]: ok, [D]: ok });
  assert.equal(etat(r, A), 'bloquante');
  r = e38({ [A]: ap(`dépend de ${B} à prouver ; convention non rangée`), [B]: ap(`dépend de ${A} à prouver ; convention non rangée`), [C]: ok, [D]: ok });
  assert.deepEqual([etat(r, A), etat(r, B)], ['bloquante', 'bloquante']);
  r = e38({ [A]: ap(`dépend de ${B} à prouver`), [B]: ap(`dépend de ${C} à prouver`), [C]: ap('convention non rangée'), [D]: ap(`dépend de ${A} à prouver`) });
  assert.deepEqual([A, B, C, D].map((x) => etat(r, x)), ['attente', 'attente', 'attente', 'attente']); somme(r);
});

/** journal inventé : lignes à prouver et statuts du journal (M2) */
const J = (/** @type {any[]} */ lignes, /** @type {any[]} */ statuts = [], balance = /** @type {any} */ ({ '4550001': { statut: 'a-prouver' } }), ecritures = /** @type {any[]} */ ([])) => ({ balance, statuts, ecritures: [...ecritures, ...lignes.map((/** @type {any} */ y) => ({ num: y.num, source: y.source, lignes: [{ compte: y.compte, statut: 'a-prouver' }] }))], controles: { ok: true, a_prouver: lignes } }); // inventé ; chaque ligne à prouver a sa jambe dans les écritures, comme journal.js

test('c2c-9 : « compte <n> à prouver » (et « dépend de compte <n> à prouver ») : en attente si au moins une cause et toutes en attente', () => {
  const n = '4550001'; // inventé
  const L1 = { num: 'OD-1', source: 's1', compte: n, montant: 1, raison: RAISONS_TIERS.COUVERTURE }; // inventé
  for (const seg of [`compte ${n} à prouver`, `dépend de compte ${n} à prouver`]) {
    let r = e38({ [A]: ap(seg), [B]: ok, [C]: ok, [D]: ok }, { journal: J([L1]) });
    assert.equal(etat(r, A), 'attente', seg); assert.deepEqual(papiersDe(r, A), ['P-BANQUE-TIERS']);
    r = e38({ [A]: ap(seg), [B]: ok, [C]: ok, [D]: ok }, { journal: J([L1, { ...L1, source: 's2', raison: RAISONS_TIERS.ABSENT }]) });
    assert.equal(etat(r, A), 'bloquante', 'une ligne hors liste suffit');
    r = e38({ [A]: ap(seg), [B]: ok, [C]: ok, [D]: ok }, { journal: J([L1], [{ quoi: 'affectation du résultat de N-1', statut: 'a-prouver', raison: 'PV non lu (PV : PV approuvant les comptes de N-1 non rangé)', comptes: [n] }]) });
    assert.equal(etat(r, A), 'attente'); assert.deepEqual(papiersDe(r, A), ['P-BANQUE-TIERS', 'P-PV-APPROB']);
    r = e38({ [A]: ap(seg), [B]: ok, [C]: ok, [D]: ok }, { journal: J([L1], [{ quoi: 'frais sur titres', statut: 'a-prouver', raison: 'x', comptes: [n] }]) });
    assert.equal(etat(r, A), 'bloquante');
    assert.equal(etat(e38({ [A]: ap(seg), [B]: ok, [C]: ok, [D]: ok }, { journal: J([]) }), A), 'bloquante', 'aucune cause trouvée : jamais vrai par vide');
    assert.equal(etat(e38({ [A]: ap(seg), [B]: ok, [C]: ok, [D]: ok }, { journal: J([L1], [], { [n]: { statut: 'repris-n-1' } }) }), A), 'bloquante', 'compte repris');
    assert.equal(etat(e38({ [A]: ap(seg), [B]: ok, [C]: ok, [D]: ok }, { journal: J([L1], [], {}) }), A), 'bloquante', 'compte absent de la balance');
    assert.equal(etat(e38({ [A]: ap(seg), [B]: ok, [C]: ok, [D]: ok }), A), 'bloquante', 'journal absent');
  }
});

test('c2c-10 : raisons du tiers et de la banque : M1 (NON_LUE bloquante), ABSENT et aucune(n) bloquantes, COUVERTURE et LISTE en attente', () => {
  const n = '4550001'; // inventé
  const avec = (/** @type {string} */ raison) => e38({ [A]: ap(`compte ${n} à prouver`), [B]: ok, [C]: ok, [D]: ok }, { journal: J([{ num: 'x', source: 's', compte: n, montant: 1, raison }]) }); // inventé
  for (const k of ['NON_LUE', 'ILLISIBLE', 'JOINT', 'ABSENT', 'AMBIGU', 'PARTIELLE', 'PLUSIEURS', 'CROISEES', 'AUTRE_COMPTA', 'QUALITE']) assert.equal(etat(avec(/** @type {any} */ (RAISONS_TIERS)[k]), A), 'bloquante', k);
  assert.equal(etat(avec(RAISONS_TIERS.aucune(30)), A), 'bloquante');
  assert.deepEqual(papiersDe(avec(RAISONS_TIERS.COUVERTURE), A), ['P-BANQUE-TIERS']);
  assert.deepEqual(papiersDe(avec(RAISONS_TIERS.LISTE), A), ['P-ATTESTATION']);
  assert.equal(etat(avec(RAISONS_TIERS.LISTE), A), 'attente');
  assert.deepEqual(papiersDe(avec(RAISONS_BANQUE[16]), A), ['P-NOTAIRE']); assert.equal(etat(avec(RAISONS_BANQUE[16]), A), 'attente');
  for (const f of [10, 12, 13, 15]) assert.equal(etat(avec(RAISONS_BANQUE[/** @type {10} */ (f)]), A), 'bloquante', `famille ${f} (FAIBLE)`);
});

test('c2c-11 : PV (affectation, SCI) : textes rendus par les vraies fonctions', () => {
  const aff = affectationN1({ an: AN, cfg: /** @type {any} */ ({ benefice: '1', perte: '2', report: { crediteur: '3', debiteur: '4' }, comptes: [] }), jur: null, ouverture: {} }).statut;
  assert.equal(etat(e38({ [A]: ap(`${aff.quoi} : ${aff.raison}`), [B]: ok, [C]: ok, [D]: ok }), A), 'bloquante', 'jeu jur absent : rien n\'a été cherché');
  const aff2 = affectationN1({ an: AN, cfg: /** @type {any} */ ({ benefice: '1', perte: '2', report: { crediteur: '3', debiteur: '4' }, comptes: [] }), jur: { a_prouver: ['PV : PV approuvant les comptes de N-1 non rangé'] }, ouverture: {} }).statut;
  assert.deepEqual(papiersDe(e38({ [A]: ap(`${aff2.quoi} : ${aff2.raison}`), [B]: ok, [C]: ok, [D]: ok }), A), ['P-PV-APPROB']);
  const aff3 = affectationN1({ an: AN, cfg: /** @type {any} */ ({ benefice: '1', perte: '2', report: { crediteur: '3', debiteur: '4' }, comptes: [] }), jur: { a_prouver: ['PV de l\'AG non rangé ; second motif'] }, ouverture: {} }).statut;
  assert.equal(etat(e38({ [A]: ap(`${aff3.quoi} : ${aff3.raison}`), [B]: ok, [C]: ok, [D]: ok }), A), 'bloquante', 'parenthèse autre que « non rangé »');
  const pv = preuvePvSci({ an: AN, s: { pv: {} }, x: {}, qp: 1, pvSci: [], entite: 'e', fecN1: null, alternatives: {}, comptes: { produit: '1', charge: '2' }, maintenant: new Date('2030-01-01') });
  assert.equal(pv.ok, false);
  const seg = `quote-part SCI sci-x : aucune écriture (sans PV d'attribution lu et prouvé) : ${/** @type {any} */ (pv).raison} ; à fournir : PV d'attribution de l'AG ${AN} sur les comptes ${AN - 1}`;
  let r = e38({ [A]: ap(seg), [B]: ok, [C]: ok, [D]: ok });
  assert.equal(etat(r, A), 'attente'); assert.deepEqual(papiersDe(r, A), ['P-PV-SCI']);
  r = e38({ [A]: ap(`${seg}, statuts de la SCI`), [B]: ok, [C]: ok, [D]: ok });
  assert.equal(etat(r, A), 'attente');
  r = e38({ [A]: ap(`${seg}, ${DECISION_PERTE}`), [B]: ok, [C]: ok, [D]: ok }); // lot chelsy-pv-sci3-4 : segment de perte renommé, toujours bloquant
  assert.equal(etat(r, A), 'bloquante');
  // gabarits lus dans les vrais fichiers
  const o = src('compta/faits/od-fin.js'), j = src('compta/faits/journal-entite.js'), c = src('compta/faits/corrections-fiscales.js');
  for (const t of ['`aucune écriture (sans PV d\'attribution lu et prouvé) : ${echec} ; ${aFournirSci(s, an, echec, lu, qp)}`', 'm.push(`PV d\'attribution de l\'AG ${an} sur les comptes ${an - 1}`)', 'm.push(\'statuts de la SCI\')', '`à fournir : ${m.join(\', \')}`']) assert.ok(o.includes(t), t);
  assert.ok(j.includes('quoi: `quote-part SCI ${s.sci}`'));
  assert.ok(c.includes('`PV de l\'AG ${an} sur les comptes ${an - 1} de la SCI non lu (exercice de rattachement)`'));
  assert.equal(etat(e38({ [A]: ap(`PV de l'AG ${AN} sur les comptes ${AN - 1} de la SCI non lu (exercice de rattachement)`), [B]: ok, [C]: ok, [D]: ok }), A), 'attente');
  assert.ok(src('compta/faits/banque-entite.js').includes('16: \'notaire ou dépôt au Trésor : acte, décompte ou reçu non relié\''));
});

test('c2c-12 : pieceManque (M5) : vaut papier seulement si son cas est dans la liste ; sinon la raison texte seule compte', () => {
  const n = '4550001'; // inventé
  const ligne = { num: 'x', source: 'don-1', compte: n, montant: 1, raison: 'reçu lu par IA' };
  const ecr = [{ source: 'don-1', pieceManque: { cas: 'lecture-ia', papier: 'reçu fiscal' } }];
  assert.equal(etat(e38({ [A]: ap(`compte ${n} à prouver`), [B]: ok, [C]: ok, [D]: ok }, { journal: J([ligne], [], undefined, ecr) }), A), 'bloquante');
  const liste = verifierAttente({ version: 'v', papiers: [{ id: 'P-RECU', papier: 'reçu fiscal', source: 's', motifs: ['^jamais$'], cas_piece_manque: ['lecture-ia'] }], contextes: [] });
  const r = e38({ [A]: ap(`compte ${n} à prouver`), [B]: ok, [C]: ok, [D]: ok }, { journal: J([ligne], [], undefined, ecr), attente: liste });
  assert.equal(etat(r, A), 'attente'); assert.deepEqual(papiersDe(r, A), ['P-RECU']);
  assert.deepEqual(LIASSE_ATTENTE.papiers.flatMap((p) => p.cas_piece_manque || []).sort(), ['attente-appel-assureur', 'attente-decompte-dette'], 'seuls les cas des lignes du compte d\'attente sont listés (lot FCI-34-attente-cg-1) ; lecture-ia jamais');
});

test('c2c-13 : statuts autres que juste et à prouver = bloquants ; juste compté une fois ; champs anciens inchangés', () => {
  for (const s of ['ecart', 'illisible', 'erreur-cabinet', 'repris-n-1']) {
    const r = e38({ [A]: { statut: s, raison: 'convention non rangée' }, [B]: ok, [C]: ok, [D]: ok });
    assert.equal(etat(r, A), 'bloquante', s); somme(r);
  }
  const st = { [A]: ok, [B]: ap('convention non rangée'), [C]: ap('x'), '2031|1': ok };
  const t = compterCases(st, L);
  assert.deepEqual(Object.keys(t).sort(), ['affichage', 'hors_liste', 'justes', 'sans_raison', 'total']);
  assert.deepEqual([t.justes, t.total, t.affichage], [1, 4, '1 sur 4']); assert.deepEqual(t.sans_raison, [D]); assert.deepEqual(t.hors_liste, ['2031|1']);
  const e = compterEtape38(st, L);
  assert.deepEqual([e.justes, e.en_attente, e.bloquantes, e.total], [1, 1, 2, 4]);
  assert.equal(e.affichage, '2 sur 4 (1 justes, 1 en attente d\'un papier, 2 bloquantes)');
  assert.deepEqual(e.bloquantes_ids, [C, D]); assert.equal(e.liste, LIASSE_ATTENTE.version);
  assert.deepEqual(e.papiers, [{ id: 'P-CONV-CC', papier: LIASSE_ATTENTE.papiers.find((p) => p.id === 'P-CONV-CC')?.papier, cases: [B], cases_en_attente: [B] }]);
});

test('c2c-14 : segments hors liste : gabarit sans nombre ni identifiant de SCI, une fois chacun', () => {
  const r = e38({ [A]: ap('compte 6060001 : x ; compte SCI abc : à prouver : y'), [B]: ap('compte 6060002 : x'), [C]: ok, [D]: ok }); // inventé
  assert.deepEqual(r.segments_hors_liste, ['compte <n> : x', 'compte SCI <id> : à prouver : y']);
});

/** journal inventé pour casesEntite : un compte de bilan à prouver par une convention, une SCI en R-HISTO */
const journalInv = () => ({
  balance: { '101300': { debit: 0, credit: 100000, solde: -100000, statut: 'prouve' }, '512000': { debit: 100000, credit: 0, solde: 100000, statut: 'prouve' } }, // inventé
  statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [] }, ecritures: []
});

test('c2c-15 : FCI et Chelsy, même liste : même objet et même étape 38 pour les mêmes raisons', () => {
  const sorties = ['FCI', 'CHELSY'].map((E) => {
    const cfg = journalDe(E);
    assert.ok(cfg, E);
    const r = casesEntite({ an: AN, cfg: { ...cfg, comptes: {}, comptes_a_prouver: {}, alternatives: {} }, journal: journalInv(), liasse: null, regles: LIASSE_IS });
    assert.equal(r.compteur.etape38.liste, LIASSE_ATTENTE.version); somme(r.compteur.etape38);
    assert.equal(r.compteur.etape38.total, LIASSE_CASES.cases.length); assert.equal(r.compteur.etape38.justes, r.compteur.justes);
    return r.compteur.etape38;
  });
  assert.deepEqual(sorties[0], sorties[1]);
  const st = { [A]: ap(SCI('FEC 2026 non rangé')), [B]: ap('convention non rangée'), [C]: ap('lot suivant'), [D]: ok }; // inventé
  assert.deepEqual(compterEtape38(st, L, { comptes_a_prouver: {} }), compterEtape38(st, L, { comptes_a_prouver: {} }));
  assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-45');
  assert.ok(!src('compta/faits/liasse-entite.js').includes('liasse-attente'), 'aucune liste propre au calcul d\'une société');
});

test('c2c-16 : casesEntite passe journal et réglage au compteur (référence de compte résolue sur le journal du calcul)', () => {
  const j = journalInv();
  const r = casesEntite({ an: AN, cfg: { comptes: {}, comptes_a_prouver: {}, alternatives: {} }, journal: j, liasse: null, regles: LIASSE_IS });
  const ids = Object.keys(r.cases);
  assert.equal(r.compteur.etape38.total, ids.length);
  // aucune case « en attente » sans papier listé
  for (const p of r.compteur.etape38.papiers) assert.ok(LIASSE_ATTENTE.papiers.some((x) => x.id === p.id));
});

test('c2c-17 : jeu périmé : étape 38 « calcul à refaire », aucune case dite en attente', async () => {
  const faits = creerFaits(stockageMemoire());
  /** @type {[string, any][]} */ const p = [];
  const jeu = (/** @type {string} */ mot, /** @type {any} */ c, /** @type {string} */ t) => { const k = cleJeu(mot, 2025, c); p.push([k, c], [cleFin(mot, 2025, new Date(t)), { jeu: k }]); return k; };
  const kj = jeu('journal-chelsy', { v: 1 }, '2026-01-02T00:00:00Z'), kl = jeu('liasse-chelsy', { v: 1 }, '2026-01-02T00:00:00Z');
  const e = { justes: 0, en_attente: 1, bloquantes: 0, total: 1, affichage: '1 sur 1', papiers: [{ id: 'P-CONV-CC', papier: 'p', cases: ['2033-A|010'], cases_en_attente: ['2033-A|010'] }], bloquantes_ids: [], segments_hors_liste: [], liste: 'v' };
  jeu('liasse-appli-chelsy', { version_code: VERSION_LIASSE_ENTITE, sources: { journal: kj, liasse: kl }, cases: {}, compteur: { justes: 0, total: 1, etape38: e } }, '2026-01-03T00:00:00Z');
  jeu('journal-chelsy', { v: 2 }, '2026-01-04T00:00:00Z');
  await faits.ajouter(p);
  const r = await chercherLiasseEntite(2025, 'chelsy', {}, '', faits, null);
  assert.equal(r.enPlus.a_jour, false);
  assert.equal(r.enPlus.compteur.etape38.a_jour, false); assert.match(r.enPlus.compteur.etape38.affichage, /calcul à refaire/);
  assert.equal(r.enPlus.compteur.etape38.en_attente, null); assert.deepEqual(r.enPlus.compteur.etape38.papiers, []);
  assert.equal(r.enPlus.compteur.justes, 0);
});

test('c2c-18 : validation du journal hors lot', () => {
  assert.ok(!src('compta/faits/liasse-etape38.js').includes('journal-validable'));
  // le compteur « N sur N » et l'empreinte du juge de la plaquette (liasse-cases.js) ne changent pas
  assert.ok(!src('compta/faits/liasse-cases.js').includes('etape38'));
});

// Correction de la relecture du 28/12/2026 (GRAVE G1, MOYEN M-a, FAIBLE)
const CFG_AFF = /** @type {any} */ ({ benefice: '1', perte: '2', report: { crediteur: '3', debiteur: '4' }, comptes: [] }); // inventé
const SHA = 'a'.repeat(64), SHA2 = 'b'.repeat(64), SIREN = '000000001'; // inventé
const NOM = `${AN}-05-01 PV AG`; // inventé
const BONS = { siren: SIREN, date_ag: `${AN}-05-01`, clos: AN - 1, sens: 'benefice', resultat: 100, arrondi: 'centime', nb: 0 }; // inventé
const pvLu = (/** @type {string} */ nom, /** @type {any} */ champs, sha = SHA) => ({ doc: /** @type {[string, any]} */ ([`doc:${sha}`, {}]), nom, faits: /** @type {[string, any][]} */ (champs ? [['f1', { champs: { piece: 'pv', modele: 'resolutions', ...champs } }]] : []) });
const signe = (/** @type {string} */ sha, /** @type {string} */ date) => ({ sha256: sha, date_vue: date, source: 'vu à l\'image' }); // inventé
const cfgJur = (/** @type {any} */ x = {}) => ({ siren_entite: SIREN, motifs: { pv: /PV/u }, signes_pv: [signe(SHA, `${AN}-05-02`), signe(SHA2, `${AN}-05-02`)], ...x });
const raisonAff = (/** @type {any} */ lus, /** @type {any} */ cfg) => {
  const jur = jeuJur(lus, AN, cfg, 'v', new Date(`${AN + 2}-01-01`));
  const s = affectationN1({ an: AN, cfg: CFG_AFF, jur, ouverture: {} }).statut;
  return { jur, texte: `${s.quoi} : ${s.raison}` };
};

test('c2c-19 (G1) : P-PV-APPROB = seule forme « PV approuvant les comptes de N-1 non rangé » ; toute autre ligne PV de juridique.js reste bloquante', () => {
  // témoin : le PV inventé est bon (aucune ligne à prouver), donc chaque cas ci-dessous ne change qu'un point
  assert.ok(raisonAff([pvLu(NOM, BONS)], cfgJur()).jur.pv_affectation, 'PV témoin lu');
  const seul = raisonAff([], cfgJur());
  assert.equal(seul.texte, 'affectation du résultat de N-1 : PV non lu (PV : PV approuvant les comptes de N-1 non rangé)');
  let r = e38({ [A]: ap(seul.texte), [B]: ok, [C]: ok, [D]: ok });
  assert.equal(etat(r, A), 'attente'); assert.deepEqual(papiersDe(r, A), ['P-PV-APPROB']);
  /** @type {[string, any[], any, RegExp][]} */ const cas = [
    ['modèle inconnu', [pvLu(NOM, BONS)], cfgJur({ modele_pv: 'autre' }), /modèle de PV inconnu en config/],
    ['aucun fait lu', [pvLu(NOM, null)], cfgJur(), /: aucun fait lu/],
    ['refus de lecture', [pvLu(NOM, { ...BONS, refus: 'affectation : résultat nul' })], cfgJur(), /affectation : résultat nul/],
    ['exercice clos non lu', [pvLu(NOM, { ...BONS, clos: null })], cfgJur(), /exercice clos non lu/],
    ['SIREN non réglé', [pvLu(NOM, BONS)], cfgJur({ siren_entite: undefined }), /SIREN de l'entité non réglé en config/],
    ['SIREN différent', [pvLu(NOM, { ...BONS, siren: '000000002' })], cfgJur(), /SIREN imprimé différent/], // inventé
    ['date différente', [pvLu(NOM, { ...BONS, date_ag: `${AN}-05-03` })], cfgJur({ signes_pv: [signe(SHA, `${AN}-05-04`)] }), /date du nom différente/],
    ['assemblée hors exercice', [pvLu(`${AN + 1}-01-10 PV AG`, { ...BONS, date_ag: `${AN + 1}-01-10` })], cfgJur({ signes_pv: [signe(SHA, `${AN + 1}-01-11`)] }), /assemblée tenue hors de l'exercice/],
    ['signature non vue', [pvLu(NOM, BONS)], cfgJur({ signes_pv: [] }), /signature non vue/],
    ['deux PV', [pvLu(NOM, BONS), pvLu(`${AN}-06-01 PV AG`, { ...BONS, date_ag: `${AN}-06-01` }, SHA2)], cfgJur({ signes_pv: [signe(SHA, `${AN}-05-02`), signe(SHA2, `${AN}-06-02`)] }), /deux PV ou plus/],
    ['jeu jur sans motif pv', [pvLu(NOM, BONS)], cfgJur({ motifs: {} }), /^affectation du résultat de N-1 : PV non lu$/]
  ];
  for (const [nom, lus, cfg, attendu] of cas) {
    const { jur, texte } = raisonAff(lus, cfg);
    assert.equal(jur.pv_affectation, null, nom); assert.match(texte, attendu, nom);
    r = e38({ [A]: ap(texte), [B]: ok, [C]: ok, [D]: ok });
    assert.equal(etat(r, A), 'bloquante', nom); assert.deepEqual(papiersDe(r, A), [], nom);
  }
  // jeu jur absent ; « non rangé » collé à une autre ligne dans la parenthèse
  assert.equal(etat(e38({ [A]: ap(affectationN1({ an: AN, cfg: CFG_AFF, jur: null, ouverture: {} }).statut.raison), [B]: ok, [C]: ok, [D]: ok }), A), 'bloquante');
  for (const t of ['affectation du résultat de N-1 : PV non lu (PV : PV approuvant les comptes de N-1 non rangé ; PV : x : aucun fait lu)', 'affectation du résultat de N-1 : PV non lu ()', 'affectation du résultat de N-1 : PV non lu (PV : PV approuvant les comptes de N-1 non rangé) x'])
    assert.equal(etat(e38({ [A]: ap(t), [B]: ok, [C]: ok, [D]: ok }), A), 'bloquante', t);
  // aucun motif ouvert : ni « .+ » ni « .* » (tout texte libre est borné par des classes sans « : » ni « ; »)
  for (const p of LIASSE_ATTENTE.papiers) for (const m of p.motifs) assert.ok(!/(^|[^\\])\.[+*]/.test(m), `${p.id} : motif ouvert ${m}`);
});

/** réglage inventé du même type que celui d'une société réelle : un dépôt à terme et une avance en compte courant, chacun avec son alternative */
const DAT = '5120099', CC = '4550099'; // inventé
const CAP = { [DAT]: `dépôt à terme : sous-compte ${DAT} si retrait anticipé possible, 5080099 sinon ; convention du DAT non rangée`, [CC]: `avance en compte courant : ${CC} si la société en face est associée, 2670099 si participation ; convention non rangée` }; // inventé
const CFG_REEL = { comptes: { b: '5120001' }, comptes_a_prouver: CAP, alternatives: { [DAT]: ['5080099'], [CC]: ['2670099'] } }; // inventé
const journalReel = (/** @type {any[]} */ lignes = [], /** @type {any} */ balance = {}) => ({
  balance: { '1013000': { debit: 0, credit: 300, solde: -300, statut: 'prouve' }, '5120001': { debit: 100, credit: 0, solde: 100, statut: 'prouve' }, // inventé
    [DAT]: { debit: 100, credit: 0, solde: 100, statut: 'a-prouver', raison: CAP[DAT] }, [CC]: { debit: 100, credit: 0, solde: 100, statut: 'a-prouver', raison: CAP[CC] }, ...balance }, // raison posée comme journal-entite.js (comptes_a_prouver)
  statuts: [], ecritures: lignes.map((y) => ({ num: y.num, source: y.source, lignes: [{ compte: y.compte, statut: 'a-prouver' }] })),
  controles: { ok: true, a_prouver: lignes, soldes_banque: [{ compte: 'b', date: `${AN}-12-31`, egal: true }] }
});
/** cases du compte lui-même (« compte <n> à prouver » + contexte + papier) et de l'alternative (contexte + papier) */
const casesDe = (/** @type {any} */ r, /** @type {string} */ n) => {
  const propre = [], alt = [];
  for (const [id, x] of Object.entries(/** @type {Record<string, any>} */ (r.cases))) {
    if (x.statut !== 'a-prouver') continue;
    const s = decouperRaison(x.raison) || [];
    const reste = s.filter((y) => y !== `compte ${n} à prouver` && !y.startsWith(`compte ${n} : `) && !/^convention (du DAT )?non rangée$/.test(y));
    if (reste.length || !s.some((y) => y.startsWith(`compte ${n} : `))) continue;
    (s.includes(`compte ${n} à prouver`) ? propre : alt).push(id);
  }
  return { propre, alt };
};

test('c2c-20 (M-a) : réglage réaliste (DAT + compte courant) : la case du compte en attente comme celle de l\'alternative', () => {
  const variantes = /** @type {[string, any][]} */ ([
    ['raison de config seule (balance)', journalReel()],
    ['jambes de reprise-n1-2 (raison de config sans « compte <n> : »)', journalReel([{ num: 'AN-1', source: 'ouv-1', compte: DAT, montant: 100, raison: CAP[DAT] }, { num: 'AN-2', source: 'ouv-2', compte: CC, montant: 100, raison: CAP[CC] }])] // inventé
  ]);
  for (const [nom, journal] of variantes) {
    const r = casesEntite({ an: AN, cfg: CFG_REEL, journal, liasse: null, regles: LIASSE_IS });
    for (const [n, pid] of [[DAT, 'P-CONV-DAT'], [CC, 'P-CONV-CC']]) {
      const { propre, alt } = casesDe(r, n);
      assert.ok(propre.length && alt.length, `${nom} ${n} : cases trouvées`);
      for (const id of [...propre, ...alt]) { assert.equal(etat(r.compteur.etape38, id), 'attente', `${nom} ${n} ${id}`); assert.deepEqual(papiersDe(r.compteur.etape38, id), [pid]); }
    }
  }
  // une jambe du compte hors liste suffit à bloquer ; la raison de config d'un compte ne vaut pas pour un autre compte
  const bloque = casesEntite({ an: AN, cfg: CFG_REEL, journal: journalReel([{ num: 'OD-1', source: 's1', compte: DAT, montant: 1, raison: RAISONS_TIERS.ABSENT }]), liasse: null, regles: LIASSE_IS });
  for (const id of casesDe(bloque, DAT).propre) assert.equal(etat(bloque.compteur.etape38, id), 'bloquante', id);
  const autre = '4550098'; // inventé
  const j = J([{ num: 'AN-3', source: 'ouv-3', compte: autre, montant: 1, raison: CAP[CC] }], [], { [autre]: { statut: 'a-prouver' } });
  assert.equal(etat(e38({ [A]: ap(`compte ${autre} à prouver`), [B]: ok, [C]: ok, [D]: ok }, { journal: j, comptes_a_prouver: CAP }), A), 'bloquante', 'contexte d\'un autre compte');
  // raison de config sans papier (contexte seul) : jamais en attente
  const n = '4550097', cap = { [n]: 'avance en compte courant : classement selon la nature' }; // inventé
  assert.equal(etat(e38({ [A]: ap(`compte ${n} à prouver`), [B]: ok, [C]: ok, [D]: ok }, { journal: J([], [], { [n]: { statut: 'a-prouver', raison: cap[n] } }), comptes_a_prouver: cap }), A), 'bloquante');
  // raison de balance absente du réglage : jugée comme texte (hors liste = bloquante)
  assert.equal(etat(e38({ [A]: ap(`compte ${n} à prouver`), [B]: ok, [C]: ok, [D]: ok }, { journal: J([], [], { [n]: { statut: 'a-prouver', raison: 'autre chose ; convention non rangée' } }), comptes_a_prouver: {} }), A), 'bloquante');
});

test('c2c-21 (FAIBLE) : case citée hors liste commune = bloquante ; statut de la jambe regardé', () => {
  const hors = '2033-A|999'; // absente de L
  assert.equal(etat(e38({ [A]: ap(`dépend de ${hors} à prouver`), [B]: ok, [C]: ok, [D]: ok, [hors]: ap('convention non rangée') }), A), 'bloquante');
  const n = '4550001', L1 = { num: 'OD-1', source: 's1', compte: n, montant: 1, raison: RAISONS_TIERS.COUVERTURE }; // inventé
  const avec = (/** @type {any[]} */ ecritures) => etat(e38({ [A]: ap(`compte ${n} à prouver`), [B]: ok, [C]: ok, [D]: ok }, { journal: { balance: { [n]: { statut: 'a-prouver' } }, statuts: [], ecritures, controles: { ok: true, a_prouver: [L1] } } }), A);
  assert.equal(avec([{ num: 'OD-1', source: 's1', lignes: [{ compte: n, statut: 'a-prouver' }] }]), 'attente');
  for (const st of ['ecart', 'illisible', 'erreur-cabinet', 'repris-n-1', undefined]) assert.equal(avec([{ num: 'OD-1', source: 's1', lignes: [{ compte: n, statut: st }] }]), 'bloquante', String(st));
  assert.equal(avec([]), 'bloquante', 'jambe introuvable dans les écritures');
});

test('c2c-22 (M-b) : PV rangé mais écarté = dit et bloquant, jamais « PV approuvant les comptes de N-1 non rangé »', () => {
  const NON_RANGE = 'affectation du résultat de N-1 : PV non lu (PV : PV approuvant les comptes de N-1 non rangé)';
  const SANS = 'PV AG sans date'; // inventé
  /** @type {[string, any[], any, RegExp][]} */ const cas = [
    ['(a) nom sans date, aucun fait lu', [pvLu(SANS, null)], cfgJur(), /PV : PV AG sans date : nom sans date de l'exercice/],
    ['(a) nom sans date, PV d\'un autre exercice lu', [pvLu(SANS, { ...BONS, clos: AN - 2 })], cfgJur(), /PV : PV AG sans date : nom sans date de l'exercice/],
    ['(b) nom sans date, fait d\'un autre modèle', [pvLu(SANS, { ...BONS, modele: 'decisions' })], cfgJur(), /PV : PV AG sans date : .*autre modèle de PV que la config/],
    ['(b) nom daté hors exercice, fait de N-1 d\'un autre modèle', [pvLu(`${AN - 1}-12-20 PV AG`, { ...BONS, modele: 'decisions', date_ag: `${AN - 1}-12-20` })], cfgJur(), /autre modèle de PV que la config \(« decisions »\)/], // inventé
    ['(c) nom qui passe deux motifs', [pvLu(NOM, BONS)], cfgJur({ motifs: { pv: /PV/u, statuts: /AG/u } }), /pièce dont le nom passe deux motifs \(statuts et pv\) : ignorée/]
  ];
  for (const [nom, lus, cfg, attendu] of cas) {
    const { jur, texte } = raisonAff(lus, cfg);
    assert.equal(jur.pv_affectation, null, nom); assert.notEqual(texte, NON_RANGE, nom); assert.match(texte, attendu, nom);
    const r = e38({ [A]: ap(texte), [B]: ok, [C]: ok, [D]: ok });
    assert.equal(etat(r, A), 'bloquante', nom); assert.deepEqual(papiersDe(r, A), [], nom);
  }
  // non-régression : PV daté d'un autre exercice (celui de N-2) toujours écarté sans rien dire ; deux motifs sans pv hors de la parenthèse
  assert.equal(raisonAff([pvLu(`${AN - 1}-06-01 PV AG`, { ...BONS, date_ag: `${AN - 1}-06-01`, clos: AN - 2 })], cfgJur()).texte, NON_RANGE); // inventé
  const autres = raisonAff([{ ...pvLu('statuts attestation', null) }], cfgJur({ motifs: { pv: /PV/u, statuts: /statuts/u, attestation: /attestation/u } })); // inventé
  assert.match(autres.jur.a_prouver.join(' | '), /deux motifs \(attestation et statuts\)/); assert.equal(autres.texte, NON_RANGE);
});

test('c2c-23 (liasse-attente-cases-2) : contexte lié = texte exact + papiers permis sur la même case ; jamais compté comme papier', () => {
  const liste = verifierAttente({ version: 'v', papiers: [{ id: 'P-A', papier: 'a', source: 's', motifs: ['^papier a$'] }, { id: 'P-B', papier: 'b', source: 's', motifs: ['^papier b$'] }],
    contextes: [{ id: 'C-LIE', textes: ['texte lié'], papiers: ['P-A'] }] });
  const r = (/** @type {string} */ raison) => compterEtape38({ [A]: ap(raison), [B]: ok, [C]: ok, [D]: ok }, L, { attente: liste });
  assert.deepEqual([r('papier a ; texte lié').en_attente, r('papier a ; texte lié').papiers.map((/** @type {any} */ p) => p.id)], [1, ['P-A']]);
  assert.equal(r('texte lié').bloquantes, 1); // seul : jamais un papier
  assert.equal(r('papier b ; texte lié').bloquantes, 1); // papier non permis
  assert.equal(r('papier a ; texte lié.').bloquantes, 1); // texte exact seulement
  assert.equal(r('papier a ; texte lié ; autre').bloquantes, 1);
  // papier permis seulement par une case citée (« dépend de ») : pas sur la même case, bloquante
  const s = compterEtape38({ [A]: ap(`texte lié ; dépend de ${B} à prouver`), [B]: ap('papier a'), [C]: ok, [D]: ok }, L, { attente: liste });
  assert.ok(s.bloquantes_ids.includes(A));
});

test('c2c-24 (liasse-attente-cases-2) : contexte lié illisible refusé au chargement', () => {
  const p = [{ id: 'P-A', papier: 'a', source: 's', motifs: ['^a$'] }];
  const v = (/** @type {any} */ c) => verifierAttente({ version: 'v', papiers: p, contextes: [c] });
  assert.doesNotThrow(() => v({ id: 'C-X', textes: ['t'], papiers: ['P-A'] }));
  assert.doesNotThrow(() => v({ id: 'C-ALTERNATIVE', forme: 'compte <n> : <partie>', source: 's' }));
  assert.throws(() => v({ id: 'C-X', textes: [], papiers: ['P-A'] }), /contexte/);
  assert.throws(() => v({ id: 'C-X', textes: [' '], papiers: ['P-A'] }), /contexte/);
  assert.throws(() => v({ id: 'C-X', textes: ['t'], papiers: [] }), /contexte/);
  assert.throws(() => v({ id: 'C-X', textes: ['t'], papiers: ['P-INCONNU'] }), /inconnu/);
  assert.throws(() => v({ id: 'C-X' }), /contexte/);
  assert.throws(() => v({ id: 'x', textes: ['t'], papiers: ['P-A'] }), /contexte/);
  assert.throws(() => verifierAttente({ version: 'v', papiers: p, contextes: [{ id: 'C-X', textes: ['t'], papiers: ['P-A'] }, { id: 'C-Y', textes: ['t'], papiers: ['P-A'] }] }), /double/);
  assert.throws(() => verifierAttente({ version: 'v', papiers: p, contextes: [{ id: 'C-X', textes: ['a'], papiers: ['P-A'] }] }), /papier/); // texte qui serait aussi un papier
});

test('c2c-qp (lot chelsy-notaire-ordre-2) : papier P-QP-CONTREPARTIE rendu par la vraie constante, segments fixes de la raison en contexte lié ; preuve du PV en contexte lié (lot chelsy-qp-preuve-pv-1) : en attente', () => {
  const P = LIASSE_ATTENTE.papiers.find((p) => p.id === 'P-QP-CONTREPARTIE');
  assert.ok(P && P.re.some((r) => r.test(PAPIER_QP_CONTREPARTIE)), 'motif ancré sur le segment exact');
  assert.ok(!P.re.some((r) => r.test(`${PAPIER_QP_CONTREPARTIE} x`)) && !P.re.some((r) => r.test(PAPIER_QP_CONTREPARTIE.slice(0, -1))), 'motif ancré, jamais large');
  assert.match(P.source, /od-fin\.js › PAPIER_QP_CONTREPARTIE/);
  const segs = /** @type {string[]} */ (decouperRaison(RAISON_QP_CONTREPARTIE));
  assert.ok(segs.includes(PAPIER_QP_CONTREPARTIE));
  const ctx = LIASSE_ATTENTE.contextes.find((c) => c.id === 'C-QP-CONTREPARTIE');
  assert.deepEqual([...ctx.textes].sort(), segs.filter((x) => x !== PAPIER_QP_CONTREPARTIE).sort(), 'textes = segments de la vraie constante');
  assert.deepEqual(ctx.papiers, ['P-QP-CONTREPARTIE']); // lot chelsy-cc-sci-3 : papiers permis élargis à P-QP-PAIEMENT ; lot chelsy-qp-prouve-1 : retiré (code mort)
  // raison fixe seule : en attente du papier nommé
  let r = e38({ [A]: ap(RAISON_QP_CONTREPARTIE), [B]: ok, [C]: ok, [D]: ok });
  assert.equal(etat(r, A), 'attente'); assert.deepEqual(papiersDe(r, A), ['P-QP-CONTREPARTIE']); somme(r);
  // raison réelle des QP (od-fin.js) : suivie de la preuve du PV ; lot chelsy-qp-preuve-pv-1 : ce segment est le contexte lié C-QP-PREUVE-PV,
  // la case passe en attente du papier nommé (pièges : tests/chelsy-qp-preuve-pv.test.js)
  r = e38({ [A]: ap(`${RAISON_QP_CONTREPARTIE} ; PV de l'AG du 2030-05-15 lu (fait enregistré, deux lectures, texte du PDF vérifié), signature vue (p. 2), statuts lus (p. 1) : exercice et montant prouvés (rattachement à la décision d'AG)`), [B]: ok, [C]: ok, [D]: ok }); // inventé
  assert.equal(etat(r, A), 'attente'); assert.deepEqual(papiersDe(r, A), ['P-QP-CONTREPARTIE']); assert.deepEqual(r.segments_hors_liste, []);
  // contexte sans le papier sur la même case : bloquant
  r = e38({ [A]: ap(segs.filter((x) => x !== PAPIER_QP_CONTREPARTIE).join(' ; ')), [B]: ok, [C]: ok, [D]: ok });
  assert.equal(etat(r, A), 'bloquante');
});
