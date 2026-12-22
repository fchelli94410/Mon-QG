// Lot C2-FG1a-1 : attestation de détention du capital de l'exercice lue par programme (compta/faits/juridique.js), sorte « jur » du
// serveur et jeu « jur-<e> » (SIREN, exercice et signature vue contrôlés à chaque passage). Textes inventés reprenant la mise en
// page pdftotext -layout de l'attestation réelle ; SIREN, noms, montants et empreintes inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { lireAttestation, champsAttestation, norm } from '../compta/faits/juridique.js';
import { faitsPiece, jeuPieces, VERSIONS } from '../compta/faits/pieces-entite.js';
import { rangerPiecesEntite, reglagesPiece } from '../api/_compta_faits_entite.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { journalEntite } from '../compta/preuves/pieces-entite.mjs';

const AN = 2023, SIREN = '111111111';
/** attestation inventée ; o modifie une partie */
function texte(o = {}) {
  const v = { siren: '111 111 111', cap: '10 000', montant: '10 000', parts: '100', valeur: '100', p1: '98', pc1: '98', p2: '2', pc2: '2', clos: '2023', du: '2023', au: '2023', ...o };
  return `EXEMPLE INVEST
Société civile au capital de ${v.cap} euros
1 rue de l'Exemple, 00000 Ville
${v.siren} RCS Ville

                                 ATTESTATION
  Détention du capital au cours de l'exercice clos le 31 décembre ${v.clos}

Je soussigné, Monsieur Jean DUPONT, agissant en qualité de gérant de la
société EXEMPLE INVEST, atteste que, du 1er janvier ${v.du} au 31 décembre
${v.au} inclus :
1. le capital social, d'un montant de ${v.montant} euros divisé en ${v.parts} parts
   sociales de ${v.valeur} euros chacune, ${o.libere || 'était entièrement libéré'} ;
2. les parts sociales étaient réparties comme suit, ${o.inchange || 'sans aucun changement'}
   pendant tout l'exercice :
   ${o.tiret || '–'} ${o.civ || 'Monsieur'} Jean DUPONT, personne physique : ${v.p1} parts, soit ${v.pc1} %
   du capital, des droits de vote et des droits aux bénéfices ;
   – la ${o.forme || 'SARL'} EXEMPLE : ${v.p2} parts, soit ${v.pc2} % du capital, des droits
   de vote et des droits aux bénéfices ;
3. ces parts étaient détenues en ${o.pleine || 'pleine propriété'} ;
4. aucune cession, transmission, augmentation ni réduction de capital n’est
   intervenue au cours de l'exercice${o.reserve || ''}.
Fait à Ville, le ____ / ____ / ________
${o.fin || ''}`;
}

test('FG1a1-1 : attestation conforme (tirets –, entrées sur deux lignes, apostrophes ’) : lue sans refus', () => {
  const r = lireAttestation(texte());
  assert.deepEqual(r.refus, []);
  assert.equal(r.siren, SIREN); assert.equal(r.capital, 1000000); assert.equal(r.parts, 100); assert.equal(r.valeur, 10000);
  assert.equal(r.clos, AN); assert.equal(r.periode, AN);
  assert.deepEqual(r.associes, [{ forme: 'physique', nom: 'Jean DUPONT', parts: 98, pct: 980 }, { forme: 'morale', nom: 'SARL EXEMPLE', parts: 2, pct: 20 }]);
  assert.deepEqual(Object.values(r.phrases), [true, true, true, true]);
  // pourcentage décimal en dixièmes : 87,5 % = 875 (répartition inventée)
  const r2 = lireAttestation(texte({ parts: '400', valeur: '25', p1: '350', pc1: '87,5', p2: '50', pc2: '12,5' }));
  assert.deepEqual(r2.refus, []); assert.deepEqual(r2.associes.map((a) => a.pct), [875, 125]);
  assert.equal(norm('a\u00a0b’c – d\n  e'), 'a b\'c - d e');
});

test('FG1a1-2 : refus du lecteur', () => {
  const refus = (/** @type {any} */ o, /** @type {RegExp} */ re) => assert.match(lireAttestation(texte(o)).refus.join(' | '), re, JSON.stringify(o));
  refus({ fin: '222 222 222 RCS Ville' }, /SIREN imprimé de façon différente/);
  refus({ montant: '9 000' }, /montant du capital différent/);
  refus({ valeur: '90' }, /parts × valeur/);
  refus({ p1: '97' }, /somme des parts/);
  refus({ civ: 'Maître' }, /entrée du bloc des associés non lue/);
  refus({ forme: 'Association' }, /entrée du bloc des associés non lue/);
  refus({ pc1: '97' }, /pourcentage d'un associé/);
  refus({ libere: 'n\'était pas entièrement libéré' }, /\(libere\)/);
  refus({ pleine: 'nue-propriété' }, /\(pleine\)/);
  refus({ reserve: ' sauf une cession' }, /\(sans_mouvement\)/);
  refus({ inchange: 'avec un changement' }, /\(inchange\)/);
  // relecture 1 du code (GRAVE 1, MOYEN 3) : réserve après une virgule ou un point-virgule, phrase précédée d'une négation
  refus({ libere: 'était entièrement libéré, à hauteur de la moitié seulement' }, /\(libere\)/);
  refus({ libere: 'était entièrement libéré ; toutefois le solde reste à verser' }, /\(libere\)/);
  refus({ reserve: ', sauf une augmentation de capital' }, /\(sans_mouvement\)/);
  refus({ pleine: 'pleine propriété, sauf 50 parts démembrées' }, /\(pleine\)/);
  refus({ inchange: 'sans aucun changement\n   pendant tout l\'exercice, hormis une cession en mars :\n  x' }, /\(inchange\)|introduction/);
  assert.match(lireAttestation(texte().replace('1. le capital social', '1. il est inexact que le capital social')).refus.join(), /\(libere\)/);
  refus({ civ: 'Monsieur et Madame' }, /plusieurs personnes/);
  refus({ du: '2022' }, /deux années différentes/);
  refus({ tiret: '*' }, /introduction du bloc des associés/);
  assert.match(lireAttestation('rien').refus.join(), /ATTESTATION/);
});

const M = new Date('2024-03-01T00:00:00Z');
const pdf = Buffer.from('%PDF attestation inventée'), pdf2 = Buffer.from('%PDF autre inventée');
const sha = (/** @type {Buffer} */ b) => createHash('sha256').update(b).digest('hex');
const SIG = { sha256: sha(pdf), date_vue: '2024-02-01', source: 'vue à l\'image (test inventé)' };
// lot C2-FG1a-3 : la pièce est classée par son nom actuel (motifs passés au jeu)
const MOTIFS = { attestation: /^2024-\d\d-\d\d - Attestation détention du capital 2023 - .+\.pdf$/, statuts: /^\d{4}-\d\d-\d\d - Statuts modifiés - .+\.pdf$/ };
const piece = (/** @type {string} */ t, b = pdf) => faitsPiece('jur', { texte: t, nom: '2024-02-01 - Attestation détention du capital 2023 - Exemple.pdf', id: 'A', empreinte: sha(b) });

test('FG1a1-3 : jeu : lue si SIREN, exercice et signature vue concordent ; sinon à prouver, et attestation null', () => {
  const ok = jeuPieces('jur', 'EX', AN, [piece(texte())], M, [], { siren_entite: SIREN, signes: [SIG], motifs: MOTIFS }).jeu[1];
  assert.deepEqual(ok.a_prouver.filter((/** @type {string} */ x) => !/^statuts/.test(x)), []); // lot C2-FG1a-3 : statuts jugés à part
  assert.equal(ok.attestation.parts, 100); assert.equal(ok.attestation.signature_vue_le, '2024-02-01'); assert.equal('signee_le' in ok.attestation, false);
  assert.deepEqual(ok.attestation.associes.map((/** @type {any} */ a) => [a.forme, a.parts, a.pct]), [['physique', 98, 980], ['morale', 2, 20]]);
  const ap = (/** @type {any} */ lus, /** @type {any} */ cfg, /** @type {RegExp} */ re, an = AN) => { const j = jeuPieces('jur', 'EX', an, lus, M, [], cfg).jeu[1]; assert.equal(j.attestation, null); assert.match(j.a_prouver.join(' | '), re); };
  ap([piece(texte())], { siren_entite: '999999999', signes: [SIG], motifs: MOTIFS }, /SIREN imprimé différent/);
  ap([piece(texte())], { siren_entite: SIREN, signes: [SIG], motifs: MOTIFS }, /autre exercice/, 2022);
  ap([piece(texte())], { siren_entite: SIREN, signes: [], motifs: MOTIFS }, /signature non vue/);
  ap([piece(texte())], { siren_entite: SIREN, signes: [{ ...SIG, date_vue: '2023-12-31' }], motifs: MOTIFS }, /signature non vue/);
  ap([piece(texte())], { siren_entite: SIREN, signes: [{ ...SIG, date_vue: '2025-01-01' }], motifs: MOTIFS }, /signature non vue/);
  ap([piece(texte())], { siren_entite: SIREN, signes: [{ ...SIG, source: ' ' }], motifs: MOTIFS }, /signature non vue/);
  ap([piece(texte()), piece(texte(), pdf2)], { siren_entite: SIREN, signes: [SIG], motifs: MOTIFS }, /deux attestations ou plus/);
  ap([], { siren_entite: SIREN, signes: [SIG], motifs: MOTIFS }, /non rangée/);
  ap([piece(texte({ p1: '97' }))], { siren_entite: SIREN, signes: [SIG], motifs: MOTIFS }, /attestation : .*somme des parts/);
});

test('FG1a1-4 : serveur : fait rangé en base (texte_sha, champs plats) ; signature ajoutée ensuite = refus levé sans relire le PDF', async () => {
  const faits = creerFaits(stockageMemoire());
  const reg = (/** @type {any[]} */ signes) => ({ dossier: 'R/221', motif: MOTIFS.attestation, jur: { siren_entite: SIREN, signes, motifs: MOTIFS } });
  const fichiers = [{ nom: '2024-02-01 - Attestation détention du capital 2023 - Exemple.pdf', id: 'A' }, { nom: '2024-02-01 - Autre.pdf', id: 'B' }];
  const d = (/** @type {any[]} */ s, m = M) => ({ faits, reglages: reg(s), lister: async () => fichiers, telecharger: async () => pdf, maintenant: m });
  const r1 = await rangerPiecesEntite('j', AN, 'EX', 'jur', {}, d([]));
  assert.equal(r1.ok, true); assert.equal(r1.pieces, 1); assert.equal(r1.aLire.length, 1);
  const r2 = await rangerPiecesEntite('j', AN, 'EX', 'jur', { pieces: [{ id: 'A', empreinte: sha(pdf), texte: texte() }] }, d([]));
  assert.equal(r2.ok, true); assert.equal(r2.lus, 1); assert.equal(r2.aProuver, 2); // signature non vue + statuts non rangés (lot C2-FG1a-3)
  const j1 = await faits.jeuActif('jur-ex', AN);
  assert.equal(j1.valeur.attestation, null); assert.match(j1.valeur.a_prouver.join(), /signature non vue/);
  const r3 = await rangerPiecesEntite('j', AN, 'EX', 'jur', {}, d([SIG], new Date('2024-03-02T00:00:00Z')));
  assert.equal(r3.ok, true); assert.equal(r3.lus, 0); assert.equal(r3.aProuver, 1); // statuts non rangés seulement
  const j2 = await faits.jeuActif('jur-ex', AN);
  assert.equal(j2.valeur.attestation.capital, 1000000);
  // champs plats : textes ou entiers seulement
  for (const v of Object.values(champsAttestation(lireAttestation(texte())))) assert.ok(v === null || typeof v === 'string' || Number.isInteger(v));
});

test('FG1a1-5 : réglages : branche « jur » explicite ; config CHELSY ; version du lecteur ; robot saute « jur » sans réglage', async () => {
  const cfg = JSON.parse(readFileSync(new URL('../config/journal-entites.json', import.meta.url), 'utf8'));
  const r = reglagesPiece('CHELSY', 2025, 'jur', cfg);
  assert.ok(r && r.jur && r.motif && typeof r.motif.test === 'function' && r.dossier && r.jur.motifs.attestation instanceof RegExp && r.jur.motifs.statuts instanceof RegExp);
  assert.ok(r.motif.test('2026-12-22 - Attestation détention du capital 2025 - X.pdf') && r.motif.test('2020-03-31 - Statuts modifiés - X.pdf'));
  assert.ok(!r.motif.test('2025-12-22 - Attestation détention du capital 2025 - X.pdf'));
  assert.equal(r.jur.signes.length, 1);
  assert.equal(VERSIONS.jur, 'jur-entite-v5'); // lot FCI-B3-34-2a1
  /** @type {string[]} */ const logs = [];
  const appel = async (/** @type {string} */ q) => (q.startsWith('op=fecfaits') ? { ok: true, lignes: 0 } : q.startsWith('op=journalentite') ? { ok: true, controlesOk: true } : { ok: true, pieces: 0, faits: 0, aProuver: 0 });
  await journalEntite(AN, 'EX', appel, (m) => logs.push(m), { pieces: { EX: { racine: 'R', gl: {} } } });
  assert.ok(logs.some((l) => /^jur EX 2023 : aucun réglage, sautée/.test(l)));
});
