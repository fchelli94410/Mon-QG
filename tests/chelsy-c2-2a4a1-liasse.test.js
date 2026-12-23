// Lot C2-2a4a1 : plaquette IS du cabinet rangée en faits (sorte « liasse »), valeur rangée selon le type de la case et seulement si
// elle est lue. Plaquette inventée (pages 2033-A, B, E à la mise en page réelle) ; montants inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { faitsPiece, jeuPieces, VERSIONS } from '../compta/faits/pieces-entite.js';
import { VERSION_JUGE_IS, CODES_2033E_NOMBRES, CODES_2033E_MONTANTS, jugeLiasseA1 } from '../compta/preuves/liasse-is-pages.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { page2033A, page2033B, V, NET, VB } from './chelsy-c2-pages.js';

const req = createRequire(import.meta.url);
const SHA = 'a'.repeat(64);
const TOTAUX = /** @type {Record<string, string>} */ ({ '106': 'TOTAL 1', '144': 'TOTAL 2', '152': 'TOTAL 3', '137': 'TOTAL 1 + TOTAL 2 - TOTAL 3' });
/** page 2033-E inventée ; e = valeur imprimée par code de la zone effectifs/valeur ajoutée ; cv = champs du cadre CVAE */
function page2033E(/** @type {Record<string, string>} */ e = {}, /** @type {Record<string, string>} */ cv = {}) {
  const L = ['   DETERMINATION DES EFFECTIFS          DGFiP N° 2033-E 2026', '  DECLARATION DES EFFECTIFS'];
  for (const k of [...CODES_2033E_NOMBRES, ...CODES_2033E_MONTANTS]) L.push((TOTAUX[k] ? `${' '.repeat(80)}${TOTAUX[k]} ${k}` : '   Libellé de la ligne'.padEnd(140) + k) + (e[k] ? `          ${e[k]}` : ''));
  const v = (/** @type {string} */ k) => (cv[k] ? `          ${cv[k]}` : '');
  L.push(`  M ono établissement au sens de la CVAE          020${v('020')}`, `  Chiffre d'affaires de référence CVAE`.padEnd(140) + `022${v('022')}`,
    '  Effectifs au sens de la CVAE'.padEnd(140) + `023${v('023')}`, '  Chiffre d\'affaires du groupe'.padEnd(140) + `026${v('026')}`,
    `  Période de référence          024${v('024')}          160${v('160')}`, `  Date de cessation          186${v('186')}`);
  return L.join('\n');
}
const plaquette = (/** @type {{ A?: string, B?: string, E?: string }} */ o = {}) => [o.A ?? page2033A(V, { net: NET }), o.B ?? page2033B(VB), o.E ?? page2033E({ '376': '2,5', '657': '1' }, { '024': '01/01/2025', '160': '31/12/2025' })].join('\f'); // inventé
const fp = (/** @type {string} */ texte) => faitsPiece('liasse', { texte, nom: 'Bilan.pdf', id: 'x', empreinte: SHA });
const fait = (/** @type {any} */ r, /** @type {string} */ id) => r.faits.find(([, v]) => v.reference === id);
const jeu = (/** @type {any[]} */ lus) => jeuPieces('liasse', 'CHELSY', 2025, lus, new Date('2026-01-02T00:00:00Z')).jeu[1];

test('C2-2a4a1-1 : 360 faits + résumé, clés stables, version = juge + liste', () => {
  assert.equal(VERSIONS.liasse, `${VERSION_JUGE_IS}.${LIASSE_CASES.version}`);
  assert.equal(req('../config/lecteurs.json')['liasse-entite'], VERSIONS.liasse);
  const r = fp(plaquette());
  assert.equal(r.faits.length, LIASSE_CASES.cases.length + 1);
  assert.equal(r.faits[0][0], `fait:liasse:${SHA}:o0:${VERSIONS.liasse}`);
  assert.equal(r.faits.at(-1)?.[0], `fait:liasse:${SHA}:o9999:${VERSIONS.liasse}`);
  assert.deepEqual(fp(plaquette()).faits.map(([k]) => k), r.faits.map(([k]) => k));
});

test('C2-2a4a1-2 : un rangement par type, aucune valeur pour une case illisible', () => {
  const r = fp(plaquette({ E: page2033E({ '376': '2,5' }, { '020': 'X', '024': '01/01/2025', '160': '31/12/2025' }) })); // inventé
  const m = fait(r, '2033-A|110')[1];
  assert.equal(m.montant, 200000); // inventé
  assert.equal(m.champs.etat, 'imprime');
  assert.deepEqual(fait(r, '2033-A|010')[1].montant, 0);
  assert.equal(fait(r, '2033-E|376')[1].champs.nombre, '2,5');
  assert.equal(fait(r, '2033-E|376')[1].montant, undefined);
  assert.equal(fait(r, '2033-E|024')[1].champs.date, 20250101);
  assert.equal(fait(r, '2033-E|024')[1].montant, undefined);
  assert.equal(fait(r, '2033-E|186')[1].champs.date, undefined);
  const coche = fait(r, '2033-E|020')[1];
  assert.equal(coche.champs.etat, 'illisible');
  assert.ok(!('coche' in coche.champs) && coche.montant === undefined);
  assert.equal(fait(fp(plaquette()), '2033-E|020')[1].champs.coche, 0);
  assert.equal(fait(fp(plaquette()), '2033-E|651')[1].champs.nombre, '0');
  // illisible : aucune valeur (2065 absente de cette plaquette)
  const ill = fait(r, '2065|C1-deficit')[1];
  assert.equal(ill.champs.etat, 'illisible');
  assert.ok(ill.montant === undefined && !('nombre' in ill.champs));
  const nombreIll = fait(fp(plaquette({ E: page2033E({ '376': '2 5' }) })), '2033-E|376')[1];
  assert.equal(nombreIll.champs.etat, 'illisible');
  assert.ok(!('nombre' in nombreIll.champs));
});

test('C2-2a4a1-3 : résumé sans texte d\'erreur ; aucune raison ne porte un montant inventé', () => {
  const r = fp(plaquette());
  const res = r.faits.at(-1)?.[1].champs;
  assert.deepEqual(Object.keys(res).sort(), ['controles_faux', 'juge', 'nb_erreurs', 'pages_absentes']);
  assert.equal(res.juge, VERSION_JUGE_IS);
  assert.ok(res.pages_absentes.split(',').includes('2065') && res.pages_absentes.split(',').includes('2033-C'));
  const raisons = r.faits.map(([, v]) => v.champs.raison || '').join(' | ');
  for (const x of ['2 000', '2000', '1 000', '600', '2,5']) assert.ok(!raisons.includes(x), x); // inventé
  assert.ok(!/\d,\d/.test(raisons));
});

test('C2-2a4a1-4 : rangement accepté par la base (ajout seul), relu à l\'identique', async () => {
  const f = creerFaits(stockageMemoire());
  const r = fp(plaquette());
  const ts = createHash('sha256').update(plaquette()).digest('hex');
  assert.equal(r.faits[0][1].texte_sha, ts);
  const e = await f.ajouter([r.doc, ...r.faits]);
  assert.equal(e.ecrites, r.faits.length + 1);
  assert.equal((await f.ajouter([r.doc, ...r.faits])).ecrites, 0);
});

test('C2-2a4a1-5 : jeu : compte des états ; a_prouver pour pages absentes, totaux non lus, plaquette absente ou en double', () => {
  const r = fp(plaquette());
  const j = jeu([r]);
  assert.equal(j.compte.imprime + j.compte['vide-ancre'] + j.compte.illisible, 360);
  assert.equal(j.cases['2033-A|110'].centimes, 200000); // inventé
  assert.equal(j.cases['2033-E|376'].nombre, '2,5');
  assert.equal(j.cases['2033-E|024'].date, 20250101);
  assert.ok(j.a_prouver.includes('formulaire 2065 : page introuvable ou en double dans la plaquette'));
  assert.ok(!j.a_prouver.some((/** @type {string} */ x) => /non lus? sur/.test(x)), j.a_prouver.join(' ; '));
  assert.ok(jeu([]).a_prouver.includes('plaquette de l\'exercice absente'));
  assert.ok(jeu([r, r]).a_prouver.some((/** @type {string} */ x) => /deux plaquettes/.test(x)));
  const rien = jeu([fp('texte sans plaquette')]);
  assert.ok(rien.a_prouver.includes('aucune valeur imprimée lue : plaquette non reconnue'));
  assert.equal(rien.compte.illisible, 360);
  const incomplet = jeu([{ ...r, faits: r.faits.slice(1) }]);
  assert.ok(incomplet.a_prouver.includes('faits de la plaquette incomplets'));
  const a = JSON.stringify(jeu([r]));
  assert.equal(JSON.stringify(jeu([fp(plaquette())])), a);
});

test('C2-2a4a1-6 : totaux perdus : 110 seul, 180 seul, renvois seuls, 264 absent, résultat absent', () => {
  const sans = (/** @type {Record<string, number>} */ v, /** @type {string} */ k) => Object.fromEntries(Object.entries(v).filter(([x]) => x !== k));
  const a110 = jeu([fp(plaquette({ A: page2033A({ ...sans(V, '110'), '112': 0 }, { net: sans(NET, '110') }) }))]);
  assert.ok(a110.a_prouver.includes('total du bilan non lu sur 2033-A'), a110.a_prouver.join(' ; '));
  const a180 = jeu([fp(plaquette({ A: page2033A(sans(V, '180'), { net: NET }) }))]);
  assert.ok(a180.a_prouver.includes('total du bilan non lu sur 2033-A'));
  const renvois = jeu([fp(plaquette({ A: page2033A({ '182': 50 }) }))]); // inventé
  assert.ok(renvois.a_prouver.includes('total du bilan non lu sur 2033-A'));
  const b264 = jeu([fp(plaquette({ B: page2033B(sans(VB, '264')) }))]);
  assert.ok(b264.a_prouver.includes('totaux du compte de résultat non lus sur 2033-B'));
  const bres = jeu([fp(plaquette({ B: page2033B(sans(sans(VB, '310'), '312')) }))]);
  assert.ok(bres.a_prouver.includes('totaux du compte de résultat non lus sur 2033-B'));
});

test('C2-2a4a1-7 : montant à plus de deux décimales = illisible sans valeur', () => {
  const r = fp(plaquette({ E: page2033E({}, { '022': '12,345' }) })); // inventé
  const f = fait(r, '2033-E|022')[1];
  assert.equal(f.montant, undefined);
  assert.equal(f.champs.etat, 'illisible');
});

// Version du juge : table « version → empreinte » en ajout seul ; une empreinte nouvelle sous une version inscrite fait échouer
const FICHIERS_JUGE = ['compta/preuves/liasse-is-pages.js', 'compta/preuves/liasse-pages.js', 'compta/preuves/liasse.js', 'compta/faits/liasse-cases.js', 'config/liasse-cases.json'];
const EMPREINTES = /** @type {Record<string, string>} */ ({
  'juge-is-a3a': 'e873468a1e7de01e87efb664480cc7100b8a3badb53c2e573970c5b6b6f62f15',
  'juge-is-a3b': 'f1a24787a0abad066978a07ecb9d297dd4fe4d6b859a79351e8622b447ed09fa',
  'juge-is-a3c': '7fdaffddc0db2a5e8246e77cda9eec589a888251d8a707c0a0194a82dcd13b50', // lot FCI-32ter-2 : code en colonne N-1 ignoré, codes empilés à brut collé
  'juge-is-a3d': '105f468c3c72a63084c8c86b2da9f06384455e98a9ae9b283e21efcf3c05f4f1', // lot A-4c : VERSION_LIASSE de liasse.js importé
  // remplacée par a3g (a3e pris sur main par le lot A-5c-2) : 'juge-is-a3e': '24fe18a86172175ab19073467ca04ca7dda875b816d50eee035dc867f182d57b', // lot A-19b : VERSION_LIASSE de liasse.js importé (part en fraction, attestation LCL en contrôle)
  'juge-is-a3e': '1f6b54d9392598328885bb58128c58d1302e8c2bfc59399d4d1bd9e92714412d', // lot A-5c-2 : HORS_LOT_LIASSE de liasse.js importé (2031 lue)
  'juge-is-a3f': '19b45001fb4dc4af3cef64f1cec3d367f753e36bae24e44c611d1f01671b82d0', // action 27 : VERSION_LIASSE de liasse.js importé
  'juge-is-a3g': '8d6fd3324ed1e4f63a4f0573932b6698ebb3a8463260347db8c2eed30ff16b4a', // lot A-19b : VERSION_LIASSE liasse-7 de liasse.js importé (part en fraction, attestation LCL en contrôle)
  'juge-is-a3h': '60e194719db4a94b7f58e0fd28323f26a3ea901158c82d28418fcf8fb4465a19', // lot AOUV : VERSION_LIASSE liasse-8 et statut ouverture-n-1 de liasse.js importé
  'juge-is-a3i': 'f75dd7d19744dbb911b3a6120f971617038ca29c94775370eefa3d0bb4e7692e', // lot A26c, après fusion avec AOUV : liasse.js importé changé (ligne rapprochée prouvée seulement si montant vérifié et sans quote-part à prouver)
  'juge-is-a3j': '4d1a7bcfbf7347cbae25cd462a9d9357d8b244556c3c5188cb75a28952632935', // lot A26d : liasse.js importé changé (quote-part seulement hors comptes de produit, liasse-9)
  'juge-is-a3k': 'f3da979ba4b3fb5871d817108477c940e73d5539e66315737e5c6e9a9467185a', // lot A22a : liasse.js importé changé (case à 0 sans compte au FEC = lu-cabinet, liasse-10)
});
test('C2-2a4a1-8 : tout changement du juge, de ses imports directs ou de la liste change VERSION_JUGE_IS', () => {
  const h = createHash('sha256');
  for (const f of FICHIERS_JUGE) h.update(readFileSync(new URL(`../${f}`, import.meta.url)));
  assert.equal(EMPREINTES[VERSION_JUGE_IS], h.digest('hex'), 'juge changé : nouvelle VERSION_JUGE_IS et nouvelle ligne dans la table');
});

test('C2-2a4a1-9 : résumé : comptes exacts d\'un contrôle faux, texte_sha ; résumé absent = incomplet et null', () => {
  const t = plaquette({ A: page2033A(V, { net: { ...NET, '110': 1500 } }) }); // inventé
  const j = jugeLiasseA1(t), faux = j.controles.filter((c) => !c.ok).length;
  assert.ok(faux > 0);
  const r = fp(t), res = r.faits.at(-1)?.[1];
  assert.equal(res.champs.controles_faux, faux);
  assert.equal(res.champs.nb_erreurs, j.erreurs.length);
  assert.equal(res.texte_sha, createHash('sha256').update(t).digest('hex'));
  const jj = jeu([r]);
  assert.equal(jj.controles_faux, faux);
  assert.equal(jj.nb_erreurs, j.erreurs.length);
  const sans = jeu([{ ...r, faits: r.faits.slice(0, -1) }]);
  assert.ok(sans.a_prouver.includes('faits de la plaquette incomplets'));
  assert.equal(sans.controles_faux, null);
  assert.equal(sans.nb_erreurs, null);
  assert.equal(jeu([]).controles_faux, null);
});

test('C2-2a4a1-10 : 264 et 312 imprimés, 310 illisible = aucun a_prouver de totaux', () => {
  const r = fp(plaquette());
  const faits = r.faits.map(([k, v]) => (v.reference === '2033-B|310' ? [k, { ...v, montant: undefined, champs: { etat: 'illisible', raison: 'x' } }] : [k, v]));
  const j = jeu([{ ...r, faits }]);
  assert.equal(j.cases['2033-B|310'].etat, 'illisible');
  assert.equal(j.cases['2033-B|312'].etat, 'imprime');
  assert.ok(!j.a_prouver.some((/** @type {string} */ x) => /non lus? sur/.test(x)), j.a_prouver.join(' ; '));
});
