// Lot factures-etat-2 (étape 77, 28/12/2026) : un essai au moins par cas de docs/lancements/LOT-factures-etat-2.json.
// Vendeurs, dates, montants et numéros inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { facturesEtat } from '../compta/preuves/factures-etat.js';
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
/** toute la ligne d'une seule facture */
const ligne = (/** @type {any} */ p, /** @type {any} */ lien, /** @type {any[]} */ lignes = [], o = {}) => /** @type {any} */ (liste([p], lien ? [lien] : [], lignes, o).lignes[0]);
const OCR = { montant_verifie: false, montant_ocr: true };

test('un seul débit au montant et au nom entier du vendeur : payée, ou payée l’année suivante ; montant lu par reconnaissance de caractères confirmé', () => {
  const p = P('2031-05-02', 1200, OCR), l = L('2031-05-20', -1200, 'PRLV ZORBEK CLIENTS'), x = ligne(p, non(p), [l]);
  assert.deepEqual([x.etat, x.code, x.paiement.lignes, x.papier], ['payee', 'banque', [l.id], undefined]);
  assert.equal(x.raison, 'payée le 20/05/2031, montant lu par reconnaissance de caractères, seul débit lu à ce montant et à ce nom (nom d’un seul mot)');
  const q = P('2031-12-23', 1200, OCR), s = L('2032-01-08', -1200, 'PRLV ZORBEK'), y = ligne(q, non(q, 'vendeur-absent-libelle'), [s]);
  assert.deepEqual([y.etat, y.paiement.lignes, y.paiement.date], ['payee-ensuite', [s.id], '2032-01-08'], 'facture de décembre payée en janvier');
  assert.deepEqual(dit(p, non(p), [l, L('2031-05-25', 1200, 'REJET')]), ['a-prouver', 'remboursement-possible'], 'crédit égal : comme une facture reliée');
});

test('débit seul refusé : autre débit égal à toute date, déjà pris, avant la facture, trop tard, autre pièce égale, avoir, deux factures', () => {
  const p = P('2031-05-02'), l = L('2031-05-20', -1200, 'PRLV ZORBEK'), non2 = (/** @type {any[]} */ ls, o = {}) => dit(p, non(p), ls, o);
  assert.deepEqual(non2([l]), ['payee', 'banque']);
  for (const d of ['2030-11-20', '2031-01-20', '2031-11-20', '2032-04-20']) assert.deepEqual(non2([l, L(d, -1200, 'PRLV ZORBEK')])[0], 'a-prouver', `abonnement : ${d}`);
  assert.deepEqual(non2([L('2031-04-20', -1200, 'PRLV ZORBEK')]), ['a-prouver', 'debit-avant-facture']);
  assert.deepEqual(non2([L('2031-09-20', -1200, 'PRLV ZORBEK')]), ['a-prouver', 'debit-au-montant'], 'après le délai');
  const q = P('2031-03-02', 1200, { type: 'ticket', domaine: 'perso' });
  assert.equal(liste([p, q], [non(p), lie(q, [l])], [l]).lignes[0].etat, 'a-prouver', 'débit déjà pris');
  for (const o of [{ type: 'ticket' }, { domaine: 'perso' }, { vendeur: 'Zorbek Sud' }]) { const r = P('2029-03-02', 1200, o); assert.equal(liste([p, r], [non(p)], [l]).lignes[0].etat, 'a-prouver', JSON.stringify(o)); }
  const a = P('2031-05-10', -300, { type: 'avoir' }); assert.equal(liste([p, a], [non(p)], [l]).lignes[0].etat, 'a-prouver', 'avoir du même vendeur');
  // deux vendeurs écrits autrement, un seul débit qui porte les deux noms : aucune des deux n'est payée
  const u = P('2031-05-03', 1200, { vendeur: 'Kiosque' }), d = L('2031-05-20', -1200, 'PRLV ZORBEK KIOSQUE');
  assert.deepEqual(liste([p, u], [non(p), non(u)], [d]).lignes.map((x) => x.etat), ['a-prouver', 'a-prouver']);
});

test('nom du vendeur : tous ses mots, en mots entiers ; alias de la configuration ou autre virement au même compte ; jamais un mot sur deux ni un sigle', () => {
  const v = (/** @type {string} */ vendeur, /** @type {any[]} */ ls, o = {}) => { const p = P('2031-05-02', 1200, { vendeur }); return dit(p, non(p, 'vendeur-absent-libelle'), ls, o)[0]; };
  assert.equal(v('Plomberie Zorbek', [L('2031-05-20', -1200, 'VIR PLOMBERIE ZORBEK')]), 'payee');
  assert.equal(v('Plomberie Zorbek', [L('2031-05-20', -1200, 'VIR PLOMBERIE KIOSQUE')]), 'a-prouver', 'même métier, autre nom');
  assert.equal(v('Zorbek', [L('2031-05-20', -1200, 'VIR ZORBEKIAN')]), 'a-prouver', 'début d’un mot plus long');
  assert.equal(v('Z.R.K Travaux', [L('2031-05-20', -1200, 'VIR ZRK INTERVENTION')]), 'a-prouver', 'sigle');
  const alias = { e: { alias: [{ vendeur: 'zorbek', libelle: ['grand kiosque'], source: 'essai inventé, vendeur au nom de banque différent' }] } };
  assert.equal(v('Zorbek', [L('2031-05-20', -1200, 'PRLV GRAND KIOSQUE')], alias), 'payee'); assert.equal(v('Zorbek', [L('2031-05-20', -1200, 'PRLV GRAND MAGASIN')], alias), 'a-prouver');
  const vir = (/** @type {string} */ d, /** @type {number} */ m, /** @type {string} */ nom, cpt = '11112222333') => L(d, m, `VIR EUROPEEN EMIS | POUR: ${nom} | 20 05 BQ 99999 CPT ${cpt} | REF: 1 | CHEZ: ZZZZFRPP`); // inventé
  assert.equal(v('Zorbek Ville', [vir('2031-05-20', -1200, 'ZORBEK'), vir('2031-02-20', -700, 'ZORBEK VILLE')]), 'payee', 'nom entier sur un autre virement au même compte');
  assert.equal(v('Zorbek Ville', [vir('2031-05-20', -1200, 'ZORBEK'), vir('2031-02-20', -700, 'ZORBEK VILLE', '44445555666')]), 'a-prouver', 'autre compte'); // inventé
});

test('débit au montant sans le nom : cité, jamais pris ; chèque : copie du chèque demandée avec sa date', () => {
  const p = P('2031-05-02', 1200, OCR), x = ligne(p, non(p), [L('2031-05-20', -1200, 'CARTE RETRAIT DAB')]);
  assert.deepEqual([x.etat, x.code], ['a-prouver', 'montant-a-verifier']);
  const q = P('2031-05-02'), r = ligne(q, non(q), [L('2031-05-20', -1200, 'CARTE RETRAIT DAB')]); assert.deepEqual([r.etat, r.code, r.debit.date], ['a-prouver', 'debit-au-montant', '2031-05-20']);
  for (const y of [p, q]) { const c = ligne(y, non(y), [L('2031-06-03', -1200, 'CHEQUE 77')]); assert.deepEqual([c.etat, c.code, c.papier], ['a-prouver', 'cheque-au-montant', 'copie du chèque du 03/06/2031']); }
});

test('lien refusé pour ambiguïté ou référence de paiement : à prouver même avec un débit au nom et au montant ; papier : la commande', () => {
  for (const c of ['ambigu-ref-paiement', 'ref-paiement-aucune-ligne', 'ambigu-nombre-lignes']) {
    const p = P('2031-05-02'), x = ligne(p, non(p, c), [L('2031-05-20', -1200, 'CB ZORBEK')]); assert.deepEqual([x.etat, x.code], ['a-prouver', `lien-${c}`]);
    assert.equal(/commande/.test(x.papier), c.includes('ref-paiement'));
  }
});

test('date de prélèvement imprimée : quatre jours d’écart acceptés, pas cinq', () => {
  const e = (/** @type {string} */ preleve_le) => { const p = P('2031-05-02', 1200, { preleve_le }); return dit(p, non(p), [L('2031-05-20', -1200, 'PRLV ZORBEK')])[0]; };
  assert.deepEqual(['2031-05-16', '2031-05-24', '2031-05-15', '2031-05-25', 'illisible'].map(e), ['payee', 'payee', 'a-prouver', 'a-prouver', 'a-prouver']);
});

test('payée puis remboursée en entier chez le même commerçant : dite, jamais une dette', () => {
  const p = P('2031-05-02'), l = L('2031-05-04', -1200, 'CARTE X11 03/05 ZORBEK SARL | INTERNET'), c = L('2031-05-20', 1200, 'CARTE X11 REMBT 19/05 ZORBEK SARL | INTERNET'), x = ligne(p, lie(p, [l]), [l, c]);
  assert.deepEqual([x.etat, x.code, x.raison, x.remboursement], ['payee', 'remboursee', 'payée le 04/05/2031, remboursée en entier le 20/05/2031', { date: '2031-05-20', ligne: c.id }]);
});

test('remboursement douteux : prélèvement, rejet, libellé muet, autre commerçant, deux crédits, deux débits égaux, deux factures, crédit pris, payée l’année suivante', () => {
  const p = P('2031-05-02'), D = 'CARTE X11 03/05 ZORBEK SARL', R = 'CARTE X11 REMBT 19/05 ZORBEK SARL', l = L('2031-05-04', -1200, D), c = L('2031-05-20', 1200, R);
  const doute = (/** @type {any} */ debit, /** @type {any[]} */ suite, /** @type {string} */ dit_) => { const x = ligne(p, lie(p, [debit]), [debit, ...suite]); assert.deepEqual([x.etat, x.code, x.papier], ['a-prouver', 'remboursement-possible', 'avis de rejet ou avoir'], dit_); };
  assert.equal(ligne(p, lie(p, [l]), [l, c]).code, 'remboursee');
  doute(L('2031-05-04', -1200, 'PRLV ZORBEK SARL'), [L('2031-05-08', 1200, 'REMBT PRLV ZORBEK SARL')], 'prélèvement');
  doute(l, [L('2031-05-08', 1200, 'CARTE X11 REJET REMBT 07/05 ZORBEK SARL')], 'rejet');
  doute(l, [L('2031-05-08', 1200, D)], 'libellé muet');
  doute(l, [L('2031-05-08', 1200, 'CARTE X11 REMBT 07/05 KIOSQUE SARL')], 'autre commerçant');
  doute(l, [c, L('2031-05-28', 1200, R)], 'deux crédits');
  for (const d of ['2031-01-10', '2031-05-10', '2032-03-10']) doute(l, [c, L(d, -1200, D)], `autre débit égal ${d}`);
  const a = P('2031-05-02', 700), b = P('2031-05-02', 500); // un paiement pour deux factures
  assert.deepEqual(liste([a, b], [lie(a, [l], 'groupe'), lie(b, [l], 'groupe')], [l, c]).lignes.map((x) => x.code), ['remboursement-possible', 'remboursement-possible']);
  const av = P('2031-05-19', -1200, { type: 'avoir', vendeur: 'Kiosque' }); assert.equal(liste([p, av], [lie(p, [l]), lie(av, [c])], [l, c]).lignes[0].code, 'remboursement-possible', 'crédit relié à une autre pièce');
  const q = P('2031-12-28'), s = L('2032-01-04', -1200, D), t = L('2032-01-20', 1200, R); assert.deepEqual(dit(q, null, [s, t], { suite: [lie(q, [s])] }), ['a-prouver', 'remboursement-possible'], 'année suivante');
});

test('commission de plateforme : à prouver avec son papier, avec ou sans débit à son nom', () => {
  for (const ls of [[], [L('2031-05-20', -1200, 'PRLV PLATEO')]]) { const p = P('2031-05-02', 1200, { vendeur: 'Plateo B.V.' }), x = ligne(p, non(p), ls); assert.deepEqual([x.etat, x.code], ['a-prouver', 'plateforme']); assert.match(x.papier, /relevé des versements/); }
});

test('chaque ligne à prouver nomme son papier ; un motif nouveau a le papier général ; une ligne payée n’en a pas', () => {
  const pap = (/** @type {any} */ o, code = 'aucune-ligne-au-montant') => { const p = P('2031-05-02', 1200, o); return ligne(p, non(p, code)).papier; };
  assert.match(pap({ type: 'appel-fonds' }), /syndic/); assert.match(pap({ bien: 'bien-gere' }), /gérant/); assert.match(pap({ remarque: 'facture acquittée' }), /^preuve du paiement/); assert.match(pap({ montant: null }), /lisible/); assert.match(pap({ date: null }), /lisible/);
  assert.match(pap({}, 'motif-jamais-vu'), /^preuve du paiement/);
  const g = P('2031-05-02'); assert.match(ligne(g, { piece: g.cle, ligne: null, gerant: { source: 'g', faits: ['f1'], part: 400, reste: 800 }, regle: 'gerant', raison: null }, []).papier, /gérant/);
  const k = P('2031-05-02'), e = L('2031-05-20', -300, 'PRLV ZORBEK'); assert.match(ligne(k, lie(k, [e], 'contrat'), [e]).papier, /échéancier/);
  const a = P('2031-05-02', 1200, { numero: 'F-7' }), b = { ...P('2031-05-02', 900), empreinte_fichier: a.empreinte_fichier }; assert.match(String(liste([a, b], [non(a), non(b)]).lignes[0].papier), /lisible/);
});

test('relevés de l’année d’avant pas lus : dit dans la raison et le papier dès que les soixante jours d’avant la touchent, jamais sur une facture déjà reliée', () => {
  const sans = { sans: [AN - 1] }, muet = (/** @type {string} */ d, o = {}) => { const p = P(d, 1200, { remarque: 'facture acquittée' }); return ligne(p, non(p), [], o); };
  assert.match(muet('2031-03-01', sans).raison, /relevés de banque de 2030 pas lus/); assert.match(muet('2031-03-01', sans).papier, /relevés de banque de 2030/);
  assert.doesNotMatch(muet('2031-03-02', sans).raison, /2030/); assert.doesNotMatch(muet('2031-02-01').raison, /2030/);
  const p = P('2031-01-20'), l = L('2031-01-25', -1200, 'CB ZORBEK'); assert.equal(ligne(p, lie(p, [l]), [l], sans).raison, 'payée le 25/01/2031');
  const s = ligne(p, non(p), [l], sans); assert.equal(s.etat, 'payee'); assert.match(s.raison, /relevés de banque de 2030 pas lus/);
});

test('débit seul mais relevés trop courts, troués ou arrêtés moins de 35 jours après lui : à prouver, compte nommé', () => {
  const p = P('2031-05-02'), l = L('2031-06-25', -1200, 'PRLV ZORBEK'), f = FOND(), e = (/** @type {any[]} */ fond) => ligne(p, non(p), [l], { fond });
  assert.equal(e(f).etat, 'payee');
  const court = e([...f.filter((x) => x.date < '2031-07-01'), L('2031-07-10', -5)]); assert.deepEqual([court.etat, court.code], ['a-prouver', 'releves-trop-courts']); assert.match(court.raison, /B1/);
  assert.equal(e(f.filter((x) => x.date < '2031-05-01' || x.date > '2031-06-20')).code, 'releves-troues');
  assert.equal(ligne(p, non(p), [l], { sans: [AN + 1] }).etat, 'a-prouver', 'année suivante pas lue');
});

test('somme des états = factures listées ; le robot dit « à prouver »', () => {
  const p = P('2031-05-02'), q = P('2031-06-02', 900), l = L('2031-05-20', -1200, 'PRLV ZORBEK'), r = liste([p, q], [non(p), non(q, 'ambigu-ref-paiement')], [l]);
  assert.deepEqual(r.etats, { payee: 1, 'payee-ensuite': 0, 'non-payee': 0, 'a-prouver': 1 });
  assert.deepEqual(messageJournalLmnp({ ok: true, factures: { ok: true, etats: r.etats } }).textes, ['factures LMNP : 1 payées, 0 payées l\'année suivante, 0 non payées, 1 à prouver']);
});
