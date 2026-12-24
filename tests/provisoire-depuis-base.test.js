// Lot provisoire-depuis-base-1 (24/12/2026, docs/lancements/LOT-provisoire-depuis-base-1.json) : exercice en cours par le passage « depuis la base »,
// journal provisoire seulement. Données INVENTÉES ; réglages du dépôt. Les routes de l'appli et le passage d'un exercice à juger : tests/societes-base.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { demanderJournalProvisoire } from '../api/_compta_journal_entite.js';
import { aJuger } from '../compta/preuves/annee-en-cours.js';
import { VERSION_OUVERTURE_ENTITE } from '../compta/preuves/ouverture-entite.js';
import { empreinteOuverture } from '../compta/preuves/ouverture-lue.js';
import { journalProvisoire } from '../compta/preuves/pieces-entite.mjs';
import { passageSociete, phraseDeFin, refusDeLancer } from '../compta/preuves/societe-base.mjs';

const AN = 2030, E = 'CHELSY', CODE = 'c'.repeat(64);
const BON = { ok: true, provisoire: true, classees: false, ecritures: 2, extournes: 1, papiers: 0, lignesBanque: 0, lignesAttendues: 0, equilibre: true, refusees: 0, aProuver: 4, controlesOk: true };
/** passage en cours d'exercice : réponses servies une à une, la dernière répétée */
const passer = async (/** @type {any[]} */ ...reponses) => {
  /** @type {string[]} */ const ops = [], t = []; /** @type {number[]} */ const attentes = []; /** @type {any[]} */ const corps = [];
  const appel = async (/** @type {string} */ q, /** @type {any} */ c) => { ops.push(q); corps.push(c); const x = reponses.length > 1 ? reponses.shift() : reponses[0]; if (x instanceof Error) throw x; return x; };
  const n = await passageSociete(AN, E, { appel, dire: (x) => t.push(x), attendre: async (ms) => attentes.push(ms), code: CODE, juger: false });
  return { n, ops, corps, attentes, t, texte: t.join('\n') };
};

test('exercice en cours : une seule demande, avec l\'empreinte ; mots du passage complet ; ce qui n\'est pas refait est dit, sans jeux repris ni liasse', async () => {
  const r = await passer(BON);
  assert.equal(r.n, 0); assert.deepEqual(r.ops, [`op=journalprovisoire&an=${AN}&entite=${E}`]); assert.deepEqual(r.corps, [{ code: CODE }]);
  /** @type {string[]} */ const complet = []; await journalProvisoire(AN, E, async () => BON, (x) => complet.push(x));
  assert.equal(r.t.length, 2); assert.deepEqual(r.t.slice(1), complet); assert.match(r.texte, /lignes de banque pas encore classées/);
  assert.match(r.t[0], /DEPUIS LA BASE, incomplet/); assert.match(r.t[0], /journal provisoire seulement/); for (const x of ['relevés de banque', 'papiers', 'FEC', 'classement repris de la base']) assert.ok(r.t[0].includes(x), x);
  assert.doesNotMatch(r.texte, /jeux|liasse/);
});

test('classement déjà en base : repris tel quel ; contrôle faux ou écriture d\'ouverture différente : rouge', async () => {
  const classe = { ...BON, classees: true, lignesBanque: 3, lignesAttendues: 3, soldes: 1, soldesEgaux: 1, comptesSuivis: 1, arretesFaux: 0, virementsSoldes: true };
  assert.equal((await passer(classe)).n, 0);
  const faux = await passer({ ...classe, soldesEgaux: 0, controlesOk: false }); assert.equal(faux.n, 1); assert.match(faux.texte, /::error::journal provisoire/);
  assert.equal((await passer({ ok: false, code: 'a-nouveaux-differents', refusees: 1, erreur: 'écriture différente' })).n, 1);
});

test('sauté et dit : avant la première année, ouverture pas encore attendue ; ouverture attendue ou douteuse, bascule de date, autre code, appli ancienne : rouge, jamais redemandé', async () => {
  for (const x of [{ ok: false, code: 'avant-premiere-annee' }, { ok: false, code: 'ouverture-absente', attendue: false }]) { const r = await passer(x); assert.equal(r.n, 0); assert.equal(r.ops.length, 1); }
  for (const x of [{ ok: false, code: 'ouverture-absente', attendue: true, erreur: 'x' }, { ok: false, code: 'ouverture-retouchee', erreur: 'x' }, { ok: false, code: 'exercice-a-juger', erreur: 'x' }, { ok: false, code: 'exercice-pas-commence', erreur: 'x' },
    { ok: false, code: 'code-different', erreur: 'refusé (code-different)' }, { ok: false, code: 'code-inconnu', erreur: 'refusé (code-inconnu)' }, { ok: false, erreur: 'op inconnue' }, { ok: false, erreur: 'base muette' }, { ...BON, papiers: undefined }]) {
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
  /** @type {any[]} */ const recues = [], t = []; let seconde = 1;
  const appel = async () => { const r = await demanderJournalProvisoire(an, E, { faits, base: async () => [], maintenant: new Date(`2026-01-01T00:00:0${seconde++}Z`), jour: '2026-12-24', annees: { jugees: [], limite: '04-30' }, lireCle: async () => ({ ...v, calcul: empreinteOuverture(v) }) }); recues.push(r); if (recues.length === 1) throw new Error('coupure'); return r; };
  assert.equal(await passageSociete(an, E, { appel, dire: (x) => t.push(x), attendre: async () => {}, code: CODE, juger: false }), 0, t.join('\n'));
  assert.deepEqual(recues.map((r) => r.deja), [false, true]); assert.ok(await faits.jeuActif('journal-provisoire-chelsy', an)); assert.equal(await faits.jeuActif('journal-chelsy', an), null);
  assert.doesNotMatch(t.join('\n'), /101300|512000|\b500\b/);
});

test('lancement : exercice en cours ou fini pas encore à juger accepté, année future refusée ; autres refus inchangés ; phrase de fin', () => {
  const annees = { jugees: [2029], limite: '05-31' }, o = { an: 2030, entite: E, charger: 'non', date: '' };
  for (const jour of ['2030-01-01', '2030-12-24', '2031-01-10', '2031-06-01']) assert.equal(refusDeLancer(o, { annees, jour }), null, jour);
  assert.equal(aJuger(2030, '2031-01-10', annees), false); assert.equal(aJuger(2030, '2031-06-01', annees), true);
  assert.match(String(refusDeLancer(o, { annees, jour: '2029-12-31' })), /pas encore commencé/);
  for (const plus of [{ entite: 'LMNP' }, { entite: 'INCONNUE' }, { charger: 'oui' }, { date: '2030-02-01' }]) assert.ok(refusDeLancer({ ...o, ...plus }, { annees, jour: '2030-06-01' }), JSON.stringify(plus));
  assert.doesNotMatch(phraseDeFin(AN, E, 0, false), /recalcul|journal/); assert.match(phraseDeFin(AN, E, 0, true), /recalcul depuis la base fini/); assert.match(phraseDeFin(AN, E, 1, false), /ÉCART/);
});

test('robot lancé pour de vrai, sans réseau : l\'année en cours prend le journal provisoire, une année jugée le passage d\'avant ; aucune option « juger » à la main', async () => {
  const { jugees } = JSON.parse(readFileSync('config/annees-jugees.json', 'utf8')), courante = new Date().getFullYear();
  const premiere = (/** @type {number} */ an) => new Promise((ok) => { const p = spawn(process.execPath, ['compta/preuves/societe-base.mjs', `--an=${an}`, `--entite=${E}`, '--charger=non', '--date='], { env: { ...process.env, MONQG_URL: '', ACTIONS_ID_TOKEN_REQUEST_URL: '' } }); let s = ''; p.stdout.on('data', (d) => { s += d; if (s.includes('\n')) p.kill(); }); p.on('close', () => ok(s)); });
  const [a, b] = await Promise.all([premiere(courante), premiere(jugees[0])]);
  if (!jugees.includes(courante)) assert.match(String(a), /journal provisoire seulement/); assert.match(String(b), /non relus par ce passage/);
});
