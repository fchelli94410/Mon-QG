// Lot nuits-directes-2026-1 (28/12/2026, étape 76) : séjours directs déclarés par année et clé de la part privée « calculée » ou « en attente »
// avec chaque papier nommé. Biens, numéros et dates inventés ; les jeux viennent de la vraie fonction jeuNuits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jeuNuits } from '../compta/faits/nuits.js';
import { directsDe, nuitsDirectes } from '../compta/faits/preuve-nuits.js';
import { clesDeLAnnee } from '../compta/preuves/cle-en-attente.js';
import { sejoursDirects } from '../compta/faits/taxe-releves.js';
import { configNuits } from '../api/_compta_faits_nuits.js';
import { configTaxeTva } from '../api/_compta_faits_taxe.js';
import { LISTE } from '../compta/preuves/forme-journaux.js';

const AN = 2026, T0 = new Date('2027-01-20T10:00:00Z');
const lire = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const STATUTS = { OK: 'ok', CANCELLED: 'annulee' };
const p2 = (/** @type {number} */ n) => String(n).padStart(2, '0');
const dit = { arrivee: `${AN}-02-01`, depart: `${AN}-02-05`, raison: 'contrat inventé' };
const BIEN = { id: 'biena', nom: 'Bien A', nuits: { abritel: true, airbnb: ['Studio'], booking: ['700001'], directs: { [AN]: [dit] } } };
const CFG_CLE = { 'bien-a': { bien_nuits: 'biena', motif_fec: 'BIEN A', surface: { prouvee: true, source: 'réponse' }, regle_cle: 'nuits_sur_jours', pieces_annee: 'bureaux' } };
const cfg = (/** @type {any} */ bien = BIEN) => ({ biens: [bien], abritel: { proprietes: { 11: 'Bien A' }, nuits: { statuts: { R: 'ok' } } }, airbnb: { annonces: { biena: 'Studio' }, date_export: '\\((\\d{4}-\\d\\d-\\d\\d)\\)', types: { R: {} }, nuits: { statuts: { ok: 'ok' }, sejour: ['R'] } }, autres: ['contrats'], pieces: { statuts: STATUTS, annonces: { 555: 'biena' }, codes_postaux: { 99999: 'biena' } } });
let no = 0;
const resa = (/** @type {string} */ a, /** @type {string} */ d, /** @type {any} */ o = {}) => [`f:${++no}`, { reference: `R${no}`, champs: { etablissement: '700001', arrivee: a, depart: d, nuits: (Date.parse(d) - Date.parse(a)) / 864e5, statut: 'OK', facture: 'F1', ...o } }];
const MOIS13 = [...Array.from({ length: 12 }, (_, i) => `${AN}-${p2(i + 1)}`), `${AN + 1}-01`];
/** relevés mensuels : une nuit le 10 de chaque mois ; autres[m] = lignes en plus, « null » = absent, texte = illisible, fonction = lignes à la place */
const releves = (/** @type {Record<string, any>} */ autres = {}) => MOIS13.filter((m) => autres[m] !== null).map((m) => {
  const x = autres[m], ill = typeof x === 'string';
  return { source: 'm', sorte: 'mois', plateforme: 'booking', id: `M${m}`, mois: m, doc: `D${m}`, illisible: ill ? x : null, faits: ill ? [] : typeof x === 'function' ? x() : [resa(`${m}-10`, `${m}-11`), ...(x || [])] };
});
const annuel = (/** @type {string} */ plateforme, /** @type {string} */ reference, nuits = 0, sejours = 0) => ({ source: 'a', sorte: 'annuel', plateforme, id: `A${plateforme}`, doc: `A${plateforme}`, illisible: null, faits: [['fa', { reference, champs: { nuits, sejours } }]] });
const ligneAi = (/** @type {string} */ a, /** @type {string} */ d, i = 1) => [`fait:airbnb:y:o${i}:v`, { reference: `H${i}`, date: a, libelle_imprime: 'Studio Fictif', champs: { type: 'R', statut: 'ok', debut: a, fin: d, nuits: 0 } }];
const AI = (/** @type {any[]} */ l = [ligneAi(`${AN}-07-01`, `${AN}-07-03`)], le = `${AN}-12-08`) => ({ jeu: 'k', export: { doc: 'e', nom: `x (${le})`, faits: l } });
const AB = { jeux: ['j'], comparaison: {}, exports: [{ doc: 'ab', modifie: null, faits: [['fait:abritel:z:o1:v', { reference: 'HA1', date: `${AN - 1}-03-10`, champs: { propriete: '11', arrivee: `5 mars ${AN - 1}`, depart: `8 mars ${AN - 1}`, statut: 'R', nuitees: 3, paiement: 9 } }]] }] };
/** @param {any} [o] */
const jeu = ({ mens = releves({ [`${AN}-12`]: null, [`${AN + 1}-01`]: null }), pieces = [], airbnb = AI(), abritel = AB, bien = BIEN } = {}) => /** @type {any} */ (jeuNuits(AN, { abritel: /** @type {any} */ (abritel), airbnb: /** @type {any} */ (airbnb), pieces, ...(mens ? { releves_mois: mens } : {}) }, cfg(bien), T0).jeu[1]);
const cle = (/** @type {any} */ n) => /** @type {any} */ (clesDeLAnnee({ an: AN, nuits: n, biens: CFG_CLE, depuis: 2026 }))[0];

test('ND1 : une année ne garde que sa liste, même vide, et les séjours des autres années qui la touchent', () => {
  const s = (/** @type {string} */ a, /** @type {string} */ d) => ({ arrivee: a, depart: d, raison: 'r' });
  const d = { 2025: [s('2025-08-01', '2025-08-03'), s('2025-12-30', '2026-01-02')], 2026: [s('2026-02-01', '2026-02-05')], 2027: [] };
  assert.deepEqual(directsDe(d, 2025), { 2025: d[2025] }); assert.deepEqual(directsDe(d, 2026), { 2025: [d[2025][1]], 2026: d[2026] }); assert.deepEqual(directsDe(d, 2027), { 2027: [] });
  assert.deepEqual(directsDe({ 2025: [s('2025-12-30', '2026-01-01')] }, 2026), {}, 'départ au 1er janvier exclu'); assert.deepEqual(directsDe(undefined, 2026), {});
  assert.equal(nuitsDirectes(d, 2025, []), 4); assert.equal(nuitsDirectes(d, 2026, []), 5, 'la nuit du 1er janvier comptée en 2026'); assert.equal(nuitsDirectes(d, 2027, []), 0);
  assert.equal(nuitsDirectes({ 2025: d[2025] }, 2026, []), null, 'un séjour rangé ailleurs ne déclare pas l\'année');
});

test('ND2 : vrais réglages : 2025 comme avant la déclaration 2026, octet pour octet ; sans année rien n\'est filtré', () => {
  const lmnp = lire('config/lmnp.json'), avant = JSON.parse(JSON.stringify(lmnp));
  for (const b of avant.biens) if (b.nuits && b.nuits.directs) for (const a of Object.keys(b.nuits.directs)) if (a !== '2025') delete b.nuits.directs[a];
  assert.equal(JSON.stringify(configNuits(lmnp, undefined, 2025)), JSON.stringify(configNuits(avant)));
  assert.equal(JSON.stringify(configTaxeTva(lmnp, undefined, undefined, undefined, 2025)), JSON.stringify(configTaxeTva(avant, undefined, undefined, undefined, 2025)));
  assert.deepEqual(configNuits(lmnp).biens.map((/** @type {any} */ b) => b.nuits.directs), lmnp.biens.filter((/** @type {any} */ b) => b.nuits).map((/** @type {any} */ b) => b.nuits.directs));
  const sm = lmnp.biens.find((/** @type {any} */ b) => b.id === 'saintmaurice'), l = sm.nuits.directs['2026'];
  assert.equal(nuitsDirectes(sm.nuits.directs, 2026, []), 41, '34, 6 et 1 nuits'); assert.equal(nuitsDirectes(sm.nuits.directs, 2025, []), 2);
  assert.ok(l.every((/** @type {any} */ s) => s.raison) && /logement à prouver/.test(l[2].raison) && /dans aucun contrat/.test(l[1].raison));
  for (const b of lmnp.biens.filter((/** @type {any} */ x) => x.nuits && x.id !== 'saintmaurice')) assert.equal(nuitsDirectes(b.nuits.directs, 2026, []), null, `${b.id} : contrats toujours à fournir`);
  // taxe de séjour : les séjours de l'année seulement, toujours à prouver
  const taxe = (/** @type {number} */ an) => sejoursDirects(configTaxeTva(lmnp, undefined, undefined, undefined, an).biens.find((/** @type {any} */ b) => b.id === 'saintmaurice'), { an, aProuver706: () => {} });
  assert.equal(taxe(2025).reservations, 1); assert.equal(taxe(2026).reservations, 3); assert.equal(taxe(2026).statut, 'a-prouver');
});

test('ND3 : il ne manque que des papiers : « en-attente », clé nulle, chaque papier nommé une fois', () => {
  const n = jeu(), r = cle(n);
  assert.equal(r.etat, 'en-attente', JSON.stringify(r.doutes)); assert.equal(r.cle, null); assert.equal(r.cle_max, null); assert.deepEqual(r.doutes, []);
  assert.deepEqual(r.papiers, [`relevé fiscal annuel Abritel ${AN} (jours loués), avec la ligne du bien, ou sans ligne si rien n'y a été loué`, `relevé fiscal annuel Airbnb ${AN} (jours loués), avec la ligne du bien`, `relevé fiscal annuel Booking ${AN} (jours loués), avec la ligne du bien`,
    `relevé Booking des réservations de décembre ${AN}`, `relevé Booking des réservations de janvier ${AN + 1}`, `export Airbnb « Montant payé » fait après le 31/12/${AN}`]);
  assert.deepEqual(r.nuits, { louees: 13, a_prouver: 4 }); assert.ok(r.raisons.includes('pieces-louees-a-l-annee')); assert.ok(!r.limites.some((/** @type {string} */ x) => /cheval/.test(x)));
  // aucun export demandé plusieurs fois : la date la plus tardive
  assert.equal(cle(jeu({ airbnb: AI(undefined, `${AN}-10-15`) })).papiers.filter((/** @type {string} */ x) => /export Airbnb/.test(x)).length, 1);
});

test('ND4 : Booking : mois lu sans ligne du bien = le seul relevé annuel ; relevé annuel reçu, mois attendus découpés', () => {
  const autre = (/** @type {string} */ m) => () => [resa(`${m}-10`, `${m}-11`, { etablissement: '700009' })];
  const c = cfg(); c.biens.push({ id: 'bienb', nom: 'Bien B', nuits: { booking: ['700009'], directs: { [AN]: [] } } });
  const n = /** @type {any} */ (jeuNuits(AN, { abritel: /** @type {any} */ (AB), airbnb: /** @type {any} */ (AI()), pieces: [], releves_mois: releves({ [`${AN}-08`]: autre(`${AN}-08`), [`${AN + 1}-01`]: null }) }, c, T0).jeu[1]);
  assert.match(n.biens[0].aFournir.join('|'), /aucune ligne de ce bien/);
  const r = cle(n); assert.equal(r.etat, 'en-attente', JSON.stringify(r.doutes)); assert.equal(r.papiers.filter((/** @type {string} */ x) => /Booking/.test(x)).length, 2);
  const e = cle(jeu({ pieces: [annuel('booking', '700001', 13, 13)] }));
  assert.equal(e.etat, 'a-prouver', 'relevé annuel reçu, réservations incomplètes : dit'); assert.ok(e.doutes.some((/** @type {string} */ x) => /aucune pièce lue en entier/.test(x)));
});

test('ND5 : un papier déjà reçu n\'est jamais redemandé : annuel sans ligne du bien, mois illisible, pas facturé ou vide', () => {
  for (const [p, ref] of [['abritel', '11111'], ['airbnb', '999'], ['booking', '700009']]) {
    const r = cle(jeu({ pieces: [annuel(p, ref)] })); assert.equal(r.etat, 'a-prouver', p); assert.ok(r.doutes.some((/** @type {string} */ x) => /reçu : aucune ligne lue/.test(x)), p);
    assert.ok(!r.papiers.some((/** @type {string} */ x) => new RegExp(`annuel ${p}`, 'i').test(x)), p);
  }
  const m = `${AN}-06`, pasFacture = () => [resa(`${m}-10`, `${m}-11`, { facture: '' })];
  for (const [quoi, x] of /** @type {[string, any][]} */ ([['illisible', 'coupé'], ['non-facture', pasFacture], ['vide', () => []]])) for (const pieces of [[], [annuel('booking', '700009')]]) {
    const r = cle(jeu({ mens: releves({ [m]: x, [`${AN + 1}-01`]: null }), pieces })); assert.equal(r.etat, 'a-prouver', quoi); assert.ok(r.doutes.length, quoi);
    assert.ok(!r.papiers.some((/** @type {string} */ t) => /juin/.test(t)), `${quoi} : juin déjà reçu`);
  }
});

test('ND6 : réservation douteuse, nuit louée deux fois, dates impossibles : « a-prouver », jamais « en-attente »', () => {
  const sans = { [`${AN}-12`]: null, [`${AN + 1}-01`]: null }, m = `${AN}-05`;
  for (const [quoi, l] of /** @type {[string, any[]][]} */ ([['statut inconnu', [resa(`${m}-20`, `${m}-22`, { statut: 'PEUT-ÊTRE' })]], ['nuits différentes', [resa(`${m}-20`, `${m}-22`, { nuits: 5 })]], ['deux fois', [resa(`${m}-10`, `${m}-12`)]]])) {
    const n = jeu({ mens: releves({ ...sans, [m]: l }) }), r = cle(n); assert.equal(r.etat, 'a-prouver', quoi); assert.equal(r.cle, null); assert.ok(r.doutes.some((/** @type {string} */ x) => /à vérifier/.test(x)), quoi);
  }
  const imp = cle(jeu({ airbnb: AI([ligneAi(`${AN}-07-03`, `${AN}-07-03`)]) })); assert.equal(imp.etat, 'a-prouver');
});

test('ND7 : jeu absent, bien absent, jeu d\'avant la déclaration, plateforme sans export : « a-prouver » ; avant « depuis » : rien', () => {
  for (const n of [null, {}, { biens: [] }]) { const r = cle(n); assert.equal(r.etat, 'a-prouver'); assert.deepEqual(r.raisons.filter((/** @type {string} */ x) => x !== 'pieces-louees-a-l-annee'), ['nuits-non-rangees']); }
  const ancien = cle(jeu({ bien: { ...BIEN, nuits: { ...BIEN.nuits, directs: /** @type {any} */ ({ 2025: [] }) } } })); assert.equal(ancien.etat, 'a-prouver'); assert.ok(ancien.doutes.some((/** @type {string} */ x) => /pas déclarés/.test(x))); assert.equal(ancien.nuits.a_prouver, null);
  assert.equal(cle(jeu({ airbnb: null })).etat, 'a-prouver'); assert.equal(cle(jeu({ abritel: null })).etat, 'a-prouver');
  const n = jeu(); n.biens[0].mois = undefined; assert.equal(cle(n).etat, 'a-prouver');
  assert.equal(clesDeLAnnee({ an: 2025, nuits: jeu(), biens: CFG_CLE, depuis: 2026 }), null); assert.equal(clesDeLAnnee({ an: 2025, nuits: null }), null);
});

test('ND8 : séjour à cheval : limite dite ; son relevé annuel arrivé, « a-prouver », jamais une attente sans fin', () => {
  const airbnb = AI([ligneAi(`${AN}-07-01`, `${AN}-07-03`), ligneAi(`${AN}-12-15`, `${AN + 1}-02-02`, 2)]), a = cle(jeu({ airbnb }));
  assert.equal(a.etat, 'en-attente', JSON.stringify(a.doutes)); assert.ok(a.limites.some((/** @type {string} */ x) => /cheval sur deux années \(Airbnb\)/.test(x)));
  const b = cle(jeu({ airbnb, pieces: [annuel('airbnb', '555', 19, 2)] })); assert.equal(b.etat, 'a-prouver'); assert.ok(b.doutes.some((/** @type {string} */ x) => /à cheval/.test(x)));
});

test('ND9 : tous les papiers arrivés : clé basse et clé haute calculées, nuits directes dans la haute seulement', () => {
  const bien = { ...BIEN, nuits: { airbnb: BIEN.nuits.airbnb, booking: BIEN.nuits.booking, directs: BIEN.nuits.directs } };
  const r = cle(jeu({ bien, mens: releves(), abritel: null, pieces: [annuel('airbnb', '555', 2, 1), annuel('booking', '700001', 12, 12)] }));
  assert.equal(r.etat, 'calculee', JSON.stringify(r)); assert.deepEqual(r.cle, { num: 14, den: 365, nuits: 14, jours: 365 }); assert.deepEqual(r.cle_max, { num: 18, den: 365, nuits: 18, jours: 365 });
  assert.deepEqual(r.papiers, []); assert.deepEqual(r.raisons, ['nuits-a-prouver', 'pieces-louees-a-l-annee']); assert.ok(r.limites.some((/** @type {string} */ x) => /statut du loueur/.test(x)));
});

test('ND10 : Abritel : 2025 garde son texte ; dès 2026 le relevé fiscal annuel est le papier demandé', () => {
  const avant = jeu({ mens: undefined, abritel: AB }), sans = /** @type {any} */ (jeuNuits(AN, { abritel: /** @type {any} */ (AB), airbnb: null, pieces: [] }, cfg(), T0).jeu[1]);
  assert.ok(sans.biens[0].aFournir.some((/** @type {string} */ x) => /totaux égaux au FEC/.test(x))); assert.ok(!avant.biens[0].aFournir.some((/** @type {string} */ x) => /FEC/.test(x)));
});

test('ND11 : chaque champ rangé est connu de config/forme-journaux.json ; ni montant ni nom', () => {
  const forme = LISTE.journaux.lmnp;
  const voir = (/** @type {any} */ v, /** @type {string} */ c) => { assert.ok(forme.donnees.includes(c), c); if (Array.isArray(v)) v.forEach((y) => voir(y, `${c}[]`)); else if (v && typeof v === 'object') for (const k of Object.keys(v)) voir(v[k], `${c}.${k}`); };
  voir([cle(jeu()), cle(null)], '.part_privee.cles');
  voir([{ cle: { num: 1, den: 2, nuits: 1, jours: 2 }, cle_max: { num: 1, den: 2, nuits: 1, jours: 2 } }], '.part_privee.cles');
});
