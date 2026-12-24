// Lot memoire-classement-1 (24/12/2026) : le robot « Classement » ne redemande plus à la base les textes qu'il a déjà reçus. La base reste
// juge : une valeur gardée ne sert que si sa clé y est encore, à la même date. Données INVENTÉES (dépôt public).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cleCache, cleFichier, repondreCacheRobot } from '../api/_compta_cache_robot.js';
import { depotSupabase } from '../api/_pieces.js';
import { creerCache, cleLecture, clePJ, sha256 } from '../compta/preuves/cache-robot.js';
import { etapePieces } from '../compta/preuves/pieces-classement.mjs';
import { lirePieceJointe } from '../compta/preuves/pj.js';
import { chiffrerFichier, empreinteCode, memoireSurPlace, ouvrirFichier } from '../compta/preuves/memoire-fichier.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const JOUR = 86_400_000, T0 = Date.parse('2026-12-24T06:40:00Z'), CLE = 'c1'.repeat(32), AUTRE = 'd2'.repeat(32);
const porte = async () => ({ ok: true });

/** base inventée : valeur et date d'écriture de chaque clé ; l'horloge avance à chaque écriture */
function base() {
  const m = new Map(), h = { t: T0 };
  const depot = {
    async etatPlusieurs(/** @type {string[]} */ cles) { return new Map(cles.map((c) => [c, m.has(c) ? structuredClone(m.get(c).valeur) : null])); },
    async etatEcrirePlusieurs(/** @type {[string, any][]} */ p) { h.t += 1000; for (const [c, v] of p) m.set(c, { valeur: structuredClone(v), maj: new Date(h.t).toISOString() }); },
    async etatDates(/** @type {string} */ p) { return [...m].filter(([c]) => c.startsWith(p)).map(([cle, x]) => ({ cle, maj: x.maj })); }
  };
  return { m, h, depot };
}
const dossier = () => { const d = mkdtempSync(join(tmpdir(), 'memoire-')); return { chemin: join(d, 'sous', 'memoire.bin'), fin: () => rmSync(d, { recursive: true, force: true }) }; };

function monde() {
  return {
    fichiers: new Map([
      ['B1', { dossier: 'BienA', nom: '2025-03 - Fournisseur Alpha - Facture.pdf', modifie: '2025-03-05T10:00:00Z', contenu: 'Fournisseur Alpha total 45,95 EUR // inventé' }],
      ['B2', { dossier: 'BienB', nom: '2025-06 - Beta - Facture.pdf', modifie: '2025-06-05T10:00:00Z', contenu: 'Beta services total 120,00 EUR // inventé' }],
      ['H1', { dossier: 'BienA', nom: 'releve.csv', modifie: '2025-10-01T10:00:00Z', contenu: 'date;montant\n2025-10-01;77,70\n' }]
    ]),
    pjs: new Map([['M1|P1', 'Facture Delta total 33,30 EUR // inventé']])
  };
}
const attendues = [
  { id: 'L1#0', date: '2025-03-10', montant: -4595, libelle: 'PRLV FOURNISSEUR ALPHA', regle: 'r1' }, // inventé
  { id: 'L2#0', date: '2025-06-10', montant: -12000, libelle: 'CB BETA', regle: 'r2' }, // inventé
  { id: 'L3#0', date: '2025-04-10', montant: -3330, libelle: 'CB DELTA', regle: 'r3' } // inventé
];
const versions = { lecture: 'lec-1', fouille: 'req-1' };

/** un passage du robot ; demandees = clés demandées à la base par genre ; octets = texte rendu par op=cacherobot « lire »
 * @param {ReturnType<typeof monde>} w @param {ReturnType<typeof base>} b @param {any} [o] */
async function passage(w, b, { chemin, sansCache = false, v = versions, maintenant = b.h.t, cleF = CLE, liste = (/** @type {any} */ r) => r, finir = true, code = undefined } = {}) {
  /** @type {Record<string, string[]>} */ const demandees = { lecture: [], pj: [], fichier: [], fouille: [] };
  const n = { lectures: 0, telecharges: 0 }, dits = /** @type {string[]} */ ([]);
  const appel = async (/** @type {string} */ q, /** @type {any} */ corps) => {
    const u = new URLSearchParams(q), op = String(u.get('op'));
    if (op === 'cacherobot') {
      if (corps.mode === 'liste') return liste(await repondreCacheRobot(corps, { depot: b.depot, porte, fichier: cleF }));
      if (corps.mode === 'lire') demandees[corps.genre].push(...corps.cles);
      return repondreCacheRobot(corps, { depot: b.depot, porte, cle: Buffer.from(AUTRE, 'hex') });
    }
    if (op === 'piecesbiens') {
      const tout = [...w.fichiers].map(([id, f]) => ({ id, dossier: f.dossier, nom: f.nom, modifie: f.modifie }));
      return { ok: true, pieces: tout.filter((x) => /^\d{4}/.test(x.nom)), horsNom: tout.filter((x) => !/^\d{4}/.test(x.nom)), dossiersEnErreur: 0, dossiersNonLus: 0 };
    }
    if (op === 'piecebien') { n.telecharges++; const o = Buffer.from(w.fichiers.get(String(u.get('id')))?.contenu ?? ''); return { ok: true, empreinte: sha256(o), parties: 1, contenu: o.toString('base64') }; }
    if (op === 'piecesrobot') return { ok: true, rangees: corps.fichiers.length, refusees: 0, non_relues: 0, textes_gardes: corps.fichiers.length };
    if (op === 'mailspieces') return { ok: true, resultats: corps.lignes.map((/** @type {any} */ l) => (l.id === 'L3#0' ? { id: l.id, mails: 1, avecMontant: 0, complet: false, completSiLues: true, aLire: [{ m: 'M1', pj: 'P1', ext: 'pdf', ko: 10, genre: 'fichier' }] } : { id: l.id, mails: 0, avecMontant: 0, complet: true })) };
    if (op === 'mailpj') { n.telecharges++; const o = Buffer.from(w.pjs.get(`${u.get('m')}|${u.get('pj')}`) ?? ''); return { ok: true, empreinte: sha256(o), parties: 1, contenu: o.toString('base64') }; }
    return { ok: false, erreur: `op inattendue ${op}` };
  };
  const L = 'x'.repeat(50);
  const lecteurs = {
    pdf: (/** @type {Buffer} */ o) => { n.lectures++; return { texte: `${L} ${o}`, relues: 0, nonLues: 0 }; },
    pj: (/** @type {Buffer} */ o, /** @type {string} */ ext) => { n.lectures++; return lirePieceJointe(o, ext, { pdf: (x) => ({ texte: `${L} ${x}`, complet: true }) }); }
  };
  const surPlace = sansCache ? null : await memoireSurPlace({ appel, chemin, maintenant, empreinte: code, dire: (t) => dits.push(t) });
  const cache = creerCache({ appel, sansCache, surPlace });
  const r = await etapePieces({ an: 2025, attendues, inter: { piecesBiens: {} }, appel, cache, versions: v, lecteurs, log: () => {}, horloge: () => T0 });
  const ecrit = finir && surPlace ? surPlace.enregistrer() : false;
  const resultat = JSON.stringify({ verdicts: r.jp?.verdicts, compte: r.jp?.compte, reliees: r.r?.reliees.map((x) => [x.ligne, x.dossier]), sansPiece: r.r?.sansPiece.map((x) => x.ligne) });
  return { resultat, demandees, dits, ecrit, ...n };
}
/** deux passages : le premier lit tout, le second range le fichier (reçu de la base) */
async function amorcer(/** @type {any} */ o = {}) {
  const w = monde(), b = base(), d = dossier();
  const p1 = await passage(w, b, { chemin: d.chemin, ...o }), p2 = await passage(w, b, { chemin: d.chemin, ...o });
  return { w, b, d, p1, p2 };
}

test('3e passage : aucun texte ni pièce jointe redemandé, même résultat ; fichier: et fouille: toujours demandés à la base', async () => {
  const { w, b, d, p1, p2 } = await amorcer();
  try {
    assert.equal(p1.ecrit, false, 'valeurs seulement notées : pas gardées');
    assert.ok(p2.ecrit && p2.demandees.lecture.length >= 4 && p2.demandees.pj.length === 1, 'reçues de la base : gardées');
    const p3 = await passage(w, b, { chemin: d.chemin });
    assert.deepEqual([p3.demandees.lecture, p3.demandees.pj], [[], []]);
    assert.ok(p3.demandees.fichier.length === 3 && p3.demandees.fouille.length > 0);
    assert.equal(p3.resultat, p1.resultat); assert.equal(p2.resultat, p1.resultat);
    assert.deepEqual([p3.lectures, p3.telecharges, p3.ecrit], [0, 0, false], 'rien relu, fichier inchangé');
    assert.match(p3.dits.join('\n'), /\d+ valeurs reprises sans les redemander, 0 nouvelles venues de la base, 0 périmées sorties ; fichier inchangé/);
    // un fichier nouveau : lui seul est demandé, puis gardé
    w.fichiers.set('B9', { dossier: 'BienB', nom: '2025-07 - Neuf - Facture.pdf', modifie: '2025-07-05T10:00:00Z', contenu: 'Neuf total 18,00 // inventé' });
    const p4 = await passage(w, b, { chemin: d.chemin }), p5 = await passage(w, b, { chemin: d.chemin }), p6 = await passage(w, b, { chemin: d.chemin });
    assert.deepEqual([p4.telecharges, new Set(p4.demandees.lecture).size, p5.demandees.lecture.length, p5.ecrit, p6.demandees.lecture.length], [1, 1, 1, true, 0]);
  } finally { d.fin(); }
});

test('lecture corrigée en base, même version : la nouvelle valeur sert, jamais l’ancienne ; écrite pendant le passage : redemandée après', async () => {
  const { w, b, d } = await amorcer();
  try {
    const cle = [...b.m.keys()].find((c) => c.startsWith('cache-robot:lecture:pdf:') && b.m.get(c).valeur.texte.includes('Alpha'));
    const v = b.m.get(cle).valeur, neuve = { ...v, texte: v.texte.replace('45,95', '99,99') }; // inventé
    await b.depot.etatEcrirePlusieurs([[String(cle), neuve]]);
    const avec = await passage(w, b, { chemin: d.chemin }), sans = await passage(w, b, {});
    assert.deepEqual(avec.demandees.lecture.map((c) => `cache-robot:lecture:${c}`), [cle]);
    assert.equal(avec.resultat, sans.resultat, 'même résultat que tout relire en base');
    // réécrite après la liste : la valeur reçue est neuve mais gardée à la vieille date, donc redemandée au passage suivant
    const court = String(cle).slice('cache-robot:lecture:'.length);
    let vue = false;
    await passage(w, b, { chemin: d.chemin, maintenant: b.h.t, liste: (/** @type {any} */ r) => { if (!vue) { vue = true; b.h.t += 1000; b.m.set(cle, { valeur: v, maj: new Date(b.h.t).toISOString() }); } return r; } });
    assert.deepEqual((await passage(w, b, { chemin: d.chemin })).demandees.lecture, [court]);
  } finally { d.fin(); }
});

test('ligne effacée en base : la valeur gardée ne sert plus et sort du fichier ; la pièce est relue', async () => {
  const { w, b, d } = await amorcer();
  try {
    const cle = [...b.m.keys()].find((c) => c.startsWith('cache-robot:lecture:pdf:')) || '';
    b.m.delete(cle);
    const p = await passage(w, b, { chemin: d.chemin });
    assert.ok(p.demandees.lecture.includes(cle.slice('cache-robot:lecture:'.length)) && p.lectures === 1 && p.ecrit);
    assert.match(p.dits.join('\n'), /1 périmées sorties ; fichier écrit/);
    assert.equal(ouvrirFichier(readFileSync(d.chemin), CLE).lignes.has(cle.slice('cache-robot:'.length)), false);
  } finally { d.fin(); }
});

test('version de lecture changée : rien d’ancien n’est pris, tout est relu ; version réutilisable (sans OCR) : prise', async () => {
  const { w, b, d } = await amorcer();
  try {
    const p = await passage(w, b, { chemin: d.chemin, v: { lecture: 'lec-2', fouille: 'req-1' } });
    assert.equal(p.lectures, 3, 'comme avec la base : lecture d’une autre version refusée');
    const cle = cleLecture('pdf', 'a'.repeat(64)), vieux = { v: 'lec-0', texte: 'x', relues: 0, nonLues: 0 };
    const surPlace = { prendre: () => vieux, recevoir: () => {}, enregistrer: () => false };
    const c = creerCache({ appel: async () => assert.fail('rien à demander'), reemploi: (x) => x.v === 'lec-0', surPlace });
    await c.precharger('lecture', [cle]);
    assert.equal(c.lecture(cle, 'lec-2'), vieux);
  } finally { d.fin(); }
});

test('passage complet de contrôle : fichier ignoré ; ses valeurs réécrites en base sont reprises au passage suivant', async () => {
  const { w, b, d } = await amorcer();
  try {
    const avant = readFileSync(d.chemin);
    const p = await passage(w, b, { chemin: d.chemin, sansCache: true });
    assert.ok(p.lectures === 3 && readFileSync(d.chemin).equals(avant));
    assert.ok((await passage(w, b, { chemin: d.chemin })).demandees.lecture.length >= 4, 'dates changées : la base est demandée');
    assert.match(lire('compta/preuves/classement.mjs'), /const surPlace = SANS_CACHE \? null : await memoireSurPlace\(/);
  } finally { d.fin(); }
});

test('fichier absent, abîmé, coupé, d’une autre clé, trop vieux, du futur ou d’un autre code : tout vient de la base, même résultat', async () => {
  const { w, b, d, p1 } = await amorcer();
  try {
    const bon = readFileSync(d.chemin), ouvert = ouvrirFichier(bon, CLE), abime = Buffer.from(bon); abime[bon.length - 5] ^= 1;
    const cas = /** @type {[string, Buffer|null, RegExp, any][]} */ ([
      ['absent', null, /aucun fichier gardé/, {}], ['abîmé', abime, /fichier illisible/, {}], ['coupé', bon.subarray(0, 40), /fichier illisible/, {}], ['vide', Buffer.alloc(0), /fichier illisible/, {}],
      ['autre clé', chiffrerFichier(ouvert, AUTRE), /fichier illisible/, {}], ['sept jours', bon, /plus de sept jours/, { maintenant: ouvert.depuis + 7 * JOUR }],
      ['futur', chiffrerFichier({ ...ouvert, depuis: b.h.t + JOUR }, CLE), /plus de sept jours/, {}], ['autre code', bon, /code changé/, { code: 'e'.repeat(64) }]
    ]);
    for (const [nom, f, phrase, o] of cas) {
      if (f) writeFileSync(d.chemin, f); else rmSync(d.chemin);
      const p = await passage(w, b, { chemin: d.chemin, ...o });
      assert.match(p.dits[0], phrase, nom); assert.ok(p.demandees.lecture.length >= 4 && p.ecrit, nom); assert.equal(p.resultat, p1.resultat, nom);
      assert.equal(ouvrirFichier(readFileSync(d.chemin), CLE).depuis, o.maintenant ?? b.h.t, `${nom} : nouvelle date de départ`);
    }
    // la date de départ survit aux réécritures : sinon les sept jours n'arriveraient jamais
    writeFileSync(d.chemin, bon); const cle = [...b.m.keys()].find((c) => c.startsWith('cache-robot:pj:')) || '';
    b.m.get(cle).maj = new Date(b.h.t + 5000).toISOString();
    assert.ok((await passage(w, b, { chemin: d.chemin, maintenant: ouvert.depuis + 6 * JOUR })).ecrit);
    assert.equal(ouvrirFichier(readFileSync(d.chemin), CLE).depuis, ouvert.depuis);
  } finally { d.fin(); }
});

test('appli plus ancienne, sans secret, liste coupée ou illisible, chemin absent : passage comme avant, jamais un papier caché', async () => {
  const { w, b, d, p1 } = await amorcer();
  try {
    const avant = readFileSync(d.chemin);
    for (const o of [{ liste: () => ({ ok: false, erreur: 'corps illisible (mode, genre)' }) }, { cleF: null }, { liste: () => { throw new Error('504'); } }, { liste: (/** @type {any} */ r) => ({ ...r, cle: 'x' }) },
      { liste: (/** @type {any} */ r) => ({ ...r, lignes: { lecture: r.lignes.lecture } }) }, { liste: (/** @type {any} */ r) => ({ ...r, lignes: { ...r.lignes, pj: [['a', null]] } }) }]) {
      const p = await passage(w, b, { chemin: d.chemin, ...o });
      assert.match(p.dits.join('\n'), /^mémoire sur place : liste indisponible, tout vient de la base$/); assert.equal(p.ecrit, false);
      assert.ok(p.demandees.lecture.length >= 4); assert.equal(p.resultat, p1.resultat); assert.ok(readFileSync(d.chemin).equals(avant));
    }
    // liste vide ou coupée : ce qui n'y est pas est demandé à la base
    const vide = await passage(w, b, { chemin: d.chemin, finir: false, liste: (/** @type {any} */ r) => ({ ...r, lignes: { lecture: r.lignes.lecture.slice(0, 1), pj: [] } }) });
    assert.ok(vide.demandees.lecture.length >= 3 && vide.demandees.pj.length === 1); assert.equal(vide.resultat, p1.resultat);
    assert.equal((await passage(w, b, {})).dits.length, 0, 'sans chemin : rien');
    // appli d'avant ce lot : le même corps est refusé sans rien lire (schéma fermé)
    assert.match(lire('api/_compta_cache_robot.js'), /corps illisible \(mode, genre\)/);
  } finally { d.fin(); }
});

test('passage coupé avant la fin des pièces : pas de nouveau fichier ; clé absente de la base : redemandée à chaque passage', async () => {
  const { w, b, d } = await amorcer();
  try {
    const avant = readFileSync(d.chemin);
    w.fichiers.set('B9', { dossier: 'BienB', nom: '2025-07 - Neuf - Facture.pdf', modifie: '2025-07-05T10:00:00Z', contenu: 'Neuf total 18,00 // inventé' });
    await passage(w, b, { chemin: d.chemin }); await passage(w, b, { chemin: d.chemin, finir: false });
    assert.ok(readFileSync(d.chemin).equals(avant));
    const appels = /** @type {string[]} */ ([]);
    const appel = async (/** @type {string} */ _q, /** @type {any} */ c) => { if (c.mode === 'lire') appels.push(...c.cles); return repondreCacheRobot(c, { depot: b.depot, porte, fichier: CLE }); };
    for (let i = 0; i < 2; i++) { const s = await memoireSurPlace({ appel, chemin: d.chemin, maintenant: b.h.t, dire: () => {} }); await creerCache({ appel, surPlace: s }).precharger('pj', [clePJ({ m: 'inconnu', pj: 'P' })]); s?.enregistrer(); }
    assert.equal(appels.length, 2);
  } finally { d.fin(); }
});

test('valeur refusée par la base : jamais gardée ; valeur à secret : seulement dans le fichier chiffré ; deux années sans mélange', async () => {
  const b = base(), d = dossier(), secret = `mot de passe : ${'abcd'}${'1234'}`; // inventé
  try {
    const appel = async (/** @type {string} */ _q, /** @type {any} */ c) => repondreCacheRobot(c, { depot: b.depot, porte, cle: Buffer.from(AUTRE, 'hex'), fichier: CLE });
    const tour = async (/** @type {string[]} */ cles, /** @type {[string, any][]} */ notees = []) => {
      const s = await memoireSurPlace({ appel, chemin: d.chemin, maintenant: b.h.t, dire: () => {} }), c = creerCache({ appel, surPlace: s });
      await c.precharger('lecture', cles); for (const [k, v] of notees) c.noter('lecture', k, v); await c.vider(); s?.enregistrer(); return c;
    };
    const k = (/** @type {string} */ x) => `pdf:${x.repeat(64)}`, lec = (/** @type {string} */ texte) => ({ v: 'v1', texte, relues: 0, nonLues: 0 });
    await tour([], [[k('a'), lec(secret)], [k('b'), lec('deux')], [k('c'), { ...lec('trois'), inconnu: 1 }]]);
    assert.equal(b.m.has(`cache-robot:lecture:${k('c')}`), false, 'refusée par la base');
    await tour([k('a'), k('c')]); await tour([k('b')]);
    const f = ouvrirFichier(readFileSync(d.chemin), CLE);
    assert.deepEqual([...f.lignes.keys()].sort(), [`lecture:${k('a')}`, `lecture:${k('b')}`], 'les deux passages, sans la refusée');
    assert.equal((await tour([k('a')])).obtenir('lecture', k('a')).texte, secret, 'le vrai texte, pas un texte masqué');
    const brut = readFileSync(d.chemin).toString('latin1');
    for (const x of ['mot de passe', 'deux', 'lecture:', CLE]) assert.equal(brut.includes(x), false, x);
  } finally { d.fin(); }
});

test('clé du fichier : à part, jamais avec le seul mot de passe, jamais écrite ; dates lues par pages, sans aucune valeur', async () => {
  // valeurs inventées, jamais écrites en clair à côté du nom du réglage (SEC2)
  const avec = (/** @type {string} */ nom, /** @type {number} */ n) => ({ [nom]: 's'.repeat(n) }), MS = 'MICROSOFT_CLIENT_SECRET';
  assert.equal(cleFichier(avec('APP_PASSWORD', 40)), null); assert.equal(cleFichier(avec(MS, 5)), null);
  const c = String(cleFichier(avec(MS, 40)));
  assert.match(c, /^[0-9a-f]{64}$/); assert.notEqual(c, cleCache(avec(MS, 40))?.toString('hex'));
  // journal : ni clé, ni texte, ni clé de pièce
  const { b, d, p2, p1 } = await amorcer();
  try {
    const dits = [...p1.dits, ...p2.dits].join('\n');
    assert.equal(dits.includes(CLE) || /Alpha|[0-9a-f]{16}/.test(dits), false);
    const mode = await repondreCacheRobot({ mode: 'liste' }, { depot: b.depot, fichier: CLE });
    assert.deepEqual(Object.keys(mode).sort(), ['cle', 'lignes', 'ms', 'ok']); assert.equal(JSON.stringify(mode).includes('Alpha'), false);
    assert.equal((await repondreCacheRobot({ mode: 'liste', genre: 'pj' }, { depot: b.depot, fichier: CLE })).ok, false, 'schéma fermé');
  } finally { d.fin(); }
  // vrai dépôt : 2 300 lignes = trois pages triées ; seules clé et date sont demandées ; une page en erreur = tout refusé // inventé
  process.env.SUPABASE_URL ||= 'https://base.invalid'; process.env.SUPABASE_SERVICE_KEY ||= 'x';
  const vues = /** @type {string[]} */ ([]);
  const fetch = /** @type {any} */ (async (/** @type {string} */ u) => { vues.push(u); const o = Number(new URL(u).searchParams.get('offset')); return new Response(JSON.stringify(Array.from({ length: Math.min(1000, 2300 - o) }, (_, i) => ({ cle: `cache-robot:pj:${o + i}`, maj: '2026-12-01T00:00:00Z' })))); });
  assert.equal((await /** @type {any} */ (depotSupabase({ fetch })).etatDates('cache-robot:pj:')).length, 2300);
  assert.ok(vues.length === 3 && vues.every((u) => /select=cle,maj&cle=like\.cache-robot%3Apj%3A\*&order=cle&limit=1000/.test(u)), vues[0]);
  await assert.rejects(/** @type {any} */ (depotSupabase({ fetch: /** @type {any} */ (async () => new Response('{}', { status: 500 })) })).etatDates('x'));
});

test('robot GitHub : cache rendu avant, gardé après même si le passage est rouge, jamais annulé, un nom par passage ; « depuis la base » et contrôle complet à part', () => {
  const y = lire('.github/workflows/compta-classement.yml');
  const etape = (/** @type {string} */ nom) => y.slice(y.indexOf(`- name: ${nom}`)).split('\n      - ')[0];
  const avant = etape('Mémoire sur place (chiffrée)'), apres = etape('Garder la mémoire sur place (chiffrée)'), robot = etape('Classer et juger les lignes de banque');
  const nom = 'key: memoire-classement-${{ github.run_id }}-${{ github.run_attempt }}', chemin = 'path: ${{ runner.temp }}/memoire-classement\n';
  for (const e of [avant, apres]) assert.ok(e.includes(nom) && e.includes(chemin) && e.includes('continue-on-error: true') && e.includes('timeout-minutes: 5'));
  assert.ok(avant.includes('actions/cache/restore@v4') && avant.includes('restore-keys: memoire-classement-') && avant.includes("inputs.depuis_la_base != 'oui' && inputs.sans_cache != 'oui'"));
  assert.ok(apres.includes('actions/cache/save@v4') && apres.includes("!cancelled() && steps.classer.outputs.memoire == 'oui'"));
  assert.ok(robot.includes('id: classer') && robot.includes('MEMOIRE_CLASSEMENT: ${{ runner.temp }}/memoire-classement/memoire.bin'));
  assert.ok(y.indexOf('Mémoire sur place') < y.indexOf('Classer et juger') && y.indexOf('Classer et juger') < y.indexOf('Garder la mémoire'));
  assert.equal(/memoire/i.test(lire('compta/preuves/classement-base.mjs')), false);
  // seul « memoire=oui » sort du robot
  const src = lire('compta/preuves/classement.mjs');
  assert.deepEqual(src.match(/GITHUB_OUTPUT, '[^']*'/g), ["GITHUB_OUTPUT, 'memoire=oui\\n'"]);
  // écriture du fichier ratée : une phrase, jamais un robot rouge
  assert.match(src, /try \{ if \(surPlace\?\.enregistrer\(\) [^\n]*\} catch \{ console\.log\('mémoire sur place : fichier non écrit/);
  // les trois fichiers de cette mémoire comptent : un octet changé dans l'un d'eux = fichier jeté
  const h = createHash('sha256');
  for (const f of ['compta/preuves/memoire-fichier.js', 'compta/preuves/cache-robot.js', 'api/_compta_cache_robot.js']) h.update(readFileSync(new URL(`../${f}`, import.meta.url))).update('\0');
  assert.equal(empreinteCode(), h.digest('hex'));
});
