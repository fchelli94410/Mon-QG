// D245 (G7, audit expert-comptable du 15/12/2026 ; Franck 15/12 12 h 21 : « tout chiffre doit avoir une preuve incontestable ») :
// BLOQUANT une dépense payée n'entre dans la trésorerie que si sa pièce est jointe (papier relié au débit par le pointage, ou nommée
// au registre pour une retenue ou un bouton) ou non requise (débit « sans facture » par règle) ; sinon hors trésorerie, « à prouver ».
// Données fictives (année 2031).
import test from 'node:test';
import assert from 'node:assert/strict';
const { cashflowLMNP, pieceDe } = await import('../api/_compta_cashflow.js');

const C = (date, montant, fournisseur, objet, justificatif = '') => ({ date, deductible: montant, montant, ligne: 242, traitement: 'Charge', categorie: 'Gestion', fournisseur, objet, justificatif });
const D = (date, montant, libelle, x = {}) => ({ date, montant, libelle, compte: 'CPT', ...x });
const LUS = Array.from({ length: 11 }, (_, i) => ({ compte: 'CPT', mois: `2031-${String(i + 1).padStart(2, '0')}` }));
// D247 (relecture) : une retenue n'est prouvée que déduite d'un versement relié : chaque retenue des essais a son loyer brut (retenue
// + 1 000 €) et le versement net de 1 000 € du payeur, lu sur le compte des essais
const versementsDe = (charges, re) => { const rs = (charges || []).filter((c) => c && c.traitement === 'Charge' && c.montant > 0 && re.test(`${c.fournisseur || ''} ${c.justificatif || ''}`) && !/[a-z]+\.?-[a-z]+\.?/i.test(String(c.objet || '')));
  return { rec: rs.map((c) => ({ date: c.date, source: c.fournisseur, objet: 'loyer', montant: c.montant + 100000, compte: true })), ent: rs.map((c) => ({ date: /^\d{4}-\d\d$/.test(String(c.date)) ? `${c.date}-20` : c.date, montant: 1000, sens: 'credit', libelle: `VIR ${c.fournisseur}`, compte: 'X' })) }; };
const cf = (charges, lignes) => { const v = versementsDe(charges, /g[ée]rant/i); return cashflowLMNP({ biensCompte: [[/^X$/, /./]], an: 2031, aujourdhui: '2031-12-02', biens: [{ nom: 'A', lignesRecettes: [{ date: '2031-01-10', montant: 1000000, compte: true }, ...v.rec], lignesCharges: charges }], config: [{ nomCourt: 'A', prets: [], _retenu: /g[ée]rant/i }], pointage: { lignes, entrees: [{ date: '2031-01-10', montant: 10000, sens: 'credit', libelle: 'VIR LOCATAIRE', compte: 'X' }, ...v.ent], releves: LUS } }); };

test('pieceDe : jointe / non requise / manquante, jamais supposée', () => {
  const deb = [{ statut: 'justifié', justif: 'f.pdf' }, { statut: 'sans facture', raison: 'frais de la banque' }, { statut: 'à justifier' }, { statut: 'décidé', raison: 'lmnp A' }];
  assert.deepEqual(pieceDe({}, { comment: 'debit', debits: [{ i: 0 }] }, deb), { statut: 'jointe', source: 'f.pdf' });
  assert.equal(pieceDe({}, { comment: 'debit', debits: [{ i: 1 }] }, deb).statut, 'non requise');
  assert.equal(pieceDe({}, { comment: 'debit', debits: [{ i: 2 }] }, deb).statut, 'manquante');
  assert.equal(pieceDe({}, { comment: 'debit', debits: [{ i: 3 }] }, deb).statut, 'manquante');
  assert.equal(pieceDe({}, { comment: 'somme', debits: [{ i: 0 }, { i: 2 }] }, deb).statut, 'manquante', 'une somme : chaque débit a sa pièce');
  assert.deepEqual(pieceDe({ justificatif: 'Relevés gérant' }, { comment: 'retenu' }, deb), { statut: 'jointe', source: 'nommée au registre, pas encore relue : Relevés gérant', nommee: true });
  for (const j of ['MANQUANT', '?', 'Gérant X', 'relevé à trouver']) assert.equal(pieceDe({ justificatif: j }, { comment: 'retenu' }, deb).statut, 'manquante', j);
  const regles = [{ statut: 'sans facture', raison: 'frais', regleAValider: 'k' }, { statut: 'sans facture', raison: 'hors LMNP (facture rangée)', justif: 'f.pdf' }];
  assert.equal(pieceDe({}, { comment: 'debit', debits: [{ i: 0 }] }, regles).statut, 'manquante', 'règle pas validée');
  assert.equal(pieceDe({}, { comment: 'debit', debits: [{ i: 1 }] }, regles).statut, 'manquante', 'hors LMNP');
  assert.equal(pieceDe({}, { comment: 'debit', detail: 'montant nul : rien à payer' }, []).statut, 'non requise');
  assert.equal(pieceDe({ justificatif: ' ' }, { comment: 'bouton' }, deb).statut, 'manquante');
});

test('BLOQUANT : débit sans papier relié = hors trésorerie, dit « payée sans pièce » avec le lien des dépenses à justifier', () => {
  const r = cf([C('2031-04-01', 2000, 'Boutique', 'a'), C('2031-05-01', 3000, 'Magasin', 'b'), C('2031-06-01', 1500, 'Banque', 'frais')],
    [D('2031-04-03', 20, 'CB BOUTIQUE', { statut: 'justifié', justif: 'ticket.pdf' }), D('2031-05-03', 30, 'CB MAGASIN', { statut: 'à justifier' }), D('2031-06-02', 15, 'FRAIS BANQUE', { statut: 'sans facture', raison: 'frais de la banque' })]);
  const b = r.biens[0];
  assert.equal(b.depenses, 2000 + 1500, 'pièce jointe ou non requise : comptées ; pièce manquante : non');
  assert.equal(b.preuve.sansPiece, 1); assert.equal(b.preuve.aProuverPiece, 3000);
  assert.ok(b.horsTresorerie.some((x) => x.sansPiece && x.montant === 3000));
  const d = r.doutes.find((x) => /payée sans pièce/.test(x.texte));
  assert.ok(d && /30,00/.test(d.detail));
  assert.match(d.actions[0].lien, /o=papiers/);
});

test('BLOQUANT : retenue d’un gérant sans pièce nommée au registre = manquante', () => {
  const r = cf([C('2031-09', 36156, 'Gérant X', 'honoraires sept.')], []);
  assert.equal(r.biens[0].depenses, 0);
  assert.equal(r.biens[0].preuve.sansPiece, 1);
});
