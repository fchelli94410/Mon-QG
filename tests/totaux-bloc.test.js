// D242 (G6, audit expert-comptable, coordinateur pour Franck 15/12/2026) : BLOQUANT « un total saisi en bloc n'est pas une preuve ».
// Une ligne du registre qui cite 2 mois ou plus (« janv.-sept. », « juin à août ») sort de la trésorerie (dite « en bloc à découper »,
// lien vers le registre) tant qu'elle n'est pas découpée en une ligne par facture ou par relevé. « (N x M) » = N lignes égales, pas un bloc.
// Données fictives (année 2031).
import test from 'node:test';
import assert from 'node:assert/strict';
const BCX = [[/^X$/, /./]]; // D247 : compte « X » des essais attitré à tous les biens (loyers encaissés dessus)
const { cashflowLMNP, estBloc } = await import('../api/_compta_cashflow.js');

const C = (date, montant, fournisseur, objet) => ({ date, deductible: montant, montant, ligne: 242, traitement: 'Charge', categorie: 'Gestion', fournisseur, objet, justificatif: 'Relevés gérant' });
const LUS = Array.from({ length: 11 }, (_, i) => ({ compte: 'CPT', mois: `2031-${String(i + 1).padStart(2, '0')}` }));
// D247 (relecture) : une retenue n'est prouvée que déduite d'un versement relié : chaque retenue des essais a son loyer brut (retenue
// + 1 000 €) et le versement net de 1 000 € du payeur, lu sur le compte des essais
const versementsDe = (charges, re) => { const rs = (charges || []).filter((c) => c && c.traitement === 'Charge' && c.montant > 0 && re.test(`${c.fournisseur || ''} ${c.justificatif || ''}`) && !/[a-z]+\.?-[a-z]+\.?/i.test(String(c.objet || '')));
  return { rec: rs.map((c) => ({ date: c.date, source: c.fournisseur, objet: 'loyer', montant: c.montant + 100000, compte: true })), ent: rs.map((c) => ({ date: /^\d{4}-\d\d$/.test(String(c.date)) ? `${c.date}-20` : c.date, montant: 1000, sens: 'credit', libelle: `VIR ${c.fournisseur}`, compte: 'X' })) }; };
const cf = (charges, recettes = [{ date: '2031-01-10', montant: 1000000, compte: true, objet: 'Loyer janvier' }]) => { const v = versementsDe(charges, /g[ée]rant/i); return cashflowLMNP({ biensCompte: BCX, an: 2031, aujourdhui: '2031-12-02', biens: [{ nom: 'A', lignesRecettes: [...recettes, ...v.rec], lignesCharges: charges }], config: [{ nomCourt: 'A', prets: [], _retenu: /g[ée]rant/i }], pointage: { lignes: [], entrees: recettes.map((r) => ({ date: r.date, montant: r.montant / 100, sens: 'credit', libelle: 'VIR LOYER', compte: 'X' })).concat(v.ent), releves: LUS } }); }; // D247 : loyers encaissés

test('estBloc : 2 mois ou plus en mots entiers ; « (N x M) », un seul mois, « Marseille », « Decor » = pas un bloc', () => {
  for (const s of ['Commissions janv.-sept. (8 factures)', 'Ménage (janv.-oct.)', 'Honoraires janvier à septembre', 'frais juin-août', 'Ménage juin-juillet', 'juin-juil.', 'Commissions jan.-sept.', 'Frais mar.-avr.']) assert.equal(estBloc(s), true, s);
  for (const s of ['Loyer mars', 'Frais (3 x 20,00) janv. févr. mars', 'Marseille avril', 'Decor Discount nov.', 'Ménage sept nuits juin', 'Frais (3 x 20,00 €) janv. févr. mars', 'Frais (3 × 20) janv. févr. mars', '', null]) assert.equal(estBloc(s), false, String(s));
});

test('BLOQUANT : charge en bloc hors trésorerie (même retenue par un gérant), dite avec le lien du registre, comptée dans la preuve', () => {
  const r = cf([C('2031-09-30', 36156, 'Gérant X', 'Honoraires janv.-sept.'), C('2031-09-30', 4000, 'Gérant X', 'Honoraires sept.')]);
  const b = r.biens[0];
  assert.equal(b.depenses, 4000, 'seule la ligne d’un mois compte');
  const x = b.horsTresorerie.find((h) => h.bloc);
  assert.ok(x && x.montant === 36156, 'le bloc est montré hors trésorerie');
  assert.equal(b.preuve.blocs, 1); assert.equal(b.preuve.enBloc, 36156);
  assert.equal(r.total.preuve.enBloc, 36156);
  const d = r.doutes.find((t) => /en bloc à découper/.test(t.texte));
  assert.ok(d && /361,56/.test(d.detail));
  assert.equal(d.actions[0].libelle, 'Ouvrir le registre pour découper');
});

test('BLOQUANT : recette en bloc hors trésorerie ; découpée en lignes d’un mois, elle compte', () => {
  const bloc = cf([], [{ date: '2031-03-31', montant: 300000, compte: true, objet: 'Loyers janvier à mars' }]);
  assert.equal(bloc.biens[0].loyers, 0);
  assert.equal(bloc.biens[0].preuve.blocs, 1);
  const decoupe = cf([], ['janvier', 'février', 'mars'].map((m, i) => ({ date: `2031-0${i + 1}-28`, montant: 100000, compte: true, objet: `Loyer ${m}` })));
  assert.equal(decoupe.biens[0].loyers, 300000);
  assert.equal(decoupe.biens[0].preuve.blocs, 0);
});

test('BLOQUANT : un bloc ne prend jamais le débit de la vraie ligne du mois', () => {
  const r = cashflowLMNP({ biensCompte: BCX, an: 2031, aujourdhui: '2031-12-02', biens: [{ nom: 'A', lignesRecettes: [{ date: '2031-01-10', montant: 1000000, compte: true, objet: 'Loyer' }], lignesCharges: [{ ...C('2031-03-01', 5000, 'Boutique', 'Fournitures janv.-mars'), justificatif: '' }, { ...C('2031-03-02', 5000, 'Boutique', 'Fournitures mars'), justificatif: '' }] }], config: [{ nomCourt: 'A', prets: [], _retenu: /g[ée]rant/i }], pointage: { lignes: [{ date: '2031-03-03', montant: 50, libelle: 'CB BOUTIQUE', compte: 'CPT', statut: 'justifié', justif: 'ticket.pdf' }], releves: LUS } });
  assert.equal(r.biens[0].depenses, 5000, 'la ligne de mars garde son débit');
  assert.equal(r.biens[0].horsTresorerie.filter((x) => x.sansDebit).length, 0);
});
