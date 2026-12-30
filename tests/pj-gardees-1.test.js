// Lot pj-gardees-1 (cas : docs/lancements/LOT-pj-gardees-1.json) : pièces jointes des mails du robot « Classement », rangées dès qu'elles sont lues,
// jamais prises deux fois, et passage qui va au bout quand la place est prise. Vrai robot des pièces, vraie mémoire, vrai plafond ; tout est inventé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PREFIXE, repondreCacheRobot } from '../api/_compta_cache_robot.js';
import { cleLecture, clePJ, creerCache, sha256 } from '../compta/preuves/cache-robot.js';
import { etapePieces, placeFacultative } from '../compta/preuves/pieces-classement.mjs';
import { plafond } from '../compta/preuves/plafond.js';

const CLE = Buffer.alloc(32, 7), porte = async () => ({ ok: true }), MO = 1e6;
function depotMemoire() {
  const m = new Map();
  return { m, async etatPlusieurs(/** @type {string[]} */ cles) { return new Map(cles.map((c) => [c, m.has(c) ? structuredClone(m.get(c)) : null])); }, async etatEcrirePlusieurs(/** @type {[string, any][]} */ ps) { for (const [c, v] of ps) m.set(c, structuredClone(v)); } };
}
/** pièces jointes : id → { contenu, ko, ext } ; lignes : id → pièces de ses mails */
const L = (/** @type {string} */ id, /** @type {number} */ montant) => ({ id: `ca|${sha256(Buffer.from(id))}|1#0`, nom: id, date: '2025-04-10', montant: -montant, libelle: `CB ${id}`, regle: 'r1' });
const monde = (/** @type {Record<string, any>} */ pjs, /** @type {Record<string, string[]>} */ lignes, montants = /** @type {Record<string, number>} */ ({})) => ({ pjs, lignes, attendues: Object.keys(lignes).map((id) => L(id, montants[id] || 999)) });

const nomDe = (/** @type {any} */ w, /** @type {string} */ id) => w.attendues.find((/** @type {any} */ a) => a.id === id).nom;
class Coupure extends Error {}
/** un passage du vrai robot @param {any} w @param {any} depot @param {{ accorde?: number, coupeA?: number, panne?: (q: URLSearchParams, corps: any) => any, sansCache?: boolean, lecture?: string, sansPlace?: boolean }} [o] */
async function passage(w, depot, { accorde = 0, coupeA = 0, panne = () => undefined, sansCache = false, lecture = 'lec-1' } = {}) {
  /** @type {string[]} */ const contenus = [], empreintes = [], ops = [], journal = [];
  let hebergement = 0, lus = 0, recherche = /** @type {any} */ (null);
  const chemin = accorde ? join(mkdtempSync(join(tmpdir(), 'pj-')), 'accord.json') : undefined;
  if (chemin) writeFileSync(chemin, JSON.stringify({ accorde: accorde * MO, appel: 5 * MO, hebergement: 0, base: 0, enVol: 0, nuit: false }));
  const garde = plafond({ chemin, dire: (x) => journal.push(x), sortir: () => { throw new Coupure('arrêt au plafond'); } });
  const repondre = async (/** @type {string} */ q, /** @type {any} */ corps) => {
    const u = new URLSearchParams(q), op = String(u.get('op')), p = panne(u, corps); ops.push(op);
    if (p !== undefined) return p;
    if (op === 'cacherobot') return JSON.parse(JSON.stringify(await repondreCacheRobot(corps, { depot, porte, cle: CLE })));
    if (op === 'piecesbiens') return { ok: true, pieces: [], horsNom: [], dossiersEnErreur: 0, dossiersNonLus: 0 };
    if (op === 'piecesrobot') return { ok: true, rangees: 0, refusees: 0, non_relues: 0, textes_gardes: 0 };
    if (op === 'recherchepapier') { recherche = corps.resultat; return { ok: true, lignes: corps.resultat.lignes.length }; }
    if (op === 'mailspieces') return { ok: true, coupes: 'taille', resultats: corps.lignes.map((/** @type {any} */ l) => ({ id: l.id, mails: 1, avecMontant: 0, complet: false, completSiLues: true, aLire: w.lignes[nomDe(w, l.id)].map((/** @type {string} */ x) => ({ m: `M-${x}`, pj: x, ext: w.pjs[x].ext || 'pdf', ko: w.pjs[x].ko, genre: 'fichier' })) })) };
    if (op === 'mailpj') {
      const x = String(u.get('pj')), o = Buffer.from(w.pjs[x].contenu);
      if (u.get('empreinte') === '1') { empreintes.push(x); return { ok: true, empreinte: sha256(o), parties: 1 }; }
      if (coupeA && contenus.length === coupeA) throw new Coupure('coupé net');
      const parties = w.pjs[x].parties || 1; if (Number(u.get('partie')) === 0) contenus.push(x);
      hebergement += w.pjs[x].ko * 1024 / parties;
      const part = Math.ceil(o.length / parties), i = Number(u.get('partie'));
      return { ok: true, empreinte: w.pjs[x].annonce || sha256(o), parties, contenu: o.subarray(i * part, (i + 1) * part).toString('base64') };
    }
    return { ok: false, erreur: `op inattendue ${op}` };
  };
  let relancables = 0;
  const appel = async (/** @type {string} */ q, /** @type {any} */ corps, /** @type {boolean} */ seul = false) => {
    if (q.startsWith('op=mailpj') && seul !== true) relancables++;
    await garde.place(); let r;
    try { r = await repondre(q, corps); return r; } finally { garde.rendre({ mesure: 1000, statut: 200, hebergement }); }
  };
  const place = placeFacultative({ appel, place: garde });
  const cache = creerCache({ appel: place.appelMemoire, sansCache });
  let ep = /** @type {any} */ (null), arret = null;
  try {
    ep = await etapePieces({ an: 2025, attendues: w.attendues, inter: { piecesBiens: {} }, appel, cache, place, versions: { lecture, fouille: 'req-1' }, log: (l) => journal.push(l), horloge: () => Date.parse('2026-12-21T08:00:00Z'), delais: { recherche: { pauses: [] } },
      lecteurs: { pdf: () => ({ texte: '', relues: 0, nonLues: 0 }), pj: (o) => { lus++; return { textes: [{ texte: o.toString('utf8'), export: false }], complet: true, causes: [] }; } } });
  } catch (e) { arret = /** @type {Error} */ (e); }
  const etat = Object.fromEntries((recherche?.lignes || []).map((/** @type {any} */ l) => [nomDe(w, l.id), l.etat]));
  return { contenus, empreintes, ops, journal, lus, etat, recherche, arret, ep, cache, relancables };
}
const lues = (/** @type {any} */ depot) => [...depot.m.keys()].filter((k) => k.startsWith(`${PREFIXE}lecture:pj:`)).length;
const N = (/** @type {number} */ n, ko = 100) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`P${i}`, { contenu: `pièce inventée ${i}`, ko: ko + i }]));

test('PJ-1 : passage coupé net à la 8e pièce, bien avant 50 : les 7 lues sont en base ; le suivant ne les reprend pas et finit', async () => {
  const pjs = N(20), w = monde(pjs, { A: Object.keys(pjs) }), depot = depotMemoire();
  // une coupure nette = le programme s'arrête : ici, la 8e demande et toutes les suivantes échouent
  let coupe = false;
  const p1 = await passage(w, depot, { panne: (u) => { if (u.get('op') === 'mailpj' && u.get('pj') === 'P7') coupe = true; if (coupe) throw new Coupure('coupé'); } });
  assert.deepEqual(p1.contenus, ['P0', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6']); assert.equal(lues(depot), 7);
  const p2 = await passage(w, depot); assert.equal(p2.contenus.length, 13); assert.ok(!p2.contenus.some((x) => p1.contenus.includes(x))); assert.equal(p2.etat.A, 'aucune-piece'); assert.equal(lues(depot), 20);
  const p3 = await passage(w, depot); assert.deepEqual([p3.contenus, p3.empreintes, p3.lus], [[], [], 0]); assert.deepEqual(p3.etat, p2.etat);
});

test('PJ-2 : même pièce à trois mails : un contenu, deux empreintes, une lecture ; pièce seule de sa taille : aucune empreinte demandée', async () => {
  const même = { contenu: 'facture inventée 12,34', ko: 50 }, w = monde({ X1: même, X2: même, X3: même, S: { contenu: 'autre', ko: 51 } }, { A: ['X1'], B: ['X2'], C: ['X3'], D: ['S'] }, { B: 1234 }), depot = depotMemoire();
  const p = await passage(w, depot); assert.deepEqual([p.contenus, p.empreintes, p.lus], [['X1', 'S'], ['X2', 'X3'], 2]);
  assert.deepEqual(p.etat, { A: 'aucune-piece', B: 'montant-dans-un-mail', C: 'aucune-piece', D: 'aucune-piece' });
  const q = await passage(w, depot); assert.deepEqual([q.contenus, q.empreintes], [[], []]); assert.deepEqual(q.etat, p.etat);
  // sans mémoire : chaque pièce différente reprise une fois, même résultat ; autre version de lecture : relue
  const s = await passage(w, depot, { sansCache: true }); assert.deepEqual([s.contenus, s.lus], [['X1', 'S'], 2]); assert.deepEqual(s.etat, p.etat);
  const v = await passage(w, depot, { lecture: 'lec-2' }); assert.deepEqual([v.contenus, v.lus], [['X1', 'S'], 2]); assert.deepEqual(v.etat, p.etat);
});

test('PJ-3 : même taille mais autre contenu : pris après l\'empreinte ; même contenu sous deux extensions : deux lectures', async () => {
  const w = monde({ X1: { contenu: 'un', ko: 50 }, X2: { contenu: 'deux', ko: 50 }, Y1: { contenu: 'un', ko: 50, ext: 'txt' } }, { A: ['X1'], B: ['X2'], C: ['Y1'] }), p = await passage(w, depotMemoire());
  assert.deepEqual([p.contenus, p.empreintes, p.lus], [['X1', 'X2', 'Y1'], ['X2'], 3]);
});

test('PJ-4 : place prise : le passage va au bout avec le vrai plafond, le reste attend, « mails-non-finis », jamais « aucune-piece » ; les suivants finissent', async () => {
  const pjs = N(12, 2000), w = monde({ ...pjs, G: { contenu: 'grosse', ko: 16000 }, Z: { contenu: 'total 7,77', ko: 10 } }, { ...Object.fromEntries(Object.keys(pjs).map((k) => [k, [k]])), GG: ['G'], TT: ['Z', 'P11'] }, { TT: 777 }), depot = depotMemoire();
  const p = await passage(w, depot, { accorde: 25 }); assert.equal(p.arret, null, String(p.arret)); assert.ok(p.recherche, 'recherche rangée');
  const nonLues = Object.keys(pjs).filter((k) => !p.contenus.includes(k)); assert.ok(nonLues.length >= 4 && p.contenus.length >= 4, String(p.contenus));
  for (const k of [...nonLues, 'GG']) assert.equal(p.etat[k], 'mails-non-finis', k);
  for (const k of p.contenus.filter((x) => pjs[x])) assert.equal(p.etat[k], 'aucune-piece', k);
  assert.equal(p.etat.TT, 'montant-dans-un-mail', 'petite pièce lue après une grosse laissée'); assert.equal(lues(depot), p.contenus.length);
  const dit = p.journal.find((x) => x.startsWith('pièces jointes pas encore lues')); assert.match(String(dit), new RegExp(`: ${nonLues.length + 1} \\(\\d+ Mo\\), dont trop lourdes pour un passage : 1 ;`)); assert.ok(p.journal.some((x) => /^place après les pièces jointes : \d+\.\d Mo pris sur 25\.0$/.test(x)));
  const q = await passage(w, depot, { accorde: 25 }); assert.equal(q.arret, null); assert.ok(!q.contenus.some((x) => p.contenus.includes(x)));
  const r = await passage(w, depot, { accorde: 25 }); assert.deepEqual(r.contenus, []); assert.equal(r.etat.GG, 'mails-non-finis'); for (const k of Object.keys(pjs)) assert.equal(r.etat[k], 'aucune-piece', k);
});

test('PJ-5 : place prise entre deux parts : pièce abandonnée, rien de rangé pour elle ; place déjà prise au départ : mémoire pas lue, rien retéléchargé, jamais dit absent', async () => {
  const w = monde({ X: { contenu: 'abcdef', ko: 9000, parties: 3 } }, { A: ['X'] }), depot = depotMemoire();
  let n = 0; const g = { nonLues: new Map(), permet: () => ++n < 3, dit: () => null, piecePlusGrosse: () => Infinity, debut() {} };
  const cache = creerCache({ appel: async (_q, c) => repondreCacheRobot(c, { depot, porte, cle: CLE }) }), demandes = /** @type {string[]} */ ([]);
  const e = await etapePieces({ an: 2025, attendues: w.attendues, inter: { piecesBiens: {} }, cache, place: g, versions: { lecture: 'lec-1', fouille: 'req-1' }, log: () => {}, delais: { recherche: { pauses: [] } }, lecteurs: { pdf: () => ({ texte: '', relues: 0, nonLues: 0 }), pj: () => { throw new Error('jamais lu'); } },
    appel: async (q, c) => { const u = new URLSearchParams(q); if (u.get('op') === 'mailpj') { demandes.push(String(u.get('partie'))); return { ok: true, empreinte: sha256(Buffer.from('abcdef')), parties: 3, contenu: Buffer.from('ab').toString('base64') }; }
      return u.get('op') === 'piecesbiens' ? { ok: true, pieces: [], horsNom: [], dossiersEnErreur: 0, dossiersNonLus: 0 } : u.get('op') === 'mailspieces' ? { ok: true, coupes: 'taille', resultats: [{ id: w.attendues[0].id, mails: 1, avecMontant: 0, complet: false, completSiLues: true, aLire: [{ m: 'M', pj: 'X', ext: 'pdf', ko: 9000, genre: 'fichier' }] }] } : { ok: true, lignes: c?.resultat?.lignes.length }; } });
  assert.deepEqual(demandes, ['0', '1']); assert.equal(lues(depot), 0); assert.equal(e.jp.verdicts[0].raison, 'mails-non-finis');
  // tout est déjà lu et rangé ; au passage suivant la place est prise avant les pièces jointes
  const w2 = monde(N(3), { A: ['P0', 'P1', 'P2'] }), d2 = depotMemoire(); await passage(w2, d2);
  const p = await passage(w2, d2, { accorde: 10 }); assert.equal(p.arret, null, String(p.arret)); assert.deepEqual([p.contenus, p.empreintes], [[], []]); assert.equal(p.etat.A, 'mails-non-finis'); assert.equal(lues(d2), 3);
});

test('PJ-5 bis : grosse pièce en trois parts prise en entier quand elle tient ; place prise : aucune empreinte demandée ; avant les pièces jointes, la mémoire est toujours lue', async () => {
  const depot = depotMemoire(), p = await passage(monde({ X: { contenu: 'x'.repeat(9000 * 1024), ko: 9000, parties: 3 } }, { A: ['X'] }), depot, { accorde: 25 }); assert.deepEqual([p.contenus, p.lus, p.etat.A], [['X'], 1, 'aucune-piece']);
  const deux = { X1: { contenu: 'un', ko: 50 }, X2: { contenu: 'un', ko: 50 } }, d = depotMemoire(); await passage(monde(deux, { A: ['X1'] }), d);
  let libre = true; const demandes = /** @type {string[]} */ ([]), w = monde(deux, { A: ['X1'], B: ['X2'] });
  const cache = creerCache({ appel: async (_q, c) => repondreCacheRobot(c, { depot: d, porte, cle: CLE }) });
  const e = await etapePieces({ an: 2025, attendues: w.attendues, inter: { piecesBiens: {} }, cache, place: { nonLues: new Map(), permet: () => libre, dit: () => null, piecePlusGrosse: () => Infinity, debut() { libre = false; } }, versions: { lecture: 'lec-1', fouille: 'req-1' }, log: () => {}, delais: { recherche: { pauses: [] } }, lecteurs: { pdf: () => ({ texte: '', relues: 0, nonLues: 0 }), pj: () => { throw new Error('jamais lu'); } },
    appel: async (q, c) => { const op = new URLSearchParams(q).get('op'); if (op === 'mailpj') demandes.push(q); return op === 'piecesbiens' ? { ok: true, pieces: [], horsNom: [], dossiersEnErreur: 0, dossiersNonLus: 0 } : op === 'mailspieces' ? { ok: true, coupes: 'taille', resultats: c.lignes.map((/** @type {any} */ l) => ({ id: l.id, mails: 1, avecMontant: 0, complet: false, completSiLues: true, aLire: w.lignes[nomDe(w, l.id)].map((x) => ({ m: `M-${x}`, pj: x, ext: 'pdf', ko: 50, genre: 'fichier' })) })) } : { ok: true, lignes: c?.resultat?.lignes.length }; } });
  assert.deepEqual(demandes, []); assert.deepEqual(e.jp.verdicts.map((/** @type {any} */ v) => v.raison), ['aucune-piece', 'mails-non-finis'], 'déjà lue : sert encore ; pas lue : attend');
  const vus = /** @type {any[]} */ ([]), pl = placeFacultative({ appel: async (_q, c) => { vus.push(c.mode); return 'lu'; }, place: { permet: () => false, dit: () => null, piecePlusGrosse: () => 0 } });
  assert.equal(await pl.appelMemoire('op=cacherobot', { mode: 'lire' }), 'lu'); pl.debut(); assert.equal(await pl.appelMemoire('op=cacherobot', { mode: 'lire' }), null); assert.equal(await pl.appelMemoire('op=cacherobot', { mode: 'ecrire' }), 'lu'); assert.deepEqual(vus, ['lire', 'ecrire']);
});

test('PJ-6 : empreinte connue, lecture pas faite : gardée, jamais dite lue ; le suivant prend le contenu', async () => {
  const w = monde({ X: { contenu: 'un', ko: 50 } }, { A: ['X'] }), depot = depotMemoire(), sha = sha256(Buffer.from('un'));
  depot.m.set(`${PREFIXE}pj:${clePJ({ m: 'M-X', pj: 'X' })}`, { sha }); assert.ok(!depot.m.has(`${PREFIXE}lecture:${cleLecture('pj', sha, 'pdf')}`));
  const p = await passage(w, depot); assert.deepEqual([p.contenus, p.empreintes, p.lus, p.etat.A], [['X'], [], 1, 'aucune-piece']);
});

test('PJ-7 : pannes : empreinte illisible, contenu qui n\'est pas celui annoncé, réseau coupé (aucune relance), mémoire en erreur : rien de faux rangé', async () => {
  const deux = { X1: { contenu: 'un', ko: 50 }, X2: { contenu: 'un', ko: 50 } }, L2 = { A: ['X1'], B: ['X2'] };
  for (const r of [{ ok: true }, { ok: true, empreinte: 'zz' }, { ok: false, erreur: 'Outlook 429' }, null]) { const p = await passage(monde(deux, L2), depotMemoire(), { panne: (u) => (u.get('empreinte') === '1' ? r || {} : undefined) }); assert.deepEqual(p.contenus, ['X1', 'X2'], JSON.stringify(r)); assert.equal(p.etat.B, 'aucune-piece'); assert.equal(p.cache.compte.refuses, 0); }
  // serveur qui rend le contenu malgré tout : même suite, l'empreinte suffit
  const c = await passage(monde(deux, L2), depotMemoire(), { panne: (u) => (u.get('empreinte') === '1' ? { ok: true, empreinte: sha256(Buffer.from('un')), parties: 1, contenu: 'dW4=' } : undefined) }); assert.deepEqual(c.contenus, ['X1']);
  const d = depotMemoire(), f = await passage(monde({ X: { contenu: 'un', ko: 5, annonce: 'a'.repeat(64) } }, { A: ['X'] }), d); assert.equal(f.etat.A, 'mails-non-finis'); assert.equal([...d.m.keys()].filter((k) => /:(pj|lecture):/.test(k)).length, 0);
  // même taille, contenu différent, contenu rendu malgré tout : utilisé, jamais redemandé
  const autre = await passage(monde({ X1: { contenu: 'un', ko: 50 }, X2: { contenu: 'deux', ko: 50 } }, L2), depotMemoire(), { panne: (u) => (u.get('empreinte') === '1' ? { ok: true, empreinte: sha256(Buffer.from('deux')), parties: 1, contenu: Buffer.from('deux').toString('base64') } : undefined) }); assert.deepEqual([autre.contenus, autre.lus, autre.etat.B], [['X1'], 2, 'aucune-piece']);
  let essais = 0; const g = await passage(monde(N(2), { A: ['P0'], B: ['P1'] }), depotMemoire(), { panne: (u) => { if (u.get('pj') === 'P0') { essais++; throw new Error('fetch failed'); } } }); assert.deepEqual([essais, g.etat.A, g.etat.B], [1, 'mails-non-finis', 'aucune-piece']);
  const deja = await passage(monde(deux, L2), depotMemoire()); assert.deepEqual([deja.empreintes.length, deja.relancables], [1, 0], 'jamais relancée par le robot');
  const m = depotMemoire(), w = monde(N(2), { A: ['P0'], B: ['P1'] }); await passage(w, m);
  const h = await passage(w, m, { panne: (u, corps) => (u.get('op') === 'cacherobot' && corps.mode === 'lire' && corps.genre !== 'fouille' ? { ok: false } : undefined) }); assert.deepEqual([h.contenus, h.etat.A, h.etat.B], [[], 'mails-non-finis', 'mails-non-finis']);
  const l = await passage(w, m, { panne: (u, corps) => (u.get('op') === 'cacherobot' && corps.mode === 'lire' && corps.genre === 'lecture' ? { ok: false } : undefined) }); assert.deepEqual([l.contenus, l.etat.A], [[], 'mails-non-finis'], 'empreinte lue, lecture en erreur');
});

test('PJ-8 : le plafond : une place gardée pour la suite ; sans fichier d\'accord, aucune limite ; les lecteurs à empreinte ne changent pas', async () => {
  const libre = plafond({}); assert.deepEqual([libre.permet(1e12), libre.dit(), libre.piecePlusGrosse()], [true, null, Infinity]);
  const chemin = join(mkdtempSync(join(tmpdir(), 'pj-')), 'a.json'); writeFileSync(chemin, JSON.stringify({ accorde: 25 * MO, appel: 5 * MO, hebergement: 4 * MO, base: 12 * MO, enVol: 0, nuit: false }));
  const g = plafond({ chemin, sortir: () => { throw new Coupure('arrêt'); } }); await g.place(); assert.equal(g.permet(0), false, 'un appel en vol compte'); g.rendre({ mesure: 0, hebergement: 0 });
  assert.deepEqual([g.permet(0), g.permet(11 * MO), g.permet(11 * MO + 1), g.piecePlusGrosse(), g.dit()], [true, true, false, 15 * MO, '12.0 Mo pris sur 25.0']);
  assert.match(readFileSync(new URL('../api/compta.js', import.meta.url), 'utf8'), /u\.get\('empreinte'\) === '1' && pj\.ok \? \{ ok: true, empreinte: pj\.empreinte, parties: pj\.parties \} : pj/);
  const robot = readFileSync(new URL('../compta/preuves/classement.mjs', import.meta.url), 'utf8'); assert.match(robot, /placeFacultative\(\{ appel: appli, place: placeDuPassage \}\)/); assert.match(robot, /creerCache\(\{ appel: place\.appelMemoire/); assert.match(robot, /cache, place, versions/);
});

test('PJ-9 : une seule clé de la mémoire en erreur : elle seule attend, cause dite, les autres pièces sont prises ; une panne finie, la pièce sert', async () => {
  const pjs = N(30), w = monde(pjs, Object.fromEntries(Object.keys(pjs).map((k) => [k, [k]]))), depot = depotMemoire(), fautive = clePJ({ m: 'M-P3', pj: 'P3' });
  const p = await passage(w, depot, { panne: (u, corps) => (u.get('op') === 'cacherobot' && corps.mode === 'lire' && corps.genre === 'pj' && corps.cles.includes(fautive) ? { ok: false } : undefined) });
  assert.equal(p.contenus.length, 29); assert.equal(p.etat.P3, 'mails-non-finis'); assert.equal(p.etat.P4, 'aucune-piece');
  assert.ok(p.journal.includes('pièces jointes laissées au passage suivant, mémoire du robot en erreur : 1')); assert.ok(!p.journal.some((x) => /faute de place/.test(x)));
  const q = await passage(w, depot); assert.deepEqual([q.contenus, q.etat.P3], [['P3'], 'aucune-piece']);
});

test('PJ-10 : après le début des pièces jointes, une lecture de la mémoire n\'est jamais relancée ; avant, et pour ranger, comme toujours', async () => {
  const vus = /** @type {any[]} */ ([]), pl = placeFacultative({ appel: async (_q, c, seul) => { vus.push([c.mode, seul === true]); if (c.cles?.[0] === 'k') throw new Error('réseau'); return { ok: true }; }, place: { permet: () => true, dit: () => null, piecePlusGrosse: () => 0 } });
  await pl.appelMemoire('q', { mode: 'lire' }); pl.debut(); assert.equal(await pl.appelMemoire('q', { mode: 'lire', genre: 'pj', cles: ['k'] }), null); await pl.appelMemoire('q', { mode: 'ecrire' });
  assert.deepEqual(vus, [['lire', false], ['lire', true], ['ecrire', false]]); assert.deepEqual([...pl.nonLues], [['pj:k', 'mémoire en erreur']]);
});

test('PJ-11 : pièce reconnue à son empreinte : rangée aussitôt, même si le passage est coupé juste après', async () => {
  const w = monde({ X1: { contenu: 'un', ko: 50 }, X2: { contenu: 'un', ko: 50 }, Z: { contenu: 'z', ko: 9 } }, { A: ['X1', 'X2', 'Z'] }), depot = depotMemoire(); let coupe = false;
  await passage(w, depot, { panne: (u) => { if (u.get('pj') === 'Z') coupe = true; if (coupe) throw new Coupure('coupé'); } });
  assert.ok(depot.m.has(`${PREFIXE}pj:${clePJ({ m: 'M-X2', pj: 'X2' })}`));
  const q = await passage(w, depot); assert.deepEqual([q.contenus, q.empreintes], [['Z'], []]);
});
