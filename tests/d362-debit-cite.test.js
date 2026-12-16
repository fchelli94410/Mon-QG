// D362 (16/12/2026) : débit cité au registre (« Débit SG 13/07 « MARCHAND » 5,99 ») = lu sur le relevé de cette banque, au centime,
// daté de JJ/MM à 5 jours après, un seul possible ; lignes qui citent un même débit = un groupe (part d'un débit). Noms fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { relierPaiements, pieceAchatNommee } = await import('../api/_compta_paiements.js');
const deb = (montant, date, compte = 'Société Générale', lib = 'CARTE X1 MARCHAND', extra = {}) => ({ date, montant, sens: 'debit', libelle: lib, compte, statut: 'sans facture', defaut: true, ...extra });
const l = (id, montant, remarque, extra = {}) => ({ id, bien: 'B', date: '2031-07-11', fournisseur: 'Fournisseur Z', objet: 'Achat (ticket)', montant, justificatif: 'Rangé', remarque, ...extra });

test('BLOQUANT D362 : débit cité (banque, date, montant) = payé ; sans montant écrit = TTC de la ligne', () => {
  const m = relierPaiements({ lignes: [l('a', 599, 'Débit SG 13/07 « XYZ » 5,99.'), l('b', 1295, 'rapprochement : carte SG 11/07')], debits: [deb(5.99, '2031-07-13'), deb(12.95, '2031-07-13'), deb(5.99, '2031-07-20')], an: 2031 });
  assert.equal(m.get('a').comment, 'somme'); assert.equal(m.get('a').debits[0].date, '2031-07-13');
  assert.equal(m.get('b').comment, 'somme'); assert.match(m.get('b').detail, /débit cité/);
});

test('BLOQUANT D362 : groupe (appel + avoir = un débit ; 3 factures = 2 débits sur 2 banques) et part d\'un débit', () => {
  const L = [l('a', 127256, 'Débit BRED 14/05 « sdc 144 x » 963,34', { date: '2031-04-24' }), l('b', -30922, 'dans le débit BRED 14/05 963,34', { date: '2031-05-14' }),
    l('c', 628, '6,28 + 86,09 − 12,00 = 80,37 = SG 25,88 + bunq 17/09 54,49 (SG carte 09/07 25,88)', { date: '2031-07-21' }), l('d', 8609, 'SG 09/07 25,88 + bunq 17/09 54,49', { date: '2031-08-21' }), l('e', -1200, 'prélevé bunq 17/09 54,49', { date: '2031-08-30' }),
    l('f', 3389, 'Avis 116,82, débit bunq 05/10 116,82', { date: '2031-10-05' })];
  const D = [deb(963.34, '2031-05-14', 'BRED'), deb(25.88, '2031-07-09'), deb(54.49, '2031-09-17', 'bunq C'), deb(116.82, '2031-10-05', 'bunq M')];
  const m = relierPaiements({ lignes: L, debits: D, an: 2031 });
  for (const id of 'abcdef') assert.equal(m.get(id).comment, 'somme', id);
  assert.equal(m.get('c').debits.length, 2); assert.match(m.get('f').detail, /part d'un débit/);
});

test('BLOQUANT D362 : débit introuvable, deux possibles, autre banque, somme des lignes > débits, remboursement → rien', () => {
  const r = (lignes, debits) => relierPaiements({ lignes, debits, an: 2031 });
  assert.notEqual(r([l('a', 599, 'Débit SG 13/07 5,99')], [deb(5.99, '2031-07-30')]).get('a').comment, 'somme');
  assert.notEqual(r([l('a', 599, 'Débit SG 13/07 5,99')], [deb(5.99, '2031-07-13'), deb(5.99, '2031-07-14')]).get('a').comment, 'somme');
  assert.notEqual(r([l('a', 599, 'Débit SG 13/07 5,99')], [deb(5.99, '2031-07-13', 'BRED')]).get('a').comment, 'somme');
  assert.notEqual(r([l('a', 700, 'Débit SG 13/07 5,99')], [deb(5.99, '2031-07-13')]).get('a').comment, 'somme');
  assert.notEqual(r([l('a', 599, 'SG 13/07 5,99 remboursé')], [deb(5.99, '2031-07-13')]).get('a').comment, 'somme');
  assert.notEqual(r([l('a', 599, 'remboursement SG 13/07 5,99')], [deb(5.99, '2031-07-13')]).get('a').comment, 'somme');
});

test('BLOQUANT D362 : pièce nommée : bon de livraison ; « Rangé » si l\'objet nomme le ticket', () => {
  assert.ok(pieceAchatNommee({ justificatif: 'Bon de livraison X 07.09' }));
  assert.ok(pieceAchatNommee({ justificatif: 'Rangé', objet: 'Kit (ticket dans « Achats »)' }));
  assert.ok(!pieceAchatNommee({ justificatif: 'Rangé', objet: 'Kit' }));
  assert.ok(!pieceAchatNommee({ justificatif: 'Rangé', objet: 'Kit (sans ticket)' }));
  assert.ok(!pieceAchatNommee({ justificatif: 'Rangé', objet: 'Kit, ticket perdu' }));
});

test('BLOQUANT D362 : pièce d\'un groupe cité aux débits mêlés (justifié + décidé) = jointe si la ligne nomme sa pièce ; sinon manquante', async () => {
  const { pieceDe } = await import('../api/_compta_cashflow.js');
  const D = [{ statut: 'justifié', justif: 'LMNP31/B/f.pdf' }, { statut: 'décidé', raison: 'lmnp B' }];
  const pay = { comment: 'somme', detail: 'débit cité au registre (3 ligne(s) = 2 débit(s))', debits: [{ i: 0 }, { i: 1 }] };
  assert.equal(pieceDe({ justificatif: 'LMNP31/B/facture.pdf' }, pay, D).statut, 'jointe');
  assert.equal(pieceDe({ justificatif: 'Relevé' }, pay, D).statut, 'manquante');
  assert.equal(pieceDe({ justificatif: 'LMNP31/B/facture.pdf' }, { ...pay, detail: 'autre' }, D).statut, 'manquante');
});

test('BLOQUANT D362 : « 45,59 + 45,59 + 45,59 » = trois débits identiques, ni plus ni moins', () => {
  const c = l('a', 13677, 'débits SG 30/03 45,59 + 45,59 + 45,59');
  const trois = [deb(45.59, '2031-03-31'), deb(45.59, '2031-03-31'), deb(45.59, '2031-03-31')];
  assert.equal(relierPaiements({ lignes: [c], debits: trois, an: 2031 }).get('a').debits.length, 3);
  assert.notEqual(relierPaiements({ lignes: [c], debits: trois.slice(0, 2), an: 2031 }).get('a').comment, 'somme');
  assert.notEqual(relierPaiements({ lignes: [c], debits: [...trois, deb(45.59, '2031-04-01')], an: 2031 }).get('a').comment, 'somme');
});

test('BLOQUANT D362 : date de carte puis date du relevé = un seul débit ; date sans montant non trouvée = ignorée', () => {
  const m = relierPaiements({ lignes: [l('a', 947, 'débit SG 25/07 « X » 9,47 ; lu : SG 27/07 « CARTE 25/07 X » 9,47 ; relevé SG du 22/04 p. 3')], debits: [deb(9.47, '2031-07-27')], an: 2031 });
  assert.equal(m.get('a').comment, 'somme'); assert.equal(m.get('a').debits.length, 1);
});
