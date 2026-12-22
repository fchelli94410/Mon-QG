// Lot onedrive-direct (22/12/2026) : les robots compta prennent leurs fichiers sur OneDrive par un lien temporaire, plus par l'appli.
// Données inventées. Cas et pannes : docs/lancements/LOT-onedrive-direct.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { quickXorHash, lienPermis, nouveauCompte, bilanFichiers, opDirecte, prendreFichier } from '../compta/preuves/fichier-direct.js';
import { lienFichier } from '../api/_onedrive_lien.js';
import { compteSuivi, dossierDe, SUIVIS, telechargerReleve } from '../api/_compta_journal.js';
import * as im from '../api/_compta_intermediaires.js';

const HOTE = 'https://exemple-my.sharepoint.com', LIEN = `${HOTE}/dl?tempauth=SECRET%2Bun`, LIEN2 = `${HOTE}/dl?tempauth=SECRET%2Bdeux`;
const sha = (/** @type {Buffer} */ b) => crypto.createHash('sha256').update(b).digest('hex');
const rep = (/** @type {any} */ corps, status = 200, /** @type {any} */ headers = {}) => new Response(status === 204 ? null : corps, { status, headers });
const fiche = (/** @type {Buffer} */ o, /** @type {any} */ plus = {}) => ({ ok: true, nom: 'pièce d’août.pdf', lien: LIEN, taille: o.length, quickXor: quickXorHash(o), ...plus });
/** @param {any[]} fiches réponses de l'appli, dans l'ordre @param {any[]} contenus réponses de l'hôte du fichier (fonction = calculée) */
function banc(fiches, contenus, /** @type {any} */ plus = {}) {
  const compte = nouveauCompte(), demandes = /** @type {string[]} */ ([]), vus = /** @type {any[]} */ ([]), attentes = /** @type {number[]} */ ([]), masques = /** @type {string[]} */ ([]);
  const d = { compte, masquer: (/** @type {string} */ l) => masques.push(l), dormir: async (/** @type {number} */ ms) => { attentes.push(ms); },
    demander: async (/** @type {string} */ q) => { demandes.push(q); const f = fiches.shift(); if (f instanceof Error) throw f; return typeof f === 'function' ? f(q) : f; },
    fetch: /** @type {any} */ (async (/** @type {string} */ url, /** @type {any} */ o) => { vus.push({ url, o }); const c = contenus.shift(); if (c instanceof Error) throw c; return typeof c === 'function' ? c(o) : c; }), ...plus };
  return { d, compte, demandes, vus, attentes, masques };
}
const PDF = Buffer.from('%PDF-1.4 contenu inventé, avec accents');
const sansLien = (/** @type {any} */ r) => assert.ok(!/SECRET|sharepoint|https?:/i.test(JSON.stringify(r)), 'jamais le lien ni l’hôte dans la réponse ou l’erreur');

test('quickXorHash : vecteurs publics de rclone, et plus de 160 octets comparés au calcul bit à bit', () => {
  for (const [e, s] of [['', 'AAAAAAAAAAAAAAAAAAAAAAAAAAA='], ['Sg==', 'SgAAAAAAAAAAAAAAAQAAAAAAAAA='], ['i+UZyUGJKh+ISbk=', 'iyhHBpIRhESo4AOIQ0IuAAAAAAA='],
    ['T6LYJIfDh81JrAK309H2JMJTXis=', 'zBTHrspn3mEcohlJdIUAbjGNaNg='], ['DWAAX5/CIfrmErgZa8ot6ZraeSbu', 'LR2Z0PjuRYGKQB/mhQAuMrAGZbQ='],
    ['0n7nl3YJtipy6yeUbVPWtc2h45WbF9u8hTz5tNwj3dZZwfXWkk+GN3g=', 'YJLNK7JR64j9aODWfqDvEe/u6NU=']]) assert.equal(quickXorHash(Buffer.from(e, 'base64')), s);
  const long = Buffer.from(Array.from({ length: 1000 }, (_, i) => (i * 37 + 11) % 256));
  let n = 0n; const M = (1n << 160n) - 1n;
  long.forEach((b, i) => { const d = BigInt((i * 11) % 160), v = BigInt(b) << d; n ^= (v & M) | (v >> 160n); });
  n ^= 1000n << 96n;
  const o = Buffer.from(n.toString(16).padStart(40, '0'), 'hex').reverse();
  assert.equal(quickXorHash(long), o.toString('base64'));
});

test('seules les quatre opérations de contenu passent par un lien', () => {
  for (const [q, op] of [['op=pdf&compte=a&id=b', 'pdf'], ['op=piece&source=a&id=b', 'piece'], ['op=piecebien&id=b&partie=0', 'piecebien'], ['op=fec&an=2025', 'fec']]) assert.equal(opDirecte(q), op);
  for (const q of ['op=pieces&an=2025', 'op=piecesbiens&an=2025', 'op=fecfaits&an=2025', 'op=mailpj&m=a&pj=b&partie=0', 'op=lignes&an=2025', 'op=piecebien&id=b&partie=1', 'op=piecebien&id=b&partie=12']) assert.equal(opDirecte(q), null, q);
});

test('un fichier pris sur OneDrive a la même forme que servi par l’appli : pdf, contenu, une seule part, empreinte des octets', async () => {
  const b = banc([fiche(PDF, { fichier: 'dossier/pièce d’août.pdf' })], [rep(PDF)]);
  assert.deepEqual(await prendreFichier('op=pdf&compte=a&id=b', b.d), { ok: true, nom: 'pièce d’août.pdf', fichier: 'dossier/pièce d’août.pdf', empreinte: sha(PDF), parties: 1, pdf: PDF.toString('base64') });
  assert.deepEqual(b.demandes, ['op=pdf&compte=a&id=b&lien=1']);
  assert.equal(b.vus[0].url, LIEN); assert.equal(b.vus[0].o.headers, undefined, 'aucun jeton envoyé à l’hôte du fichier');
  assert.deepEqual(b.masques, [LIEN]);
  const gros = Buffer.alloc(7 * 1024 * 1024, 5), g = banc([fiche(gros)], [rep(gros)]);
  const r = await prendreFichier('op=piecebien&id=b&partie=0', g.d);
  assert.equal(r.parties, 1); assert.equal(sha(Buffer.from(r.contenu, 'base64')), sha(gros)); assert.equal(g.compte.octets, gros.length);
  const v = banc([fiche(Buffer.alloc(0), { quickXor: null })], [rep('')]);
  assert.equal((await prendreFichier('op=piece&source=a&id=b', v.d)).contenu, '', '0 octet annoncé et reçu');
});

test('contenu changé, coupé ou page HTML : un nouveau lien une seule fois, puis erreur, jamais des octets douteux', async () => {
  let b = banc([fiche(PDF), fiche(PDF, { lien: LIEN2 })], [rep(PDF.subarray(0, 9)), rep(PDF)]);
  assert.equal((await prendreFichier('op=fec&an=2025', b.d)).empreinte, sha(PDF)); assert.equal(b.demandes.length, 2); assert.equal(b.vus[1].url, LIEN2);
  for (const faux of [Buffer.from('<html>erreur</html>'), Buffer.concat([PDF.subarray(1), Buffer.from('x')]), Buffer.alloc(0)]) {
    b = banc([fiche(PDF), fiche(PDF)], [rep(faux), rep(faux)]);
    const r = await prendreFichier('op=pdf&compte=a&id=b', b.d);
    assert.equal(r.ok, false); assert.match(r.erreur, /contenu changé ou incomplet/); assert.equal(r.pdf, undefined); sansLien(r); assert.equal(b.compte.direct, 0);
  }
});

test('document Office (zip ou OLE) annoncé autrement par SharePoint : accepté si deux lectures sont identiques, compté ; PDF jamais', async () => {
  for (const tete of ['504b0304', 'd0cf11e0']) {
    const o = Buffer.concat([Buffer.from(tete, 'hex'), Buffer.from('document inventé')]), f = fiche(o, { taille: 5, quickXor: 'x' });
    const b = banc([f, f], [rep(o), rep(o)]);
    assert.equal((await prendreFichier('op=piecebien&id=b', b.d)).empreinte, sha(o)); assert.equal(b.compte.office, 1);
    const c = banc([f, f], [rep(o), rep(Buffer.concat([o, o]))]);
    assert.equal((await prendreFichier('op=piecebien&id=b', c.d)).ok, false, 'deux lectures différentes');
  }
});

test('sans empreinte annoncée : la taille seule est contrôlée, et c’est compté', async () => {
  let b = banc([fiche(PDF, { quickXor: null })], [rep(PDF)]);
  assert.equal((await prendreFichier('op=pdf&id=b', b.d)).ok, true); assert.equal(b.compte.sansEmpreinte, 1);
  b = banc([fiche(PDF, { quickXor: null }), fiche(PDF, { quickXor: null })], [rep('court'), rep('court')]);
  assert.equal((await prendreFichier('op=pdf&id=b', b.d)).ok, false);
});

test('OneDrive saturé ou coupé : attente demandée (30 s au plus), 3 essais, puis { ok: false } sans lien ni cause ; jamais le contenu de l’appli', async () => {
  let b = banc([fiche(PDF)], [rep('', 429, { 'retry-after': '7' }), rep('', 503, { 'retry-after': '900' }), rep(PDF)]);
  assert.equal((await prendreFichier('op=pdf&id=b', b.d)).ok, true); assert.deepEqual(b.attentes, [7000, 30000]);
  for (const c of [() => rep('', 500), () => rep('', 502), () => rep('', 504), () => Object.assign(new Error('fetch failed'), { cause: { hostname: 'exemple-my.sharepoint.com' } })]) {
    b = banc([fiche(PDF)], [c(), c(), c()]);
    const r = await prendreFichier('op=pdf&id=b', b.d);
    assert.equal(r.ok, false); assert.match(r.erreur, /^fichier OneDrive : /); sansLien(r); assert.equal(b.demandes.length, 1); assert.equal(b.vus.length, 3); assert.equal(b.compte.appli, 0);
  }
});

test('lien expiré (401, 403, 404, 410) : un nouveau lien une fois, puis erreur', async () => {
  for (const s of [401, 403, 404, 410]) {
    let b = banc([fiche(PDF), fiche(PDF, { lien: LIEN2 })], [rep('', s), rep(PDF)]);
    assert.equal((await prendreFichier('op=pdf&id=b', b.d)).ok, true);
    b = banc([fiche(PDF), fiche(PDF)], [rep('', s), rep('', s)]);
    const r = await prendreFichier('op=pdf&id=b', b.d); assert.match(r.erreur, new RegExp(`lien refusé \\(${s}\\)`)); sansLien(r);
  }
});

test('budget unique : hôte muet = téléchargement coupé, { ok: false }, rien ne continue en fond', async () => {
  let coupe = false;
  const muet = (/** @type {any} */ o) => new Promise((_, non) => o.signal.addEventListener('abort', () => { coupe = true; non(new Error('abort')); }));
  const b = banc([fiche(PDF)], [muet], { budget: 60 });
  const r = await prendreFichier('op=pdf&id=b', b.d);
  assert.deepEqual(r, { ok: false, erreur: 'fichier OneDrive : délai dépassé' }); assert.equal(coupe, true); assert.equal(b.vus.length, 1);
  const m = banc([], [], { budget: 60, demander: (/** @type {string} */ _q, /** @type {AbortSignal} */ s) => new Promise((_, non) => s.addEventListener('abort', () => non(new Error('abort')))) });
  assert.match((await prendreFichier('op=pdf&id=b', m.d)).erreur, /délai dépassé/, 'la demande du lien compte dans le budget');
});

test('hôtes : Microsoft en https seulement, redirections comprises, contrôlés avant la lecture', async () => {
  for (const l of [LIEN, 'https://my.microsoftpersonalcontent.com/x', 'https://public.bn.files.1drv.com/x']) assert.equal(lienPermis(l), true, l);
  for (const l of ['http://exemple-my.sharepoint.com/x', 'https://sharepoint.com.mechant.test/x', 'https://mechantsharepoint.com/x', 'https://a@exemple.sharepoint.com/x', 'https://exemple.sharepoint.com:8443/x', 'file:///etc/passwd', '']) assert.equal(lienPermis(l), false, l);
  let b = banc([fiche(PDF, { lien: 'https://mechant.test/x' })], []);
  assert.match((await prendreFichier('op=pdf&id=b', b.d)).erreur, /hôte du lien refusé/); assert.equal(b.vus.length, 0);
  b = banc([fiche(PDF)], [rep('', 302, { location: 'https://mechant.test/x' })]);
  assert.match((await prendreFichier('op=pdf&id=b', b.d)).erreur, /hôte du lien refusé/); assert.equal(b.vus.length, 1);
  b = banc([fiche(PDF)], [rep('', 302, { location: '/ailleurs?tempauth=x' }), rep(PDF)]);
  assert.equal((await prendreFichier('op=pdf&id=b', b.d)).ok, true); assert.deepEqual(b.masques, [LIEN, `${HOTE}/ailleurs?tempauth=x`]);
});

test('refus de l’appli rendu tel quel ; appli plus ancienne que le robot : contenu comme avant, compté', async () => {
  let b = banc([{ ok: false, erreur: 'fichier hors des relevés du compte suivi' }], []);
  assert.deepEqual(await prendreFichier('op=pdf&id=b', b.d), { ok: false, erreur: 'fichier hors des relevés du compte suivi' }); assert.equal(b.vus.length, 0);
  const vieux = { ok: true, nom: 'x', empreinte: sha(PDF), parties: 3, contenu: PDF.toString('base64') };
  b = banc([vieux], []); assert.deepEqual(await prendreFichier('op=piecebien&id=b&partie=0', b.d), vieux); assert.equal(b.compte.appli, 1);
  b = banc([new Error('fetch failed'), fiche(PDF)], [rep(PDF)]); assert.equal((await prendreFichier('op=pdf&id=b', b.d)).ok, true, 'coupure vers l’appli relancée');
  b = banc([new Error('a'), new Error('b'), new Error('c')], []); assert.deepEqual(await prendreFichier('op=pdf&id=b', b.d), { ok: false, erreur: 'appli injoignable' });
});

test('mode comparaison : les n premiers fichiers de chaque opération repris par l’ancienne voie, en parts ; différence = erreur', async () => {
  const moitie = PDF.subarray(0, 10), reste = PDF.subarray(10);
  const part = (/** @type {string} */ q) => ({ ok: true, parties: 2, contenu: (/partie=1/.test(q) ? reste : moitie).toString('base64') });
  let b = banc([fiche(PDF), part, part, fiche(PDF)], [rep(PDF), rep(PDF)], { comparer: 1 });
  assert.equal((await prendreFichier('op=piecebien&id=b&partie=0', b.d)).ok, true); assert.equal((await prendreFichier('op=piecebien&id=c&partie=0', b.d)).ok, true);
  assert.equal(b.compte.identiques, 1); assert.deepEqual(b.demandes.slice(1, 3), ['op=piecebien&id=b&partie=0', 'op=piecebien&id=b&partie=1']);
  assert.match(bilanFichiers(b.compte), /pris sur OneDrive : 2 .*servis par l'appli : 0 .*1 identique\(s\), 0 différente/);
  b = banc([fiche(PDF), { ok: true, pdf: 'YXV0cmU=' }], [rep(PDF)], { comparer: 1 });
  assert.match((await prendreFichier('op=pdf&id=b', b.d)).erreur, /deux voies diffèrent/); assert.equal(b.compte.differents, 1);
  b = banc([fiche(PDF), { ok: false, erreur: 'HTTP 504' }], [rep(PDF)], { comparer: 1 });
  assert.match((await prendreFichier('op=pdf&id=b', b.d)).erreur, /rien comparé/); assert.deepEqual([b.compte.differents, b.compte.nonCompares], [0, 1]);
});

test('add-mask : seulement dans GitHub Actions, « % » échappé ; rien d’autre au journal', () => {
  const code = `import { prendreFichier, nouveauCompte, quickXorHash } from './compta/preuves/fichier-direct.js';
    const o = Buffer.from('abc');
    await prendreFichier('op=pdf&id=b', { compte: nouveauCompte(), demander: async () => ({ ok: true, lien: ${JSON.stringify(LIEN)}, taille: 3, quickXor: quickXorHash(o) }), fetch: async () => new Response(o) });`;
  const lance = (/** @type {string} */ v) => spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', cwd: new URL('..', import.meta.url), env: { ...process.env, GITHUB_ACTIONS: v } });
  assert.equal(lance('true').stdout, `::add-mask::${LIEN.replace('%', '%25')}\n`);
  const r = lance(''); assert.equal(r.stdout, ''); assert.equal(r.status, 0);
});

// ---------- côté appli : mêmes contrôles, lien rendu sans lire le contenu ----------
/** Graph inventé : une fiche de fichier ; toute lecture de contenu est notée */
function graph(/** @type {string} */ dossier, /** @type {string} */ nom, /** @type {any} */ plus = {}) {
  const appels = /** @type {string[]} */ ([]);
  return { appels, f: /** @type {any} */ (async (/** @type {string} */ url) => {
    appels.push(String(url));
    if (/\/content$/.test(String(url))) return plus.contenu || rep(PDF);
    return rep(JSON.stringify({ name: nom, size: 12, parentReference: { path: `/drive/root:/${encodeURI(dossier)}` }, file: { hashes: { quickXorHash: 'abc=' } }, '@microsoft.graph.downloadUrl': LIEN, ...plus.fiche }));
  }) };
}
async function avecGraph(/** @type {any} */ g, /** @type {() => Promise<any>} */ f) { const avant = globalThis.fetch; globalThis.fetch = g.f; try { return await f(); } finally { globalThis.fetch = avant; } }

test('relevé : lien rendu après les mêmes contrôles, contenu jamais lu ; hors dossier, hors motif ou copie non suivie = même refus, aucun lien', async () => {
  const c = /** @type {any} */ (SUIVIS.comptes.find((/** @type {any} */ x) => x.annees !== false)), base = `${dossierDe(c)}/2025`;
  const motif = '^Relevé d’essai.*\\.pdf$', nom = 'Relevé d’essai n° 1.pdf';
  let g = graph(base, nom);
  const p = await avecGraph(g, () => telechargerReleve('at', c.id, 'id1', false, motif, null, false, true));
  assert.deepEqual([p.nom, p.fichier, /** @type {any} */ (p).lien, /** @type {any} */ (p).taille, /** @type {any} */ (p).quickXor], [nom, `${base}/${nom}`, LIEN, 12, 'abc=']);
  assert.equal(g.appels.length, 1); assert.ok(!/\$select|content/.test(g.appels[0]));
  g = graph('Ailleurs', nom); await avecGraph(g, () => assert.rejects(telechargerReleve('at', c.id, 'id1', false, motif, null, false, true), /hors des relevés/));
  g = graph(base, 'autre.pdf'); await avecGraph(g, () => assert.rejects(telechargerReleve('at', c.id, 'id1', false, motif, null, false, true), /hors des relevés/));
  // document d'une entité : son dossier exactement, un sous-dossier seulement si l'entrée le dit
  const doc = `${c.racine || SUIVIS.racine}/Documents essai`;
  g = graph(`${doc}/0125`, nom); assert.equal((await avecGraph(g, () => telechargerReleve('at', c.id, 'id1', false, motif, 'Documents essai', true, true))).fichier, `${doc}/0125/${nom}`);
  g = graph(`${doc}/0125`, nom); await avecGraph(g, () => assert.rejects(telechargerReleve('at', c.id, 'id1', false, motif, 'Documents essai', false, true), /hors des relevés/));
  const sans = /** @type {any} */ (SUIVIS.comptes.find((/** @type {any} */ x) => !compteSuivi(x.id)?.copies));
  g = graph(base, nom); await avecGraph(g, () => assert.rejects(telechargerReleve('at', sans.id, 'id1', true, null, null, false, true), /sans copies/)); assert.equal(g.appels.length, 0);
});

test('pièce d’un intermédiaire et pièce d’un bien : lien sans contenu ; hors dossier ou plus de 30 Mo = même refus', async () => {
  const I = JSON.parse(fs.readFileSync(new URL('../config/intermediaires.json', import.meta.url), 'utf8')), pb = I.piecesBiens;
  const bien = `${I.racine}/LMNP25/${pb.dossiers[0]}`;
  let g = graph(bien, 'Facture d’août.pdf');
  const p = /** @type {any} */ (await avecGraph(g, () => im.telechargerPieceBien('at', 'x', true)));
  assert.deepEqual([p.nom, p.lien, p.taille], ['Facture d’août.pdf', LIEN, 12]); assert.equal(g.appels.length, 1);
  g = graph(bien, 'x.pdf', { fiche: { size: 31 * 1024 * 1024 } }); await avecGraph(g, () => assert.rejects(im.telechargerPieceBien('at', 'x', true), /trop lourde/));
  g = graph('Ailleurs', 'x.pdf'); await avecGraph(g, () => assert.rejects(im.telechargerPieceBien('at', 'x', true), /hors des pièces/));
  await avecGraph(g, () => assert.rejects(im.telechargerPiece('at', 'inconnue', 'x', true), /source inconnue/));
  const s = I.sources.find((/** @type {any} */ x) => x.dossier && x.motif);
  await avecGraph(g, () => assert.rejects(im.telechargerPiece('at', s.id, 'x', true), /hors des pièces/));
  const nomPiece = 'Airbnb - Montant payé - toutes dates (export 2026-12-08).csv', a = I.sources.find((/** @type {any} */ x) => x.id === 'airbnb');
  g = graph(`${I.racine}/LMNP26/${a.dossier}`, nomPiece);
  const q = /** @type {any} */ (await avecGraph(g, () => im.telechargerPiece('at', 'airbnb', 'x', true)));
  assert.deepEqual([q.nom, q.lien, q.quickXor], [nomPiece, LIEN, 'abc=']); assert.equal(g.appels.length, 1);
});

test('FEC : lien du fichier choisi, aucun contenu rendu ; absent = même erreur', async () => {
  const appels = /** @type {string[]} */ ([]);
  const f = (/** @type {any[]} */ liste) => ({ f: /** @type {any} */ (async (/** @type {string} */ url) => { appels.push(String(url)); return /children/.test(String(url)) ? rep(JSON.stringify({ value: liste })) : rep(JSON.stringify({ name: 'fec', size: 9, '@microsoft.graph.downloadUrl': LIEN })); }) });
  const nom = '2026-01-02 - FEC 2025 LMNP - essai.txt';
  const r = /** @type {any} */ (await avecGraph(f([{ name: nom, id: 'f1', file: {} }]), () => im.telechargerFec('at', 2025, true)));
  assert.deepEqual([r.ok, r.nom, r.lien, r.taille, r.contenu], [true, nom, LIEN, 9, undefined]);
  assert.equal(appels.filter((a) => /items\/f1$/.test(a)).length, 1); assert.ok(!appels.some((a) => /content$/.test(a)));
  assert.equal(/** @type {any} */ (await avecGraph(f([]), () => im.telechargerFec('at', 2025, true))).ok, false);
});

test('sans lien dans la fiche : celui de la redirection de /content, sans la suivre ; sinon erreur claire, taille absente comprise', async () => {
  let g = graph('x', 'y', { fiche: { '@microsoft.graph.downloadUrl': undefined, file: {} }, contenu: rep('', 302, { location: LIEN2 }) });
  assert.deepEqual(await avecGraph(g, () => lienFichier('at', 'id1')), { lien: LIEN2, taille: 12, quickXor: null });
  g = graph('x', 'y', { fiche: { '@microsoft.graph.downloadUrl': undefined }, contenu: rep('', 404) });
  await avecGraph(g, () => assert.rejects(lienFichier('at', 'id1'), /pas de lien de téléchargement/));
  g = graph('x', 'y', { fiche: { size: undefined } }); await avecGraph(g, () => assert.rejects(lienFichier('at', 'id1'), /taille du fichier absente/));
});

test('branchement : appli() passe par le lien, retour arrière et comparaison transmis par les trois robots, accès inchangés', async () => {
  const lire = (/** @type {string} */ f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert.match(lire('compta/preuves/charger.mjs'), /if \(!corps && opDirecte\(q\) && process\.env\.VOIE_FICHIERS !== 'appli'\)/);
  for (const w of ['journal', 'intermediaires', 'classement']) {
    const t = lire(`.github/workflows/compta-${w}.yml`);
    assert.match(t, /VOIE_FICHIERS: \$\{\{ vars\.VOIE_FICHIERS \}\}/); assert.match(t, /COMPARER_FICHIERS: \$\{\{ inputs\.comparer \}\}/);
  }
  const { opAutorisee } = await import('../api/_compta_acces.js');
  assert.equal(opAutorisee('piecebien', 'x/y/.github/workflows/sauvegarde.yml@refs/heads/main'), false, 'un autre robot n’obtient ni contenu ni lien');
  const a = lire('api/compta.js'); assert.ok(a.indexOf('opAutorisee(op,') < a.indexOf("u.get('lien')"), 'contrôle du robot avant le lien');
});
