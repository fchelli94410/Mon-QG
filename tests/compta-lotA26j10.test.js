// Lot A26j-10 (étape 26, 24/12/2026) : les réserves propres d'une règle restent quand la réserve générale des à-nouveaux tombe.
// Écrit avant le code. Cas : docs/lancements/LOT-A26j-10.json. Vendeurs, biens, dates et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { reglesAbonnements } from '../compta/preuves/abonnements.js';

const req = createRequire(import.meta.url), CFG0 = req('../config/journal-entites.json').lmnp, CLASSEMENT = req('../config/classement.json');
const AN = 2031, M = 1234, BLOCAGE = 'dette ou créance des à-nouveaux pas encore soldée', ILLISIBLE = 'réserve de la règle illisible';
const RESERVES = { box: 'abonnement non jugé', copro: 'fonds de travaux à sortir', loyer: 'nature de la location à prouver', diag: 'frais de vente possibles' };
const LISTE = (/** @type {any} */ o) => Object.entries(o).map(([regle, reserve]) => ({ regle, reserve }));
const CFG = { ...CFG0, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'Banque A' } }, intermediaires: {}, abonnements: { ...CFG0.abonnements, regles: [{ regle: 'box', vendeur: ['zorgtel'] }] }, reserves_regles: LISTE(RESERVES) };
const R = (id, compte, sens = 'debit', o = {}) => ({ id, sens, categorie: { type: 'lmnp', compte, bien: 'b1', ...o } });
const CFGC = { prets: [], quotesParts: {}, regles: [R('box', '626100'), R('copro', '614000'), R('diag', '615200'), R('loyer', '706300', 'credit'), R('libre', '635100'), R('achat', '218420'), R('copro2', '614000', 'debit', { bien: 'b2', quotePart: 'b2' })] };
const PCG = Object.fromEntries(CFGC.regles.map((r) => [r.id, r.categorie.compte]));
const BIENS = [{ id: 'b1', nom: 'Bien Un', type: 'bien' }, { id: 'b2', nom: 'Bien Deux', type: 'bien' }];
/** à-nouveaux sans dette ouverte : aucune réserve générale */
const SOLDES = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }], OUVERTS = [SOLDES[0], { compte: '401000', auxLib: 'Cabinet X', debit: 0, credit: 5000 }];
const mm = (n) => String(n).padStart(2, '0'), cle = (l) => `${l.compte}|${l.releve}|${l.rang}`;
/** une ligne de banque du mois m, classée par une règle ; rend sa contrepartie */
function faire(regle, m = 5, o = {}) {
  const l = { compte: 'A', releve: 'r1', rang: m, date: `${AN}-${mm(m)}-28`, montant: regle === 'loyer' ? M : -M, libelle: 'X', ...o.ligne };
  const u = { id: `${cle(l)}#0`, compte: 'A', date: l.date, date_achat: null, montant: l.montant, regle, type: 'lmnp', pcg: PCG[regle], bien: null, statut: 'classee', raison: null, journal_ok: true };
  const p = { cle: 'f#1', domaine: 'lmnp', type: 'facture', theme: 'internet', bien: 'b1', bien_du_dossier: 'b1', vendeur: 'Zorgtel SA', remarque: null, date: `${AN}-${mm(m)}-18`, montant: M, devise: 'EUR', montant_verifie: true, montant_ocr: false, periode_du: null, periode_au: null, numero: `N${m}`, ...o.piece };
  const verdicts = { ok: true, sha: 'x', parLigne: new Map([[u.id, [{ ligne: u.id, verdict: 'reliee', montant_ocr: false, pieces: ['f#1'], biens: ['b1'], ...o.verdict }]]]) };
  const e = { an: AN, banque: [l, ...(o.plus || []).map((x) => x.l)], classement: [u, ...(o.plus || []).map((x) => x.u)], cfgClassement: CFGC, cfg: { ...CFG, ...o.cfg }, ouvertures: SOLDES, biensQuotePart: ['b2', 'Bien Deux'], biensConnus: BIENS, pieces: [p], verdicts, od: [], ...o.e };
  const j = journalLmnp(/** @type {any} */ (e)); assert.equal(j.erreur, undefined);
  return { j, x: j.ecritures.find((y) => y.source === cle(l)).lignes.find((y) => !/^512/.test(y.compte)) };
}
const vu = (...a) => { const { x } = faire(...a); return [x.statut, x.raison ?? null]; }, OUI = ['reliee', null];

test('internet, à-nouveaux soldés : février à novembre reliés ; janvier et décembre à prouver, période à cheval', () => {
  for (const m of [2, 3, 5, 8, 11]) assert.deepEqual(vu('box', m), OUI);
  for (const m of [1, 12]) { const [s, r] = vu('box', m); assert.equal(s, 'a-prouver'); assert.match(r, /^abonnement : .*à cheval/); assert.doesNotMatch(r, /non jugé/); }
});

test('internet, à-nouveaux soldés : toute autre raison propre reste (crédit du même montant, remarque, vendeur)', () => {
  const l = { compte: 'A', releve: 'r1', rang: 90, date: `${AN}-06-02`, montant: M, libelle: 'X' }, plus = [{ l, u: { id: `${cle(l)}#0`, compte: 'A', date: l.date, date_achat: null, montant: M, regle: null, type: 'autre', pcg: null, bien: null, statut: 'a-prouver', raison: null, journal_ok: true } }];
  assert.match(vu('box', 5, { plus })[1], /crédit du même montant/); assert.match(vu('box', 5, { piece: { remarque: 'avoir' } })[1], /remarque/); assert.match(vu('box', 5, { piece: { vendeur: 'Autre' } })[1], /vendeur/);
});

test('internet sans facture ou lue par OCR : raison d\'avant mot pour mot, une seule fois', () => {
  assert.deepEqual(vu('box', 7, { verdict: { verdict: 'sans-piece', pieces: [] } }), ['a-prouver', 'aucune pièce reliée selon le juge des pièces']); assert.deepEqual(vu('box', 7, { verdict: { montant_ocr: true } }), ['a-prouver', 'pièce au montant lu par OCR seulement']);
});

test('abonnement non jugé (biens ou pièces non fournis, liste mal formée, avoir, part de carte) : réserve de secours, jamais prouvé', () => {
  for (const o of [{ e: { biensConnus: null } }, { e: { pieces: null } }, ...[undefined, null, {}, { ...CFG.abonnements, regles: null }, { ...CFG.abonnements, themes: null }].map((abonnements) => ({ cfg: { abonnements } })), { ligne: { montant: M } }]) { const [s, r] = vu('box', 5, o); assert.equal(s, 'a-prouver', JSON.stringify(o)); assert.match(r, /abonnement/, JSON.stringify(o)); }
});

test('loyer de bureau, copropriété, diagnostic, à-nouveaux soldés : à prouver avec leur réserve ; montant et compte inchangés', () => {
  for (const [regle, compte] of [['loyer', '706300'], ['copro', '614000'], ['diag', '615200']]) {
    const { x, j } = faire(regle), sans = faire(regle, 5, { cfg: { reserves_regles: undefined } });
    assert.deepEqual([x.compte, x.debit + x.credit, x.statut, x.raison], [compte, M, 'a-prouver', RESERVES[regle]]); assert.equal(sans.x.statut, 'reliee');
    const soldes = (y) => Object.fromEntries(Object.entries(y.balance).map(([k, b]) => [k, [b.debit, b.credit, b.solde]])); assert.deepEqual(soldes(j), soldes(sans.j)); assert.equal(j.ecritures.length, sans.j.ecritures.length);
  }
});

test('remboursement classé par une règle à réserve : à prouver, même raison', () => { assert.deepEqual(vu('copro', 5, { ligne: { montant: M } }), ['a-prouver', RESERVES.copro]); });

test('réserve générale présente : dite d\'abord, puis la réserve propre ; une facture d\'abonnement en règle lève la générale', () => {
  const o = { e: { ouvertures: OUVERTS } };
  assert.equal(vu('copro', 5, o)[1], `${BLOCAGE} ; ${RESERVES.copro}`); assert.equal(vu('loyer', 5, o)[1], `${BLOCAGE} ; ${RESERVES.loyer}`); assert.deepEqual(vu('box', 5, o), OUI); assert.match(vu('box', 1, o)[1], new RegExp(`^${BLOCAGE} ; abonnement : .*à cheval`));
  assert.match(vu('copro', 5, { e: { ouvertures: null } })[1], /^à-nouveaux non fournis.* ; fonds de travaux à sortir$/); assert.match(vu('box', 5, { e: { ouvertures: null } })[1], /^à-nouveaux non fournis.* ; abonnement non jugé$/);
});

test('autre raison déjà là : gardée mot pour mot, la réserve propre après', () => {
  assert.equal(vu('copro2')[1], 'part privée à retirer au 31/12'); assert.equal(vu('copro2', 5, { cfg: { reserves_regles: LISTE({ copro2: 'fonds à sortir' }) } })[1], 'part privée à retirer au 31/12 ; fonds à sortir');
  assert.equal(vu('copro', 5, { verdict: { montant_ocr: true } })[1], `pièce au montant lu par OCR seulement ; ${RESERVES.copro}`);
});

test('règle sans réserve, achat immobilisé : inchangés, reliés', () => { assert.deepEqual(vu('libre'), OUI); assert.deepEqual(vu('achat'), OUI); });

test('liste des réserves mal formée, texte vide ou illisible : à prouver, jamais une erreur', () => {
  const bon = { regle: 'copro', reserve: 'fonds' };
  for (const reserves_regles of [null, {}, { copro: 'fonds' }, 'x', 3, [null], ['x'], [{ reserve: 'sans règle' }], [{ regle: 'copro' }], [{ ...bon, reserve: '  ' }], [{ ...bon, reserve: ['x'] }], [bon, bon]]) assert.deepEqual(vu('copro', 5, { cfg: { reserves_regles } }), ['a-prouver', ILLISIBLE], JSON.stringify(reserves_regles));
  for (const reserves_regles of [undefined, [], [{ ...bon, regle: 'autre' }]]) assert.deepEqual(vu('copro', 5, { cfg: { reserves_regles } }), OUI);
});

test('configuration : chaque règle de charge ou de produit a sa réserve ou son exception motivée, jamais les deux ; chaque règle citée existe', () => {
  const texte = (/** @type {any} */ t) => typeof t === 'string' && t.trim().length >= 15, avec = Object.fromEntries(CFG0.reserves_regles.map((r) => [r.regle, r.reserve])), sans = Object.fromEntries(CFG0.regles_sans_reserve.map((r) => [r.regle, r.motif])), ids = CLASSEMENT.regles.map((r) => r.id);
  const lmnp = CLASSEMENT.regles.filter((r) => r.categorie && r.categorie.type === 'lmnp' && /^[67]/.test(String(r.categorie.compte))).map((r) => r.id); assert.ok(lmnp.length > 10);
  assert.equal(Object.keys(avec).length + Object.keys(sans).length, CFG0.reserves_regles.length + CFG0.regles_sans_reserve.length, 'règle en double');
  assert.deepEqual(lmnp.filter((id) => Object.hasOwn(avec, id) === Object.hasOwn(sans, id)), [], 'règle sans réserve ni exception, ou dans les deux listes');
  for (const l of [avec, sans]) for (const [id, t] of Object.entries(l)) { assert.ok(ids.includes(id), id); assert.ok(texte(t), id); }
  for (const id of reglesAbonnements(CFG0.abonnements)) assert.match(avec[id], /abonnement non jugé/);
  for (const r of CLASSEMENT.regles.filter((x) => lmnp.includes(x.id))) { if (/^706/.test(r.categorie.compte)) assert.match(avec[r.id], /meublée ou nue/, r.id); if (/^614/.test(r.categorie.compte)) assert.match(avec[r.id], /fonds de travaux/, r.id); if (/^635/.test(r.categorie.compte)) assert.match(avec[r.id], /année de l'avis/, r.id); }
});
