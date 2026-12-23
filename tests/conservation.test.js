// CON1 (empreinte SHA-256 et date de chaque pièce, échantillon recalculé chaque nuit) et CON2 (export CSV complet relu sans
// Vercel, Supabase ni Notion). Sans réseau : OneDrive et la base sont simulés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as C from '../api/_conservation.js';
const P = await import('../api/_pieces.js');

const sha = (t) => createHash('sha256').update(t).digest('hex');

test('CON1 : empreinte = SHA-256 du contenu, avec taille et date', () => {
  const e = C.empreintePiece(Buffer.from('facture EDF'), '2026-12-06T02:00:00.000Z');
  assert.deepEqual(e, { sha256: sha('facture EDF'), taille: 11, le: '2026-12-06T02:00:00.000Z' });
  assert.equal(C.empreinte('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('CON1 : le robot des fiches note l’empreinte de chaque pièce lue, hors de qg_pieces (pas de nouvelle colonne)', async () => {
  const depot = P.depotMemoire();
  const f = { id: 'F1', nom: '2026-03 facture.pdf', dossier: 'X', modifie: '2026-03-02T00:00:00Z', bien: 'b', docs: [{ id: 'fac', nom: 'Facture', freq: 'mois' }], biens: [{ id: 'b', nom: 'B' }] };
  const lire = async () => ({ texte: 'Facture de mars 2026, montant total 120,00 euros TTC, fournisseur EDF.', empreinte: C.empreintePiece(Buffer.from('pdf F1'), '2026-12-06T02:00:00.000Z') });
  const ia = async () => ({ out: { type_doc: 'fac', periode: '2026-03', montant: 120, confiance: 0.9, bien: 'b' } });
  const r = await P.remplirFiches([f], { depot, lire, ia });
  assert.equal(r.empreintes.length, 1);
  assert.equal(r.empreintes[0].sha256, sha('pdf F1'));
  assert.ok(!('empreinte' in depot.lignes.get('F1')), 'la fiche écrite n’a pas de colonne empreinte');
  assert.ok(P.COLONNES.every((c) => c !== 'empreinte'));
  const cle = C.cleRegistre('lmnp', 2026, 0, 1);
  assert.equal(await P.noterEmpreintes(depot, cle, r.empreintes), 1);
  const reg = await depot.etatLire(cle);
  assert.deepEqual(reg.F1, { sha256: sha('pdf F1'), taille: 6, le: '2026-12-06T02:00:00.000Z', modifie: '2026-03-02T00:00:00Z', nom: '2026-03 facture.pdf' });
  // un scan illisible garde aussi son empreinte
  const scan = { ...f, id: 'F2', nom: 'scan.jpg' };
  const r2 = await P.remplirFiches([scan], { depot, lire: async () => ({ erreur: 'texte vide', empreinte: C.empreintePiece(Buffer.from('jpg')) }), ia });
  assert.equal(r2.empreintes.length, 1);
  assert.match(depot.lignes.get('F2').erreur, /^illisible/);
});

test('CON1 : empreinte changée pour la même pièce : l’ancienne reste dans « avant »', () => {
  let reg = C.ajouterEmpreintes({}, [{ id: 'A', sha256: sha('v1'), taille: 2, le: '2026-01-01' }]);
  reg = C.ajouterEmpreintes(reg, [{ id: 'A', sha256: sha('v1'), taille: 2, le: '2026-02-01' }]);
  assert.equal(reg.A.le, '2026-01-01', 'même contenu : date de la première empreinte gardée');
  reg = C.ajouterEmpreintes(reg, [{ id: 'A', sha256: sha('v2'), taille: 2, le: '2026-03-01' }, { id: 'B', sha256: 'pas une empreinte', taille: 1, le: 'x' }]);
  assert.equal(reg.A.sha256, sha('v2'));
  assert.deepEqual(reg.A.avant, [{ sha256: sha('v1'), le: '2026-01-01', modifie: null }]);
  assert.ok(!reg.B, 'empreinte illisible jamais gardée');
  const f = C.fusionRegistres([{ A: { sha256: '1', le: '2026-01-01' } }, { A: { sha256: '2', le: '2026-05-01' }, B: { sha256: '3', le: '2026-01-01' } }]);
  assert.deepEqual([f.A.sha256, f.B.sha256], ['2', '3']);
});

test('CON1 : échantillon de la nuit : moitié au moins revérifiée, les plus anciennes d’abord ; pièces sans empreinte complétées', () => {
  const fiches = Array.from({ length: 10 }, (_, i) => ({ id: `P${i}`, nom: `p${i}.pdf` }));
  const registre = Object.fromEntries(fiches.slice(0, 6).map((f, i) => [f.id, { sha256: sha(f.id), le: `2026-0${9 - i}-01` }]));
  const e = C.choisirEchantillon(fiches, registre, { n: 4 });
  assert.deepEqual(e.aVerifier.map((f) => f.id), ['P5', 'P4']);
  // 14/12 (point 30) : toutes les pièces sans empreinte sont posées (le budget de temps borne la nuit, pas le nombre)
  assert.deepEqual(e.aPoser.map((f) => f.id), ['P6', 'P7', 'P8', 'P9']);
  const gros = C.choisirEchantillon(Array.from({ length: 400 }, (_, i) => ({ id: `Q${i}` })), {}, { n: 50 });
  assert.equal(gros.aPoser.length, 400, 'retard du 14/12 : plus de 25 par nuit');
  const tout = C.choisirEchantillon(fiches, registre, { n: 50 });
  assert.equal(tout.aVerifier.length + tout.aPoser.length, 10);
  // la date de dernière vérification fait tourner l'échantillon
  const e2 = C.choisirEchantillon(fiches.slice(0, 6), registre, { n: 2, verifiees: { P5: '2026-12-06', P4: '2026-12-06' } });
  assert.deepEqual(e2.aVerifier.map((f) => f.id), ['P3', 'P2']);
});

const piece = (id, extra = {}) => ({ id, nom: `${id}.pdf`, modifie: '2026-10-01T00:00:00Z', ...extra });
const empreinteDe = (t, modifie = '2026-10-01T00:00:00Z') => ({ sha256: sha(t), taille: t.length, le: '2026-11-01', modifie });

test('CON1 : contrôle de nuit : altération (même date) = rouge et gardée ; modification datée = visible ; pièce sans empreinte posée', async () => {
  const depot = P.depotMemoire([piece('A'), piece('B'), piece('M'), piece('D'), { id: 'X', nom: 'x.xlsx', modifie: '1' }]);
  await depot.etatEcrire(C.cleRegistre('fci', 2026, 0, 6), { A: empreinteDe('a'), B: empreinteDe('b'), M: empreinteDe('m') });
  const contenus = { A: ['a'], B: ['b altéré'], M: ['m v2', '2026-11-20T08:00:00Z'], D: ['d'] };
  const telecharger = async (f) => ({ contenu: Buffer.from(contenus[f.id][0]), modifie: contenus[f.id][1] || '2026-10-01T00:00:00Z' });
  const r = await P.verifierEmpreintes('jeton', { depot, telecharger });
  assert.equal(r.ok, false);
  assert.deepEqual([r.pieces, r.verifiees, r.posees], [4, 3, 1], 'x.xlsx n’est pas une pièce suivie');
  assert.deepEqual([r.sansEmpreinteAvant, r.sansEmpreinte], [1, 0], '14/12 (point 30) : pièces sans empreinte comptées avant et après la nuit');
  assert.deepEqual(r.alterations.map((d) => [d.id, d.attendu, d.trouve]), [['B', sha('b'), sha('b altéré')]]);
  assert.deepEqual(r.modifiees.map((d) => [d.id, d.modifieAvant, d.modifieMaintenant]), [['M', '2026-10-01T00:00:00Z', '2026-11-20T08:00:00Z']]);
  assert.match(r.raisons[0], /altérée/);
  assert.deepEqual((await depot.etatLire('conservation:alertes')).map((a) => [a.type, a.id]), [['alteration', 'B']], 'la modification datée n’est pas une alerte');
  const reg = C.fusionRegistres(await depot.etatPrefixe(C.PREFIXE));
  assert.equal(reg.D.sha256, sha('d'));
  assert.equal(reg.B.avant[0].sha256, sha('b'), 'ancienne empreinte gardée');
  // nuit suivante, rien n'a bougé : vert
  const r2 = await P.verifierEmpreintes('jeton', { depot, telecharger });
  assert.deepEqual([r2.ok, r2.alterations.length, r2.raisons], [true, 0, []]);
});

test('CON1 : pièce disparue (404) = rouge ; tous les téléchargements en échec = rouge « 0 vérifiée »', async () => {
  const reg = { A: empreinteDe('a'), B: empreinteDe('b') };
  const ech = { aVerifier: [piece('A'), piece('B')], aPoser: [] };
  const disparue = await C.verifierEchantillon(ech, reg, { telecharger: async (f) => { if (f.id === 'B') throw Object.assign(new Error('404'), { statut: 404 }); return { contenu: Buffer.from('a') }; } });
  assert.deepEqual([disparue.ok, disparue.verifiees, disparue.disparues.map((d) => d.id)], [false, 1, ['B']]);
  assert.match(disparue.raisons[0], /disparue/);
  const panne = await C.verifierEchantillon(ech, reg, { telecharger: async () => { throw new Error('OneDrive a répondu 503'); } });
  assert.deepEqual([panne.ok, panne.verifiees, panne.erreurs.length], [false, 0, 2]);
  assert.match(panne.raisons[0], /0 vérifiée/);
  const rien = await C.verifierEchantillon({ aVerifier: [], aPoser: [] }, {}, { telecharger: async () => ({ contenu: '' }) });
  assert.equal(rien.ok, true, 'rien à vérifier : pas d’alerte');
});

test('CON1 : trop gros (plus de 60 Mo) = non vérifiable, jamais téléchargé ; budget de temps ; vérifications gardées lot par lot', async () => {
  assert.equal(C.TAILLE_MAX, P.TAILLE_MAX, 'même plafond que le robot de lecture');
  assert.ok(C.TAILLE_MAX_EMPREINTE > C.TAILLE_MAX, '14/12 : une pièce de plus de 15 Mo a aussi son empreinte');
  const reg = { G: { ...empreinteDe('g'), taille: C.TAILLE_MAX_EMPREINTE + 1 } };
  const vus = [];
  const tel = async (f) => { vus.push(f.id); if (f.id === 'H') throw Object.assign(new Error('trop gros'), { tropGros: true }); return { contenu: Buffer.from(f.id) }; };
  const r = await C.verifierEchantillon({ aVerifier: [piece('G')], aPoser: [piece('H')] }, reg, { telecharger: tel });
  assert.deepEqual(vus, ['H'], 'G (taille connue trop grosse) jamais téléchargée');
  assert.deepEqual(r.tropGros.map((x) => [x.id, x.detail]), [['G', 'non vérifiable : trop gros'], ['H', 'non vérifiable : trop gros']]);
  // 14 pièces, budget dépassé après le 1er lot de 6 : 8 restantes ; chaque lot gardé aussitôt
  let t = 0;
  const lots = [];
  const ech = { aVerifier: [], aPoser: Array.from({ length: 14 }, (_, i) => piece(`P${i}`)) };
  const b = await C.verifierEchantillon(ech, {}, { telecharger: async (f) => ({ contenu: Buffer.from(f.id) }), budgetMs: 40000, horloge: () => (t += 30000), apresLot: async (l) => { lots.push(l.nouvelles.length); } });
  assert.deepEqual([b.posees, b.restantes, lots], [6, 8, [6]]);
});

test('CON1 : téléchargement OneDrive : taille lue d’abord (trop gros = pas téléchargé), 404 = disparue, 401 = reconnexion', async () => {
  const appels = [];
  const graph = (status, size = 1) => async (url) => { appels.push(url); return { status, ok: status < 300, json: async () => ({ size, lastModifiedDateTime: '2026-11-02T00:00:00Z' }), arrayBuffer: async () => new TextEncoder().encode('x').buffer }; };
  assert.deepEqual(await P.telechargerParId('t', { id: 'A' }, { fetch: graph(200) }), { contenu: Buffer.from('x'), modifie: '2026-11-02T00:00:00Z' });
  appels.length = 0;
  await assert.rejects(P.telechargerParId('t', { id: 'A' }, { fetch: graph(200, 16e6) }), (e) => e.tropGros === true);
  assert.equal(appels.length, 1, 'contenu jamais demandé');
  await assert.rejects(P.telechargerParId('t', { id: 'A' }, { fetch: graph(404) }), (e) => e.statut === 404);
  await assert.rejects(P.telechargerParId('t', { id: 'A' }, { fetch: graph(401) }), (e) => e.reconnect === true);
});

test('CON1 (14/12, point 30) : empreinte au fil du téléchargement = empreinte du contenu entier, sans plafond de 15 Mo', async () => {
  const contenu = Buffer.alloc(20e6, 7); // 20 Mo : refusé par le robot de lecture, accepté ici
  const morceaux = [contenu.subarray(0, 5e6), contenu.subarray(5e6, 12e6), contenu.subarray(12e6)];
  const appels = [];
  const graph = (status, size, corps) => async (url) => {
    appels.push(url);
    let i = 0;
    return { status, ok: status < 300, json: async () => ({ size, lastModifiedDateTime: '2026-11-02T00:00:00Z' }),
      body: corps ? { getReader: () => ({ read: async () => (i < corps.length ? { done: false, value: corps[i++] } : { done: true }) }) } : undefined,
      arrayBuffer: async () => new Uint8Array(contenu).buffer };
  };
  const r = await P.empreinteParId('t', { id: 'A' }, { fetch: graph(200, contenu.length, morceaux) });
  assert.deepEqual(r, { sha256: C.empreinte(contenu), taille: contenu.length, modifie: '2026-11-02T00:00:00Z' });
  const sansFlux = await P.empreinteParId('t', { id: 'A' }, { fetch: graph(200, contenu.length) });
  assert.equal(sansFlux.sha256, C.empreinte(contenu));
  appels.length = 0;
  await assert.rejects(P.empreinteParId('t', { id: 'A' }, { fetch: graph(200, C.TAILLE_MAX_EMPREINTE + 1) }), (e) => e.tropGros === true);
  assert.equal(appels.length, 1, 'contenu jamais demandé au-delà du plafond');
  await assert.rejects(P.empreinteParId('t', { id: 'A' }, { fetch: graph(404, 1) }), (e) => e.statut === 404);
  await assert.rejects(P.empreinteParId('t', { id: 'A' }, { fetch: graph(403, 1) }), (e) => e.reconnect === true);
  // le contrôle de nuit accepte l'empreinte déjà calculée : même pièce = vérifiée sans alerte
  const reg = { A: { sha256: C.empreinte(contenu), taille: contenu.length, le: '2026-11-01', modifie: '2026-11-02T00:00:00Z' } };
  const v = await C.verifierEchantillon({ aVerifier: [{ id: 'A' }], aPoser: [{ id: 'B' }] }, reg, { telecharger: async (f) => (f.id === 'A' ? r : { sha256: C.empreinte('b'), taille: 1 }) });
  assert.deepEqual([v.ok, v.verifiees, v.posees, v.alterations.length, v.registre.B.sha256], [true, 1, 1, 0, C.empreinte('b')]);
});

// Réponse simulée (même forme que celle de Vercel) : statut et corps JSON
const reponse = () => { const r = { statusCode: 0, corps: '', headers: {}, setHeader(k, v) { r.headers[k] = v; }, end(x) { r.corps = String(x || ''); r.writableEnded = true; } }; return r; };

test('CON1 : op=empreintes : le vrai gestionnaire de /api/home répond (robot GitHub exigé), et rend le contrôle', async () => {
  const home = (await import('../api/home.js')).default;
  const res = reponse();
  await home({ url: '/api/home?op=empreintes', method: 'GET', headers: {}, query: { op: 'empreintes' } }, res);
  assert.deepEqual([res.statusCode, JSON.parse(res.corps)], [401, { error: 'refusé' }], 'op connue : sans jeton GitHub, refusée (une op inconnue répondrait autre chose)');
  const { opRobot, OPS_ROBOTS } = await import('../api/_home_ops.js');
  assert.ok(OPS_ROBOTS.includes('empreintes') && OPS_ROBOTS.includes('pieces'));
  const send = (r, status, body) => { r.statusCode = status; r.end(JSON.stringify(body)); };
  const ok = reponse();
  let portee = null;
  await opRobot('empreintes', { url: '/api/home?op=empreintes', headers: {} }, ok, { send, vientDeGithub: async () => true, jetonServeur: async (p) => { portee = p; return 'jeton'; }, pieces: { verifierEmpreintes: async (at) => ({ ok: true, at, verifiees: 50 }) } });
  assert.deepEqual([ok.statusCode, JSON.parse(ok.corps), portee], [200, { ok: true, at: 'jeton', verifiees: 50 }, 'Files.Read.All offline_access']);
  const sansOneDrive = reponse();
  await opRobot('empreintes', { url: '/x', headers: {} }, sansOneDrive, { send, vientDeGithub: async () => true, jetonServeur: async () => null });
  assert.equal(sansOneDrive.statusCode, 503);
  const panne = reponse();
  await opRobot('empreintes', { url: '/x', headers: {} }, panne, { send, vientDeGithub: async () => true, jetonServeur: async () => 'j', pieces: { verifierEmpreintes: async () => { throw new Error('base 500'); } } });
  assert.deepEqual([panne.statusCode, JSON.parse(panne.corps).message], [500, 'base 500']);
  const y = readFileSync(new URL('../.github/workflows/pieces.yml', import.meta.url), 'utf8');
  assert.match(y, /empreintes:\n\s+needs: fiches/);
});

const FEC = ['JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise',
  'BQ\tBanque\t1\t20260105\t627000\tFrais ; bancaires\t\t\tP1\t20260105\tFrais "carte"\t12,50\t0,00\t\t\t20260105\t\t',
  'BQ\tBanque\t1\t20260105\t512000\tBanque\t\t\tP1\t20260105\tFrais "carte"\t0,00\t12,50\t\t\t20260105\t\t'].join('\n');

test('CON2 : CSV : « ; », guillemets et retours à la ligne relus à l’identique', () => {
  const t = C.enCSV([{ a: 'x;y', b: 'il dit "oui"', c: 'deux\nlignes', d: 1.5 }, { a: null, b: '', c: 'z', d: 0 }], ['a', 'b', 'c', 'd']);
  assert.ok(t.startsWith('﻿a;b;c;d\r\n'));
  assert.deepEqual(C.lireCSV(t).lignes, [{ a: 'x;y', b: 'il dit "oui"', c: 'deux\nlignes', d: '1,5' }, { a: '', b: '', c: 'z', d: '0' }]);
});

test('CON2 : export complet (écritures, pièces avec empreinte, décisions) relu sans aucun service', () => {
  const fiches = [{ id: 'A', nom: 'a.pdf', dossier: 'D', modifie: '2026-01-01', type_doc: 'fac', periode: '2026-01', montant_centimes: 12050, bien: 'b', confiance: 0.9, source: 'contenu', lu_le: '2026-12-01', erreur: null }];
  const r = C.exportComplet({ fec: [{ societe: 'fci', an: 2026, texte: FEC }], fiches, registre: { A: { sha256: sha('a'), taille: 1, le: '2026-12-06' } }, decisions: [{ source: 'gestion-fci-2026', decisions: { 'fic|A': 'banque|releve' } }], le: '2026-12-06' });
  assert.deepEqual(Object.keys(r.fichiers).sort(), ['LISEZ-MOI.txt', 'decisions.csv', 'ecritures-fci-2026.csv', 'pieces.csv']);
  assert.deepEqual(r.relu, { ok: true, ecarts: [] });
  const ec = C.lireCSV(r.fichiers['ecritures-fci-2026.csv']).lignes;
  assert.deepEqual([ec.length, ec[0].CompteLib, ec[0].EcritureLib, ec[0].Debit, ec[1].Credit], [2, 'Frais ; bancaires', 'Frais "carte"', '12,50', '12,50']);
  const pc = C.lireCSV(r.fichiers['pieces.csv']).lignes[0];
  assert.deepEqual([pc.sha256, pc.montant_euros, pc.empreinte_le], [sha('a'), '120,50', '06/12/2026']); // 07/12 : 2 décimales, date JJ/MM/AAAA
  assert.deepEqual(C.lireCSV(r.fichiers['decisions.csv']).lignes, [{ source: 'gestion-fci-2026', cle: 'fic|A', valeur: 'banque|releve' }]);
  // relecture d'un export abîmé : écart dit
  const abime = { ...r.fichiers, 'ecritures-fci-2026.csv': r.fichiers['ecritures-fci-2026.csv'].replace('12,50;0,00', '13,50;0,00') };
  assert.equal(C.relireExport(abime, r.attendu).ok, false);
});

test('CON2 : montants « 1.234,56 », FEC en Montant + Sens (équilibre réel), cellules =, +, -, @ neutralisées', () => {
  assert.deepEqual(['1.234,56', '1 234,56', '1234.56', '-12,5', "'-12,50", '', 'abc'].map(C.montantCSV), [123456, 123456, 123456, -1250, -1250, 0, null]);
  const ms = ['JournalCode|EcritureNum|CompteNum|CompteLib|EcritureLib|Montant|Sens', 'BQ|1|627000|Frais|=HYPERLINK("x")|1.234,56|D', 'BQ|1|512000|Banque|@SOMME(A1)|1.234,56|C'].join('\n');
  const e = C.ecrituresCSV(ms, { societe: 'fci', an: 2026 });
  assert.deepEqual([e.debit, e.credit, e.illisibles], [123456, 123456, []]);
  const lu = C.lireCSV(e.csv).lignes;
  assert.deepEqual([lu[0].EcritureLib, lu[1].EcritureLib], ["'=HYPERLINK(\"x\")", "'@SOMME(A1)"], 'jamais une formule dans le tableur');
  assert.ok(C.exportComplet({ fec: [{ societe: 'fci', an: 2026, texte: ms }] }).relu.ok);
  const faux = ms.replace('1.234,56|C', '1.234,00|C');
  const r = C.exportComplet({ fec: [{ societe: 'fci', an: 2026, texte: faux }] });
  assert.equal(r.relu.ok, false, 'Montant + Sens déséquilibré : relecture en échec');
  const sensIllisible = C.exportComplet({ fec: [{ societe: 'fci', an: 2026, texte: ms.replace('|D', '|X') }] });
  assert.match(sensIllisible.relu.ecarts.join(' '), /illisible/);
  assert.equal(C.lireCSV(C.enCSV([{ a: '+33 6', b: -5 }], ['a', 'b'])).lignes[0].a, "'+33 6");
  assert.equal(C.lireCSV(C.enCSV([{ a: '+33 6', b: -5 }], ['a', 'b'])).lignes[0].b, '-5', 'nombre de l’outil non touché');
});

test('CON2 : le module et le script d’export n’appellent ni Vercel, ni Supabase, ni Notion, ni le réseau', () => {
  // 07/12 : + export de toutes les tables et règles des secrets ; aucune variable d'environnement lue (aucun secret ne peut en sortir)
  for (const f of ['../api/_conservation.js', '../api/_export_pdf.js', '../api/_export_tables.js', '../api/_secret.js', '../api/_reglages_copie.js', '../scripts/export-compta.mjs']) {
    const s = readFileSync(new URL(f, import.meta.url), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
    assert.doesNotMatch(s, /supabase|notion|vercel|fetch\(|https?:\/\/|process\.env/i, f);
    assert.deepEqual([...s.matchAll(/from '([^']+)'/g)].map((m) => m[1]).filter((m) => !m.startsWith('node:') && !['./_conservation.js', './_export_pdf.js', './_secret.js', './_reglages_copie.js', '../api/_export_tables.js', '../api/_secret.js', './_config.js'].includes(m)), [], f); // 07/12 (T13) : _config.js lit seulement config/ sur le disque
  }
});

test('CON2 : le script lit la sauvegarde de nuit et un FEC, écrit les CSV et les relit', () => {
  const dir = mkdtempSync(join(tmpdir(), 'export-'));
  const sauv = join(dir, 'sauvegarde'), sortie = join(dir, 'sortie');
  execFileSync('mkdir', ['-p', sauv]);
  const fs = { pieces: JSON.stringify({ id: 'A', nom: 'a.pdf', montant_centimes: 100 }), etat: JSON.stringify({ cle: C.cleRegistre('lmnp', 2026), valeur: { A: { sha256: sha('a'), taille: 1, le: '2026-12-06' } } }) };
  execFileSync('sh', ['-c', `printf '%s\\n' '${fs.pieces}' > ${sauv}/qg_pieces.jsonl; printf '%s\\n' '${fs.etat}' > ${sauv}/qg_etat.jsonl`]);
  execFileSync('sh', ['-c', `cat > ${dir}/fec.txt`], { input: FEC });
  const out = execFileSync('node', ['scripts/export-compta.mjs', '--sauvegarde', sauv, '--sortie', sortie, '--fec', `fci:2026:${dir}/fec.txt`], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
  assert.match(out, /export relu : ok/);
  // 06/12 : PDF aussi ; 07/12 : rangé en dossiers (compta/, tables/, recapitulatifs/), chiffres connus et décisions de la base
  assert.deepEqual(readdirSync(sortie).sort(), ['LISEZ-MOI.txt', 'chiffres-connus.csv', 'compta', 'decisions-base.csv', 'export-compta.pdf', 'recapitulatifs', 'tables']);
  assert.deepEqual(readdirSync(join(sortie, 'compta')).sort(), ['decisions.csv', 'ecritures-fci-2026.csv', 'pieces.csv']);
  assert.deepEqual(readdirSync(join(sortie, 'tables')).sort(), ['qg_etat.csv', 'qg_pieces.csv']);
  assert.equal(readFileSync(join(sortie, 'export-compta.pdf')).subarray(0, 5).toString(), '%PDF-');
  assert.equal(C.lireCSV(readFileSync(join(sortie, 'compta/pieces.csv'), 'utf8')).lignes[0].sha256, sha('a'));
});
