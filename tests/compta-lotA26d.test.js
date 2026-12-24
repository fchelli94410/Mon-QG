// Lot A26d (action 26, case 218, 22/12/2026) : tests écrits AVANT le code. Données inventées (montants en centimes entiers).
// 1. Une ligne « lmnp » de crédit classée par une règle liée à un contrat (config : règle → entité → entrée) est « reliee »
//    quand le jeu « documents-<entité>-<entrée> » est complet, à jour, et qu'un seul contrat contrôlé couvre la ligne :
//    montant = loyer mensuel imprimé, date dans la période, payeur du libellé = bénéficiaire imprimé.
// 2. Pièges : payeur différent, montant différent, hors période, deux loyers le même mois, débit inverse, jeu incomplet ou
//    périmé, lien de config absent, pièce déjà reliée (prime), montant lu par OCR sans « montant_vu ».
// 3. Liasse : plus de quote-part demandée sur une ligne rapprochée d'un compte de produit (classe 7) ; les charges la gardent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jugerLignes, VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { contratDuJeu } from '../compta/preuves/contrat-loyer.js';
import { contratsDesRegles } from '../api/_compta_contrats.js';
import { liasse2033B, VERSION_LIASSE } from '../compta/preuves/liasse.js';
import { creerFaits, stockageMemoire, cleDoc, cleJeu, cleFin } from '../api/_faits.js';
import { faitsConventionLoyer, VERSION_CONVENTION_LOYER } from '../compta/faits/convention-loyer.js';
import { createRequire } from 'node:module';

const REGLES = createRequire(import.meta.url)('../config/liasse_is.json').resultat;
const SHA = 'a'.repeat(64), SHA2 = 'b'.repeat(64);

test('versions montées', () => { assert.equal(VERSION_VERDICTS, 'verdicts-5'); assert.equal(VERSION_LIASSE, 'liasse-10'); });

// contrat contrôlé tiré d'un jeu (inventé)
const K = { ok: true, contrat: { doc: cleDoc(SHA, 'v'), mensuel: 5000, effet: '2024-01-01', au: null, beneficiaire: 'Societe Test', montant_ocr: false } }; // inventé
const L = (/** @type {string} */ id, extra = {}) => ({ id, compte: 'banque1', date: '2025-03-05', montant: 5000, libelle: `VIR SOCIETE TEST LOYER ${id}`, regle: 'loyer-x', type: 'lmnp', ...extra }); // inventé
const juge = (/** @type {any[]} */ ls, contrats = { 'loyer-x': K }, liens = [], pieces = []) => jugerLignes(ls, liens, pieces, contrats);
const v = (/** @type {any} */ r, /** @type {string} */ id) => r.verdicts.find((/** @type {any} */ x) => x.ligne === id);

test('loyer au montant, après l\'effet, payeur = bénéficiaire : reliee, pièce = le document du contrat', () => {
  const r = juge([L('a'), L('b', { date: '2025-04-05' })]);
  assert.equal(v(r, 'a').verdict, 'reliee'); assert.deepEqual(v(r, 'a').pieces, [K.contrat.doc]);
  assert.equal(v(r, 'a').montant_ocr, false); assert.equal(v(r, 'b').verdict, 'reliee');
});

test('pièges : payeur, montant, période, deux loyers le même mois, débit inverse', () => {
  const r = juge([L('p', { libelle: 'VIR AUTRE SOCIETE LOYER' }), L('m', { montant: 10000, date: '2025-05-05' }), L('h', { date: '2023-12-05' }),
    L('d1', { date: '2025-06-02' }), L('d2', { date: '2025-06-20' }), L('r', { date: '2025-07-05' }),
    { id: 'rr', compte: 'banque1', date: '2025-07-09', montant: -5000, libelle: 'REJET VIR SOCIETE TEST', regle: null, type: 'interne' }]);
  assert.match(v(r, 'p').raison, /payeur différent du bénéficiaire/);
  assert.match(v(r, 'm').raison, /montant différent du loyer mensuel/);
  assert.match(v(r, 'h').raison, /hors de la période du contrat/);
  for (const id of ['d1', 'd2']) assert.match(v(r, id).raison, /plusieurs loyers le même mois/);
  assert.match(v(r, 'r').raison, /débit inverse/);
  for (const id of ['p', 'm', 'h', 'd1', 'd2', 'r']) assert.equal(v(r, id).verdict, 'a-prouver');
});

test('débit inverse sans le nom du payeur mais avec un mot de rejet : à prouver ; un débit sans rapport ne gêne pas', () => {
  const r = juge([L('a'), { id: 'x', compte: 'banque1', date: '2025-03-20', montant: -5000, libelle: 'RETOUR VIREMENT', type: 'interne' },
    L('b', { date: '2025-04-05' }), { id: 'y', compte: 'banque1', date: '2025-04-10', montant: -5000, libelle: 'CARTE SUPERMARCHE', type: 'perso' }]);
  assert.equal(v(r, 'a').verdict, 'a-prouver'); assert.equal(v(r, 'b').verdict, 'reliee');
});

test('contrat non prouvé (raison du jeu) ou règle sans contrat : la raison ou le chemin habituel', () => {
  const r = juge([L('a'), L('b', { regle: 'autre' })], { 'loyer-x': { ok: false, raison: 'jeu du contrat incomplet' } });
  assert.equal(v(r, 'a').verdict, 'a-prouver'); assert.match(v(r, 'a').raison, /jeu du contrat incomplet/);
  assert.match(v(r, 'b').raison, /aucune pièce rangée au montant/);
});

test('pièce déjà reliée à la ligne : son verdict prime (perso reste perso)', () => {
  const r = juge([L('a')], { 'loyer-x': K }, [{ piece: 'p1', ligne: 'a', regle: 'unique', raison: null }], [{ cle: 'p1', domaine: 'perso', vendeur: 'X', date: '2025-03-01', montant: -5000 }]);
  assert.equal(v(r, 'a').verdict, 'perso');
});

test('montant du contrat lu par OCR : reliee avec montant_ocr true', () => {
  const r = juge([L('a')], { 'loyer-x': { ok: true, contrat: { ...K.contrat, montant_ocr: true } } });
  assert.equal(v(r, 'a').verdict, 'reliee'); assert.equal(v(r, 'a').montant_ocr, true);
});

// --- contrat tiré du jeu documents (pur)
const doc = (/** @type {any} */ o = {}) => ({ doc: cleDoc(SHA, VERSION_CONVENTION_LOYER), texte_sha: 't', a_prouver: [], couvre: true, annee: '2025', ...o });
const jeu = (/** @type {any} */ o = {}) => ({ version_code: VERSION_CONVENTION_LOYER, complet: true, docs: [doc()], ...o });
const lecture = { mensuel: 5000, effet: '2024-01-01', au: null, beneficiaire: 'Societe Test' }; // inventé

test('contratDuJeu : jeu absent, autre version, incomplet, aucun ou deux contrats couvrants = non prouvé', () => {
  const cfg = { montant_vu: [] };
  assert.match(contratDuJeu(null, VERSION_CONVENTION_LOYER, cfg, new Map()).raison, /jeu du contrat absent/);
  assert.match(contratDuJeu(jeu({ version_code: 'x' }), VERSION_CONVENTION_LOYER, cfg, new Map()).raison, /périmé/);
  assert.match(contratDuJeu(jeu({ complet: false }), VERSION_CONVENTION_LOYER, cfg, new Map()).raison, /incomplet/);
  assert.match(contratDuJeu(jeu({ docs: [] }), VERSION_CONVENTION_LOYER, cfg, new Map()).raison, /aucun contrat/);
  assert.match(contratDuJeu(jeu({ docs: [doc(), doc({ doc: cleDoc(SHA2, VERSION_CONVENTION_LOYER) })] }), VERSION_CONVENTION_LOYER, cfg, new Map()).raison, /plusieurs contrats/);
});

test('contratDuJeu : un contrat contrôlé ; OCR sans montant_vu = montant_ocr true ; avec montant_vu = false ; loyer illisible = non prouvé', () => {
  const k = cleDoc(SHA, VERSION_CONVENTION_LOYER);
  const ocr = contratDuJeu(jeu(), VERSION_CONVENTION_LOYER, { montant_vu: [] }, new Map([[k, { lecture, origine: 'ocr' }]]));
  assert.equal(ocr.ok, true); assert.equal(ocr.contrat.montant_ocr, true); assert.equal(ocr.contrat.mensuel, 5000);
  assert.equal(contratDuJeu(jeu(), VERSION_CONVENTION_LOYER, { montant_vu: [SHA] }, new Map([[k, { lecture, origine: 'ocr' }]])).contrat.montant_ocr, false);
  assert.equal(contratDuJeu(jeu(), VERSION_CONVENTION_LOYER, {}, new Map([[k, { lecture, origine: 'texte' }]])).contrat.montant_ocr, false);
  assert.equal(contratDuJeu(jeu(), VERSION_CONVENTION_LOYER, {}, new Map([[k, { lecture, origine: null }]])).contrat.montant_ocr, true);
  assert.match(contratDuJeu(jeu(), VERSION_CONVENTION_LOYER, {}, new Map([[k, { lecture: { ...lecture, mensuel: null }, origine: 'texte' }]])).raison, /loyer mensuel ou bénéficiaire illisible/);
});

// --- chargement depuis la base des faits (mémoire)
const TEXTE = 'AVENANT\nMonsieur Jean TEST, PRETEUR\nLa Société « Societe Test »\nConvention CI000001\nle loyer mensuel est fixé à 50 €\nA partir du 1 janvier 2024\nFait à Ville, le 01/01/24\n'; // inventé
test('contratsDesRegles : lien de config absent ou inconnu = non prouvé ; jeu rangé = contrat lu dans les faits', async () => {
  const faits = creerFaits(stockageMemoire());
  const cfgE = { E: { documents: [{ id: 'loyer', lecteur: 'convention-loyer', reference: 'CI000001', beneficiaire: 'Societe Test', signes: [SHA] }] } };
  const { doc: d, faits: fs } = faitsConventionLoyer({ texte: TEXTE, octetsSha: SHA, nom: 'n', id: 'i', origine: 'texte', cfg: cfgE.E.documents[0] });
  const contenu = jeu({ docs: [doc({ texte_sha: d[1].texte_sha })] });
  const cj = cleJeu('documents-e-loyer', 2025, contenu);
  await faits.ajouter([d, ...fs, [cj, contenu], [cleFin('documents-e-loyer', 2025, new Date('2025-12-31T00:00:00Z')), { jeu: cj }]]);
  const regles = [{ id: 'loyer-x', contrat: { entite: 'E', entree: 'loyer' } }, { id: 'loyer-y', contrat: { entite: 'E', entree: 'absente' } }, { id: 'loyer-z', contrat: {} }, { id: 'sans' }];
  const c = await contratsDesRegles(2025, faits, regles, cfgE);
  assert.equal(c['loyer-x'].ok, true); assert.equal(c['loyer-x'].contrat.mensuel, 5000); assert.equal(c['loyer-x'].contrat.montant_ocr, false);
  assert.match(c['loyer-y'].raison, /entrée de contrat inconnue/); assert.match(c['loyer-z'].raison, /entrée de contrat inconnue/);
  assert.equal(c.sans, undefined);
  assert.match((await contratsDesRegles(2025, null, regles, cfgE))['loyer-x'].raison, /base des faits absente/);
});

test('config : loyer-chelsy liée à CHELSY › loyer ; loyer-fci liée à FCI › loyer depuis le lot A26h (attestation)', () => {
  const r = createRequire(import.meta.url)('../config/classement.json');
  const regles = r.regles || r;
  const ch = regles.find((/** @type {any} */ x) => x.id === 'loyer-chelsy'), fci = regles.find((/** @type {any} */ x) => x.id === 'loyer-fci');
  assert.deepEqual(ch.contrat, { entite: 'CHELSY', entree: 'loyer' }); assert.deepEqual(fci.contrat, { entite: 'FCI', entree: 'loyer' });
});

// --- liasse : quote-part sur une recette (706) et sur une charge (606)
const liasse = (/** @type {string} */ compte, /** @type {number} */ sens) => {
  const fec = [{ cle: 'e', compte, journal: 'BQ', date: '2025-06-30', debit: sens > 0 ? 1000 : 0, credit: sens > 0 ? 0 : 1000, libelle: 'e' }]; // inventé
  return liasse2033B({ an: 2025, fec, ecarts: { comptes: [{ compte, egal: sens > 0 ? 1000 : -1000, rapprochees: [{ ligne: 'b1', montant: sens > 0 ? 1000 : -1000 }], pieces: [] }], ecarts: [] },
    verdicts: [{ ligne: 'b1', verdict: 'reliee', montant_ocr: false, pieces: [], biens: [] }], lignes: [{ id: 'b1', bien: 'qp' }], pieces: [], acceptes: [], juge: null,
    journauxOuverture: ['AN'], regles: REGLES, sources: {}, biensQuotePart: ['qp'] });
};
test('liasse : recette (706) rapprochée d\'un bien à quote-part = sans cause de quote-part ; charge (606) = quote-part demandée', () => {
  const causes = (/** @type {any} */ r) => r.cases.flatMap((/** @type {any} */ x) => x.causes || []);
  assert.ok(!causes(liasse('706300', -1)).some((/** @type {any} */ x) => /quote-part/.test(x.cause)));
  assert.ok(causes(liasse('606000', 1)).some((/** @type {any} */ x) => /quote-part du bien qp non prouvée/.test(x.cause)));
});
