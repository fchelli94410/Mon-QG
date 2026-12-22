// Lot 29 (liasse entière : 2033-A, 2033-C, 2033-D, état 39 C, corrections fiscales, accusé de dépôt ; consigne du coordinateur du
// 21/12/2026). Données fictives (aucun montant réel : dépôt public). Méthode relue « pro » : methode-liasse-lot29.md (v2.1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { lireLignesCodes, lireColonnes, lireRenvois, lire39C, lireAnnexe, lireAccuse, CODES_PASSIF, CODES_RENVOIS, RANGEES_ACTIF } from '../compta/preuves/liasse-pages.js';
import { liasseEntiere, comptesDuFec } from '../compta/preuves/liasse-entiere.js';
import { liasse2033B, VERSION_LIASSE } from '../compta/preuves/liasse.js';
import { choisirAccuse, rangerJugeLiasse, PAGES_JUGE } from '../api/_compta_liasse_juge.js';
import { depotMemoire } from '../api/_pieces.js';
import { accuseFictif, page39C, page2033A } from './aide-liasse.js';
const CFG = createRequire(import.meta.url)('../config/liasse_is.json');

test('lignes de codes : valeur collée au code suivant, code suivi du code suivant = 0, suite de la ligne, colonne seule = vide', () => {
  const t = ['  Terrains   420     1 000 422      200 424      426      1 200', '  Constructions  430   (50) 432   432', '  Fonds 400', '  402', '  404', '  406'].join('\n');
  const r = lireLignesCodes(t, [['420', '422', '424', '426'], ['400', '402', '404', '406']]);
  assert.deepEqual(r.cases, { 420: 1000, 422: 200, 424: 0, 426: 1200, 400: 0, 402: 0, 404: 0, 406: 0 });
  assert.deepEqual(r.illisibles, []);
  const a = lireLignesCodes('  Immobilisations   028   2 000 030   500   1 500   900', [['028', '030']]);
  assert.deepEqual(a.cases, { '028': 2000, '030': 500 }); assert.deepEqual(a.suites['028'], [1500, 900]);
});

test('lignes de codes : négatif lu, valeur finissant par le code suivant imprimé plus loin = valeur entière, ambiguïtés = illisible', () => {
  assert.deepEqual(lireLignesCodes('  x   420   (1 422)   422   7', [['420', '422']]).cases, { 420: -1422, 422: 7 });
  assert.deepEqual(lireLignesCodes('  x   420   1 422   422   7', [['420', '422']]).illisibles, ['420', '422'], 'valeur finissant par le code suivant imprimé aussi plus loin : prudence, illisible');
  assert.deepEqual(lireLignesCodes('  x   420   422   422   424', [['420', '422', '424']]).illisibles, ['420', '422', '424'], '« 422 » valeur ou code : deux lectures');
  assert.deepEqual(lireLignesCodes('  x   420   12a4   422', [['420', '422']]).illisibles, ['420', '422'], 'champ ni nombre ni code');
  assert.deepEqual(lireLignesCodes('  x   420   5   6   422', [['420', '422']]).illisibles, ['420', '422'], 'deux nombres pour une case');
  assert.deepEqual(lireLignesCodes('  rien ici', [['420', '422']]).illisibles, ['420', '422'], 'code absent');
  assert.deepEqual(lireLignesCodes('  x   420   1\n  y   420   2', [['420', '422']]).illisibles, ['420', '422'], 'code imprimé deux fois');
  // relecture 1 (G2) : un code de la rangée imprimé ailleurs sur la page = deux lectures possibles
  assert.deepEqual(lireLignesCodes('  x   420   312 130 432\n  432   5', [['420', '432']]).illisibles, ['420', '432']);
  assert.deepEqual(lireLignesCodes('  x   420   5   422   6\n  y  422  9', [['420', '422']]).illisibles, ['420', '422']);
  assert.deepEqual(lireLignesCodes('  x   420   5   422   6\n  passif   1 420', [['420', '422']]).cases, { 420: 5, 422: 6 }, 'montant d\'une autre ligne finissant par les mêmes chiffres : ignoré');
});

const A1 = page2033A({ brut: '1 000', amort: '400', net: '600', capital: '300', resultat: '(50)', total1: '250', emprunts: '340', fourn: '10', total3: '350', total: '600', plusUnAn: '200', acquis: '100' });

test('2033-A : passif colonne N par le bord lu, N-1 à part ; renvois ; actif', () => {
  const p = lireColonnes(A1, CODES_PASSIF);
  assert.equal(p.cases['120'], 300); assert.equal(p.cases['136'], -50); assert.equal(p.cases['166'], 10); assert.equal(p.cases['124'], undefined);
  assert.equal(p.n1['136'], -5); assert.ok(!('166' in p.n1)); assert.ok(p.illisibles.includes('124'), 'case non imprimée sur la page');
  const r = lireRenvois(A1, CODES_RENVOIS);
  assert.deepEqual(r.cases, { 193: 0, 195: 200, 197: 0, 182: 100, 199: 0, 184: 0 });
  const a = lireLignesCodes(A1, RANGEES_ACTIF);
  assert.equal(a.cases['028'], 1000); assert.equal(a.cases['030'], 400); assert.equal(a.cases['084'], 0); assert.equal(a.cases['110'], 1000);
  assert.ok(lireColonnes('sans en-tête', CODES_PASSIF).erreur);
});

test('39 C : colonne Total, contrôles D = B + C et H = D − G', () => {
  assert.deepEqual(lire39C(page39C({ A: '100,00', B: '30', C: '20', D: '50', G: '5', H: '45' })).cases, { A: 100, B: 30, C: 20, D: 50, E: 0, F: 0, G: 5, H: 45 });
  const faux = lire39C(page39C({ B: '30', C: '20', D: '55', H: '55' }));
  assert.ok(faux.illisibles.includes('D') && faux.illisibles.includes('H'));
  assert.ok(lire39C('autre page').erreur);
});

test('annexes « Divers à réintégrer / à déduire » : totalisation vide = 0, lignes lues, somme ≠ total = illisible', () => {
  const ann = (/** @type {string[]} */ ls, /** @type {string} */ tot) => ['2033B - Divers à déduire', 'Libellé                    Montant', ...ls, `Totalisation${tot}`].join('\n');
  assert.deepEqual(lireAnnexe(ann([], ''), /Divers à déduire/), { total: 0, lignes: [] });
  assert.equal(lireAnnexe(ann(['Amortissements imputés          12'], '        12'), /Divers à déduire/).total, 12);
  assert.equal(lireAnnexe(ann(['Amortissements imputés          12'], '        15'), /Divers à déduire/).total, null);
  assert.equal(lireAnnexe('autre', /Divers à déduire/).total, null);
});

test('accusé de dépôt : texte exigé (positif, période, date = plaquette, formulaires), régime lu, anomalie recopiée', () => {
  const ok = lireAccuse(accuseFictif(2030, '02/12/2031'), 2030, '02/12/2031');
  assert.equal(ok.ok, true); assert.equal(ok.regime, 'IR'); assert.equal(ok.depot, '02/12/2031'); assert.ok(ok.anomalies.length >= 1);
  assert.match(lireAccuse(accuseFictif(2030, '03/12/2031'), 2030, '02/12/2031').causes.join(), /dépôt du 03\/12\/2031/);
  assert.match(lireAccuse(accuseFictif(2030, '02/12/2031', { positif: false }), 2030, '02/12/2031').causes.join(), /positif/);
  assert.match(lireAccuse(accuseFictif(2030, '02/12/2031', { formulaires: ['2033A', '2033B'] }), 2030, '02/12/2031').causes.join(), /2033C, 2033D, SUIV39C/);
  assert.match(lireAccuse(accuseFictif(2029, '02/12/2031'), 2030, '02/12/2031').causes.join(), /période/);
  assert.equal(lireAccuse(accuseFictif(2030, '02/12/2031', { regime: 'IS' }), 2030, '02/12/2031').regime, 'IS');
});

test('accusé : le plus récent du dossier dont le nom porte le motif ; aucun = absent', () => {
  const c = { motif: ['ar lmnp', '2030'] };
  assert.deepEqual(choisirAccuse(['2031-05-01 - AR LMNP x 2030.pdf', '2031-12-02 - ar lmnp x 2030 rectif.pdf', '2031-12-03 - plaquette 2030.pdf', 'ar lmnp 2030.pdf'], c), { nom: '2031-12-02 - ar lmnp x 2030 rectif.pdf', candidats: 2 });
  assert.deepEqual(choisirAccuse(['2031-01-01 - ar lmnp 2029.pdf'], c), { nom: null, candidats: 0 });
});

// FEC fictif : produits, charges, dotation, à-nouveaux (immobilisation, amortissements, emprunt, compte de l'exploitant)
const E = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, journal = 'OD', date = '2030-06-30') => ({ compte, journal, date, debit, credit });
const FEC = [E('706000', 0, 100000), E('606000', 50000, 0), E('681100', 40000, 0), E('281300', 0, 40000), E('108000', 10000, 0), E('164000', 0, 20000),
  E('213000', 100000, 0, 'AN', '2030-01-01'), E('281300', 0, 20000, 'AN', '2030-01-01'), E('164000', 0, 50000, 'AN', '2030-01-01'), E('108000', 0, 30000, 'AN', '2030-01-01')];

test('comptes du FEC : à-nouveaux comptés à part, autre exercice ignoré', () => {
  const c = comptesDuFec([...FEC, E('606000', 999, 0, 'OD', '2029-12-31')], 2030, ['AN']);
  assert.deepEqual(c['281300'].ouverture, { debit: 0, credit: 20000 }); assert.equal(c['281300'].credit, 60000); assert.equal(c['606000'].debit, 50000);
});

const B = (/** @type {any} */ o = {}) => liasse2033B({ an: 2030, fec: FEC, ecarts: { comptes: [], ecarts: [] }, verdicts: [], lignes: [], pieces: [], acceptes: [], juge: null, journauxOuverture: ['AN'], regles: CFG.resultat, ...o });
const cas = (/** @type {any} */ r, /** @type {string} */ k) => r.cases.find((/** @type {any} */ x) => x.case === k);

test('corrections fiscales : IR → 360 = 0 ; IS ou régime absent → à prouver ; stock 39 C imputé (G > 0) → 350 à prouver', () => {
  // résultat 1 000 − 500 − 400 = 100 > 0 : dotation 400 déduite en entier ; stock de l'an dernier 300 imputé dans la limite de 100
  const r = B({ fiscal: { ard: 300, regime: 'IR', reintegrer: 0, deduire: 0 } });
  assert.equal(r.version, VERSION_LIASSE);
  assert.equal(cas(r, '318').cabinet, 0); assert.equal(cas(r, '350').cabinet, 100); assert.match(cas(r, '350').causes[0].cause, /imputation/);
  assert.equal(cas(r, '352').cabinet, 0); assert.equal(cas(r, '360').cabinet, 0); assert.equal(cas(r, '360').statut, 'illisible', 'juge absent');
  assert.deepEqual([r.etat39c.b, r.etat39c.c, r.etat39c.g], [300, 0, 100]);
  assert.match(cas(r, '360').causes[0].cause, /régime IR/);
  assert.match(cas(B({ fiscal: { ard: 30, regime: 'IS', reintegrer: 0, deduire: 0 } }), '360').causes[0].cause, /non lu/);
  assert.match(cas(B({ fiscal: { ard: 30, regime: null, reintegrer: 0, deduire: 0 } }), '360').causes[0].cause, /non lu/, 'accusé lu sans régime');
  const sans = B({ fiscal: null });
  assert.equal(sans.etat39c.b, null); assert.equal(sans.etat39c.statut_b, 'a-prouver');
  assert.equal(cas(B({ fiscal: { ard: 30, regime: 'IR', reintegrer: 5, deduire: 0 } }), '316').causes[0].cause.includes('non vide'), true);
});

test('2033-A, 2033-C, 2033-D, 39 C : valeurs du FEC, statuts, contrôles lus, accusé', () => {
  const b = B({ fiscal: { ard: 30, regime: 'IR', reintegrer: 0, deduire: 0 } });
  const prec = page39C({ A: '100,00', B: '30', D: '30', H: '30' });
  const p39 = page39C({ A: '100,00', B: '30', D: '30', G: '30' });
  const e = (/** @type {any} */ o = {}) => liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b, pages: { '2033-A': A1, '39C': p39 }, prec39c: prec, accuseOk: true, ...o });
  const r = e(), c = (/** @type {string} */ k) => r.cases.find((/** @type {any} */ x) => x.case === k);
  assert.equal(c('028').cabinet, 1000); assert.equal(c('030').cabinet, 600); assert.equal(c('156').cabinet, 700);
  assert.equal(c('030').statut, 'correspondance-a-verifier', 'juge fictif 400, FEC 600'); assert.equal(c('028').statut, 'a-prouver'); assert.equal(c('120').cabinet, 200);
  assert.ok(r.cases.filter((/** @type {any} */ x) => x.formulaire === '2033-A' && !CODES_RENVOIS.includes(x.case) && !['correspondance-a-verifier', 'illisible', 'controle-different'].includes(x.statut)).every((/** @type {any} */ x) => x.statut === 'a-prouver' || (x.statut === 'lu-cabinet' && x.cabinet === 0 && /112-2/.test(x.causes[0].cause))), 'lot 34 et A22a : case sans écriture à 0 = lu-cabinet (0 du cabinet seul)');
  assert.match(c('156').causes.map((/** @type {any} */ x) => x.cause).join(), /case 156 non contrôlée/);
  assert.equal(c('436').cabinet, 1000); assert.equal(c('436').statut, 'illisible', 'page 2033-C non lue');
  assert.equal(c('606').statut, 'illisible'); assert.equal(c('606').cabinet, 0);
  assert.deepEqual(['39C-B', '39C-C', '39C-D', '39C-G', '39C-H'].map((k) => c(k).cabinet), [30, 0, 30, 30, 0]);
  assert.equal(c('39C-B').statut, 'lu-cabinet'); assert.equal(c('39C-G').statut, 'a-prouver'); assert.equal(c('39C-H').statut, 'a-prouver');
  // sans accusé lu : juge à vérifier ; sans plaquette N-1 lue : B à prouver
  assert.equal(e({ accuseOk: false }).cases.find((/** @type {any} */ x) => x.case === '39C-B').statut, 'juge-a-verifier');
  const sansPrec = liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b: B({ fiscal: null }), pages: { '39C': p39 }, prec39c: null, accuseOk: true });
  assert.equal(sansPrec.cases.find((/** @type {any} */ x) => x.case === '39C-B').statut, 'a-prouver');
});

test('2033-A : contrôles lus (180 = 110 − 112, disponibilités sans compte de banque, 195 > 176)', () => {
  const b = B({ fiscal: { ard: 30, regime: 'IR', reintegrer: 0, deduire: 0 } });
  const run = (/** @type {string} */ page) => liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b, pages: { '2033-A': page }, prec39c: null, accuseOk: true }).cases;
  const c = (/** @type {any[]} */ cs, /** @type {string} */ k) => cs.find((x) => x.case === k);
  const base = { brut: '1 000', amort: '400', net: '600', capital: '300', resultat: '(50)', total1: '250', emprunts: '340', fourn: '10', total3: '350', total: '600' };
  assert.notEqual(c(run(page2033A({ ...base, plusUnAn: '200' })), '195').statut, 'controle-different');
  assert.equal(c(run(page2033A({ ...base, plusUnAn: '900' })), '195').statut, 'controle-different');
  assert.equal(c(run(page2033A({ ...base, total: '610' })), '180').statut, 'illisible', 'total lu ≠ 110 − 112 lus');
  assert.match(c(run(page2033A({ ...base, dispo: '7' })), '084').causes.map((/** @type {any} */ x) => x.cause).join(), /aucun compte de banque/);
});

test('juge : pages du lot 29 rangées seulement avec leur repère ; accusé cherché par motif ; plaquette N-1 (39 C)', async () => {
  const octets = Buffer.from('%PDF fictif'), sha = (await import('node:crypto')).createHash('sha256').update(octets).digest('hex');
  const cfg = createRequire(import.meta.url)('../config/liasses-deposees.json').lmnp['2025'];
  const avant = globalThis.fetch;
  let noms = [`2026-12-02 - ${cfg.accuse_cherche.motif.join(' ')}.pdf`];
  globalThis.fetch = /** @type {any} */ (async (/** @type {string} */ u) => (u.includes(':/children') ? { ok: true, json: async () => ({ value: noms.map((name) => ({ name })) }) } : { ok: true, status: 200, arrayBuffer: async () => octets }));
  try {
    const d = depotMemoire([]);
    const r = await rangerJugeLiasse('j', 2025, { octetsSha: sha, page: 'DGFiP N° 2033-B-SD', pages: { '2033-A': 'DGFiP N° 2033-A-SD', '2033-C': 'sans repère', '39C': page39C({}) } }, d);
    assert.equal(r.pages, 3); assert.deepEqual(Object.keys(d.etat.get('base-juge-liasse:2025').pages).sort(), ['2033-A', '2033-B', '39C']);
    assert.ok(Object.keys(PAGES_JUGE).includes('reintegrer'));
    assert.equal((await rangerJugeLiasse('j', 2025, {}, d, 'accuse')).empreinte, sha);
    assert.equal((await rangerJugeLiasse('j', 2025, { octetsSha: sha, texte: 'autre chose' }, d, 'accuse')).ok, false);
    assert.equal((await rangerJugeLiasse('j', 2025, { octetsSha: sha, texte: accuseFictif(2025, '02/12/2026') }, d, 'accuse')).rangee, true);
    assert.match(d.etat.get('base-juge-accuse:2025').fichier, /Échanges comptables/);
    assert.equal((await rangerJugeLiasse('j', 2025, {}, d, 'accuse')).deja, true);
    assert.equal((await rangerJugeLiasse('j', 2025, { octetsSha: sha, page: page39C({ H: '1' }) }, d, 'precedente')).rangee, true);
    noms = [];
    assert.equal((await rangerJugeLiasse('j', 2025, {}, d, 'accuse')).absent, true);
    assert.match(d.etat.get('base-juge-accuse:2025').raison, /aucun accusé/);
  } finally { globalThis.fetch = avant; }
});

test('liasse-pages et liasse-entiere : aucune lecture du registre, de l\'ancienne liasse ni de valeur écrite en dur', async () => {
  const { readFileSync } = await import('node:fs');
  for (const f of ['compta/preuves/liasse-pages.js', 'compta/preuves/liasse-entiere.js']) {
    const s = readFileSync(f, 'utf8');
    assert.ok(!/_lmnp\.js|registre|_lmnp_liasse|prorata/i.test(s.replace(/^\/\/.*$/gm, '')), f);
  }
});

test('relecture 1 : l\'accusé ne fait monter aucun statut au-dessus de lu-cabinet (360 compris) ; il ne retire que juge-a-verifier', () => {
  const PAGE_B = (/** @type {string[]} */ l) => ['DGFiP N° 2033-B-SD', `${''.padEnd(64)}Exercice N clos le     Exercice N-1 clos le`, ...l].join('\n');
  const juge = { texte: PAGE_B([`${'  Déficits antérieurs 360'.padEnd(60)}${''.padStart(18)}`]), fichier: 'x', sha256: 'f'.repeat(64), accuse: 'lu' };
  const r = B({ juge, fiscal: { ard: 0, regime: 'IR', reintegrer: 0, deduire: 0 } });
  assert.equal(cas(r, '360').statut, 'lu-cabinet');
  assert.ok(r.cases.every((/** @type {any} */ x) => x.statut !== 'prouvee' || !['360', '370', '372'].includes(x.case)));
});

test('relecture 1 : liens 2033-C (496 = 044, 576 = 048, 572 = 254), 136 ≠ 310 lus, H N-1 ≠ B N, E et F non calculées', () => {
  const b = B({ fiscal: { ard: 30, regime: 'IR', reintegrer: 0, deduire: 0 } });
  b.cases.find((/** @type {any} */ x) => x.case === '310').juge = 7;
  const pageC = ['DGFiP N° 2033-C', '  TOTAL 490   900 492   100 494   496   1 000', '  TOTAL 570   572   400 574   576   400'].join('\n');
  const r = liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b, pages: { '2033-A': A1, '2033-C': pageC, '39C': page39C({ B: '31', D: '31', G: '30', H: '1' }) },
    prec39c: page39C({ B: '30', D: '30', H: '30' }), accuseOk: true });
  const c = (/** @type {string} */ k) => r.cases.find((/** @type {any} */ x) => x.case === k);
  const causes = (/** @type {string} */ k) => c(k).causes.map((/** @type {any} */ x) => x.cause).join();
  assert.doesNotMatch(causes('496'), /≠/, '496 lu = 044 lu'); assert.doesNotMatch(causes('576'), /≠/, '576 lu = 048 lu');
  assert.match(causes('136'), /136.*310/);
  assert.match(causes('39C-B'), /an dernier/); assert.equal(c('39C-B').statut, 'correspondance-a-verifier');
  assert.equal(c('39C-E').cabinet, null); assert.equal(c('39C-F').cabinet, null);
});

test('relecture 1 : chercher_base périmée si l\'accusé ou la plaquette de l\'an dernier change', async () => {
  const { readFileSync } = await import('node:fs');
  const s = readFileSync('api/_compta_base.js', 'utf8') + readFileSync('api/_compta_liasse_suivi.js', 'utf8'); // lot 38 : fraîcheur déplacée
  assert.match(s, /l\.prec_sha \|\| null\) !== \(jp \? jp\.sha256/); assert.match(s, /l\.accuse_sha \|\| null\) !== \(ja \? ja\.sha256/);
});

test('relecture 2 : tests bloquants des liens 2033-C, du contrôle 195 ≤ 176, de H N-1 = B N et du motif de l\'accusé', () => {
  const b = B({ fiscal: { ard: 30, regime: 'IR', reintegrer: 0, deduire: 0 } });
  const base = { brut: '1 000', amort: '400', net: '600', capital: '300', resultat: '(50)', total1: '250', emprunts: '340', fourn: '10', total3: '350', total: '600' };
  const run = (/** @type {any} */ o, /** @type {any} */ pages, prec = null, accuseOk = true) => liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b, pages: { '2033-A': page2033A({ ...base, ...o }), ...pages }, prec39c: prec, accuseOk }).cases;
  const c = (/** @type {any[]} */ cs, /** @type {string} */ k) => cs.find((x) => x.case === k);
  // actif circulant de 50 : 110 = 1 050 ≠ 044 = 1 000 ; 2033-C : 496 = 1 000 = 044 (juste), puis 496 = 1 050 = 110 (faux)
  const pageA = page2033A({ ...base, dispo: '50' }).replace(/(Total II\s+)096   098/, '$1096   50 098').replace(/110   1 000 112/, '110   1 050 112').replace(/(Total général \(I \+ II\)\s+110   1 050 112   400)   600/, '$1   650');
  const pageC = (/** @type {string} */ v) => ['DGFiP N° 2033-C', `  Constructions 430   ${v} 432   434   436   ${v}`, `  TOTAL 490   ${v} 492   494   496   ${v}`, '  Constructions 520   400 522   524   526   400', '  TOTAL 570   400 572   574   576   400'].join('\n');
  const cs = (/** @type {string} */ v) => liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b, pages: { '2033-A': pageA, '2033-C': pageC(v) }, prec39c: null, accuseOk: false }).cases;
  const cz = (/** @type {any} */ x) => x.causes.map((/** @type {any} */ y) => y.cause).join();
  assert.doesNotMatch(cz(c(cs('1 000'), '496')), /496 lue ≠/);
  assert.match(cz(c(cs('1 050'), '496')), /496 lue ≠ case 044 lue/, '496 se compare à 044, jamais à 110');
  // 576 se compare à 048 (Total I amortissements), jamais à 112 (actif circulant déprécié : 112 ≠ 048)
  const pageA2 = ['DGFiP N° 2033-A-SD', '  Total I (5)   044   1 000 048   400', '  Total général   110   1 050 112   450'].join('\n');
  const c576 = (/** @type {string} */ v) => c(liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b, prec39c: null, accuseOk: true,
    pages: { '2033-A': pageA2, '2033-C': ['DGFiP N° 2033-C', `  Constructions 520   ${v} 522   524   526   ${v}`, `  TOTAL 570   ${v} 572   574   576   ${v}`].join('\n') } }).cases, '576');
  assert.doesNotMatch(cz(c576('400')), /576 lue ≠/);
  assert.match(cz(c576('450')), /576 lue ≠ case 048 lue/);
  // 195 : entre 156 et 176 = rien ; au-dessus de 176 = contrôle
  assert.notEqual(c(run({ plusUnAn: '345' }, {}), '195').statut, 'controle-different');
  assert.equal(c(run({ plusUnAn: '351' }, {}), '195').statut, 'controle-different');
  // H de l'an dernier ≠ B lu cette année : contrôle (sans accusé, la correspondance ne masque rien)
  const b39 = c(run({}, { '39C': page39C({ B: '31', D: '31', G: '30', H: '1' }) }, page39C({ B: '30', D: '30', H: '30' }), false), '39C-B');
  assert.match(b39.causes.map((/** @type {any} */ x) => x.cause).join(), /ligne B lue ≠ ligne H/);
  assert.ok(b39.causes.length >= 2);
  // motif de l'accusé cherché après la date du nom
  assert.equal(choisirAccuse(['2025-06-01 - ar lmnp 2024.pdf'], { motif: ['ar lmnp', '2025'] }).nom, null);
});
