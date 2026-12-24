// Lot A26j-6 (étape 26, 24/12/2026) : abonnement internet mensuel prouvé par sa facture et son prélèvement. Écrit avant le code.
// Cas : docs/lancements/LOT-A26j-6.json. Vendeurs, biens, dates et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';

const req = createRequire(import.meta.url), CFG0 = req('../config/journal-entites.json').lmnp;
const AN = 2031, M = 1234, BLOCAGE = 'dette ou créance des à-nouveaux pas encore soldée';
const ABOS = { regles: [{ regle: 'box', vendeur: ['zorgtel'] }], themes: CFG0.abonnements.themes, delai_jours: CFG0.abonnements.delai_jours, arrets: CFG0.abonnements.arrets };
const CFG = { ...CFG0, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'Banque A' } }, intermediaires: {}, abonnements: ABOS };
const R = (id, compte, o = {}) => ({ id, sens: 'debit', categorie: { type: 'lmnp', compte, bien: 'b1', ...o } });
const CFGC = { prets: [], quotesParts: {}, regles: [R('box', '626100'), R('copro', '614000'), R('loyer', '706300'), R('box2', '626100', { bien: 'b2', quotePart: 'b2' })] };
const BIENS = [{ id: 'b1', nom: 'Bien Un', type: 'bien' }, { id: 'b2', nom: 'Bien Deux', type: 'bien' }];
const OUV = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '401000', auxLib: 'Cabinet X', debit: 0, credit: 5000 }];
const mm = (n) => String(n).padStart(2, '0');
/** mois m : prélèvement le 28, facture le 18 */
const L = (m, o = {}) => ({ compte: 'A', releve: 'r1', rang: m, date: `${AN}-${mm(m)}-28`, montant: -M, libelle: 'PRLV', ...o });
const cle = (l) => `${l.compte}|${l.releve}|${l.rang}`;
const U = (l, o = {}) => ({ id: `${cle(l)}#0`, compte: 'A', date: l.date, date_achat: null, montant: l.montant, regle: 'box', type: 'lmnp', pcg: '626100', bien: null, statut: 'classee', raison: null, journal_ok: true, ...o });
const P = (m, o = {}) => ({ cle: `f${m}#1`, domaine: 'lmnp', type: 'facture', theme: 'internet', bien: 'b1', bien_du_dossier: 'b1', vendeur: 'Zorgtel SA', remarque: `Box, prélevé au 28.${mm(m)}.${AN}`, date: `${AN}-${mm(m)}-18`, montant: M, devise: 'EUR', montant_verifie: true, montant_ocr: false, periode_du: null, periode_au: null, ...o });
const V = (u, pieces, o = {}) => [u.id, [{ ligne: u.id, verdict: 'reliee', montant_ocr: false, pieces, biens: ['b1'], ...o }]];
/** un ou plusieurs mois ; rend le journal et la jambe de charge de chaque ligne */
function faire(ms, o = {}) {
  const ls = ms.map((m) => L(m, o.ligne)), us = ls.map((l) => U(l, o.unite)), ps = o.pieces || ms.map((m) => P(m, o.piece));
  const vs = new Map(us.map((u, i) => V(u, o.cles ? o.cles[i] : [`f${ms[i]}#1`], o.verdict)));
  const e = { an: AN, banque: [...ls, ...(o.plus || []).map((x) => x.l)], classement: [...us, ...(o.plus || []).map((x) => x.u)], cfgClassement: CFGC, cfg: o.cfg || CFG, ouvertures: OUV, biensQuotePart: ['b2', 'Bien Deux'], biensConnus: BIENS, pieces: ps, verdicts: { ok: true, sha: 'x', parLigne: vs }, od: [], ...o.e };
  const j = journalLmnp(e); assert.equal(j.erreur, undefined);
  return { j, e, x: ls.map((l) => j.ecritures.filter((y) => y.source === cle(l))[0].lignes.find((y) => !/^512/.test(y.compte))) };
}
const oui = (ms, o) => { for (const x of faire(ms, o).x) assert.deepEqual([x.compte, x.debit, x.statut, x.raison ?? null], ['626100', M, 'reliee', null]); };
const non = (ms, o, re) => { for (const x of faire(ms, o).x) { assert.equal(x.statut, 'a-prouver'); assert.equal(x.debit, M); assert.ok(x.raison.startsWith(BLOCAGE), x.raison); assert.match(x.raison, re); } };

test('facture de février à novembre, reliée seule, même montant : prélèvement relié ; montants inchangés', () => {
  oui([2, 3, 4, 5, 6, 8, 9, 10, 11]); oui([5], { piece: { theme: 'Téléphone' } }); oui([5], { piece: { periode_du: `${AN}-05-18`, periode_au: `${AN}-06-17` } });
  const avec = faire([3, 4]).j, sans = faire([3, 4], { cfg: { ...CFG, abonnements: undefined } }).j; const soldes = (b) => Object.fromEntries(Object.entries(b).map(([k, x]) => [k, [x.debit, x.credit, x.solde]])); assert.deepEqual(soldes(avec.balance), soldes(sans.balance)); assert.equal(avec.ecritures.length, sans.ecritures.length); assert.deepEqual(sans.ecritures.flatMap((x) => x.lignes).filter((x) => x.compte === '626100').map((x) => x.raison), [BLOCAGE, BLOCAGE]);
});

test('facture de janvier ou de décembre : à prouver, période à cheval possible', () => { non([1], {}, /à cheval/); non([12], {}, /à cheval/); });

test('mois sans facture, montant lu par OCR, biens à quote-part : raisons d\'avant mot pour mot', () => {
  const dit = (o) => faire([7], o).x[0].raison;
  assert.equal(dit({ verdict: { verdict: 'sans-piece', pieces: [] }, pieces: [] }), `${BLOCAGE} ; aucune pièce reliée selon le juge des pièces`);
  assert.equal(dit({ verdict: { montant_ocr: true } }), `${BLOCAGE} ; pièce au montant lu par OCR seulement`);
  assert.equal(dit({ e: { biensQuotePart: null } }), `${BLOCAGE} ; biens à quote-part non fournis`);
  assert.equal(dit({ unite: { bien: 'b2' } }), `${BLOCAGE} ; part privée à retirer au 31/12`);
});

test('à-nouveaux : même montant, même opérateur ou non fournis = à prouver ; autre tiers, autre montant sans effet', () => {
  const o = (x) => ({ e: { ouvertures: [...OUV, x] } });
  non([5], o({ compte: '401000', auxLib: 'Y', debit: 0, credit: M }), /à-nouveaux.*même montant/); non([5], o({ compte: '409000', debit: M, credit: 0 }), /même montant/); non([5], o({ compte: '401000', auxLib: 'ZORGTEL', debit: 0, credit: 9 }), /même opérateur/); non([5], o({ compte: '401ZORG', lib: 'Zorgtel', debit: 0, credit: 9 }), /même opérateur/);
  non([5], { e: { ouvertures: [...OUV, { compte: '401000', auxLib: 'Y', debit: 0, credit: M - 34 }, { compte: '401000', auxLib: 'Y', debit: 0, credit: 34 }] } }, /même montant/); // en deux lignes du même tiers
  assert.match(faire([5], { e: { ouvertures: null } }).x[0].raison, /^à-nouveaux non fournis/); oui([5], o({ compte: '401000', auxLib: 'Y', debit: 0, credit: M + 1 }));
});

test('règle hors de la liste, recettes : inchangées', () => {
  for (const [regle, pcg] of [['copro', '614000'], ['loyer', '706300']]) assert.equal(faire([5], { unite: { regle, pcg } }).x[0].raison, BLOCAGE);
});

test('date de la facture : autre exercice, absente, après le prélèvement ou trop vieille = à prouver ; bornes acceptées', () => {
  for (const date of [`${AN - 1}-05-18`, null, `${AN}-05-32`]) non([5], { piece: { date } }, /autre exercice ou sans date/);
  for (const date of [`${AN}-05-29`, `${AN}-04-12`]) non([5], { piece: { date } }, /délai/); for (const date of [`${AN}-05-28`, `${AN}-04-13`]) oui([5], { piece: { date } });
});

test('une seule facture par prélèvement et par mois : deux pièces, absente, clé répétée, deux prélèvements, copie du même mois', () => {
  non([5], { cles: [['f5#1', 'f6#1']], pieces: [P(5), P(6)] }, /une seule facture/); non([5], { cles: [[]] }, /une seule facture/); non([5], { pieces: [] }, /introuvable/); non([5], { pieces: [P(5), P(5)] }, /introuvable ou en double/);
  non([5, 6], { cles: [['f5#1'], ['f5#1']], pieces: [P(5)] }, /même mois/); non([5, 6], { pieces: [P(5), P(6, { date: `${AN}-05-20` })] }, /même mois/); // le mois 6 payé par une copie de la facture de mai
  non([5, 6], { pieces: [P(5, { numero: 'Z 1' }), P(6, { numero: 'z1' })] }, /même numéro/); oui([5, 6], { pieces: [P(5, { numero: 'Z1' }), P(6, { numero: 'Z2' })] });
});

test('pièce qui n\'est pas la facture de cet abonnement : à prouver', () => {
  for (const [piece, re] of [[{ type: 'contrat' }, /pas une facture/], [{ domaine: 'perso' }, /autre entité/], [{ bien: 'b2' }, /autre bien/], [{ bien: null }, /autre bien/], [{ bien_du_dossier: 'b2' }, /autre bien/], [{ devise: 'USD' }, /devise/], [{ devise: null }, /devise/], [{ montant: M + 1 }, /montant/], [{ montant_verifie: false }, /montant/], [{ montant: String(M) }, /montant/],
    [{ theme: 'frais-divers' }, /nature/], [{ theme: null }, /nature/], [{ vendeur: 'Autretel' }, /vendeur/], [{ vendeur: null }, /vendeur/], [{ vendeur: 'Zorgtelecom' }, /vendeur/], [{ periode_du: `${AN - 1}-12-18`, periode_au: `${AN}-05-17` }, /période/], [{ periode_du: `${AN}-05-18`, periode_au: `${AN + 1}-05-17` }, /période/], [{ periode_au: 'x' }, /période/]]) non([5], { piece }, re);
});

test('remarque de lecture : doute, autre année, achat, appareil, frais, avoir, solde antérieur… = à prouver', () => {
  for (const remarque of ['montant à vérifier', `abonnement ${AN - 1}`, 'achat d\'un téléphone', 'appareil', 'frais de mise en service', 'résiliation', 'avoir', 'remboursement', 'solde antérieur', 'impayé', 'report', 'pénalité de retard']) non([5], { piece: { remarque } }, /remarque/);
  oui([5], { piece: { remarque: null } });
});

test('crédit du même montant dans le délai : à prouver ; avant, après le délai ou autre montant sans effet', () => {
  const credit = (date, montant = M) => { const l = L(90, { date, montant }); return { plus: [{ l, u: U(l, { regle: null, type: 'autre', pcg: null, statut: 'a-prouver' }) }] }; };
  non([5], credit(`${AN}-05-28`), /crédit du même montant/); non([5], credit(`${AN}-08-26`), /crédit du même montant/); for (const o of [credit(`${AN}-05-27`), credit(`${AN}-08-27`), credit(`${AN}-06-01`, M + 1)]) oui([5], o);
});

test('charge du même montant déjà dans une écriture reçue : à prouver', () => {
  const o = { source: 'dette', date: `${AN}-12-31`, journal: 'OD', piece: 'x', lib: 'x', statut: 'a-prouver', lignes: [{ compte: '626100', debit: M, credit: 0, statut: 'a-prouver', raison: 'x' }, { compte: '401000', debit: 0, credit: M, statut: 'a-prouver', raison: 'x' }] };
  non([5], { e: { od: [o] } }, /déjà/);
});

test('crédit de l\'opérateur : jamais relié ; liste absente, vide, mal formée ou règle inconnue : rien de relié, jamais une exception', () => {
  const x = faire([5], { ligne: { montant: M } }).x[0]; assert.equal(x.statut, 'a-prouver'); assert.equal(x.credit, M);
  for (const abonnements of [undefined, null, {}, { ...ABOS, regles: [] }, { ...ABOS, regles: null }, { ...ABOS, regles: [{ regle: 'box' }] }, { ...ABOS, regles: [{ regle: 'zzz', vendeur: ['zorgtel'] }] }, { ...ABOS, delai_jours: 'x' }, { ...ABOS, arrets: null }]) assert.equal(faire([5], { cfg: { ...CFG, abonnements } }).x[0].statut, 'a-prouver');
});

test('part d\'une ligne partagée : jamais reliée par une facture d\'abonnement', () => {
  const l = L(5, { montant: -2 * M }), us = [1, 2].map((k) => ({ ...U(l), id: `${cle(l)}#${k}`, montant: -M, date_achat: l.date })), { j } = faire([], { plus: us.map((u) => ({ l, u })), pieces: [P(5)], e: { banque: [l], verdicts: { ok: true, sha: 'x', parLigne: new Map(us.map((u) => V(u, ['f5#1']))) } } });
    const xs = j.ecritures.filter((e) => String(e.source).startsWith(cle(l))).flatMap((e) => e.lignes).filter((y) => y.compte === '626100'); assert.equal(xs.length, 2); for (const x of xs) assert.equal(x.statut, 'a-prouver');
});

test('même entrée dans un autre ordre : même journal ; règles de la configuration connues du classement', () => {
  const { j, e } = faire([3, 4, 5]); assert.deepEqual(journalLmnp({ ...e, banque: [...e.banque].reverse(), classement: [...e.classement].reverse(), pieces: [...e.pieces].reverse(), ouvertures: [...e.ouvertures].reverse() }).ecritures, j.ecritures);
  const connues = new Map(req('../config/classement.json').regles.map((r) => [r.id, r])); for (const r of CFG0.abonnements.regles) assert.match(String(connues.get(r.regle)?.categorie.compte), /^626/, r.regle);
});
