// D72 (2) / D75 (Franck, 09/12/2026) : test BLOQUANT sur les vrais chiffres 2025. L'appli refait l'année close 2025 depuis la
// copie du registre de Franck (tests/donnees/lmnp-registre-2025.json, copié tel quel le 13/12/2026) avec le même moteur qu'en
// production (calculerChiffres → liasseLMNP → construirePieces, comme opPiece doc=comparaison), puis la compare compte par compte
// au FEC et au grand livre du cabinet (tests/donnees/lmnp-fec-2025.txt, lmnp-grand-livre-2025.txt) et case par case à la liasse
// corrigée déposée (config/lmnp.json › plaquettesCorrigees › 2025).
// Règle : chaque compte et chaque case est ÉGAL au cabinet, ou diffère EXACTEMENT de l'écart connu ci-dessous (écart déjà
// rapproché ligne à ligne et expliqué, D74). Un écart nouveau ou changé = npm test rouge = mise en ligne bloquée (recette.yml).
// Pourquoi figer les écarts : en année close, le rapprochement « explique » toute différence (lignes du registre que le cabinet
// n'a pas reprises) ; « 0 à expliquer » seul ne bloquerait donc jamais rien (vérifié le 13/12 : +100 € sur une charge restait vert).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { dechiffrer } from '../scripts/donnees-test.mjs';
import { donnee, octetsDonnee } from './donnees-lues.js';
import { testVraisSocietes } from './aide-reglages-prives.js';
// D120 (13/12/2026) : dépôt public : la copie du registre n'y est plus que chiffrée (lmnp-registre-2025.json.enc). Clé : secret
// GitHub QG_CLE_DONNEES_TEST. Sans clé : en recette ou sur GitHub (CI), le test ÉCHOUE (jamais sauté sans le dire) ; sur un poste
// sans la clé, il est sauté avec la raison ; la maintenance de nuit (agent avec Bash, journal public) ne reçoit jamais la clé et le
// dit par QG_SANS_DONNEES_REELLES=1.
const CLE = process.env.QG_CLE_DONNEES_TEST;
if (!fs.existsSync(new URL('./donnees/lmnp-registre-2025.json', import.meta.url)) && !CLE && process.env.CI && !process.env.QG_SANS_DONNEES_REELLES) throw new Error('D120 : secret QG_CLE_DONNEES_TEST absent : le test bloquant 2025 ne peut pas lire le registre chiffré');
// D120 (relecture) : les chiffres figés (centimes, relevés le 13/12/2026 sur main 8212e036 ; écart = appli − cabinet, 0 = égal) sont
// dans un fichier à part, chiffré comme le registre ; un échec ne cite jamais un montant (journal de recette public).
const lire = (nom) => {
  const clair = new URL('./donnees/' + nom, import.meta.url), enc = new URL('./donnees/' + nom + '.enc', import.meta.url);
  if (fs.existsSync(clair)) return JSON.parse(fs.readFileSync(clair, 'utf8'));
  if (!CLE) return null;
  try { return JSON.parse(dechiffrer(CLE, fs.readFileSync(enc, 'utf8')).toString('utf8')); } catch { throw new Error('D120 : ' + nom + '.enc illisible avec la clé (fichier absent, abîmé ou autre clé)'); }
};
const REGISTRE = lire('lmnp-registre-2025.json'), FIGE = lire('lmnp-2025-fige.json');
const SAUTE = REGISTRE && FIGE && octetsDonnee('lmnp-fec-2025.txt') && octetsDonnee('lmnp-grand-livre-2025.txt') ? false : 'clé QG_CLE_DONNEES_TEST absente sur ce poste (le test tourne en recette)';

async function refaire2025(j) {
  const R = '../';
  const { calculerChiffres } = await import(new URL(R + 'api/_lmnp.js', import.meta.url).href);
  const { liasseLMNP } = await import(new URL(R + 'api/_lmnp_liasse.js', import.meta.url).href);
  const P = await import(new URL(R + 'api/_lmnp_pieces.js', import.meta.url).href);
  const { parseFEC, reglesFEC } = await import(new URL(R + 'api/_fec.js', import.meta.url).href);
  const { plaquettesDefinitives } = await import(new URL(R + 'api/_lmnp_recoupements.js', import.meta.url).href);
  const cfg = await import(new URL(R + 'api/_config.js', import.meta.url).href);
  const { tableauAmortissements } = await import(new URL(R + 'api/_compta_bilan.js', import.meta.url).href);
  const obj = ([h, ...l] = []) => (!h ? [] : l.filter((x) => x.some((v) => v !== '' && v != null)).map((x) => Object.fromEntries(h.map((k, i) => [String(k).trim(), x[i]]))));
  const an = 2025;
  const ch = calculerChiffres({ charges: obj(j.Charges), recettes: obj(j.Recettes), amortissements: obj(j.Amortissements), reports: obj(j.Reports), an });
  const texte = donnee('lmnp-fec-2025.txt');
  const fecAn = { ...parseFEC(texte), nom: 'FEC 2025 LMNP du cabinet', texte };
  const gl = { nom: 'grand livre 2025 du cabinet', texte: donnee('lmnp-grand-livre-2025.txt') };
  const L = cfg.LMNP, persoAn = cfg.PERSO.annee2025;
  ch.liasse = liasseLMNP(ch, { immobilisations: obj(j.Immobilisations), bilan: obj(j['Bilan N-1']), bilanN: obj(j['Bilan N']), cases2042: persoAn && persoAn.cases2042, verifs: { an, fecPrec: null, fecAn, grandLivre: gl, close: true } });
  const p = P.construirePieces({ ch, amortissements: obj(j.Amortissements), an, auj: '2026-12-13', fecPrec: null, fecAn, reglesLigne: reglesFEC(L.biens || [], L.fecComptes).charges, plaquettes: plaquettesDefinitives(L), c2042: persoAn && persoAn.cases2042, tableau: tableauAmortissements(ch, L.cumulOuverture), glCabinet: gl, origineDeficits: (L.deficitsParOrigine || {})['2025'] || null, close: true, detailCabinet: parseFEC(texte, { details: true }).detail || null, ecartsGLFEC: (L.ecartsGrandLivreFEC || {})['2025'] || null });
  return { ch, p };
}

// Compare sans jamais afficher les valeurs : en cas d'écart, seules les clés (comptes, cases, biens) sont citées.
const cles = (a, b) => [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].filter((k) => JSON.stringify((a || {})[k]) !== JSON.stringify((b || {})[k]));
const sansA = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !/^a\./.test(k))); // D234 (G2)
const pareil = (a, b, nom) => { if (JSON.stringify(a) !== JSON.stringify(b)) assert.fail(`${nom} : écart nouveau ou changé (clés : ${cles(a, b).join(', ').slice(0, 300) || 'ordre ou forme'})`); };
const ecarts = (c) => Object.fromEntries(c.lignes.filter((l) => l.etat !== 'non_compare').map((l) => [l.compte || l.case, l.etat === 'egal' ? 0 : l.ecart]));

test('D72 : 2025 refait depuis le registre = chiffres figés, sans erreur de lecture', { skip: SAUTE }, async () => {
  const { ch } = await refaire2025(REGISTRE);
  assert.equal(ch.erreurs.length, 0, `${ch.erreurs.length} erreur(s) de lecture du registre`);
  pareil(ch.total, FIGE.total, 'total');
  pareil(ch.parLigne, FIGE.parLigne, 'lignes de la liasse');
  pareil(Object.fromEntries(ch.biens.map((b, i) => [String(i), [b.nom, b.recettes, b.charges, b.amort]])), Object.fromEntries(FIGE.biens.map((x, i) => [String(i), x])), 'biens (rang)');
});

test('D72 : chaque compte du FEC et du grand livre, chaque case de la liasse = cabinet, ou l’écart connu exactement', { skip: SAUTE }, async () => {
  const { p } = await refaire2025(REGISTRE);
  // D234 (G2) : le bilan 2033-A (cases a.*) est désormais calculé depuis les écritures : chaque case DOIT être égale au cabinet
  // (avant, « non comparé » : bilan repris du cabinet, hors des chiffres figés). Les autres cases restent comparées aux chiffres figés.
  const casesA = Object.entries(ecarts(p.comparaison.liasse)).filter(([k]) => /^a\./.test(k));
  assert.ok(casesA.length >= 7, 'bilan 2033-A 2025 comparé au cabinet');
  for (const [k, v] of casesA) assert.equal(v, 0, k + ' (bilan 2033-A) différent du cabinet');
  for (const k of ['fec', 'grandlivre', 'liasse']) {
    pareil(k === 'liasse' ? sansA(ecarts(p.comparaison[k])) : ecarts(p.comparaison[k]), k === 'liasse' ? sansA(FIGE[k]) : FIGE[k], k);
    assert.equal(p.comparaison[k].resume.aExpliquer, 0, `${k} : écart à expliquer`);
  }
  pareil(p.comparaison.d2042.resume, FIGE.resume.d2042, 'déclaration 2042');
  // cases qui DOIVENT être égales au cabinet : amortissements de l'année, cumul, résultat fiscal (cases 352 à 372)
  for (const c of ['b.254', 'c.amortFin', 'c.dotation', 'e39C.B', 'b.352', 'b.360', 'b.370']) assert.ok(ecarts(p.comparaison.liasse)[c] === 0, c + ' différent du cabinet');
});

test('D72 : le test casse vraiment : 100 € de plus sur une charge du registre = écart changé, donc rouge', { skip: SAUTE }, async () => {
  const j = structuredClone(REGISTRE);
  const i = j.Charges.findIndex((r, k) => k > 0 && r[7] === 'Charge' && typeof r[5] === 'number' && r[5] > 200);
  j.Charges[i][5] += 100; if (typeof j.Charges[i][6] === 'number') j.Charges[i][6] += 100;
  const { p } = await refaire2025(j);
  assert.equal(p.comparaison.fec.resume.aExpliquer, 0, 'le rapprochement seul reste vert (raison du figeage)');
  assert.ok(cles(ecarts(p.comparaison.fec), FIGE.fec).length > 0, 'FEC : l’écart ajouté doit se voir');
  assert.ok(cles(sansA(ecarts(p.comparaison.liasse)), sansA(FIGE.liasse)).length > 0, 'liasse : l’écart ajouté doit se voir'); // D234 : hors bilan 2033-A, toujours égal au cabinet
});

// D110 (lot F1 FCI, 14/12/2026) : même règle pour la société à l'IS. Le résultat 2025 affiché par /compta (api/_compta_etat.js ›
// photoSociete, année close) est LU dans la décision d'affectation signée et doit retomber au centime sur la balance du grand livre
// du cabinet (config/fci.json › liasse › annees › 2025) ; charges par famille de la balance figées. Un écart = npm test rouge.
testVraisSocietes('D72 FCI : résultat 2025 affiché = perte de 41 421,75 € = décision signée = grand livre du cabinet ; familles figées', async () => {
  const { photoSociete } = await import('../api/_compta_etat.js');
  const { resultatDe } = await import('../api/_ecritures.js');
  const { chiffresSociete } = await import('../api/_config.js');
  const cfg = chiffresSociete('fci');
  const o = await photoSociete('fci', 2025, { auj: '2026-12-14' });
  assert.equal(o.close, true);
  assert.equal(o.resultat.resultat, -4142175);
  assert.equal(o.resultat.resultat, Math.round(cfg.approbation.decisionsLues['2025'].resultat * 100));
  assert.equal(o.resultat.resultat, -resultatDe(cfg.liasse.annees['2025'].balance));
  assert.deepEqual(o.resultat.aVerifier, []);
  assert.deepEqual(o.resultat.familles.map((f) => [f.cle, f.montant]), [['60', 1440313], ['61', 980133], ['62', 1173476], ['63', 435300], ['64', 2591590], ['65', 9000], ['66', 68139], ['67', 180000], ['68', 2778963]]);
  assert.equal(o.resultat.fiscal.resultat, -3182500);
});
