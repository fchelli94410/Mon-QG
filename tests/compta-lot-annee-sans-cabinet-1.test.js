// Lot annee-sans-cabinet-1 : une année sans expert-comptable n'est plus en échec faute de FEC du cabinet ; 2025 inchangé.
// Chiffres, SIREN et noms inventés. Les deux robots tournent en entier (sans réseau) devant une appli simulée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fecNonCompare, sansCabinet, texteFin, texteJustes, texteTotaux } from '../compta/preuves/annee-en-cours.js';
import { jugerSource, lireFec } from '../compta/preuves/intermediaires.js';
import { rangerFec } from '../api/_compta_faits_fec.js';

const req = createRequire(import.meta.url);
const [SOCIETE] = Object.keys(req('../config/journal-entites.json').fec);
const CABINET = { dernierExercice: 2030 };
const ABSENT = { ok: false, absent: true, jamais_range: true, sans_cabinet: true, erreur: 'x' };

test('année sans cabinet : après le dernier exercice du réglage ; réglage illisible = cabinet supposé', () => {
  assert.equal(sansCabinet(2031, CABINET), true); assert.equal(sansCabinet(2032, CABINET), true);
  assert.equal(sansCabinet(2030, CABINET), false); assert.equal(sansCabinet(2029, CABINET), false);
  for (const c of [null, undefined, {}, { dernierExercice: '2030' }, { dernierExercice: 2030.5 }, { dernierExercice: 30 }, { dernierExercice: 3000 }, { dernierExercice: null }]) assert.equal(sansCabinet(2031, c), false);
  assert.equal(sansCabinet(/** @type {any} */ ('2031'), CABINET), false);
  const vrai = req('../config/lmnp.json').cabinet;
  assert.equal(sansCabinet(2025, vrai), false, '2025 garde sa comparaison'); assert.equal(sansCabinet(2026, vrai), true);
});

test('non comparé : seulement deux « aucun FEC » complets ; panne, FEC disparu, trouvé ou abîmé = écart', () => {
  const f = { ok: false, erreur: 'absent' };
  assert.equal(fecNonCompare(f, ABSENT), true);
  for (const ff of [null, undefined, {}, { ok: false, erreur: 'OneDrive 503' }, { ...ABSENT, jamais_range: undefined }, { ...ABSENT, sans_cabinet: undefined }, { ...ABSENT, absent: 'oui' }, { ok: false, sans_cabinet: true, erreur: 'FEC trouvé' }, { ok: true }]) assert.equal(fecNonCompare(f, ff), false);
  for (const g of [null, {}, { ok: true, contenu: '' }]) assert.equal(fecNonCompare(g, ABSENT), false, 'lectures contradictoires ou empreinte fausse');
});

const serveur = async (/** @type {any} */ o = {}) => {
  /** @type {string[]} */ const ecrits = [];
  const faits = /** @type {any} */ ({ jeuActif: async (/** @type {string} */ mot) => (o.range ? { cle: `jeu:${mot}`, valeur: {} } : null), ajouter: async () => { ecrits.push('x'); return { ecrites: 1 }; } });
  const interdit = async () => { ecrits.push('appel'); throw new Error('interdit'); };
  const r = await rangerFec('at', o.an || 2031, { faits, cabinet: CABINET, choisir: interdit, telecharger: interdit,
    dossiers: { siren: '111111118', existe: async (_at, d) => !(o.perdus || []).some((/** @type {string} */ p) => d.includes(p)), lister: async (_at, d) => { if (o.panne) throw new Error('OneDrive 503'); return (d.includes('archive') ? o.archive || [] : o.echanges || []).map((/** @type {string} */ nom) => ({ nom, id: nom })); } } });
  assert.deepEqual(ecrits, [], 'rien écrit, rien téléchargé');
  return r;
};
test('serveur : FEC d\'une année sans cabinet cherché dans les deux dossiers, jamais rangé', async () => {
  const vide = await serveur(); assert.deepEqual([vide.ok, vide.absent, vide.jamais_range, vide.sans_cabinet], [false, true, true, true]);
  assert.equal(fecNonCompare({ ok: false }, vide), true);
  assert.equal(fecNonCompare({ ok: false }, await serveur({ range: true })), false, 'rangé un jour puis disparu');
  for (const o of [{ echanges: ['2032-01-05 - FEC 2031 LMNP - appli.txt'] }, { echanges: ['copie fec2031.zip'] }, { archive: ['111111118FEC20311231.txt'] }, { archive: ['vieux FEC_2031.txt'] }, ...['FEC LMNP 2031.txt', 'LMNP 2031 - FEC.txt', 'FEC - 2031.txt', 'FEC_LMNP_20311231.txt', `FEC 2031 LMNP - copie ${SOCIETE}.txt`, '2032-01-05 - LMNP 2031 FEC.txt', 'FEC 2031-12-31.txt', 'FEC 2031-01 à 2031-12.txt', 'FEC_31122031.txt', 'FEC 20310101.txt', 'FECLMNP2031.txt', '2031FEC.txt', 'FEC-LMNP-2031.txt'].map((n) => ({ echanges: [n] })), { echanges: ['FEC 2031 LMNP.txt'], range: true }]) {
    const r = await serveur(o); assert.match(r.erreur, /à vérifier/); assert.equal(r.absent, undefined); assert.equal(fecNonCompare({ ok: false }, r), false);
  }
  assert.equal((await serveur({ archive: ['222222226FEC20311231.txt'], echanges: [`FEC 2031 ${SOCIETE} - x.txt`, '2031-01-05 - FEC 2030 LMNP - x.txt', '2031-02-03 - FEC 2030 LMNP - reçu 2031-02-03.txt', 'Affectation 2031.pdf'] })).jamais_range, true, 'autre société, autre année');
  for (const p of ['change', 'archive']) assert.match((await serveur({ perdus: [p] })).erreur, /introuvable/);
  await assert.rejects(serveur({ panne: true }), /503/);
  const r = await rangerFec('at', 2030, { cabinet: CABINET, faits: /** @type {any} */ ({ jeuActif: async () => null }), choisir: async () => null });
  assert.deepEqual([r.absent, r.jamais_range, r.sans_cabinet], [true, true, undefined], 'année avec cabinet : réponse d\'avant');
});

const SOURCE = /** @type {any} */ ({ id: 'fictif', banque: { sens: 'credit', libelle: 'fictif', avantJours: 0, apresJours: 5, toutRelier: true }, fec: { totaux: { loyers: { comptes: ['706000'], sens: 'credit' } } } });
const DOC = { piece: 'a', periode: '2031-03', date: '2031-03-02', mouvement: 5000, montants: { loyers: 5000 } };
const OP = { compte: 'X', date: '2031-03-03', montant: 5000, libelle: 'VIR FICTIF' };
const K = 'cle-inventee-pour-essai-123456';
test('juge d\'une source : note à la place de l\'écart « FEC absent », tous les autres écarts gardés', () => {
  const ok = jugerSource(SOURCE, [DOC], [OP], null, 2031, [], K, true);
  assert.equal(ok.ok, true); assert.ok(ok.notes.includes('pas de cabinet cette année, totaux non comparés')); assert.equal(ok.totauxOk, 0);
  assert.match(jugerSource(SOURCE, [DOC], [OP], null, 2031, [], K).ecarts.join(), /FEC de l'année absent/, 'sans la preuve : écart');
  assert.match(jugerSource(SOURCE, [DOC], [], null, 2031, [], K, true).ecarts.join(), /sans opération de banque/);
  assert.match(jugerSource(SOURCE, [], [OP], null, 2031, [], K, true).ecarts.join(), /sans pièce/);
  assert.match(jugerSource(SOURCE, [{ ...DOC, montants: { loyers: 5000, inconnu: 1 } }], [OP], null, 2031, [], K, true).ecarts.join(), /inconnu : montant lu sans total/);
  const fec = lireFec('EcritureNum\tEcritureDate\tCompteNum\tEcritureLib\tDebit\tCredit\n1\t20310302\t706000\tX\t0,00\t40,00');
  assert.deepEqual(jugerSource(SOURCE, [DOC], [OP], fec, 2031, [], K, true), jugerSource(SOURCE, [DOC], [OP], fec, 2031, [], K), 'un FEC lu est toujours comparé');
});

test('textes : « OK » toujours suivi de « non comparés » ; année avec cabinet au mot près', () => {
  assert.equal(texteFin(2030, 0, false), '2030 : OK, tous les écarts sont inscrits'); assert.equal(texteFin(2030, 3, false), '2030 : 3 ÉCART(S) non inscrit(s)');
  assert.match(texteFin(2031, 0, true), /OK.*non comparés/); assert.match(texteFin(2031, 2, true), /2 ÉCART.*non comparés/);
  assert.equal(texteTotaux(false, 5, 6), 'totaux = FEC 5/6'); assert.equal(texteTotaux(false, 0, 6, true), 'totaux = FEC 0/6 (FEC absent)'); assert.equal(texteTotaux(true, 0, 6, true), 'totaux non comparés');
  const c = (/** @type {string} */ compte, /** @type {any[]} */ seuls = []) => ({ compte, fecSeul: [], banqueSeule: seuls });
  assert.equal(texteJustes({ unites: 9, parCompte: [c('606'), c('interne', [1])] }, false), 'comptes justes au centime : 1/2 (606)');
  assert.equal(texteJustes({ unites: 9, parCompte: [] }, false), 'comptes justes au centime : 0/0 (aucun)');
  assert.equal(texteJustes({ unites: 9, parCompte: [c('interne')] }, true), 'comptes et prêts non comparés : pas de cabinet cette année (9 lignes) ; virements internes : justes');
  assert.match(texteJustes({ unites: 9, parCompte: [c('interne', [1])] }, true), /internes : écart$/);
});

/** lance un vrai robot devant une appli simulée ; rend son journal et les appels reçus */
function robot(/** @type {string} */ nom, /** @type {number} */ an, /** @type {any} */ rep) {
  const d = mkdtempSync(join(tmpdir(), 'sans-cabinet-')), pre = join(d, 'pre.mjs');
  writeFileSync(pre, `const R = ${JSON.stringify(rep)};
globalThis.fetch = async (url, o) => { const u = new URL(String(url)); const j = (v) => ({ ok: true, status: 200, headers: new Headers(), json: async () => v, text: async () => JSON.stringify(v) });
  if (!u.pathname.endsWith('/api/compta')) return j({ value: 'jeton' });
  const op = u.searchParams.get('op'), an = u.searchParams.get('an'); console.log('APPEL ' + op + ' ' + (an || ''));
  if (op === 'empreintes') return j({ ok: true, empreintes: JSON.parse(o.body).valeurs.map(() => 'abcdef0123456789') });
  return j(R[op + ':' + an] || R[op] || { ok: false, erreur: 'non simulé' }); };`);
  const r = spawnSync(process.execPath, ['--import', pre, `compta/preuves/${nom}.mjs`, `--an=${an}`], { cwd: new URL('..', import.meta.url), encoding: 'utf8', timeout: 60000,
    env: { ...process.env, VOIE_FICHIERS: 'appli', GARDE_COMPTA: '', MEMOIRE_CLASSEMENT: '', GITHUB_OUTPUT: '', ACTIONS_ID_TOKEN_REQUEST_URL: 'https://jeton.invalid/?x=1', ACTIONS_ID_TOKEN_REQUEST_TOKEN: nom } });
  return { code: r.status, dit: `${r.stdout}${r.stderr}` };
}
const AN = req('../config/lmnp.json').cabinet.dernierExercice, FEC = 'EcritureNum\tEcritureDate\tCompteNum\tEcritureLib\tDebit\tCredit';
const LU = { ok: true, contenu: Buffer.from(FEC).toString('base64'), empreinte: createHash('sha256').update(FEC).digest('hex') };
const BASE = { lignes: { ok: true, lignes: [] }, pieces: { ok: true, pieces: {}, sources: [] }, releves: { ok: true, releves: [], comptes: [] }, fec: { ok: false, erreur: 'absent' }, fecfaits: { ok: true, deja: true, lignes: 1, ecrites: 0, ms: 1 } };

for (const nom of ['intermediaires', 'classement']) test(`robot ${nom} en entier : sans cabinet = dit, pas un écart ; FEC trouvé ou disparu = écart ; année avec cabinet inchangée`, () => {
  const hors = robot(nom, AN + 1, { ...BASE, [`fecfaits:${AN + 1}`]: ABSENT });
  assert.match(hors.dit, new RegExp(`^FEC ${AN + 1} : pas de cabinet cette année, totaux non comparés$`, 'm')); assert.doesNotMatch(hors.dit, /ÉCART FEC|error::FEC|totaux = FEC|comptes justes/);
  assert.match(hors.dit, /ÉCART\(S\) non inscrit\(s\) ; pas de cabinet/, 'les autres écarts restent dits'); assert.equal(hors.code, 1);
  for (const rep of [{ [`fecfaits:${AN + 1}`]: { ok: false, sans_cabinet: true, erreur: 'FEC trouvé pour une année sans cabinet : à vérifier' } }, { [`fecfaits:${AN + 1}`]: { ...ABSENT, jamais_range: undefined } }, { [`fecfaits:${AN + 1}`]: ABSENT, fec: LU }]) {
    const r = robot(nom, AN + 1, { ...BASE, ...rep });
    assert.match(r.dit, /ÉCART FEC|error::FEC en faits/); assert.doesNotMatch(r.dit, /pas de cabinet cette année/); assert.equal(r.code, 1);
  }
  if (nom === 'intermediaires') {
    assert.match(hors.dit, /ÉCART \S+ : aucune pièce \S+ rangée/, 'source sans pièce : écart gardé');
    // deuxième année sans cabinet : FEC de l'année d'avant absent = avertissement ; trouvé = écart
    const deux = (/** @type {any} */ avant) => robot(nom, AN + 2, { ...BASE, [`fecfaits:${AN + 2}`]: ABSENT, [`fecfaits:${AN + 1}`]: avant }).dit;
    assert.match(deux(ABSENT), new RegExp(`warning::FEC ${AN + 1} absent`)); assert.doesNotMatch(deux(ABSENT), /error::FEC/);
    assert.match(deux({ ok: false, sans_cabinet: true, erreur: 'FEC trouvé pour une année sans cabinet' }), new RegExp(`error::FEC ${AN + 1} en faits`));
  }
  const avec = robot(nom, AN, BASE); assert.doesNotMatch(avec.dit, /cabinet/); assert.equal(avec.code, 1);
  if (nom === 'classement') {
    // vraies règles, libellés inventés : ligne sans règle, ligne qui attend sa pièce, virement interne sans l'autre côté
    const ligne = (/** @type {number} */ rang, /** @type {string} */ libelle) => ({ id: `l${rang}`, releve: 'r', compte: 'SG', rang, date: `${AN + 1}-03-0${rang}`, montant: -1000 * rang, libelle });
    const pris = robot(nom, AN + 1, { ...BASE, [`fecfaits:${AN + 1}`]: ABSENT, lignes: { ok: true, lignes: [ligne(1, 'ZZZ INVENTE'), ligne(2, 'PRLV EDF PARTICULIER INVENTE'), ligne(3, 'VIR EPARGNE EXPRESS')] } }).dit;
    for (const re of [/ÉCART 1 ligne\(s\) sans règle/, /ÉCART pieces : 1 ligne/, /ÉCART interne : 1 virement/, /comptes et prêts non comparés.*virements internes : écart/]) assert.match(pris, re);
 assert.match(avec.dit, new RegExp(`ÉCART FEC ${AN} absent`)); assert.doesNotMatch(avec.dit, /APPEL fecfaits/); }
});
