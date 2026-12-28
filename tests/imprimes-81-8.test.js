// Lot imprimes-81-8 : imprimés officiels pas encore relus. Écran perso « Avant dépôt » : seulement les imprimés du foyer (liste lue dans
// config/mesures-2026.json › declarations perso : formulaires + listes_etape_81) ; feuille de contrôle (api/_feuille.js › construireFeuille) :
// non signable pour l'année déposée sur le millésime suivant tant qu'un de ses formulaires n'est pas « paru, relu »
// (correspondance des noms : config/imprimes-2026.json › correspondance_feuilles.noms ; lecture : api/_config.js › imprimesLus, par millésime).
// Chaque test porte sa panne (essai sur copie).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { avantDepot } from '../api/_avant_depot.js';
import { construireFeuille, signer, libelleParution as libelle2027, raisonsImprimes, imprimesDuFoyer } from '../api/_feuille.js';
import { imprimesLus, etatImprimes, lireProtege, EFI, PERSO } from '../api/_config.js';
import { feuillePerso } from '../api/_signature.js';
import { etatPerso } from '../api/_perso.js';

const racine = new URL('..', import.meta.url);
const S = JSON.parse(readFileSync(new URL('config/imprimes-2026.json', racine), 'utf8'));
const M = JSON.parse(readFileSync(new URL('config/mesures-2026.json', racine), 'utf8'));
const I = /** @type {any} */ (imprimesLus(S.millesime));
const efi = /** @type {any} */ (EFI);
const BLOC = 'Imprimés officiels pas encore relus';
const copie = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));

// État perso où tout le reste est vert (même forme que tests/avant-depot.test.js), pour l'année an
const etat = (/** @type {number} */ an, /** @type {any} */ sur = {}) => ({
  comparaisons: [{ annee: an, aVoir: [], disparues: [], nouvelles: [], variations: [] }],
  d2044: [{ annee: an, erreurs: [], controles: [], points: [] }],
  dri3916: [{ annee: an, dri: { controles: [], points: [] }, d3916: { controles: [], points: [] } }],
  regles: [], loiFinances: { alertes: [] }, calendrier: { echeances: [] }, ...sur
});
const pointsBloc = (/** @type {any} */ r) => { const b = r.blocs.find((/** @type {any} */ x) => x.nom === BLOC); return b ? b.points : null; };

// Liste du foyer lue en config (jamais en dur dans le code)
const FOYER = M.declarations.filter((/** @type {any} */ d) => d.entite === 'perso').flatMap((/** @type {any} */ d) => [...(d.cases.formulaires || []), ...(d.cases.listes_etape_81 || [])]);

/** Erreurs de l'écran perso pour l'état I : un imprimé du foyer non « paru, relu » absent, ou un imprimé hors foyer présent. */
function erreursEcran(/** @type {any} */ etatI, /** @type {string[]} */ foyer) {
  const r = avantDepot(etat(etatI.millesime, { imprimes: etatI }), etatI.millesime);
  const p = pointsBloc(r);
  if (!p) return ['bloc absent'];
  const e = [];
  if (r.feu !== 'rouge') e.push(`feu ${r.feu}`);
  const textes = p.map((/** @type {any} */ x) => { if (x.niveau !== 'rouge') e.push(`point ${x.niveau}`); return x.texte; });
  for (const n of foyer) {
    const x = S.millesime2027[n];
    if (!x || x.statut !== 'paru, relu') if (!textes.some((t) => t.startsWith(`${n} : parution ${S.millesime + 1} : `))) e.push(`${n} : parution manquante`);
    const attendue = n in S.statuts_81 && S.statuts_81[n].statut !== 'liste recomptée sur le PDF de la notice'; // lot 81-12 : rien à relire, aucun point « liste »
    if (n in S.statuts_81 && !attendue && textes.some((t) => t.startsWith(`${n} : liste `))) e.push(`${n} : point liste en trop`);
    if (attendue && !textes.some((t) => t.startsWith(`${n} : liste ${S.millesime} lue : `))) e.push(`${n} : liste manquante`);
  }
  for (const n of [...Object.keys(S.millesime2027), ...Object.keys(S.statuts_81)]) if (!foyer.includes(n) && textes.some((t) => t.startsWith(`${n} : `))) e.push(`${n} : hors foyer à l'écran`);
  return e;
}

test('IMP81-8 : écran perso, vraie config : chaque imprimé du foyer non « paru, relu » a son point rouge, aucun imprimé de société ou LMNP', () => {
  assert.ok(!I.erreur, `config lue : ${I.texte || ''}`);
  assert.deepEqual([...I.foyer].sort(), [...FOYER].sort(), 'foyer lu dans config/mesures-2026.json');
  assert.deepEqual([...FOYER].sort(), ['2042', '2042 C', '2042 C PRO', '2042 RICI', '2044', '2086', '3916', '3916-bis', 'DRI'].sort(), 'les 9 imprimés du foyer');
  assert.deepEqual(erreursEcran(I, FOYER), []);
  // pannes : un nom retiré de la lecture, ou un 2065 qui passe sur l'écran perso
  const sansUn = { ...I, foyer: I.foyer.filter((/** @type {string} */ n) => n !== '3916') };
  assert.ok(erreursEcran(sansUn, FOYER).some((x) => x.startsWith('3916 :')), 'panne : nom retiré non vu');
  const avec2065 = { ...I, foyer: [...I.foyer, '2065'] };
  assert.ok(erreursEcran(avec2065, FOYER).includes('2065 : hors foyer à l\'écran'), 'panne : 2065 sur l\'écran perso non vu');
});

test('cas 1 : 2086, 3916, 3916-bis : deux points chacun (liste 2026 et parution 2027), aucun n\'efface l\'autre ; DRI recomptée : parution seule', () => {
  const p = pointsBloc(avantDepot(etat(I.millesime, { imprimes: I }), I.millesime)).map((/** @type {any} */ x) => x.texte);
  assert.deepEqual(p.filter((/** @type {string} */ t) => t.startsWith('DRI : ')), [`DRI : parution ${S.millesime + 1} : parution inconnue : ${S.millesime2027.DRI.raison} (contrôlé le ${S.millesime2027.DRI.date})`]);
  for (const n of ['2086', '3916', '3916-bis']) {
    const a = S.statuts_81[n], b = S.millesime2027[n];
    const l = S.statuts_81[a.meme_imprime || n], k = l.a_relire.length + Object.keys(l.ecarts || {}).length;
    assert.ok(p.includes(`${n} : liste ${S.millesime} lue : ${l.cases.length} lues pareil deux fois, ${k} à relire : ${a.raison} (contrôlé le ${a.controle_le})`), `${n} : liste`);
    assert.ok(p.includes(`${n} : parution ${S.millesime + 1} : pas encore paru : ${b.raison} (contrôlé le ${b.date})`), `${n} : parution`);
  }
  assert.ok(p.includes(`2086 : liste 2026 lue : 27 lues pareil deux fois, 39 à relire : ${S.statuts_81['2086'].raison} (contrôlé le 28/12/2026)`), 'texte de la fiche, mot pour mot');
  // panne : un seul des deux textes gardé par imprimé
  const un = p.filter((/** @type {string} */ t) => !/ : liste \d{4} lue : /.test(t));
  assert.ok(!un.some((/** @type {string} */ t) => t.startsWith('2086 : liste')), 'panne vue : point liste effacé');
});

test('lot 81-10, écran : « liste lue » seulement avec le statut lu et des cases ; sinon « non écrite » (pannes)', () => {
  const textes = (/** @type {any} */ st, /** @type {string} */ n) => imprimesDuFoyer({ ...I, foyer: [n], statuts_81: st })[0];
  const essai = (/** @type {string} */ n, /** @type {(c: any) => void} */ f) => { const c = copie(S.statuts_81); f(c); return textes(c, n); };
  assert.match(textes(S.statuts_81, '3916-bis'), /^3916-bis : liste 2026 lue : 51 lues pareil deux fois, 21 à relire : /);
  assert.match(textes(S.statuts_81, '2065'), /^2065 : liste 2026 non écrite, impossible : /, 'jumeau : 2065');
  assert.match(essai('2086', (c) => { c['2086'].statut = ''; }), /^2086 : liste 2026 non écrite, statut non écrit : /);
  assert.match(essai('2086', (c) => { c['2086'].statut = 'en attente : PDF non téléchargé'; }), /^2086 : liste 2026 non écrite, en attente : /);
  assert.match(essai('2086', (c) => { c['2086'].cases = []; }), /^2086 : liste 2026 non écrite, cases absentes de la config : /);
  assert.match(essai('3916-bis', (c) => { c['3916'].cases = []; }), /^3916-bis : liste 2026 non écrite, /);
  assert.match(essai('3916-bis', (c) => { delete c['3916']; }), /^3916-bis : liste 2026 non écrite, /);
  assert.match(essai('3916-bis', (c) => { c['3916'].statut = ''; }), /^3916-bis : liste 2026 non écrite, /);
  assert.match(essai('2086', (c) => { delete c['2086'].a_relire; }), /^2086 : liste 2026 non écrite, /, 'à relire absent : jamais « 0 à relire »');
});

test('cas 2 : 2042, 2042 C, 2042 C PRO, 2042 RICI, 2044 : statut réécrit en config, un point rouge chacun, feuille perso non signable', () => {
  for (const n of ['2042', '2042 C', '2042 C PRO', '2042 RICI', '2044']) assert.equal(S.millesime2027[n].statut, 'en attente : pas encore paru', n);
  const p = pointsBloc(avantDepot(etat(I.millesime, { imprimes: I }), I.millesime));
  for (const n of ['2042', '2042 C', '2042 C PRO', '2042 RICI', '2044']) assert.equal(p.filter((/** @type {any} */ x) => x.niveau === 'rouge' && x.texte.startsWith(`${n} : parution `)).length, 1, n);
  const f = construireFeuille(efi.perso, { controles: [] }, { an: I.millesime, sources: toutesSources(efi.perso), imprimes: I });
  assert.equal(f.signable, false);
  // panne : statut ancien laissé en config → libellé et statut ne concordent plus
  const x = { ...S.millesime2027['2042'], statut: 'en attente : parution non vérifiable' };
  assert.notEqual(x.statut, `en attente : ${libelle2027(x)}`);
});

/** Pièce pour chaque source des lignes : seule la règle des imprimés peut bloquer. @param {any} e */
function toutesSources(e) { return Object.fromEntries([...new Set(e.lignes.map((/** @type {any} */ x) => x.source))].map((s) => [s, [{ nom: 'pièce' }]])); }
const tousRelus = () => { const c = copie(I); for (const k of Object.keys(c.parution)) c.parution[k] = { ...c.parution[k], statut: 'paru, relu' }; return c; };
const feuille = (/** @type {any} */ e, /** @type {number} */ an, /** @type {any} */ imp) => construireFeuille(e, { controles: [] }, { an, sources: toutesSources(e), imprimes: imp });

test('IMP81-9 : feuilles perso, LMNP et IS de l\'année déposée sur le millésime suivant : non signables, raison nommée, signer refuse', () => {
  const N = I.millesime + 1;
  for (const k of ['perso', 'lmnp', 'is']) {
    const e = efi[k], f = feuille(e, I.millesime, I);
    assert.equal(f.signable, false, k);
    for (const nom of new Set(e.lignes.map((/** @type {any} */ x) => x.formulaire))) {
      const n = I.correspondance[nom];
      assert.ok(f.raisons.some((/** @type {string} */ r) => r.startsWith(`imprimé ${N} non relu : ${n} : `)), `${k} : ${nom}`);
    }
    assert.throws(() => signer(f, { qui: 'x', quand: 'y' }), /signature refusée : .*imprimé \d{4} non relu/, k);
    // jumeaux : année déjà déposée (millésime lu) ; tous « paru, relu »
    const avant = feuille(e, I.millesime - 1, imprimesLus(I.millesime - 1));
    assert.equal(avant.signable, true, `${k} : année ${I.millesime - 1} inchangée`);
    assert.deepEqual(avant.raisons, []);
    const relus = feuille(e, I.millesime, tousRelus());
    assert.equal(relus.signable, true, `${k} : tout « paru, relu »`);
    assert.doesNotThrow(() => signer(relus, { qui: 'x', quand: 'y' }));
  }
  const is = feuille(efi.is, I.millesime, I);
  const r65 = is.raisons.find((/** @type {string} */ r) => r.startsWith(`imprimé ${N} non relu : 2065 : `));
  assert.ok(r65 && r65.includes(S.millesime2027['2065'].raison), 'cas 3 : raison du 2065 recopiée entière');
  // panne : sans la règle (raisonsImprimes vide), la feuille redevient signable : le test le voit
  assert.equal(feuille(efi.is, I.millesime, tousRelus()).signable, true);
});

test('IMP81-9 : les 4 appelants passent par la règle (perso déposée et préparée en vrai ; LMNP et IS : appel sans contournement)', async () => {
  const an = I.millesime, N = an + 1, P = /** @type {any} */ (PERSO);
  assert.ok(P[`annee${an}`], `réglages perso de l'année ${an}`);
  const deposee = { ...P, [`annee${an}`]: { ...P[`annee${an}`], cases2042: { source: 'cases préparées (essai)', cases: {} } } };
  const fd = await feuillePerso(an, null, deposee);
  assert.ok(fd && !fd.preparee && fd.signable === false && fd.raisons.some((/** @type {string} */ r) => r.startsWith(`imprimé ${N} non relu : `)), 'perso déposée');
  const preparee = { ...P, [`annee${an}`]: { ...P[`annee${an}`], cases2042: undefined, avis: undefined } };
  const fp = await feuillePerso(an, null, preparee);
  assert.ok(fp && fp.preparee && fp.signable === false && fp.raisons.some((/** @type {string} */ r) => r.startsWith(`imprimé ${N} non relu : `)), 'perso préparée');
  // LMNP (api/_lmnp.js) et IS (api/_liasse_is.js) : lus sur OneDrive en vrai ; leur appel garde la lecture de la config (aucun « imprimes: »)
  for (const f of ['api/_lmnp.js', 'api/_liasse_is.js', 'api/_signature.js']) {
    const src = readFileSync(new URL(f, racine), 'utf8');
    const appels = src.split('construireFeuille(').slice(1);
    assert.ok(appels.length >= 1, `${f} : appel trouvé`);
    for (const a of appels) assert.ok(!/imprimes\s*:/.test(a.slice(0, a.indexOf('\n'))), `${f} : appel qui contourne la lecture de la config`);
  }
  // panne : un appel qui passerait « imprimes: tousRelus() » serait vu par la recherche ci-dessus
  assert.ok(/imprimes\s*:/.test('construireFeuille(e, c, { an, imprimes: x })'.split('construireFeuille(')[1]));
});

test('cas 3 et 4 : 2065, 2031, 2033-A à D, 2572-SD bloquent leur feuille ; CA3, 2777, DAS2, 2033-E à G, 2065-bis jamais sur l\'écran perso', () => {
  const N = I.millesime + 1;
  const lmnp = feuille(efi.lmnp, I.millesime, I).raisons, is = feuille(efi.is, I.millesime, I).raisons;
  for (const n of ['2031', '2033-A', '2033-B', '2033-C', '2033-D']) assert.ok(lmnp.some((/** @type {string} */ r) => r.startsWith(`imprimé ${N} non relu : ${n} : `)), `LMNP ${n}`);
  for (const n of ['2065', '2033-A', '2033-B', '2033-C', '2033-D', '2572-SD']) assert.ok(is.some((/** @type {string} */ r) => r.startsWith(`imprimé ${N} non relu : ${n} : `)), `IS ${n}`);
  const p = pointsBloc(avantDepot(etat(I.millesime, { imprimes: I }), I.millesime)).map((/** @type {any} */ x) => x.texte);
  for (const n of ['2065', '2031', '2033-A', '2033-E', '3310-CA3-SD', '2572-SD', '2777-SD', '2033-F', '2033-G', '2065-bis', 'DAS2-I', 'DAS2-T-SD', '2561']) assert.ok(!p.some((/** @type {string} */ t) => t.startsWith(`${n} : `)), n);
});

test('cas 5 : imprimés « paru, relu » : aucun point, aucun blocage', () => {
  const relus = Object.keys(S.millesime2027).filter((n) => S.millesime2027[n].statut === 'paru, relu').sort();
  assert.deepEqual(relus, ['2561', '2561 bis', '2561 ter', 'DAS2-I', 'DAS2-T-SD']);
  const imp = { ...I, foyer: [...I.foyer, ...relus], correspondance: { ...I.correspondance, X: '2561' } };
  const p = pointsBloc(avantDepot(etat(I.millesime, { imprimes: imp }), I.millesime)).map((/** @type {any} */ x) => x.texte);
  for (const n of relus) assert.ok(!p.some((/** @type {string} */ t) => t.startsWith(`${n} : `)), n);
  assert.deepEqual(raisonsImprimes(imp, ['X']), []);
  // panne : le même imprimé mis « paru, comparaison à refaire » bloque
  const c = copie(imp); c.parution['2561'].statut = 'paru, comparaison à refaire';
  assert.equal(raisonsImprimes(c, ['X']).length, 1);
});

test('lot 81-10 : imprimé du foyer absent de la liste de parution : point rouge « absent de la liste de parution », même si tout le reste est relu', () => {
  for (const n of ['2042 RICI', '3916']) {
    const c = tousRelus(); delete c.parution[n];
    const r = avantDepot(etat(I.millesime, { imprimes: c }), I.millesime);
    const p = pointsBloc(r).filter((/** @type {any} */ x) => x.texte === `${n} : parution ${I.millesime + 1} : absent de la liste de parution`);
    assert.equal(p.length, 1, n); assert.equal(p[0].niveau, 'rouge'); assert.equal(r.feu, 'rouge');
  }
  assert.ok(!pointsBloc(avantDepot(etat(I.millesime, { imprimes: tousRelus() }), I.millesime)).some((/** @type {any} */ x) => /absent de la liste/.test(x.texte)), 'jumeau : liste entière');
});

test('piège : nom de la feuille différent de la liste (« 2572 » / « 2572-SD ») : table de config, sinon blocage « non trouvé », jamais par ressemblance', () => {
  const N = I.millesime + 1;
  assert.equal(S.correspondance_feuilles.noms['2572'], '2572-SD', 'table nommée : config/imprimes-2026.json › correspondance_feuilles.noms');
  assert.equal(I.correspondance['2572'], '2572-SD');
  const sans = copie(I); delete sans.correspondance['2572'];
  assert.deepEqual(raisonsImprimes(sans, ['2572']), [`imprimé ${N} non trouvé dans la liste : 2572`]);
  const relus = tousRelus(); delete relus.correspondance['2572'];
  assert.equal(raisonsImprimes(relus, ['2572']).length, 1, 'même tout relu, un nom sans correspondance bloque');
  const avec = raisonsImprimes(I, ['2572']);
  assert.equal(avec.length, 1); assert.ok(avec[0].startsWith(`imprimé ${N} non relu : 2572-SD : `), 'jumeau : bon nom');
  // lot 81-10 : entrée retirée alors que le nom de la feuille est identique à celui de la liste : bloque aussi, jamais de rapprochement
  assert.ok('2065' in S.millesime2027 && I.correspondance['2065'] === '2065');
  const sans65 = tousRelus(); delete sans65.correspondance['2065'];
  assert.deepEqual(raisonsImprimes(sans65, ['2065']), [`imprimé ${N} non trouvé dans la liste : 2065`]);
  assert.deepEqual(raisonsImprimes(tousRelus(), ['2065']), [], 'jumeau : entrée présente');
  // correspondance vers un nom absent de la liste : bloque aussi
  const faux = copie(I); faux.correspondance['2572'] = '2572-XX';
  assert.deepEqual(raisonsImprimes(faux, ['2572']), [`imprimé ${N} non trouvé dans la liste : 2572`]);
  // chaque formulaire des feuilles a sa correspondance dans la liste (sinon la feuille bloque à vie)
  for (const k of ['perso', 'lmnp', 'is']) for (const x of efi[k].lignes) assert.ok(x.formulaire in I.correspondance && I.correspondance[x.formulaire] in S.millesime2027, `${k} : ${x.formulaire}`);
});

test('piège : « paru, comparaison à refaire » bloque ; seul « paru, relu » débloque', () => {
  const c = copie(I); c.parution['2042 RICI'] = { statut: 'paru, comparaison à refaire', raison: 'ligne en écarts', date: '01/01/2027' };
  const p = pointsBloc(avantDepot(etat(I.millesime, { imprimes: c }), I.millesime)).map((/** @type {any} */ x) => x.texte);
  assert.ok(p.includes(`2042 RICI : parution ${I.millesime + 1} : paru, comparaison à refaire : ligne en écarts (contrôlé le 01/01/2027)`));
  assert.equal(raisonsImprimes(c, ['2042 RICI']).length, 1);
  c.parution['2042 RICI'].statut = 'paru, relu';
  assert.deepEqual(raisonsImprimes(c, ['2042 RICI']), [], 'jumeau');
});

test('piège : statut vide ou absent : « statut non écrit », jamais ignoré ; jumeau : statut écrit', () => {
  const N = I.millesime + 1;
  for (const st of ['', undefined, '   ']) {
    const c = copie(I); c.parution['2044'] = { statut: st, raison: 'raison lue', date: '28/12/2026' };
    c.statuts_81['3916'] = { statut: st, controle_le: '28/12/2026' };
    const p = pointsBloc(avantDepot(etat(I.millesime, { imprimes: c }), I.millesime)).map((/** @type {any} */ x) => x.texte);
    assert.ok(p.includes(`2044 : parution ${N} : statut non écrit : raison lue (contrôlé le 28/12/2026)`), String(st));
    assert.ok(p.includes(`3916 : liste ${I.millesime} non écrite, statut non écrit : raison non écrite (contrôlé le 28/12/2026)`), String(st));
    c.correspondance.Y = '2044';
    assert.equal(raisonsImprimes(c, ['Y']).length, 1);
  }
  const ecrit = copie(I); ecrit.parution['2044'].statut = 'paru, relu'; ecrit.correspondance.Y = '2044';
  assert.deepEqual(raisonsImprimes(ecrit, ['Y']), []);
});

test('piège : date absente : « (date du contrôle non écrite) », jamais inventée ; jumeau : date recopiée', () => {
  const c = copie(I); delete c.parution['2044'].date; delete c.statuts_81['3916'].controle_le;
  const p = pointsBloc(avantDepot(etat(I.millesime, { imprimes: c }), I.millesime)).map((/** @type {any} */ x) => x.texte);
  assert.ok(p.some((/** @type {string} */ t) => t.startsWith('2044 : parution ') && t.endsWith('(date du contrôle non écrite)')));
  assert.ok(p.some((/** @type {string} */ t) => t.startsWith('3916 : liste ') && t.endsWith('(date du contrôle non écrite)')));
  assert.ok(p.some((/** @type {string} */ t) => t.startsWith('DRI : parution ') && t.endsWith(`(contrôlé le ${S.millesime2027.DRI.date})`)), 'jumeau');
});

test('piège : « accès refusé » dans les deux sens : raison qui le dit → libellé changé ; raison qui ne le dit pas → « parution inconnue »', () => {
  const att = 'en attente : parution inconnue (accès refusé)';
  assert.equal(libelle2027({ statut: att, raison: 'accès refusé depuis le poste' }), 'parution inconnue (accès refusé)');
  assert.equal(libelle2027({ statut: att, raison: 'le site répond 403' }), 'parution inconnue (accès refusé)');
  assert.equal(libelle2027({ statut: att, raison: 'non vérifiable : page en maintenance' }), 'parution inconnue');
  assert.equal(libelle2027({ statut: 'en attente : parution inconnue', raison: 'non vérifiable' }), 'parution inconnue');
  assert.equal(libelle2027({ statut: 'en attente : parution non vérifiable', raison: 'erreur 4030 du serveur' }), 'parution inconnue', '4030 n\'est pas 403');
});

test('piège : « pas encore paru » ou « paru, accès refusé » seulement si la raison lue le dit en toutes lettres', () => {
  assert.equal(libelle2027({ statut: 'en attente : x', raison: 'la page dit : pas encore paru (lu le 02/01/2027)' }), 'pas encore paru');
  assert.equal(libelle2027({ statut: 'en attente : x', raison: 'le formulaire est paru (annonce lue) ; accès refusé au PDF (403)' }), 'paru, accès refusé');
  assert.equal(libelle2027({ statut: 'en attente : x', raison: 'le formulaire est paru (annonce lue)' }), 'parution inconnue', 'paru sans refus : rien de deviné');
  assert.equal(libelle2027({ statut: 'en attente : x', raison: 'parution attendue ; accès refusé' }), 'parution inconnue (accès refusé)', '« parution » n\'est pas « paru »');
  // vraie config : les imprimés dits « pas encore paru » sont ceux de la liste exacte de IMP81-10 (tests/imprimes-81.test.js) ; aucun « paru, accès refusé »
  const dits = Object.entries(/** @type {Record<string, any>} */ (S.millesime2027)).filter(([, x]) => x.statut.startsWith('en attente')).map(([n, x]) => [n, libelle2027(x)]);
  assert.deepEqual(dits.filter(([, l]) => l !== 'pas encore paru').map(([n, l]) => `${n} ${l}`).sort(), ['2033-A', '2033-B', '2033-C', '2033-D', '2033-E', '2033-F', '2033-G', 'DRI'].map((n) => `${n} parution inconnue`));
});

test('piège : année : points et blocage seulement pour l\'année déposée sur le millésime suivant ; au-delà : bloque ; avant : inchangé', () => {
  const m = I.millesime;
  assert.equal(pointsBloc(avantDepot(etat(m - 1, { imprimes: imprimesLus(m - 1) }), m - 1)), null, `écran ${m - 1} : pas de bloc`);
  assert.ok(pointsBloc(avantDepot(etat(m, { imprimes: imprimesLus(m) }), m)).length > 0, `écran ${m}`);
  const apres = pointsBloc(avantDepot(etat(m + 1, { imprimes: imprimesLus(m + 1) }), m + 1));
  // panne : l'état d'un autre millésime passé par erreur : bloque, jamais vert
  assert.match(pointsBloc(avantDepot(etat(m - 1, { imprimes: I }), m - 1))[0].texte, /^statuts des imprimés absents de la config/);
  assert.equal(feuille(efi.is, m - 1, I).signable, false);
  assert.deepEqual(apres.map((/** @type {any} */ x) => x.texte), [`imprimés du millésime ${m + 2} non listés : la config porte le millésime ${m + 1}`]);
  assert.deepEqual(imprimesLus(m - 1), { avant: true, premier: m });
  assert.equal(feuille(efi.is, m, imprimesLus(m - 1)).signable, false, 'panne : état « avant » d\'une autre année passé pour l\'année contrôlée : bloque');
  assert.deepEqual(raisonsImprimes(imprimesLus(m - 1), ['2065']), []);
  assert.deepEqual(raisonsImprimes(imprimesLus(m + 1), ['2065']), [`imprimés du millésime ${m + 2} non listés : la config porte le millésime ${m + 1}`]);
  assert.equal(feuille(efi.is, m + 1, undefined).signable, false, 'année au-delà : bloque (lecture par défaut)');
  assert.equal(feuille(efi.is, m - 1, undefined).signable, true, 'année avant : inchangée (lecture par défaut)');
  // panne : un millésime au-delà rangé par erreur sans être listé (trou) : bloque aussi
  const L = { liste: () => [`imprimes-${m}.json`, `imprimes-${m + 2}.json`] };
  assert.equal(imprimesLus(m + 1, L).hors, true);
});

test('piège : feu de l\'écran perso : tout vert sauf un imprimé non relu : rouge ; état sans bloc d\'imprimés (anciens essais) : vert', () => {
  const c = tousRelus(); c.statuts_81 = {}; c.parution['2044'].statut = 'en attente : parution inconnue';
  const r = avantDepot(etat(I.millesime, { imprimes: c }), I.millesime);
  assert.equal(r.feu, 'rouge');
  assert.equal(pointsBloc(r).length, 1);
  assert.equal(avantDepot(etat(I.millesime, { imprimes: { ...c, parution: tousRelus().parution } }), I.millesime).feu, 'vert', 'jumeau : tout relu');
  assert.equal(avantDepot(etat(I.millesime), I.millesime).feu, 'vert', 'état non fourni : comme avant');
  assert.equal(imprimesDuFoyer(undefined), null);
});

test('vraie route : l\'état perso porte toujours les imprimés lus (jamais « non fourni »), distinct d\'une config absente ou illisible', () => {
  const e = /** @type {any} */ (etatPerso());
  const vues = e.avantDepot.filter((/** @type {any} */ a) => a.annee >= I.millesime);
  assert.ok(vues.length >= 1, 'au moins une année contrôlée sur la vraie route');
  for (const a of vues) assert.ok(a.blocs.some((/** @type {any} */ b) => b.nom === BLOC), `année ${a.annee} : bloc`);
  // panne : route qui oublierait l'état (undefined) : pas de bloc, le test le verrait
  assert.equal(pointsBloc(avantDepot(etat(I.millesime), I.millesime)), null);
  // config absente (null) ≠ état non fourni (undefined) : absente = rouge
  const r = avantDepot(etat(I.millesime, { imprimes: null }), I.millesime);
  assert.equal(r.feu, 'rouge'); assert.ok(pointsBloc(r)[0].texte.startsWith('statuts des imprimés absents de la config'));
});

test('panne : config illisible : lecture protégée (pas d\'arrêt), point rouge, toutes les feuilles non signables', () => {
  const casse = () => JSON.parse('{ "millesime": 2026, '); // JSON mal formé
  assert.deepEqual(lireProtege(casse), { erreur: 'illisible' });
  const ill = imprimesLus(I.millesime, { imprimes: casse });
  assert.equal(ill.erreur, 'illisible'); assert.match(ill.texte, /^liste des imprimés illisible : statuts non lus/);
  const illM = imprimesLus(I.millesime, { mesures: casse });
  assert.equal(illM.erreur, 'illisible', 'liste du foyer illisible');
  const r = avantDepot(etat(I.millesime, { imprimes: ill }), I.millesime);
  assert.equal(r.feu, 'rouge'); assert.match(pointsBloc(r)[0].texte, /^liste des imprimés illisible : statuts non lus/);
  for (const k of ['perso', 'lmnp', 'is']) {
    const f = feuille(efi[k], I.millesime, ill);
    assert.equal(f.signable, false, k); assert.ok(f.raisons.some((/** @type {string} */ x) => x.startsWith('liste des imprimés illisible : statuts non lus')));
  }
  // l'année d'avant reste inchangée même fichier illisible (le millésime vient du nom du fichier, pas de son contenu)
  assert.deepEqual(imprimesLus(I.millesime - 1, { imprimes: casse }), { avant: true, premier: I.millesime });
  // jumeau : fichier lisible
  assert.ok(!imprimesLus(I.millesime).erreur);
});

test('panne : donnée absente : fichier, statuts_81, liste de parution, millésime ou foyer : « statuts des imprimés absents de la config »', () => {
  const absent = () => { throw Object.assign(new Error('ENOENT: no such file'), { code: 'ENOENT' }); };
  assert.deepEqual(lireProtege(absent), { erreur: 'absente' });
  const m = S.millesime, cle = `millesime${m + 1}`;
  const cas = [
    etatImprimes(m, { erreur: 'absente' }, { v: M }),
    etatImprimes(m, { v: { ...S, statuts_81: undefined } }, { v: M }),
    etatImprimes(m, { v: { ...S, [cle]: undefined } }, { v: M }),
    etatImprimes(m, { v: { ...S, millesime: String(m) } }, { v: M }),
    etatImprimes(m, { v: S }, { v: { ...M, declarations: M.declarations.filter((/** @type {any} */ d) => d.entite !== 'perso') } }),
    etatImprimes(m, { v: S }, { erreur: 'absente' }),
    imprimesLus(m, { imprimes: absent }),
    imprimesLus(m, { liste: () => [] }),
    imprimesLus(m, { liste: () => { throw new Error('dossier illisible'); } }),
  ];
  for (const [i, x] of cas.entries()) {
    assert.equal(x.erreur, 'absente', `cas ${i}`); assert.match(x.texte, /^statuts des imprimés absents de la config/, `cas ${i}`);
    assert.equal(feuille(efi.is, I.millesime, x).signable, false, `cas ${i} : feuille`);
  }
  assert.ok(!etatImprimes(m, { v: S }, { v: M }).erreur, 'jumeau : tout présent');
  assert.equal(feuille(efi.is, I.millesime, null).signable, false, 'imprimes null : bloque');
});
