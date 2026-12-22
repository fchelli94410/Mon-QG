// Lot A-5c (22/12/2026, actions 60, 61, 62) : déficits par année d'origine, statut du loueur, 2031 déposée.
// « Fini quand » : 0 ligne de déficit sans source ; 0 statut vide ; chaque case imprimée de la 2031 dans la liste, avec un statut.
// Données INVENTÉES (dépôt public). La page de test est l'imprimé vierge de config/liasse-2031.json, rempli de valeurs fictives.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lire2031, faits2031, lecture2031, controles2031, jeu2031, casesF2031, ajouter2031, MODELES_2031 } from '../compta/faits/f2031.js';
import { deficitsLmnp, statutLoueur, recettesPlateformes, jeuStatutBic } from '../compta/faits/statut-bic.js';
import { jugerStatut, depuisLiasse } from '../api/_compta_faits_statut.js';
import { rangerAvis, reglagesAvis } from '../api/_compta_faits_avis.js';
import { casesDeficitsLMNP } from '../api/_declaration_controles.js';
import { jugerStatut as robot } from '../compta/preuves/avis.mjs';
import { ORDRE_STATUTS } from '../compta/preuves/liasse.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';

const AN = 2025, SHA = 'a'.repeat(64), LE = new Date('2026-01-02T00:00:00Z');
const REMPLI = /** @type {Record<string, string>} */ ({ 'regime-simplifie': 'X', 'exercice-ouvert': '0101 2025', 'exercice-clos': '31 12 2025', 'bis-cloture': '31122025', 'suite-cloture': '31122025', denomination: 'Loueur Fictif' });
/** plaquette fictive : pages de l'imprimé remplies (contenu simple : dans son trou ; zone : lignes libres) */
function plaquette(/** @type {Record<string, string>} */ v = {}, /** @type {(l: string[], f: string) => string[]} */ change = (l) => l) {
  const val = { ...REMPLI, ...v };
  const pages = MODELES_2031[AN].map((p) => change(p.lignes.flatMap((l) => {
    const z = /^\{\*([^@}]+)/.exec(l);
    if (z) return val[z[1]] ? [val[z[1]]] : [];
    const t = l.replace('{=an}', String(AN)).replace('{=an1}', String(AN + 1)).replace(/\{([^}]+)\}/g, (_, c) => (val[c] ? `  ${val[c]}  ` : ''));
    return t.trim() ? [`  ${t}`] : [];
  }), p.formulaire).join('\n\n'));
  return ['couverture', 'page 2033 sans rapport', ...pages, 'fin'].join('\f');
}
const c = (/** @type {any[]} */ cs, /** @type {string} */ k) => cs.find((x) => x.case === k);

test('62 : chaque case imprimée des trois pages est lue ; sans contenu = vide ; rien d\'illisible', () => {
  const r = lire2031(plaquette(), AN);
  assert.deepEqual(r.illisibles, []);
  assert.equal(r.cases.length, MODELES_2031[AN].reduce((s, p) => s + p.cases.length, 0));
  assert.equal(c(r.cases, 'regime-simplifie').valeur, 'X'); assert.equal(c(r.cases, 'regime-normal').vide, true);
  assert.equal(c(r.cases, 'exercice-clos').valeur, '31122025'); assert.equal(c(r.cases, '7a').vide, true);
  assert.ok(controles2031(r.cases, AN).every((x) => x.juste === true));
});

test('62 : chaque trou du modèle est une case décrite, et chaque case décrite a son trou (aucun double)', () => {
  for (const [an, pages] of Object.entries(MODELES_2031)) for (const p of pages) {
    const trous = new Set(p.lignes.flatMap((l) => [...l.matchAll(/\{\*?([^=}][^}@]*)(?:@[^}]*)?\}/g)].flatMap((m) => m[1].split('|'))));
    assert.deepEqual([...trous].sort(), p.cases.map((x) => x.case).sort(), `${an} ${p.formulaire}`);
    assert.ok(p.cases.every((x) => ['montant', 'coche', 'date', 'texte'].includes(x.type) && x.libelle));
  }
});

test('62 : montant dans une case seule = lu ; dans une rangée à deux colonnes = illisible, jamais une colonne devinée', () => {
  const r = lire2031(plaquette({ '7a': '1 234', '2a': '50', '1-benefice|1-deficit': '900' }), AN);
  assert.equal(c(r.cases, '7a').valeur, 1234); assert.equal(c(r.cases, '7b').vide, true); assert.equal(c(r.cases, '2a').valeur, 50);
  for (const k of ['1-benefice', '1-deficit']) { assert.equal(c(r.cases, k).valeur, null); assert.equal(c(r.cases, k).vide, false); assert.match(c(r.cases, k).illisible, /colonne/); }
  assert.match(c(lire2031(plaquette({ '7a': 'douze' }), AN).cases, '7a').illisible, /montant/);
});

test('62 : ligne inconnue, ligne manquante, page absente ou en double = page illisible, jamais « vide »', () => {
  const toutes = (/** @type {string} */ t) => lire2031(t, AN).cases.filter((x) => x.formulaire === '2031');
  const inconnue = toutes(plaquette({}, (l, f) => (f === '2031' ? [...l.slice(0, 30), '   4 321', ...l.slice(30)] : l)));
  const manquante = toutes(plaquette({}, (l, f) => (f === '2031' ? l.filter((_, i) => i !== 30) : l)));
  const absente = toutes(plaquette({}, (l, f) => (f === '2031' ? ['autre'] : l)));
  const p = plaquette(), double = toutes(`${p}\f${p}`);
  const fin = toutes(plaquette({}, (l, f) => (f === '2031' ? [...l, '4 321'] : l)));
  for (const t of [inconnue, manquante, absente, double, fin]) { assert.ok(t.length > 50); assert.ok(t.every((x) => x.illisible && !x.vide && x.valeur === null)); }
});

test('62 : lignes libres à droite ou à gauche du repère (adresse de l\'entreprise, adresse du déclarant)', () => {
  const avec = (/** @type {string} */ ligne) => lire2031(plaquette({}, (l, f) => (f === '2031' ? l.flatMap((x) => (/^\s*Téléphone/.test(x) ? [ligne, x] : [x])) : l)), AN).cases;
  const g = avec('  00000 VILLE'); assert.equal(c(g, 'adresse-entreprise').valeur, '00000VILLE'); assert.equal(c(g, 'adresse-declarant').vide, true);
  const d = avec(`${' '.repeat(120)}00000 VILLE`); assert.equal(c(d, 'adresse-declarant').valeur, '00000VILLE'); assert.equal(c(d, 'adresse-entreprise').vide, true);
});

test('62 : exercice sans imprimé réglé = toutes les cases illisibles avec la raison, jamais une liste vide', () => {
  const r = lire2031(plaquette(), 2031);
  assert.ok(r.cases.length > 90); assert.ok(r.cases.every((x) => /non réglé/.test(String(x.illisible))));
});

test('62 : contrôles faux si l\'exercice imprimé, le régime ou les totaux ne vont pas', () => {
  const faux = (/** @type {Record<string, string>} */ v) => controles2031(lire2031(plaquette(v), AN).cases, AN).filter((x) => x.juste === false).length;
  assert.equal(faux({ 'exercice-clos': '31122024' }), 1);
  assert.equal(faux({ 'regime-normal': 'X' }), 1);
  assert.equal(faux({ '2-total': '80' }), 1);
});

const jeuDe = (/** @type {string} */ texte, sha = SHA) => {
  const f = faits2031({ texte, octetsSha: sha, nom: 'p.pdf', id: 'ID', an: AN });
  return { f, v: jeu2031(AN, { docs: [{ doc: f.doc[0], id: 'ID', nom: 'p.pdf', modifie: null, texte_sha: f.doc[1].texte_sha, faits: f.faits }], manquant: null }, LE).jeu[1] };
};
const B0 = [{ case: '370', cabinet: 0, statut: 'a-prouver' }, { case: '372', cabinet: 0, statut: 'a-prouver' }];
const E = (/** @type {any} */ x) => ({ an: AN, b: B0, accuse: { ok: true }, plusRecentes: [], jugeSha: SHA, jeu: null, ...x });

test('62 : faits (un par case) → jeu complet ; relus à l\'identique', () => {
  const { f, v } = jeuDe(plaquette({ '7a': '12' }));
  assert.equal(new Set(f.faits.map(([k]) => k)).size, f.faits.length);
  assert.deepEqual(lecture2031(f.faits), lire2031(plaquette({ '7a': '12' }), AN).cases);
  assert.equal(v.complet, true); assert.equal(v.compteurs.attendus, v.compteurs.attendus_lus);
});

test('62 : liste de la liasse : chaque case a un statut connu ; résultat reporté de la 2033-B ; rien n\'est dit prouvé sans preuve', () => {
  const { v } = jeuDe(plaquette()), l = casesF2031(E({ jeu: v }));
  assert.equal(l.length, v.cases.length); assert.equal(new Set(l.map((x) => `${x.formulaire}|${x.case}`)).size, l.length);
  assert.ok(l.every((x) => ORDRE_STATUTS.includes(x.statut) && x.causes.length));
  assert.ok(l.every((x) => x.statut !== 'prouvee'));
  assert.deepEqual([c(l, '4-benefice').cabinet, c(l, '4-benefice').juge, c(l, '4-benefice').statut], [0, 0, 'a-prouver']);
  assert.equal(c(l, 'I-total-deficit').cabinet, 0); assert.equal(c(l, 'exercice-clos').statut, 'lu-cabinet');
  // résultat calculé différent du déposé ; bénéfice : 7a dépend du statut
  const g = casesF2031(E({ jeu: v, b: [{ case: '370', cabinet: 500, statut: 'prouvee' }, B0[1]] }));
  assert.equal(c(g, '1-benefice').statut, 'correspondance-a-verifier'); assert.equal(c(g, '7a').statut, 'a-prouver'); assert.equal(c(g, '7a').cabinet, null);
  // case 370 non calculée
  assert.equal(c(casesF2031(E({ jeu: v, b: [] })), '1-benefice').cabinet, null);
});

test('62 : 2031 pas lue, lue sur une autre plaquette, accusé absent : jamais une case déclarée lue', () => {
  const { v } = jeuDe(plaquette());
  for (const e of [E({}), E({ jeu: v, jugeSha: 'b'.repeat(64) }), E({ jeu: v, jugeSha: null })]) { const l = casesF2031(e); assert.ok(l.length > 90); assert.ok(l.every((x) => x.statut === 'illisible' && x.juge === null)); }
  assert.ok(casesF2031(E({ jeu: v, accuse: { ok: false } })).every((x) => x.statut === 'juge-a-verifier'));
  assert.ok(casesF2031(E({ jeu: v, plusRecentes: ['x.pdf'] })).every((x) => x.statut === 'juge-a-verifier'));
});

test('62 : ajoutées au reste de la liasse, compteurs justes', () => {
  const ent = ajouter2031({ cases: [{ formulaire: '2033-A', case: '010', statut: 'prouvee' }], compte: { prouvee: 1 } }, E({ jeu: jeuDe(plaquette()).v }));
  assert.equal(Object.values(ent.compte).reduce((/** @type {number} */ s, /** @type {any} */ x) => s + x, 0), ent.cases.length);
  assert.equal(ent.compte.prouvee, 1);
});

test('62 : fichier = la liasse jugée de l\'exercice, nom exact ; exercice non déclaré = pas de réglage', () => {
  const perso = { papiersFiscaux: { racine: 'R', f2031: { liasse_deposee: 'lmnp' } } };
  const r = reglagesAvis(AN, perso, 'f2031', { lmnp: { 2025: { fichier: 'A/B/liasse (v2).pdf' } } });
  assert.equal(r && r.dossier, 'A/B'); assert.ok(r && r.motif.test('liasse (v2).pdf')); assert.ok(r && !r.motif.test('liasse (v2)xpdf') && !r.motif.test('x liasse (v2).pdf'));
  assert.equal(reglagesAvis(2024, perso, 'f2031', { lmnp: {} }), null);
});

test('62 : rangée une fois (2e passage : rien écrit)', async () => {
  const faits = creerFaits(stockageMemoire()), octets = Buffer.from('pdf');
  const d = { faits, sorte: 'f2031', reglages: { dossier: 'A', motif: /^p\.pdf$/, ancienne: null }, lister: async () => [{ nom: 'p.pdf', id: 'ID' }], telecharger: async () => ({ nom: 'p.pdf', octets, empreinte: SHA }) };
  const r1 = await rangerAvis('at', AN, {}, d); assert.equal(r1.aLire && r1.aLire.length, 1);
  const r2 = await rangerAvis('at', AN, { avis: [{ id: 'ID', empreinte: SHA, texte: plaquette() }] }, d); assert.equal(r2.ok, true); assert.equal(r2.aProuver, 0); assert.equal(r2.attendus, r2.attendusLus);
  const r3 = await rangerAvis('at', AN, {}, d); assert.equal(r3.deja, true); assert.equal(r3.ecrites, 0);
});

// ---- 60 et 61 ----
const REGLE = { seuilRecettes: 23000, seuilAffiliation: 23000, ansReport: 10, plateformes: ['P1', 'P2'], declarants: [['1AJ', '1GB']], deduction: 10, horsRecettes: 'caution' };
/** jeu d'un avis : chaque clé imprimée une fois @param {any} v @param {Record<string, number>} [report] */
const avis = (v, report) => ({ cle: 'jeu:avis', valeur: { lecture: { ...v, ...(report ? { deficits_lmnp_a_reporter: report } : {}), illisibles: [], fois: Object.fromEntries([...Object.keys(v), ...Object.keys(report || {}).map((y) => `deficits_lmnp_a_reporter ${y}`)].map((k) => [k, 1])) } } });
const decl = (/** @type {any} */ cases, /** @type {any[]} */ eco = []) => ({ cle: 'jeu:declaration', valeur: { lecture: { cases, eco, fois: Object.fromEntries(Object.keys(cases).map((k) => [k, 1])), illisibles: [] } } });
const eco = (/** @type {number} */ brut, raison = 'P1') => ({ raison, brut, commissions: 100, transactions: 3 });
/** lot A5c4 : recettes lues chez les plateformes et gérants = mêmes que les plateformes déclarées, salaires déclarés = net / 0,9, sauf si le test les donne */
const complete = (/** @type {any} */ e) => {
  const l = e.declaration && e.declaration.valeur.lecture, net = e.avis && e.avis.valeur.lecture.salaires_nets;
  if (l && Number.isInteger(net) && !('1AJ' in l.cases)) { l.cases['1AJ'] = Math.round(net / 0.9); l.fois['1AJ'] = 1; }
  if (!('recettes' in e)) { const t = (l ? l.eco : []).reduce((/** @type {number} */ n, /** @type {any} */ y) => n + y.brut, 0); e.recettes = { total: t, biens: [{ bien: 'b1', total: t, retenu: ['plateformes'] }], sources: [{ id: 's1', jeu: 'jeu:s1' }], manquantes: [], minimum: true, illisibles: 0, sources_illisibles: [], hors_recettes: 0 }; }
  return e;
};
const base = (/** @type {any} */ x = {}) => complete(/** @type {any} */ ({
  avisAvant: avis({ deficits_lmnp_declares: 300000, deficits_lmnp_imputes: 0 }, { 2019: 100000, 2020: 200000 }),
  avis: avis({ deficits_lmnp_imputes: 0, salaires_nets: 2000000, brut_global: 2050000, fonciers_nets: 50000 }, { 2019: 100000, 2020: 200000 }),
  declaration: decl({ '5NA': 0, '5GE': 100000, '5GF': 200000 }, [eco(3000000), eco(1000000, 'P2')]),
  liasse218: { centimes: 6000000, statut: 'a-prouver' }, regle: REGLE, cases: casesDeficitsLMNP(AN), ...x }));

test('60 : une ligne par année d\'origine avec sa source et sa case ; report = ouverture moins imputation', () => {
  const r = deficitsLmnp(AN, base());
  assert.deepEqual(r.lignes.map((l) => [l.origine, l.case, l.ouverture, l.imputation, l.reste, l.report, l.derniere_annee]), [[2019, '5GE', 100000, 0, 100000, 100000, 2029], [2020, '5GF', 200000, 0, 200000, 200000, 2030]]);
  assert.ok(r.lignes.every((l) => l.source.jeu && l.source.ligne)); assert.equal(r.report, 300000); assert.deepEqual(r.aProuver, []); assert.deepEqual(r.ecarts, []);
});

test('60 : imputation sur les plus anciens d\'abord ; 5NA supérieure à l\'imputé admise, inférieure refusée', () => {
  const e = base({ avis: avis({ deficits_lmnp_imputes: 150000 }, { 2020: 150000 }), declaration: decl({ '5NA': 150000, '5GE': 100000, '5GF': 200000 }) });
  const r = deficitsLmnp(AN, e);
  assert.deepEqual(r.lignes.map((l) => [l.imputation, l.reste]), [[100000, 0], [50000, 150000]]); assert.equal(r.report, 150000); assert.deepEqual(r.ecarts, []); assert.deepEqual(r.aProuver, []);
  const f = deficitsLmnp(AN, base({ avis: avis({ deficits_lmnp_imputes: 150000 }, {}), declaration: decl({ '5NA': 100000 }) }));
  assert.equal(f.report, null); assert.ok(f.lignes.every((l) => l.reste === null)); assert.ok(f.aProuver.length);
});

test('60 : dix ans : le déficit de N − 10 s\'impute encore en N, n\'est plus reporté ; celui de N − 11 ne s\'impute plus', () => {
  const e = base({ avisAvant: avis({ deficits_lmnp_declares: 300000, deficits_lmnp_imputes: 0 }, { 2014: 100000, 2015: 200000 }), avis: avis({ deficits_lmnp_imputes: 50000 }, {}), declaration: decl({ '5NA': 50000 }) });
  assert.deepEqual(deficitsLmnp(AN, e).lignes.map((l) => [l.origine, l.imputation, l.report]), [[2014, 0, 0], [2015, 50000, 0]]);
});

test('60 : déposé différent = écart dit et « à prouver », les lignes de l\'avis de l\'an passé restent', () => {
  const r = deficitsLmnp(AN, base({ avis: avis({ deficits_lmnp_imputes: 0 }, { 2020: 90000 }), declaration: decl({ '5NA': 0, '5GF': 90000 }) }));
  assert.deepEqual(r.ecarts.map((x) => [x.origine, x.calcule, x.avis, x.declaration]), [[2019, 100000, 0, 0], [2020, 200000, 90000, 90000]]);
  assert.equal(r.report, 300000); assert.match(r.aProuver[0].raison, /corrective/);
});

test('60 : sans avis de l\'an passé, ligne illisible ou année absurde : aucune ligne inventée', () => {
  for (const x of [{ avisAvant: null }, { avisAvant: avis({ deficits_lmnp_declares: 1, deficits_lmnp_imputes: 0 }, { 2025: 1 }) }, { avisAvant: avis({ deficits_lmnp_declares: 0 }) }]) {
    const r = deficitsLmnp(AN, base(x)); assert.deepEqual(r.lignes, []); assert.equal(r.report, null); assert.ok(r.aProuver.length);
  }
  const k = deficitsLmnp(AN, base({ avisAvant: avis({ deficits_lmnp_declares: 999, deficits_lmnp_imputes: 0 }, { 2019: 100000, 2020: 200000 }) }));
  assert.ok(k.aProuver.some((x) => /déclarés/.test(x.raison)));
});

test('61 : deux tests vrais = LMP ; un test faux = LMNP ; écart avec le déposé dit', () => {
  const r = statutLoueur(AN, base());
  assert.equal(r.statut, 'LMP'); assert.equal(r.depose, 'LMNP'); assert.equal(r.ecart, true); assert.equal(r.affiliation.reponse, 'oui'); assert.deepEqual(r.aProuver, []);
  const n = statutLoueur(AN, base({ avis: avis({ salaires_nets: 9000000, brut_global: 9000000 }) })); assert.equal(n.statut, 'LMNP'); assert.equal(n.ecart, false);
  const p = statutLoueur(AN, base({ declaration: decl({ '5NA': 0 }, [eco(1000000)]), liasse218: { centimes: 1500000, statut: 'prouvee' }, avis: avis({ salaires_nets: 500000, brut_global: 500000 }) }));
  assert.equal(p.statut, 'LMNP'); assert.equal(p.affiliation.reponse, 'non');
});

test('61 : seuil exact non dépassé (« excèdent ») ; recettes égales aux revenus d\'activité : pas professionnel', () => {
  const s = (/** @type {number} */ rec, /** @type {number} */ act) => statutLoueur(AN, base({ declaration: decl({ '5NA': 0 }, [eco(rec)]), liasse218: { centimes: rec, statut: 'prouvee' }, avis: avis({ salaires_nets: act, brut_global: act }) })).statut;
  assert.equal(s(2300000, 0), 'LMNP'); assert.equal(s(2300100, 0), 'LMP'); assert.equal(s(3000000, 3000000), 'LMNP');
});

test('61 : mesures en désaccord, autre revenu possible, source absente = « à prouver » avec la raison, jamais vide', () => {
  const cas = [{ avis: avis({ salaires_nets: 5000000, brut_global: 5000000 }) }, { avis: avis({ salaires_nets: 2000000, brut_global: 2500000 }) }, { avis: null }, { recettes: null }, { declaration: decl({ '5NA': 0 }) }];
  for (const x of cas) { const r = statutLoueur(AN, base(x)); assert.equal(r.statut, 'à prouver'); assert.ok(r.aProuver.length); assert.ok(r.affiliation.reponse); assert.equal(r.ecart, false); }
});

test('61 : plateforme imprimée deux fois à l\'identique = comptée une fois ; ligne illisible = rien', () => {
  assert.deepEqual(recettesPlateformes({ eco: [eco(100), eco(200, 'P2'), eco(100), eco(900, 'VENTE')] }, ['p1', 'P2']), { total: 300, lignes: 2, doubles: 1, autres: 1 });
  // une plateforme de vente seule ne donne ni recettes de location ni affiliation
  assert.equal(statutLoueur(AN, base({ declaration: decl({ '5NA': 0 }, [eco(3000000, 'VENTE')]) })).affiliation.reponse, 'à prouver');
  assert.equal(recettesPlateformes({ eco: [eco(100), { raison: 'x', brut: null }] }, ['P1']), null); assert.equal(recettesPlateformes({ eco: [] }, ['P1']), null);
});

test('60 et 61 : jeu rangé une fois, 0 ligne sans source, 0 statut vide ; robot : comptes seulement', async () => {
  const faits = creerFaits(stockageMemoire()), b = base();
  const jeu = (/** @type {string} */ n, /** @type {number} */ an, /** @type {any} */ v) => { const k = cleJeu(n, an, v); return [[k, v], [cleFin(n, an, LE), { jeu: k }]]; };
  await faits.ajouter(/** @type {any} */ ([...jeu('avis', AN, b.avis.valeur), ...jeu('avis', AN - 1, b.avisAvant.valeur), ...jeu('declaration', AN, b.declaration.valeur), ...jeu('p1', AN, { lignes: [{ bien: 'b1', brut: 4000000 }] })]));
  const d = { faits, liasse: async () => b.liasse218, regle: REGLE, sources: [{ id: 'p1', plateforme: true, faits: { type: 'plateforme' } }] };
  const r = await jugerStatut(AN, d); assert.equal(r.ok, true); assert.deepEqual([r.deficits, r.sansSource, r.statutsVides, r.ecarts, r.aProuver, r.ecrites], [2, 0, 0, 1, 0, 2]);
  const r2 = await jugerStatut(AN, d); assert.equal(r2.deja, true); assert.equal(r2.ecrites, 0);
  assert.equal(/** @type {any} */ (await faits.jeuActif('statutbic', AN)).valeur.statut.statut, 'LMP');
  /** @type {string[]} */ const log = [];
  assert.equal(await robot(AN, async () => r, (m) => log.push(m)), 0); assert.doesNotMatch(log.join(), /LMP|LMNP|professionnel/);
  assert.equal(await robot(AN, async () => ({ ok: false, erreur: 'x' }), () => {}), 1);
  const futur = await jugerStatut(AN + 5, { ...d, regle: { ...REGLE, annees: [AN] } });
  assert.equal(futur.absent, true); assert.equal(await robot(AN + 5, async () => futur, () => {}), 0);
  const vide = jeuStatutBic(AN, /** @type {any} */ ({ avis: null, avisAvant: null, declaration: null, liasse218: null, recettes: null, regle: REGLE, cases: {} }), LE).jeu[1];
  assert.equal(vide.compteurs.statuts_vides, 0); assert.equal(vide.statut.statut, 'à prouver');
});

test('60 et 61 : relecture : ancien déficit reporté ≠ année déposée en non professionnel ; imputation en année professionnelle signalée ; case à 0 sans ligne = pas d\'écart', () => {
  const r = statutLoueur(AN, base({ declaration: decl({ '5GE': 100000 }, [eco(4000000)]) })); assert.equal(r.statut, 'LMP'); assert.equal(r.depose, 'à prouver'); assert.equal(r.ecart, false);
  const e = base({ avis: avis({ deficits_lmnp_imputes: 100000, salaires_nets: 2000000, brut_global: 2000000 }, { 2020: 200000 }), declaration: decl({ '5NA': 100000, '5GE': 100000, '5GF': 200000 }, [eco(4000000)]) });
  assert.ok(jeuStatutBic(AN, e, LE).jeu[1].a_prouver.some((/** @type {any} */ x) => /année professionnelle/.test(x.raison)));
  assert.deepEqual(deficitsLmnp(AN, base({ declaration: decl({ '5NA': 0, '5GD': 0, '5GE': 100000, '5GF': 200000 }) })).ecarts, []);
});

test('62 : exercice dont l\'imprimé n\'est pas réglé : rien rangé, robot vert avec la raison', async () => {
  const faits = creerFaits(stockageMemoire()), r = await rangerAvis('at', AN + 5, {}, { faits, sorte: 'f2031', reglages: null });
  assert.equal(r.absent, true); assert.equal(await faits.jeuActif('f2031', AN + 5), null);
});

test('61 : recettes de la liasse lues en valeur absolue sur la 2033-B seulement', () => {
  assert.deepEqual(depuisLiasse({ cases: [{ formulaire: '2033-B', case: '218', fec_centimes: -500, statut: 'a-prouver' }] }), { centimes: 500, statut: 'a-prouver' });
  assert.equal(depuisLiasse({ cases: [{ formulaire: 'autre', case: '218', fec_centimes: 5 }] }), null); assert.equal(depuisLiasse(null), null);
});
