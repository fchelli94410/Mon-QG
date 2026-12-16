// D222 (coordinateur pour Franck, 15/12/2026) : BLOQUANT « trésorerie = argent réellement passé sur les relevés ». Une charge du
// registre n'entre dans la trésorerie que reliée à son paiement lu (débit du même montant, retenue d'un gérant ou d'une plateforme,
// somme de débits du même fournisseur) ou par un bouton ; sinon elle sort de la trésorerie (dite, avec 2 boutons) et reste au
// résultat. Les écritures sans argent (extourne…) n'y entrent jamais (D216). Données fictives (année 2031).
import test from 'node:test';
import assert from 'node:assert/strict';
const BCX = [[/^X$/, /./]]; // D247 : compte « X » des essais attitré à tous les biens (loyers encaissés dessus)
const { cashflowLMNP, empreintePoint } = await import('../api/_compta_cashflow.js');
const P = await import('../api/_compta_paiements.js');
const { LMNP } = await import('../api/_config.js');

const C = (date, montant, fournisseur, objet = '', justificatif = '') => ({ date, deductible: montant, montant, ligne: 242, traitement: 'Charge', categorie: 'Gestion', fournisseur, objet, justificatif });
const D = (date, montant, libelle, sens) => ({ date, montant, libelle, compte: 'CPT', statut: 'justifié', justif: 'piece.pdf', ...(sens ? { sens } : {}) });
const LUS = Array.from({ length: 11 }, (_, i) => ({ compte: 'CPT', mois: `2031-${String(i + 1).padStart(2, '0')}` })); // relevés lus de janvier à novembre
const RETENU = /plateforme|g[ée]rant/i;
// D247 (relecture) : une retenue n'est prouvée que déduite d'un versement relié : chaque retenue des essais a son loyer brut (retenue
// + 1 000 €) et le versement net de 1 000 € du payeur, lu sur le compte des essais
const versementsDe = (charges, re) => { const rs = (charges || []).filter((c) => c && c.traitement === 'Charge' && c.montant > 0 && re.test(`${c.fournisseur || ''} ${c.justificatif || ''}`) && !/[a-z]+\.?-[a-z]+\.?/i.test(String(c.objet || '')));
  return { rec: rs.map((c) => ({ date: c.date, source: c.fournisseur, objet: 'loyer', montant: c.montant + 100000, compte: true })), ent: rs.map((c) => ({ date: /^\d{4}-\d\d$/.test(String(c.date)) ? `${c.date}-20` : c.date, montant: 1000, sens: 'credit', libelle: `VIR ${c.fournisseur}`, compte: 'X' })) }; };
const cf = (charges, lignes, regles = []) => { const v = versementsDe(charges, RETENU); return cashflowLMNP({ biensCompte: BCX, an: 2031, aujourdhui: '2031-12-02', biens: [{ nom: 'A', lignesRecettes: [{ date: '2031-01-10', montant: 1000000, compte: true }, ...v.rec], lignesCharges: charges }], config: [{ nomCourt: 'A', prets: [], _retenu: RETENU }], pointage: { lignes, entrees: [{ date: '2031-01-10', montant: 10000, sens: 'credit', libelle: 'VIR LOCATAIRE', compte: 'X' }, ...v.ent], releves: LUS }, regles }); }; // D247 : le loyer est encaissé

test('BLOQUANT : factures saisies sans aucun débit lu = hors trésorerie (comptées au résultat), dites avec 2 boutons', () => {
  const factures = Array.from({ length: 10 }, (_, i) => C('2031-10-30', 30000 + i, 'Conciergerie du coin', `ménage mois ${i + 1}`));
  const r = cf([...factures, C('2031-03-02', 5000, 'Magasin', 'achat')], [D('2031-03-05', 50, 'CB MAGASIN')]);
  const b = r.biens[0];
  assert.equal(b.depenses, 5000, 'seule la dépense débitée compte');
  assert.equal(b.horsTresorerie.filter((x) => x.sansDebit).length, 10);
  const d = r.doutes.find((x) => /10 dépenses sans débit lu/.test(x.texte));
  assert.ok(d, 'le point est dit');
  assert.deepEqual(d.actions.map((a) => a.libelle), ['Payées autrement : les compter', 'Pas payées : hors trésorerie']);
});

test('BLOQUANT : retenue d’un gérant ou d’une plateforme = argent parti (loyer compté brut), sans débit', () => {
  const r = cf([C('2031-09', 36156, 'Gérant X', 'honoraires', 'Relevés gérant'), C('2031-09', 284644, 'Plateforme', 'commissions', 'Factures plateforme')], []);
  assert.equal(r.biens[0].depenses, 36156 + 284644);
});

test('BLOQUANT : débit au centime dans la fenêtre ; un débit ne paie qu’une ligne ; avoir relié à un crédit ; trop loin = non', () => {
  const r = cf([C('2031-04-01', 2000, 'Boutique', 'a'), C('2031-04-02', 2000, 'Boutique', 'b'), C('2031-05-01', -1500, 'Boutique', 'avoir'), C('2031-02-01', 7000, 'Loin', 'x')],
    [D('2031-04-03', 20, 'CB BOUTIQUE'), D('2031-05-04', 15, 'AVOIR BOUTIQUE', 'credit'), D('2031-06-30', 70, 'CB LOIN')]);
  const b = r.biens[0];
  assert.equal(b.depenses, 2000 - 1500, 'une des deux lignes de 20 € a son débit, l’avoir son crédit');
  assert.equal(b.horsTresorerie.filter((x) => x.sansDebit).length, 2, 'la 2e ligne de 20 € et celle débitée 5 mois plus tard');
});

test('somme de débits du même fournisseur depuis janvier (ligne qui regroupe des mois)', () => {
  const lignes = Array.from({ length: 10 }, (_, i) => D(`2031-${String(i + 1).padStart(2, '0')}-05`, 24.46, 'PRLV BOXNET INTERNET'));
  const r = cf([C('2031-10', 24460, 'BoxNet', 'Box janv.-oct. (10 x 24,46)')], lignes);
  assert.equal(r.biens[0].depenses, 24460);
  assert.equal(r.biens[0].horsTresorerie.length, 0);
});

test('boutons : « payées autrement » les recompte, « pas payées » les laisse dehors sans plus rien demander', () => {
  const c = C('2031-10-30', 30000, 'Conciergerie du coin', 'ménage', 'Facture F-1.pdf');
  const k = P.cleLigne(c);
  const paye = cf([c], [], [{ empreinte: empreintePoint('A', `paye_autrement ${k}`, '2031'), statut: 'regle' }]);
  assert.equal(paye.biens[0].depenses, 30000);
  assert.equal(paye.doutes.filter((d) => !/loyer/.test(d.texte)).length, 0);
  const non = cf([c], [], [{ empreinte: empreintePoint('A', `pas_paye ${k}`, '2031'), statut: 'regle' }]);
  assert.equal(non.biens[0].depenses, 0);
  assert.equal(non.biens[0].horsTresorerie[0].nonPaye, true);
  assert.equal(non.doutes.filter((d) => !/loyer/.test(d.texte)).length, 0, 'réglé : plus de question');
});

test('BLOQUANT : extourne jamais en trésorerie, même avec un crédit du même montant ; relevés non lus = rien retiré ; année close non touchée', () => {
  const ext = C('2031-01-01', -103200, 'Cabinet', 'Extourne FNP honoraires');
  assert.equal(cf([ext], [D('2031-01-03', 1032, 'VIR CABINET', 'credit')]).biens[0].depenses, 0);
  const sans = cashflowLMNP({ biensCompte: BCX, an: 2031, aujourdhui: '2031-12-02', biens: [{ nom: 'A', lignesRecettes: [], lignesCharges: [C('2031-03-02', 5000, 'Magasin')] }], config: [{ nomCourt: 'A', prets: [] }], pointage: null });
  assert.equal(sans.biens[0].depenses, 5000, 'pointage non lu : dit par son alerte, rien retiré sans preuve');
  const close = cashflowLMNP({ biensCompte: BCX, an: 2031, aujourdhui: '2032-03-02', close: true, biens: [{ nom: 'A', lignesRecettes: [], lignesCharges: [C('2031-03-02', 5000, 'Magasin')] }], config: [{ nomCourt: 'A', prets: [] }], pointage: { lignes: [] } });
  assert.equal(close.biens[0].depenses, 5000, 'année close : trésorerie figée (liasse), pas retouchée');
});

test('réglages : payeurs qui se paient sur leurs versements écrits en config (jamais dans le code)', () => {
  assert.ok(LMNP.cashflow.retenuSurVersement instanceof RegExp);
  assert.ok(!/booking|cleerz|airbnb/i.test(P.relierPaiements.toString()), 'aucun payeur écrit dans le code');
});

test('BLOQUANT : relevé des 30 jours suivants pas encore lu = ligne gardée (rien retiré sans preuve), dite « à vérifier »', () => {
  const r = cashflowLMNP({ biensCompte: BCX, an: 2031, aujourdhui: '2031-12-02', biens: [{ nom: 'A', lignesRecettes: [], lignesCharges: [C('2031-11-20', 30000, 'Conciergerie du coin')] }], config: [{ nomCourt: 'A', prets: [] }], pointage: { lignes: [], releves: LUS } });
  assert.equal(r.biens[0].depenses, 30000, 'décembre non lu : pas de preuve de non-paiement');
  assert.ok(r.doutes.some((d) => /à vérifier au prochain relevé/.test(d.texte) && d.auto));
});

test('BLOQUANT : un débit de prêt ou un montant rond d’une autre dépense ne paie jamais une facture', () => {
  const pret = { banque: 'B', compte: 'CPT', numero: 'N9', libelle: /ECH PRET N9/, source: 'tableau' };
  const r = cashflowLMNP({ biensCompte: BCX, an: 2031, aujourdhui: '2031-12-02', biens: [{ nom: 'A', lignesRecettes: [], lignesCharges: [C('2031-03-02', 45678, 'Plombier'), C('2031-04-02', 30000, 'Peintre')] }], config: [{ nomCourt: 'A', prets: [pret] }],
    pointage: { lignes: [D('2031-03-05', 456.78, 'ECH PRET N9'), D('2031-04-05', 300, 'CB SUPERMARCHE')], releves: LUS } });
  assert.equal(r.biens[0].depenses, 0, 'aucune des deux factures n’est payée par ces débits');
  assert.equal(r.biens[0].pret, 45678, 'le débit reste la mensualité du prêt');
});

test('somme des lignes = chiffre, familles = dépenses, et le résultat garde la ligne sortie de la trésorerie', () => {
  const r = cf([C('2031-03-02', 5000, 'Magasin'), C('2031-10-30', 30000, 'Conciergerie du coin')], [D('2031-03-05', 50, 'CB MAGASIN')]);
  const b = r.biens[0];
  assert.equal(b.detail.filter((x) => x.k === 'depenses').reduce((a, x) => a + x.montant, 0), b.depenses);
  assert.equal(b.familles.reduce((a, f) => a + f.montant, 0), b.depenses);
  assert.ok(b.horsTresorerie.some((x) => x.sansDebit && x.montant === 30000));
});

test('ligne Mixte : relié au montant TTC débité, compté pour sa part déductible', () => {
  const m = { ...C('2031-03-02', 6410, 'Magasin'), montant: 10000 };
  assert.equal(cf([m], [D('2031-03-05', 100, 'CB MAGASIN')]).biens[0].depenses, 6410);
});

test('plus de 24 lignes sans débit : boutons sur 24 lignes (limite du serveur), le reste dit', () => {
  const r = cf(Array.from({ length: 30 }, (_, i) => C('2031-05-02', 1001 + i, 'Conciergerie du coin', `m${i}`)), []);
  const d = r.doutes.find((x) => /sans débit lu/.test(x.texte));
  assert.equal(d.actions[0].regle.empreintes.length, 24);
  assert.match(d.auto, /24 premières/);
});

test('BLOQUANT D224 : chaque trésorerie dit sur quoi elle est arrêtée (dépenses prouvées, montant à prouver, loyers pas rapprochés)', () => {
  const r = cf([C('2031-04-01', 2000, 'Boutique', 'a'), C('2031-10-30', 30000, 'Conciergerie du coin', 'ménage'), C('2031-09', 36156, 'Gérant X', 'honoraires', 'Relevés gérant')],
    [D('2031-04-03', 20, 'CB BOUTIQUE')]);
  const p = r.biens[0].preuve;
  assert.deepEqual(p, { depensesProuvees: 2, depensesAVerifier: 0, aVerifierLignes: [], aProuver: 30000, lignesAProuver: 1, sansPiece: 0, piecesNommees: 1, aProuverPiece: 0, blocs: 0, enBloc: 0, loyersRapproches: true, loyersRelies: 2, loyersARapprocher: 0, montantARapprocher: 0, soldes: { justes: 0, ecarts: 0, nonLus: 0 } });
  assert.equal(r.total.preuve.depensesProuvees, 2);
  assert.equal(r.total.preuve.aProuver, 30000);
  assert.equal(r.total.preuve.loyersRapproches, true, 'loyer relié à son crédit (D247)');
});

test('D247 : le loyer est relié à un crédit des « entrees » du pointage (pas des lignes de dépenses)', () => {
  const r = cashflowLMNP({ biensCompte: BCX, an: 2031, aujourdhui: '2031-12-02', biens: [{ nom: 'A', lignesRecettes: [{ date: '2031-01-10', montant: 1000000, compte: true }], lignesCharges: [] }], config: [{ nomCourt: 'A', prets: [], _retenu: RETENU }], pointage: { lignes: [], entrees: [{ date: '2031-01-12', montant: 10000, sens: 'credit', libelle: 'VIR LOCATAIRE', compte: 'X' }], releves: LUS }, regles: [] });
  assert.equal(r.biens[0].preuve.loyersRelies, 1);
  assert.equal(r.biens[0].preuve.loyersARapprocher, 0);
});

test('BLOQUANT D247 : loyer sans crédit lu = hors trésorerie, « à prouver », bouton « encaissé autrement » le recompte', async () => {
  const { cleLigne } = await import('../api/_compta_paiements.js');
  const rec = { date: '2031-01-10', montant: 1000000, compte: true, source: 'Locataire', objet: 'Loyer' };
  const base = (regles) => cashflowLMNP({ biensCompte: BCX, an: 2031, aujourdhui: '2031-12-02', biens: [{ nom: 'A', lignesRecettes: [rec], lignesCharges: [] }], config: [{ nomCourt: 'A', prets: [], _retenu: RETENU }], pointage: { lignes: [], entrees: [], releves: LUS }, regles });
  const r = base([]);
  assert.equal(r.biens[0].loyers, 0);
  assert.equal(r.biens[0].preuve.loyersARapprocher, 1);
  assert.equal(r.biens[0].horsTresorerie[0].sansCredit, true);
  const d = r.doutes.find((x) => /sans versement lu, hors trésorerie/.test(x.texte));
  assert.ok(d && d.actions[0].regle, 'bouton');
  const k = cleLigne({ date: rec.date, fournisseur: rec.source, objet: rec.objet, montant: rec.montant });
  assert.equal(base([{ empreinte: empreintePoint('A', `encaisse_autrement ${k}`, '2031'), statut: 'regle' }]).biens[0].loyers, 1000000);
});
