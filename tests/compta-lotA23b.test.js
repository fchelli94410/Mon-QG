// Lot A23b (action 23) : paiement de chaque achat jugé à part (compta/preuves/acquisitions-paiement.js). Un test par cas de la fiche
// docs/lancements/LOT-A23b.json. Données inventées (tests/aide-acquisitions.js) : aucun montant, nom ni compte réel (dépôt public).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { acquisitionsLmnp, controlerAcquisitions } from '../compta/preuves/acquisitions.js';
import { paiementAchat } from '../compta/preuves/acquisitions-paiement.js';
import { SUIVI, b2, c2, fec, par, lignes, pieces, liens, f9, p9, L9, gf, unG, forcer } from './aide-acquisitions.js';

const CFG = JSON.parse(readFileSync(new URL('../config/fin-lmnp.json', import.meta.url), 'utf8')).acquisitions, PP = CFG.paiement_prouve;
const L1 = lignes[0], P1 = pieces[0];
const calc = (/** @type {any} */ o = {}) => acquisitionsLmnp({ ...b2, ...o });
const verdict = (/** @type {any} */ o, cle = 'f1') => par(calc(o), cle).verdict_paiement;
/** le paiement est à prouver pour cette raison, qui est aussi une raison de l'achat ; le contrôle est conforme */
const bloque = (/** @type {any} */ o, /** @type {string} */ raison, /** @type {string} */ msg = raison) => {
  const r = calc(o), a = par(r, 'f1');
  assert.equal(a.verdict_paiement.statut, 'a-prouver', msg); assert.equal(a.statut, 'a-prouver', msg);
  assert.ok(a.verdict_paiement.raisons.includes(raison), `${msg} : ${a.verdict_paiement.raisons}`); assert.ok(a.raisons.includes(raison), msg);
  assert.deepEqual(a.verdict_paiement.reserves, []); assert.ok(a.verdict_paiement.familles.includes(PP.familles[raison]), msg);
};
const enBanque = (/** @type {any} */ o, /** @type {string} */ msg = '') => { const v = verdict(o); assert.equal(v.statut, 'prouve-banque', `${msg} : ${v.raisons}`); assert.deepEqual(v.raisons, []); return v; };
const codes = (/** @type {any} */ v) => v.reserves.map((/** @type {any} */ x) => x.code);
/** une ligne de banque en plus */
const avec = (/** @type {any} */ x) => ({ lignes: [L1, { id: 'LR', type: 'piece', pcg: null, bien: null, compte: SUIVI, date: '2025-05-20', libelle: 'VIR INCONNU', ...x }] });

test('A23b : paiement exact, ligne de banque sans bien : prouvé en banque avec réserve, l\'achat garde ses raisons', () => {
  assert.deepEqual(codes(enBanque({})), ['apres-le-31-12-non-prouve']);
  const o = { lignes: [{ ...L1, bien: null }] }, a = par(calc(o), 'f1');
  assert.deepEqual(codes(enBanque(o)), ['bien-non-ecrit-en-banque', 'apres-le-31-12-non-prouve']);
  assert.equal(a.statut, 'a-prouver'); assert.ok(a.raisons.includes('paiement-autre-bien'));
});

test('A23b : autre bien, bien non reconnu, ou bien inconnu des deux côtés : à prouver', () => {
  bloque({ lignes: [{ ...L1, bien: 'bx' }] }, 'paiement-autre-bien');
  bloque({ lignes: [{ ...L1, bien: 'Nullepart' }] }, 'paiement-autre-bien', 'bien non reconnu');
  const moitie = { ...L1, montant: L1.montant / 2 }; // inventé : une ligne sans bien ne couvre pas l'autre, d'un autre bien
  bloque({ lignes: [{ ...moitie, bien: null }, { ...moitie, id: 'L2', bien: 'bx' }], liens: [{ piece: 'p1', lignes: ['L1', 'L2'] }] }, 'paiement-autre-bien', 'une ligne sans bien, une d\'un autre bien');
  bloque({ lignes: [{ ...L1, bien: null }], pieces: [{ ...P1, bien: null }] }, 'paiement-autre-bien', 'inconnu des deux côtés');
});

test('A23b : montant voisin jamais rapproché ; achat sans facture ou sans lien', () => {
  bloque({ lignes: [{ ...L1, montant: L1.montant + 18 }] }, 'paiement-different'); // inventé : dix-huit centimes
  bloque({ liens: [] }, 'paiement-absent'); bloque({ pieces: [] }, 'facture-absente');
});

test('A23b : crédit au montant exact (banque, gérant, FEC), de sept jours avant la facture à soixante jours après le 31/12', () => {
  const m = P1.montant;
  bloque(avec({ montant: m }), 'remboursement-lie', 'banque');
  bloque(avec({ montant: m, bien: 'bx', pcg: '706000', libelle: 'LOYER' }), 'remboursement-lie', 'même rangé en loyer d\'un autre bien');
  bloque(avec({ montant: m, date: null }), 'remboursement-lie', 'non daté');
  bloque(avec({ montant: m, date: '2025-02-26' }), 'remboursement-lie', 'sept jours avant');
  enBanque(avec({ montant: m, date: '2025-02-25' }), 'huit jours avant');
  bloque(avec({ montant: m, date: '2026-03-01' }), 'remboursement-lie', 'soixante jours après');
  enBanque(avec({ montant: m, date: '2026-03-02' }), 'soixante et un jours après');
  bloque({ lignesGerant: [{ ...gf('k7', m), sens: 'credit', bien: 'bx' }] }, 'remboursement-lie', 'gérant');
  bloque({ lignesGerant: [gf('k7', -m)] }, 'remboursement-lie', 'gérant négatif');
  enBanque({ lignesGerant: [gf('k7', m)] }, 'dépense du gérant : pas un remboursement');
  for (const compte of ['218420', '615200']) bloque({ fec: [...fec, { cle: 'fx', journal: 'OD', ecriture: 'ex', date: '2025-09-01', compte, libelle: 'REGUL', debit: 0, credit: m }] }, 'remboursement-lie', `FEC ${compte}`);
  enBanque({ fec: [...fec, { cle: 'fx', journal: 'OD', ecriture: 'ex', date: '2025-09-01', compte: '512000', libelle: 'REGUL', debit: 0, credit: m }] }, 'autre compte');
});

test('A23b : nom complet du vendeur, dirigeant entre parenthèses, mot du vendeur, une seule ligne de paiement, rejet du virement', () => {
  bloque(avec({ montant: 999999, libelle: 'VIR ZORGLUB RENO' }), 'remboursement-lie', 'nom complet, montant plus grand'); // inventé
  const dir = { pieces: [{ ...P1, vendeur: 'ZORGLUB RENO SASU (Blaise KWARTZ)' }] };
  bloque({ ...dir, ...avec({ montant: 999999, libelle: 'VIR KWARTZ BLAISE' }) }, 'remboursement-lie', 'dirigeant'); // inventé
  bloque(avec({ montant: 500, libelle: 'VIR ZORGLUB' }), 'remboursement-lie', 'mot du vendeur'); // inventé
  bloque(avec({ montant: null, libelle: 'VIR ZORGLUB' }), 'remboursement-lie', 'mot du vendeur, montant illisible');
  const deux = [{ ...L1, montant: -100000 }, { ...L1, id: 'L2', montant: -23456 }], lien = [{ piece: 'p1', lignes: ['L1', 'L2'] }]; // inventé
  enBanque({ lignes: deux, liens: lien }, 'payé en deux fois');
  bloque({ lignes: [...deux, { ...L1, id: 'LR', type: 'piece', montant: 23456, date: '2025-05-02', libelle: 'VIR INCONNU' }], liens: lien }, 'remboursement-lie', 'une seule des deux lignes'); // inventé
  bloque(avec({ montant: -L1.montant, libelle: 'REJET VIREMENT', date: '2025-04-11' }), 'remboursement-lie', 'rejet');
});

test('A23b : mot du vendeur dans un crédit plus grand que l\'achat : listé à part, ne lie pas', () => {
  const v = enBanque(avec({ montant: P1.montant + 1, libelle: 'VIR ZORGLUBERIE' }));
  assert.deepEqual(v.reserves.find((/** @type {any} */ x) => x.code === 'credit-superieur-mot-du-vendeur').lignes, ['LR']);
});

test('A23b : crédits sans lien : comptés en réserve, jamais une raison du paiement ; montant illisible compté à part', () => {
  const x = { type: 'piece', bien: null, compte: SUIVI, date: '2025-06-01', libelle: 'REMISE CHEQUE' };
  const o = { lignes: [L1, { ...x, id: 'a', montant: 1000 }, { ...x, id: 'b', montant: P1.montant - 1 }, { ...x, id: 'c', montant: P1.montant + 1 }, // inventé
    { ...x, id: 'd', montant: 700, date: '2025-04-08' }, { ...x, id: 'e', montant: 700, type: 'interne' }, { ...x, id: 'f', montant: null }] }; // inventé : avant le débit, justifié, illisible
  const v = enBanque(o);
  assert.deepEqual(v.reserves[0], { code: 'credits-non-justifies', nombre: 2, total: 1000 + P1.montant - 1 });
  assert.deepEqual(v.reserves[1], { code: 'credits-montant-illisible', nombre: 1 });
  assert.ok(par(calc(o), 'f1').raisons.includes('remboursement-possible'), 'reste une raison de l\'achat');
});

test('A23b : relevés prouvés complets jusqu\'au 31/12 exigés, la suite dite en réserve ; comptes rendus (lot A23c : date globale, bloquante)', () => {
  enBanque({ relevesCompletsJusquau: '2025-12-31' });
  for (const d of ['2025-12-30', null, 'illisible']) bloque({ relevesCompletsJusquau: d }, 'releves-incomplets', String(d));
  bloque({ comptesRendusCompletsJusquau: null }, 'comptes-rendus-incomplets', 'lot A23c : comptes rendus de tous les gérants exigés, plus une réserve');
  assert.deepEqual(codes(enBanque({ comptesRendusCompletsJusquau: undefined, sansGerant: true })), ['apres-le-31-12-non-prouve']);
});

test('A23b : payé par un gérant : total séparé, réserve, comptes rendus de ce gérant exigés', () => {
  const r = acquisitionsLmnp(unG), v = par(r, 'f1').verdict_paiement;
  assert.equal(v.statut, 'prouve-gerant', v.raisons.join()); assert.deepEqual(codes(v), ['avance-ou-retenue-non-tranchee', 'apres-le-31-12-non-prouve']);
  assert.deepEqual([r.paiements.prouve_gerant, r.paiements.prouve_banque], [{ nombre: 1, total: P1.montant }, { nombre: 0, total: 0 }]);
  const w = par(acquisitionsLmnp({ ...unG, comptesRendusCompletsJusquau: null }), 'f1');
  assert.ok(w.verdict_paiement.raisons.includes('comptes-rendus-incomplets') && w.statut === 'a-prouver');
  assert.ok(par(acquisitionsLmnp({ ...unG, lignesGerant: [{ ...gf('k1', P1.montant), controlee: false }] }), 'f1').verdict_paiement.raisons.includes('paiement-gerant-non-controle'));
});

test('A23b (lot A23c) : comptes rendus jugés sur la date GLOBALE, jamais par gérant payeur ni par bien', () => {
  const o = { net: (/** @type {any} */ x) => String(x ?? ''), dateOk: (/** @type {any} */ d) => /^\d{4}-\d\d-\d\d$/.test(d), ecartJ: () => 0, commence: () => false, montantLu: (/** @type {any} */ x) => x, motsVendeur: () => [], vendeurColleDans: () => false, motsDoublePassage: () => [], bienPiece: () => 'by' };
  const c = { an: 2025, cfg: CFG, F: { exercice: [] }, B: { idDe: (/** @type {any} */ x) => x, developpe: String }, BANQUES: new Set([SUIVI]), pieceDe: new Map([['p1', P1]]), ligneDe: new Map([['L1', L1]]), lignes: [L1], lignesGerant: [], pieces: [], illisible: false,
    relevesJusquau: '2025-12-31', crJusquau: null, o };
  const a = (/** @type {any} */ x) => ({ source: 'fec', montant: P1.montant, terrain: false, piece: 'p1', bien: 'by', raisons: [], fenetre: { debut: null, fin: null, raison: null }, ...x });
  const parG = (/** @type {any} */ cc) => /** @type {any} */ (paiementAchat(a({ paiement: { lignes: [], gerant: 'g', faits: [] } }), cc)).statut;
  const enB = (/** @type {any} */ cc) => /** @type {any} */ (paiementAchat(a({ paiement: { lignes: ['L1'], gerant: null } }), cc)).statut;
  assert.deepEqual([parG(c), enB(c)], ['a-prouver', 'a-prouver'], 'date globale nulle : un gérant incomplet bloque tout paiement');
  assert.deepEqual([parG({ ...c, crJusquau: '2025-12-31' }), enB({ ...c, crJusquau: '2025-12-31' })], ['prouve-gerant', 'prouve-banque']);
  assert.deepEqual([parG({ ...c, sansGerant: true }), enB({ ...c, crJusquau: '2025-11-30' })], ['prouve-gerant', 'a-prouver']);
});

test('A23b : raisons existantes du paiement gardées ; compte non suivi', () => {
  bloque({ pieces: [{ ...P1, montant_verifie: false }] }, 'montant-non-verifie');
  bloque({ pieces: [{ ...P1, type: 'devis' }] }, 'piece-non-facture');
  bloque({ pieces: [P1, { ...P1, cle: 'p1b' }] }, 'plusieurs-factures');
  bloque({ liens: [...liens, { piece: 'p1', ligne: 'LZ' }] }, 'plusieurs-liens-paiement');
  bloque({ liens: [{ piece: 'p1', ligne: 'L1', lignes: ['LZ'] }] }, 'paiement-lien-illisible');
  bloque({ liens: [...liens, { piece: 'px', ligne: 'L1' }] }, 'paiement-ligne-reutilisee');
  bloque({ lignes: [L1, { ...L1 }] }, 'banque-ligne-en-double');
  bloque({ lignes: [{ ...L1, date: '2025-02-01' }] }, 'paiement-hors-fenetre');
  bloque({ lignes: [{ ...L1, pcg: '108000' }] }, 'paiement-non-lmnp');
  bloque({ fec: fec.map((l) => (l.cle === 'f1' ? { ...l, date: '2025-01-10' } : l)), pieces: [{ ...P1, date: '2024-12-20' }], lignes: [{ ...L1, date: '2025-01-15' }] }, 'facture-hors-exercice');
  for (const compte of ['compte-inconnu', undefined, 'CA']) bloque({ lignes: [{ ...L1, compte }] }, 'paiement-compte-non-suivi', String(compte));
});

test('A23b : nom de banque accepté seulement si le jeu des relevés le donne à un seul compte suivi et que ses lignes y sont', () => {
  const jeu = (/** @type {any} */ o = {}) => ({ comptes: [{ compte: SUIVI, banque: 'BANQ', solde_ouverture: 0, solde_31_12: L1.montant, ...o }] });
  const v = (/** @type {any} */ releves, compte = 'BANQ') => { const a = par(acquisitionsLmnp({ ...b2, relevesCompletsJusquau: undefined, comptesRendusCompletsJusquau: undefined, lignes: [{ ...L1, compte }], preuves: { releves, gerants: {}, sources: [], biens: [], declarations: {} } }), 'f1'); return a.verdict_paiement.raisons.includes('paiement-compte-non-suivi'); };
  assert.equal(v(jeu()), false); assert.equal(v(jeu({ solde_31_12: 0 })), true, 'lignes différentes du jeu');
  assert.equal(v(jeu({ compte: 'autre' })), true, 'compte non suivi'); assert.equal(v(jeu(), 'AUTRE'), true); assert.equal(v(null), true);
});

test('A23b : ligne classée en charge : paiement prouvé, immobilisation toujours à prouver', () => {
  const o = { lignes: [{ ...L1, pcg: '615200' }] };
  enBanque(o); assert.ok(par(calc(o), 'f1').raisons.includes('paiement-ligne-en-charge'));
});

test('A23b : terrain et entrée par le compte de l\'exploitant : à prouver ; crédit ou ligne de banque : aucun verdict', () => {
  const r = calc({ lignes: [L1, { ...L9, id: 'LB' }] });
  assert.deepEqual(par(r, 'f5').verdict_paiement, { statut: 'a-prouver', raisons: ['paiement-terrain-non-juge'], familles: ['paiement'], reserves: [] });
  assert.ok(!par(r, 'f5').raisons.includes('paiement-terrain-non-juge'), 'terrain : raisons inchangées');
  assert.ok(par(r, 'f6').verdict_paiement.raisons.includes('facture-absente'));
  assert.equal(par(r, 'LB').verdict_paiement, null);
  const n = r.paiements; assert.equal(n.prouve_banque.nombre + n.prouve_gerant.nombre + n.a_prouver.nombre, r.acquisitions.filter((/** @type {any} */ a) => a.source === 'fec').length);
  // le débit déjà relié ne bloque pas l'achat et n'est pas compté deux fois ; lot acquisitions-banque-prise-1 : ligne de paiement d'un verdict prouve-banque, plus relistée
  const s = calc({ lignes: [{ ...L1, bien: null }] });
  assert.equal(par(s, 'L1'), undefined); assert.equal(s.paiements.prouve_banque.nombre, 1);
});

test('A23b : le même débit relié à deux achats du FEC : aucun des deux', () => {
  const o = { fec: [...fec, f9], pieces: [P1, p9], liens: [{ piece: 'p1', ligne: 'L1' }, { piece: 'p9', ligne: 'L1' }] };
  bloque(o, 'paiement-ligne-reutilisee'); assert.ok(verdict(o, 'f9').raisons.includes('paiement-ligne-reutilisee'));
});

test('A23b : avoir du même vendeur, d\'un autre vendeur nommé, sans vendeur lisible', () => {
  const av = (/** @type {any} */ vendeur) => ({ pieces: [P1, { ...P1, cle: 'av', type: 'avoir', vendeur, montant: -500, date: '2025-06-01' }] }); // inventé
  bloque(av('ZORGLUB'), 'remboursement-lie'); bloque(av(null), 'avoir-vendeur-inconnu'); bloque(av('SAS'), 'avoir-vendeur-inconnu');
  enBanque(av('KRONKO')); enBanque(av('XYZ'), 'sigle : vendeur nommé');
});

test('A23b : achat payé avant la facture : le rejet de ce paiement est vu, un crédit plus ancien non', () => {
  const acompte = { ...L1, date: '2025-02-23' }, rejet = (/** @type {string} */ date) => ({ lignes: [acompte, { ...L1, id: 'LR', type: 'piece', pcg: null, bien: null, montant: P1.montant, date, libelle: 'VIR INCONNU' }] });
  enBanque({ lignes: [acompte] }, 'payé dix jours avant la facture');
  for (const d of ['2025-02-23', '2025-02-25']) bloque(rejet(d), 'remboursement-lie', d);
  enBanque(rejet('2025-02-22'), 'avant le paiement');
});

test('A23b : avoir et crédits au nom du vendeur collé, tronqué, au pluriel ou au seul nom du dirigeant', () => {
  const av = (/** @type {any} */ vendeur, base = P1) => ({ pieces: [base, { ...P1, cle: 'av', type: 'avoir', vendeur, montant: -500, date: '2025-06-01' }] }); // inventé
  for (const v of ['ZORGLUBRENO', 'ZORGLUBS', 'STE ZORGLUBFRANCE']) bloque(av(v), 'remboursement-lie', v);
  for (const vendeur of ['ZORGLUB RENO SASU (Blaise KWARTZ)', 'ZORGLUB RENO SASU (Blaise KWARTZ']) {
    bloque(av('KWARTZ', { ...P1, vendeur }), 'remboursement-lie', vendeur);
    bloque({ pieces: [{ ...P1, vendeur }], ...avec({ montant: 999999, libelle: 'VIR KWARTZ BLAISE' }) }, 'remboursement-lie', vendeur); // inventé
  }
});

test('A23b : gérant : montant en texte lu, illisible compté, fait d\'un autre gérant refusé ; FEC non prouvé complet en réserve', () => {
  bloque({ lignesGerant: [{ ...gf('k7', P1.montant), montant: String(-P1.montant) }] }, 'remboursement-lie', 'texte');
  const v = enBanque({ lignesGerant: [{ ...gf('k7', 1), montant: 'abc', libelle: 'REGUL' }] });
  assert.deepEqual(v.reserves[0], { code: 'credits-montant-illisible', nombre: 1 });
  const g = (/** @type {string} */ source) => par(acquisitionsLmnp({ ...unG, lignesGerant: [{ ...gf('k1', P1.montant), source }] }), 'f1').verdict_paiement;
  assert.equal(g('g').statut, 'prouve-gerant'); assert.ok(g('h').raisons.includes('paiement-gerant-different'));
  assert.ok(codes(enBanque({ fecComplet: false })).includes('ecritures-non-prouvees-completes'));
});

test('A23b : cohérence et contrôle bloquant ; entrée illisible = aucun paiement prouvé', () => {
  const r = calc(); assert.deepEqual(c2(r), []);
  assert.equal(par(r, 'f1').statut, 'prouvee'); assert.equal(par(r, 'f1').verdict_paiement.statut, 'prouve-banque');
  const refuse = (/** @type {any} */ v, /** @type {RegExp} */ re) => { const x = structuredClone(r); par(x, 'f1').verdict_paiement = v; assert.ok(c2(x).some((y) => re.test(y)), String(re)); };
  const base = { statut: 'a-prouver', raisons: ['paiement-absent'], familles: ['paiement'], reserves: [] };
  refuse(base, /achat prouvé, paiement à prouver/); refuse(null, /sans verdict/); refuse({ ...base, raisons: [] }, /sans raison/);
  refuse({ ...base, statut: 'prouve-banque' }, /avec des raisons/); refuse({ ...base, statut: 'ok' }, /inconnu/);
  refuse({ statut: 'prouve-banque', raisons: [], familles: [], reserves: [{ code: 'zzz' }] }, /réserve hors liste/);
  // contrefaçon : le contrôle recalcule depuis les entrées
  const o = avec({ montant: P1.montant }); assert.ok(controlerAcquisitions(forcer(calc(o), 'f1', { verdict_paiement: par(r, 'f1').verdict_paiement }), { ...b2, ...o }).length);
  const ill = acquisitionsLmnp({ ...b2, lignesGerant: new Proxy([], {}) });
  assert.ok(ill.acquisitions.every((a) => /** @type {any} */ (a).verdict_paiement === null || /** @type {any} */ (a).verdict_paiement.statut === 'a-prouver'));
  assert.ok(par(ill, 'f1').verdict_paiement.raisons.includes('entree-illisible'));
});

test('A23b : listes fermées, config ↔ code', () => {
  for (const k of Object.keys(PP.familles)) assert.ok(k in CFG.raisons, k);
  const src = readFileSync(new URL('../compta/preuves/acquisitions-paiement.js', import.meta.url), 'utf8');
  const code = [...src.matchAll(/\bR\('([^']+)'\)/g)].map((m) => m[1]);
  for (const k of code) assert.ok(k in PP.familles || k in PP.reserves, k);
  for (const k of Object.keys(PP.reserves)) assert.ok(code.includes(k), k);
  assert.ok(!('paiement-ligne-en-charge' in PP.familles));
});
