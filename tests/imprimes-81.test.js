// Lot imprimes-81-4 (étape 81) : listes de cases des imprimés jamais écrites, ou leur statut nommé.
// Les listes sont recomptées hors dépôt contre les PDF officiels (controle-cases.py, repère des cases dessinées) ;
// ce test vérifie la forme, les statuts et les listes exactes qui ne se compensent pas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const racine = new URL('..', import.meta.url).pathname;
const S = JSON.parse(readFileSync(join(racine, 'config/imprimes-2026.json'), 'utf8'));
const M = JSON.parse(readFileSync(join(racine, 'config/mesures-2026.json'), 'utf8'));
const NEUF = ['2044', '2086', '3916', '3916-bis', 'DRI', '2065', '2065-bis', '2033-F', '2033-G'];
const LISTES = ['2044', '2033-F', '2033-G', '2065-bis'];
const STATUTS = ['impossible', 'en attente : PDF non téléchargé'];

test('IMP81-1 : chacun des neuf imprimés est une liste ou un statut, jamais les deux', () => {
  const st = S.statuts_81 || {};
  for (const n of NEUF) {
    const l = n in S.imprimes; const s = n in st;
    assert.ok(l !== s, `${n} : liste ${l}, statut ${s}`);
  }
  for (const n of Object.keys(st)) assert.ok(NEUF.includes(n), `${n} : statut hors étape 81`);
  for (const n of LISTES) assert.ok(n in S.imprimes, `${n} : liste attendue (PDF rangé)`);
});

test('IMP81-2 : statuts de liste fermée, raison, adresses essayées et date', () => {
  for (const [n, s] of Object.entries(/** @type {Record<string, any>} */ (S.statuts_81))) {
    assert.ok(STATUTS.includes(s.statut), `${n} : statut ${s.statut}`);
    assert.ok(typeof s.raison === 'string' && s.raison.length > 20, `${n} : raison`);
    assert.match(s.controle_le, /^\d\d\/\d\d\/\d{4}$/, `${n} : date du contrôle`);
    if (s.statut === 'en attente : PDF non téléchargé') assert.ok(Array.isArray(s.essaye) && s.essaye.length && s.essaye.every((/** @type {string} */ e) => e.length > 10), `${n} : adresses essayées`);
  }
});

test('IMP81-3 : nouvelles listes : nombre, empreinte, source, date de lecture, règle de colonne', () => {
  for (const n of LISTES) {
    const i = S.imprimes[n];
    assert.equal(i.nombre, i.cases.length, `${n} : nombre`);
    assert.match(i.empreintePdf, /^[a-p]{64}$/, `${n} : empreinte`);
    assert.ok(i.source.includes('www.impots.gouv.fr'), `${n} : source`);
    assert.match(i.lu_le, /^\d\d\/\d\d\/\d{4}$/, `${n} : lu le`);
    assert.ok(i.regle_colonne && i.exclus.length, `${n} : règle de colonne, exclus`);
    for (const c of i.cases) assert.ok(Number.isInteger(c.page), `${n} : page de ${c.ligne}|${c.colonne}`);
  }
  assert.equal(S.imprimes['2033-F'].empreintePdf, S.imprimes['2033-G'].empreintePdf, '2033-F et G : même PDF 2033-SD');
});

test('IMP81-4 : listes exactes du tableau 450 du 2044 et des filiales 7 et 8 de la 2033-G (erreurs qui se compenseraient)', () => {
  const t450 = S.imprimes['2044'].cases.filter((/** @type {any} */ c) => c.ligne.startsWith('450-')).map((/** @type {any} */ c) => `${c.ligne}|${c.colonne}`).sort();
  /** @type {string[]} */ const att = [];
  for (let a = 2015; a <= 2025; a++) for (const k of ['A', 'B', 'C']) if (!['2015|C', '2025|A', '2025|B'].includes(`${a}|${k}`)) att.push(`450-${a}|${k}`);
  assert.deepEqual(t450, att.sort());
  const g = (/** @type {number} */ b) => S.imprimes['2033-G'].cases.filter((/** @type {any} */ c) => c.bloc === b).map((/** @type {any} */ c) => c.colonne);
  const base = ['Forme juridique', 'Voie', 'N° SIREN (si société établie en France)', '% de détention', 'Adresse N°', 'Voie', 'Code postal'];
  assert.deepEqual(g(9), [...base, 'Commune', 'Pays']);
  assert.deepEqual(g(10), [...base, 'Pays'], 'filiale 8 : aucune case « Commune » tracée');
  assert.equal(S.imprimes['2044'].cases.filter((/** @type {any} */ c) => c.ligne === '115').length, 0, 'ligne 115 : aucune case');
  assert.deepEqual(S.imprimes['2044'].cases.filter((/** @type {any} */ c) => c.colonne === 'Total des lignes').map((/** @type {any} */ c) => c.code), ['E', 'K', 'F', 'G', 'H', 'I']);
});

/** @param {string} d @returns {string[]} */
const fichiers = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? fichiers(p) : [p]; });

test('IMP81-5 : chaque code DRI utilisé par l\'appli est sur la liste lue, dans les cases sûres ou dans un écart avec sa raison', () => {
  const codes = new Set();
  for (const d of ['api', 'compta', 'config', 'public']) for (const f of fichiers(join(racine, d))) for (const m of readFileSync(f, 'utf8').matchAll(/\bDS[A-Z]{2}\b/g)) codes.add(m[0]);
  assert.ok(codes.size >= 5, 'recherche des codes DRI');
  const dri = S.imprimes.DRI || S.statuts_81.DRI;
  const lus = new Set([...(dri.cases || []), ...(dri.cases_sures || [])].map((/** @type {any} */ c) => c.code));
  for (const c of codes) assert.ok(lus.has(c) || (dri.ecarts && typeof dri.ecarts[c] === 'string' && dri.ecarts[c].length > 20), `${c} : ni lu ni en écart`);
});

test('IMP81-6 : les déclarations renvoient aux listes ou statuts de l\'étape 81', () => {
  const renvois = M.declarations.flatMap((/** @type {any} */ d) => d.cases?.listes_etape_81 || []);
  for (const n of NEUF) assert.ok(renvois.includes(n), `${n} : renvoi depuis une déclaration`);
  for (const n of renvois) assert.ok(n in S.imprimes || n in S.statuts_81, `${n} : renvoi vers rien`);
});
