// Lot valider-societe-1 (étape 48, cas : docs/lancements/LOT-valider-societe-1.json) : trace du dernier calcul complet du journal d'une société,
// écrite par la vraie opération sur une base en mémoire, lue par la vraie route de « Valider l'année ». Montants et années inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { demanderJournal, demanderJournalProvisoire } from '../api/_compta_journal_entite.js';
import { opValider } from '../api/_compta_valider.js';
import { cleFin, cleJeu, creerFaits, stockageMemoire } from '../api/_faits.js';
import { VERSION_JOURNAL } from '../compta/faits/journal.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { CLE_CONTROLE, CLE_CONTROLE_SOCIETE, controleLe, traceDe } from '../compta/preuves/controle-complet.js';
import { VERSION_GEL, cleValidation, empreinteEcritures } from '../compta/preuves/journal-fige.js';
import { calculsEntite } from '../compta/preuves/pieces-entite.mjs';
import { FICHIERS, empreinteReglagesSociete } from '../compta/preuves/reglages-societe.js';
import { AN, jeuSociete } from './aide-calcul/grand-livre-journaux.mjs';
import '../public/sans-justificatif-regles.js'; import '../public/grand-livre-regles.js'; import '../public/valider-annee-regles.js';

const R = /** @type {any} */ (globalThis).ValiderAnnee, E = 'CHELSY', K = CLE_CONTROLE_SOCIETE(E, AN), copie = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x)); // nom d'une entité réglée, reste inventé
const FRAIS = 'Fraîcheur du journal pas entièrement contrôlée', DEBUT = new Date('2032-02-05T05:40:00.000Z');

/** passage du robot sur une base en mémoire ; vus : chaque écriture de trace, dans l'ordre */
function passage() {
  const faits = creerFaits(stockageMemoire()), vus = /** @type {any[]} */ ([]), porte = { fermee: 0 }, heures = { n: 0 };
  let n = 1;
  const d = (/** @type {any} */ o = {}) => ({ faits, base: async () => [], premiereAnnee: 2090, jour: '2090-01-01', annees: { jugees: [AN], limite: '04-30' }, maintenant: new Date(Date.UTC(2026, 0, 1, 0, n++)), horloge: () => new Date(DEBUT.getTime() + 1000 * heures.n++), reglages: () => 'r1',
    porte: async () => { if (porte.fermee > 0) { porte.fermee--; throw new Error('fermée'); } }, depot: { etatEcrire: async (/** @type {string} */ k, /** @type {any} */ v) => { vus.push([k, v]); } }, ...o });
  return { faits, heures, vus, porte, lancer: (/** @type {any} */ o) => demanderJournal(AN, E, d(o)), d, actif: () => faits.cleActive(`journal-${E.toLowerCase()}`, AN) };
}
const sans = (/** @type {any} */ r) => { const { ms, verifie, ...x } = r; return x; };
const calcul = (/** @type {(r: any) => void} */ muter) => (/** @type {any} */ x) => { const r = journalEntite(x); muter(r); return r; };

test('VS-1 passage neuf puis identique : trace annulée avant, bonne après, clé du jeu actif, heure du début ; rien d\'autre ne change', async () => {
  const p = passage(), r = await p.lancer(), cle = await p.actif();
  assert.deepEqual([r.ok, r.deja, r.verifie], [true, false, true]);
  assert.deepEqual(p.vus, [[K, { an: AN, calcul: null, le: DEBUT.toISOString(), reglages: 'r1' }], [K, { an: AN, calcul: cle, le: DEBUT.toISOString(), reglages: 'r1' }]]);
  assert.match(String(cle), new RegExp(`^jeu:journal-chelsy:${AN}:[0-9a-f]{64}$`));
  p.heures.n = 0; const r2 = await p.lancer(); assert.deepEqual([r2.deja, r2.ecrites, r2.verifie, await p.actif(), p.vus.length, p.vus[3][1].calcul], [true, 0, true, cle, 4, cle]);
  assert.equal(r.controlesOk, false, 'journal vide : contrôles faux, et pourtant refait en entier : la trace ne dit jamais « juste »');
});

test('VS-2 passage arrêté : trace annulée, jamais bonne ; exception rendue telle quelle ; annulation manquée retentée', async () => {
  for (const [o, attendu] of /** @type {[any, any][]} */ ([[{ premiereAnnee: 2000, lireCle: async () => null }, null], [{ calcul: () => { throw new Error('panne inventée'); } }, /panne inventée/], [{ base: async () => { throw new Error('base coupée'); } }, /base coupée/]])) {
    for (const fermee of [0, 1]) {
      const p = passage(); p.porte.fermee = fermee;
      if (attendu) await assert.rejects(p.lancer(o), attendu); else { const r = await p.lancer(o); assert.deepEqual([r.ok, r.verifie], [false, false]); }
      assert.deepEqual(p.vus.map((x) => x[1].calcul), [null]);
    }
  }
});

test('VS-3 trace impossible : même journal, même réponse, « verifie : false », dit par le robot sans nombre ni nom de papier', async () => {
  const a = passage(), b = passage(); b.porte.fermee = 9;
  const ra = await a.lancer(), rb = await b.lancer();
  assert.deepEqual(sans(ra), sans(rb)); assert.equal(rb.verifie, false); assert.deepEqual(b.vus, []); assert.equal(await a.actif(), await b.actif());
  const c = passage(); const rc = await c.lancer({ reglages: () => { throw new Error('réglage illisible'); } }); assert.deepEqual([sans(rc), rc.verifie], [sans(ra), false]);
  for (const r of [ra, rb]) { const dits = /** @type {string[]} */ ([]); await calculsEntite(AN, E, /** @type {any} */ (async (/** @type {string} */ q) => (q.startsWith('op=journalentite') ? r : { ok: false, erreur: 'x' })), (m) => dits.push(m), {}).catch(() => {}); assert.equal(dits.filter((x) => x === `journal ${E} ${AN} : trace du calcul complet non gardée`).length, r.verifie ? 0 : 1); }
});

test('VS-4 provisoire, année validée, fiche illisible ou non lue : trace ni annulée ni écrite ; fiche apparue pendant le calcul : jamais bonne', async () => {
  const p = passage(); await demanderJournalProvisoire(AN, E, p.d({ jour: `${AN}-06-01`, annees: { jugees: [], limite: '04-30' } })); assert.deepEqual(p.vus, []);
  const fiche = async (/** @type {any} */ q) => { const cle = await q.actif(), v = (await q.faits.lire([cle])).get(cle); return { version: VERSION_GEL, entite: E, an: AN, jour: '2032-01-07', le: '2032-01-07T10:00:00.123Z', auteur: 'utilisateur', cle, empreinte: empreinteEcritures(AN, v.ecritures), ecritures: v.ecritures.length }; };
  const st = stockageMemoire(), q = { ...passage() }; q.faits = creerFaits(st); const actif = () => q.faits.cleActive('journal-chelsy', AN), lancer = (/** @type {any} */ o = {}) => demanderJournal(AN, E, q.d({ faits: q.faits, ...o }));
  await lancer(); const f = await fiche({ faits: q.faits, actif }); q.vus.length = 0;
  // apparue pendant le calcul, sur le jeu d'avant : le nouveau calcul est refusé
  const r = await lancer({ calcul: (/** @type {any} */ x) => { st.inserer([[cleValidation(E, AN), f]]); const y = journalEntite(x); y.statuts = [...y.statuts, { quoi: 'inventé', statut: 'a-prouver', raison: 'x', comptes: [] }]; return y; } });
  assert.equal(r.fige, true); assert.equal('verifie' in r, false); assert.deepEqual(q.vus.map((x) => x[1].calcul), [null]); q.vus.length = 0;
  const v = await lancer(); assert.deepEqual([v.fige, 'verifie' in v, q.vus.length], [true, false, 0], 'année validée');
  const s2 = stockageMemoire(), f2 = creerFaits(s2); await s2.inserer([[cleValidation(E, AN), 'abîmée']]); const i = passage(); const ri = await demanderJournal(AN, E, i.d({ faits: f2 })); assert.deepEqual([ri.ok, ri.fige, i.vus.length], [false, true, 0]);
  const m = passage(); await assert.rejects(m.lancer({ faits: { ...m.faits, lire: async () => { throw new Error('muette'); } } }), /muette/); assert.deepEqual(m.vus, []);
});

/** écran : jeu rangé, sources et trace ; change(x) avant rangement */
async function ecran(/** @type {(x: any) => void} */ change = () => {}) {
  const st = stockageMemoire(), faits = creerFaits(st), pose = async (/** @type {string} */ nom, /** @type {any} */ v, jour = '2026-01-05T10:00:00Z') => { const k = cleJeu(nom, AN, v); await faits.ajouter([[k, v], [cleFin(nom, AN, new Date(jour)), { jeu: k }]]); return k; };
  const x = /** @type {any} */ ({ classement: await pose('classement-chelsy', { c: 1 }), releves: await pose('releves-chelsy', { r: 1 }), v: jeuSociete(E), t: { le: DEBUT.toISOString(), an: AN, reglages: empreinteReglagesSociete(E) }, apres: async () => {}, pose, st });
  x.v.version_code = VERSION_JOURNAL; x.v.sources = { classement: x.classement, releves: x.releves };
  await change(x); const cle = await pose('journal-chelsy', x.v); await x.apres(cle);
  const lus = /** @type {string[]} */ ([]), espion = { ...st, lire: async (/** @type {string[]} */ c) => { lus.push(...c); return st.lire(c); } };
  if (x.t) await st.inserer([[K, typeof x.t === 'object' && !Array.isArray(x.t) ? { calcul: cle, ...x.t } : x.t]]);
  /** @type {any} */ let r; const avant = [console.log, console.warn]; console.log = console.warn = () => {};
  try { await opValider({ url: `/api/home?op=valider-annee&e=chelsy&an=${AN}`, method: 'GET', headers: {} }, {}, { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => { r = { s, c: copie(c) }; }, guard: () => true, maintenant: new Date('2032-02-05T09:00:00.000Z'), faits: x.faits || creerFaits(/** @type {any} */ (espion)) }); } finally { [console.log, console.warn] = avant; }
  return { ...r, lus, x, raisons: r.c.groupes ? r.c.groupes.flatMap((/** @type {any} */ g) => g.raisons.map((/** @type {any} */ y) => y.texte)) : null };
}

test('VS-5 trace du jeu actif, d\'aujourd\'hui ou d\'hier : la seule raison en moins est la fraîcheur ; heure rendue ; jamais « prêt » ni clé de clic ; contenu des sources pas téléchargé', async () => {
  const s = await ecran((x) => { x.t = null; }); assert.deepEqual([s.s, s.c.etat, s.c.controle_le, s.raisons.filter((/** @type {string} */ y) => y === FRAIS).length], [200, 'bloque', null, 1]);
  for (const le of [DEBUT.toISOString(), '2032-02-03T23:00:00.000Z']) {
    const r = await ecran((x) => { x.t.le = le; }); assert.deepEqual([r.s, r.c.etat, r.c.controle_le, r.c.lignes, r.c.papiers], [200, 'bloque', le, s.c.lignes, s.c.papiers]); assert.equal('calcul' in r.c, false);
    assert.deepEqual(r.raisons, s.raisons.filter((/** @type {string} */ y) => y !== FRAIS)); assert.ok(r.raisons.length);
    assert.deepEqual(r.lus.filter((/** @type {string} */ c) => /^jeu:(classement|releves)/.test(c)), []);
    assert.ok(R.lire(r.c, { entite: 'chelsy', an: AN })); assert.equal(R.demande(r.c, { entite: 'chelsy', an: AN }), null);
  }
});

test('VS-6 trace qui ne vaut pas : absente, annulée, autre jeu, autre année, avant-hier, futur, forme inconnue, autres réglages, autre société', async () => {
  for (const t of [null, 'x', [], {}, { le: 5 }, { calcul: null }, { calcul: `jeu:journal-chelsy:${AN}:${'d'.repeat(64)}` }, { an: AN - 1 }, { le: '2032-02-03T22:59:59.000Z' }, { le: '2032-02-05T09:00:00.001Z' }, { reglages: 'autre' }, { reglages: undefined }]) {
    const r = await ecran((x) => { x.t = t && typeof t === 'object' && !Array.isArray(t) && Object.keys(t).length ? { ...x.t, ...t } : t; }); assert.deepEqual([r.s, r.c.etat, r.c.controle_le, r.raisons.includes(FRAIS)], [200, 'bloque', null, true], JSON.stringify(t));
  }
  const autre = await ecran(async (x) => { x.t = null; x.apres = async (/** @type {string} */ cle) => { for (const k of [CLE_CONTROLE_SOCIETE('ZETA', AN), CLE_CONTROLE(AN)]) await x.st.inserer([[k, { ...traceDe(AN, cle, DEBUT.toISOString()), reglages: empreinteReglagesSociete(E) }]]); }; });
  assert.equal(autre.raisons.includes(FRAIS), true); assert.equal(CLE_CONTROLE(AN), `base-journal-controle:${AN}`);
});

test('VS-7 source comparée ou version changée : « à recalculer » seul, aucun nombre, même avec une trace bonne ; source nulle sans jeu actif : fraîcheur, autres raisons gardées', async () => {
  const cas = /** @type {Record<string, (x: any) => any>} */ ({ classement: (x) => x.pose('classement-chelsy', { c: 2 }, '2026-01-06T10:00:00Z'), relevés: (x) => x.pose('releves-chelsy', { r: 2 }, '2026-01-06T10:00:00Z'), version: (x) => { x.v.version_code = 'journal-0'; },
    'sans version': (x) => { delete x.v.version_code; }, 'sans classement': (x) => { delete x.v.sources.classement; }, 'sans sources': (x) => { x.v.sources = {}; }, 'nul, un jeu actif': (x) => { x.v.sources.releves = null; } });
  for (const [nom, f] of Object.entries(cas)) { const r = await ecran(f); assert.deepEqual([r.s, r.c.etat, r.c.controle_le, r.c.lignes, r.c.papiers, r.raisons], [200, 'bloque', null, null, null, ['Le journal est à recalculer']], nom); }
  const st = stockageMemoire(), faits = creerFaits(st), v = jeuSociete(E); v.version_code = VERSION_JOURNAL; v.sources = /** @type {any} */ ({ classement: null, releves: null });
  const k = cleJeu('journal-chelsy', AN, v); await faits.ajouter([[k, v], [cleFin('journal-chelsy', AN, new Date('2026-01-05T10:00:00Z')), { jeu: k }]]); await st.inserer([[K, { ...traceDe(AN, k, DEBUT.toISOString()), reglages: empreinteReglagesSociete(E) }]]);
  const r = await ecran((x) => { x.faits = faits; }); assert.equal(r.c.etat, 'bloque'); assert.ok(r.raisons.includes(FRAIS) && r.raisons.length > 1); assert.ok(r.c.lignes);
  const muet = await ecran((x) => { x.faits = { ...faits, cleActive: async () => { throw new Error('secret'); } }; }); assert.deepEqual([muet.s, muet.c.error], [503, 'base']); assert.doesNotMatch(JSON.stringify(muet.c), /secret/);
});

test('VS-8 de bout en bout : le vrai passage, puis l\'écran, à la même base', async () => {
  const st = stockageMemoire(), faits = creerFaits(st), p = passage(), T = /** @type {any[]} */ ([]);
  for (const nom of ['classement-chelsy', 'releves-chelsy']) { const v = nom.startsWith('cl') ? { colonnes: [], compteurs: { lignes: 0 }, lignes: [] } : { comptes: [] }, k = cleJeu(nom, AN, v); await faits.ajouter([[k, v], [cleFin(nom, AN, new Date('2026-01-01T00:00:00Z')), { jeu: k }]]); }
  const r = await demanderJournal(AN, E, p.d({ faits, reglages: undefined, calcul: calcul((y) => { const { ecritures, balance, auxiliaires, controles } = jeuSociete(E); Object.assign(y.journal, { ecritures, balance, auxiliaires, controles }); }), depot: { etatEcrire: async (/** @type {string} */ k, /** @type {any} */ v) => { T.push([k, v]); } } }));
  assert.equal(r.verifie, true); await st.inserer([T[1]]);
  /** @type {any} */ let c; const log = console.log; console.log = () => {};
  try { await opValider({ url: `/api/home?op=valider-annee&e=chelsy&an=${AN}`, method: 'GET', headers: {} }, {}, { send: (/** @type {any} */ _r, /** @type {number} */ _s, /** @type {any} */ x) => { c = x; }, guard: () => true, maintenant: new Date('2032-02-05T09:00:00.000Z'), faits }); } finally { console.log = log; }
  assert.deepEqual([c.code, c.controle_le], [undefined, DEBUT.toISOString()]);
});

test('VS-9 réglages : un changement, ou un nom de donateur cité, change l\'empreinte ; la liste couvre tout réglage lu par le calcul d\'une société', () => {
  const F = copie(FICHIERS), base = empreinteReglagesSociete(E, F, () => 'a'); assert.equal(base, empreinteReglagesSociete(E, copie(F), () => 'a')); assert.notEqual(base, empreinteReglagesSociete('FCI', F, () => 'a'));
  for (const nom of Object.keys(F)) { const G = copie(F); G[nom].invente = 1; assert.notEqual(empreinteReglagesSociete(E, G, () => 'a'), base, nom); }
  assert.ok(F['journal-entites.json'].entites[E].od.don.donateurs.length); assert.notEqual(empreinteReglagesSociete(E, F, () => 'b'), base);
  const lus = new Set(), vus = new Set(), code = (/** @type {string} */ f) => readFileSync(f, 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '');
  const noter = (/** @type {string} */ f) => { for (const m of code(f).matchAll(/\(\s*['`](?:\.\.?\/)+config\/([^'`]+)['`]/g)) lus.add(m[1]); };
  const pile = [resolve('compta/faits/journal-entite.js')];
  while (pile.length) { const f = /** @type {string} */ (pile.pop()); if (vus.has(f) || !existsSync(f) || relative('.', f).startsWith('api')) continue; vus.add(f); noter(f); for (const m of code(f).matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)) pile.push(resolve(dirname(f), m[1])); }
  assert.ok(vus.size > 20); for (const f of ['api/_compta_journal_entite.js', 'api/_compta_journal.js', 'compta/preuves/ouverture-lue.js', 'compta/preuves/releves.js']) noter(f);
  lus.delete('annees-jugees.json'); // décide seulement si l'on calcule
  lus.delete('liasses-deposees.json'); // réglage privé, importé par compta/preuves/prets-interets.js : textes des prêts de la location meublée, aucun usage par une société
  lus.delete('${m[1]}'); // refConfig : toute « ref » des réglages de la société est résolue dans l'empreinte (VS-12)
  assert.deepEqual([...lus].sort(), Object.keys(FICHIERS).sort());
});

test('VS-10 phrase : société « Recalculé le …, avec les papiers déjà lus » ; location meublée inchangée', () => {
  const v = { controle_le: DEBUT.toISOString() };
  assert.equal(R.controle(v, { entite: 'zeta' }), 'Recalculé le 5 février 2032 à 6 h 40, avec les papiers déjà lus'); assert.equal(R.controle(v, { entite: R.LMNP }), 'Contrôlé en entier le 5 février 2032 à 6 h 40');
});

test('VS-11 autre société, autre année : même comportement, trace à son nom', async () => {
  const p = passage(), an = AN + 1, r = await demanderJournal(an, 'fci', p.d({ annees: { jugees: [an], limite: '04-30' } }));
  assert.deepEqual([r.ok, r.verifie, p.vus.map((x) => x[0])], [true, true, [`base-journal-controle:fci:${an}`, `base-journal-controle:fci:${an}`]]); assert.equal(p.vus[1][1].calcul, await p.faits.cleActive('journal-fci', an));
});

test('VS-12 chaque référence des réglages compte (donateurs, titulaire, associés), où qu\'elle soit', () => {
  const refs = (/** @type {any} */ x) => /** @type {any[]} */ (!x || typeof x !== 'object' ? [] : Object.entries(x).flatMap(([k, v]) => (k === 'ref' ? [v] : refs(v)))); let n = 0;
  for (const S of ['CHELSY', 'FCI']) for (const ref of new Set(refs(FICHIERS['journal-entites.json'].entites[S]))) { n++; assert.notEqual(empreinteReglagesSociete(S, FICHIERS, (r) => (r === ref ? 'b' : 'a')), empreinteReglagesSociete(S, FICHIERS, () => 'a'), `${S} ${ref}`); }
  assert.ok(n >= 2); const src = JSON.stringify(FICHIERS['journal-entites.json'].entites.FCI.od.inventaire.titres.cloture.titulaire); assert.match(src, /"ref"/);
});

test('VS-13 fiche de validation apparue après le rangement du nouveau jeu : trace jamais bonne', async () => {
  const st = stockageMemoire(), f0 = creerFaits(st), p = passage(); await demanderJournal(AN, E, p.d({ faits: f0 })); p.vus.length = 0;
  const cle = await f0.cleActive('journal-chelsy', AN), v = (await f0.lire([cle])).get(cle), fiche = { version: VERSION_GEL, entite: E, an: AN, jour: '2032-01-07', le: '2032-01-07T10:00:00.123Z', auteur: 'utilisateur', cle, empreinte: empreinteEcritures(AN, v.ecritures), ecritures: v.ecritures.length };
  let une = true; const faits = { ...f0, ajouter: async (/** @type {any} */ x) => { const r = await f0.ajouter(x); if (une) { une = false; await st.inserer([[cleValidation(E, AN), fiche]]); } return r; } };
  const r = await demanderJournal(AN, E, p.d({ faits, calcul: calcul((y) => { y.statuts = [...y.statuts, { quoi: 'inventé', statut: 'a-prouver', raison: 'x', comptes: [] }]; }) }));
  assert.deepEqual([une, r.fige, 'verifie' in r, p.vus.map((x) => x[1].calcul), await f0.cleActive('journal-chelsy', AN)], [false, true, false, [null], cle]);
});

test('VS-14 deux passages en même temps : la trace gardée ne vaut que pour le jeu actif', async () => {
  const p = passage(); /** @type {(x?: any) => void} */ let ouvrir = () => {}; const attente = new Promise((ok) => { ouvrir = ok; });
  let bloque = true; const lent = p.lancer({ base: async () => { if (bloque) await attente; return []; } }); // parti le premier, fini le dernier
  await new Promise((ok) => setTimeout(ok, 20)); const vite = await p.lancer({ calcul: calcul((y) => { y.statuts = [...y.statuts, { quoi: 'inventé', statut: 'a-prouver', raison: 'x', comptes: [] }]; }) }); assert.equal(vite.verifie, true);
  const deVite = p.vus.at(-1)[1]; assert.equal(deVite.calcul, await p.actif()); bloque = false; ouvrir(); assert.equal((await lent).verifie, true);
  const derniere = p.vus.at(-1)[1]; assert.notEqual(derniere.calcul, deVite.calcul); assert.ok(derniere.le < deVite.le, 'heure du début du passage qui a écrit');
  assert.equal(controleLe(deVite, { an: AN, calcul: derniere.calcul, maintenant: new Date('2032-02-05T09:00:00Z'), jourDe: (d) => d.toISOString().slice(0, 10) }), null);
});

test('VS-15 année validée : une panne des lectures de fraîcheur ne la cache pas', async () => {
  const st = stockageMemoire(), f0 = creerFaits(st), v = jeuSociete(E), k = cleJeu('journal-chelsy', AN, v); await f0.ajouter([[k, v], [cleFin('journal-chelsy', AN, new Date('2026-01-05T10:00:00Z')), { jeu: k }]]);
  await st.inserer([[cleValidation(E, AN), { version: VERSION_GEL, entite: E, an: AN, jour: '2032-01-07', le: '2032-01-07T10:00:00.123Z', auteur: 'utilisateur', cle: k, empreinte: empreinteEcritures(AN, v.ecritures), ecritures: v.ecritures.length }]]);
  const r = await ecran((x) => { x.faits = { ...f0, cleActive: async () => { throw new Error('panne'); } }; }); assert.deepEqual([r.s, r.c.etat], [200, 'valide']);
});
