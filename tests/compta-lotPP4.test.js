// Lot PP4 (24/12/2026, étape 77) : crédits de banque expliqués par un retrait du compte PayPal de l'exploitant, 471 → 108.
// Un essai au moins par cas de docs/lancements/LOT-PP4.json. Comptes, dates et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { CONFIG_PAYPAL_LIEN, creditsPaypal } from '../compta/preuves/paypal-lien.js';
import { VERSION_PAYPAL_BANQUE } from '../compta/faits/paypal-banque.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { AN as OUV, CFG, CFGC as CFGC0, L, LCL, T, banque, pret, solde } from './aide-journal-prets.js';

const req = createRequire(import.meta.url), AN = 2031, REGLE = CONFIG_PAYPAL_LIEN.regle_credit;
const plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const RET = (fait, date, montant, x = {}) => ({ fait, date, sens: 'vers-banque', montant: -montant, achat: null, raison: null, ...x });
const PAYE = (fait, date, montant, x = {}) => ({ fait, date, sens: 'depuis-banque', montant, achat: null, raison: null, ...x });
const JEU = (mouvements, x = {}) => ({ cle: 'jPB', valeur: { version_code: VERSION_PAYPAL_BANQUE, mouvements, a_prouver: mouvements.filter((m) => m && m.raison).map((m) => ({ fait: m.fait, raison: m.raison })), complet: true, ...x } });
const U = (id, date, montant, x = {}) => ({ id, date, montant, regle: REGLE, type: 'piece', statut: 'piece-attendue', verdict: 'a-prouver', pieces: [], ...x });
const lies = (jeu, classement, an = AN) => [...creditsPaypal({ an, jeu, classement }).keys()].sort();
const R1 = RET('f1', '2031-04-10', 5000), C1 = U('A|r1|1#0', '2031-04-11', 5000); // inventé
const BIENS = [{ id: 'b1', nom: 'Bien Un (studio)', nomCourt: 'Bien Un', type: 'bien' }, { id: 'commun', nom: 'Commun', type: 'commun' }];
/** journal entier : lignes [règle, date, montant, champs de l'unité] ; règles PayPal ajoutées à celles des essais des prêts */
const CFGC = { ...CFGC0, regles: [...CFGC0.regles, { id: REGLE, sens: 'credit', categorie: { type: 'piece', raison: 'virement du compte PayPal' } }, { id: 'paypal-prlv', sens: 'debit', categorie: { type: 'piece', raison: 'paiement PayPal' } }] };
const JX = (lignes, paypalBanque, o = {}) => {
  const ls = lignes.map(([, d, m], i) => L(i + 1, d, m)), regle = (id) => CFGC.regles.find((r) => r.id === id).categorie;
  const classement = ls.map((l, i) => { const [id, , , x = {}] = lignes[i], k = regle(id), piece = k.type === 'piece'; return { id: `A|r1|${l.rang}#0`, compte: 'A', date: l.date, date_achat: null, montant: l.montant, regle: id, type: k.type, pcg: k.compte ?? null, bien: k.bien ?? null, statut: piece ? 'piece-attendue' : 'classee', raison: piece ? k.raison : null, journal_ok: true, verdict: piece ? 'a-prouver' : null, pieces: piece ? [] : null, ...x }; });
  const j = journalLmnp({ an: AN, banque: ls, classement, cfgClassement: CFGC, cfg: CFG, ouvertures: OUV, biensQuotePart: [], tableaux: [], lus: {}, paypalBanque, ...o }); assert.equal(j.erreur, undefined); return j;
};
const contre = (j, n) => { const l = banque(j, n); return [l.compte, l.statut, l.raison]; };

test('un crédit et un retrait du même montant, de 0 à 5 jours : relié ; avant, après ou à un centime : non', () => {
  assert.deepEqual(lies(JEU([R1]), [C1]), [C1.id]);
  for (const [n, oui] of [[-1, false], [0, true], [5, true], [6, false]]) assert.equal(lies(JEU([R1]), [{ ...C1, date: plus(R1.date, n) }]).length, oui ? 1 : 0, String(n));
  for (const m of [4999, 5001, -5000]) assert.deepEqual(lies(JEU([R1]), [{ ...C1, montant: m }]), []); // inventé
});

test('journal : le crédit relié passe du 471 au 108, prouvé ; seuls ces deux soldes bougent, aucun compte de résultat', () => {
  const l = [['charge', '2031-02-01', -700], [REGLE, C1.date, 5000], ['paypal-prlv', '2031-05-02', -300]], a = JX(l, null), b = JX(l, JEU([R1])); // inventé
  assert.deepEqual(contre(a, 2), [CFG.attente, 'a-prouver', 'virement du compte PayPal']); assert.deepEqual(contre(b, 2), [CFG.exploitant, 'reliee', null]);
  const bouge = [...new Set([...Object.keys(a.balance), ...Object.keys(b.balance)])].filter((c) => solde(a, c) !== solde(b, c)).sort(); assert.deepEqual(bouge, [CFG.exploitant, CFG.attente].sort());
  assert.equal(solde(b, CFG.attente) - solde(a, CFG.attente), 5000); assert.equal(solde(b, CFG.exploitant) - solde(a, CFG.exploitant), -5000); assert.equal(b.controles.equilibre, true); // inventé
  assert.deepEqual(contre(b, 3), contre(a, 3));
});

test('écriture du crédit relié : son libellé porte l\'opération PayPal en face', () => {
  assert.deepEqual([...creditsPaypal({ an: AN, jeu: JEU([R1]), classement: [C1] })], [[C1.id, 'f1']]);
  const texte = (j) => JSON.stringify(j.ecritures.filter((e) => e.source === 'A|r1|1')); assert.match(texte(JX([[REGLE, C1.date, 5000]], JEU([R1]))), /Virement du compte PayPal, opération f1"/); assert.doesNotMatch(texte(JX([[REGLE, C1.date, 5000]], null)), /opération/); // inventé
});

test('doute du juge des pièces (annulation, pièce candidate, verdict absent) : jamais relié', () => {
  for (const x of [{ verdict: 'annule' }, { pieces: ['p1'] }, { verdict: null, pieces: null }, { pieces: null }]) { assert.deepEqual(lies(JEU([R1]), [{ ...C1, ...x }]), []); assert.deepEqual(contre(JX([[REGLE, C1.date, 5000, x]], JEU([R1])), 1), [CFG.attente, 'a-prouver', 'virement du compte PayPal']); } // inventé
});

test('retrait « à prouver », par sa raison ou par la liste du jeu : pas relié, raison d\'aujourd\'hui', () => {
  const doute = JEU([{ ...R1, raison: 'état du virement non reconnu' }]); assert.deepEqual(lies(doute, [C1]), []); assert.deepEqual(lies(JEU([R1], { a_prouver: [{ fait: 'f1', raison: 'x' }] }), [C1]), []);
  assert.deepEqual(contre(JX([[REGLE, C1.date, 5000]], doute), 1), [CFG.attente, 'a-prouver', 'virement du compte PayPal']); // inventé
});

test('jumeaux : deux crédits, deux retraits ou les deux : rien n\'est relié, quel que soit le statut du jumeau', () => {
  const C2 = U('A|r1|2#0', '2031-04-12', 5000), R2 = RET('f2', '2031-04-09', 5000); // inventé
  for (const x of [{}, { statut: 'piece-reliee' }, { statut: 'annulee' }, { statut: 'a-prouver', raison: 'illisible' }, { id: C1.id }, { id: 'A|r1|2#1' }]) assert.deepEqual(lies(JEU([R1]), [C1, { ...C2, ...x }]), []);
  assert.deepEqual(lies(JEU([R1, R2]), [C1]), []); assert.deepEqual(lies(JEU([R1, { ...R2, raison: 'x' }]), [C1]), []); assert.deepEqual(lies(JEU([R1, R2]), [C1, C2]), []);
  // jumeau qu'aucune règle n'a reconnu : compté aussi
  for (const regle of [null, undefined]) assert.deepEqual(lies(JEU([R1]), [C1, { ...C2, regle, statut: 'a-prouver', verdict: null }]), []);
  // un jumeau hors délai ne gêne pas
  assert.deepEqual(lies(JEU([R1, RET('f3', '2031-08-01', 5000)]), [C1]), [C1.id]); // inventé
  // au journal, une ligne en double au classement garde sa raison et bloque l'autre
  const j = JX([[REGLE, C1.date, 5000], [REGLE, C2.date, 5000, { journal_ok: false }]], JEU([R1])); assert.equal(contre(j, 1)[0], CFG.attente); assert.match(contre(j, 2)[2], /classement différent/); // inventé
});

test('ligne de la règle au montant ou à la date illisible : rien n\'est relié', () => {
  for (const x of [{ montant: null }, { montant: 1.5 }, { date: 'avril' }, { id: null }]) assert.deepEqual(lies(JEU([R1]), [C1, U('A|r1|9#0', '2031-07-01', 100, x)]), []); // inventé
});

test('part d\'une ligne détaillée : jamais reliée', () => {
  assert.deepEqual(lies(JEU([R1]), [C1, U('A|r1|1#1', C1.date, 700, { regle: 'autre' })]), []); // inventé
  assert.deepEqual(lies(JEU([R1]), [{ ...C1, id: 'A|r1|1#1' }]), []); // une seule part
  assert.deepEqual(lies(JEU([R1]), [C1, U('A|r1|11#0', C1.date, 700, { regle: 'autre' })]), [C1.id]); // inventé
});

test('débits PayPal et achats du jeu : jamais touchés', () => {
  const j = JEU([PAYE('f5', '2031-05-01', 300), R1]), l = [['paypal-prlv', '2031-05-02', -300], ['paypal-prlv', C1.date, -5000]]; // inventé
  assert.deepEqual([contre(JX(l, j), 1), contre(JX(l, j), 2)], [contre(JX(l, null), 1), contre(JX(l, null), 2)]);
  assert.deepEqual(lies(JEU([PAYE('f6', '2031-04-10', -5000), PAYE('f7', '2031-04-10', 5000)]), [C1]), []); // inventé
});

test('versement d\'une plateforme payé par la société PayPal : autre règle, jamais relié ni compté comme jumeau', () => {
  const p = U('A|r1|7#0', C1.date, 5000, { regle: 'abritel', type: 'intermediaire', statut: 'classee' }); // inventé
  assert.deepEqual(lies(JEU([R1]), [p]), []); assert.deepEqual(lies(JEU([R1]), [p, C1]), [C1.id]);
  const vraies = req('../config/classement.json').regles.find((r) => r.id === REGLE); assert.equal(vraies.sens, 'credit'); assert.equal(vraies.categorie.type, 'piece');
});

test('versement d\'une plateforme reçu sur PayPal puis retrait vers la banque : 467 soldé une fois, retrait au 108, aucun loyer de plus', () => {
  const lg = (compte, debit, credit) => ({ compte, debit, credit, statut: 'reliee', raison: null }), od = (source, ...lignes) => ({ journal: 'OD', date: '2031-04-08', piece: source, source, lib: 'x', statut: 'reliee', lignes });
  const odPlateformes = [od('plateforme|1', lg('467030', 5000, 0), lg('706100', 0, 5000)), od('plateforme-paypal|1', lg(CFG.exploitant, 5000, 0), lg('467030', 0, 5000))]; // inventé
  const j = JX([[REGLE, C1.date, 5000]], JEU([R1]), { odPlateformes }); assert.deepEqual(j.refusees || [], []); // inventé
  assert.deepEqual([solde(j, '467030'), solde(j, '706100'), solde(j, CFG.attente), solde(j, CFG.exploitant)], [0, -5000, 0, 0]); // inventé
});

test('crédit déjà relié à une pièce, annulé, perso ou hors location : inchangé même avec un retrait en face', () => {
  for (const x of [{ statut: 'piece-reliee' }, { statut: 'annulee' }, { statut: 'perso' }, { statut: 'hors-lmnp' }, { statut: 'a-prouver', raison: 'autre' }]) { const l = [[REGLE, C1.date, 5000, x]]; assert.deepEqual(contre(JX(l, JEU([R1])), 1), contre(JX(l, null), 1)); } // inventé
});

test('relevé en doute (raison sans fait) : rien n\'est relié ; un achat à prouver seul ne gêne pas les retraits', () => {
  assert.deepEqual(lies(JEU([R1], { a_prouver: [{ fait: null, raison: 'relevé tiré avant la fin de l\'exercice' }] }), [C1]), []);
  assert.deepEqual(lies(JEU([R1, PAYE('f8', '2031-06-01', 90, { raison: 'achat payé par ce virement non trouvé' })], { complet: false }), [C1]), [C1.id]);
});

test('jeu absent, d\'une autre version, d\'un autre exercice ou de forme inattendue : journal identique', () => {
  const l = [['charge', '2031-02-01', -700], [REGLE, C1.date, 5000]], avant = JX(l, undefined); // inventé
  const faux = [null, {}, { valeur: 3 }, JEU([R1], { version_code: 'autre' }), JEU([R1], { mouvements: null }), JEU([R1], { a_prouver: null }), JEU([R1, null]), JEU([R1, R1]), JEU([R1, PAYE(R1.fait, '2031-07-01', 60)]), JEU([R1, { ...R1, montant: -1 }]), JEU([{ ...R1, montant: -1.5 }]), JEU([{ ...R1, date: '?' }]), JEU([R1, RET('f9', '2030-12-31', 10)])]; // inventé
  for (const j of faux) { assert.deepEqual(lies(j, [C1]), []); assert.deepEqual(JX(l, j), avant); }
  assert.deepEqual(JX([l[0]], JEU([R1])), JX([l[0]], null)); assert.deepEqual(lies(JEU([R1]), null), []);
});

test('crédit de début janvier dont le retrait date de l\'exercice d\'avant : pas relié', () => { assert.deepEqual(lies(JEU([]), [U('A|r1|3#0', '2031-01-02', 5000)]), []); }); // inventé

test('échéance de prêt du même montant : le crédit relié n\'est plus un doute, les montants ne changent pas', () => {
  const l = [['p1', '2031-04-05', -1100], [REGLE, '2031-04-11', 1100]], o = { tableaux: [T('p1')], lus: { p1: { texte: LCL(100000, [['2031-04-05', 1000, 100], ['2032-04-05', 1000, 99]]), fichier: 'p1.pdf' } } }; // inventé
  const a = JX(l, null, o), b = JX(l, JEU([RET('f1', '2031-04-10', 1100)]), o); // inventé
  assert.deepEqual([pret(a).echeances_peut_etre_rendues, pret(b).echeances_peut_etre_rendues], [1, 0]); for (const c of Object.keys({ ...a.balance, ...b.balance })) if (![CFG.attente, CFG.exploitant].includes(c)) assert.equal(solde(a, c), solde(b, c), c);
  assert.ok(solde(a, '164900') !== solde(JX([l[1]], null), '164900')); // l'échéance est bien écrite
});

test('dépense du même montant qui cherche un remboursement : sa réserve ne change pas', () => {
  const piece = { cle: 'p#1', domaine: 'lmnp', type: 'facture', theme: 'menage', bien: 'b1', bien_du_dossier: 'b1', vendeur: 'Vendeur Zorglub', remarque: 'lessive', date: '2031-04-02', montant: 5000, devise: 'EUR', montant_verifie: true, montant_ocr: false, periode_du: null, periode_au: null }; // inventé
  const verdicts = { ok: true, sha: 'x', parLigne: new Map([['A|r1|1#0', [{ ligne: 'A|r1|1#0', verdict: 'reliee', montant_ocr: false, pieces: ['p#1'], biens: [] }]]]) }, o = { pieces: [piece], biensConnus: BIENS, verdicts };
  const achat = ['paypal-prlv', '2031-04-03', -5000, { statut: 'piece-reliee', raison: null, verdict: 'reliee', pieces: ['p#1'] }], l = [achat, [REGLE, C1.date, 5000]], b = JX(l, JEU([R1]), o); // inventé
  assert.deepEqual(contre(b, 2).slice(0, 2), [CFG.exploitant, 'reliee']); assert.match(contre(b, 1)[2], /remboursement possible/); assert.deepEqual(contre(b, 1), contre(JX(l, null, o), 1)); assert.doesNotMatch(contre(JX([achat], null, o), 1)[2], /remboursement possible/);
});

test('écran des dépenses sans justificatif : mêmes dépenses examinées, un débit PayPal y est proposé', () => {
  const reel = req('../config/journal-entites.json').lmnp, o = { cfg: { ...CFG, sans_justificatif: reel.sans_justificatif }, pieces: [], biensConnus: BIENS, od: [], verdicts: { ok: true, sha: 'x', parLigne: new Map([1, 2, 3].map((n) => [`A|r1|${n}#0`, [{ ligne: `A|r1|${n}#0`, verdict: 'a-prouver', raison: 'aucune pièce', pieces: [] }]])) }, libelles: { 'A|r1|1#0': 'x', 'A|r1|2#0': 'y', 'A|r1|3#0': 'z' } };
  const l = [[REGLE, C1.date, 5000], ['paypal-prlv', '2031-05-02', -300], ['paypal-prlv', '2031-04-02', -5000]], a = JX(l, null, o), b = JX(l, JEU([R1]), o); // inventé
  assert.equal(contre(b, 1)[0], CFG.exploitant); assert.deepEqual(b.sans_justificatif.examinees.map((x) => [x.ligne, x.code]).sort(), [['A|r1|2#0', null], ['A|r1|3#0', 'remboursement-possible']]);
  for (const k of ['comptees', 'total', 'non_comptees', 'refusees', 'examinees']) assert.deepEqual(b.sans_justificatif[k], a.sans_justificatif[k], k);
});

test('autre exercice, ordre changé : même résultat ; règle et délai viennent de la configuration', () => {
  const R2 = RET('f2', '2031-09-10', 800), C2 = U('A|r1|2#0', '2031-09-10', 800); // inventé
  assert.deepEqual(lies(JEU([R2, R1]), [C2, C1]), lies(JEU([R1, R2]), [C1, C2])); assert.equal(lies(JEU([R1, R2]), [C1, C2]).length, 2);
  const an = (x) => JSON.parse(JSON.stringify(x).replaceAll('2031-', '2040-')); assert.deepEqual(lies(an(JEU([R1])), an([C1]), 2040), [C1.id]);
  assert.deepEqual([...creditsPaypal({ an: AN, jeu: JEU([R1]), classement: [{ ...C1, regle: 'autre', date: plus(R1.date, 9) }] }, { regle_credit: 'autre', delai_jours: 9 }).keys()], [C1.id]);
});
