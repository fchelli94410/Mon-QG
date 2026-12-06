// COL15 (06/12/2026, DC8) : toute adresse de facturation d'une source est une boîte lue par la collecte, Indésirables compris ;
// chaque boîte a son dernier passage réussi ; plus de 48 h sans passage = alerte bloquante de nuit ; les cases de ses sources
// sont « non vérifiées » (à vérifier), jamais « manque » ni vertes par la boîte. Lancé avec TZ=Europe/Paris (npm test).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BOITES, LMNP, GESTION, compiler, verifierLmnp } from '../api/_config.js';
import { etatsBoites, appliquerBoites, boiteDeDoc, controlesBoitesNuit, noterPassages, indesirablesConnus, lirePassages, boitesDeLEcran, CLE_PASSAGES } from '../api/_boites.js';
import { bilanNuit } from '../api/_bilan_nuit.js';
import * as L from '../api/_lmnp.js';

const T = Date.parse('2026-12-06T05:10:00Z'), H = 3600e3;
const iso = (t) => new Date(t).toISOString();
const frais = { altedis: { inbox: iso(T - 2 * H), junkemail: iso(T - 3 * H) } };
const vieux = { altedis: { inbox: iso(T - 50 * H), junkemail: iso(T - 3 * H) } };
const memoire = (init = {}) => { const m = new Map(Object.entries(init)); return { m, lire: async (k) => m.get(k) ?? null, ecrire: async (k, v) => { m.set(k, v); return v; } }; };
// Un groupe de cases comme le moteur les rend (bien LMNP ou groupe d'une société)
const groupe = () => ({ id: 'g', nom: 'Groupe test', compte: { ok: 1, manque: 2, a_verifier: 0, a_venir: 1, introuvable: 0 }, docs: [
  { id: 'gerance', nom: 'Relevé de gérance', collecte: 'mail', cases: [
    { periode: '2026-09', etat: 'ok', fichiers: [{ nom: '2026-09 - Gérance.pdf', lien: 'u' }] },
    { periode: '2026-10', etat: 'manque', aDemander: true },
    { periode: '2026-12', etat: 'a_venir' }] },
  { id: 'tf', nom: 'Taxe foncière', collecte: 'toi', cases: [{ periode: '2026', etat: 'manque' }] }
] });
const tousLesDocs = () => [...LMNP.biens.flatMap((b) => b.docs), ...Object.values(GESTION.societes).flatMap((s) => s.groupes.flatMap((g) => g.docs))];

test('COL15 config : altedis lue avec Indésirables, cf@ non connectée, Gmail jamais lu ; une boîte inconnue est refusée', () => {
  const par = Object.fromEntries(BOITES.boites.map((b) => [b.id, b]));
  assert.equal(BOITES.principale, 'altedis');
  assert.equal(BOITES.delaiHeures, 48);
  assert.equal(par.altedis.adresse, 'fchelli@altedis.com');
  assert.deepEqual(par.altedis.dossiers.map((d) => d.id), ['inbox', 'junkemail']);
  assert.equal(par.fci.adresse, 'cf@fci-consulting.fr');
  assert.equal(par.fci.lecture, 'non_connectee');
  assert.equal(par.gmail.adresse, 'chellifranck@gmail.com');
  assert.equal(par.gmail.lecture, 'jamais');
  // aucune adresse inventée : chaque boîte citée par un document existe ; sans champ, un document « mail » dépend de la principale
  const ids = new Set(BOITES.boites.map((b) => b.id));
  for (const d of tousLesDocs()) if (d.boite !== undefined) assert.ok(ids.has(d.boite), `${d.id} : boîte ${d.boite}`);
  assert.equal(boiteDeDoc({ collecte: 'mail' }), 'altedis');
  assert.equal(boiteDeDoc({ collecte: 'toi' }), null);
  assert.equal(boiteDeDoc({ collecte: 'toi', boite: 'gmail' }), 'gmail');
  const brut = JSON.parse(fs.readFileSync(new URL('../config/lmnp.json', import.meta.url), 'utf8'));
  brut.biens[0].docs[0].boite = 'boite-inventee';
  assert.ok(verifierLmnp(compiler(brut, 'lmnp.json')).some((e) => /boîte « boite-inventee » absente/.test(e)));
});

test('COL15 : dernier passage réussi par dossier ; plus de 48 h = panne ; Indésirables jamais lus = jamais ; cf@ et Gmail non lues', () => {
  const ok = etatsBoites({ passages: frais, maintenant: T });
  const a = ok.find((e) => e.id === 'altedis');
  assert.equal(a.etat, 'ok'); assert.equal(a.lue, true);
  assert.equal(a.dernierReussi, frais.altedis.junkemail, 'dernier passage de la boîte = le plus ancien de ses dossiers');
  const panne = etatsBoites({ passages: vieux, maintenant: T }).find((e) => e.id === 'altedis');
  assert.equal(panne.etat, 'panne'); assert.equal(panne.lue, false);
  assert.match(panne.message, /Boîte de réception non lu depuis 50 h \(dernier passage réussi le 04\/12 à 04:10\)/);
  const sansJunk = etatsBoites({ passages: { altedis: { inbox: iso(T) } }, maintenant: T }).find((e) => e.id === 'altedis');
  assert.equal(sansJunk.etat, 'jamais');
  assert.match(sansJunk.message, /Indésirables jamais lu/);
  assert.equal(etatsBoites({ passages: {}, maintenant: T }).find((e) => e.id === 'altedis').etat, 'jamais');
  const fci = ok.find((e) => e.id === 'fci'), gmail = ok.find((e) => e.id === 'gmail');
  assert.equal(fci.etat, 'non_connectee'); assert.equal(fci.lue, false);
  assert.equal(gmail.etat, 'jamais_lue'); assert.equal(gmail.lue, false);
  assert.match(gmail.message, /jamais lu.*changer l'adresse de facturation/);
  // passages illisibles = boîte non vérifiée ; mémoire pas branchée (poste, tests) = non mesurée, cases laissées
  assert.equal(etatsBoites({ erreur: 'mémoire 500', maintenant: T }).find((e) => e.id === 'altedis').etat, 'inconnu');
  assert.equal(etatsBoites({ nonMesure: true, maintenant: T }).find((e) => e.id === 'altedis').nonMesure, true);
});

test('COL15 : boîte OK → cases inchangées ; seules les sources hors catalogue des boîtes non lues sont des trous', () => {
  const g = groupe(), avant = structuredClone(g);
  const trous = appliquerBoites([g], etatsBoites({ passages: frais, maintenant: T }));
  assert.deepEqual(g, avant);
  assert.ok(!trous.some((t) => t.document));
  assert.deepEqual(trous.map((t) => `${t.source}@${t.boite}`).sort(), ['Bolt@fci', 'Notion@gmail', 'Uber@fci']);
});

test('COL15 : boîte en panne (> 48 h) → ses cases « manque » passent à « non vérifié » (à vérifier), jamais vertes ni « manque »', () => {
  const g = groupe();
  const trous = appliquerBoites([g], etatsBoites({ passages: vieux, maintenant: T }));
  const [ok, manque, avenir] = g.docs[0].cases;
  assert.equal(manque.etat, 'a_verifier');
  assert.equal(manque.nonVerifie, true);
  assert.match(manque.motif, /^non vérifié : fchelli@altedis\.com : Boîte de réception non lu depuis 50 h/);
  assert.equal(manque.aDemander, undefined, 'non vérifié : rien à demander à Franck');
  assert.equal(ok.etat, 'ok', 'une case déjà reçue garde sa pièce');
  assert.equal(avenir.etat, 'a_venir');
  assert.equal(g.docs[1].cases[0].etat, 'manque', 'document récupéré sur un site (pas par mail) : la boîte ne change rien');
  assert.deepEqual(g.compte, { ok: 1, manque: 1, a_verifier: 1, a_venir: 1, introuvable: 0 });
  const t = trous.find((x) => x.document === 'Relevé de gérance');
  assert.equal(t.boite, 'altedis'); assert.equal(t.etat, 'panne'); assert.equal(t.cases_non_verifiees, 1);
  // aucune case ne reste « manque » pour une source dont la boîte n'est pas lue
  assert.ok(!g.docs[0].cases.some((c) => c.etat === 'manque'));
});

test('COL15 : une source dont l’adresse n’est pas lue (cf@, Gmail) apparaît dans la liste des trous, même toute reçue', () => {
  const g = { id: 'g', nom: 'FCI frais', compte: { ok: 1, manque: 1, a_verifier: 0, a_venir: 0, introuvable: 0 }, docs: [
    { id: 'taxi', nom: 'Reçus de taxi', collecte: 'toi', boite: 'fci', cases: [{ periode: '2026-11', etat: 'ok', fichiers: [{ nom: 'x.pdf' }] }] },
    { id: 'notion', nom: 'Abonnement Notion', collecte: 'mail', boite: 'gmail', cases: [{ periode: '2026-11', etat: 'manque', aDemander: true }] }] };
  const trous = appliquerBoites([g], etatsBoites({ passages: frais, maintenant: T }));
  const taxi = trous.find((t) => t.document === 'Reçus de taxi'), notion = trous.find((t) => t.document === 'Abonnement Notion');
  assert.equal(taxi.adresse, 'cf@fci-consulting.fr'); assert.equal(taxi.etat, 'non_connectee'); assert.equal(taxi.cases_non_verifiees, 0);
  assert.equal(notion.adresse, 'chellifranck@gmail.com');
  assert.match(g.docs[1].cases[0].motif, /non vérifié : chellifranck@gmail\.com n'est jamais lue : Gmail n'est jamais lu .*changer l'adresse de facturation/);
  assert.equal(g.docs[1].cases[0].etat, 'a_verifier');
  // mémoire pas branchée : boîte du tri non mesurée, ses cases ne bougent pas ; cf@ et Gmail restent non lues (config)
  const g2 = groupe(); appliquerBoites([g2], etatsBoites({ nonMesure: true, maintenant: T }));
  assert.equal(g2.docs[0].cases[1].etat, 'manque');
});

test('COL15 nuit : boîte non lue depuis plus de 48 h = alerte bloquante ; cf@ et Gmail = alerte permanente', async () => {
  const okNuit = await controlesBoitesNuit({ lire: memoire({ [CLE_PASSAGES]: frais }).lire, maintenant: T });
  assert.ok(okNuit.every((c) => c.bloquant && c.decl === 'boîtes mail'));
  assert.ok(!okNuit.some((c) => c.message.startsWith('fchelli@altedis.com')), 'boîte lue il y a 2 h : pas d’alerte');
  assert.ok(okNuit.some((c) => /cf@fci-consulting\.fr n'est pas connectée.*Bolt, Uber/.test(c.message)));
  assert.ok(okNuit.some((c) => /chellifranck@gmail\.com.*Notion/.test(c.message)));
  const ko = await controlesBoitesNuit({ lire: memoire({ [CLE_PASSAGES]: vieux }).lire, maintenant: T });
  assert.ok(ko.some((c) => c.bloquant && /fchelli@altedis\.com : Boîte de réception non lu depuis 50 h/.test(c.message)));
  const panne = await controlesBoitesNuit({ lire: async () => { throw new Error('mémoire 503'); }, maintenant: T });
  assert.ok(panne.some((c) => c.bloquant && /altedis.*illisibles \(mémoire 503\)/.test(c.message)));
  // boîte non connectée sans aucune source (ni document, ni source connue) : pas d'alerte
  const conf = { ...BOITES, boites: BOITES.boites.map((b) => ({ ...b, sourcesHorsCases: [] })) };
  const sansSource = await controlesBoitesNuit({ lire: memoire({ [CLE_PASSAGES]: frais }).lire, maintenant: T, conf });
  assert.deepEqual(sansSource, []);
  // dans le bilan de nuit : alerte bloquante, compteur des 30 nuits remis à 0
  const b = memoire({ sauvegarde: { quand: '2026-12-06T02:00:00Z' }, [CLE_PASSAGES]: vieux });
  const r = await bilanNuit({ ...b, robotsEnPanne: async () => [], echeancesDuJour: async () => [], archivesImpots: async () => [], maintenant: T });
  assert.ok(r.bloquantes.some((x) => /^boîtes mail : fchelli@altedis\.com/.test(x)), r.bloquantes.join(' | '));
  assert.equal(r.compteur.n, 0);
});

test('COL15 : le tri note le passage de chaque dossier ; Indésirables : sources connues seulement, échec = rien de noté', async () => {
  const b = memoire({ [CLE_PASSAGES]: { altedis: { inbox: 'ancien' }, _maj: 'x' } });
  const v = await noterPassages('altedis', { junkemail: iso(T) }, b);
  assert.deepEqual(v, { altedis: { inbox: 'ancien', junkemail: iso(T) } });
  const notes = [];
  const mails = [{ id: '1', from: { emailAddress: { address: 'facture@connu.fr' } } }, { id: '2', from: { emailAddress: { address: 'pub@spam.biz' } } }];
  const pris = await indesirablesConnus('jeton', { get: async (at, url) => { assert.match(url, /mailFolders\/junkemail\/messages/); return { value: mails }; }, noter: async (bx, d) => notes.push([bx, Object.keys(d)]), connu: (m) => /connu/.test(m.from.emailAddress.address) });
  assert.deepEqual(pris.map((m) => [m.id, m.indesirable]), [['1', true]]);
  assert.deepEqual(notes, [['altedis', ['junkemail']]]);
  const rien = await indesirablesConnus('jeton', { get: async () => { throw new Error('Graph 503'); }, noter: async () => notes.push('x') });
  assert.deepEqual(rien, []); assert.equal(notes.length, 1, 'Indésirables non lus : aucun passage noté');
  assert.deepEqual(await lirePassages(async () => { throw Object.assign(new Error('pas branchée'), { pasBranchee: true }); }), { passages: null, erreur: null, nonMesure: true });
  // le tri appelle bien ces deux fonctions (boîte de réception après rangement, Indésirables avec la collecte des pièces)
  const tri = fs.readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.match(tri, /indesirablesConnus\(j\.at\)/);
  assert.match(tri, /noterPassages\(x\.PRINCIPALE, \{ inbox:/);
});

test('COL15 écran : total recalculé et trous rendus (boitesDeLEcran)', async () => {
  const g = groupe(), data = { total: { ok: 1, manque: 2, a_verifier: 0, a_venir: 1, introuvable: 0, a_classer: 0 } };
  const r = await boitesDeLEcran(data, [g], { lire: memoire({ [CLE_PASSAGES]: vieux }).lire, maintenant: T });
  assert.deepEqual(data.total, { ok: 1, manque: 1, a_verifier: 1, a_venir: 1, introuvable: 0, a_classer: 0 });
  assert.ok(r.trous.some((t) => t.document === 'Relevé de gérance'));
  assert.equal(r.etats.find((e) => e.id === 'altedis').etat, 'panne');
});

// Écran LMNP complet (OneDrive, Notion et mémoire simulés) : boîte principale en panne → cases « mail » à vérifier, trous dits
const AN = Number(L.aujourdhuiParis().slice(0, 4));
async function etatLmnpAvec(passages) {
  const sauve = { u: process.env.SUPABASE_URL, k: process.env.SUPABASE_SERVICE_KEY }, fetch0 = globalThis.fetch;
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_KEY = 'cle-de-test';
  const json = (x) => new Response(JSON.stringify(x), { status: 200, headers: { 'Content-Type': 'application/json' } });
  globalThis.fetch = /** @type {any} */ (async (u) => {
    const url = decodeURIComponent(String(u));
    if (url.includes(`qg_etat?select=valeur,maj&cle=eq.${CLE_PASSAGES}`)) return json([{ valeur: passages, maj: iso(Date.now()) }]);
    if (url.includes('base.test')) return json([]);
    if (url.includes('api.notion.com')) return json({ results: [] });
    return new Response('', { status: 404 });
  });
  try { return await L.etatLMNP('jeton', { an: AN, frais: true }); } finally {
    globalThis.fetch = fetch0;
    if (sauve.u === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = sauve.u;
    if (sauve.k === undefined) delete process.env.SUPABASE_SERVICE_KEY; else process.env.SUPABASE_SERVICE_KEY = sauve.k;
  }
}
const casesMail = (d) => d.biens.flatMap((b) => b.docs.filter((x) => x.collecte === 'mail').flatMap((x) => x.cases));

test('COL15 écran LMNP : boîte lue → « manque » ; boîte en panne → « non vérifié », dans les trous et le résumé', async () => {
  const maintenant = Date.now();
  const lue = await etatLmnpAvec({ altedis: { inbox: iso(maintenant - H), junkemail: iso(maintenant - H) } });
  assert.ok(casesMail(lue).some((c) => c.etat === 'manque'), 'aucun fichier : des cases « mail » manquent');
  assert.ok(!casesMail(lue).some((c) => c.nonVerifie));
  assert.ok(!lue.boites.trous.some((t) => t.document));
  const panne = await etatLmnpAvec({ altedis: { inbox: iso(maintenant - 72 * H), junkemail: iso(maintenant - H) } });
  assert.ok(!casesMail(panne).some((c) => c.etat === 'manque' || (c.etat === 'ok' && !(c.fichiers || []).length)));
  assert.ok(casesMail(panne).some((c) => c.etat === 'a_verifier' && /^non vérifié : fchelli@altedis\.com/.test(c.motif)));
  assert.ok(panne.boites.trous.some((t) => t.boite === 'altedis' && t.etat === 'panne'));
  assert.equal(panne.autocontrole.anomalies.filter((a) => /compteur|total/.test(a.code)).length, 0, 'compteurs recalculés');
  const r = L.resumeEtatLMNP(panne);
  assert.ok(r.boites_non_lues.some((t) => t.boite === 'altedis'));
  assert.ok(r.a_verifier.some((x) => /non vérifié/.test(x.motif || '')));
});
