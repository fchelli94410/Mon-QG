// Lot cases-locations-1 (28/12/2026, fiche docs/lancements/LOT-cases-locations-1.json) : carte « Liasse · cases prouvées » de la location meublée.
// Un essai au moins par cas et par panne de la fiche. Données et montants (en centimes) tous inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { etatCasesLocation } from '../api/_compta_cases_locations.js';
import { MESSAGES } from '../api/_compta_valider.js';
import { CLES, CLE_DECISIONS, sourcesComparees } from '../api/_compta_journal_lmnp.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';
import { grandLivre } from '../compta/faits/grand-livre.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';
import { verdictsDuJeu } from '../compta/faits/classement-verdicts.js';
import { casesDuJournal, VERSION_CASES_LMNP } from '../compta/preuves/cases-lmnp.js';
import { BIENS_LMNP } from '../compta/preuves/config-lmnp.js';
import { validerJournalLmnp } from '../compta/preuves/journal-fige-lmnp.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { AN, MAJ, journalLmnp } from './aide-calcul/grand-livre-journaux.mjs';

const require = createRequire(import.meta.url);
require('../public/compta-ui.js'); require('../public/compta-accueil.js');
const ui = /** @type {any} */ (globalThis).ComptaUI, V = /** @type {any} */ (globalThis).ComptaVues;
const lireTexte = (/** @type {string} */ f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), lireJson = (/** @type {string} */ f) => JSON.parse(lireTexte(f));
const copie = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
const CFG = lireJson('config/journal-entites.json').lmnp, CALCUL = 'c'.repeat(64), SIX = CFG.cases_journal;
const REFAIRE = 'La liasse, puis le journal, doivent d’abord être recalculés.';
const reste = (/** @type {string} */ raison, /** @type {number} */ nombre, /** @type {number} */ montant) => ({ raison, nombre, montant });
const uneCase = (/** @type {any} */ o = {}) => ({ total: 5000, prouve: 5000, a_prouver: [], lignes: 2, ...o }); // inventé

/** clés d'une année, à jour de leurs sources ; cases : celles du vrai calcul sur ce journal @param {(x: any) => void} change */
function annee(change = () => {}, an = AN) {
  const x = /** @type {any} */ ({ an, banque: { maj: MAJ, lignes: [{ id: 'r|1', libelle: 'LOYER' }] }, liens: { maj: MAJ }, bruts: { version: VERSION_VERDICTS, maj: MAJ, banque_maj: MAJ, verdicts: [] }, liasse: { maj: MAJ }, choix: null, cl: { cle: 'k1', valeur: { lignes: [] } }, releves: { cle: 'k2', valeur: {} }, comp: { an, calcul: CALCUL, erreur: 'fec-absent' } });
  x.v = { ...journalLmnp(), an, calcul: CALCUL };
  x.v.sources = copie({ ...sourcesComparees({ cl: x.cl, verdicts: verdictsDuJeu(x.bruts, MAJ, MAJ), choix: null, libelles: { 'r|1': 'LOYER' }, cfgClassement: lireJson('config/classement.json'), cfg: CFG, biensConnus: BIENS_LMNP }), releves: 'k2' });
  x.cases = { an, maj: MAJ, calcul: CALCUL, liasse_maj: MAJ, ...casesDuJournal({ journal: x.v.journal, regles: lireJson('config/liasse_is.json').resultat, cases: SIX, attente: CFG.attente }) };
  change(x);
  return x;
}
async function appel(/** @type {any[]} */ annees, { an = AN, enCours = AN, ...o } = /** @type {any} */ ({})) {
  const depot = depotMemoire([]), st = stockageMemoire(), base = creerFaits(st);
  for (const x of annees) {
    for (const [c, y] of [[CLES(x.an)[0], x.v], [CLES(x.an)[1], x.comp], [CLES(x.an)[2], x.cases], [CLE_DECISIONS(x.an), x.choix], [`base-liasse:${x.an}`, x.liasse], [`base-banque:${x.an}`, x.banque], [`base-liens:${x.an}`, x.liens], [`base-verdicts:${x.an}`, x.bruts]]) if (y) await depot.etatEcrire(c, y);
    if (x.gel) await x.gel(st);
  }
  const faits = { ...base, jeuActif: async (/** @type {string} */ id, /** @type {number} */ a) => { const x = annees.find((y) => y.an === a); return !x ? null : id === 'classement' ? x.cl : id === 'releves' ? x.releves : null; } };
  return copie(await etatCasesLocation(an, { enCours, depot, faits, ...o }));
}
const une = (/** @type {any} */ r, /** @type {string} */ k) => r.cases.find((/** @type {any} */ c) => c.case === k);
const SANS = /"(?:total_centimes|sans_preuve|lignes)":-?\d/;
const carte = (/** @type {any} */ r) => V.carteCases(r, ui, new Set());
const texte = (/** @type {string} */ h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('année calculée : montants et lignes du calcul des cases, lignes sans preuve du grand livre ; rien de juste ; compte d\'attente dit', async () => {
  const x = annee((y) => { y.cases.manques = ['compte d\'attente non soldé : des lignes n\'ont pas encore leur compte']; }), r = await appel([x]), h = texte(carte(r));
  assert.equal(r.statut_http, undefined); assert.deepEqual([r.an, r.an_liasse, r.total, r.compte], [AN, AN, SIX.length, { juste: 0, a_prouver: SIX.length }]);
  assert.equal(r.sans_preuve, grandLivre(x.v, AN).a_prouver); assert.ok(r.sans_preuve > 0);
  for (const k of SIX) { const c = x.cases.cases[k], y = une(r, k); assert.equal(y.lignes, c.lignes); assert.equal(y.total_centimes, c.lignes ? c.total : null); assert.equal(y.etat, 'a-prouver'); }
  assert.ok(SIX.some((/** @type {string} */ k) => x.cases.cases[k].lignes), 'au moins une case remplie');
  assert.match(h, new RegExp(`0 justes sur ${SIX.length}`)); assert.match(h, /Contrôle pièce et banque pas encore fait/); assert.match(h, /pas encore ceux de la déclaration/); assert.match(h, /le compte d’attente n’est pas à zéro/);
  assert.match(h, /Calculé le 05\/01\/2032\. Certains changements depuis ne sont pas vus : papiers, prêts/);
  assert.doesNotMatch(h, /sans banque par nature|à 0 sans écriture|calcul, sans/);
  assert.doesNotMatch(h, /Déclaration pas encore calculée/); assert.doesNotMatch(h, /aucune écriture · aucune/);
});

test('liasse absente des deux côtés : cases montrées, « Déclaration pas encore calculée » ; d\'un seul côté : à refaire', async () => {
  const r = await appel([annee((x) => { x.liasse = null; x.cases.liasse_maj = null; })]);
  assert.equal(r.a_jour, true); assert.match(texte(carte(r)), /Déclaration pas encore calculée/);
  for (const f of [(/** @type {any} */ x) => { x.liasse = null; }, (/** @type {any} */ x) => { x.cases.liasse_maj = null; }]) assert.equal((await appel([annee(f)])).a_refaire, true);
});

test('case prouvée au journal : jamais juste ; compensation, dotations, manques, prêts, vide, total inconnu, erreur', async () => {
  const [A, B, C, D, E, F] = SIX; // 218 230 242 254 262 294
  const r = await appel([annee((x) => { Object.assign(x.cases.cases, {
    [A]: uneCase(), [B]: uneCase({ a_prouver: [reste('papier manquant', 1, 300), reste('autre raison', 1, -300)] }), [C]: { erreur: 'ligne au montant ou au statut illisible' },
    [D]: uneCase({ ecart_tableau: null, manques: ['amortissements supérieurs à l\'immobilisation'] }), [E]: { total: 0, prouve: 0, a_prouver: [], lignes: 0, note: 'aucune ligne au journal' }, [F]: uneCase({ total: 0, prouve: 0, lignes: 0, manques: ['prêt P1 : échéances incomplètes'] }) }); })]);
  assert.match(une(r, A).raison, /^prouvé au journal, pièce et banque pas encore contrôlées ensemble$/);
  assert.deepEqual([une(r, B).raison, une(r, B).autres, une(r, B).lignes_a_prouver], ['papier manquant', 1, 2]);
  assert.deepEqual([une(r, C).total_centimes, une(r, C).montant_dit], [null, 'montant non calculé']);
  assert.deepEqual([une(r, D).total_centimes, une(r, D).montant_dit, une(r, D).raison], [5000, 'montant à contrôler', 'amortissements supérieurs à l\'immobilisation']); // inventé
  assert.deepEqual([une(r, E).total_centimes, une(r, E).montant_dit, une(r, E).raison], [null, 'aucune écriture', 'aucune écriture au journal, à contrôler']);
  assert.deepEqual([une(r, F).total_centimes, une(r, F).montant_dit], [null, 'montant non calculé']);
  assert.ok(r.cases.every((/** @type {any} */ c) => c.etat === 'a-prouver'));
  assert.doesNotMatch(texte(carte(r)), /\b0,00 €/);
  const s = await appel([annee((x) => { Object.assign(x.cases.cases, { [D]: uneCase(), [F]: uneCase({ manques: ['prêt P1 : échéances incomplètes'] }), [A]: uneCase({ ecart_tableau: { montant: 1, raison: 'x' } }), [E]: uneCase({ total: null, lignes: 0, prouve: 0, ecart_tableau: null, manques: ['dotations écartées du journal non lues'] }), [B]: uneCase({ ecart_tableau: null, manques: ['dotations écartées du journal non lues'] }) }); })]); // inventé
  assert.match(une(s, D).raison, /fin d’année pas encore contrôlée/);
  assert.deepEqual([une(s, F).montant_dit, une(s, A).montant_dit, une(s, B).montant_dit, une(s, E).montant_dit], ['montant incomplet', 'montant incomplet', 'montant incomplet', 'montant non calculé']);
});

test('cases non rendues et comptes sans case : nombre dit, sans numéro ; solde nul pas compté ; raison sans empreinte', async () => {
  const r = await appel([annee((x) => { x.cases.non_rendues = ['250', '306']; x.cases.sans_case = [{ compte: '799999', solde: 12 }, { compte: '699999', solde: 0 }]; x.cases.cases[SIX[0]] = uneCase({ prouve: 0, a_prouver: [reste(`fait:x:${'a'.repeat(64)} manque`, 1, 5000)] }); })]), h = texte(carte(r));
  assert.match(h, /2 autres cases ont des écritures, pas montrées ici/); assert.match(h, /1 compte sans case\./);
  assert.doesNotMatch(JSON.stringify(r), /799999|699999|aaaaaaaaaaaaaaaa/);
});

test('calcul à refaire : chaque source comparée, réécriture, cases absentes, comparaison d\'un autre calcul ; aucun nombre, aucun robot', async () => {
  const f = /** @type {Record<string, (x: any) => void>} */ ({ liasse: (x) => { x.liasse.maj = '2032-01-09T00:00:00Z'; }, relevés: (x) => { x.releves.cle = 'k9'; }, classement: (x) => { x.cl.cle = 'k8'; }, choix: (x) => { x.choix = { decisions: [1] }; }, libellés: (x) => { x.banque.lignes[0].libelle = 'AUTRE'; }, verdicts: (x) => { x.bruts.maj = '2032-01-09T00:00:00Z'; x.bruts.verdicts = [{ ligne: 'r|1' }]; }, code: (x) => { x.v.sources.versions = ['x']; }, version: (x) => { x.cases.version = 'cases-lmnp-0'; }, 'en cours': (x) => { x.cases = { an: AN, maj: MAJ, calcul: null }; }, 'cases absentes': (x) => { x.cases = null; }, comparaison: (x) => { x.comp.calcul = 'd'; } });
  for (const [nom, g] of Object.entries(f)) {
    const r = await appel([annee(g)]), h = carte(r);
    assert.deepEqual([r.statut_http, r.a_refaire, r.phrase, r.an_liasse], [undefined, true, REFAIRE, AN], nom); assert.doesNotMatch(JSON.stringify(r), SANS, nom);
    assert.match(h, /Calcul à refaire/); assert.match(h, /Ce qui bloque/); assert.doesNotMatch(h, /robot|sans preuve|reviennent/i, nom);
  }
  assert.equal(VERSION_CASES_LMNP, annee().cases.version);
});

test('refus : journal en erreur, illisible, différent de la balance : 409, phrase de valider-annee, année lue, sans repli', async () => {
  for (const [code, f] of Object.entries({ 'journal-en-erreur': (/** @type {any} */ x) => { x.v.erreur = 'lecture-ratee'; }, 'journal-illisible': (/** @type {any} */ x) => { x.v.journal.ecritures[0].lignes = null; }, 'grand-livre-different': (/** @type {any} */ x) => { x.v.journal.balance['108000'].solde += 1; } })) {
    const r = await appel([annee(f), annee(undefined, AN - 1)]);
    assert.deepEqual([r.statut_http, r.erreur, r.an_liasse], [409, MESSAGES[code], AN], code); assert.doesNotMatch(JSON.stringify(r), SANS); assert.doesNotMatch(carte(r), /valider-annee/);
  }
});

test('repli : année en cours sans journal ni cases = année d\'avant, dite, et son lien ; refus de l\'année d\'avant sous son année ; jamais pour une autre année', async () => {
  const r = await appel([annee()], { an: AN + 1, enCours: AN + 1 });
  assert.deepEqual([r.an, r.an_liasse, r.a_jour], [AN + 1, AN, true]); assert.match(carte(r), new RegExp(`Liasse ${AN} ·`)); assert.match(carte(r), new RegExp(`href="/valider-annee\\?e=LMNP&an=${AN}"`));
  const e = await appel([annee((x) => { x.v.erreur = 'x'; })], { an: AN + 1, enCours: AN + 1 });
  assert.deepEqual([e.statut_http, e.an_liasse], [409, AN]); assert.match(carte(e), new RegExp(`Liasse ${AN} ·`));
  for (const o of [{ an: AN + 1, enCours: AN + 5 }, { an: AN + 9, enCours: AN + 9 }]) { const a = await appel([annee()], o); assert.deepEqual([a.absente, a.statut_http, a.an_liasse], [true, undefined, o.an]); assert.doesNotMatch(carte(a), /valider-annee/); }
  const c = await appel([annee((x) => { x.v = null; }), annee(undefined, AN - 1)]);
  assert.deepEqual([c.a_refaire, c.an_liasse], [true, AN]); assert.doesNotMatch(carte(c), /valider-annee/);
});

test('année validée : date et lien, aucune case ; journal différent ou fiche illisible : phrase, pas de repli', async () => {
  const gel = (/** @type {any} */ x, /** @type {any} */ fiche) => { x.gel = async (/** @type {any} */ st) => {
    const g = validerJournalLmnp({ an: AN, trio: [x.fige, x.comp, x.cases], calculVerifie: CALCUL, jugement: { validable: true, raisons: [] }, auteur: 'utilisateur', maintenant: new Date('2032-02-01T23:30:00Z'), ficheLue: { presente: false } });
    if (!g.ok) throw new Error(JSON.stringify(g));
    await st.inserer([g.copie, [g.cle, fiche ? fiche(g.fiche) : g.fiche]]);
  }; x.fige = copie(x.v); };
  const r = await appel([annee((x) => gel(x))]), h = carte(r);
  assert.deepEqual([r.valide_le, r.cases, r.statut_http], ['2032-02-02', undefined, undefined], JSON.stringify(r)); assert.match(h, /Validée le 02\/02\/2032/); assert.match(h, /Voir l’année validée/); assert.doesNotMatch(JSON.stringify(r), SANS);
  const d = await appel([annee((x) => { gel(x); x.v.journal.ecritures[0].lignes[0].debit += 1; })]);
  assert.deepEqual([d.statut_http, d.erreur], [409, MESSAGES['journal-valide-different']]);
  const i = await appel([annee((x) => gel(x, (/** @type {any} */ f) => ({ ...f, le: 'jamais' }))), annee(undefined, AN - 1)]);
  assert.deepEqual([i.statut_http, i.erreur, i.an_liasse], [409, MESSAGES['journal-valide-illisible'], AN]);
});

test('forme inconnue ou nombres incohérents : 500, aucun nombre', async () => {
  const c = (/** @type {any} */ o) => (/** @type {any} */ x) => { x.cases.cases[SIX[0]] = uneCase(o); };
  const f = /** @type {Record<string, (x: any) => void>} */ ({ 'pas un objet': (x) => { x.cases.cases[SIX[0]] = 3; }, 'case manquante': (x) => { delete x.cases.cases[SIX[1]]; }, 'aucune case': (x) => { x.cases.cases = {}; }, 'cases absentes': (x) => { delete x.cases.cases; }, 'total décimal': c({ total: 0.5 }), 'total texte': c({ total: '5000' }), 'a_prouver absent': c({ a_prouver: undefined }), 'plus de restes que de lignes': c({ prouve: 0, a_prouver: [reste('r', 3, 5000)] }), 'somme différente': c({ prouve: 4000 }), 'manques absents': (x) => { delete x.cases.manques; }, 'non_rendues absent': (x) => { delete x.cases.non_rendues; }, 'sans_case absent': (x) => { delete x.cases.sans_case; }, 'calcul en erreur': (x) => { x.cases.erreur = 'journal-illisible'; } });
  for (const [nom, g] of Object.entries(f)) { const r = await appel([annee(g)]); assert.deepEqual([r.statut_http, r.erreur], [500, 'Le calcul rangé est illisible.'], nom); assert.doesNotMatch(JSON.stringify(r), SANS, nom); }
});

test('base en panne ou muette : 503 et phrase, jamais « absente »', async () => {
  const casse = { etatPlusieurs: async () => { throw new Error('forme inconnue'); }, etatLire: async () => { throw new Error('x'); } }, muette = { etatPlusieurs: () => new Promise(() => {}), etatLire: () => new Promise(() => {}) };
  for (const depot of [casse, muette]) { const r = await appel([annee()], { depot, delaiMs: 40 }); assert.equal(r.statut_http, 503); assert.match(r.erreur, /trop lentement/); assert.equal(r.absente, undefined); }
});

test('écran : libellé lu dans la liste commune, numéro seul sinon ; Bilan à venir hors du compte ; lien au clavier ; texte échappé ; case fermée', async () => {
  const r = await appel([annee((x) => { x.cases.cases[SIX[0]] = uneCase({ prouve: 0, a_prouver: [reste('<img src=x onerror=alert(1)>', 2, 5000)] }); })]), h = carte(r);
  assert.equal(une(r, SIX[0]).libelle, /** @type {any} */ (LIASSE_CASES.cases.find((c) => c.formulaire === '2033-B' && c.case === SIX[0])).libelle);
  assert.doesNotMatch(h, /<img/); assert.match(h, /&lt;img/); assert.match(h, /50,00\s€/); // inventé
  assert.match(texte(h), /Bilan Pas encore calculé par l’appli à venir/); assert.equal((h.match(/<details/g) || []).length, r.cases.filter((/** @type {any} */ c) => c.lignes).length); // lot ouverture-locations-1 : une case qui a des lignes s'ouvre
  assert.match(h, new RegExp(`<a class="card cp cp-va" href="/valider-annee\\?e=LMNP&an=${AN}">`)); assert.match(h, new RegExp(`${r.sans_preuve} lignes? sans preuve`));
  assert.match(carte({ ...r, cases: [{ ...r.cases[0], libelle: null }] }), new RegExp(`cp-n">${SIX[0]}</span>`));
});

test('branchement : carte lue pour la location meublée et les sociétés, jamais pour perso ; refus de société inchangé ; lecture seule', () => {
  const js = lireTexte('public/compta.js'), api = lireTexte('api/_compta_cases_locations.js'), etat = lireTexte('api/_compta_etat.js');
  assert.match(js, /e\.type !== 'societeIS' && s !== 'lmnp'/); assert.match(js, /genre === 'location' \? \{ genre: j\.genre, an_liasse: j\.an_liasse \} : \{\}/); assert.match(js, /casesP\[cle\] = .*\n\s*if \(s === ent\) montrer\(\);/);
  assert.match(etat, /if \(s === 'lmnp'\) \{ \/\/ lot cases-locations-1/); assert.doesNotMatch(api, /etatEcrire|inserer|ajouter\(|porteEcriture/);
  assert.match(carte({ erreur: 'Phrase' }), /cp-t">Liasse · cases prouvées/);
});
