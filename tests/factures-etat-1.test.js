// Lot factures-etat-1 (étape 77, 28/12/2026) : un essai au moins par cas de docs/lancements/LOT-factures-etat-1.json.
// Vendeurs, dates, montants et numéros inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { facturesEtat, finDuDelai } from '../compta/preuves/factures-etat.js';
import { joindre } from '../compta/preuves/joindre.js';
import { avecCodes } from '../compta/preuves/raisons.js';
import { BIENS_GERES, CLE_FACTURES, INTERMEDIAIRES, PLATEFORMES, facturesDuPassage } from '../api/_compta_factures_etat.js';
import { depotMemoire } from '../api/_pieces.js';
import { messageJournalLmnp } from '../compta/preuves/journal-message.js';

const AN = 2031;
let n = 0;
/** ligne de banque ; jour « 2031-05-07 » */
const L = (/** @type {string} */ date, /** @type {number} */ montant, libelle = 'CB AUTRE CHOSE', o = {}) => ({ id: `B1|r|${++n}#0`, compte: 'B1', date, libelle, montant, ...o });
const P = (/** @type {string|null} */ date, montant = 1200, o = {}) => ({ cle: `P${++n}#1`, rang: 1, domaine: 'lmnp', type: 'facture', vendeur: 'Zorbek', date, montant, devise: 'EUR', montant_verifie: true, numero: `N${n}`, empreinte_fichier: `e${n}`, ...o });
/** relevés sans trou : une ligne tous les vingt jours, de janvier de l'année à juin de la suivante */
const FOND = (compte = 'B1') => { const r = []; for (let d = Date.UTC(AN - 1, 0, 5); d < Date.UTC(AN + 1, 5, 30); d += 20 * 864e5) r.push(L(new Date(d).toISOString().slice(0, 10), -77, 'CB FOND', { compte, id: `${compte}|f|${++n}#0` })); return r; };
const lie = (/** @type {any} */ p, /** @type {any[]} */ ls, regle = 'unique') => ({ piece: p.cle, ligne: ls[0].id, ...(ls.length > 1 ? { lignes: ls.map((l) => l.id) } : {}), regle, raison: null, raison_code: null });
const non = (/** @type {any} */ p, raison_code = 'aucune-ligne-au-montant') => ({ piece: p.cle, ligne: null, regle: null, raison: 'raison du lien', raison_code });
const banques = (/** @type {any[]} */ lignes, sans = /** @type {number[]} */ ([])) => Object.fromEntries([AN - 1, AN, AN + 1].map((a) => [a, sans.includes(a) ? null : lignes.filter((l) => l.date.startsWith(String(a)))]));
/** liste entière */
const liste = (/** @type {any[]} */ pieces, /** @type {any[]} */ liens, /** @type {any[]} */ lignes = [], o = /** @type {any} */ ({})) => facturesEtat({ an: AN, pieces, bases: [{ liens }, { liens: o.suite || [], reportees: o.reportees }], banques: banques([...(o.fond || FOND()), ...lignes], o.sans), plateformes: ['plateo'], geres: ['bien-gere'], intermediaires: [/concierg/i], ...o.e });
/** état et code d'une seule facture */
const dit = (/** @type {any} */ p, /** @type {any} */ lien, /** @type {any[]} */ lignes = [], o = {}) => { const x = liste([p], lien ? [lien] : [], lignes, o).lignes[0]; return [x.etat, x.code]; };

test('facture reliée à un débit de l’année : payée, avec sa date et sa ligne', () => {
  const p = P('2031-05-02'), l = L('2031-05-04', -1200, 'CB ZORBEK'), r = liste([p], [lie(p, [l])], [l]);
  assert.deepEqual(r.lignes[0], { cle: p.cle, vendeur: 'Zorbek', type: 'facture', date: '2031-05-02', montant: 1200, etat: 'payee', code: 'banque', raison: 'payée le 04/05/2031', cles: [p.cle], montant_sur: true, paiement: { date: '2031-05-04', montant: 1200, lignes: [l.id], regle: 'unique' } });
  assert.deepEqual(r.etats, { payee: 1, 'payee-ensuite': 0, 'non-payee': 0, 'a-prouver': 0 });
});

test('facture de décembre payée en janvier : vue, qu’elle soit rangée dans la base de l’année ou dans celle de la suivante', () => {
  const p = P('2031-12-28'), l = L('2032-01-09', -1200, 'CB ZORBEK');
  assert.deepEqual(dit(p, non(p, 'fenetre-au-dela-des-lignes'), [l], { reportees: [{ piece: p.cle, lignes: [l.id], regle: 'unique', exercice: AN }] }), ['payee-ensuite', 'banque']);
  assert.deepEqual(dit(p, null, [l], { suite: [lie(p, [l])] }), ['payee-ensuite', 'banque']);
  // la vraie façon de relier rend la même chose
  const suite = avecCodes(joindre([p], [l]));
  assert.deepEqual(dit(p, null, [l], { suite }), ['payee-ensuite', 'banque']);
});

test('la même facture dans les deux bases : une seule ligne ; numéros différents : deux ; numéro non lu : à prouver', () => {
  const a = P('2031-12-28', 1200, { numero: 'F-7' }), l = L('2032-01-09', -1200, 'CB ZORBEK');
  const seule = (/** @type {any} */ b) => { const r = liste([a, b], [non(a)], [l], { suite: [lie(b, [l])] }); return [r.doublons, r.lignes.map((x) => x.etat)]; };
  assert.deepEqual(seule(P('2031-12-28', 1200, { numero: 'f 7' })), [1, ['payee-ensuite']], 'même numéro');
  assert.deepEqual(seule(P('2031-12-28', 1200, { numero: null, empreinte_fichier: a.empreinte_fichier })), [1, ['payee-ensuite']], 'même fichier, même rang');
  assert.deepEqual(seule(P('2031-12-28', 1200, { numero: null, empreinte_fichier: a.empreinte_fichier, rang: 2 }))[0], 0, 'autre pièce du même fichier');
  assert.deepEqual(seule(P('2031-12-28', 1200, { numero: 'F-8' })), [0, ['a-prouver', 'payee-ensuite']], 'deux factures');
  const b = P('2031-12-28', 1200, { numero: null }), r = liste([a, b], [non(a)], [l], { suite: [lie(b, [l])] });
  assert.deepEqual(r.lignes.map((x) => x.code), ['doublon-possible', 'doublon-possible']);
});

test('copies d’une facture : le doute de l’une l’emporte, dans tout ordre', () => {
  const a = P('2031-05-02', 1200, { numero: 'F-7' }), b = P('2031-05-02', 1200, { numero: 'F-7', remarque: 'facture acquittée' }), c = P('2031-05-02', 1200, { numero: 'F-7' }), o = P('2031-05-02', 1200, { numero: 'F-7', montant_verifie: false, montant_ocr: true });
  const j = (/** @type {any[]} */ ps, /** @type {any[]} */ ls) => { const r = liste(ps, ls); return [r.doublons, r.lignes[0].code]; };
  for (const ps of [[a, b], [b, a]]) assert.deepEqual(j(ps, [non(a), non(b)]), [1, 'dite-reglee']);
  for (const ps of [[a, c], [c, a]]) assert.deepEqual(j(ps, [non(a), non(c, 'vendeur-absent-libelle')]), [1, 'lien-vendeur-absent-libelle']);
  for (const ps of [[a, o], [o, a]]) assert.deepEqual(j(ps, [non(a), non(o)]), [1, 'montant-a-verifier']);
  assert.deepEqual(j([a, c], [non(a), non(c)]), [1, 'aucun-paiement']);
  // deux lectures du même papier qui ne disent pas la même chose, reliées ou non
  const l = L('2031-05-04', -1200);
  for (const x of [{ montant: 1500 }, { montant: null }, { date: null }, { date: '2031-05-03' }, { devise: 'USD' }, { date: '2032-03-10' }, { type: 'ticket' }, { type: null }, { domaine: null }, { domaine: 'perso' }]) {
    const d = P('2031-05-02', 1200, { empreinte_fichier: a.empreinte_fichier, ...x });
    for (const ps of [[a, d], [d, a]]) { assert.deepEqual(j(ps, [non(a), non(d)]), [1, 'copies-differentes'], JSON.stringify(x)); assert.equal(liste(ps, [lie(a, [l]), non(d)], [l]).lignes[0].code, 'copies-differentes'); }
  }
});

test('trois copies réunies de proche en proche : même résultat dans les six ordres ; copies toutes écartées : comptées', () => {
  const x = P('2031-05-02', 1500, { numero: null, empreinte_fichier: 'f1' }), y = P('2031-05-02', 1200, { numero: 'N-1', empreinte_fichier: 'f2' }), z = P('2031-05-02', 1200, { numero: 'N-1', empreinte_fichier: 'f1' });
  for (const ps of [[x, y, z], [x, z, y], [y, x, z], [y, z, x], [z, x, y], [z, y, x]]) { const r = liste(ps, ps.map((q) => non(q))); assert.deepEqual([r.lues, r.doublons, r.lignes.map((q) => q.code)], [3, 2, ['copies-differentes']]); }
  const t = [P('2032-05-02', 1200, { empreinte_fichier: 'g' }), P('2032-05-02', 1200, { empreinte_fichier: 'g', type: 'ticket' })], r = liste(t, []);
  assert.deepEqual([r.lignes.length, r.doublons, r.hors], [0, 0, { 'autre-annee': 1, 'type-ticket': 1 }]);
});

test('un débit pour deux factures : comparé à leur somme ; plus petit ou plus grand : à prouver', () => {
  const a = P('2031-05-02', 1000), b = P('2031-05-03', 500), rend = (/** @type {number} */ m, regle = 'ref_paiement') => { const l = L('2031-05-04', m); return liste([a, b], [lie(a, [l], regle), lie(b, [l], regle)], [l]).lignes.map((x) => x.code); };
  assert.deepEqual(rend(-1500), ['banque', 'banque']);
  assert.deepEqual(rend(-1400), ['payee-en-partie', 'payee-en-partie']);
  assert.deepEqual(rend(-1600), ['paiement-plus-grand', 'paiement-plus-grand']);
  // paiement groupé remboursé en partie : la facture remboursée est à voir, l'autre reste payée
  const g = L('2031-05-04', -1500), t = liste([a, b], [lie(a, [g], 'ref_paiement'), lie(b, [g], 'ref_paiement')], [g, L('2031-05-20', 500, 'REMB ZORBEK')]).lignes;
  assert.deepEqual(t.map((x) => x.code), ['banque', 'remboursement-possible']);
  const h = P('2031-05-03', 700), g3 = L('2031-05-04', -2200), lg = [a, b, h].map((x) => lie(x, [g3], 'ref_paiement'));
  assert.deepEqual(liste([a, b, h], lg, [g3, L('2031-05-20', 1700, 'REMB')]).lignes.map((x) => x.etat).sort(), ['a-prouver', 'a-prouver', 'payee'], 'crédit de deux factures sur trois');
  // une facture rangée deux fois ne compte qu'une fois dans la somme
  const c = { ...a, cle: 'copie#1' }, l = L('2031-05-04', -1500);
  assert.deepEqual(liste([a, b, c], [lie(a, [l]), lie(b, [l])], [l], { suite: [lie(c, [l])] }).lignes.map((x) => x.etat), ['payee', 'payee']);
});

test('contrat payé par échéances : toutes ses lignes additionnées ; prélèvement imprimé différent du total : payée', () => {
  const p = P('2031-04-30', 3000), ls = ['2031-05-05', '2031-06-05', '2031-07-05'].map((d) => L(d, -1000));
  assert.deepEqual(dit(p, lie(p, ls, 'contrat'), ls), ['payee', 'banque']);
  assert.deepEqual(dit(p, lie(p, ls.slice(0, 2), 'contrat'), ls), ['a-prouver', 'echeancier']);
  const q = P('2031-05-02', 1200, { preleve_le: '2031-05-20', montant_preleve: 1150 }), l = L('2031-05-20', -1150);
  assert.deepEqual(dit(q, lie(q, [l], 'prelevement'), [l]), ['payee', 'banque']);
});

test('gérant : payée, l’année suivante, pour sa part seulement, ou date non lue', () => {
  const p = P('2031-12-02'), g = (/** @type {any} */ d, o = {}) => dit(p, { piece: p.cle, ligne: null, gerant: { source: 'g', faits: ['f1'], ...o }, regle: 'gerant-1:ligne', raison: null }, [], { e: { datesGerant: new Map([['f1', d]]) } });
  assert.deepEqual(g('2031-12-05'), ['payee', 'gerant']);
  assert.deepEqual(g('2031-12'), ['payee', 'gerant'], 'mois du compte rendu');
  assert.deepEqual(g('2032-01-05'), ['payee-ensuite', 'gerant']);
  assert.deepEqual(g(null), ['a-prouver', 'gerant-sans-date']);
  assert.deepEqual(g('2031-12-05', { part: 400, reste: 800 }), ['a-prouver', 'gerant-part']);
  const deux = { piece: p.cle, ligne: null, gerant: { source: 'g', faits: ['f1', 'f2'] }, regle: 'gerant-1:acompte-solde', raison: null };
  assert.deepEqual(dit(p, deux, [], { e: { datesGerant: new Map([['f1', '2031-12-05'], ['f2', '2032-01-05']]) } }), ['a-prouver', 'a-cheval']);
});

test('jamais non payée : plateforme, appel du syndic, bien en gérance, conciergerie', () => {
  const v = (/** @type {any} */ o) => { const p = P('2031-05-02', 1200, o); return dit(p, non(p)); };
  assert.deepEqual(v({ vendeur: 'Plateo B.V.' }), ['a-prouver', 'plateforme'], 'reconnue par le vendeur, la raison du lien dit autre chose');
  assert.deepEqual(v({ type: 'appel-fonds' }), ['a-prouver', 'appel-fonds']);
  assert.deepEqual(v({ bien: 'bien-gere' }), ['a-prouver', 'bien-en-gerance']);
  assert.deepEqual(v({ bien_du_dossier: 'bien-gere' }), ['a-prouver', 'bien-en-gerance']);
  assert.deepEqual(v({ vendeur: 'SARL Conciergerie Zorbek' }), ['a-prouver', 'intermediaire']);
  // les réglages du dépôt donnent bien ces trois listes
  assert.ok(PLATEFORMES.length > 1 && BIENS_GERES.length > 0 && INTERMEDIAIRES.length > 1 && PLATEFORMES.every((x) => /^[a-z]+$/.test(x)));
});

test('facture qui dit un règlement ou un autre montant à payer : à prouver', () => {
  for (const remarque of ['commande, payé', 'facture acquittée', 'déjà prélevé 10,00', 'net à payer le 03/11', 'échéancier joint', 'dont mensualité de facilités', 'réglée en ligne', 'débité le 03/05', 'versement effectué', 'encaissé', 'soldée', 'virement reçu', 'annulée', 'prélèvement automatique le 03', 'carte bancaire', 'reste dû 0', 'payable par TIP', 'réglable CB', 'paiement reçu', 'règlement perçu']) {
    const p = P('2031-05-02', 1200, { remarque }); assert.deepEqual(dit(p, non(p)), ['a-prouver', 'dite-reglee'], remarque);
  }
  const p = P('2031-05-02', 1200, { remarque: 'à payer avant le 09/05/2031, non soldable' }); assert.deepEqual(dit(p, non(p)), ['non-payee', 'aucun-paiement'], 'une échéance n’est pas un règlement');
});

test('un débit possible, avant ou après, même déjà pris, au montant ou au nom du vendeur, de son alias ou de son intermédiaire', () => {
  const p = P('2031-05-02'), c = (/** @type {any} */ l, o = {}) => dit(p, non(p), [l], o);
  assert.deepEqual(c(L('2031-03-10', -1200)), ['a-prouver', 'debit-au-montant'], 'avant la facture');
  assert.deepEqual(c(L('2032-02-10', -1200)), ['a-prouver', 'debit-au-montant'], 'bien après le délai');
  assert.deepEqual(c(L('2031-02-10', -1200)), ['non-payee', 'aucun-paiement'], 'trop tôt');
  assert.deepEqual(c(L('2031-05-10', -900, 'PRLV ZORBEK')), ['a-prouver', 'debit-au-vendeur']);
  assert.deepEqual(c(L('2031-05-10', -900, 'PRLV GRAND KIOSQUE'), { e: { alias: [{ vendeur: 'zorbek', libelle: ['grand kiosque'], source: 'essai inventé, vendeur au nom de banque différent' }] } }), ['a-prouver', 'debit-au-vendeur']);
  const q = P('2031-05-02', 1200, { vendeur: 'Zorbek (via Paylib)' }); assert.deepEqual(dit(q, non(q), [L('2031-05-10', -900, 'PAYLIB EUROPE')]), ['a-prouver', 'debit-au-vendeur']);
  // opération répartie entre deux biens : son total compte aussi
  const id = 'B1|r|z'; assert.deepEqual(dit(p, non(p), [L('2031-05-10', -700, 'X', { id: `${id}#0` }), L('2031-05-10', -500, 'X', { id: `${id}#1` })]), ['a-prouver', 'debit-au-montant']);
  // débit pris par le ticket du même achat : cité
  const t = P('2031-05-02', 1200, { type: 'ticket', vendeur: 'Ticket Zorbek' }), l = L('2031-05-03', -1200), x = liste([p, t], [non(p), lie(t, [l])], [l]).lignes[0];
  assert.deepEqual([x.code, x.piece_citee], ['debit-au-montant', t.cle]); assert.match(x.raison, /03\/05\/2031, déjà relié à Ticket Zorbek du 02\/05\/2031/);
});

test('relevé de carte à débit différé : achats d’une même opération jugés un par un, jamais additionnés', () => {
  const o = (/** @type {number} */ i, /** @type {number} */ m, /** @type {string} */ t) => L('2031-05-10', m, t, { id: `B1|carte|4#${i}` }), p = P('2031-05-02');
  assert.deepEqual(dit(p, non(p), [o(0, -300, 'CB BOULANGERIE'), o(1, -900, 'CB ZORBEK')]), ['a-prouver', 'debit-au-vendeur'], 'vendeur en deuxième position');
  assert.deepEqual(dit(p, non(p), [o(0, 5000, 'CB AVOIR'), o(1, -1200, 'CB DIVERS')]), ['a-prouver', 'debit-au-montant'], 'opération positive au total');
  assert.deepEqual(dit(p, non(p), [o(0, -700, 'CB BOULANGERIE'), o(1, -500, 'CB LIBRAIRIE')]), ['non-payee', 'aucun-paiement'], 'deux achats ne font pas un débit');
  // la pièce citée est celle de l'achat trouvé, pas d'un autre achat du relevé
  const t = P('2031-05-02', 300, { type: 'ticket' }), a = o(0, -300, 'CB BOULANGERIE'), b = o(1, -1200, 'CB DIVERS'), x = liste([p, t], [non(p), lie(t, [a])], [a, b]).lignes[0];
  assert.deepEqual([x.code, x.piece_citee], ['debit-au-montant', undefined]);
  // remboursement rendu dans un relevé de carte, au milieu d'autres achats
  const d = L('2031-05-04', -1200); assert.deepEqual(dit(p, lie(p, [d]), [d, o(0, -300, 'CB BOULANGERIE'), o(1, 1200, 'CB ZORBEK')]), ['a-prouver', 'remboursement-possible']);
});

test('facture de janvier : la banque de l’année d’avant est cherchée aussi ; absente = à prouver', () => {
  const p = P('2031-01-10');
  assert.deepEqual(dit(p, non(p), [L('2030-12-12', -1200)]), ['a-prouver', 'debit-au-montant']);
  assert.deepEqual(dit(p, non(p), [], { sans: [AN - 1] }), ['a-prouver', 'banque-avant-absente']);
  assert.deepEqual(dit(p, non(p)), ['non-payee', 'aucun-paiement']);
});

test('lien refusé par un doute : à prouver avec sa raison ; pièce sans lien calculé : à voir', () => {
  for (const c of ['ambigu-ref-paiement', 'vendeur-absent-libelle', 'prelevement-aucune-ligne']) { const p = P('2031-05-02'); assert.deepEqual(dit(p, non(p, c)), ['a-prouver', `lien-${c}`]); }
  assert.deepEqual(dit(P('2031-05-02'), null), ['a-prouver', 'sans-lien']);
});

test('montant ou date non lus, autre devise, montant lu par reconnaissance de caractères', () => {
  const c = (/** @type {any} */ p) => dit(p, non(p));
  assert.deepEqual(c(P(null)), ['a-prouver', 'date-non-lue']); assert.deepEqual(c(P('2031-02-30')), ['a-prouver', 'date-non-lue']);
  assert.deepEqual(c(P('2031-05-02', /** @type {any} */ (null))), ['a-prouver', 'montant-non-lu']); assert.deepEqual(c(P('2031-05-02', -1200)), ['a-prouver', 'montant-non-lu']);
  assert.deepEqual(c(P('2031-05-02', 1200, { devise: 'USD' })), ['a-prouver', 'autre-devise']);
  const p = P('2031-05-02', 1200, { montant_verifie: false, montant_ocr: true }), l = L('2031-05-04', -1200);
  assert.deepEqual(c(p), ['a-prouver', 'montant-a-verifier']);
  const x = liste([p], [lie(p, [l], 'unique+ocr')], [l]).lignes[0]; assert.equal(x.etat, 'payee'); assert.match(x.raison, /reconnaissance de caractères/);
});

test('facture vérifiée sans aucun débit possible et relevés lus assez loin : non payée, jamais « dette prouvée »', () => {
  const p = P('2031-12-20'), x = liste([p], [non(p, 'fenetre-au-dela-des-lignes')]).lignes[0];
  assert.deepEqual([x.etat, x.code], ['non-payee', 'aucun-paiement']); assert.match(x.raison, /n’est pas exclu/);
});

test('relevés de l’année suivante absents, trop courts, troués ou compte disparu : à prouver, compte nommé', () => {
  const p = P('2031-12-20'), c = (/** @type {any} */ o) => { const x = liste([p], [non(p)], [], o).lignes[0]; return [x.code, x.raison]; };
  assert.equal(c({ sans: [AN + 1] })[0], 'banque-suivante-absente');
  const court = c({ fond: FOND().filter((l) => l.date < '2032-02-01') }); assert.equal(court[0], 'releves-trop-courts'); assert.match(court[1], /B1/);
  const disparu = c({ fond: [...FOND(), ...FOND('B2').filter((l) => l.date < '2032-01-01')] }); assert.equal(disparu[0], 'releves-trop-courts'); assert.match(disparu[1], /B2/);
  const trou = c({ fond: FOND().filter((l) => l.date < '2032-01-01' || l.date > '2032-02-10') }); assert.equal(trou[0], 'releves-troues'); assert.match(trou[1], /B1/);
  const tard = c({ fond: [...FOND(), ...FOND('B2').filter((l) => l.date > '2032-01-20')] }); assert.equal(tard[0], 'aucun-paiement', 'compte sans aucune ligne dans l’année : pas un compte de l’année');
  const q = P('2031-05-02'), debut = liste([q], [non(q)], [], { fond: [...FOND(), ...FOND('B2').filter((l) => l.date > '2031-08-01')] }).lignes[0]; assert.equal(debut.code, 'releves-trop-courts'); assert.match(debut.raison, /B2 lus depuis/);
  // un trou bien avant la facture ne gêne pas
  assert.equal(c({ fond: FOND().filter((l) => l.date < '2031-03-01' || l.date > '2031-06-01') })[0], 'aucun-paiement');
});

test('délai : le plus tardif de la date plus soixante jours et de l’échéance imprimée', () => {
  assert.equal(finDuDelai(P('2031-05-02')), '2031-07-01');
  assert.equal(finDuDelai(P('2031-05-02', 1, { remarque: 'pose, échéance 07/09/2031' })), '2031-09-07');
  assert.equal(finDuDelai(P('2031-05-02', 1, { remarque: 'à payer avant le 09.05.2031' })), '2031-07-01');
  const z = P('2031-05-02', 1200, { remarque: 'échéance le 1er septembre' }); assert.deepEqual(dit(z, non(z)), ['a-prouver', 'echeance-non-lue']);
  const p = P('2031-12-20', 1200, { remarque: 'échéance 20/06/2032' }); assert.deepEqual(dit(p, non(p), [], { fond: FOND().filter((l) => l.date < '2032-04-01') }), ['a-prouver', 'releves-trop-courts']);
});

test('écartées comptées par motif, rien n’est caché, et pièces lues = listées + écartées + doublons', () => {
  const autres = [...['ticket', 'avoir', 'devis', 'attestation', 'tableau-pret', 'assurance', 'avis-impot', 'autre'].map((type) => P('2031-05-02', 1200, { type })), P('2031-05-02', 1200, { type: null }), P('2031-05-02', 1200, { domaine: null }),
    P('2031-05-02', 1200, { domaine: 'perso' }), P('2031-05-02', 1200, { domaine: 'soc' }), P('2030-05-02'), P('2032-01-02')], p = P('2031-05-02', 1200, { vendeur: 'Autre Zorbine' });
  const r = liste([p, ...autres], [non(p)]);
  assert.deepEqual(r.hors, { 'type-ticket': 1, 'type-avoir': 1, 'type-devis': 1, 'type-attestation': 1, 'type-tableau-pret': 1, 'type-assurance': 1, 'type-avis-impot': 1, 'type-autre': 1, 'sans-type': 1, 'sans-domaine': 1, 'privee-ou-societe': 2, 'autre-annee': 2 });
  assert.deepEqual([r.lues, r.lignes.length, r.doublons], [15, 1, 0]);
});

test('deux paiements, ligne introuvable, paiements des deux côtés du 31 décembre, remboursement : à prouver', () => {
  const p = P('2031-12-02'), a = L('2031-12-20', -600), b = L('2032-01-20', -600), c = L('2031-12-05', -1200);
  assert.deepEqual(dit(p, lie(p, [c]), [c, b], { suite: [lie(p, [b])] }), ['a-prouver', 'plusieurs-paiements']);
  assert.deepEqual(dit(p, lie(p, [c])), ['a-prouver', 'ligne-introuvable']);
  assert.deepEqual(dit(p, lie(p, [a, b], 'contrat'), [a, b]), ['a-prouver', 'a-cheval']);
  assert.deepEqual(dit(p, lie(p, [c]), [c, L('2032-01-10', 1200, 'REMBOURSEMENT')]), ['a-prouver', 'remboursement-possible']);
  const e = ['2031-09-05', '2031-10-05', '2031-11-05'].map((x) => L(x, -400)), k = P('2031-09-01'); assert.deepEqual(dit(k, lie(k, e, 'contrat'), [...e, L('2031-10-08', 400, 'REJET')]), ['a-prouver', 'remboursement-possible'], 'une échéance rejetée');
  assert.deepEqual(dit(p, lie(p, [c]), [c, L('2032-01-10', 1200, 'VIR', { compte: 'B2' })]), ['payee', 'banque'], 'crédit d’un autre compte');
  assert.deepEqual(dit(p, lie(p, [c]), [c, L('2031-12-01', 1200)]), ['payee', 'banque'], 'crédit d’avant');
});

test('avoir du même vendeur : à prouver, l’avoir est cité', () => {
  const p = P('2031-05-02'), a = P('2032-01-05', -1200, { type: 'avoir', vendeur: 'ZORBEK SAS' }), x = liste([p, a], [non(p)]).lignes[0];
  assert.deepEqual([x.code, x.piece_citee], ['avoir-possible', a.cle]);
});

test('ordre des pièces sans effet ; forme inattendue : erreur, aucune liste', () => {
  const a = P('2031-05-02'), b = P('2031-06-02', 900), l = L('2031-05-04', -1200), f = FOND(), e = (/** @type {any[]} */ ps) => liste(ps, [lie(a, [l]), non(b)], [l], { fond: f });
  assert.deepEqual(e([a, b]), e([b, a]));
  const bon = { an: AN, pieces: [a], bases: [{ liens: [non(a)] }], banques: banques(f) };
  for (const o of [{ pieces: null }, { pieces: [{}] }, { bases: [] }, { bases: [{}] }, { bases: [{ liens: [], reportees: [{ piece: 'x' }] }] }, { banques: { [AN]: null } }, { banques: { [AN]: [{ id: 'x', compte: 'B1', date: '2031-01-01', montant: 1.5 }] } }]) assert.throws(() => facturesEtat(/** @type {any} */ ({ ...bon, ...o })), /forme inattendue/, JSON.stringify(Object.keys(o)));
});

/** base d'essai : une facture de décembre rangée en janvier et payée en janvier, une facture sans paiement */
async function base() {
  const depot = depotMemoire(), a = P('2031-05-02', 1300), b = P('2031-12-28'), l = L('2032-01-09', -1200, 'CB ZORBEK'), bs = banques([...FOND(), l]);
  const fichier = (/** @type {number} */ an, /** @type {any} */ p) => depot.etatEcrire(`base-pieces:lmnp:${an}:${p.cle.split('#')[0]}`, { fichier: p.cle.split('#')[0], nom: 'x.pdf', pieces: [p] });
  await fichier(AN, a); await fichier(AN + 1, b);
  for (const x of [AN - 1, AN, AN + 1]) await depot.etatEcrire(`base-banque:${x}`, { maj: `m${x}`, lignes: bs[x] });
  await depot.etatEcrire(`base-liens:${AN}`, { maj: 'l1', liens: [non(a)] }); await depot.etatEcrire(`base-liens:${AN + 1}`, { maj: 'l2', liens: [lie(b, [l])] });
  return { depot, a, b };
}

test('rangement : la facture de décembre rangée en janvier est dans la liste de l’année ; nombres seulement au robot', async () => {
  const { depot, b } = await base(), r = (await facturesDuPassage(AN, { depot, le: 't1' })).reponse;
  assert.deepEqual(r, { ok: true, etats: { payee: 0, 'payee-ensuite': 1, 'non-payee': 1, 'a-prouver': 0 }, doublons: 0 });
  const x = await depot.etatLire(CLE_FACTURES(AN)); assert.equal(x.le, 't1'); assert.equal(x.lignes.find((/** @type {any} */ y) => y.cle === b.cle).etat, 'payee-ensuite');
  assert.deepEqual(x.sources, { liens: 'l1', liens_suivants: 'l2', banques: [`m${AN - 1}`, `m${AN}`, `m${AN + 1}`] });
});

test('pannes : ancienne liste gardée, raison rendue, le journal garde son résultat', async () => {
  const essai = async (/** @type {(d: any) => any} */ casse) => { const { depot } = await base(); await depot.etatEcrire(CLE_FACTURES(AN), { le: 'ancienne' }); await casse(depot); const r = await facturesDuPassage(AN, { depot }); assert.equal((await depotLu(depot)).le, 'ancienne'); assert.equal(r.valeur, null); return r.reponse; };
  const depotLu = async (/** @type {any} */ d) => d.etat.get(CLE_FACTURES(AN));
  assert.deepEqual(await essai((d) => { d.etat.delete(`base-liens:${AN}`); }), { ok: false, code: 'liens-absents' });
  assert.deepEqual(await essai((d) => { d.etat.delete(`base-banque:${AN}`); }), { ok: false, code: 'banque-absente' });
  assert.deepEqual(await essai((d) => d.etatEcrire(`base-liens:${AN}`, { liens: 'x' })), { ok: false, code: 'forme' });
  assert.deepEqual(await essai((d) => { d.etatLire = async () => { throw new Error('503'); }; }), { ok: false, code: 'lecture-ratee' });
  const lent = await facturesDuPassage(AN, { attente: 5, depot: { ...depotMemoire(), etatLire: () => new Promise(() => {}) } }); assert.deepEqual(lent, { reponse: { ok: false, code: 'trop-long' }, valeur: null });
  // année suivante absente : liste faite, facture à voir
  const { depot } = await base(); for (const c of [`base-liens:${AN + 1}`, `base-banque:${AN + 1}`]) depot.etat.delete(c);
  const r = (await facturesDuPassage(AN, { depot })).reponse; assert.equal(r.ok, true); assert.deepEqual((await depotLu(depot)).lignes.map((/** @type {any} */ x) => x.code), ['banque-suivante-absente', 'sans-lien']);
});

test('lot factures-delai-1 : une liste de 45 secondes entre au journal ; une base muette rend la main à 60 secondes, pas avant', async (t) => {
  const { depot } = await base();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const lire = depot.etatLire.bind(depot), calme = async () => { for (let i = 0; i < 200; i++) await new Promise((ok) => setImmediate(ok)); };
  let premiere = true;
  const lent = facturesDuPassage(AN, { depot: Object.assign(Object.create(depot), { etatLire: async (/** @type {string} */ c) => { if (premiere) { premiere = false; await new Promise((ok) => setTimeout(() => ok(null), 45e3)); } return lire(c); } }) });
  await calme(); t.mock.timers.tick(45e3);
  const r = await lent; assert.equal(r.reponse.ok, true); assert.ok(r.valeur.lignes.length > 0);
  /** @type {any} */ let rendu = null;
  const muet = facturesDuPassage(AN, { depot: Object.assign(Object.create(depot), { etatLire: () => new Promise(() => {}) }) }).then((x) => { rendu = x; });
  await calme(); t.mock.timers.tick(59999); await calme(); assert.equal(rendu, null);
  t.mock.timers.tick(1); await muet; assert.deepEqual(rendu, { reponse: { ok: false, code: 'trop-long' }, valeur: null });
});

test('robot : une ligne de nombres ; une liste non faite est dite sans arrêter le passage', () => {
  const m = (/** @type {any} */ factures) => messageJournalLmnp({ ok: true, factures });
  assert.deepEqual(m({ ok: true, etats: { payee: 4, 'payee-ensuite': 3, 'non-payee': 2, 'a-prouver': 1 } }), { ecart: false, textes: ['factures LMNP : 4 payées, 3 payées l\'année suivante, 2 non payées, 1 à prouver'] });
  assert.deepEqual(m({ ok: false, code: 'forme' }), { ecart: false, textes: ['factures LMNP : liste non faite (forme)'] });
  assert.deepEqual(messageJournalLmnp({ ok: true }).textes, []);
});
