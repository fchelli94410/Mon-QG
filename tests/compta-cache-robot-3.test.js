// Lot « robot-cache-3 » (22/12/2026, métrique 17 : robot « Classement » < 10 min au 2e passage sur une base inchangée).
// Journal du 10e passage (3 961 s) : « pièces des biens : listées 746, déjà en base 590, téléchargées 150, relues 150, OCR 138 » et
// « mémoire du robot : … 150 refusées … motifs de non-rangement : schéma 150 ». Cause prouvée : le lot A-3b-2 a ajouté le champ
// sansOrientation à la lecture d'un PDF (lecture.mjs › lirePdf) ; le schéma fermé du serveur (api/_compta_cache_robot.js ›
// valeurControlee) ne le connaissait pas : toute lecture de PDF neuve était refusée, donc relue (OCR) à chaque passage.
// Correction au plus juste : sansOrientation (entier) permis dans une lecture « pdf », rien d'autre ; le schéma reste fermé.
// Données INVENTÉES (dépôt public) : noms, montants, textes et identifiants fictifs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { repondreCacheRobot, valeurControlee, PREFIXE } from '../api/_compta_cache_robot.js';
import { creerCache, sha256 } from '../compta/preuves/cache-robot.js';
import { etapePieces } from '../compta/preuves/pieces-classement.mjs';

const porte = async () => ({ ok: true });
function depotMemoire() {
  const m = new Map();
  return { m, async etatPlusieurs(/** @type {string[]} */ cles) { return new Map(cles.map((c) => [c, m.has(c) ? structuredClone(m.get(c)) : null])); }, async etatEcrirePlusieurs(/** @type {[string, any][]} */ ps) { for (const [c, v] of ps) m.set(c, structuredClone(v)); } };
}
const SHA_A = 'a'.repeat(64);
// forme exacte rendue par lecture.mjs › lirePdf, préfixée par pieces-classement.mjs (v, vt)
const LEC_PDF = { v: 'lec-1', vt: 'txt-1', texte: 'Fournisseur Alpha total 45,95 EUR // inventé', relues: 1, nonLues: 0, vierges: 0, sansOrientation: 1 };

test('la lecture d\'un PDF telle que le robot la produit (avec sansOrientation) est rangée, puis rendue identique', async () => {
  const depot = depotMemoire();
  const r = await repondreCacheRobot({ mode: 'ecrire', genre: 'lecture', entrees: [{ cle: `pdf:${SHA_A}`, valeur: LEC_PDF }] }, { depot, porte, cle: null });
  assert.deepEqual([r.ok, r.ecrites, r.refusees, r.motifs], [true, 1, 0, {}], JSON.stringify(r));
  const l = await repondreCacheRobot({ mode: 'lire', genre: 'lecture', cles: [`pdf:${SHA_A}`] }, { depot, porte, cle: null });
  assert.deepEqual(l.valeurs, [LEC_PDF]);
  assert.deepEqual(depot.m.get(`${PREFIXE}lecture:pdf:${SHA_A}`), LEC_PDF);
});

test('le schéma reste fermé : sansOrientation seulement entier, seulement pour un PDF ; tout autre champ refusé', () => {
  assert.ok(valeurControlee('lecture', `pdf:${SHA_A}`, LEC_PDF));
  for (const mauvais of [-1, 1.5, '1', null, true]) assert.equal(valeurControlee('lecture', `pdf:${SHA_A}`, { ...LEC_PDF, sansOrientation: mauvais }), null, String(mauvais));
  assert.equal(valeurControlee('lecture', `pdf:${SHA_A}`, { ...LEC_PDF, orientation: 0 }), null, 'champ inconnu');
  assert.equal(valeurControlee('lecture', `export:${SHA_A}`, { v: 'lec-1', texte: 'x', sansOrientation: 0 }), null, 'pas dans un export');
  assert.equal(valeurControlee('lecture', `pj:${SHA_A}`, { v: 'lec-1', textes: [], complet: true, causes: [], sansOrientation: 0 }), null, 'pas dans une pièce jointe');
});

test('contrat : chaque champ rendu par lirePdf est connu du schéma (un champ ajouté au lecteur sans le schéma échoue ici)', () => {
  const src = readFileSync(new URL('../compta/preuves/lecture.mjs', import.meta.url), 'utf8');
  const corps = /export function lirePdf\([^)]*\) \{([\s\S]*?)\n\}/.exec(src)?.[1] ?? '';
  const ret = /return \{([^}]*)\};\s*$/.exec(corps.trim())?.[1];
  assert.ok(ret, 'retour de lirePdf trouvé');
  const champs = ret.split(',').map((s) => s.split(':')[0].trim()).filter(Boolean);
  assert.deepEqual(champs, ['texte', 'relues', 'nonLues', 'vierges', 'sansOrientation', 'pagesVierges', 'pagesNonLues']); // lot constat-pages-1
  const v = Object.fromEntries([['v', 'lec-1'], ['vt', 'txt-1'], ...champs.map((k) => [k, k === 'texte' ? 'x' : k.startsWith('pages') ? [] : 0])]);
  assert.ok(valeurControlee('lecture', `pdf:${SHA_A}`, v), `forme ${JSON.stringify(Object.keys(v))} acceptée`);
});

// ---------- de bout en bout : 2e passage sans relecture d'un PDF lu par OCR ----------
const AN = 2025;
const FICHIERS = new Map([
  ['B1', { dossier: 'BienA', nom: '2025-03 - Fournisseur Alpha - Facture.pdf', modifie: '2025-03-05T10:00:00Z', contenu: 'Fournisseur Alpha SA facture total 45,95 EUR // inventé' }],
  ['B2', { dossier: 'BienB', nom: '2025-09 - Scan.pdf', modifie: '2025-09-05T10:00:00Z', contenu: 'Scan Beta total 120,00 EUR // inventé' }],
]);
const attendues = [{ id: 'L1#0', date: '2025-03-10', montant: -4595, libelle: 'PRLV FOURNISSEUR ALPHA', regle: 'r1' }]; // inventé
function appli(/** @type {any} */ depot) {
  const n = { piecebien: 0 };
  const appel = async (/** @type {string} */ q, /** @type {any} */ corps) => {
    const u = new URLSearchParams(q), op = String(u.get('op'));
    if (op === 'cacherobot') return JSON.parse(JSON.stringify(await repondreCacheRobot(corps, { depot, porte, cle: null })));
    if (op === 'piecesbiens') return { ok: true, pieces: [...FICHIERS].map(([id, f]) => ({ id, dossier: f.dossier, nom: f.nom, modifie: f.modifie })), horsNom: [], dossiersEnErreur: 0, dossiersNonLus: 0 };
    if (op === 'piecebien') { n.piecebien++; const o = Buffer.from(FICHIERS.get(String(u.get('id')))?.contenu ?? '', 'utf8'); return { ok: true, empreinte: sha256(o), parties: 1, contenu: o.toString('base64') }; }
    if (op === 'piecesrobot') return { ok: true, rangees: corps.fichiers.length, refusees: 0, non_relues: 0, textes_gardes: corps.fichiers.length };
    if (op === 'mailspieces') return { ok: true, resultats: corps.lignes.map((/** @type {any} */ l) => ({ id: l.id, mails: 0, avecMontant: 0, complet: true })) };
    return { ok: false, erreur: `op inattendue ${op}` };
  };
  return { appel, n };
}
async function passage(/** @type {any} */ depot) {
  const a = appli(depot), n = { pdf: 0 }, journal = /** @type {string[]} */ ([]);
  const L = 'x'.repeat(50);
  // lecteur inventé à la forme exacte de lirePdf : scan relu par OCR, une page sans orientation détectée
  const lecteurs = { pdf: (/** @type {Buffer} */ o) => { n.pdf++; return { texte: `${L} ${o.toString('utf8')}`, relues: 1, nonLues: 0, vierges: 0, sansOrientation: 1 }; }, pj: () => ({ textes: [], complet: true, causes: [] }) };
  const cache = creerCache({ appel: a.appel });
  await etapePieces({ an: AN, attendues, inter: { piecesBiens: {} }, appel: a.appel, cache, versions: { lecture: 'lec-1', texte: 'txt-1', fouille: 'req-1' }, lecteurs, log: (l) => journal.push(l), horloge: () => Date.parse('2026-12-21T08:00:00Z') });
  return { lus: n.pdf, telecharges: a.n.piecebien, compte: cache.compte, journal };
}

test('2e passage : un PDF lu par OCR (sansOrientation) n\'est ni retéléchargé ni relu ; aucune entrée refusée', async () => {
  const depot = depotMemoire();
  const p1 = await passage(depot);
  assert.equal(p1.lus, 2, '1er passage : les 2 PDF sont lus');
  assert.equal(p1.compte.refuses, 0, `aucun refus du schéma (${JSON.stringify(p1.compte.motifs)})`);
  const p2 = await passage(depot);
  assert.deepEqual([p2.telecharges, p2.lus, p2.compte.refuses], [0, 0, 0], p2.journal.join('\n'));
  assert.ok(p2.journal.some((l) => /OCR : \d+ pièce\(s\) à page blanche, 2 page\(s\) à orientation indisponible/.test(l)), 'compte d\'orientation gardé depuis la base');
});
