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
  assert.deepEqual(e.aPoser.map((f) => f.id), ['P6', 'P7']);
  const tout = C.choisirEchantillon(fiches, registre, { n: 50 });
  assert.equal(tout.aVerifier.length + tout.aPoser.length, 10);
  // la date de dernière vérification fait tourner l'échantillon
  const e2 = C.choisirEchantillon(fiches.slice(0, 6), registre, { n: 2, verifiees: { P5: '2026-12-06', P4: '2026-12-06' } });
  assert.deepEqual(e2.aVerifier.map((f) => f.id), ['P3', 'P2']);
});

test('CON1 : contrôle de nuit : contenu changé = alerte bloquante gardée ; pièce disparue signalée ; empreinte posée', async () => {
  const depot = P.depotMemoire([{ id: 'A', nom: 'a.pdf', modifie: '1' }, { id: 'B', nom: 'b.pdf', modifie: '1' }, { id: 'C', nom: 'c.pdf', modifie: '1' }, { id: 'D', nom: 'd.pdf', modifie: '1' }, { id: 'X', nom: 'x.xlsx', modifie: '1' }]);
  await depot.etatEcrire(C.cleRegistre('fci', 2026, 0, 6), { A: { sha256: sha('a'), taille: 1, le: '2026-11-01' }, B: { sha256: sha('b'), taille: 1, le: '2026-11-01' }, C: { sha256: sha('c'), taille: 1, le: '2026-11-01' } });
  const contenus = { A: 'a', B: 'b modifié', D: 'd' };
  const telecharger = async (f) => { if (!(f.id in contenus)) throw Object.assign(new Error('OneDrive a répondu 404'), { statut: 404 }); return Buffer.from(contenus[f.id]); };
  const r = await P.verifierEmpreintes('jeton', { depot, telecharger });
  assert.equal(r.ok, false);
  assert.deepEqual([r.pieces, r.verifiees, r.posees], [4, 2, 1], 'x.xlsx n’est pas une pièce suivie');
  assert.deepEqual(r.differences.map((d) => [d.id, d.attendu, d.trouve]), [['B', sha('b'), sha('b modifié')]]);
  assert.deepEqual(r.disparues.map((d) => d.id), ['C']);
  assert.equal((await depot.etatLire('conservation:alertes')).length, 1, 'alerte gardée');
  const reg = C.fusionRegistres(await depot.etatPrefixe(C.PREFIXE));
  assert.equal(reg.D.sha256, sha('d'));
  assert.equal(reg.B.avant[0].sha256, sha('b'), 'ancienne empreinte gardée');
  // nuit suivante, rien n'a bougé : tout est vert
  delete contenus.C;
  const r2 = await P.verifierEmpreintes('jeton', { depot, telecharger: async (f) => (f.id === 'C' ? Buffer.from('c') : telecharger(f)) });
  assert.equal(r2.ok, true);
  assert.deepEqual(r2.differences, []);
});

test('CON1 : téléchargement OneDrive : 404 = pièce disparue, 401 = reconnexion', async () => {
  const rep = (status) => async () => ({ status, ok: status < 300, arrayBuffer: async () => new TextEncoder().encode('x').buffer });
  assert.deepEqual(await P.telechargerParId('t', { id: 'A' }, { fetch: rep(200) }), Buffer.from('x'));
  await assert.rejects(P.telechargerParId('t', { id: 'A' }, { fetch: rep(404) }), (e) => e.statut === 404);
  await assert.rejects(P.telechargerParId('t', { id: 'A' }, { fetch: rep(401) }), (e) => e.reconnect === true);
});

test('CON1 : op=empreintes réservée aux robots GitHub et lancée chaque nuit après les fiches', () => {
  const home = readFileSync(new URL('../api/home.js', import.meta.url), 'utf8');
  assert.match(home, /op === 'empreintes'\) \{ if \(!\(await vientDeGithub\(req\)\)\)/);
  const y = readFileSync(new URL('../.github/workflows/pieces.yml', import.meta.url), 'utf8');
  assert.match(y, /empreintes:\n\s+needs: fiches/);
  assert.match(y, /op=empreintes/);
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
  assert.deepEqual([pc.sha256, pc.montant_euros, pc.empreinte_le], [sha('a'), '120,5', '2026-12-06']);
  assert.deepEqual(C.lireCSV(r.fichiers['decisions.csv']).lignes, [{ source: 'gestion-fci-2026', cle: 'fic|A', valeur: 'banque|releve' }]);
  // relecture d'un export abîmé : écart dit
  const abime = { ...r.fichiers, 'ecritures-fci-2026.csv': r.fichiers['ecritures-fci-2026.csv'].replace('12,50;0,00', '13,50;0,00') };
  assert.equal(C.relireExport(abime, r.attendu).ok, false);
});

test('CON2 : le module et le script d’export n’appellent ni Vercel, ni Supabase, ni Notion, ni le réseau', () => {
  for (const f of ['../api/_conservation.js', '../scripts/export-compta.mjs']) {
    const s = readFileSync(new URL(f, import.meta.url), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
    assert.doesNotMatch(s, /supabase|notion|vercel|fetch\(|https?:\/\//i, f);
    assert.deepEqual([...s.matchAll(/from '([^']+)'/g)].map((m) => m[1]).filter((m) => !m.startsWith('node:') && m !== '../api/_conservation.js'), [], f);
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
  assert.deepEqual(readdirSync(sortie).sort(), ['LISEZ-MOI.txt', 'decisions.csv', 'ecritures-fci-2026.csv', 'pieces.csv']);
  assert.equal(C.lireCSV(readFileSync(join(sortie, 'pieces.csv'), 'utf8')).lignes[0].sha256, sha('a'));
});
