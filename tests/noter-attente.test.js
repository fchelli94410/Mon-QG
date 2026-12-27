// Lot noter-secours-1 : pièces déjà lues rangées par ajout (api/_compta_noter_attente.js), robot (compta/garde/noter.mjs). Données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { depotMemoire } from '../api/_pieces.js';
import { clePiece } from '../api/_verite.js';
import { opAutorisee, ACCES_COMPTA } from '../api/_compta_acces.js';
import * as serveur from '../api/_compta_noter_attente.js';
import * as robot from '../compta/garde/noter.mjs';

const { noterAttente, empreinteEnvoi, codeRefus, ARRETS, REFUS, NOMBRES } = serveur;
const DATE = '2026-03-02T10:00:00Z', TEMOIN = 'VendeurTemoin', K = (/** @type {string} */ id, an = 2026) => `base-pieces:lmnp:${an}:${id}`, INDEX = 'base-pieces-index:lmnp:2026';
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const piece = (/** @type {number} */ i, plus = {}) => ({ type: 'facture', vendeur: TEMOIN, preuve: `Facture ${i} total payé`, numero: `F-${i}`, date: '2026-02-10', montant: `${100 + i},00`, devise: 'EUR', theme: 'entretien', remarque: null, page: 1, ...plus });

/** base jouée : fichiers lus par le robot, liste suivie, envoi 1 @param {{ id: string, pieces: any[], sha?: string, texte?: string }[]} fichiers */
function monde(fichiers, { deposer = true } = {}) {
  const d = depotMemoire(), dates = new Map(fichiers.map((f) => [f.id, DATE]));
  d.etat.set('pieces-liste:lmnp:2026', { fichiers: fichiers.map((f) => ({ id: f.id, nom: `${TEMOIN} ${f.id}.pdf`, dossier: 'X/BienB/2026', modifie: DATE, bien: 'bienb' })), docs: {}, biens: [{ id: 'bienb', nom: 'Bien B' }] });
  for (const f of fichiers) {
    const e = f.sha || sha(f.id), cents = f.pieces.map((p) => Math.round(Number(String(p.montant).replace(',', '.')) * 100));
    d.etat.set('piece-robot:' + f.id, { sha: e });
    const p = d.etat.get(clePiece(e)) || { sha: e, noms: [], texte: true, montants: [], fichiers: {}, robot: {} };
    p.montants.push(...cents); p.noms.push(`${TEMOIN} ${f.id}.pdf`); p.fichiers[f.id] = DATE; p.robot[f.id] = DATE; d.etat.set(clePiece(e), p);
    d.etat.set('texte-piece:' + e, { origine: 'texte', texte: f.texte || f.pieces.map((x) => `Facture ${x.numero} du ${String(x.date).split('-').reverse().join('/')} total ${x.montant} EUR`).join('\n') });
  }
  const envoi = { domaine: 'lmnp', an: 2026, nb_fichiers: fichiers.length, nb_pieces: fichiers.reduce((n, f) => n + f.pieces.length, 0), fichiers: fichiers.map(({ id, pieces }) => ({ id, pieces })) };
  if (deposer) d.etat.set('a-noter:lmnp:2026:1', envoi);
  let n = 0; const pauses = /** @type {number[]} */ ([]);
  const o = { depot: d, porte: async () => ({ ok: true }), lireDate: async (/** @type {string} */ id) => String(dates.get(id)), pause: async (/** @type {number} */ ms) => { pauses.push(ms); }, maintenant: () => new Date(Date.UTC(2026, 11, 27, 1, 0, n++)).toISOString() };
  const lancer = (/** @type {string} */ mode, plus = {}, options = {}) => noterAttente({ mode, an: 2026, lot: 1, ...(mode === 'ranger' ? { envoi: empreinteEnvoi(d.etat.get('a-noter:lmnp:2026:1') ?? null) } : {}), ...plus }, { ...o, ...options });
  const photo = () => JSON.stringify([...d.etat].sort(([a], [b]) => (a < b ? -1 : 1)));
  return { d, dates, envoi, lancer, photo, pauses };
}
const n2 = () => [{ id: 'A1', pieces: [piece(1)] }, { id: 'A2', pieces: [piece(2), piece(3)] }];

test('essai à blanc : mêmes contrôles et mêmes nombres, rien d’écrit ; puis rangé, relu, index tenu ; liens et verdicts intacts', async () => {
  const m = monde(n2());
  for (const c of ['base-liens:2026', 'base-ecarts:2026']) m.d.etat.set(c, { temoin: c });
  m.d.etat.set('base-banque:2026', { maj: 'x', lignes: [{ id: 'l1', montant: -10100, date: '2026-02-10', libelle: 'x' }] });
  const avant = m.photo(), e = /** @type {any} */ (await m.lancer('essayer'));
  assert.equal(m.photo(), avant);
  assert.deepEqual([e.ok, e.etat, e.nombres.fichiers, e.nombres.prets, e.nombres.pieces_pretes, e.nombres.montants_verifies, e.nombres.ranges], [true, 'essai', 2, 2, 3, 3, 0]);
  const r = /** @type {any} */ (await m.lancer('ranger', { envoi: e.envoi }));
  assert.deepEqual([r.ok, r.etat, r.nombres.ranges, r.nombres.pieces_rangees, r.nombres.prets, r.refus], [true, 'range', 2, 3, 2, {}]);
  assert.deepEqual(m.d.etat.get(INDEX).ids, ['A1', 'A2']); assert.deepEqual(m.d.etat.get(INDEX).nb, { A1: 1, A2: 2 });
  assert.equal(m.d.etat.get(K('A2')).pieces[1].montant, 10300); assert.equal(m.d.etat.get(K('A1')).empreinte, sha('A1'));
  for (const c of ['base-liens:2026', 'base-ecarts:2026']) assert.deepEqual(m.d.etat.get(c), { temoin: c });
  const nouvelles = new Set([K('A1'), K('A2'), INDEX]);
  assert.deepEqual(JSON.parse(m.photo()).filter((/** @type {any} */ [c]) => !nouvelles.has(c)), JSON.parse(avant));
});

test('relancé : déjà rangé, ni réécrit ni redaté ; coupé au milieu : la suite s’ajoute, l’index est complété sans rien perdre', async () => {
  const m = monde(n2()); await m.lancer('ranger'); const fige = m.photo();
  const r = /** @type {any} */ (await m.lancer('ranger')); assert.equal(m.photo(), fige);
  assert.deepEqual([r.ok, r.nombres.deja, r.nombres.ranges, r.nombres.index_completes], [true, 2, 0, 0]);
  // passage coupé : A1 rangé, absent de l'index ; un autre fichier y est déjà inscrit
  const a1 = structuredClone(m.d.etat.get(K('A1'))); m.d.etat.delete(K('A2')); m.d.etat.set(INDEX, { ids: ['Z9'], nb: { Z9: 4 }, maj: 'x' });
  const s = /** @type {any} */ (await m.lancer('ranger'));
  assert.deepEqual([s.ok, s.nombres.deja, s.nombres.ranges, s.nombres.index_completes], [true, 1, 1, 1]);
  assert.deepEqual(m.d.etat.get(K('A1')), a1); assert.deepEqual(m.d.etat.get(INDEX).ids.sort(), ['A1', 'A2', 'Z9']); assert.deepEqual(m.d.etat.get(INDEX).nb, { Z9: 4, A2: 2, A1: 1 });
  // base qui coupe après la première pièce : erreur dite, puis reprise
  const c = monde(n2()), vrai = c.d.etatEcrireSi; let k = 0;
  c.d.etatEcrireSi = async (/** @type {any} */ ...a) => { if (++k === 2) throw new Error(TEMOIN); return /** @type {any} */ (vrai)(...a); };
  assert.deepEqual(await c.lancer('ranger'), { ok: false, etat: 'base-muette' }); assert.ok(c.d.etat.has(K('A1'))); assert.ok(!c.d.etat.has(INDEX));
  const t = /** @type {any} */ (await c.lancer('ranger')); assert.deepEqual([t.ok, t.nombres.deja, t.nombres.ranges], [true, 1, 1]); assert.deepEqual(c.d.etat.get(INDEX).ids.sort(), ['A1', 'A2']);
});

test('écritures au même moment : jamais par-dessus une autre valeur, ni une pièce ni l’index', async () => {
  const m = monde(n2()), vrai = m.d.etatEcrireSi; let index = 0;
  m.d.etatEcrireSi = async (/** @type {string} */ c, /** @type {any} */ v, /** @type {any} */ maj) => {
    if (c === K('A1')) await m.d.etatEcrire(c, { fichier: 'A1', lu_le: 'autre', pieces: [] });
    if (c === INDEX && ++index === 1) await m.d.etatEcrire(c, { ids: ['Z9'], nb: { Z9: 4 }, maj: 'x' });
    return vrai(c, v, maj);
  };
  const r = /** @type {any} */ (await m.lancer('ranger'));
  assert.deepEqual([r.ok, r.refus, r.nombres.ranges], [false, { concurrent: 1 }, 1]);
  assert.equal(m.d.etat.get(K('A1')).lu_le, 'autre'); assert.deepEqual(m.d.etat.get(INDEX).ids, ['Z9', 'A2']);
  const i = monde(n2()); i.d.etat.set(INDEX, { casse: true }); assert.deepEqual(await i.lancer('ranger'), { ok: false, etat: 'index-illisible' }); assert.deepEqual(i.d.etat.get(INDEX), { casse: true });
  assert.ok(!i.d.etat.has(K('A1')));
});

test('fichier changé (la liste gardée est ancienne), jamais lu, effacé ou sans date : refusé, les autres continuent', async () => {
  const m = monde([...n2(), { id: 'A3', pieces: [piece(4)] }, { id: 'A4', pieces: [piece(5)] }]);
  m.dates.set('A1', '2026-05-01T00:00:00Z'); m.d.etat.delete('piece-robot:A3'); m.dates.set('A4', '');
  const r = /** @type {any} */ (await m.lancer('ranger'));
  assert.deepEqual([r.ok, r.refus, r.nombres.ranges], [false, { 'date-illisible': 1, modifie: 1, 'jamais-lu': 1 }, 1]);
  assert.deepEqual([...m.d.etat.keys()].filter((c) => c.startsWith('base-pieces:')), [K('A2')]);
});

test('montant ou date absents du texte, bien inconnu, hors liste : refus de l’outil d’origine, en code', async () => {
  const m = monde([...n2(), { id: 'A3', pieces: [piece(4)] }, { id: 'A4', pieces: [piece(5, { bien: 'inconnu' })] }, { id: 'A5', pieces: [piece(6)] }]);
  m.d.etat.get(clePiece(sha('A1'))).montants = [999]; m.d.etat.get('texte-piece:' + sha('A3')).texte = 'sans date 104,00';
  m.d.etat.get('pieces-liste:lmnp:2026').fichiers.pop();
  const r = /** @type {any} */ (await m.lancer('essayer')); assert.deepEqual(r.refus, { montant: 1, 'date-piece': 1, bien: 1, 'hors-liste': 1 }); assert.equal(r.nombres.prets, 1);
});

test('déjà rangé autrement, sous une année voisine, ou même facture sous deux fichiers : jamais rangé une deuxième fois', async () => {
  const m = monde(n2()); await m.lancer('ranger');
  m.d.etat.get(K('A1')).pieces[0].montant = 1; const fige = structuredClone(m.d.etat.get(K('A1')));
  assert.deepEqual(/** @type {any} */ (await m.lancer('ranger')).refus, { different: 1 }); assert.deepEqual(m.d.etat.get(K('A1')), fige);
  for (const an of [2025, 2027]) { const v = monde(n2()); v.d.etat.set(K('A1', an), { fichier: 'A1', empreinte: 'x', pieces: [] }); assert.deepEqual(/** @type {any} */ (await v.lancer('ranger')).refus, { 'autre-annee': 1 }); assert.ok(!v.d.etat.has(K('A1'))); }
  /** deux fichiers dans un envoi @param {any} a @param {any} b @param {any} [s] */
  const deux = async (a, b, s) => { const x = monde([{ id: 'S1', pieces: [piece(1, a)], sha: s }, { id: 'S2', pieces: [piece(1, b)], sha: s }]), r = /** @type {any} */ (await x.lancer('ranger')); return [r.refus, r.nombres.ranges, r.nombres.sans_numero]; };
  assert.deepEqual(await deux({}, {}, sha('meme')), [{ copie: 1 }, 1, 0]);
  assert.deepEqual(await deux({}, {}), [{ 'copie-possible': 1 }, 1, 0]);
  assert.deepEqual(await deux({ numero: null }, {}), [{ 'copie-possible': 1 }, 1, 1]); // scan sans numéro d'abord
  assert.deepEqual(await deux({}, { numero: null }), [{ 'copie-possible': 1 }, 1, 0]);
  assert.deepEqual(await deux({ numero: 'FR-12' }, { numero: 'fr 12', vendeur: 'Autre écriture' }), [{ 'copie-possible': 1 }, 1, 0]);
  assert.deepEqual(await deux({ numero: 'F-1' }, { numero: 'F-2' }), [{}, 2, 0]);
  const y = monde([{ id: 'S2', pieces: [piece(1)] }]); y.d.etat.set(K('S1', 2025), { fichier: 'S1', empreinte: 'x', pieces: [{ date: '2026-02-10', montant: 10100, numero: null }] });
  assert.deepEqual(/** @type {any} */ (await y.lancer('ranger')).refus, { 'copie-possible': 1 });
});

test('envoi tronqué, vide, d’une autre année ou d’un autre domaine, trop long, avec une empreinte, changé depuis l’essai : refusé en entier', async () => {
  const cas = /** @type {[string, (v: any) => any][]} */ ([
    ['rien-a-ranger', () => null], ['envoi-tronque', (v) => { v.fichiers.pop(); return v; }], ['envoi-tronque', (v) => { v.fichiers[1].pieces.pop(); return v; }], ['envoi-tronque', (v) => ({ ...v, fichiers: [], nb_fichiers: 0, nb_pieces: 0 })],
    ['envoi-invalide', (v) => ({ ...v, an: 2025 })], ['envoi-invalide', (v) => ({ ...v, domaine: 'fci' })], ['envoi-invalide', (v) => { v.fichiers[0].empreinte = sha('A1'); return v; }], ['envoi-invalide', () => 'texte'],
    ['envoi-invalide', (v) => { v.fichiers[0].id = 'A2'; return v; }], ['envoi-invalide', (v) => { v.fichiers[0].id = 'x:y'; return v; }],
    ['envoi-invalide', (v) => ({ ...v, nb_fichiers: 81, nb_pieces: 81, fichiers: Array.from({ length: 81 }, (_, i) => ({ id: 'B' + i, pieces: [piece(i)] })) })]]);
  for (const [code, f] of cas) for (const mode of ['essayer', 'ranger']) {
    const m = monde(n2()), v = f(structuredClone(m.envoi)); if (v === null) m.d.etat.delete('a-noter:lmnp:2026:1'); else m.d.etat.set('a-noter:lmnp:2026:1', v);
    const avant = m.photo(); assert.deepEqual(await m.lancer(mode, mode === 'ranger' ? { envoi: '0'.repeat(16) } : {}), { ok: false, etat: code }, code); assert.equal(m.photo(), avant);
  }
  const m = monde(n2()); assert.deepEqual(await m.lancer('ranger', { envoi: '0'.repeat(16) }), { ok: false, etat: 'envoi-change' });
  for (const x of [{ envoi: undefined }, { an: 1999 }, { lot: 0 }, { lot: '1' }, { mode: 'effacer' }]) assert.deepEqual(await m.lancer('ranger', x), { ok: false, etat: 'demande-inconnue' });
  assert.deepEqual(await noterAttente(null, {}), { ok: false, etat: 'demande-inconnue' });
  const { fichiers, ...reste } = m.envoi; assert.equal(empreinteEnvoi({ fichiers, ...reste }), empreinteEnvoi(m.envoi), 'ordre des clés de la base sans effet');
});

test('pannes : sauvegarde ancienne, liste absente, OneDrive muet, base muette : arrêt avant toute écriture, sans message', async () => {
  const arret = async (/** @type {string} */ code, /** @type {any} */ options, /** @type {(m: any) => void} */ prep = () => {}) => { const m = monde(n2()); prep(m); const avant = m.photo(); for (const mode of ['essayer', 'ranger']) assert.deepEqual(await m.lancer(mode, {}, options), { ok: false, etat: code }); assert.equal(m.photo(), avant); return m; };
  const panne = async () => { throw new Error(TEMOIN); };
  await arret('sauvegarde', { porte: panne }); await arret('liste-absente', {}, (m) => m.d.etat.delete('pieces-liste:lmnp:2026'));
  const m = await arret('onedrive-muet', { lireDate: panne }); assert.ok(m.pauses.length >= 2);
  await arret('base-muette', {}, (x) => { x.d.etatPrefixe = panne; });
  let n = 0; const h = monde(n2()); assert.equal(/** @type {any} */ (await h.lancer('essayer', {}, { lireDate: async () => { if (n++ < 2) throw new Error('503'); return DATE; } })).ok, true);
});

test('réponse : codes et nombres des listes fermées, jamais un nom, un id ni un montant', async () => {
  const m = monde([...n2(), { id: 'IDPRIVE', pieces: [piece(77, { bien: TEMOIN })] }]);
  for (const mode of ['essayer', 'ranger']) { const t = JSON.stringify(await m.lancer(mode)); for (const x of [TEMOIN, 'IDPRIVE', 'A1', '10100', 'pdf']) assert.ok(!t.includes(x), x); }
  assert.equal(codeRefus(`${TEMOIN} imprévu`), 'autre'); assert.equal(codeRefus(`pièce 1 : type hors liste (${TEMOIN})`), 'autre');
  assert.deepEqual([robot.ARRETS, robot.REFUS, robot.NOMBRES], [ARRETS, REFUS, NOMBRES]);
});

test('accès : robot « noter » de main seulement, une seule op ; POST avant tout jeton OneDrive', () => {
  const ref = (/** @type {string} */ f, b = 'main') => `x/y/.github/workflows/${f}@refs/heads/${b}`;
  assert.equal(opAutorisee('noterattente', ref('compta-noter.yml')), true);
  for (const x of [ref('compta-noter.yml', 'autre'), ref('compta-classement.yml'), ref('compta-journal.yml'), ref('compta-acces.yml'), '']) assert.equal(opAutorisee('noterattente', x), false);
  for (const op of Object.keys(ACCES_COMPTA)) if (op !== 'noterattente') assert.equal(opAutorisee(op, ref('compta-noter.yml')), false, op);
  const route = readFileSync(new URL('../api/compta.js', import.meta.url), 'utf8'), i = route.indexOf("op === 'noterattente'");
  assert.ok(i > route.indexOf('opAutorisee(op, ') && i < route.indexOf('jetonServeur('));
  const y = readFileSync(new URL('../.github/workflows/compta-noter.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(y, /schedule:|push:|pull_request|secrets\./); assert.match(y, /if: github\.ref == 'refs\/heads\/main'/); assert.match(y, /group: compta-secours/);
  assert.ok(y.indexOf('secours.mjs --pret') < y.indexOf('garde/noter.mjs --mode')); assert.doesNotMatch(y.slice(y.indexOf('run: node compta/garde')), /\$\{\{/);
});

test('robot : secours pas prêt, version changée, réponse coupée ou inconnue, panne redemandée ; journal sans donnée privée', async () => {
  const V = 'a'.repeat(40), nombres = { ...Object.fromEntries(NOMBRES.map((k) => [k, 0])), fichiers: 2, prets: 2 }, bon = { ok: true, etat: 'essai', envoi: '0123456789abcdef', nombres, refus: {} };
  const lancer = async (/** @type {any[]} */ reponses, plus = {}, attendue = V) => {
    const l = /** @type {string[]} */ ([]); let n = 0;
    const code = await robot.passage({ mode: 'essayer', an: '2026', lot: '1', ...plus }, { attendue, log: (x) => l.push(x), pause: async () => {}, appel: /** @type {any} */ (async () => { const r = reponses[Math.min(n++, reponses.length - 1)]; if (r instanceof Error) throw r; return { statut: 200, version: V, ...r }; }) });
    return { code, l: l.join('\n'), n };
  };
  assert.equal((await lancer([{ corps: bon }])).code, 0); assert.match((await lancer([{ corps: bon }])).l, /envoi 0123456789abcdef, fichiers 2/);
  assert.deepEqual(await lancer([{ corps: bon }], {}, ''), { code: 1, l: 'refus : secours-pas-pret', n: 0 });
  assert.equal((await lancer([{ corps: bon, version: 'b'.repeat(40) }])).l, 'refus : version-changee');
  assert.equal((await lancer([{ corps: bon }], { mode: 'ranger', envoi: 'x' })).l, 'refus : demande-inconnue');
  assert.deepEqual(await lancer([{ corps: null }]), { code: 1, l: 'refus : secours-muet', n: 3 }); assert.equal((await lancer([new Error(TEMOIN), { corps: { etat: 'onedrive-muet' } }, { corps: bon }])).code, 0);
  assert.deepEqual(await lancer([{ corps: { ok: false, etat: 'envoi-tronque' } }]), { code: 1, l: 'refus : envoi-tronque', n: 1 });
  for (const c of [{ ...bon, etat: TEMOIN }, { ...bon, etat: 'range' }, { ...bon, envoi: TEMOIN }, { ...bon, nombres: { ...nombres, prets: TEMOIN } }, { ...bon, refus: { montant: TEMOIN } }, { ok: true }, [], 'x']) assert.equal((await lancer([{ corps: c }])).l, 'refus : reponse-inconnue');
  const r = await lancer([{ corps: { ...bon, ok: false, nombres: { ...nombres, prets: 1 }, refus: { [TEMOIN]: 1 } } }]); assert.equal(r.code, 1); assert.match(r.l, /refuses autre : 1/); assert.ok(!r.l.includes(TEMOIN));
  assert.equal((await lancer([{ corps: { ...bon, nombres: { ...nombres, prets: 1 } } }])).code, 1, 'un fichier non compté ne passe jamais en vert');
  assert.equal((await lancer([{ statut: 400, corps: {} }])).l, 'refus : secours-pas-a-jour'); assert.equal((await lancer([{ statut: 403, corps: {} }])).l, 'refus : robot-refuse');
});
