// Lot liasse-ecarts-2 (fiche docs/lancements/LOT-liasse-ecarts-2.json) : cause des écarts du 2033-E (125 : même cause que 2033-B 242
// hors loyers listés ; 146 : loyer lu sur la pièce, absent de la plaquette) et choix liasse-ecart-document-gagne (case en écart dont
// la cause « ecarts-des-comptes » couvre tout l'écart et dont chaque ligne est « prouve » : « juste » avec avertissement).
// Journal, grand livre, plaquette et pièce inventés ; comptes écrits par préfixe PCG (montants inventés, en centimes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casesEntite, causeEcartCase, causeEcart125, causeEcart146, justeParDocument, VERSION_LIASSE_ENTITE, REGLES_ENTITE, RAISON_A_PRESENTER } from '../compta/faits/liasse-entite.js';
import { comparer } from '../compta/faits/journal-entite.js';
import { centimesIS } from '../api/_liasse_is.js';
import { centimesValeurAjoutee } from '../compta/faits/valeur-ajoutee.js';
import { LIASSE_IS } from '../api/_config.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';
import { IDS_DEFICITS } from '../compta/faits/deficits-entite.js';
import { REPRIS } from '../compta/preuves/reprise-n1.js';

const AN = 2029, ENT = 'TESTE', SHA = 'c'.repeat(64); // inventé
const DEP = JSON.parse((await import('node:fs')).readFileSync(new URL('../config/liasse-dependances.json', import.meta.url), 'utf8'));
const b = (/** @type {number} */ debit, /** @type {number} */ credit, statut = 'prouve') => ({ debit, credit, solde: debit - credit, statut });
const ART = 'texte inventé § 2'; // inventé
const CAUSES = () => ({
  '6354': { cause: 'explique', article: ART, si_od: 'notaire-frais', garde_exacte: true },
  '6358': { cause: 'explique', article: ART, od: 'notaire-frais' },
  '6227': { cause: 'explique', article: ART, od: 'notaire-frais' },
  '678': { cause: 'explique', article: ART, od: 'notaire-correction', prouve_comptes: true },
  '467': { cause: 'explique', article: ART, si_od: 'notaire-', gl_nul: true, solde_imprime: true },
  '4091': { cause: 'explique', article: ART, od: 'correction-a' },
  '4011': { cause: 'explique', article: ART, od: 'correction-a' },
});
const CFG = (/** @type {any} */ causes = CAUSES()) => ({ comptes: { 'banque-x': '512' }, comptes_a_prouver: {}, alternatives: {}, correspondance: {}, causes });
// appli : frais du notaire par nature (préfixes 6358, 6227), correction (678, jambe de tiers 4551 à prouver), loyer listé (6132, pièce lue)
const BAL = () => ({ '1013': b(0, 100000), '706': b(0, 150000), '512': b(188000, 0), '467': b(2000, 1800), '6358': b(500, 0), '6227': b(300, 0), '678': b(4000, 0), '4551': b(0, 3000, 'a-prouver'), '6132': b(60000, 0) }); // inventé
// grand livre du cabinet : provision du notaire passée en 6354 en bloc ; loyer au même montant
const GL0 = { '1013': [0, 100000], '706': [0, 150000], '512': [188000, 0], '6354': [2000, 0], '6132': [60000, 0] }; // inventé
const gl = (/** @type {Record<string, number[]>} */ G = GL0) => ({ totaux: Object.fromEntries(Object.entries(G).map(([n, [d, c]]) => [n, { debit: d, credit: c, solde: d - c }])) });
const L = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, statut = 'prouve') => ({ compte, debit, credit, statut });
const ODS = () => [
  { source: 'notaire-frais', origine: 'od', lignes: [L('6358', 300, 0), L('6227', 300, 0), L('467', 0, 600)] }, // inventé
  { source: 'notaire-frais-transfert', origine: 'od', lignes: [L('6358', 200, 0), L('467', 0, 200)] }, // inventé
  { source: 'notaire-correction', origine: 'od', lignes: [L('678', 4000, 0), L('4551', 0, 3000, 'a-prouver'), L('467', 0, 1000)] }, // inventé
];
const NOT = () => ({ quoi: 'frais du notaire', statut: 'prouve', raison: null, garde: 2000, solde_imprime: -200 }); // inventé
function journal(/** @type {any} */ o = {}) {
  const j = { balance: o.balance || BAL(), ecritures: o.ecritures || ODS(), auxiliaires: {}, statuts: o.statuts || [NOT()], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512', date: `${AN}-12-31`, egal: true }] } };
  const cmp = comparer(j, gl(o.gl), o.cfg || CFG(), new Set(), { an: AN, notaire: NOT() });
  if (o.ligne) for (const l of cmp.lignes) if (o.ligne[l.gl]) Object.assign(l, o.ligne[l.gl]);
  return { ...j, comparaison: cmp };
}
function plaquette(/** @type {Record<string, number>} */ v) {
  /** @type {Record<string, any>} */ const cases = {};
  for (const c of LIASSE_CASES.cases) { const id = `${c.formulaire}|${c.case}`; cases[id] = id in v ? { etat: 'imprime', centimes: v[id] * 100 } : { etat: 'vide-ancre', centimes: 0 }; }
  return { cases, a_prouver: [] };
}
const B = (/** @type {string} */ k) => `2033-B|${k}`, E = (/** @type {string} */ k) => `2033-E|${k}`, A = (/** @type {string} */ k) => `2033-A|${k}`;
const PL = { [B('244')]: 20, [B('242')]: 600 }; // inventé : 242 du cabinet = grand livre (loyer), 125 et 146 à zéro
const LOYER = { comptes: ['6132'], entree: 'loyer', piece_sha: SHA, bien_corporel: true, plus_de_six_mois: true, sous_location: false, debut: '2011-02-07', fin: null }; // inventé
const RE = (/** @type {any} */ loyer = LOYER) => ({ ...REGLES_ENTITE, loyers: { entites: loyer ? { [ENT]: [loyer] } : {} }, non_a_fournir: null });
const PIECES = [{ sha: SHA, effet: '2020-01-01' }]; // inventé
const run = (/** @type {any} */ o = {}) => casesEntite({ an: AN, cfg: o.cfg || CFG(), journal: o.journal || journal(), liasse: plaquette(o.p || PL), regles: LIASSE_IS, entite: ENT, pieces: o.pieces === undefined ? PIECES : o.pieces, reglesEntite: o.re || RE(), ...(o.sans ? { regleDocument: false } : {}) });
const sansCause = (/** @type {any} */ r, /** @type {string} */ id) => { assert.equal(r.cases[id].statut, 'ecart', id); assert.equal(r.cases[id].cause, null, id); assert.match(r.cases[id].raison, /écart sans cause écrite/, id); assert.equal(r.cases[id].avertissement, undefined, id); };
const docJuste = (/** @type {any} */ r, /** @type {string} */ id) => {
  const x = r.cases[id];
  assert.equal(x.statut, 'juste', id); assert.equal(x.cause, 'ecarts-des-comptes', id);
  assert.match(x.avertissement, /^écart avec la liasse du cabinet : appli -?\d+ €, plaquette -?\d+ € ; /, id);
  assert.ok(x.avertissement.includes(`appli ${x.appli} €, plaquette ${x.imprime} €`), id);
  assert.ok(x.avertissement.includes(x.raison), id);
  assert.ok(x.avertissement.endsWith(RAISON_A_PRESENTER(AN)), id);
  assert.ok(r.compteur.avertissements.includes(id), id);
};

test('ec2-0 : version de la liasse montée à 37', () => {
  assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-37');
  assert.match(RAISON_A_PRESENTER(AN), /présumés erronés/); assert.match(RAISON_A_PRESENTER(AN), /PCG art\. 122-6/); assert.match(RAISON_A_PRESENTER(AN), /CGI art\. 38-4 bis/);
  assert.match(RAISON_A_PRESENTER(AN), new RegExp(`écarts ${AN}`));
});

test('ec2-1 (B4, MOYEN 1) : causeEcartCase rend statuts_lignes (compte du grand livre, statut lu), grand livre et écart en centimes ; null sans changement', () => {
  const j = journal(), c = centimesIS(Object.fromEntries(Object.entries(j.balance).map(([n, x]) => [n, { lib: '', debit: x.debit, credit: x.credit }])), LIASSE_IS);
  const k = /** @type {any} */ (causeEcartCase({ id: B('242'), imprime: 600, journal: j, cfg: CFG(), regles: LIASSE_IS, c })); // inventé
  assert.equal(k.cause, 'ecarts-des-comptes');
  assert.deepEqual(k.statuts_lignes.map((/** @type {any} */ x) => [x.compte, x.statut]).sort(), [['6132', 'prouve'], ['6227', 'prouve']]);
  assert.equal(k.gl_centimes, 60000); assert.equal(k.ecart_centimes, 300); // inventé : 600 € de loyer au grand livre ; 3 € de frais en plus côté appli
  assert.equal(causeEcartCase({ id: B('242'), imprime: 601, journal: j, cfg: CFG(), regles: LIASSE_IS, c }), null); // inventé
  assert.equal(causeEcartCase({ id: E('125'), imprime: 0, journal: j, cfg: CFG(), regles: LIASSE_IS, c }), null);
});

test('ec2-2 (A2 + B) : 2033-E 125 causée « même cause que 2033-B 242 hors loyers listés », puis juste avec avertissement', () => {
  const r = run(), x = r.cases[E('125')], x242 = r.cases[B('242')];
  assert.equal(x.cause, 'ecarts-des-comptes');
  assert.equal(x.raison, `même cause que 2033-B 242 hors loyers listés ; ${x242.raison}`);
  assert.equal(x.appli, 3); assert.equal(x.imprime, 0); // inventé
  docJuste(r, E('125')); docJuste(r, B('242'));
  // la comparaison en centimes reste affichée telle quelle
  assert.equal(x.comparaison.ecart, 300); // inventé
});

test('ec2-3 (A3) : 2033-E 146 causée « loyer lu sur la pièce, absent de la plaquette », reste en écart, sans avertissement', () => {
  const r = run(), x = r.cases[E('146')];
  assert.equal(x.statut, 'ecart'); assert.equal(x.cause, 'loyer-hors-plaquette');
  assert.match(x.raison, /^loyer lu sur la pièce, absent de la plaquette/); assert.match(x.raison, /liasse-125-loyer-piece/); assert.match(x.raison, /6132/);
  assert.equal(x.avertissement, undefined); assert.ok(!r.compteur.avertissements.includes(E('146')));
  // sans_cause : ni 125 ni 146
  assert.equal(r.compteur.sans_cause, Object.values(r.cases).filter((/** @type {any} */ c) => c.statut === 'ecart' && !c.cause).length);
  for (const id of [E('125'), E('146')]) assert.ok(r.cases[id].cause, id);
});

test('ec2-4 (B, cas réel 242 / 244 / 300) : causées, toutes lignes « prouve » : juste avec avertissement ; notaire à prouver : écart ou à prouver', () => {
  const r = run();
  for (const id of [B('242'), B('244'), B('300'), E('125')]) docJuste(r, id);
  assert.deepEqual([...r.compteur.avertissements].sort(), [B('242'), B('244'), B('300'), E('125')].sort());
  const n = run({ journal: journal({ statuts: [{ ...NOT(), statut: 'a-prouver' }] }) });
  for (const id of [B('244'), E('125')]) { assert.notEqual(n.cases[id].statut, 'juste', id); assert.equal(n.cases[id].avertissement, undefined, id); }
  assert.ok(!n.compteur.avertissements.includes(B('244')));
});

test('ec2-5 (cas réel 280) : ligne « repris-n-1 » : la cause reste, la case reste en écart, aucun avertissement ; 125 aussi', () => {
  const r = run({ journal: journal({ ligne: { '6227': { statut: REPRIS } } }) });
  for (const id of [B('242'), E('125')]) {
    assert.equal(r.cases[id].statut, 'ecart', id); assert.equal(r.cases[id].cause, 'ecarts-des-comptes', id);
    assert.equal(r.cases[id].avertissement, undefined, id); assert.ok(!r.compteur.avertissements.includes(id), id);
  }
  assert.match(r.cases[B('242')].raison, /reprise des comptes N-1/);
  docJuste(r, B('244'));
});

test('ec2-6 (pièges de A2) : 242 sans cause, 242 juste, compte de 242 hors 125 non listé, arrondi du grand livre différent : 125 sans cause', () => {
  // plaquette de 242 différente du grand livre : causeEcartCase rend null pour 242, donc 125 aussi
  sansCause(run({ p: { ...PL, [B('242')]: 601 } }), E('125')); // inventé
  // 242 égale à la plaquette (aucun écart) : 125 sans cause
  { const r = run({ p: { ...PL, [B('242')]: 603 } }); assert.equal(r.cases[B('242')].statut, 'juste'); sansCause(r, E('125')); } // inventé
  // plaquette de 125 qui ne vaut pas le grand livre de 242 moins le loyer
  sansCause(run({ p: { ...PL, [E('125')]: 1 } }), E('125')); // inventé
  // un compte de 242 qui va en 121 (préfixe 606), pas un loyer : 125 sans cause
  const bal = { ...BAL(), '6061': b(1000, 0), '706': b(0, 151000) }; // inventé
  const G = { ...GL0, '6061': [1000, 0], '706': [0, 151000] }; // inventé
  const r = run({ journal: journal({ balance: bal, gl: G }), p: { ...PL, [B('242')]: 610 } }); // inventé
  assert.equal(r.cases[B('242')].cause, 'ecarts-des-comptes'); sansCause(r, E('125'));
});

test('ec2-7 (pièges de A3) : plaquette non nulle, autre contributeur, loyer refusé, ligne du loyer non « prouve » : 146 sans cause', () => {
  sansCause(run({ p: { ...PL, [E('146')]: 1 } }), E('146')); // inventé
  // pièce du loyer non lue : 146 à prouver, inchangée (jamais une cause)
  { const r = run({ pieces: [] }); assert.equal(r.cases[E('146')].statut, 'a-prouver'); assert.equal(r.cases[E('146')].cause, null); }
  // second loyer non listé (préfixe 6135) : 146 à prouver par la nature, jamais une cause
  { const bal = { ...BAL(), '6135': b(1000, 0), '706': b(0, 151000) }, G = { ...GL0, '6135': [1000, 0], '706': [0, 151000] }; // inventé
    const r = run({ journal: journal({ balance: bal, gl: G }), p: { ...PL, [B('242')]: 610 } }); assert.notEqual(r.cases[E('146')].cause, 'loyer-hors-plaquette'); } // inventé
  // ligne de comparaison du loyer « a-prouver » (balance prouvée) : 146 sans cause, 242 et 125 sans passage à juste
  { const r = run({ journal: journal({ ligne: { '6132': { statut: 'a-prouver' } } }) }); sansCause(r, E('146')); assert.notEqual(r.cases[B('242')].statut, 'juste'); }
  // ligne du loyer absente de la comparaison : 146 sans cause
  { const j = journal(); j.comparaison.lignes = j.comparaison.lignes.filter((/** @type {any} */ l) => l.gl !== '6132'); sansCause(run({ journal: j }), E('146')); }
});

test('ec2-8 (B7) : case 2033-A en écart, cause « ecarts-des-comptes », toutes lignes « prouve » : juste avec avertissement', () => {
  const ecr = [...ODS(), { source: 'correction-a', origine: 'od', lignes: [L('4091', 700, 0), L('4011', 0, 700)] }]; // inventé
  const bal = { ...BAL(), '4091': b(700, 0), '4011': b(0, 700) }; // inventé
  const r = run({ journal: journal({ balance: bal, ecritures: ecr }) });
  docJuste(r, A('064'));
  assert.equal(r.cases[A('064')].appli, 7); assert.equal(r.cases[A('064')].imprime, 0); // inventé
});

test('ec2-9 : décision « juste » : lit cause et statuts seulement ; statut a-prouver, inconnu, absent, liste vide ou absente : jamais juste, jamais d\'exception', () => {
  const k = (/** @type {any} */ s, cause = 'ecarts-des-comptes') => ({ cause, raison: 'x', statuts_lignes: s });
  assert.equal(justeParDocument(k([{ compte: '1', statut: 'prouve' }])), true);
  for (const s of [[], undefined, null, 'prouve', [{ compte: '1', statut: 'a-prouver' }], [{ compte: '1', statut: 'prouve' }, { compte: '2', statut: 'xyz' }], [{ compte: '1' }], [null], [{ compte: '1', statut: REPRIS }]]) assert.equal(justeParDocument(k(s)), false, JSON.stringify(s));
  assert.equal(justeParDocument(k([{ compte: '1', statut: 'prouve' }], 'loyer-hors-plaquette')), false);
  assert.equal(justeParDocument(null), false); assert.equal(justeParDocument(undefined), false);
});

test('ec2-10 (B8) : totaux, corrections, résultat fiscal, déficits, impôt et résultat avant IS identiques avec et sans la règle ; seules les cases averties changent', () => {
  const avec = run(), sans = run({ sans: true });
  assert.deepEqual(sans.compteur.avertissements, []);
  const hors = [...Object.keys(DEP.totaux), ...Object.keys(DEP.corrections || {}).filter((k) => !k.startsWith('_')), ...Object.keys(DEP.resultat_fiscal || {}).filter((k) => !k.startsWith('_')), ...IDS_DEFICITS];
  for (const id of hors) if (avec.cases[id]) assert.deepEqual(avec.cases[id], sans.cases[id], id);
  assert.deepEqual(avec.impot, sans.impot); assert.deepEqual(avec.resultat_avant_is, sans.resultat_avant_is);
  for (const [id, x] of Object.entries(avec.cases)) {
    if (avec.compteur.avertissements.includes(id)) {
      const { statut, avertissement, ...reste } = x, { statut: s0, ...reste0 } = sans.cases[id];
      assert.equal(s0, 'ecart', id); assert.equal(statut, 'juste', id); assert.ok(avertissement, id); assert.deepEqual(reste, reste0, id);
    } else assert.deepEqual(x, sans.cases[id], id);
  }
  // étape 38 : justes + n, bloquantes − n
  const n = avec.compteur.avertissements.length;
  assert.equal(n, 4);
  assert.equal(avec.compteur.etape38.justes, sans.compteur.etape38.justes + n);
  assert.equal(avec.compteur.etape38.bloquantes, sans.compteur.etape38.bloquantes - n);
  assert.equal(avec.compteur.par_statut.juste, sans.compteur.par_statut.juste + n);
  assert.equal(avec.compteur.par_statut.ecart, sans.compteur.par_statut.ecart - n);
  assert.equal(avec.compteur.sans_cause, sans.compteur.sans_cause);
});

test('ec2-11 (MOYEN 2, ordre) : boucle des causes, puis 125 et 146, puis le passage à juste : la cause de 125 ne dépend pas de la règle', () => {
  const avec = run(), sans = run({ sans: true });
  for (const id of [E('125'), E('146')]) { assert.equal(avec.cases[id].cause, sans.cases[id].cause, id); assert.equal(avec.cases[id].raison, sans.cases[id].raison, id); }
  // 242 vue « ecart » par la cause de 125 : la raison de 125 recopie celle de 242 gardée pendant la boucle
  assert.equal(sans.cases[B('242')].statut, 'ecart'); assert.equal(avec.cases[E('125')].raison, `même cause que 2033-B 242 hors loyers listés ; ${sans.cases[B('242')].raison}`);
});

test('ec2-12 : aucun avertissement sans écart causé (journal absent ; plaquette égale)', () => {
  const r = casesEntite({ an: AN, cfg: CFG(), journal: null, liasse: plaquette(PL), regles: LIASSE_IS, entite: ENT, pieces: PIECES, reglesEntite: RE() });
  assert.deepEqual(r.compteur.avertissements, []);
  assert.ok(Object.values(r.cases).every((/** @type {any} */ x) => x.avertissement === undefined));
});

test('ec2-13 : calcul relancé deux fois sur le même journal : même résultat', () => {
  assert.deepEqual(run(), run());
});

test('ec2-14 (B6) : chercherLiasseEntite recopie le champ avertissement sur la ligne de la case, et le compteur tel quel', async () => {
  const { chercherLiasseEntite } = await import('../api/_compta_liasse_entite.js');
  const r = run();
  const faits = /** @type {any} */ ({ jeuActif: async (/** @type {string} */ m) => m.startsWith('liasse-appli-') ? { cle: 'jeu:x', valeur: { version_code: VERSION_LIASSE_ENTITE, sources: { journal: null, liasse: null }, cases: r.cases, compteur: r.compteur } } : null });
  const v = await chercherLiasseEntite(AN, 'ZZ', {}, '', faits, CFG());
  const l = (/** @type {string} */ id) => /** @type {any} */ (v.lignes.find((y) => y.case === id));
  assert.equal(l(E('125')).avertissement, r.cases[E('125')].avertissement);
  assert.equal(l(E('146')).avertissement, undefined);
  assert.deepEqual(v.enPlus.compteur.avertissements, r.compteur.avertissements);
});

// ---------- causes du 2033-E, fonctions seules (chaque condition fermée isolée) ----------
const VAR = LIASSE_IS.valeur_ajoutee;
/** entrée inventée de causeEcart125 / causeEcart146 : 242 = loyer listé (sans écart) + frais 6227 expliqués ; o modifie la base */
function entree(/** @type {any} */ o = {}) {
  const balance = { '6132': b(60000, 0), '6227': b(300, 0), ...(o.balance || {}) }; // inventé
  const comptes = Object.fromEntries(Object.entries(balance).map(([n, x]) => [n, { debit: x.debit, credit: x.credit }]));
  const va = centimesValeurAjoutee(comptes, VAR);
  if (o.va) o.va(va);
  const lignes = [{ gl: '6132', appli: ['6132'], gl_solde: 60000, appli_solde: 60000, statut: 'prouve' }, { gl: '6227', appli: ['6227'], gl_solde: 0, appli_solde: 300, statut: 'prouve' }, ...(o.lignes || [])]; // inventé
  if (o.ligne) for (const l of lignes) if (o.ligne[l.gl]) Object.assign(l, o.ligne[l.gl]);
  const k242 = { cause: 'ecarts-des-comptes', raison: 'r242', statuts_lignes: lignes.filter((l) => l.gl !== 'hors').map((l) => ({ compte: l.gl, statut: l.statut })), gl_centimes: 60000, ecart_centimes: 300, ...(o.k242 || {}) }; // inventé
  const cases = { [E('125')]: { statut: 'ecart', imprime: 0, appli: 3, cause: null }, [B('242')]: { statut: 'ecart', cause: 'ecarts-des-comptes', raison: 'r242' }, [E('146')]: { statut: 'ecart', imprime: 0, appli: 600, cause: null }, ...(o.cases || {}) }; // inventé
  return { cases, causesGardees: new Map([[B('242'), k242]]), journal: { comparaison: { lignes } }, balance, comptes, va, VAR, loyers: { lus: new Set(o.lus || ['6132']) } };
}
test('ec2-15 (A2, MOYEN 3) : chaque condition de 125 isolée : contributeur hors 242, compte du grand livre ou de l\'appli hors 125, loyer en écart, ligne mêlée', () => {
  const k = /** @type {any} */ (causeEcart125(entree()));
  assert.deepEqual([k.cause, k.raison, k.gl_centimes, k.ecart_centimes], ['ecarts-des-comptes', 'même cause que 2033-B 242 hors loyers listés ; r242', 0, 300]);
  assert.deepEqual(k.statuts_lignes, [{ compte: '6227', statut: 'prouve' }]);
  // contributeur de 125 absent des lignes de 242 (écart rendu cohérent : seul le compte des contributeurs refuse)
  assert.equal(causeEcart125(entree({ balance: { '6228': b(100, 0) }, k242: { ecart_centimes: 400 } })), null); // inventé
  assert.ok(causeEcart125(entree({ balance: { '6228': b(100, 0) }, k242: { ecart_centimes: 400 }, lignes: [{ gl: '6228', appli: ['6228'], gl_solde: 0, appli_solde: 100, statut: 'prouve' }] }))); // inventé
  // compte du grand livre de la ligne hors 125 (préfixe 6061)
  assert.equal(causeEcart125(entree({ ligne: { '6227': { gl: '6061' } } })), null);
  // compte de l'appli hors 125 dans une ligne de 242 (préfixe 6061, qui va en 121)
  assert.equal(causeEcart125(entree({ balance: { '6061': b(100, 0) }, ligne: { '6227': { appli: ['6061', '6227'] } } })), null); // inventé
  // ligne de loyer en écart (grand livre de 242 rendu cohérent)
  assert.equal(causeEcart125(entree({ ligne: { '6132': { gl_solde: 59000 } }, k242: { gl_centimes: 59000 } })), null); // inventé
  assert.ok(causeEcart125(entree({ k242: { gl_centimes: 60000 } })));
  // ligne qui mêle loyer et frais
  assert.equal(causeEcart125(entree({ ligne: { '6132': { appli: ['6132', '6227'] } } })), null);
  // loyer lu absent des lignes de 242
  assert.equal(causeEcart125(entree({ lus: ['6132', '6133'], balance: { '6133': b(100, 0) } })), null); // inventé
  // écart de 242 nul, grand livre de 242 illisible, 242 sans cause gardée, 125 déjà causée ou imprimé illisible
  assert.equal(causeEcart125(entree({ k242: { ecart_centimes: 0 } })), null);
  assert.equal(causeEcart125(entree({ k242: { gl_centimes: null } })), null);
  assert.equal(causeEcart125(entree({ cases: { [B('242')]: { statut: 'ecart', cause: null, raison: 'x' } } })), null);
  assert.equal(causeEcart125(entree({ cases: { [E('125')]: { statut: 'ecart', imprime: null, appli: 3 } } })), null);
  assert.equal(causeEcart125(/** @type {any} */ ({ cases: null })), null);
});
test('ec2-16 (A3, MOYEN 3) : chaque condition de 146 isolée : imprimé non nul, autre contributeur, somme différente, ligne non « prouve » ou absente', () => {
  const k = /** @type {any} */ (causeEcart146(entree()));
  assert.equal(k.cause, 'loyer-hors-plaquette'); assert.deepEqual(k.statuts_lignes, [{ compte: '6132', statut: 'prouve' }]);
  assert.equal(justeParDocument(k), false);
  // imprimé non nul (centimes de 146 rendus cohérents : seul l'imprimé refuse)
  assert.equal(causeEcart146(entree({ cases: { [E('146')]: { statut: 'ecart', imprime: 1, appli: 601 } }, va: (/** @type {any} */ v) => { v.cases['146'] += 100; } })), null); // inventé
  // un autre contributeur compté par centimesValeurAjoutee
  assert.equal(causeEcart146(entree({ va: (/** @type {any} */ v) => { v.contributeurs['146'] = 2; } })), null);
  // écart différent de la somme des soldes des loyers
  assert.equal(causeEcart146(entree({ va: (/** @type {any} */ v) => { v.cases['146'] += 1; } })), null);
  assert.equal(causeEcart146(entree({ ligne: { '6132': { statut: 'a-prouver' } } })), null);
  assert.equal(causeEcart146(entree({ ligne: { '6132': { appli: [] } } })), null);
  assert.equal(causeEcart146(entree({ lus: [] })), null);
  assert.equal(causeEcart146(/** @type {any} */ ({ cases: null })), null);
});
test('ec2-17 : tableau 2033-E non à fournir appliqué : 125 (« comparees ») causée et juste avec avertissement, champ non_a_fournir gardé ; aucune autre case du tableau touchée', async () => {
  const { VERSIONS } = await import('../compta/faits/pieces-entite.js');
  const piece = (/** @type {any} */ o = {}) => ({ capital: 100000, parts: 100, associes: [{ forme: 'physique', nom: 'Jean DUPONT', parts: 100 }], ...o }); // inventé
  const jur = { version_code: VERSIONS.jur, attestation: piece(), statuts: piece({ droits_egaux: 'oui', periode_civile: 'oui' }), a_prouver: [] };
  const ouv = { source: `ouverture-${AN}`, origine: 'ouverture', date: `${AN}-01-01`, lignes: [L('512', 100000, 0), L('1013', 0, 100000)] }; // inventé
  const re = { ...RE(), non_a_fournir: REGLES_ENTITE.non_a_fournir };
  const o = (/** @type {boolean} */ sans) => casesEntite({ an: AN, cfg: CFG(), journal: journal({ ecritures: [ouv, ...ODS()] }), liasse: plaquette({ ...PL, [B('218')]: 1500 }), regles: LIASSE_IS, entite: ENT, pieces: PIECES, reglesEntite: re, jur, ...(sans ? { regleDocument: false } : {}) }); // inventé
  const r = o(false), s = o(true);
  assert.equal(r.non_a_fournir.applique, true, r.non_a_fournir.raison);
  const x = r.cases[E('125')];
  assert.equal(x.non_a_fournir, true); assert.equal(x.cause, 'ecarts-des-comptes'); docJuste(r, E('125'));
  assert.equal(s.cases[E('125')].statut, 'ecart'); assert.equal(s.cases[E('125')].cause, 'ecarts-des-comptes');
  for (const lc of LIASSE_CASES.cases.filter((y) => y.formulaire === '2033-E' && y.case !== '125')) assert.deepEqual(r.cases[E(lc.case)], s.cases[E(lc.case)], lc.case);
  assert.equal(r.cases[E('146')].cause, null);
});
