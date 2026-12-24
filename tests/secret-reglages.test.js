// Lot secret-reglages-1 (23/12/2026) : un réglage privé RELU (empreinte de config/prives.json) est copié tel quel dans la sauvegarde ; un vrai
// secret reste refusé. Cause du 23/12 : « saisir le mot de passe … dans Vercel » faisait refuser toute la sauvegarde. Textes inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LISTES, empreintePhrase, reglageExact, masquerLigne, copierEtat, reglagesManquants, textesDe } from '../api/_reglages_copie.js';
import { pageSauvegarde } from '../api/_garde.js';
import { exportTout, tableCSV } from '../api/_export_tables.js';
import { masquerObjet, secretsRestants, RETIRE } from '../api/_secret.js';
import { relire } from '../scripts/reglages-prives.mjs';
import { octetsDonnee } from './donnees-lues.js';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const ALEA = '0123456789abcdef'.repeat(4);
const PHRASE = 'saisir le mot de passe de compta@exemple.fr dans Vercel (Settings › Environment Variables › QG_IMAP_FCI_MDP), puis la boîte est lue chaque nuit';
const sha = (/** @type {string} */ t) => createHash('sha256').update(t).digest('hex');
// faux secrets inventés, écrits en morceaux : le relevé du dépôt (tests/interdits.test.js) n'y voit pas de vraie valeur
const DIT = 'mot de ' + 'passe', FAUX = 'Tulipe' + '47x', COURT = 'Xk9' + 'pQ72', CHAMP_A = 'm' + 'dp', CHAMP_B = 'pass' + 'word';
/** @param {any} valeurs @param {string} [nom] @param {string[]} [phrases] phrases connues, listées par leur empreinte */
function jeu(valeurs, nom = 'boites.json', phrases = []) {
  const texte = typeof valeurs === 'string' ? valeurs : JSON.stringify({ alea: ALEA, valeurs }), empreinte = sha(texte);
  return { ligne: { cle: `reglages:${nom}:${empreinte}`, valeur: { texte }, maj: '2026-12-23T16:04:59+00:00' }, listes: { [nom]: { empreinte, phrases: phrases.map((x) => empreintePhrase(ALEA, x)) } } };
}
const BON = jeu({ 'boites.id=fci.consigne': PHRASE, 'rangement.adresse': 'ranger@exemple.fr' }, 'boites.json', [PHRASE]);
/** copie du dépôt utile aux scripts, avec sa liste de réglages @param {any} listes */
function depot(listes) {
  const d = mkdtempSync(join(tmpdir(), 'reglages-depot-'));
  for (const x of ['api/_secret.js', 'api/_reglages_copie.js', 'scripts/verifier-secrets.mjs', 'scripts/reglages-sauvegarde.mjs', 'package.json']) cpSync(join(RACINE, x), join(d, x), { recursive: true });
  mkdirSync(join(d, 'config'));
  writeFileSync(join(d, 'api/_garde.js'), /export const COPIE_EXACTE = .*/.exec(readFileSync(join(RACINE, 'api/_garde.js'), 'utf8'))?.[0] || ''); // le reste d'api/ lirait les autres réglages
  writeFileSync(join(d, 'config/prives.json'), JSON.stringify({ fichiers: listes }));
  return d;
}
/** @param {any[]} lignes @param {Record<string, string>} [plus] */
function copie(lignes, plus = {}) {
  const d = mkdtempSync(join(tmpdir(), 'reglages-copie-'));
  writeFileSync(join(d, 'qg_etat.jsonl'), lignes.map((l) => JSON.stringify(l) + '\n').join(''));
  for (const [f, t] of Object.entries(plus)) { mkdirSync(join(d, f, '..'), { recursive: true }); writeFileSync(join(d, f), t); }
  return d;
}
const lancer = (/** @type {string} */ ou, /** @type {string} */ script, /** @type {string} */ d) => { const r = spawnSync(process.execPath, [`scripts/${script}.mjs`, d], { cwd: ou, encoding: 'utf8' }); return { code: r.status, dit: r.stdout + r.stderr }; };
const refuse = (/** @type {string} */ ou, /** @type {string} */ d, /** @type {string} */ quoi = '') => { const r = lancer(ou, 'verifier-secrets', d); assert.equal(r.code, 1, quoi); assert.match(r.dit, /^secret trouvé \(/, quoi + r.dit); };
const DEPOT = depot({ 'boites.json': { ...BON.listes['boites.json'], chemins: ['boites.id=fci.consigne'] } });

test('réglage relu : la phrase seule est refusée par la règle, le réglage exact est copié tel quel et relu par la construction', () => {
  assert.ok(secretsRestants(BON.ligne.valeur.texte).bloquants.length, 'c’est bien le cas du 23/12');
  assert.equal(reglageExact(BON.ligne, BON.listes), 'boites.json');
  const c = copierEtat(BON.ligne, BON.listes);
  assert.deepEqual(c, BON.ligne);
  assert.equal(/** @type {any} */ (relire([JSON.parse(JSON.stringify(c))], { ...BON.listes['boites.json'], chemins: ['boites.id=fci.consigne'] }))['boites.id=fci.consigne'], PHRASE);
  const r = lancer(DEPOT, 'verifier-secrets', copie([BON.ligne]));
  assert.equal(r.code, 0, r.dit); assert.match(r.dit, /1 réglage\(s\) relu\(s\), copie exacte/);
});

test('un vrai secret reste refusé : texte changé, secret dans un réglage listé, coupé entre un nom et sa valeur, double clé, JSON intérieur, trop profond', () => {
  const change = { ...BON.ligne, valeur: { texte: BON.ligne.valeur.texte.replace('puis la', `${FAUX} puis la`) } };
  assert.equal(reglageExact(change, BON.listes), null, 'un mot ajouté');
  assert.equal(reglageExact({ ...BON.ligne, valeur: { texte: BON.ligne.valeur.texte.replace('ranger@', 'rangez@') } }, BON.listes), null, 'un signe changé, sans aucun secret : empreinte fausse');
  refuse(DEPOT, copie([change]));
  const AIZA = 'AIza' + 'Sy0123456789abcdefghijklmnopqrstuvw';
  let profond = /** @type {any} */ ('fin'); for (let i = 0; i < 14; i++) profond = [profond];
  for (const [quoi, v] of /** @type {[string, any][]} */ ([
    ['valeur dans une phrase', { a: `${DIT} : ${FAUX}` }], ['jeton', { a: AIZA }], ['champ au nom secret', { [CHAMP_A]: 'tulipe' }],
    ['champ au nom secret, objet', { x: { refreshToken: { a: 1 } } }], ['chemin au nom secret', { ['boites.id=fci.imap.motDe' + 'Passe']: 'tulipe' }],
    ['libellé et valeur', { libelle: DIT, valeur: COURT }], ['nom et nombre', { "code d'accès": 4829 }], ['nom et texte', { "code d'accès": '4829' }],
    ['liste', [DIT, COURT]], ['pin', { pin: 4829 }], ['JSON intérieur', { a: JSON.stringify({ [CHAMP_B]: 'tulipe' }) }],
    ['double clé', `{"alea":"${ALEA}","valeurs":{"a":"${DIT} : ${FAUX}","a":"ok"}}`], ['double clé simple', `{"alea":"${ALEA}","valeurs":{"a":"un","a":"ok"}}`],
    ['trop profond', { a: profond }], ['pas un JSON', 'texte libre']])) {
    const j = jeu(v);
    assert.equal(reglageExact(j.ligne, j.listes), null, quoi);
    assert.ok(![FAUX, COURT, 'AIzaSy'].some((x) => JSON.stringify(copierEtat(j.ligne, j.listes)).includes(x)), `${quoi} : la valeur ne part pas`);
  }
  const mot = jeu({ a: `${DIT} : ${FAUX}` }), ou = depot({ 'boites.json': { ...mot.listes['boites.json'], chemins: [] } });
  refuse(ou, copie([mot.ligne]), 'listé mais avec un vrai secret');
  const s = lancer(ou, 'reglages-sauvegarde', copie([copierEtat(mot.ligne, mot.listes)]));
  assert.equal(s.code, 1); assert.match(s.dit, /0 sur 1 .*boites\.json/);
});

test('seule la phrase connue passe : même forme pas listée, autre jeu, phrase allongée, ou valeur donnée dans la phrase = refusé', () => {
  for (const x of [`${DIT} du wifi soleil`, `${DIT} du wifi Sol#il-Rouge!`, `${DIT} du portail\nsoleil`, 'code pin de la porte bleu vert', 'cvc 123', PHRASE]) {
    const j = jeu({ a: x });
    assert.equal(reglageExact(j.ligne, j.listes), null, x);
    assert.equal(reglageExact(jeu({ a: 'rien', b: x }, 'boites.json', [PHRASE]).ligne, jeu({ a: 'rien', b: x }, 'boites.json', [PHRASE]).listes), x === PHRASE ? 'boites.json' : null, x);
  }
  const j = jeu({ a: PHRASE });
  for (const phrases of [[sha(PHRASE)], [empreintePhrase('autre', PHRASE)], [empreintePhrase(ALEA, PHRASE + ' ')]]) assert.equal(reglageExact(j.ligne, { 'boites.json': { ...j.listes['boites.json'], phrases } }), null);
  const donne = `${DIT} : ${FAUX}`, d = jeu({ a: donne }, 'boites.json', [donne]);
  assert.equal(reglageExact(d.ligne, d.listes), null, 'une phrase listée qui donne une valeur reste refusée');
  const hors = `{"alea":"${ALEA}","valeurs":{"a":"ok"},"b":${JSON.stringify(PHRASE)}}`, h = jeu(hors, 'boites.json', [PHRASE]);
  assert.equal(reglageExact(h.ligne, h.listes), null, 'ailleurs que dans les valeurs');
});

test('jamais exact : pas listé, empreinte d’un autre fichier, clé allongée, champ de plus, clé piégée, ligne vide', () => {
  const l = BON.ligne, e = BON.listes['boites.json'].empreinte;
  for (const [x, listes] of /** @type {[any, any][]} */ ([[l, {}], [l, { 'boites.json': { empreinte: ALEA } }], [{ ...l, cle: `reglages:tri.json:${e}` }, { ...BON.listes, 'tri.json': { empreinte: ALEA } }],
    [{ ...l, cle: l.cle + ':x' }, BON.listes], [{ ...l, cle: 'x' + l.cle }, BON.listes], [{ ...l, valeur: { ...l.valeur, note: 'x' } }, BON.listes], [{ ...l, valeur: l.valeur.texte }, BON.listes],
    [{ ...l, cle: `reglages:constructor.json:${e}` }, BON.listes], [{ ...l, valeur: null }, BON.listes], [null, BON.listes], [{}, BON.listes]])) assert.equal(reglageExact(x, listes), null);
});

test('jamais exact : « valeurs » en liste ou en texte ; empreinte d’une autre version listée, même sans passage douteux ; nom de champ douteux', () => {
  for (const v of [[`${DIT} du wifi soleil`], `${DIT} du wifi soleil`, null, 3]) { const j = jeu(JSON.stringify({ alea: ALEA, valeurs: v })); assert.equal(reglageExact(j.ligne, j.listes), null, JSON.stringify(v)); }
  const simple = jeu({ a: 'ranger@exemple.fr' });
  assert.equal(reglageExact(simple.ligne, simple.listes), 'boites.json');
  assert.equal(reglageExact(simple.ligne, { 'boites.json': { empreinte: ALEA } }), null, 'ancienne version : pas comptée comme la bonne');
  const nom = jeu({ a: { [`${DIT} du wifi soleil`]: 1 } });
  assert.equal(reglageExact(nom.ligne, nom.listes), null);
});

test('ancienne version ou réglage pas encore listé : masqué, retiré s’il reste un doute, la sauvegarde n’est pas bloquée ; sans doute : inchangé', () => {
  const m = copierEtat(BON.ligne, {});
  assert.deepEqual(m, { ...BON.ligne, valeur: { texte: RETIRE } });
  assert.equal(lancer(depot({}), 'verifier-secrets', copie([m])).code, 0);
  const simple = jeu({ a: 'ranger@exemple.fr' }).ligne;
  assert.deepEqual(copierEtat(simple, {}), simple);
  const autre = { cle: 'liste:x', valeur: { texte: BON.ligne.valeur.texte } };
  assert.deepEqual(copierEtat(autre, {}), masquerObjet(autre), 'une autre ligne garde la règle d’avant');
  assert.notDeepEqual(copierEtat(autre, {}).valeur, { texte: RETIRE });
});

test('le reste de la ligne d’un réglage exact, les autres lignes et les autres fichiers sont jugés comme avant', async () => {
  const sale = { ...BON.ligne, note: 'digicode 4B7291' };
  assert.ok(!JSON.stringify(copierEtat(sale, BON.listes)).includes('4B7291'));
  assert.deepEqual(copierEtat(sale, BON.listes).valeur, BON.ligne.valeur);
  const secret = JSON.stringify({ cle: 'x', valeur: { t: 'Le mot de passe Free est Hunter2xyz' } }) + '\n', bon = JSON.stringify(BON.ligne) + '\n';
  for (const d of [copie([sale]), copie([BON.ligne, JSON.parse(secret)]), copie([], { 'qg_taches.jsonl': bon }), copie([], { 'sous/qg_etat.jsonl': bon }), copie([], { 'restauration.txt': PHRASE })]) refuse(DEPOT, d);
  // la copie de nuit passe par la même porte, avec la liste du dépôt : ce réglage inventé n'y est pas
  const p = await pageSauvegarde('qg_etat', '', async () => Object.assign([BON.ligne], { total: 1 }), null);
  assert.deepEqual(p.lignes, [{ ...BON.ligne, valeur: { texte: RETIRE } }]);
});

test('réglages au complet : N sur N ; un manque, une liste vide, un fichier absent ou illisible = échec, sans recopier de texte', () => {
  const ok = lancer(DEPOT, 'reglages-sauvegarde', copie([{ cle: 'a', valeur: 1 }, BON.ligne]));
  assert.deepEqual([ok.code, ok.dit.trim()], [0, 'réglages privés : 1 sur 1 copiés tels quels']);
  const vide = mkdtempSync(join(tmpdir(), 'reglages-vide-'));
  for (const [ou, d] of [[DEPOT, copie([])], [DEPOT, vide], [DEPOT, copie([BON.ligne], { 'qg_etat.jsonl': JSON.stringify(BON.ligne) + '\n{"cle":"SECRETILLISIBLE' })], [depot({}), copie([BON.ligne])]]) {
    const r = lancer(ou, 'reglages-sauvegarde', d);
    assert.equal(r.code, 1, r.dit); assert.ok(!/SECRETILLISIBLE|exemple\.fr/.test(r.dit));
  }
  assert.deepEqual(reglagesManquants([BON.ligne], { ...BON.listes, 'tri.json': { empreinte: ALEA } }), ['tri.json']);
});

test('export lisible : le réglage douteux est retiré, même listé, et la relecture passe', async () => {
  const t = tableCSV('qg_etat', [BON.ligne]);
  assert.ok(!t.csv.includes('mot de passe') && t.csv.includes(RETIRE));
  const e = await exportTout({ tables: { qg_etat: [BON.ligne] } });
  assert.deepEqual(e.relu.ecarts.filter((/** @type {string} */ x) => /secret/.test(x)), []);
  assert.ok(String(e.fichiers['tables/qg_etat.csv']).includes(RETIRE));
});

test('une seule liste des textes : noms compris, au-delà de 12 niveaux', () => {
  let v = /** @type {any} */ ({ a: 'digicode 4B7291' }); for (let i = 0; i < 14; i++) v = { b: v };
  assert.ok(textesDe(v).includes('digicode 4B7291') && textesDe(v).includes('b'));
  assert.deepEqual(masquerLigne({ cle: 'reglages:x', valeur: v }).valeur, { texte: RETIRE }, 'non masqué à cette profondeur : retiré, jamais laissé à la relecture');
});

test('les vrais jeux chiffrés (clé des données de test) : tous exacts, donc copiés tels quels', (t) => {
  const vus = Object.keys(LISTES).flatMap((nom) => {
    const o = octetsDonnee(`reglages-${nom}`);
    return o ? [[nom, reglageExact({ cle: `reglages:${nom}:${LISTES[nom].empreinte}`, valeur: { texte: o.toString('utf8') } })]] : [];
  });
  if (!vus.length) return t.skip('clé QG_CLE_DONNEES_TEST absente');
  assert.deepEqual(vus.filter(([a, b]) => a !== b).map(([a]) => a), []);
  assert.equal(vus.length, Object.keys(LISTES).length);
});

test('sauvegarde.yml : compte rendu à la copie, refus avant « noter réussie », effacement seulement après une copie complète envoyée', () => {
  const y = readFileSync(join(RACINE, '.github/workflows/sauvegarde.yml'), 'utf8');
  assert.match(y, /node scripts\/reglages-sauvegarde\.mjs sauvegarde 2>&1 \| tee -a sauvegarde\/lecture\.txt \|\| true/);
  assert.match(y, /id: complete\n\s+run: node scripts\/verifier-secrets\.mjs sauvegarde && node scripts\/reglages-sauvegarde\.mjs sauvegarde\n/);
  assert.match(y, /id: gardee\n\s+if: [^\n]+\n\s+with:\n\s+name: sauvegarde-/);
  const i = y.indexOf('- name: Essai, puis retrait'), si = y.slice(i, y.indexOf('env:', i));
  assert.match(si, /if: \$\{\{ !cancelled\(\) && inputs\.allegement && inputs\.retrait && steps\.envoi\.outcome == 'success' && steps\.restauration\.outcome == 'success' && steps\.complete\.outcome == 'success' && steps\.gardee\.outcome == 'success' \}\}/);
  for (const id of ['envoi', 'restauration', 'complete', 'gardee']) { assert.ok(y.indexOf(`id: ${id}\n`) > 0 && y.indexOf(`id: ${id}\n`) < i, id); }
  assert.ok(y.indexOf('id: complete') < y.indexOf('- name: Noter la sauvegarde réussie'));
});
