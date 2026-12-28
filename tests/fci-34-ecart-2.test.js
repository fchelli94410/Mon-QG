// Lot FCI-34-ecart-2 (28/12/2026, fiche docs/lancements/LOT-FCI-34-ecart-2.json, avis avant code « pro », M1 à M4 et faibles) : champ
// « comparaison » de chaque case de la liasse de l'appli = { calcule, calcule_exact, imprime, ecart, partiel, aucune_ligne, repris, refus, raison },
// en centimes, posé sur la case FINALE après toutes les passes ; aucun statut, raison, montant ni compteur ne change. Chaque test a sa panne
// (règle contraire → le test échoue). Données INVENTÉES (aucun montant, nom ni compte réel).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casesEntite, coteImprime, RAISON_982, VERSION_LIASSE_ENTITE } from '../compta/faits/liasse-entite.js';
import { chercherLiasseEntite } from '../api/_compta_liasse_entite.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES, idCase } from '../compta/faits/liasse-cases.js';
import { EXERCICES_REPRIS } from '../compta/preuves/reprise-n1.js';

const AN = 2029;
const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
const L = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, statut = 'prouve') => ({ compte, debit, credit, statut });
function journal(/** @type {any[]} */ ecritures, /** @type {any[]} */ statuts = [], an = AN) {
  /** @type {Record<string, any>} */ const balance = {};
  for (const e of ecritures) for (const l of e.lignes) { const x = balance[l.compte] || (balance[l.compte] = { debit: 0, credit: 0, solde: 0, statut: 'prouve' }); x.debit += l.debit; x.credit += l.credit; x.solde = x.debit - x.credit; if (l.statut !== 'prouve') x.statut = l.statut; }
  return { ecritures, balance, statuts, controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${an}-12-31`, egal: true }] } };
}
const OUV = (an = AN) => ({ source: `ouverture-${an}`, origine: 'ouverture', lignes: [L('261000', 70000, 0), L('512000', 30000, 0), L('101300', 0, 100000)] }); // inventé
const banque = (/** @type {[string, number][]} */ charges, date = `${AN}-03-01`) => ({ source: 'b1', origine: 'banque', date, lignes: [...charges.map(([c, m]) => L(c, m, 0)), L('512000', 0, charges.reduce((s, [, m]) => s + m, 0))] }); // inventé
/** plaquette inventée : chaque case « imprime » à 0, changements par case (null = case absente) */
function plaquette(/** @type {Record<string, any>} */ change = {}) {
  /** @type {Record<string, any>} */ const cases = {};
  for (const c of LIASSE_CASES.cases) cases[idCase(c.formulaire, c.case)] = { etat: 'imprime', centimes: 0 };
  for (const [id, v] of Object.entries(change)) { if (v === null) delete cases[id]; else cases[id] = typeof v === 'number' ? { etat: 'imprime', centimes: v } : v; }
  return { cases, a_prouver: [] };
}
const run = (/** @type {any} */ j, /** @type {any} */ liasse = plaquette(), /** @type {any} */ o = {}) => casesEntite({ an: AN, cfg: CFG, journal: j, liasse, regles: LIASSE_IS, ...o });
const K = (/** @type {any} */ r, /** @type {string} */ id) => r.cases[id].comparaison;
const B = (/** @type {string} */ k) => idCase('2033-B', k), A = (/** @type {string} */ k) => idCase('2033-A', k), C = (/** @type {string} */ k) => idCase('2033-C', k);
const NEUF = ['207000', '205000', '211000', '213000', '215000', '218100', '218200', '218300', '261000']; // une immobilisation par ligne du 2033-C (inventé)

test('ecart-2 T1 : écart = calculé − imprimé, en centimes, signé (positif et négatif) ; version 34', () => {
  assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-38');
  const r = run(journal([OUV(), banque([['627000', 50000]])]), plaquette({ [B('242')]: 30000, [A('040')]: 90000 })); // inventé
  assert.deepEqual([K(r, B('242')).calcule, K(r, B('242')).imprime, K(r, B('242')).ecart], [50000, 30000, 20000]);
  assert.deepEqual([K(r, A('040')).calcule, K(r, A('040')).imprime, K(r, A('040')).ecart], [70000, 90000, -20000]);
  assert.equal(K(r, B('242')).partiel, false); assert.equal(K(r, B('242')).raison, null);
});

test('ecart-2 T2 / T10 : arrondi à 50 centimes en s\'éloignant de zéro, positif et négatif ; signes gardés', () => {
  const r = run(journal([OUV(), banque([['627000', 1250]])]), plaquette({ [B('242')]: 1200, [B('270')]: -1200 })); // inventé
  const p = K(r, B('242')), n = K(r, B('270'));
  assert.deepEqual([p.calcule_exact, p.calcule, p.ecart], [1250, 1300, 100]);
  assert.deepEqual([n.calcule_exact, n.calcule, n.imprime, n.ecart], [-1250, -1300, -1200, -100]);
  assert.equal(Math.abs(n.ecart % 100), 0);
});

test('ecart-2 T3 : total arrondi une fois sur la somme exacte ; écart d\'un euro montré tel quel, sans cause ni raison ajoutée', () => {
  const r = run(journal([OUV(), banque([['627000', 1040], ['635100', 1040]])]), plaquette({ [B('242')]: 1000, [B('244')]: 1000, [B('264')]: 2000 })); // inventé
  assert.equal(K(r, B('242')).ecart, 0); assert.equal(K(r, B('244')).ecart, 0);
  const t = K(r, B('264'));
  assert.deepEqual([t.calcule_exact, t.calcule, t.imprime, t.ecart, t.raison], [2080, 2100, 2000, 100, null]);
  assert.equal(r.cases[B('264')].cause, null); assert.doesNotMatch(String(r.cases[B('264')].raison), /arrondi/);
});

test('ecart-2 T4 : 0 imprimé lu (état « imprime » à 0) ≠ absence ; jumeau : montant imprimé retiré de la case finale, raison lue sur la case', () => {
  const r = run(journal([OUV(), banque([['627000', 50000]])]), plaquette({ [B('242')]: { etat: 'imprime', centimes: 0 } })); // inventé
  assert.deepEqual([K(r, B('242')).imprime, K(r, B('242')).ecart], [0, 50000]);
  const liasse = plaquette({ [B('242')]: 30000 });
  assert.deepEqual(coteImprime({ imprime: null, raison: 'plaquette : case vide, non comparée' }, liasse, B('242')),
    { imprime: null, raison: 'plaquette non comparée par la case : plaquette : case vide, non comparée' });
  assert.deepEqual(coteImprime({ imprime: 300 }, liasse, B('242')), { imprime: 30000, raison: null });
});

test('ecart-2 T5 / T6 : case absente, plaquette absente, état illisible, centimes non ronds : imprimé et écart null avec la raison, jamais 0', () => {
  const j = journal([OUV(), banque([['627000', 50000]])]);
  const r = run(j, plaquette({ [B('242')]: null, [A('040')]: { etat: 'illisible' }, [A('044')]: { etat: 'imprime', centimes: 12345 } })); // inventé
  assert.deepEqual([K(r, B('242')).imprime, K(r, B('242')).ecart, K(r, B('242')).raison], [null, null, 'case absente de la plaquette']);
  assert.deepEqual([K(r, A('040')).ecart, K(r, A('040')).raison], [null, 'case de la plaquette illisible : non lue']);
  assert.deepEqual([K(r, A('044')).ecart, K(r, A('044')).raison], [null, 'case de la plaquette imprime : non lue']);
  assert.equal(K(r, B('242')).calcule, 50000);
  const s = run(j, null);
  assert.deepEqual([K(s, B('242')).ecart, K(s, B('242')).raison], [null, 'plaquette de l\'exercice absente']);
});

test('ecart-2 T7 : case à prouver avec comptes : statut inchangé, calculé présent (lignes connues), partiel', () => {
  const r = run(journal([OUV(), { ...banque([]), lignes: [L('627000', 50000, 0, 'a-prouver'), L('512000', 0, 50000)] }]), plaquette({ [B('242')]: 40000 })); // inventé
  assert.equal(r.cases[B('242')].statut, 'a-prouver');
  const k = K(r, B('242'));
  assert.deepEqual([k.calcule, k.imprime, k.ecart, k.partiel, k.aucune_ligne], [50000, 40000, 10000, true, false]);
  assert.equal(k.raison, 'montant des lignes connues seulement : la case est à prouver');
});

test('ecart-2 T8 : case à prouver sans ligne de l\'appli : aucun montant créé, aucune_ligne ; jumeau avec compte : partiel', () => {
  const r = run(journal([OUV()]), plaquette({ [A('072')]: 50000 })); // inventé
  const x = r.cases[A('072')], k = x.comparaison;
  assert.equal(x.statut, 'a-prouver'); assert.equal(x.appli, null);
  assert.deepEqual([k.calcule, k.calcule_exact, k.imprime, k.ecart, k.aucune_ligne, k.partiel], [null, null, 50000, null, true, false]);
  assert.equal(k.raison, 'aucune ligne de l\'appli dans cette case');
});

test('ecart-2 T9 : total dont une composante n\'a pas de montant ; M1 : total au montant calculé qui lit une case refusée (à-nouveaux) : refusé', () => {
  const r = run(journal([OUV()]));
  const t = K(r, A('110'));
  assert.equal(r.cases[A('110')].appli, null);
  assert.deepEqual([t.calcule, t.ecart, t.refus], [null, null, 'total']);
  assert.match(t.raison, /^total dont la case 2033-A\|\d{3} n'a pas de montant de l'appli$/);
  // M1 : sans à-nouveaux, une immobilisation par ligne : les cases de fin du 2033-C ont un montant (code) mais sont refusées ; leur total aussi
  const m = run(journal([{ ...banque(NEUF.map((c) => [c, 1000])) }])); // inventé
  assert.ok(Number.isInteger(m.cases[C('496')].appli), 'le total a un montant de l\'appli');
  assert.equal(m.cases[C('406')].comparaison.refus, 'a-nouveaux');
  const u = K(m, C('496'));
  assert.deepEqual([u.calcule, u.calcule_exact, u.ecart, u.refus], [null, null, null, 'total']);
  assert.equal(u.raison, 'total dont la case 2033-C|406 n\'a pas de montant de l\'appli');
});

test('ecart-2 T11 : journal absent : rien de calculé partout (jamais 0)', () => {
  const r = run(null);
  for (const lc of LIASSE_CASES.cases) {
    const k = K(r, idCase(lc.formulaire, lc.case));
    assert.equal(k.calcule, null); assert.equal(k.calcule_exact, null); assert.equal(k.ecart, null);
    if ((lc.type || 'montant') === 'montant') { assert.equal(k.refus, 'journal'); assert.match(k.raison, /journal absent : rien de calculé/); }
  }
});

test('ecart-2 T12 : effectif, coche, date : aucun montant de comparaison ; comparaison en nombre gardée dans la raison', () => {
  const r = run(journal([OUV()]));
  for (const lc of LIASSE_CASES.cases.filter((c) => c.type && c.type !== 'montant')) {
    const k = K(r, idCase(lc.formulaire, lc.case));
    assert.deepEqual([k.calcule, k.imprime, k.ecart], [null, null, null]);
    assert.equal(k.raison, `case qui n'est pas un montant (${lc.type}) : pas d'écart en centimes`);
  }
});

test('ecart-2 T13 : jumeau de statut : avec et sans comparaison, chaque case et le jeu identiques hors du champ « comparaison »', () => {
  const sans = (/** @type {any} */ x) => { const { comparaison, ...y } = x; return y; };
  const cfg = { ...CFG, liasse_repris: true };
  const aProuver = journal([OUV(), { ...banque([]), lignes: [L('627000', 50000, 0, 'a-prouver'), L('512000', 0, 50000)] }]); // inventé : case à prouver d'écart nul
  for (const j of [aProuver, journal([OUV(), banque([['627000', 1250], ['635100', 1040]])]), journal([banque(NEUF.map((c) => [c, 1000]))]), journal([OUV()]), null]) {
    for (const liasse of [plaquette({ [B('242')]: 1300, [B('264')]: 2300 }), plaquette({ [B('242')]: 50000 }), null]) { // inventé
      const a = casesEntite({ an: AN, cfg, journal: j, liasse, regles: LIASSE_IS }), b = casesEntite({ an: AN, cfg, journal: j, liasse, regles: LIASSE_IS, comparer: false });
      for (const id of Object.keys(b.cases)) { assert.ok(a.cases[id].comparaison, id); assert.deepEqual(sans(a.cases[id]), b.cases[id], id); }
      assert.deepEqual(a.compteur, b.compteur); assert.deepEqual(a.causes_globales, b.causes_globales);
      assert.deepEqual(a.impot, b.impot); assert.deepEqual(a.resultat_avant_is, b.resultat_avant_is);
      assert.ok(Object.values(b.cases).every((/** @type {any} */ x) => !('comparaison' in x)));
    }
  }
});

test('ecart-2 T14 / T21 : case des corrections fiscales réécrite après la boucle : montant final, calculé_exact null', () => {
  const corrections = { lignes: [{ motif: 'don', case: '330', centimes: 20050, raison: 'don lu (inventé)' }] }; // inventé
  const r = run(journal([OUV()]), plaquette({ [B('330')]: 20000 }), { corrections });
  const x = r.cases[B('330')];
  assert.equal(x.appli, 201);
  assert.deepEqual([x.comparaison.calcule, x.comparaison.calcule_exact, x.comparaison.imprime, x.comparaison.ecart], [20100, null, 20000, 100]);
  // sans corrections, la même case n'a pas de montant (hors calcul) : la comparaison suit la case finale
  const s = run(journal([OUV()]), plaquette({ [B('330')]: 20000 }));
  assert.equal(s.cases[B('330')].comparaison.calcule, null);
});

test('ecart-2 T17 : case de sansMontant : montant refusé avec la raison posée pour la case', () => {
  const r = run(journal([banque(NEUF.map((c) => [c, 1000]))])); // inventé
  const k = K(r, A('182'));
  assert.deepEqual([k.calcule, k.calcule_exact, k.refus], [null, null, 'sans-montant']);
  assert.match(k.raison, /^montant non calculé : /); assert.ok(r.cases[A('182')].raison.includes(k.raison.slice('montant non calculé : '.length)));
});

test('ecart-2 T18 : case de sansValeurVA : montant refusé avec la raison de la règle de nature', () => {
  const ZZ = { source: 'b5', origine: 'od', date: `${AN}-12-31`, lignes: [L('486000', 1000, 0), L('491000', 0, 300), L('590000', 0, 200), L('409100', 1000, 0), L('681700', 500, 0), L('512000', 0, 2000)] }; // inventé
  const r = run(journal([OUV(), ZZ]));
  const ids = Object.keys(r.cases).filter((id) => r.cases[id].comparaison.refus === 'sans-valeur-va');
  assert.ok(ids.length > 0);
  for (const id of ids) { const k = K(r, id); assert.equal(k.calcule, null); assert.equal(k.calcule_exact, null); assert.match(k.raison, /^montant non calculé : compte \d+ : /); }
});

test('ecart-2 T19 / M2 : case zpDe à prouver : calculé et calculé_exact null (jamais la valeur forcée) ; zpDe prouvée à 0 : comparée', () => {
  const ZZ = { source: 'b5', origine: 'od', date: `${AN}-12-31`, lignes: [L('590000', 0, 200), L('681700', 200, 0)] }; // inventé
  const r = run(journal([OUV(), ZZ]), plaquette({ [A('086')]: 10000 }));
  const k = K(r, A('086'));
  assert.equal(r.cases[A('086')].statut, 'a-prouver');
  assert.deepEqual([k.calcule, k.calcule_exact, k.ecart, k.partiel, k.refus], [null, null, null, false, 'zero-a-prouver']);
  assert.match(k.raison, /^montant non calculé : dépréciation possible \(compte 590000\)/);
  // jumeau M2 : même case prouvée à 0 (aucun compte du cadre) : pas refusée
  const s = run(journal([OUV()]), plaquette({ [A('086')]: 10000 }));
  assert.equal(s.cases[A('086')].statut, 'ecart');
  assert.deepEqual([K(s, A('086')).calcule, K(s, A('086')).ecart, K(s, A('086')).refus], [0, -10000, null]);
});

test('ecart-2 T20 : à-nouveaux absents : reconnus par l\'ensemble (2033-C et ZPC de bilan), jamais par le texte de la raison', () => {
  const r = run(journal([banque(NEUF.map((c) => [c, 1000]))])); // inventé
  for (const id of [C('406'), C('480'), A('066')]) {
    const x = r.cases[id], k = x.comparaison;
    assert.equal(x.statut, 'a-prouver', id);
    assert.deepEqual([k.calcule, k.calcule_exact, k.refus], [null, null, 'a-nouveaux'], id);
    assert.match(k.raison, /^montant non calculé : à-nouveaux absents du journal/);
  }
  assert.equal(r.cases[C('406')].appli, 10, 'x.appli inchangé (montant du code)');
  // texte seul : statut à case nommée dont la raison dit « à-nouveaux absents » : la case garde son montant (lignes connues)
  const t = run(journal([OUV(), banque([['627000', 50000]])], [{ quoi: 'pièce x', statut: 'a-prouver', raison: 'à-nouveaux absents du journal', cases: [B('242')] }])); // inventé
  assert.match(t.cases[B('242')].raison, /à-nouveaux absents/);
  assert.deepEqual([K(t, B('242')).calcule, K(t, B('242')).partiel, K(t, B('242')).refus], [50000, true, null]);
});

test('ecart-2 T22 : vide des deux côtés : pas de comparaison, jamais un écart 0', () => {
  const r = run(journal([OUV()]), plaquette({ [A('072')]: null }));
  const k = K(r, A('072'));
  assert.deepEqual([k.calcule, k.imprime, k.ecart], [null, null, null]);
  assert.equal(k.raison, 'pas de comparaison : ni montant de l\'appli ni montant imprimé ; aucune ligne de l\'appli dans cette case');
});

test('ecart-2 T23 : 982 reprise de la 870 de la plaquette précédente : repris, raison « repris », jamais « calculé »', () => {
  const an = EXERCICES_REPRIS[0];
  const n1 = { cases: { [idCase('2033-D', '870')]: { etat: 'imprime', centimes: 700000 } }, a_prouver: [] }; // inventé
  const r = casesEntite({ an, cfg: CFG, journal: journal([OUV(an)], [], an), liasse: plaquette({ [idCase('2033-D', '982')]: 600000 }), regles: LIASSE_IS, n1 });
  const k = r.cases[idCase('2033-D', '982')].comparaison;
  assert.equal(r.cases[idCase('2033-D', '982')].appli, 7000);
  assert.deepEqual([k.calcule, k.repris, k.partiel, k.ecart], [700000, true, false, 100000]);
  assert.equal(k.raison, RAISON_982); assert.match(k.raison, /repris/);
});

test('ecart-2 T15 (vue liasse) : champs recopiés du jeu tels quels, null gardé null ; jeu d\'une ancienne version : champs absents', async () => {
  const r = run(journal([OUV(), banque([['627000', 50000]])]), plaquette({ [B('242')]: 30000, [B('244')]: null })); // inventé
  const faits = (/** @type {any} */ v) => /** @type {any} */ ({ jeuActif: async (/** @type {string} */ m) => m.startsWith('liasse-appli-') ? { cle: 'jeu:x', valeur: v } : null });
  const v = { version_code: VERSION_LIASSE_ENTITE, sources: { journal: null, liasse: null }, cases: r.cases, compteur: r.compteur };
  const ok = await chercherLiasseEntite(AN, 'ZZ', {}, '', faits(v), CFG);
  const l = (/** @type {string} */ id) => /** @type {any} */ (ok.lignes.find((y) => y.case === id));
  assert.deepEqual([l(B('242')).calcule, l(B('242')).imprime_centimes, l(B('242')).ecart, l(B('242')).raison_ecart], [50000, 30000, 20000, null]);
  assert.deepEqual([l(B('244')).calcule, l(B('244')).imprime_centimes, l(B('244')).ecart], [0, null, null]); // 0 calculé par le code (aucun doute), case absente : écart null
  assert.equal(l(B('244')).raison_ecart, r.cases[B('244')].comparaison.raison);
  const vieux = Object.fromEntries(Object.entries(r.cases).map(([id, x]) => { const { comparaison, ...y } = /** @type {any} */ (x); return [id, y]; }));
  const a = await chercherLiasseEntite(AN, 'ZZ', {}, '', faits({ ...v, cases: vieux }), CFG);
  assert.ok(a.lignes.every((y) => !('calcule' in y) && !('ecart' in y)));
});

// ---------- fusion avec le lot liasse-chelsy-ameliorations-1 : case non due du 2033-E (tableau « non à fournir ») ----------
// Panne : comparaison posée avant la réécriture « non à fournir » (ou sans l'ensemble des cases non dues) → calculé ou imprimé lus, le test échoue.
import { REGLES_ENTITE, RAISON_NON_DUE } from '../compta/faits/liasse-entite.js';
import { VERSIONS } from '../compta/faits/pieces-entite.js';
test('ecart-2 T25 (fusion) : case non due du 2033-E : pas de comparaison (calcule, imprime, ecart null, refus null, « case non due, non comparée ») ; 125 « comparees » comparée ; aucun total refusé à tort', () => {
  const E = (/** @type {string} */ k) => idCase('2033-E', k);
  const piece = (/** @type {any} */ o = {}) => ({ capital: 100000, parts: 100, associes: [{ forme: 'physique', nom: 'Jean DUPONT', parts: 100 }], ...o }); // inventé
  const JUR = { version_code: VERSIONS.jur, attestation: piece(), statuts: piece({ droits_egaux: 'oui', periode_civile: 'oui' }), a_prouver: [] };
  const od = (/** @type {any[]} */ ...lignes) => ({ source: 'od-x', origine: 'od', date: `${AN}-06-01`, lignes });
  const ouv = { source: `ouverture-${AN}`, origine: 'ouverture', date: `${AN}-01-01`, lignes: [L('512000', 100000, 0), L('101300', 0, 100000)] }; // inventé
  const j = journal([ouv, od(L('512000', 500, 0), L('768000', 0, 500)), od(L('627000', 3000, 0), L('512000', 0, 3000))]); // inventé : intérêts, frais de banque
  // plaquette : 280 à 5 €, 125 à 20 € (comparée), 106 et 152 imprimés (non dus : jamais lus)
  const p = plaquette({ [B('280')]: 500, [E('125')]: 2000, [E('106')]: 4000, [E('152')]: 7000 }); // inventé
  const regles = { ...REGLES_ENTITE, loyers: { entites: {} } };
  const r = casesEntite({ an: AN, cfg: CFG, journal: j, liasse: p, regles: LIASSE_IS, jur: JUR, entite: 'TESTE', pieces: [], reglesEntite: regles });
  assert.equal(r.non_a_fournir.applique, true, r.non_a_fournir.raison);
  // jumeau sans la règle : 106 et 152 ont une comparaison lue (imprimé présent) : la règle est bien ce qui l'enlève
  const sans = casesEntite({ an: AN, cfg: CFG, journal: j, liasse: p, regles: LIASSE_IS, jur: JUR, entite: 'TESTE', pieces: [], reglesEntite: { ...regles, non_a_fournir: { ...regles.non_a_fournir, cases: ['106'] } } });
  assert.equal(sans.non_a_fournir.applique, false);
  assert.equal(K(sans, E('106')).imprime, 4000); assert.equal(K(sans, E('152')).imprime, 7000);
  for (const lc of LIASSE_CASES.cases.filter((x) => x.formulaire === '2033-E')) {
    const id = E(lc.case), x = r.cases[id];
    if (!x || id === E('125')) continue;
    assert.equal(x.non_a_fournir, true, id); assert.equal(x.appli, null, id);
    assert.deepEqual(K(r, id), { calcule: null, calcule_exact: null, imprime: null, ecart: null, partiel: false, aucune_ligne: false, repris: false, refus: null, raison: RAISON_NON_DUE }, id);
  }
  assert.equal(RAISON_NON_DUE, 'case non due, non comparée');
  // 125 (« comparees ») : calculée 30 €, comparée à 20 €, écart +10 €
  assert.equal(r.cases[E('125')].non_a_fournir, true);
  assert.deepEqual([K(r, E('125')).calcule, K(r, E('125')).imprime, K(r, E('125')).ecart], [3000, 2000, 1000]);
  // aucun total hors du 2033-E ne lit une case du 2033-E ; aucun total n'est refusé à cause d'une case non due
  for (const [id, x] of Object.entries(r.cases)) if (!id.startsWith('2033-E') && x.comparaison) assert.doesNotMatch(String(x.comparaison.raison || ''), /2033-E/, id);
  // statuts inchangés par la comparaison (jumeau comparer: false)
  const nu = casesEntite({ an: AN, cfg: CFG, journal: j, liasse: p, regles: LIASSE_IS, jur: JUR, entite: 'TESTE', pieces: [], reglesEntite: regles, comparer: false });
  for (const [id, x] of Object.entries(r.cases)) { const { comparaison, ...reste } = x; assert.deepEqual(reste, nu.cases[id], id); }
  assert.deepEqual(r.compteur, nu.compteur);
});
