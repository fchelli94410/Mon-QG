// Lot provisoire-depuis-base-2 (24/12/2026, docs/lancements/LOT-provisoire-depuis-base-2.json) : exercice en cours par le passage « depuis la base »,
// journal provisoire seulement. Données INVENTÉES ; réglages du dépôt. Les routes de l'appli et le passage d'un exercice à juger : tests/societes-base.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { cleFin, cleJeu, creerFaits, stockageMemoire } from '../api/_faits.js';
import { demanderJournal, demanderJournalProvisoire } from '../api/_compta_journal_entite.js';
import { comptesDe } from '../api/_compta_journal.js';
import { configReleves } from '../api/_compta_faits_releves.js';
import { controlerProvisoire } from '../api/_compta_societe_base.js';
import { VERSION_BANQUE_ENTITE } from '../compta/faits/banque-entite.js';
import { REGLES_JEU_RELEVES, VERSION_RELEVES } from '../compta/faits/releves.js';
import { aJuger } from '../compta/preuves/annee-en-cours.js';
import { VERSION_OUVERTURE_ENTITE } from '../compta/preuves/ouverture-entite.js';
import { empreinteOuverture } from '../compta/preuves/ouverture-lue.js';
import { journalProvisoire, phraseReleves } from '../compta/preuves/pieces-entite.mjs';
import { passageSociete, phraseDeFin, refusDeLancer } from '../compta/preuves/societe-base.mjs';

const AN = 2030, E = 'CHELSY', CODE = 'c'.repeat(64);
const REL = { comptes: 3, sansReleve: 1, jourNonLu: 0, relevesSansJour: 0, coupes: 1, premier: '2029-12-31', dernier: '2030-11-30', repris: false, ancienClassement: false };
const BON = { releves: REL, ok: true, provisoire: true, classees: false, ecritures: 2, extournes: 1, papiers: 0, lignesBanque: 0, lignesAttendues: 0, equilibre: true, refusees: 0, ouverts486: 3, aProuver: 4, controlesOk: true };
/** passage en cours d'exercice : réponses servies une à une, la dernière répétée */
const passer = async (/** @type {any[]} */ ...reponses) => {
  /** @type {string[]} */ const ops = [], t = []; /** @type {number[]} */ const attentes = []; /** @type {any[]} */ const corps = [];
  const appel = async (/** @type {string} */ q, /** @type {any} */ c) => { ops.push(q); corps.push(c); const x = reponses.length > 1 ? reponses.shift() : reponses[0]; if (x instanceof Error) throw x; return x; };
  const n = await passageSociete(AN, E, { appel, dire: (x) => t.push(x), attendre: async (ms) => attentes.push(ms), code: CODE, juger: false });
  return { n, ops, corps, attentes, t, texte: t.join('\n') };
};

const IDS = comptesDe(E).map((c) => c.id), rv = (/** @type {any} */ au) => ({ doc: 'd', du: null, au, nouveau: 0 });
/** compte n° i du jeu des relevés @param {number} i @param {any} [plus] */
const compte = (i, plus = {}) => ({ compte: IDS[i], releves: [rv('2026-10-31'), rv('2026-11-30')], chaine: true, debut_couvert: true, ...plus });
/** @param {number} an @param {any[]} comptes @param {any} [plus] @returns {[string, any][]} */
const jeuReleves = (an, comptes, plus = {}) => { const v = { version_code: VERSION_RELEVES, regles_jeu: REGLES_JEU_RELEVES, config: configReleves(comptesDe(E)), docs: [], manquants: [], comptes, a_prouver: [], complet: false, ...plus }, cle = cleJeu('releves-chelsy', an, v); return [[cle, v], [cleFin('releves-chelsy', an, new Date('2026-12-01T00:00:00Z')), { jeu: cle }]]; };

test('contrôles de l\'appli : sauvegarde, relevés absents, d\'une autre version, aux comptes changés, classement tiré d\'autres relevés : refus dans l\'ordre ; incomplets : acceptés', async () => {
  const porte = async () => ({ ok: true }), vieille = async () => { throw new Error('trop vieille'); };
  const [[cle, valeur]] = jeuReleves(2026, [compte(0), compte(1), compte(2)]), rel = { cle, valeur };
  const code = async (/** @type {any} */ releves, /** @type {any} */ classement = null, p = porte) => (await controlerProvisoire(2026, E, { releves, classement }, { porte: p })).code;
  const autres = { cle: 'jeu:x', valeur: { releves: 'jeu:autre', version_code: VERSION_BANQUE_ENTITE } };
  assert.equal(await code(null, autres, vieille), 'sauvegarde-ancienne'); assert.equal(await code(null, autres), 'jeu-absent');
  assert.equal(await code({ cle, valeur: { ...valeur, version_code: 'vieux', regles_jeu: 'x' } }, autres), 'jeu-perime');
  assert.equal(await code({ cle, valeur: { ...valeur, regles_jeu: 'x' } }, autres), 'comptes-changes');
  assert.equal(await code({ cle, valeur: { ...valeur, config: { comptes: valeur.config.comptes.slice(1) } } }), 'comptes-changes');
  assert.equal(await code({ cle, valeur: { ...valeur, config: { comptes: valeur.config.comptes.map((/** @type {any} */ c) => Object.fromEntries(Object.entries(c).reverse())) } } }), undefined, 'ordre des clés sans effet');
  assert.equal(await code(rel, autres), 'classement-perime');
  const lu = async (/** @type {any} */ v, /** @type {any} */ cl = null) => (await controlerProvisoire(2026, E, { releves: { cle, valeur: { ...valeur, ...v } }, classement: cl }, { porte })).releves;
  assert.deepEqual(await lu({}), { comptes: 3, sansReleve: 0, jourNonLu: 0, relevesSansJour: 0, coupes: 0, premier: '2026-11-30', dernier: '2026-11-30', repris: false, ancienClassement: false });
  assert.deepEqual([(await lu({}, { valeur: { releves: cle, version_code: VERSION_BANQUE_ENTITE } })), (await lu({}, { valeur: { releves: cle, version_code: 'vieux' } }))].map((x) => [x.repris, x.ancienClassement]), [[true, false], [true, true]]);
  // compte à terme arrêté une fois, suite coupée, compte sans relevé (jamais « coupé », même listé manquant)
  const m = await lu({ comptes: [compte(0, { releves: [rv('2025-12-31')] }), compte(1, { chaine: false, debut_couvert: false }), compte(2, { releves: [], chaine: false, debut_couvert: false })], manquants: [{ compte: IDS[0], id: 'x' }, { compte: IDS[2], id: 'y' }] });
  assert.deepEqual([m.premier, m.dernier, m.sansReleve, m.coupes], ['2025-12-31', '2026-11-30', 1, 2]);
  assert.equal((await lu({ comptes: [compte(0, { debut_couvert: false }), compte(1), compte(2)] })).coupes, 1); assert.equal((await lu({ comptes: [compte(0, { chaine: false }), compte(1), compte(2)] })).coupes, 1);
  // jour non lu ; relevé à cheval dit tel quel
  const n = await lu({ comptes: [compte(0, { releves: [rv(null)] }), compte(1, { releves: [rv('2026-11-30'), rv(null)] }), compte(2, { releves: [rv('2027-01-05')] })] });
  assert.deepEqual([n.jourNonLu, n.relevesSansJour, n.sansReleve, n.premier, n.dernier], [1, 2, 0, '2026-11-30', '2027-01-05']);
  const aucun = await lu({ comptes: [0, 1, 2].map((i) => compte(i, { releves: [] })) });
  assert.deepEqual([aucun.sansReleve, aucun.premier, aucun.dernier], [3, null, null]); assert.match(String(phraseReleves(aucun, false)), /^aucun relevé rangé en base/);
  assert.match(String(phraseReleves({ ...aucun, sansReleve: 0, jourNonLu: 3 }, false)), /aucun jour d'arrêté lu, PAS encore/);
});

test('appli d\'avant ces contrôles : rouge, aucune ligne de résultat ; aucun relevé et appli à jour : sortie 0 ; sauvegarde ancienne dite', async () => {
  for (const releves of [undefined, null, { ...REL, comptes: undefined }, { ...REL, premier: null }, { ...REL, dernier: 'x' }, { ...REL, repris: true }, { ...REL, ancienClassement: undefined }]) {
    const r = await passer({ ...BON, releves }); assert.equal(r.n, 1); assert.equal(r.ops.length, 1); assert.match(r.texte, /::error::.*appli sans les contrôles de ce passage/); assert.doesNotMatch(r.texte, /écritures/);
  }
  const vide = await passer({ ...BON, releves: { ...REL, sansReleve: 3, coupes: 0, premier: null, dernier: null } }); assert.equal(vide.n, 0); assert.match(vide.texte, /aucun relevé rangé en base/);
  const s = await passer({ ok: false, code: 'sauvegarde-ancienne', erreur: 'refusé (sauvegarde-ancienne)' }); assert.equal(s.n, 1); assert.deepEqual(s.attentes, []); assert.match(s.texte, /trop ancienne, ou impossible à vérifier/);
  assert.match((await passer({ ok: false, code: 'classement-perime', erreur: 'refusé (classement-perime)' })).texte, /passage complet nécessaire/);
});

test('exercice en cours : une seule demande, avec l\'empreinte ; mots du passage complet ; ce qui n\'est pas refait est dit, sans jeux repris ni liasse', async () => {
  const r = await passer(BON);
  assert.equal(r.n, 0); assert.deepEqual(r.ops, [`op=journalprovisoire&an=${AN}&entite=${E}`]); assert.deepEqual(r.corps, [{ code: CODE }]);
  /** @type {string[]} */ const complet = []; await journalProvisoire(AN, E, async () => BON, (x) => complet.push(x));
  assert.equal(r.t.length, 3); assert.deepEqual(r.t.slice(2), complet);
  assert.equal(r.t[1], `relevés de banque ${E} ${AN} : rangés en base, derniers arrêtés entre le 2029-12-31 et le 2030-11-30, PAS encore dans ce journal ; 1 compte(s) sans relevé sur 3, 1 à la suite coupée, 0 au jour non lu, 0 relevé(s) sans jour lu`); assert.match(r.texte, /lignes de banque pas encore classées/); assert.match(r.t[2], /3 compte\(s\) 486 /);
  assert.match(r.t[0], /DEPUIS LA BASE, incomplet/); assert.match(r.t[0], /journal provisoire seulement/); for (const x of ['relevés de banque', 'papiers', 'FEC', 'version non contrôlée', 'classement jamais refait']) assert.ok(r.t[0].includes(x), x);
  assert.doesNotMatch(r.texte, /jeux|liasse/);
});

test('classement déjà en base : repris tel quel ; contrôle faux ou écriture d\'ouverture différente : rouge', async () => {
  const classe = { ...BON, releves: { ...REL, repris: true }, classees: true, lignesBanque: 3, lignesAttendues: 3, soldes: 1, soldesEgaux: 1, comptesSuivis: 1, arretesFaux: 0, virementsSoldes: true };
  const repris = await passer(classe); assert.equal(repris.n, 0); assert.match(repris.texte, /2030-11-30, repris dans ce journal ;/); assert.doesNotMatch(repris.texte, /PAS encore|plus anciennes/);
  assert.match((await passer({ ...classe, releves: { ...REL, repris: true, ancienClassement: true } })).texte, /repris dans ce journal par un classement aux règles plus anciennes/);
  const faux = await passer({ ...classe, soldesEgaux: 0, controlesOk: false }); assert.equal(faux.n, 1); assert.match(faux.texte, /::error::journal provisoire/);
  assert.equal((await passer({ ok: false, code: 'a-nouveaux-differents', refusees: 1, erreur: 'écriture différente' })).n, 1);
});

test('sauté et dit : avant la première année, ouverture pas encore attendue ; ouverture attendue ou douteuse, bascule de date, autre code, appli ancienne : rouge, jamais redemandé', async () => {
  for (const x of [{ ok: false, code: 'avant-premiere-annee' }, { ok: false, code: 'ouverture-absente', attendue: false }]) { const r = await passer(x); assert.equal(r.n, 0); assert.equal(r.ops.length, 1); }
  for (const x of [{ ok: false, code: 'ouverture-absente', attendue: true, erreur: 'x' }, { ok: false, code: 'ouverture-retouchee', erreur: 'x' }, { ok: false, code: 'exercice-a-juger', erreur: 'x' }, { ok: false, code: 'exercice-pas-commence', erreur: 'x' },
    { ok: false, code: 'jeu-perime', erreur: 'x' }, { ok: false, code: 'code-different', erreur: 'refusé (code-different)' }, { ok: false, code: 'code-inconnu', erreur: 'refusé (code-inconnu)' }, { ok: false, erreur: 'op inconnue' }, { ok: false, erreur: 'base muette' }, { ...BON, papiers: undefined }]) {
    const r = await passer(x); assert.equal(r.n, 1, JSON.stringify(x)); assert.equal(r.ops.length, 1); assert.deepEqual(r.attentes, []); assert.match(r.texte, /::error::/);
  }
});

test('réponse perdue : redemandée après 30 puis 60 secondes ; trois perdues : rouge', async () => {
  const deux = await passer(new Error('coupure'), { ok: false, erreur: 'réponse illisible (502)' }, BON); assert.equal(deux.n, 0); assert.deepEqual(deux.attentes, [30e3, 60e3]);
  const jamais = await passer(new Error('coupure')); assert.equal(jamais.n, 1); assert.equal(jamais.ops.length, 3); assert.match(jamais.texte, /réponse illisible/);
});

test('vrai calcul de l\'appli : rangé une fois même si la réponse se perd ; aucun journal définitif', async () => {
  const an = 2026, faits = creerFaits(stockageMemoire()), lignes = [['101300', -500], ['512000', 500]].map(([compte, s]) => ({ compte: String(compte), tiers: null, debit: Math.max(Number(s), 0), credit: Math.max(-Number(s), 0), date: `${an}-01-01` }));
  const v = { an, exercice_clos: an - 1, maj: 'x', entite: E, sources: {}, ouverture: { version: VERSION_OUVERTURE_ENTITE, exercice_clos: an - 1, date: `${an}-01-01`, statut: 'repris-egal', raisons: [], dits: [], lignes, total_debit: 500, total_credit: 500, compteurs: { lignes: 2 } } };
  await faits.ajouter(jeuReleves(an, [compte(0), compte(1), compte(2)]));
  /** @type {any[]} */ const recues = [], t = []; let seconde = 1;
  const appel = async () => { const r = await demanderJournalProvisoire(an, E, { faits, controle: controlerProvisoire, base: async () => [], maintenant: new Date(`2026-01-01T00:00:0${seconde++}Z`), jour: '2026-12-24', annees: { jugees: [], limite: '04-30' }, lireCle: async () => ({ ...v, calcul: empreinteOuverture(v) }) }); recues.push(r); if (recues.length === 1) throw new Error('coupure'); return r; };
  assert.equal(await passageSociete(an, E, { appel, dire: (x) => t.push(x), attendre: async () => {}, code: CODE, juger: false }), 0, t.join('\n'));
  assert.deepEqual(recues.map((r) => r.deja), [false, true]); assert.ok(await faits.jeuActif('journal-provisoire-chelsy', an)); assert.equal(await faits.jeuActif('journal-chelsy', an), null);
  assert.doesNotMatch(t.join('\n'), /101300|512000|\b500\b/);
});

test('dans le calcul : ouverture d\'abord, puis contrôles, rien de rangé sur un refus ; même jeu qu\'au passage complet ; sans empreinte, rien de nouveau', async () => {
  const an = 2026, lignes = [['101300', 500], ['512000', -500]].map(([c, s]) => ({ compte: String(c), tiers: null, debit: Math.max(-Number(s), 0), credit: Math.max(Number(s), 0), date: `${an}-01-01` })); // inventé
  const v = { an, exercice_clos: an - 1, maj: 'x', entite: E, sources: {}, ouverture: { version: VERSION_OUVERTURE_ENTITE, exercice_clos: an - 1, date: `${an}-01-01`, statut: 'repris-egal', raisons: [], dits: [], lignes, total_debit: 500, total_credit: 500, compteurs: { lignes: 2 } } };
  const bonne = async () => ({ ...v, calcul: empreinteOuverture(v) });
  const demander = (/** @type {any} */ faits, /** @type {any} */ plus = {}) => demanderJournalProvisoire(an, E, { faits, base: async () => [], maintenant: new Date('2026-12-24T00:00:00Z'), jour: '2026-12-24', annees: { jugees: [], limite: '04-30' }, lireCle: bonne, ...plus });
  const vide = creerFaits(stockageMemoire()); let appels = 0; const controle = async (/** @type {any[]} */ ...x) => { appels++; return controlerProvisoire(.../** @type {[any, any, any]} */ (x)); };
  assert.equal((await demander(vide, { controle, lireCle: async () => null })).code, 'ouverture-absente'); assert.equal((await demander(vide, { controle, lireCle: async () => ({ ...await bonne(), maj: 'y', exercice_clos: 2020 }) })).ok, false); assert.equal(appels, 0, 'une seule raison : l\'ouverture');
  assert.equal((await demander(vide, { controle })).code, 'jeu-absent'); assert.equal(await vide.jeuActif('journal-provisoire-chelsy', an), null);
  const depot = stockageMemoire(), paires = jeuReleves(an, [compte(0), compte(1), compte(2)]); await creerFaits(depot).ajouter(paires);
  const perdu = creerFaits({ ...depot, lire: async (/** @type {any} */ c) => { const m = await depot.lire(c); m.delete(paires[0][0]); return m; } });
  assert.equal((await demander(perdu, { controle })).code, 'jeu-absent', 'marque de fin sans son jeu'); await assert.rejects(demander(perdu), /introuvable/);
  const muette = { ...vide, jeuActif: async (/** @type {string} */ n, /** @type {number} */ a) => { if (n.startsWith('releves-')) throw new Error('base muette'); return vide.jeuActif(n, a); } }; await assert.rejects(demander(muette, { controle }), /base muette/);
  const faits = creerFaits(stockageMemoire()); await faits.ajouter(jeuReleves(an, [compte(0), compte(1), compte(2)]));
  const complet = await demander(faits); assert.equal(complet.ok, true); assert.ok(!('releves' in complet));
  const jeu = /** @type {any} */ (await faits.jeuActif('journal-provisoire-chelsy', an)), apres = await demander(faits, { controle });
  assert.deepEqual([apres.ok, apres.deja, apres.releves.dernier], [true, true, '2026-11-30']); assert.equal((await faits.jeuActif('journal-provisoire-chelsy', an))?.cle, jeu.cle); assert.ok(!('releves' in jeu.valeur));
  const cl = { releves: 'jeu:autre', version_code: VERSION_BANQUE_ENTITE }, cle = cleJeu('classement-chelsy', an, cl); await faits.ajouter([[cle, cl], [cleFin('classement-chelsy', an, new Date('2026-12-02T00:00:00Z')), { jeu: cle }]]);
  assert.equal((await demander(faits, { controle })).code, 'classement-perime');
  assert.match(readFileSync('api/compta.js', 'utf8'), /op === 'journalprovisoire' && code !== undefined\) .*\{ controle: \(await import\('\.\/_compta_societe_base\.js'\)\)\.controlerProvisoire \}/, 'route branchée quand l\'empreinte est envoyée');
  assert.equal((await demanderJournal(an, E, { faits, jour: '2026-12-24', annees: { jugees: [], limite: '04-30' } })).code, 'exercice-pas-a-juger');
});

test('lancement : exercice en cours ou fini pas encore à juger accepté, année future refusée ; autres refus inchangés ; phrase de fin', () => {
  const annees = { jugees: [2029], limite: '05-31' }, o = { an: 2030, entite: E, charger: 'non', date: '' };
  for (const jour of ['2030-01-01', '2030-12-24', '2031-01-10', '2031-06-01']) assert.equal(refusDeLancer(o, { annees, jour }), null, jour);
  assert.equal(aJuger(2030, '2031-01-10', annees), false); assert.equal(aJuger(2030, '2031-06-01', annees), true);
  assert.match(String(refusDeLancer(o, { annees, jour: '2029-12-31' })), /pas encore commencé/);
  for (const plus of [{ entite: 'LMNP' }, { entite: 'INCONNUE' }, { charger: 'oui' }, { date: '2030-02-01' }]) assert.ok(refusDeLancer({ ...o, ...plus }, { annees, jour: '2030-06-01' }), JSON.stringify(plus));
  assert.match(phraseDeFin(AN, E, 0, false), /passage provisoire depuis la base fini/); assert.doesNotMatch(phraseDeFin(AN, E, 0, false), /recalcul|journal/); assert.match(phraseDeFin(AN, E, 0, true), /recalcul depuis la base fini/); assert.match(phraseDeFin(AN, E, 1, false), /ÉCART/);
});

test('robot lancé pour de vrai, sans réseau : l\'année en cours prend le journal provisoire, une année jugée le passage d\'avant ; aucune option « juger » à la main', async () => {
  const { jugees } = JSON.parse(readFileSync('config/annees-jugees.json', 'utf8')), courante = new Date().getFullYear();
  const premiere = (/** @type {number} */ an) => new Promise((ok) => { const p = spawn(process.execPath, ['compta/preuves/societe-base.mjs', `--an=${an}`, `--entite=${E}`, '--charger=non', '--date='], { env: { ...process.env, MONQG_URL: '', ACTIONS_ID_TOKEN_REQUEST_URL: '' } }); let s = ''; p.stdout.on('data', (d) => { s += d; if (s.includes('\n')) p.kill(); }); p.on('close', () => ok(s)); });
  const [a, b] = await Promise.all([premiere(courante), premiere(jugees[0])]);
  if (!jugees.includes(courante)) assert.match(String(a), /journal provisoire seulement/); assert.match(String(b), /non relus par ce passage/);
});
