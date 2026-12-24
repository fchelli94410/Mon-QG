// Lot ouverture-lue-1 (étape 66a) : lecteur unique des ouvertures rangées. Un test au moins par cas et par panne de
// docs/lancements/LOT-ouverture-lue-1.json. Base en mémoire ; sociétés, tiers et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ARRETS_LECTURE, cleOuverture, empreinteOuverture, lireOuverture } from '../compta/preuves/ouverture-lue.js';
import { VERSION_OUVERTURE_SUIVANTE } from '../compta/preuves/ouverture-suivante.js';
import { VERSION_OUVERTURE_ENTITE } from '../compta/preuves/ouverture-entite.js';
import { CLE_OUVERTURE, rangerOuvertureLmnp } from '../api/_compta_ouverture_lmnp.js';
import { CLE_OUVERTURE_ENTITE, rangerOuvertureEntite } from '../api/_compta_ouverture_entite.js';
import { construireJournal } from '../compta/faits/journal.js';
import { creerFaits, stockageMemoire, cleFait, cleDoc, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';

const AN = 2032, JOUR = `${AN}-01-01`;
const L = (compte, solde, tiers = null, plus = {}) => ({ compte, tiers, debit: Math.max(solde, 0), credit: Math.max(-solde, 0), date: JOUR, ...plus });
const LMNP = () => [L('101000', -200060), L('108000', 40000), L('129000', 130040), L('164100', -400000), L('213100', 480020), L('408100', -50000)];
const SOC = () => [L('101300', -90000), L('401000', -20000, 'FTRUC'), L('411000', 30000, 'CMACHIN'), L('503000', 70000), L('512200', 30000), L('120000', -20000, null, { resultat_exercice: true })];
const signer = (v) => ({ ...v, calcul: empreinteOuverture(v) });
const total = (l, k) => l.reduce((s, x) => s + (x ? x[k] : 0), 0);
/** clé rangée, empreinte juste ; o : ouverture, h : haut de la clé */
function cle(entite, o = {}, h = {}) {
  const lmnp = entite === 'LMNP', lignes = o.lignes || (lmnp ? LMNP() : SOC());
  return signer({ an: AN, exercice_clos: AN - 1, maj: 'x', ...(lmnp ? {} : { entite }), sources: { versions: ['v'] },
    ouverture: { version: lmnp ? VERSION_OUVERTURE_SUIVANTE : VERSION_OUVERTURE_ENTITE, exercice_clos: AN - 1, date: JOUR, statut: lmnp ? 'egal-depose' : 'repris-egal', raisons: [], dits: [], lignes,
      total_debit: total(lignes, 'debit'), total_credit: total(lignes, 'credit'), compteurs: { lignes: lignes.length }, ...o }, ...h });
}
const REGLAGES = { premiereAnnee: AN, tiers: { ZORGLUB: {}, BULGROZ: {} }, journaux: { ZORGLUB: { reprise: { 503000: '512200' } }, BULGROZ: {} } };
/** lit une valeur rangée ; compte les lectures */
const lire = async (entite, valeur, o = {}) => { const vus = []; const r = await lireOuverture({ an: AN, entite, lire: async (c) => { vus.push(c); return valeur; }, reglages: REGLAGES, ...o }); return { ...r, vus }; };
const arret = async (code, entite, valeur, o) => { const r = await lire(entite, valeur, o); assert.equal(r.erreur, code); assert.equal('lignes' in r, false); assert.equal('source' in r, false); assert.ok(ARRETS_LECTURE.includes(code)); return r; };
const vers = (l, table = {}) => l.map((x) => ({ compte: table[x.compte] || x.compte, aux: x.tiers, debit: x.debit, credit: x.credit }));
const garde = (l) => l.map(({ compte, aux, debit, credit }) => ({ compte, aux, debit, credit }));

test('location meublée, égale au bilan déposé : toutes les lignes au centime, sans banque, jamais « prouve »', async () => {
  const v = cle('LMNP'), r = await lire('LMNP', v);
  assert.deepEqual(r.vus, [`base-ouverture:${AN}`]); assert.equal(r.source, 'cle'); assert.equal(r.cle, r.vus[0]); assert.equal(r.calcul, v.calcul); assert.equal(r.statut, 'egal-depose');
  assert.deepEqual(garde(r.lignes), vers(LMNP()));
  assert.ok(r.lignes.every((l) => l.statut === 'a-prouver' && l.auxLib === null && l.raison === `repris du bilan déposé de ${AN - 1}`));
});

test('location meublée « a-prouver » : la raison porte les codes de la clé, jamais « déposé »', async () => {
  const r = await lire('LMNP', cle('LMNP', { statut: 'a-prouver', raisons: ['depot-non-prouve', 'case-illisible'] }));
  assert.ok(r.lignes.every((l) => /depot-non-prouve, case-illisible/.test(l.raison) && !/déposé/.test(l.raison) && l.statut === 'a-prouver')); assert.deepEqual(r.raisons, ['depot-non-prouve', 'case-illisible']);
});

test('table « reprise » : comptes traduits, deux lignes du même compte gardées, montants et tiers inchangés', async () => {
  const r = await lire('ZORGLUB', cle('ZORGLUB'));
  assert.deepEqual(r.vus, [`base-ouverture-zorglub:${AN}`]); assert.deepEqual(garde(r.lignes), vers(SOC(), { 503000: '512200' }));
  assert.equal(r.lignes.filter((l) => l.compte === '512200').length, 2);
  assert.deepEqual(garde((await lire('BULGROZ', cle('BULGROZ'))).lignes), vers(SOC())); // société sans table : normal
});

test('sociétés : « repris-egal », « repris-incomplet », « non-controle » toujours à prouver, chacune sa raison', async () => {
  const textes = [];
  for (const [statut, mot] of [['repris-egal', /dépôt du bilan non prouvé/], ['repris-incomplet', /incomplète \(cases-illisibles\)/], ['non-controle', /aucune comparaison/]]) {
    const r = await lire('ZORGLUB', cle('ZORGLUB', { statut, raisons: statut === 'repris-incomplet' ? ['cases-illisibles'] : [] }));
    assert.ok(r.lignes.every((l) => l.statut === 'a-prouver' && mot.test(l.raison)), statut); textes.push(r.lignes[0].raison);
  }
  assert.equal(new Set(textes).size, 3); assert.doesNotMatch(JSON.stringify(textes), /prouve"|bilan déposé/);
});

test('avant la première année : source « fec », la base n\'est pas lue même si une ouverture existe', async () => {
  const r = await lire('LMNP', cle('LMNP'), { an: AN - 1 }); assert.deepEqual(r, { source: 'fec', vus: [] });
});

test('réglages réels : 2026 première année, LMNP et sociétés de la config, table de Chelsy', async () => {
  const lireReel = (an, entite) => lireOuverture({ an, entite, lire: async () => null });
  for (const e of ['LMNP', 'FCI', 'CHELSY']) { assert.deepEqual(await lireReel(2025, e), { source: 'fec' }); assert.equal((await lireReel(2026, e)).erreur, 'ouverture-absente'); }
  const l = [L('503000', 100), L('518000', 50), L('101000', -150)].map((x) => ({ ...x, date: '2026-01-01' })), v = cle('CHELSY', { lignes: l, date: '2026-01-01', exercice_clos: 2025 }, { an: 2026, exercice_clos: 2025 });
  const r = await lireOuverture({ an: 2026, entite: 'CHELSY', lire: async () => v }); assert.deepEqual(r.lignes.map((x) => x.compte), ['512200', '518800', '101000']);
});

test('absente : arrêt, jamais un retour au FEC ; lecture ratée : autre code, aucune exception', async () => {
  await arret('ouverture-absente', 'LMNP', null); await arret('ouverture-absente', 'ZORGLUB', undefined);
  for (const panne of [async () => { throw new Error('saturé'); }, () => { throw new Error('coupé'); }, undefined]) assert.deepEqual(await lireOuverture({ an: AN, entite: 'LMNP', lire: panne, reglages: REGLAGES }), { erreur: 'lecture-ratee' });
});

test('année, réglage, société : arrêt, jamais « fec » par défaut, base pas lue', async () => {
  for (const an of [NaN, null, undefined, '2032', 2032.5, 1999, 2101]) assert.deepEqual((await arret('annee-illisible', 'LMNP', cle('LMNP'), { an })).vus, []);
  for (const premiereAnnee of [undefined, null, '2032', NaN]) await arret('reglage-illisible', 'LMNP', cle('LMNP'), { reglages: { ...REGLAGES, premiereAnnee } });
  for (const e of ['TRUC', '', null, 'constructor', 'zorglub']) assert.deepEqual((await arret('societe-inconnue', e, cle('ZORGLUB'))).vus, []);
  for (const j of [undefined, null, { reprise: null }, { reprise: [] }, { reprise: 'x' }, { reprise: { 503000: '51' } }, { reprise: { 503000: '612200' } }, { reprise: { 503000: 512200 } }]) await arret('reglage-illisible', 'ZORGLUB', cle('ZORGLUB'), { reglages: { ...REGLAGES, journaux: { ZORGLUB: j } } });
});

test('retouchée à la main : toute valeur changée sans refaire l\'empreinte', async () => {
  for (const [e, f] of [['LMNP', (v) => { v.ouverture.lignes[0].credit += 100; v.ouverture.lignes[1].debit += 100; }], ['LMNP', (v) => { v.ouverture.statut = 'a-prouver'; }], ['LMNP', (v) => { v.sources = {}; }], ['LMNP', (v) => { delete v.calcul; }],
    ['ZORGLUB', (v) => { v.ouverture.lignes[0].compte = '101000'; }], ['ZORGLUB', (v) => { v.an = AN + 1; }], ['ZORGLUB', (v) => { v.exercice_clos = AN; }], ['ZORGLUB', (v) => { v.entite = 'BULGROZ'; }]]) {
    const v = structuredClone(cle(e)); f(v); await arret('ouverture-retouchee', e, v);
  }
});

test('autre année : location meublée (année hors de l\'empreinte) et société (clé bien signée, mal rangée)', async () => {
  for (const h of [{ an: AN - 1 }, { exercice_clos: AN }, { an: null }]) for (const e of ['LMNP', 'ZORGLUB']) await arret('ouverture-autre-annee', e, cle(e, {}, h));
  for (const o of [{ date: `${AN + 1}-01-01` }, { exercice_clos: AN }]) for (const e of ['LMNP', 'ZORGLUB']) await arret('ouverture-autre-annee', e, cle(e, o));
});

test('autre société : rangée sous la mauvaise clé, ou écrite par l\'autre programme', async () => {
  await arret('ouverture-autre-societe', 'ZORGLUB', cle('BULGROZ')); await arret('ouverture-autre-societe', 'LMNP', cle('ZORGLUB'));
  await arret('ouverture-autre-societe', 'ZORGLUB', cle('LMNP')); await arret('ouverture-autre-societe', 'LMNP', cle('LMNP', { version: VERSION_OUVERTURE_ENTITE }));
  await arret('ouverture-autre-societe', 'ZORGLUB', cle('ZORGLUB', { version: VERSION_OUVERTURE_SUIVANTE }));
});

test('statut « ecart » : aucune ligne ; statut inconnu ou de l\'autre programme : illisible', async () => {
  for (const e of ['LMNP', 'ZORGLUB']) { await arret('ouverture-ecart', e, cle(e, { statut: 'ecart' })); for (const statut of ['prouve', '', null, 'constructor', e === 'LMNP' ? 'repris-egal' : 'egal-depose']) await arret('ouverture-illisible', e, cle(e, { statut })); }
});

test('rangée en erreur par son programme : cause d\'origine rendue', async () => {
  for (const e of ['LMNP', 'ZORGLUB']) {
    const v = cle(e); delete v.ouverture; const r = await arret('ouverture-en-erreur', e, signer({ ...v, erreur: 'fec-illisible' })); assert.equal(r.cause, 'fec-illisible');
    await arret('ouverture-illisible', e, cle(e, {}, { erreur: 'fec-illisible' })); await arret('ouverture-illisible', e, signer(v)); // les deux, ou aucun des deux
  }
});

test('illisible : jamais une ouverture partielle', async () => {
  for (const v of ['', 'x', 0, 1, false, true, [], {}]) await arret('ouverture-illisible', 'LMNP', v);
  const mauvaises = { compte: ['613000', '706000', '801000', '40', 'FTRUC', 101000, null], debit: [1.5, -1, '10', null, NaN], date: [`${AN}-01-02`, null], tiers: [3, {}] };
  for (const [k, vs] of Object.entries(mauvaises)) for (const x of vs) { const l = SOC(); l[2][k] = x; await arret('ouverture-illisible', 'ZORGLUB', cle('ZORGLUB', { lignes: l })); }
  for (const f of [(l) => { l.push(L('512000', 0)); }, (l) => { l[0].debit = 500; l[0].credit += 500; }, (l) => { l.push(null); }, (l) => { l.length = 0; }]) { const l = SOC(), t = SOC(); f(l); await arret('ouverture-illisible', 'ZORGLUB', cle('ZORGLUB', { lignes: l, total_debit: total(t, 'debit'), total_credit: total(t, 'credit') })); }
  for (const o of [{ lignes: null }, { lignes: {} }, { compteurs: { lignes: 5 } }, { compteurs: null }, { raisons: null }, { dits: 'x' }]) await arret('ouverture-illisible', 'ZORGLUB', signer({ ...cle('ZORGLUB'), ouverture: { ...cle('ZORGLUB').ouverture, ...o } }));
});

test('déséquilibrée, ou totaux différents des lignes', async () => {
  const l = SOC(); l[0].credit += 1; await arret('ouverture-desequilibree', 'ZORGLUB', cle('ZORGLUB', { lignes: l }));
  await arret('ouverture-desequilibree', 'ZORGLUB', cle('ZORGLUB', { total_debit: 1 })); await arret('ouverture-desequilibree', 'LMNP', cle('LMNP', { total_credit: undefined }));
});

test('recalculée : le lecteur suit la nouvelle ouverture et sa nouvelle empreinte', async () => {
  const a = await lire('ZORGLUB', cle('ZORGLUB')), l = SOC(); l[0].credit += 700; l[4].debit += 700; const b = await lire('ZORGLUB', cle('ZORGLUB', { lignes: l }));
  assert.notEqual(a.calcul, b.calcul); assert.equal(b.lignes[4].debit, a.lignes[4].debit + 700);
});

test('résultat et ancien résultat au même compte : deux lignes ; raisons, dits et ligne du résultat rendus', async () => {
  const l = [...SOC(), L('120000', -5000), L('512000', 5000)], r = await lire('ZORGLUB', cle('ZORGLUB', { lignes: l, dits: ['resultat-anterieur-non-affecte', 'fec-range'] }));
  assert.deepEqual(r.lignes.filter((x) => x.compte === '120000').map((x) => [x.credit, !!x.resultat_exercice]), [[20000, true], [5000, false]]);
  assert.deepEqual(r.dits, ['resultat-anterieur-non-affecte', 'fec-range']); assert.deepEqual(r.raisons, []);
});

test('moteur du journal : une seule écriture d\'à-nouveaux, tiers gardés, rien de prouvé ; la valeur lue n\'est pas modifiée', async () => {
  const v = cle('ZORGLUB'), avant = JSON.stringify(v), { lignes } = await lire('ZORGLUB', v); assert.equal(JSON.stringify(v), avant);
  const j = construireJournal({ an: AN, cfg: { ouverture: { code: 'AN' } }, ouvertures: lignes }), an = j.ecritures.filter((e) => e.origine === 'ouverture');
  assert.equal(an.length, 1); assert.deepEqual(j.controles.refusees, []); assert.deepEqual(an[0].lignes.map((l) => l.aux).filter(Boolean), ['FTRUC', 'CMACHIN']); assert.equal(an[0].lignes.length, SOC().length);
  assert.ok(an[0].lignes.every((l) => l.statut === 'a-prouver' && l.raison));
});

test('vrais programmes d\'écriture : même clé, même empreinte, statuts tous connus', async () => {
  assert.equal(cleOuverture('LMNP', AN), CLE_OUVERTURE(AN - 1)); assert.equal(cleOuverture('ZORGLUB', AN), CLE_OUVERTURE_ENTITE('ZORGLUB', AN - 1));
  const porte = async () => {}, maintenant = () => `${AN}-05-05T00:00:00.000Z`, an = AN - 1;
  // location meublée : FEC inventé, sans plaquette, donc « a-prouver »
  const F = (c, m) => ({ journal_fec: 'AN', date: `${an}-01-01`, compte_fec: c, reference: null, libelle_imprime: 'ZORGLUB', champs: { ecriture_num: '1', piece_date: null, debit: Math.max(m, 0), credit: Math.max(-m, 0) } });
  const depot = depotMemoire(), faits = creerFaits(stockageMemoire()), l = [F('101000', -900), F('213100', 1200), F('706000', -300)], sha = 'a'.repeat(64), doc = cleDoc(sha, 'fec-1');
  let fin = 0; const poser = async (mot, v) => { const c = cleJeu(mot, an, v); await faits.ajouter([[c, v], [cleFin(mot, an, new Date(Date.UTC(2026, 0, 1) + (fin += 1) * 6e4)), { jeu: c }]]); };
  const fec = (lignes) => ({ regle: 'r', version_code: 'fec-1', doc, fichier: { id: 'x', modifie: null }, lignes, totaux: {}, docs_sans_fait: 0 });
  await faits.ajouter([[doc, { nom: 'fec.txt', sources: ['x'], modifie: null, pages: null, origine: 'tableur', version_code: 'fec-1', texte_sha: sha }], ...l.map((x, i) => [cleFait({ type: 'fec', sha, position: 10 + i, version: 'fec-1' }), { ...x, texte_sha: sha }])]);
  await poser('fec', fec(3));
  assert.equal((await rangerOuvertureLmnp(an, {}, { depot, faits, porte, maintenant })).statut, 'a-prouver');
  const r = await lireOuverture({ an: AN, entite: 'LMNP', lire: depot.etatLire, reglages: REGLAGES }); assert.deepEqual(garde(r.lignes), [['101000', -900], ['120000', -300], ['213100', 1200]].map(([c, m]) => ({ compte: c, aux: null, debit: Math.max(m, 0), credit: Math.max(-m, 0) })));
  // FEC devenu illisible (nombre de lignes faux) : l'erreur rangée est rendue
  await poser('fec', fec(99)); await rangerOuvertureLmnp(an, {}, { depot, faits, porte, maintenant });
  assert.deepEqual(await lireOuverture({ an: AN, entite: 'LMNP', lire: depot.etatLire, reglages: REGLAGES }), { erreur: 'ouverture-en-erreur', cause: 'fec-illisible' });
  // société : grand livre inventé, sans plaquette, donc « non-controle »
  const T = (s) => ({ debit: Math.max(s, 0), credit: Math.max(-s, 0), solde: s });
  await poser('gl-zorglub', { docs: ['doc:a:v'], a_prouver: [], totaux: { 101300: T(-900), 512000: T(1100), 40: T(-200), FTRUC: T(-200) }, ecritures: { egaux: [] } });
  const e = await rangerOuvertureEntite(an, 'ZORGLUB', { depot, faits, porte, maintenant, tiers: { ZORGLUB: { F: '40' } }, correspondance: { 401000: '40' }, reglesLiasse: JSON.parse(readFileSync('config/liasse_is.json', 'utf8')) }); assert.equal(e.statut, 'non-controle', JSON.stringify(e));
  const s = await lireOuverture({ an: AN, entite: 'ZORGLUB', lire: depot.etatLire, reglages: REGLAGES }); assert.deepEqual(s.lignes.map((x) => [x.compte, x.aux]), [['101300', null], ['401000', 'FTRUC'], ['512000', null]]);
  // chaque statut écrit par les deux programmes a son traitement ici
  const src = (f) => /statut: ([^,]*'(?:egal-depose|repris-egal)')/.exec(readFileSync(`compta/preuves/${f}.js`, 'utf8'))[1].match(/'[a-z-]+'/g).map((x) => x.slice(1, -1)).filter((x) => x.includes('-') || x === 'ecart');
  for (const [entite, f] of [['LMNP', 'ouverture-suivante'], ['ZORGLUB', 'ouverture-entite']]) { const ss = src(f); assert.ok(ss.length >= 3, ss.join()); for (const statut of ss) assert.notEqual((await lire(entite, cle(entite, { statut }))).erreur, 'ouverture-illisible', statut); }
});
