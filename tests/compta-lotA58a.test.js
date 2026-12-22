// Lot A58a (22/12/2026, action 58) : origine lue de chaque crédit de banque (compta/preuves/origine-credits.js), pour ne plus bloquer
// les cessions sur un crédit dont le payeur est imprimé. Libellés, dates et montants inventés (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { originesCredits } from '../compta/preuves/origine-credits.js';
import { cessionsLmnp } from '../compta/preuves/cessions.js';
import { banqueDuJeu } from '../compta/preuves/completude.js';
import { VIREMENT_J } from '../compta/preuves/classement.js';

const req = createRequire(import.meta.url);
const CFG = req('../config/fin-lmnp.json').cessions, REGLES = req('../config/classement.json').regles;
const AN = 2025;
let n = 0;
const lg = (/** @type {string} */ regle, /** @type {string} */ libelle, /** @type {any} */ o = {}) => ({ id: `x${++n}`, compte: 'A', date: `${AN}-05-10`, montant: 12300, libelle, regle, type: 'perso', pcg: null, bien: null, ...o }); // inventé
const FEC = [{ cle: 'f1', journal: 'AN', date: `${AN}-01-01`, compte: '218400', libelle: 'INVENTE', debit: 100, credit: 0 }, { cle: 'f2', journal: 'AN', date: `${AN}-01-01`, compte: '108000', libelle: 'INVENTE', debit: 0, credit: 100 }]; // inventé
const ces = (/** @type {any[]} */ lignes) => cessionsLmnp({ an: AN, banqueComplete: true, fecComplet: true, lignes, fec: FEC, journauxOuverture: ['AN'], actes: [] });
const origine = (/** @type {any} */ l, /** @type {any[]} */ autres = []) => originesCredits([l, ...autres], AN).get(l) || null;

const NOMME = 'payeur-nomme', MOTIF = 'motif-imprime', ACHAT = 'remboursement-achat', CARTE = 'remboursement-carte';
/** par règle : libellés bons et libellés refusés (payeur seulement dans le motif, mot en trop) @type {[string, string, string[], string[]][]} */
const CAS = [
  ['airbnb', NOMME, ['10.05 VIREMENT AIRBNB PAYMENTS LUXEMBOURG SA | ¨ | G-INVENTE', 'VIR RECU 1S | N° ADEME : INV | DE: AIRBNB PAYMENTS LUXEMBOURG S.A. | MOTIF: AIRBNB'], ['VIR RECU 1S | DE: M ACHETEUR | MOTIF: VIREMENT AIRBNB PAYMENTS', '10.05 VIREMENT M ACHETEUR | VIREMENT AIRBNB PAYMENTS']],
  ['booking', NOMME, ['VIR RECU 1S | DE: BOOKING.COM B.V. | MOTIF: NO.INVENTE'], ['VIR RECU 1S | DE: M ACHETEUR | MOTIF: VIREMENT BOOKING.COM', 'VIR RECU 1S | DE: M ACHETEUR | REF: DE: BOOKING.COM B.V.']],
  ['abritel', NOMME, ['VIR RECU 1S | DE: PAYPAL (EUROPE) SARL ET CIE SCA | DE: VRBO HOLDINGS INC | MOTIF: ABRITEL,1,VILLE', 'VIREMENT SEPA RECU 1 | PAYPAL (EUROPE) SARL ET CIE SCA | ABRITEL,1,VILLE | 12'], ['VIR RECU 1S | DE: PAYPAL (EUROPE) SARL ET CIE SCA | MOTIF: STUDIO', 'VIR RECU 1S | DE: M ACHETEUR | MOTIF: PAYPAL (EUROPE) ABRITEL,1,VILLE']],
  ['baltard', NOMME, ['VIREMENT IMMO - BALTARD 10.05.25 | LIBELLE:CRG DU 01/05/2025 | REF.CLIENT:X', 'VIR RECU 1S | DE: IMMO - BALTARD | MOTIF: CRG du 01/05/2025 | REF: CRG-du-01/05/2025'], ['VIREMENT M ACHETEUR 10.05.25 | LIBELLE:CRG DU 01/05/2025 BALTARD', 'VIREMENT M ACHETEUR 10.05.25 | LIBELLE:CRG DU 01/05/2025', 'VIREMENT IMMO - BALTARD 10.05.25 | LIBELLE:SOLDE STUDIO']],
  ['poulet-credit', NOMME, ['VIREMENT CABINET M.POULET 10.05.25 | LIBELLE:ACOMPTE | REF.CLIENT:X', 'VIREMENT CABINET M.POULET 10.05.25 | LIBELLE:REGLEMENT'], ['VIREMENT CABINET M.POULET 10.05.25 | LIBELLE:REGLEMENT APPARTEMENT', 'VIREMENT M ACHETEUR 10.05.25 | LIBELLE:ACOMPTE CABINET M.POULET', 'VIREMENT M ACHETEUR 10.05.25 | LIBELLE:ACOMPTE']],
  ['loyer-fci', NOMME, ['VIR RECU 1S | DE: S.A.R.L. FCI | MOTIF: S.A.R.L. FCI | REF: LYR INVENTE', 'VIREMENT SEPA RECU 1 | S.A.R.L. FCI | BAIL SG LOYER FCI | AGRIFRPP882'], ['VIR RECU 1S | DE: S.A.R.L. FCI | REF: STUDIO MOINS DU LOYER', 'VIR RECU 1S | DE: S.A.R.L. FCI | MOTIF: STUDIO | REF: LYR INVENTE', 'VIR RECU 1S | DE: M ACHETEUR | MOTIF: S.A.R.L. FCI | REF: LYR INVENTE']],
  ['loyer-chelsy', NOMME, ['VIR RECU 1S | DE: CHELSY INVEST | MOTIF: CHELSY INVEST | REF: LYR INVENTE'], ['VIR RECU 1S | DE: CHELSY INVEST | MOTIF: STUDIO | REF: LYR INVENTE', 'VIR RECU 1S | DE: M ACHETEUR | REF: LYR INVENTE']],
  ['sante', NOMME, ['10.05 VIREMENT CPAM 99 | 123', '10.05 VIREMENT AXA FRANCE VIE | FRAIS'], ['VIR RECU 1S | DE: M ACHETEUR | MOTIF: VIREMENT CPAM 99', '10.05 VIREMENT AXA FRANCE IARD']],
  ['ir', NOMME, ['VIR RECU 1S | DE: DGFIP FINANCES PUBLIQUES | MOTIF: AVANCE CREDIMPOT'], ['VIR RECU 1S | DE: M ACHETEUR | MOTIF: DE: DGFIP AVANCE CREDIMPOT']],
  ['eau-arles', NOMME, ['VIR RECU 1S | DE: ACCM EAU | MOTIF: REMBOURSEMENT'], ['VIR RECU 1S | DE: M ACHETEUR | MOTIF: REMBOURSEMENT ACCM EAU PRORATA']],
  ['sncf-rmbt', NOMME, ['10.05 VIREMENT SNCF MOBILITES VOYAGES RMBT | 1'], ['10.05 VIREMENT M ACHETEUR | SNCF MOBILITES RMBT']],
  ['assur-pret-kereis', NOMME, ['10.05 VIREMENT KEREIS FRANCE | 1'], ['10.05 VIREMENT M ACHETEUR | VIREMENT KEREIS FRANCE']],
  ['epargne', NOMME, ['10.05 INTÉRÊTS DAT PROG | ¨', 'VIR RECU 1S | DE: SPS BETTING FRANCE | REF: 1'], ['VIR RECU 1S | DE: M ACHETEUR | MOTIF: INTERETS CL ', 'VIR RECU 1S | DE: M ACHETEUR | MOTIF: SPS BETTING FRANCE']],
  ['frais-banque', NOMME, ['10.05 RISTOURNE COMMISSION', 'REMISE FIDELITE TENUE DE COMPTE 10.05.25'], ['VIR RECU 1S | DE: M ACHETEUR | MOTIF: RISTOURNE COMMISSION', '10.05 VIREMENT FLOA BANK | CARTE INVENTEE']],
  ['pret-mtv', NOMME, ['RBT ECHE 1 A 2 10.05.25'], ['VIR RECU 1S | DE: M ACHETEUR | MOTIF: RBT ECHE 1 A 2']],
  ['amazon', ACHAT, ['AMAZON PAYMENTS 12 PAYLI1/'], ['VIR RECU 1S | DE: SOCIETE INVENTEE | MOTIF: AMAZON 123', 'VIREMENT SEPA RECU 1 | M INVENTE | AMAZON5 ERREUR']],
  ['amazon', CARTE, ['CARTE X1 REMBT 01/05 AMAZON EU SARL'], ['VIR RECU 1S | DE: M ACHETEUR | MOTIF: CARTE X1 REMBT 01/05 AMAZON']],
  ['vie-rembt-carte', ACHAT, ['DELIVEROO'], ['VIR RECU 1S | DE: M ACHETEUR | MOTIF: DELIVEROO']],
  ['vie-rembt-carte', CARTE, ['CARTE X1234 REMBT 01/05 MAGASIN INVENTE | COMMERCE ELECTRONIQUE'], ['VIR RECU 1S | DE: M ACHETEUR | MOTIF: CARTE X1 REMBT']],
  ['transferts-tiers', CARTE, ['CARTE X1 REMBT 01/05 HEBERGEUR INVENTE'], ['CARTE X1 REMBT 01/05 WISE | COMMERCE', 'CARTE X1 REMBT 01/05 ZETTLE_INVENTE', 'VIR RECU 1S | DE: MANGOPAY | MOTIF: VINTED']],
  // société : frais ou rémunération imprimés, payeur = la société ; « I FRAIS » est une mention de frais bancaires, pas un motif
  ['societe', MOTIF, ['VIR RECU 1S | DE: S.A.R.L. FCI | MOTIF: FRAIS KM MAI 25 | REF: FKM0525', 'VIR RECU 1S | DE: ALTEDIS | MOTIF: R MUN RATION G RANCE', 'VIR INST RE 1 | DE: S.A.R.L. FCI | REF: FRAIS AOUT 2025', 'VIR RECU 1S | DE: ALTEDIS | MOTIF: SALAIRE JUIN 2025', 'VIR RECU 1S | DE: ALTEDIS | MOTIF: ESSENCE', '10.05 VIREMENT FRAIS MAI 25 FCI | FRAIS MAI 25'],
    ['VIR RECU 1S | DE: M ACHETEUR | MOTIF: FRAIS KILOMETRIQUE', 'VIR RECU 1S | DE: S.A.R.L. FCI | REF: FRAIS ET STUDIO', 'VIR RECU 1S | DE: ALTEDIS | MOTIF: TRANSPORT ET MEUBLES', 'VIR INST RE 1 | DE: S.A.R.L. FCI | DATE: 21/10/2025 11:27', 'VIREMENT SEPA RECU 1 | ALTEDIS | AGRIFRPP | I FRAIS', 'VIR RECU 1S | DE: ALTEDIS | MOTIF: SOLDE', '10.05 VIREMENT M ACHETEUR | FRAIS MAI 25 FCI']],
];

test('A58a-1 : chaque règle autorisée : payeur reconnu à sa place = origine lue ; dans le texte libre ou avec un mot en trop = sans origine', () => {
  for (const [r, o, bons, refuses] of CAS) {
    for (const t of bons) assert.equal(origine(lg(r, t)), o, `${r} ${t}`);
    for (const t of refuses) { const l = lg(r, t); assert.equal(origine(l), null, `${r} ${t}`); assert.equal(ces([l]).statut, 'a-prouver', t); }
  }
  assert.deepEqual([...new Set(CAS.map(([r, o]) => `${r} ${o}`))].sort(), [...new Set(CFG.origines.regles.map((/** @type {any} */ r) => `${r.regle} ${r.origine}`))].sort(), 'chaque règle de la config a son cas');
});

test('A58a-2 : « aucune cession sur les comptes suivis » seulement si chaque crédit a son origine ; règles hors liste sans origine', () => {
  const ls = CAS.flatMap(([r, , bons]) => bons.map((t) => lg(r, t))), r = ces(ls);
  assert.equal(r.compteurs.non_classes, 0); assert.equal(r.statut, 'aucune-cession');
  for (const m of [/aucune cession sur les comptes suivis/, /sorties sans prix/, /non suivi/, /prêteur/]) assert.match(String(r.conclusion), m);
  assert.equal(ces([...ls, lg('proches', 'REMISE CHEQUE 1')]).conclusion, null);
  for (const [regle, t] of [['epargne-virement', '10.05 VIREMENT INVENTE SA'], ['proches', 'REMISE CHEQUE 123 | DE 1 CHQ'], ['proches', '10.05 VIREMENT VIR INST DE INVENTE'], ['carte-a-piece', 'VIREMENT 1234567'], ['paypal-compte', 'VIR INST RE 1 | DE: PAYPAL | MOTIF: INSTANT TRANSFER'], ['regle-inventee', 'VIR RECU 1S | DE: BOOKING.COM B.V.']]) {
    const l = lg(regle, t); assert.equal(origine(l), null, t);
    const c = ces([l]).credits[0]; assert.deepEqual([c.statut, c.raison, c.origine], ['non-classe', 'credit-non-classe', null], t);
  }
});

test('A58a-3 : libellé avec pied de page de relevé : lu comme dans classement.js', () => {
  assert.equal(origine(lg('sante', '10.05 VIREMENT CPAM 99 | Page 1 / 3 texte')), NOMME);
});

test('A58a-5 : virement entre comptes suivis : débit égal, autre compte, règle interne des deux côtés, délai existant, une seule fois', () => {
  const c = lg('interne', 'VIR RECU 1S | DE: M INVENTE', { type: 'interne', compte: 'B' });
  const d = (/** @type {any} */ o = {}) => lg('interne', 'VIR INVENTE', { type: 'interne', compte: 'A', montant: -12300, date: `${AN}-05-08`, ...o }); // inventé
  assert.equal(origine(c, [d()]), 'entre-comptes-suivis');
  for (const [nom, o] of /** @type {[string, any][]} */ ([['même compte', { compte: 'B' }], ['montant', { montant: -12301 }], ['règle', { regle: 'proches', type: 'piece' }], ['délai', { date: `${AN}-05-${String(10 - VIREMENT_J - 1).padStart(2, '0')}` }]])) assert.equal(origine(c, [d(o)]), null, nom);
  assert.equal(origine(c, [d({ date: `${AN}-05-0${10 - VIREMENT_J}` })]), 'entre-comptes-suivis');
  const c2 = { ...c, id: 'c2' }, r = ces([c, c2, d()]);
  assert.equal(r.compteurs.non_classes, 1); assert.equal(r.credits.find((x) => x.statut === 'non-classe')?.raison, 'compte-origine-non-suivi');
});

test('A58a-5b : miroir : le crédit au plus tôt un jour avant le débit ; ligne annulée jamais miroir ; exercice voisin jamais compté ; paires les plus proches', () => {
  const c = (/** @type {any} */ o = {}) => lg('interne', 'VIR RECU 1S | DE: M INVENTE', { type: 'interne', compte: 'B', ...o }), d = (/** @type {any} */ o = {}) => lg('interne', 'VIR INVENTE', { type: 'interne', compte: 'A', montant: -12300, ...o }); // inventé
  assert.equal(CFG.origines.miroir_avance_j, 1);
  assert.equal(origine(c(), [d({ date: `${AN}-05-11` })]), 'entre-comptes-suivis'); assert.equal(origine(c(), [d({ date: `${AN}-05-12` })]), null);
  assert.equal(origine(c(), [d({ libelle: 'REJET VIR' })]), null); assert.equal(origine(c({ libelle: 'ANNUL. VIR' }), [d()]), null);
  const voisin = c({ date: `${AN + 1}-01-02` }); assert.equal(originesCredits([voisin, d({ date: `${AN}-12-31` })], AN).size, 0);
  // un seul débit, une annulation et un miroir possibles : l'annulation le prend, l'autre crédit reste sans origine
  const a = c({ compte: 'A', libelle: 'ANNUL. VIR INST' }), b = c(), m = originesCredits([b, a, d({ date: `${AN}-05-09` })], AN);
  assert.deepEqual([m.get(a), m.get(b)], ['virement-annule', undefined]);
  // débit lu en premier mais plus loin : il ne vole pas le crédit du débit du même jour
  const c1 = c({ date: `${AN}-05-10` }), c2 = c({ date: `${AN}-05-06` }), p = originesCredits([d({ date: `${AN}-05-07` }), d({ date: `${AN}-05-10` }), c1, c2], AN);
  assert.equal(p.size, 2);
});

test('A58a-6 : virement annulé ou rejeté : libellé et débit égal sorti avant du même compte', () => {
  const c = lg('interne', '10.05 ANNUL. VIR INST VERS X', { type: 'interne' }), d = (/** @type {any} */ o = {}) => lg('interne', 'VIR INST VERS X', { type: 'interne', montant: -12300, date: `${AN}-05-09`, ...o }); // inventé
  assert.equal(origine(c, [d()]), 'virement-annule');
  assert.equal(origine({ ...c, libelle: '10.05 REJET VIRT SEPA X' }, []), null);
  assert.equal(origine(c, [d({ date: `${AN}-05-11` })]), null, 'débit après le crédit');
  assert.equal(origine(c, [d({ compte: 'Z' })]), null, 'annulé sans son débit : jamais un miroir');
});

test('A58a-7 : libellé de notaire ou de vente : toujours bloquant, même avec une origine ou un miroir', () => {
  const c = lg('interne', 'VIR PRIX DE VENTE APPARTEMENT', { type: 'interne', compte: 'B' }), d = lg('interne', 'VIR X', { type: 'interne', montant: -12300 }); // inventé
  for (const ls of [[c, d], [lg('sante', '10.05 VIREMENT CPAM 99 | CESSION')], [lg('airbnb', '10.05 VIREMENT AIRBNB PAYMENTS NOTAIRE')], [lg('sante', '10.05 VIREMENT CPAM 99 | RACHAT MEUBLES')], [lg('sante', '10.05 VIREMENT CPAM 99 | COMPROMIS')], [lg('sante', '10.05 VIREMENT CPAM 99 | ACQUISITION')]]) {
    const r = ces(ls); assert.equal(r.compteurs.non_classes, 1); assert.equal(r.credits[0].motif, 'libelle'); assert.equal(r.statut, 'a-prouver');
  }
});

test('A58a-8 : libellé, date ou montant illisible : sans origine, jamais une exception', () => {
  for (const o of [{ libelle: null }, { libelle: 12 }, { date: null }, { date: '10/05/2025' }, { montant: 1.5 }, { montant: '12300' }]) assert.equal(origine(lg('airbnb', '10.05 VIREMENT AIRBNB PAYMENTS', o)), null, JSON.stringify(o));
  assert.equal(originesCredits([null, 'x', 3], AN).size, 0); assert.equal(originesCredits(null, AN).size, 0);
  assert.ok(ces([lg('airbnb', '10.05 VIREMENT AIRBNB PAYMENTS', { date: null })]).raisons.includes('banque-ligne-non-datee'));
});

test('A58a-9 : config : règles connues de config/classement.json, motifs lisibles, sources écrites, articles du PCG justes', () => {
  const ids = new Set(REGLES.map((/** @type {any} */ r) => r.id)), O = CFG.origines;
  for (const r of O.regles) { assert.ok(ids.has(r.regle), r.regle); assert.ok(!!r.payeur !== !!r.banque && String(r.payeur || r.banque).startsWith('^'), r.regle); assert.ok(r.origine in O.liste, r.origine); }
  assert.ok(ids.has(O.interne)); assert.ok(O.source.length > 40);
  assert.deepEqual([CFG.classement_credit.types, CFG.classement_credit.regles], [[], []], 'aucune autorisation par type');
  assert.doesNotMatch(CFG.regle, /214-19|221-1/); for (const a of ['511-2', '512-1', '212-8']) assert.ok(CFG.regle.includes(a), a);
  assert.match(req('../config/fin-lmnp.json').acquisitions.completude.releves.limite, /opposées/);
});

// ---------- restes de la relecture du lot A23a ----------
test('A58a-10 : banque : ligne datée hors de l\'exercice, compte hors du jeu ou montant non entier refusés même si la somme est juste', () => {
  const jeu = { complet: true, comptes: [{ compte: 'a', banque: 'A', solde_ouverture: 0, solde_31_12: 100 }] }; // inventé
  const l = (/** @type {any} */ o = {}) => ({ compte: 'A', date: `${AN}-02-01`, montant: 100, ...o });
  assert.equal(banqueDuJeu(jeu, [l()], AN), true);
  for (const d of [`${AN + 1}-02-01`, null, 'x']) assert.equal(banqueDuJeu(jeu, [l({ date: d })], AN), false, String(d));
  assert.equal(banqueDuJeu(jeu, [l(), l({ compte: 'Z', montant: 5 })], AN), false);
  assert.equal(banqueDuJeu(jeu, [l({ montant: 50.5 }), l({ montant: 49.5 })], AN), false);
});

test('A58a-11 : jeu « releves » incomplet à soldes justes = banque non complète ; liasse plus récente passée par le recalcul des liens', async () => {
  const { finLmnpBase } = await import('../compta/preuves/fin-lmnp.js');
  const comptes = [{ compte: 'a', banque: 'A', solde_ouverture: 0, solde_31_12: 0 }];
  const f = async (/** @type {any} */ complet) => /** @type {any} */ (await finLmnpBase(/** @type {any} */ ({ fx: { jeuActif: async (/** @type {string} */ r, /** @type {number} */ an) => (r === 'releves' && an === AN ? { cle: 'j', valeur: { complet, comptes } } : null), faitsDuDoc: async () => [] },
    an: AN, fec: FEC, lignes: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], biens: {}, biensLmnp: [], quotePartLmnp: [], declarationsGerants: {} }))).cessions.raisons;
  assert.ok(!(await f(true)).includes('banque-non-complete'));
  for (const c of [false, 'true', undefined, 1]) assert.ok((await f(c)).includes('banque-non-complete'), String(c));
  // l'appel du serveur porte la liste du juge (sans elle, la valeur par défaut [] rendrait « complet » en silence)
  const b = readFileSync(new URL('../api/_compta_base.js', import.meta.url), 'utf8');
  assert.match(b, /plusRecentes = jg \? jg\.plus_recentes \|\| \[\] : \[\]/); assert.match(b, /FL\.finLmnpSur\(\{[^}]*\bplusRecentes\b/);
});
