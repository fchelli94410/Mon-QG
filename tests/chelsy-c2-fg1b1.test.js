// Lot C2-FG1b-1 (plan refaire-zero/chelsy/plan-c2-fg1b-v5.md, section FG1b-1 v6 relue « pro ») : conditions PME du taux réduit
// d'IS « capital entièrement libéré » et « détention à 75 % par des personnes physiques » (CGI art. 219 I-b ; BOI-IS-LIQ-20-10
// § 120, 140, 150, 160, 200, 230), jugées sur le jeu jur produit par les VRAIS lecteurs (attestation + statuts) et sur le journal.
// Chiffre d'affaires, durée et capital repris : tests/pme-ca-libere.test.js (lot pme-ca-libere-1). Textes, SIREN, noms, montants et empreintes inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { faitsPiece, jeuPieces, VERSIONS } from '../compta/faits/pieces-entite.js';
import { conditionsPme } from '../compta/faits/pme.js';
import { statutImpot } from '../compta/faits/liasse-entite.js';

const AN = 2023, SIREN = '111111111', M = new Date('2024-03-01T00:00:00Z');
const sha = (/** @type {string} */ s) => createHash('sha256').update(s).digest('hex');
/** attestation inventée (même mise en page que tests/chelsy-c2-fg1a1.test.js) */
function attestation(o = {}) {
  const v = { cap: '10 000', parts: '100', valeur: '100', p1: '98', pc1: '98', p2: '2', pc2: '2', nom: 'Jean DUPONT', ...o };
  return `EXEMPLE INVEST
Société civile au capital de ${v.cap} euros
111 111 111 RCS Ville

                                 ATTESTATION
  Détention du capital au cours de l'exercice clos le 31 décembre 2023

Je soussigné, Monsieur Jean DUPONT, agissant en qualité de gérant de la
société EXEMPLE INVEST, atteste que, du 1er janvier 2023 au 31 décembre
2023 inclus :
1. le capital social, d'un montant de ${v.cap} euros divisé en ${v.parts} parts
   sociales de ${v.valeur} euros chacune, était entièrement libéré ;
2. les parts sociales étaient réparties comme suit, sans aucun changement
   pendant tout l'exercice :
   – Monsieur ${v.nom}, personne physique : ${v.p1} parts, soit ${v.pc1} %
   du capital, des droits de vote et des droits aux bénéfices ;
   – la SARL EXEMPLE : ${v.p2} parts, soit ${v.pc2} % du capital, des droits
   de vote et des droits aux bénéfices ;
3. ces parts étaient détenues en pleine propriété ;
4. aucune cession, transmission, augmentation ni réduction de capital n’est
   intervenue au cours de l'exercice.
Fait à Ville, le ____ / ____ / ________
`; // inventé
}
/** statuts inventés (même mise en page que tests/chelsy-c2-fg1a3.test.js) */
function statuts(o = {}) {
  const v = { cap: '10 000', parts: '100', valeur: '100', p1: '2', p2: '98', nom: 'Jean DUPONT', droit: 'un droit égal dans les bénéfices', ...o };
  return `         EXEMPLE INVEST
             Société civile
          au capital de ${v.cap} euros
          111 111 111 RCS VILLE

                STATUTS
MODIFIES SUITE A UNE CESSION DE PARTS SOCIALES

ARTICLE 7 - CAPITAL SOCIAL
Le capital social est fixé à ${v.cap} euros, il est divisé en ${v.parts} parts de ${v.valeur}
euros chacune.
Suite à la cession de parts, il est divisé en ${v.parts} parts de ${v.valeur} euros
chacune, lesquelles sont attribuées comme suit :

à la SARL EXEMPLE,
deux parts sociales, ci                                                     ${v.p1} parts sociales

à Monsieur ${v.nom},
quatre-vingt-dix-huit parts sociales, ci                                    ${v.p2} parts sociales

Total égal au nombre de parts composant le capital social :               ${v.parts} parts sociales.

Chaque part sociale donne à son propriétaire ${v.droit} de la Société.
Chaque exercice social a une durée d'une année, qui commence le 1er janvier et finit le 31
décembre.
                                                      Mis à jour le 15.06.2019
`; // inventé
}
const MOTIFS = { attestation: /^2024-\d\d-\d\d - Attestation détention du capital 2023 - .+\.pdf$/, statuts: /^\d{4}-\d\d-\d\d - Statuts modifiés - .+\.pdf$/ };
/** jeu jur produit par les vrais lecteurs ; a, s = textes (null = pièce absente) */
function jur({ a = attestation(), s = statuts(), signe = true, nomS = '2019-06-15 - Statuts modifiés - Ex.pdf' } = {}) {
  const lus = [];
  const pa = 'A:' + (a || ''), ps = 'S:' + (s || '');
  if (a !== null) { const nom = '2024-02-01 - Attestation détention du capital 2023 - Ex.pdf'; lus.push({ ...faitsPiece('jur', { texte: a, nom, id: nom, empreinte: sha(pa) }), nom }); }
  if (s !== null) lus.push({ ...faitsPiece('jur', { texte: s, nom: nomS, id: nomS, empreinte: sha(ps) }), nom: nomS });
  const signes = signe ? [{ sha256: sha(pa), date_vue: '2024-02-01', source: 'vue à l\'image (inventé)' }] : [];
  return jeuPieces('jur', 'EX', AN, lus, M, [], { siren_entite: SIREN, signes, motifs: MOTIFS }).jeu[1];
}
/** journal minimal : à-nouveaux présents, contrôles vrais ; capital au crédit du 101300 */
function journal(o = {}) {
  /** @type {Record<string, any>} */ const balance = { 101300: { debit: 0, credit: 1000000, solde: -1000000, statut: 'prouve', a_prouver: 0 }, ...(o.balance || {}) }; // inventé
  return { balance, ecritures: o.sansAN ? [] : [{ origine: 'ouverture', lignes: [] }], controles: o.controles === undefined ? { ok: true } : o.controles };
}
const CASES = { '2033-A|120': { statut: 'juste', appli: 10000 } }; // inventé
const pme = (/** @type {any} */ o = {}) => conditionsPme({ cases: o.cases || CASES, jur: o.jur === undefined ? jur() : o.jur, journal: o.journal === undefined ? journal() : o.journal });

test('FG1b1-1 : attestation + statuts concordants, capital = case 120 et comptes 101, journal sain : libéré et détention lus ; global à prouver (chiffre d\'affaires, groupe)', () => {
  const j = jur(); assert.ok(j.attestation, j.a_prouver.join()); assert.ok(j.statuts, j.a_prouver.join());
  const r = pme();
  assert.equal(r.conditions.libere.statut, 'lue', r.conditions.libere.raison);
  assert.equal(r.conditions.detention.statut, 'lue', r.conditions.detention.raison);
  assert.equal(r.conditions.ca.statut, 'a-prouver'); assert.match(r.conditions.ca.raison, /non vérifié pour l'exercice/);
  assert.equal(r.conditions.groupe.statut, 'a-prouver');
  assert.equal(r.statut, 'a-prouver');
  assert.match(r.conditions.detention.source, /BOI-IS-LIQ-20-10/);
});

test('FG1b1-2 : capital : case 120 et comptes 101 au centime', () => {
  assert.equal(pme({ cases: { '2033-A|120': { statut: 'juste', appli: 9000 } } }).conditions.libere.statut, 'a-prouver'); // inventé
  assert.equal(pme({ cases: { '2033-A|120': { statut: 'a-prouver', appli: 10000 } } }).conditions.libere.statut, 'a-prouver'); // inventé
  assert.equal(pme({ cases: {} }).conditions.libere.statut, 'a-prouver');
  const b = { 101300: { debit: 0, credit: 999999, solde: -999999, statut: 'prouve', a_prouver: 0 } }; // inventé
  assert.match(pme({ journal: journal({ balance: b }) }).conditions.libere.raison, /101/);
});

test('FG1b1-3 : pièces : statuts absents, modifiés dans l\'exercice, divergents, droits non égaux ; attestation non signée : les deux à prouver', () => {
  const deux = (/** @type {any} */ j, /** @type {RegExp} */ re) => { const r = pme({ jur: j }); for (const k of ['libere', 'detention']) { assert.equal(r.conditions[k].statut, 'a-prouver', k); assert.match(r.conditions[k].raison, re); } };
  deux(jur({ s: null }), /statuts/);
  deux(jur({ nomS: '2023-06-15 - Statuts modifiés - Ex.pdf' }), /statuts/);
  deux(jur({ s: statuts({ nom: 'Paul DURAND' }) }), /divergent/);
  deux(jur({ s: statuts({ p1: '3', p2: '97' }) }), /divergent|statuts/);
  deux(jur({ s: statuts({ cap: '20 000', valeur: '200' }) }), /divergent|statuts/); // inventé
  deux(jur({ s: statuts({ droit: 'des droits proportionnels' }) }), /bénéfices/);
  deux(jur({ signe: false }), /attestation/);
  deux(null, /jeu jur absent/);
  // jeu d'une autre version du lecteur
  deux({ ...jur(), version_code: 'jur-entite-v0' }, /version/);
  assert.ok(VERSIONS.jur);
});

test('FG1b1-4 : capital non appelé, appelé non versé, apports, défaillants (PCG 109, 1011, 1012, 4561, 4562, 4566) : libéré à prouver', () => {
  for (const c of ['109000', '101100', '101200', '456000', '456100', '456200', '456600']) { // inventé
    const b = { [c]: { debit: 10000, credit: 0, solde: 10000, statut: 'prouve', a_prouver: 0 } }; // inventé
    assert.equal(pme({ journal: journal({ balance: b }) }).conditions.libere.statut, 'a-prouver', c);
  }
  const soldeNonProuve = { 101200: { debit: 10000, credit: 10000, solde: 0, statut: 'a-prouver', a_prouver: 1 } }; // inventé
  assert.equal(pme({ journal: journal({ balance: soldeNonProuve }) }).conditions.libere.statut, 'a-prouver');
});

test('FG1b1-5 : journal absent, sans à-nouveaux, contrôles faux ou absents : libéré à prouver', () => {
  assert.equal(pme({ journal: null }).conditions.libere.statut, 'a-prouver');
  assert.equal(pme({ journal: journal({ sansAN: true }) }).conditions.libere.statut, 'a-prouver');
  assert.equal(pme({ journal: journal({ controles: { ok: false } }) }).conditions.libere.statut, 'a-prouver');
  assert.equal(pme({ journal: journal({ controles: {} }) }).conditions.libere.statut, 'a-prouver');
});

test('FG1b1-6 : détention : 75 % mesuré sur les parts entières', () => {
  const j = (/** @type {string} */ p1, /** @type {string} */ pc1, /** @type {string} */ p2, /** @type {string} */ pc2) => jur({ a: attestation({ parts: '200', valeur: '50', p1, pc1, p2, pc2 }), s: statuts({ parts: '200', valeur: '50', p1: p2, p2: p1 }) });
  assert.equal(pme({ jur: j('150', '75', '50', '25') }).conditions.detention.statut, 'lue');
  const r = pme({ jur: j('149', '74,5', '51', '25,5') }).conditions.detention;
  assert.equal(r.statut, 'a-prouver'); assert.match(r.raison, /associée/);
});

test('FG1b1-7 : statutImpot reprend les conditions PME dans sa raison', () => {
  const p = pme();
  const s = statutImpot({}, {}, null, p);
  assert.equal(s.pme, p);
  assert.match(s.raison, /conditions PME : a-prouver/);
  assert.doesNotMatch(s.raison, /C2-F\/G/);
  assert.match(statutImpot({}, {}, null, null).raison, /conditions PME : a-prouver/);
});

test('FG1b1-8 : branchement : jeu jur lu par rangerLiasseEntite, péremption si rangé de nouveau ; robot : jur en erreur = liasse appli sautée', async () => {
  const { readFileSync } = await import('node:fs');
  const { creerFaits, stockageMemoire } = await import('../api/_faits.js');
  const { cleJeu, cleFin } = await import('../api/_faits.js');
  const { rangerLiasseEntite, chercherLiasseEntite } = await import('../api/_compta_liasse_entite.js');
  const { journalEntite } = await import('../compta/preuves/pieces-entite.mjs');
  const faits = creerFaits(stockageMemoire());
  const jeu = async (/** @type {string} */ mot, /** @type {any} */ c, /** @type {string} */ t) => { const k = cleJeu(mot, AN, c); await faits.ajouter([[k, c], [cleFin(mot, AN, new Date(t)), { jeu: k }]]); };
  await jeu('journal-ex', journal(), '2024-01-02T00:00:00Z');
  const cfg = { comptes: {}, comptes_a_prouver: {}, alternatives: {} };
  let r = await rangerLiasseEntite(AN, 'EX', { faits, cfg, maintenant: new Date('2024-01-03T00:00:00Z') });
  assert.equal(r.ok, true);
  let v = (await faits.jeuActif('liasse-appli-ex', AN)).valeur;
  assert.equal(v.sources.jur, null); assert.match(v.impot.pme.conditions.detention.raison, /jeu jur absent/);
  await jeu('jur-ex', jur(), '2024-03-02T00:00:00Z');
  r = await rangerLiasseEntite(AN, 'EX', { faits, cfg, maintenant: new Date('2024-03-03T00:00:00Z') });
  v = (await faits.jeuActif('liasse-appli-ex', AN)).valeur;
  assert.ok(v.sources.jur); assert.equal(v.impot.pme.conditions.detention.statut, 'lue');
  await jeu('jur-ex', jur({ s: null }), '2024-03-04T00:00:00Z');
  const ch = await chercherLiasseEntite(AN, 'EX', {}, '', faits);
  assert.equal(ch.enPlus.a_jour, false); assert.ok(ch.enPlus.raisons_perime.some((/** @type {string} */ x) => /juridiques/.test(x)));
  // robot : pièces juridiques refusées à ce passage = liasse appli sautée (code 1)
  const CFG = JSON.parse(readFileSync(new URL('../config/journal-entites.json', import.meta.url), 'utf8'));
  /** @type {string[]} */ const log = [];
  const appel = async (/** @type {string} */ q) => {
    if (q.startsWith('op=fecfaits')) return { ok: true, lignes: 1 };
    if (/sorte=jur/.test(q)) return { ok: false, erreur: 'refus simulé' };
    if (q.startsWith('op=piecesentite')) return { ok: true, pieces: 1, faits: 1, aProuver: 0, deja: true };
    if (q.startsWith('op=liasseentite')) throw new Error('liasse appli appelée');
    if (q.startsWith('op=ouvertureentite')) return { ok: true, deja: true, statut: 'repris-egal', depot: 'non-prouve', raisons: [], dits: [], compteurs: { lignes: 2, egales: 2, zero: 0, ecarts: 0, non_lues: 0, non_comparees: 0 } }; // lot ouverture-entites-2026-1
    if (q.startsWith('op=formefec')) return { ok: true, statut: 'forme-brouillard', ecritures: 1, lignes: 2, erreurs: {}, alertes: {}, dits: {} }; // étape 71
    return { ok: true, ecritures: 1, lignesBanque: 1, lignesAttendues: 1, equilibre: true, soldesEgaux: 1, soldes: 1, refusees: 0, aProuver: 0, comptes: 1, egaux: 1, ecarts: 0, sansCause: 0, controlesOk: true };
  };
  assert.equal(await journalEntite(2029, 'CHELSY', appel, (m) => log.push(m), CFG), 1);
  assert.ok(log.includes('liasse appli CHELSY 2029 : pièces juridiques non rangées à ce passage, sautée'));
});

test('FG1b1-9 : relecture 1 (FAIBLE) : toutes les raisons du jeu jur reprises (deux attestations)', () => {
  const a = attestation(), nom = (/** @type {string} */ k) => `2024-02-0${k} - Attestation détention du capital 2023 - Ex.pdf`;
  const lus = ['1', '2'].map((k) => ({ ...faitsPiece('jur', { texte: a, nom: nom(k), id: nom(k), empreinte: sha(`A${k}`) }), nom: nom(k) }));
  const j = jeuPieces('jur', 'EX', AN, lus, M, [], { siren_entite: SIREN, signes: [], motifs: MOTIFS }).jeu[1];
  assert.match(pme({ jur: j }).conditions.detention.raison, /deux attestations/);
});
