// Lot textes-complets-1 (29/12/2026) : un texte de pièce rangé incomplet est remplacé par une lecture complète du robot Classement,
// à l'arrivée (pièce retéléchargée) ou depuis la mémoire du robot (cache-robot:lecture:pdf:<même empreinte>, même version de lecture).
// Un test au moins par cas de docs/lancements/LOT-textes-complets-1.json. Valeurs inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { depotMemoire } from '../api/_pieces.js';
import { rangerPiecesRobot, reparerTextes, MAX_REPARES } from '../api/_compta_pieces_robot.js';
import { chiffrer } from '../api/_compta_cache_robot.js';
import { CLE_TEXTE } from '../api/_compta_base.js';
import { reparerDepuisMemoire } from '../compta/preuves/pieces-classement.mjs';

const S = (n) => String(n).repeat(64).slice(0, 64), V = 'v0123456789abcde', LE = '2031-12-29T08:00:00.000Z';
const o = (d, x = {}) => ({ depot: d, porte: async () => ({ ok: true }), maintenant: () => LE, cle: Buffer.alloc(32, 7), ...x });
const INC = (t = 'début seul') => ({ nom: 'f.pdf', le: '2031-12-20T00:00:00.000Z', origine: 'ocr', complet: false, texte: t, tronque: false, longueur: t.length, par: 'robot Classement' });
const LEC = (x = {}) => ({ v: V, texte: 'Période du 01/10/2031 au 30/09/2032\fpage 2', relues: 2, nonLues: 0, vierges: 0, ...x });
const base = (paires) => { const d = depotMemoire(); return Promise.all(paires.map(([c, v]) => d.etatEcrire(c, v))).then(() => d); };
const T = (d, s) => d.etatLire(CLE_TEXTE + s);
const F = (s, x = {}) => ({ id: '01ABCDEFGHIJKLMNOPQRSTUVWXYZ012345', nom: 'f.pdf', modifie: '2031-12-28T00:00:00.000Z', sha256: s, texte: 'texte complet lu', ocr: true, complet: true, ...x });

test('cas 1 : texte rangé incomplet, lecture complète renvoyée après un nouveau téléchargement : remplacé, complet, masqué', async () => {
  const d = await base([[CLE_TEXTE + S(1), INC()]]);
  const r = await rangerPiecesRobot({ fichiers: [F(S(1), { texte: 'complet ; mot de passe : Zebre77x' })] }, o(d));
  assert.equal(r.ok, true); const t = await T(d, S(1));
  assert.equal(t.complet, true); assert.match(t.texte, /^complet ; mot de passe : ••••$/); assert.equal(t.origine, 'ocr');
});

test('cas 2 et 3 : texte rangé complet jamais réécrit ; incomplet gardé si la nouvelle lecture est encore incomplète', async () => {
  const d = await base([[CLE_TEXTE + S(1), { ...INC('A'), complet: true }], [CLE_TEXTE + S(2), INC('B')]]);
  await rangerPiecesRobot({ fichiers: [F(S(1)), F(S(2), { complet: false, id: '01ABCDEFGHIJKLMNOPQRSTUVWXYZ012346' })] }, o(d));
  assert.equal((await T(d, S(1))).texte, 'A'); assert.equal((await T(d, S(2))).texte, 'B'); assert.equal((await T(d, S(2))).complet, false);
});

test('cas 4 : réparation depuis la mémoire du robot, même version, aucune page non lue : texte complet rangé', async () => {
  const d = await base([[CLE_TEXTE + S(1), INC()], [`cache-robot:lecture:pdf:${S(1)}`, LEC()]]);
  const r = await reparerTextes(V, o(d)); const t = await T(d, S(1));
  assert.equal(r.repares, 1); assert.equal(t.complet, true); assert.equal(t.texte, LEC().texte); assert.equal(t.origine, 'ocr'); assert.equal(t.tronque, false);
  assert.equal(t.longueur, LEC().texte.length); assert.equal(t.nom, 'f.pdf'); assert.equal(t.le, LE);
  assert.equal((await reparerTextes(V, o(d))).repares, 0, 'second passage : rien');
});

test('cas 5 : lecture OCR : origine jamais « texte » ; lecture de PDF sans OCR : « texte »', async () => {
  for (const [x, attendu] of [[{ relues: 1 }, 'ocr'], [{ relues: 0, vierges: 1 }, 'ocr'], [{ relues: 0, vierges: 0 }, 'texte']]) {
    const d = await base([[CLE_TEXTE + S(1), INC()], [`cache-robot:lecture:pdf:${S(1)}`, LEC(x)]]);
    await reparerTextes(V, o(d)); assert.equal((await T(d, S(1))).origine, attendu, JSON.stringify(x));
  }
});

test('cas 6 : autre version, page non lue, sans texte ou illisible : rien écrit, compté non réparé', async () => {
  const mauvaises = [LEC({ v: 'autre' }), LEC({ nonLues: 1 }), LEC({ texte: '  ' }), LEC({ texte: undefined }), LEC({ nonLues: undefined }), LEC({ v: undefined }), 'x', null];
  const d = await base([...mauvaises.map((l, i) => [CLE_TEXTE + S(i + 1), INC()]), ...mauvaises.map((l, i) => [`cache-robot:lecture:pdf:${S(i + 1)}`, l]).filter(([, l]) => l !== null)]);
  const r = await reparerTextes(V, o(d));
  assert.equal(r.repares, 0); assert.equal(r.non_repares, mauvaises.length); assert.equal(r.autre_version, 1); assert.equal(r.pages_non_lues, 1);
  for (let i = 1; i <= mauvaises.length; i++) assert.equal((await T(d, S(i))).complet, false);
});

test('cas 7 : version absente ou illisible : aucune réparation, raison dite ; rangement des lectures inchangé', async () => {
  const d = await base([[CLE_TEXTE + S(1), INC()], [`cache-robot:lecture:pdf:${S(1)}`, LEC()]]);
  for (const v of [undefined, '', 'a b', 5, 'x'.repeat(101)]) { const r = await reparerTextes(v, o(d)); assert.equal(r.ok, false); assert.equal(r.raison, 'version-illisible'); }
  assert.equal((await T(d, S(1))).complet, false);
  const r = await rangerPiecesRobot({ fichiers: [F(S(2))], version_lecture: 'a b' }, o(d)); assert.equal(r.rangees, 1); assert.equal(r.reparation.raison, 'version-illisible');
});

test('cas 8 : lecture gardée de pièce jointe ou d\'export : jamais utilisée', async () => {
  const d = await base([[CLE_TEXTE + S(1), INC()], [`cache-robot:lecture:export:${S(1)}`, { v: V, texte: 'x' }], [`cache-robot:lecture:pj:${S(1)}`, { v: V, textes: [{ texte: 'x' }], complet: true, causes: [] }]]);
  const r = await reparerTextes(V, o(d)); assert.equal(r.repares, 0); assert.equal(r.sans_lecture, 1);
});

test('cas 9 : lecture gardée chiffrée : déchiffrée puis masquée ; clé changée ou chiffre abîmé : non réparé', async () => {
  const cle = Buffer.alloc(32, 7), lec = LEC({ texte: 'Période du 01/10/2031 au 30/09/2032 ; mot de passe : Zebre77x' });
  const d = await base([[CLE_TEXTE + S(1), INC()], [`cache-robot:lecture:pdf:${S(1)}`, { chiffre: chiffrer(lec, cle) }], [CLE_TEXTE + S(2), INC()], [`cache-robot:lecture:pdf:${S(2)}`, { chiffre: chiffrer(lec, cle).slice(0, -8) + 'AAAAAAAA' }]]);
  let r = await reparerTextes(V, o(d, { cle: Buffer.alloc(32, 8) })); assert.equal(r.repares, 0); assert.equal(r.non_repares, 2);
  r = await reparerTextes(V, o(d)); assert.equal(r.repares, 1);
  const t = await T(d, S(1)); assert.match(t.texte, /mot de passe : ••••$/); assert.ok(!t.texte.includes('Zebre77x')); assert.equal((await T(d, S(2))).complet, false);
  r = await reparerTextes(V, o(d, { cle: null })); assert.equal(r.repares, 0);
});

test('cas 10 : texte complet rangé par un autre chemin pendant la réparation : jamais écrasé', async () => {
  const d = await base([[CLE_TEXTE + S(1), INC()], [`cache-robot:lecture:pdf:${S(1)}`, LEC()]]);
  const lire = d.etatLireMaj.bind(d);
  d.etatLireMaj = async (c) => { const x = await lire(c); await d.etatEcrire(CLE_TEXTE + S(1), { ...INC('autre chemin'), complet: true }); return x; };
  const r = await reparerTextes(V, o(d)); assert.equal(r.repares, 0); assert.equal(r.deja_complets, 1); assert.equal((await T(d, S(1))).texte, 'autre chemin');
});

test('cas 11 : plus de textes à réparer que la limite d\'un appel : limite réparée, reste dit', async () => {
  const n = MAX_REPARES + 3, d = await base(Array.from({ length: n }, (_, i) => { const s = i.toString(16).padStart(64, '0'); return [[CLE_TEXTE + s, INC()], [`cache-robot:lecture:pdf:${s}`, LEC()]]; }).flat());
  let r = await reparerTextes(V, o(d)); assert.equal(r.repares, MAX_REPARES); assert.equal(r.restants, 3);
  r = await reparerTextes(V, o(d)); assert.equal(r.repares, 3); assert.equal(r.restants, 0);
});

test('cas 12 : coût : seuls version et pages non lues des lectures gardées lus avant le texte ; textes restants jamais relus en entier', async () => {
  const d = await base([[CLE_TEXTE + S(1), INC()], [`cache-robot:lecture:pdf:${S(1)}`, LEC({ v: 'autre' })], [CLE_TEXTE + S(2), { ...INC(), complet: true }]]);
  const lus = []; const p = d.etatPlusieurs?.bind(d), l = d.etatLire.bind(d);
  d.etatPlusieurs = async (cs) => { lus.push(...cs); return p ? p(cs) : new Map(await Promise.all(cs.map(async (c) => [c, await l(c)]))); };
  d.etatLire = async (c) => { lus.push(c); return l(c); };
  const r = await reparerTextes(V, o(d)); assert.equal(r.autre_version, 1);
  assert.ok(!lus.some((c) => c.startsWith('cache-robot:')), 'aucune lecture gardée lue en entier'); assert.ok(!lus.includes(CLE_TEXTE + S(2)));
});

test('cas 13 : page jugée vierge, aucune page non lue : lecture complète (règle du robot inchangée)', async () => {
  const d = await base([[CLE_TEXTE + S(1), INC()], [`cache-robot:lecture:pdf:${S(1)}`, LEC({ vierges: 1 })]]);
  assert.equal((await reparerTextes(V, o(d))).repares, 1); assert.equal((await T(d, S(1))).complet, true);
});

test('cas 14 : effet : la pièce n\'est plus « texte incomplet » pour les charges d\'avance', async () => {
  const { texteDe } = await import('../compta/preuves/charges-avance.js');
  const d = await base([[CLE_TEXTE + S(1), INC()], [`cache-robot:lecture:pdf:${S(1)}`, LEC()]]);
  assert.equal(texteDe({}, await T(d, S(1)), 1).raison, 'texte incomplet');
  await reparerTextes(V, o(d)); assert.equal(texteDe({}, await T(d, S(1)), 1).raison, null);
});

test('pannes : base en panne : rien écrit, raison dite ; porte fermée : rien écrit ; robot : appel en panne écrit au journal et continue', async () => {
  const d = await base([[CLE_TEXTE + S(1), INC()], [`cache-robot:lecture:pdf:${S(1)}`, LEC()]]);
  d.etatIncomplets = async () => { throw new Error('base 503'); };
  let r = await reparerTextes(V, o(d)); assert.equal(r.ok, false); assert.equal(r.raison, 'base-indisponible');
  const d2 = await base([[CLE_TEXTE + S(1), INC()], [`cache-robot:lecture:pdf:${S(1)}`, LEC()]]);
  r = await reparerTextes(V, o(d2, { porte: async () => { throw new Error('sauvegarde trop vieille'); } })); assert.equal(r.ok, false); assert.equal(r.raison, 'ecriture-fermee'); assert.equal((await T(d2, S(1))).complet, false);
  const log = []; const appels = [];
  let x = await reparerDepuisMemoire(V, async (q, c) => { appels.push([q, c]); throw new Error('402'); }, (l) => log.push(l));
  assert.equal(x, null); assert.match(log[0], /réparation des textes non faite/); assert.deepEqual(appels[0], ['op=piecesrobot', { fichiers: [], version_lecture: V }]);
  x = await reparerDepuisMemoire(V, async () => ({ ok: true, reparation: { ok: true, repares: 2, non_repares: 1, autre_version: 1, pages_non_lues: 0, sans_lecture: 0, deja_complets: 0, restants: 0 } }), (l) => log.push(l));
  assert.match(log[1], /textes réparés depuis la mémoire : 2 ; non réparés : 1 \(autre version 1/); assert.ok(!/[a-f0-9]{64}/.test(log.join(' ')));
});
