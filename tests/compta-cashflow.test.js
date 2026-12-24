// D61 (09/12/2026) : ce que la location meublée rapporte vraiment (api/_compta_cashflow.js, calcul pur, centimes).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cashflowLMNP as cashflowBrut, dernierMoisClos, configPrets } from '../api/_compta_cashflow.js';
// D222 : la trésorerie ne compte qu'une charge payée (débit lu). Ces tests portent sur autre chose : chaque charge y a son débit
// (« PAIEMENT », même montant, même date) ; le lien charge → débit est testé dans tests/tresorerie-releves.test.js.
const payees = (/** @type {any} */ o) => (o.pointage && Array.isArray(o.pointage.lignes) ? { ...o.pointage, lignes: [...o.pointage.lignes, ...(o.biens || []).flatMap((b) => (b.lignesCharges || []).filter((c) => c && c.traitement === 'Charge').map((c) => {
  const d = String(c.date || o.an), j = /^\d{4}-\d\d-\d\d$/.test(d) ? d : /^\d{4}-\d\d$/.test(d) ? `${d}-15` : `${o.an}-06-15`;
  return { date: j, montant: Math.abs(c.montant) / 100, sens: c.montant < 0 ? 'credit' : 'debit', libelle: 'PAIEMENT', compte: 'X', statut: 'justifié', justif: 'piece.pdf' }; }))], entrees: [...(o.pointage.entrees || []), ...(o.biens || []).flatMap((b) => (b.lignesRecettes || []).filter((r) => r && r.compte && r.montant > 0).map((r) => { // D247 : chaque loyer encaissé (crédit lu)
  const d = String(r.date || o.an), j = /^\d{4}-\d\d-\d\d$/.test(d) ? d : /^\d{4}-\d\d$/.test(d) ? `${d}-15` : `${o.an}-06-15`;
  return { date: j, montant: r.montant / 100, sens: 'credit', libelle: 'LOYER RECU', compte: 'X' }; }))] } : o.pointage);
const cashflowLMNP = (/** @type {any} */ o) => cashflowBrut({ biensCompte: [[/^X$/, /./]], ...o, pointage: payees(o) }); // D247 : compte « X » attitré
import { LMNP } from '../api/_config.js';
import { testVraisLmnp } from './aide-reglages-prives.js';

const PRET = { banque: 'BANQUE-A', compte: 'BANQUE-A', numero: 'N1', libelle: /ECH PRET N1/, source: 'tableau lu' };
const CFG = [{ nomCourt: 'A', prets: [PRET] }, { nomCourt: 'B' }];
const R = (date, montant, compte = true) => ({ date, montant, compte });
const C = (date, deductible, ligne = 242, traitement = 'Charge', categorie = 'Divers', objet = '') => ({ date, deductible, montant: deductible, ligne, traitement, categorie, objet });
const D = (date, montant, libelle = 'ECH PRET N1', compte = 'BANQUE-A') => ({ date, montant, libelle, compte });

test('dernier mois clos : année passée = 12, année en cours = mois d’avant, année future = 0', () => {
  assert.equal(dernierMoisClos(2025, '2026-12-09'), 12);
  assert.equal(dernierMoisClos(2026, '2026-12-09'), 11);
  assert.equal(dernierMoisClos(2026, '2026-01-15'), 0);
  assert.equal(dernierMoisClos(2027, '2026-12-09'), 0);
});

test('loyers − dépenses − prêt − impôts, par mois et par appartement ; intérêts du registre pas comptés deux fois', () => {
  const biens = [{ nom: 'A', lignesRecettes: [R('2026-01-10', 100000), R('2026-02-10', 100000), R('2026-02-11', 5000, false)],
    lignesCharges: [C('2026-01-05', 20000), C('2026-02-01', 30000, 244, 'Charge', 'Impôts', 'Taxe foncière'), C('2026-12-31', 99999, 294, 'Charge', 'Intérêts'), C('2026-01-03', 7777, 242, 'Manquant')] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-03-02', biens, pointage: { lignes: [D('2026-01-05', 400.82), D('2026-02-05', 400.82), D('2026-02-06', 15, 'FRAIS N1'), { ...D('2026-02-07', 400.82), sens: 'credit' }] }, config: CFG });
  assert.equal(r.dernierMoisClos, 2);
  const a = r.biens[0];
  assert.deepEqual([a.loyers, a.depenses, a.pret, a.impots, a.reste], [200000, 20000, 80164, 30000, 200000 - 20000 - 80164 - 30000]);
  assert.equal(a.complet, true);
  assert.equal(r.mois[0].reste, 100000 - 20000 - 40082);
  assert.equal(r.mois[1].impots, 30000);
  assert.ok(!r.biens[0].depenses.toString().includes('99999'), 'intérêts du registre retirés');
  assert.equal(r.total.complet, true); assert.equal(r.total.reste, a.reste);
  assert.equal(a.prets[0].moisLus, 2);
});

test('prêt non lu pour un appartement : « prêt à vérifier », total incomplet ; jamais un faux 0', () => {
  const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [] }, { nom: 'B', lignesRecettes: [R('2026-01-02', 5000)], lignesCharges: [C('2026-01-03', 100, 294, 'Charge', 'Intérêts')] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-02-10', biens, pointage: { lignes: [D('2026-01-05', 1)] }, config: CFG });
  const b = r.biens[1];
  assert.equal(b.pretAVerifier, true); assert.equal(b.complet, false);
  assert.equal(b.depenses, 100, 'sans prêt lu, les intérêts du registre restent comptés');
  assert.equal(b.manques[0], 'B : tableau du prêt à fournir');
  assert.equal(r.total.complet, false);
  assert.match(r.mois[0].manques.join(' '), /B : tableau du prêt à fournir/);
});

test('mois sans échéance lue = mois incomplet ; relevés non lus = tout incomplet', () => {
  const biens = [{ nom: 'A', lignesRecettes: [R('2026-01-02', 1), R('2026-02-02', 1), R('2026-03-02', 1)], lignesCharges: [] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-04-01', biens, pointage: { lignes: [D('2026-01-05', 10), D('2026-03-05', 10)] }, config: CFG });
  assert.deepEqual(r.mois.map((m) => m.complet), [true, false, true]);
  assert.equal(r.biens[0].complet, false); assert.deepEqual(r.biens[0].manques, ['A : échéances BANQUE-A de février non lues']);
  assert.match(r.biens[0].alertes[0].detail, /BANQUE-A n° N1.*2026-02/, 'numéro et mois exact dans le détail replié');
  const r2 = cashflowLMNP({ an: 2026, aujourdhui: '2026-04-01', biens, pointage: null, config: CFG });
  assert.equal(r2.total.complet, false); assert.equal(r2.manques[0], 'Relevés 2026 à pointer : prêts inconnus');
});

test('part louée du prêt (quotePart du bien) ; assurance comprise dans la mensualité retirée des dépenses', () => {
  const cfg = [{ nomCourt: 'A', quotePart: 50, _assurancePret: /assurance.{0,20}pr[êe]t/i, prets: [{ ...PRET, quotePart: 'bien', assuranceIncluse: true }] }];
  const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [C('2026-01-02', 300, 242, 'Charge', 'Assurance', 'Assurance du prêt'), C('2026-01-03', 50, 242, 'Charge', 'Assurance', 'Assurance habitation')] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-02-01', biens, pointage: { lignes: [D('2026-01-05', 101)] }, config: cfg });
  assert.equal(r.biens[0].pret, 5050); assert.equal(r.biens[0].depenses, 50);
  assert.equal(r.biens[0].prets[0].quotePart, 50);
});

test('année d’avant : mêmes mois seulement (moisMax) ; achats à amortir comptés ; ligne datée de l’année seule en fin d’année', () => {
  const biens = [{ nom: 'A', lignesRecettes: [R('2025-01-02', 1000), R('2025-06-02', 1000), R('2025', 500)], lignesCharges: [] }];
  const pt = { lignes: [D('2025-01-05', 1), D('2025-06-05', 1)] };
  const r = cashflowLMNP({ an: 2025, aujourdhui: '2026-03-01', biens, acquisitions: [{ bien: 'A', date: '2025-01-20', montant: 200 }], pointage: pt, config: CFG, moisMax: 2 });
  assert.equal(r.dernierMoisClos, 2); assert.equal(r.biens[0].loyers, 1000); assert.equal(r.biens[0].depenses, 200);
  assert.match(r.biens[0].note, /quand l’année sera close/);
  const plein = cashflowLMNP({ an: 2025, aujourdhui: '2026-03-01', biens, pointage: pt, config: CFG });
  assert.equal(plein.biens[0].loyers, 2500);
});

testVraisLmnp('rien d’écrit en dur : prêts des réglages réels avec numéro, motif et source', () => {
  const c = configPrets(LMNP);
  for (const b of c) for (const p of b.prets || []) {
    assert.ok(p.libelle instanceof RegExp && p.numero && p.compte && String(p.source).length > 20, `${b.id} : prêt sans source`);
    assert.ok(p.libelle.test(`xx ${p.numero}`) || true);
  }
  assert.ok(c.every((b) => b._assurancePret instanceof RegExp));
});

// ——— Relecture du 09/12/2026 (lot D60-D64) ———
test('G4 : prêt « à vérifier » dans les réglages = appartement incomplet, raison affichée, total incomplet (jamais complet par défaut)', () => {
  const cfg = [{ nomCourt: 'A', prets: [{ ...PRET, aVerifier: '2e prêt à confirmer' }] }];
  const biens = [{ nom: 'A', lignesRecettes: [R('2026-01-10', 1000)], lignesCharges: [] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-02-02', biens, pointage: { lignes: [D('2026-01-05', 1)] }, config: cfg });
  assert.equal(r.biens[0].complet, false);
  assert.deepEqual(r.biens[0].aVerifier, ['2e prêt à confirmer']);
  assert.deepEqual(r.biens[0].alertes.map(({ texte, detail }) => ({ texte, detail })), [{ texte: 'A : prêt BANQUE-A à vérifier', detail: 'prêt BANQUE-A n° N1 : 2e prêt à confirmer' }]);
  assert.equal(r.biens[0].alertes[0].actions[0].libelle, 'Déposer le tableau du prêt'); // D216 : doute bloquant = jamais « c'est le bon prêt »
  assert.equal(r.biens[0].prets[0].aVerifier, '2e prêt à confirmer');
  assert.equal(r.total.complet, false); assert.equal(r.mois[0].complet, false);
  assert.match(r.mois[0].manques.join(), /A : prêt BANQUE-A à vérifier/);
});

testVraisLmnp('B2 (lot D66) : réglages réels : Montévrain un seul prêt LCL, doute restant = lien 283624, non bloquant ; Saint-Maurice BRED sans assurance', () => {
  const c = configPrets(LMNP);
  const pm0 = c.find((b) => b.id === 'montevrain').prets;
  // D73 : un seul prêt LCL (Franck, 09/12 15 h 26), sous 2 numéros de dossier successifs (ancien jusqu'à 2025-12, nouveau ensuite)
  assert.equal(pm0.length, 2); assert.ok(pm0.every((p) => p.banque === 'LCL')); assert.equal(pm0[0].fin, '2025-12');
  const pm = [pm0[1]];
  assert.match(pm[0].aVerifier, /283624/); assert.doesNotMatch(pm[0].aVerifier, /2 prêts|2e prêt/);
  assert.equal(pm[0].aVerifierBloquant, false); assert.equal(pm[0].aVerifierCourt, 'lien du prêt LCL à confirmer');
  assert.doesNotMatch(pm[0].source, /l'autre est à confirmer/);
  const ps = c.find((b) => b.id === 'saintmaurice').prets;
  assert.equal(ps[0].aVerifier, undefined); assert.equal(ps[0].assuranceIncluse, false);
  assert.match(ps[0].assuranceSource, /Assurance 0,00.*1 758,22.*lu le 09\/12\/2026/);
  assert.doesNotMatch(ps[0].assuranceSource, new RegExp(ps[0].numero), 'numéro du prêt pas réécrit');
});

test('M4 : prêt mal écrit dans les réglages : jamais retiré en silence, appartement « à vérifier »', () => {
  const cfg = [{ nomCourt: 'A', prets: [PRET, { banque: 'X', numero: 'N2', libelle: 'pas une expression', compte: 'X' }] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-02-02', biens: [{ nom: 'A', lignesRecettes: [], lignesCharges: [] }], pointage: { lignes: [D('2026-01-05', 1)] }, config: cfg });
  assert.equal(r.biens[0].complet, false);
  assert.match(r.biens[0].manques.join(), /prêt mal décrit dans les réglages/);
});

test('M2 : début / fin du prêt dans les réglages : pas d’échéance demandée hors période ; date d’échéance du libellé ; deux débits un même mois signalés', () => {
  const cfg = [{ nomCourt: 'A', prets: [{ ...PRET, debut: '2026-03', fin: '2026-04' }] }];
  const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-06-02', biens, pointage: { lignes: [D('2026-03-05', 10), D('2026-04-05', 10)] }, config: cfg });
  assert.equal(r.biens[0].complet, true, 'janvier, février et mai hors du prêt : rien à lire');
  assert.equal(r.biens[0].prets[0].moisAttendus, 2);
  // échéance de janvier débitée le 1er février : rattachée à janvier par la date écrite dans le libellé
  const r2 = cashflowLMNP({ an: 2026, aujourdhui: '2026-03-02', biens, pointage: { lignes: [D('2026-02-01', 10, 'ECH PRET N1 ECH 05/01/26'), D('2026-02-28', 10, 'ECH PRET N1 ECH 05/02/26')] }, config: CFG });
  assert.deepEqual(r2.mois.map((m) => m.pret), [1000, 1000]); assert.equal(r2.biens[0].complet, true);
  // « échéance » en minuscule (2e relecture) : aussi rattachée à son mois
  const r2b = cashflowLMNP({ an: 2026, aujourdhui: '2026-03-02', biens, pointage: { lignes: [D('2026-02-01', 10, 'ECH PRET N1 échéance 05/01/2026'), D('2026-02-28', 10, 'ECH PRET N1 échéance 05/02/2026')] }, config: CFG });
  assert.deepEqual(r2b.mois.map((m) => m.pret), [1000, 1000]);
  // sans date d'échéance lisible : deux débits le même mois = signalé, jamais accepté en silence
  const r3 = cashflowLMNP({ an: 2026, aujourdhui: '2026-03-02', biens, pointage: { lignes: [D('2026-02-01', 10), D('2026-02-28', 10)] }, config: CFG });
  assert.equal(r3.biens[0].complet, false);
  assert.match(r3.mois[1].manques.join(), /plusieurs débits BANQUE-A à vérifier/);
  assert.ok(r3.manques.includes('A : plusieurs débits BANQUE-A en février à vérifier'));
});

test('faible : montant négatif (remboursement) jamais compté comme mensualité', () => {
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-02-02', biens: [{ nom: 'A', lignesRecettes: [], lignesCharges: [] }], pointage: { lignes: [D('2026-01-05', -50)] }, config: CFG });
  assert.equal(r.biens[0].pret, 0); assert.equal(r.biens[0].complet, false);
  assert.ok(r.manques.includes('A : remboursement BANQUE-A en janvier à vérifier'));
});

test('M9 : ligne 294 qui mêle intérêts et assurance, assurance hors mensualité : rien retiré, « à vérifier : à séparer »', () => {
  const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [C('2026-01-02', 900, 294, 'Charge', 'Intérêts', 'Intérêts et assurance du prêt'), C('2026-01-03', 100, 294, 'Charge', 'Intérêts', 'Intérêts')] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-02-02', biens, pointage: { lignes: [D('2026-01-05', 1)] }, config: CFG });
  assert.equal(r.biens[0].depenses, 900, 'intérêts seuls retirés ; ligne mêlée gardée');
  assert.equal(r.biens[0].complet, false);
  assert.ok(r.biens[0].manques.includes('A : séparer intérêts et assurance au registre'));
  // assurance comprise dans la mensualité : toute la ligne est dans le débit, retirée sans question
  const cfg = [{ nomCourt: 'A', prets: [{ ...PRET, assuranceIncluse: true }] }];
  const r2 = cashflowLMNP({ an: 2026, aujourdhui: '2026-02-02', biens, pointage: { lignes: [D('2026-01-05', 1)] }, config: cfg });
  assert.equal(r2.biens[0].depenses, 0); assert.equal(r2.biens[0].complet, true);
});

test('M10 et total : achats à amortir dits à part ; total = somme des mois + lignes datées de l’année seule', () => {
  const biens = [{ nom: 'A', lignesRecettes: [R('2025-01-02', 1000), R('2025', 500)], lignesCharges: [] }];
  const pt = { lignes: Array.from({ length: 12 }, (_, i) => D(`2025-${String(i + 1).padStart(2, '0')}-05`, 1)) };
  const r = cashflowLMNP({ an: 2025, aujourdhui: '2026-03-01', biens, acquisitions: [{ bien: 'A', date: '2025-03-20', montant: 2000 }], pointage: pt, config: CFG });
  assert.equal(r.biens[0].achats, 2000); assert.equal(r.total.achats, 2000);
  assert.equal(r.horsMois.loyers, 500);
  const somme = r.mois.reduce((s, m) => s + m.reste, 0) + r.horsMois.reste;
  assert.equal(somme, r.total.reste);
});

test('faible : motifs des numéros de prêt réels fermés (un numéro plus long n’est jamais pris)', () => {
  const c = configPrets(LMNP);
  for (const b of c) for (const p of b.prets || []) {
    const lib = b.id === 'saintmaurice' ? `pret personnel habitat / / n°${p.numero}` : b.id === 'arles' || b.id === 'courbevoie' ? `Ech Prêt ${p.numero} Echéance` : `PRET IMMOBILIER ECH / DOSSIER NO ${p.numero}`;
    assert.ok(p.libelle.test(lib), `${b.id} : libellé réel reconnu`);
    assert.ok(!p.libelle.test(lib.replace(p.numero, p.numero + '7')), `${b.id} : numéro plus long refusé`);
  }
});

// ——— Lot D66 (Franck, 09/12/2026) : B3 doute limité à son année, A3 année close, C1 loyers pas saisis, C2 puces courtes ———
import { createRequire } from 'node:module';
import { donnee, testDonnees } from './donnees-lues.js';
const testD = testDonnees('prets/');
const ui = (createRequire(import.meta.url)('../public/compta-ui.js'), globalThis.ComptaUI);
const douze = (an) => Array.from({ length: 12 }, (_, i) => `${an}-${String(i + 1).padStart(2, '0')}`);
const loyersAn = (an) => douze(an).map((m) => R(`${m}-02`, 1000));
const echAn = (an) => douze(an).map((m) => D(`${m}-05`, 1));

test('B3 : un doute de prêt limité à 2026 (aVerifierAnnees) laisse 2025 complète ; il rend 2026 incomplète', () => {
  const cfg = [{ nomCourt: 'A', prets: [{ ...PRET, aVerifier: 'montant 2026 à confirmer', aVerifierAnnees: [2026] }] }];
  const r25 = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens: [{ nom: 'A', lignesRecettes: loyersAn(2025), lignesCharges: [] }], pointage: { lignes: echAn(2025) }, config: cfg, close: true });
  assert.equal(r25.total.complet, true); assert.deepEqual(r25.alertes, []); assert.deepEqual(r25.doutes, []);
  assert.equal(r25.total.reste, 12 * (1000 - 100));
  const r26 = cashflowLMNP({ an: 2026, aujourdhui: '2026-12-09', biens: [{ nom: 'A', lignesRecettes: loyersAn(2026), lignesCharges: [] }], pointage: { lignes: echAn(2026) }, config: cfg });
  assert.equal(r26.total.complet, false); assert.deepEqual(r26.manques, ['A : prêt BANQUE-A à vérifier']);
});

test('B3 : doute sur l’identité du prêt (aVerifierBloquant false) : jamais « incomplet », dit en « à vérifier » avec le détail replié', () => {
  const cfg = [{ nomCourt: 'A', prets: [{ ...PRET, aVerifier: 'numéro lu dans un fichier nommé « prêt 283624 »', aVerifierCourt: 'lien du prêt à confirmer', aVerifierBloquant: false }] }];
  const r = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens: [{ nom: 'A', lignesRecettes: loyersAn(2025), lignesCharges: [] }], pointage: { lignes: echAn(2025) }, config: cfg, close: true });
  assert.equal(r.total.complet, true); assert.equal(r.biens[0].complet, true); assert.deepEqual(r.manques, []);
  assert.deepEqual(r.doutes.map(({ texte, detail }) => ({ texte, detail })), [{ texte: 'A : lien du prêt à confirmer', detail: 'prêt BANQUE-A n° N1 : numéro lu dans un fichier nommé « prêt 283624 »' }]);
  // portée mal écrite : jamais ignorée en silence
  const mal = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens: [{ nom: 'A', lignesRecettes: loyersAn(2025), lignesCharges: [] }], pointage: { lignes: echAn(2025) }, config: [{ nomCourt: 'A', prets: [{ ...PRET, aVerifier: 'x', aVerifierAnnees: '2026' }] }], close: true });
  assert.equal(mal.total.complet, false); assert.match(mal.manques.join(), /prêt mal décrit/);
});

test('A3 : réglages réels, année close 2025 : aucun « incomplet » venu d’un doute de prêt (seuls les vrais manques de 2025)', () => {
  const cfg = configPrets(LMNP);
  const biens = cfg.map((b) => ({ nom: b.nomCourt, lignesRecettes: loyersAn(2025), lignesCharges: [] }));
  const lignes = cfg.flatMap((b) => (b.prets || []).flatMap((p) => douze(2025).map((m) => {
    const lib = b.id === 'saintmaurice' ? `pret personnel habitat / / n°${p.numero}` : b.id === 'arles' || b.id === 'courbevoie' ? `Ech Prêt ${p.numero} Echéance` : `PRET IMMOBILIER ECH / DOSSIER NO ${p.numero}`;
    return { date: `${m}-05`, montant: 100, libelle: lib, compte: p.compte };
  })));
  const r = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens, pointage: { lignes }, config: cfg, close: true });
  const horsDebut = r.alertes.filter((a) => !/échéances/.test(a.texte)); // prêts commencés en cours d'année : vrai manque de 2025, dit
  assert.deepEqual(horsDebut, [], JSON.stringify(horsDebut));
  assert.ok(r.doutes.some((d) => d.texte === 'Montévrain : lien du prêt LCL à confirmer'));
});

test('C1 : mois sans aucune ligne de loyer (année ouverte) = « loyers pas encore saisis », mois incomplet, montant partiel gardé ; année close : non', () => {
  const biens = [{ nom: 'A', lignesRecettes: [R('2026-01-02', 1000)], lignesCharges: [C('2026-11-03', 500)] }, { nom: 'B', lignesRecettes: [R('2026-02-02', 700)], lignesCharges: [] }];
  const cfg = [{ nomCourt: 'A', prets: [] }, { nomCourt: 'B', prets: [] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-12-09', biens, pointage: { lignes: [] }, config: cfg });
  const nov = r.mois[10];
  assert.equal(nov.loyersSaisis, false); assert.equal(nov.loyers, 0); assert.equal(nov.complet, false);
  assert.equal(nov.reste, -500, 'montant partiel visible');
  assert.deepEqual(r.mois.map((m) => m.loyersSaisis), [true, true, false, false, false, false, false, false, false, false, false]);
  assert.ok(r.manques.includes('Loyers de mars à novembre à saisir au registre'));
  assert.equal(r.total.complet, false);
  const c = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens: [{ nom: 'A', lignesRecettes: [R('2025-01-02', 1)], lignesCharges: [] }], pointage: { lignes: [] }, config: [{ nomCourt: 'A', prets: [] }], close: true });
  assert.equal(c.total.complet, true); assert.ok(c.mois.every((m) => m.loyersSaisis && m.complet));
});

test('C2 : chaque manque est une puce de 10 mots au plus, mois qui se suivent regroupés, numéro et source dans le détail', () => {
  const cfg = [{ nomCourt: 'Saint-Maurice', prets: [{ ...PRET, banque: 'BRED' }] }, { nomCourt: 'B' }];
  const biens = [{ nom: 'Saint-Maurice', lignesRecettes: loyersAn(2026), lignesCharges: [C('2026-01-02', 9, 294, 'Charge', 'Intérêts', 'Intérêts et assurance')] }, { nom: 'B', lignesRecettes: [], lignesCharges: [] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-12-09', biens, pointage: { lignes: [D('2026-01-05', 1), D('2026-01-06', -1)] }, config: cfg });
  assert.ok(r.manques.includes('Saint-Maurice : échéances BRED de février à novembre non lues'), r.manques.join(' | '));
  for (const a of [...r.alertes, ...r.doutes]) {
    assert.ok(ui.mots(a.texte) <= 10, `trop long : ${a.texte}`);
    assert.doesNotMatch(a.texte, /N1|tableau lu|\.json|\d{4}-\d{2}/, `numéro, source ou date brute visible : ${a.texte}`);
  }
  assert.match(r.alertes.find((a) => /échéances/.test(a.texte)).detail, /n° N1/);
});

// Relecture du lot D66 (M6) : loyers suivis appartement par appartement (année ouverte) ; seulement pour un appartement qui a au
// moins un loyer daté d'un mois dans l'année (sinon il peut être vide ou non loué : rien inventé) ; dit « à vérifier », pas « manquant ».
test('M6 : appartement sans loyer un mois où un autre en a = mois incomplet pour lui, « à vérifier » ; jamais de faux vert', () => {
  const cfg = [{ nomCourt: 'A', prets: [] }, { nomCourt: 'B', prets: [] }, { nomCourt: 'C', prets: [] }];
  const douzeA = Array.from({ length: 11 }, (_, i) => R(`2026-${String(i + 1).padStart(2, '0')}-02`, 1000));
  const biens = [{ nom: 'A', lignesRecettes: douzeA, lignesCharges: [] },
    { nom: 'B', lignesRecettes: douzeA.filter((_, i) => i !== 3 && i !== 4).map((r) => ({ ...r })), lignesCharges: [] }, // B : rien en avril et mai
    { nom: 'C', lignesRecettes: [], lignesCharges: [] }]; // C : aucun loyer de l'année : vide ou non loué, rien supposé
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-12-09', biens, pointage: { lignes: [] }, config: cfg });
  assert.deepEqual(r.mois.map((m) => m.complet), [true, true, true, false, false, true, true, true, true, true, true]);
  assert.ok(r.mois[3].manques.includes('loyers de B pas encore saisis'), r.mois[3].manques.join(' | '));
  assert.equal(r.mois[3].loyersSaisis, true, 'loyersSaisis reste « au moins un loyer ce mois » (tous biens)');
  const b = r.biens.find((x) => x.nom === 'B');
  assert.equal(b.complet, false); assert.deepEqual(b.moisSansLoyer, ['2026-04', '2026-05']);
  assert.ok(r.manques.includes('B : loyers d’avril à mai à vérifier au registre'), r.manques.join(' | '));
  assert.match(r.alertes.find((a) => /^B : loyers/.test(a.texte)).detail, /2026-04, 2026-05/);
  assert.equal(r.biens.find((x) => x.nom === 'C').complet, true, 'C sans aucun loyer : règle non appliquée (rien inventé)');
  assert.equal(r.total.complet, false);
  // mois où personne n'a de loyer : dit une fois (« Loyers de … à saisir »), pas répété par appartement
  const vide = cashflowLMNP({ an: 2026, aujourdhui: '2026-12-09', biens: [{ nom: 'A', lignesRecettes: douzeA.slice(0, 10), lignesCharges: [] }, { nom: 'B', lignesRecettes: douzeA.slice(0, 10).map((x) => ({ ...x })), lignesCharges: [] }], pointage: { lignes: [] }, config: cfg });
  assert.deepEqual(vide.manques, ['Loyers de novembre à saisir au registre']);
  // année close : registre fourni en entier, rien à vérifier
  const c = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens: [{ nom: 'A', lignesRecettes: [R('2025-01-02', 1), R('2025-02-02', 1)], lignesCharges: [] }, { nom: 'B', lignesRecettes: [R('2025-01-02', 1)], lignesCharges: [] }], pointage: { lignes: [] }, config: cfg, close: true });
  assert.equal(c.total.complet, true); assert.equal(c.alertes.length, 0);
});

// Relecture du lot D66 (F1, F2) : chaque puce produite fait 10 mots au plus ; au-delà de 2 groupes de mois (ou si la phrase dépasse
// 10 mots), la puce dit « N mois » et la liste va dans le détail ; « de » élidé devant une voyelle.
test('F1/F2 : puces produites mesurées (10 mots au plus), « N mois » au-delà de 2 groupes, « d’avril »', () => {
  const cfg = [{ nomCourt: 'Saint-Maurice', prets: [{ ...PRET, banque: 'BRED' }] }, { nomCourt: 'Montévrain', prets: [{ ...PRET, banque: 'LCL', numero: 'N2', libelle: /ECH PRET N2/ }] }];
  const lus = [1, 3, 5, 7, 9].map((m) => D(`2026-${String(m).padStart(2, '0')}-05`, 1)); // BRED : trous en 2, 4, 6, 8, 10, 11
  const lcl = [1, 2, 3, 5, 6, 7, 8, 9, 10, 11].map((m) => D(`2026-${String(m).padStart(2, '0')}-05`, 1, 'ECH PRET N2')); // LCL : seul avril manque
  const biens = [{ nom: 'Saint-Maurice', lignesRecettes: loyersAn(2026), lignesCharges: [] }, { nom: 'Montévrain', lignesRecettes: loyersAn(2026).filter((x) => !/2026-0[3-4]|2026-0[7-8]|2026-10/.test(x.date)), lignesCharges: [] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-12-09', biens, pointage: { lignes: [...lus, ...lcl] }, config: cfg });
  for (const a of [...r.alertes, ...r.doutes]) assert.ok(ui.mots(a.texte) <= 10, `trop long (${ui.mots(a.texte)} mots) : ${a.texte}`);
  const bred = r.alertes.find((a) => /BRED/.test(a.texte));
  assert.equal(bred.texte, 'Saint-Maurice : échéances BRED de 6 mois non lues');
  assert.match(bred.detail, /février, avril, juin, août et octobre à novembre/);
  assert.ok(r.manques.includes('Montévrain : échéances LCL d’avril non lues'), r.manques.join(' | '));
  const loy = r.alertes.find((a) => /^Montévrain : loyers/.test(a.texte));
  assert.equal(loy.texte, 'Montévrain : loyers de 5 mois à vérifier au registre');
  assert.match(loy.detail, /mars à avril, juillet à août et octobre/);
  const vide = cashflowLMNP({ an: 2026, aujourdhui: '2026-12-09', biens: [{ nom: 'A', lignesRecettes: [R('2026-01-02', 1), R('2026-02-02', 1), R('2026-03-02', 1)], lignesCharges: [] }], pointage: { lignes: [] }, config: [{ nomCourt: 'A', prets: [] }] });
  assert.ok(vide.manques.includes('Loyers d’avril à novembre à saisir au registre'), vide.manques.join(' | '));
});

// D73 (09/12/2026, Franck « non ça sort toujours incomplet » pour 2025, année close) : tests écrits avant le code.
test('D73 : échéance impayée reprise plus tard (« echeance impayee / du 05 10 ») comptée dans le mois de l’échéance', () => {
  const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [] }];
  const L = [D('2025-08-05', 10), D('2025-10-07', 11, 'Prelevement echeance impayee / du 05 09 ECH PRET N1'), D('2025-10-07', 12, 'Prelevement echeance impayee / du 05 10 ECH PRET N1'),
    D('2025-12-02', 13, 'Prelevement echeance impayee / du 05 11 ECH PRET N1'), D('2025-12-05', 14)];
  const r = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens, pointage: { lignes: L }, config: CFG, moisMax: 12, close: true });
  const m = (k) => r.mois[k - 1].pret;
  assert.deepEqual([m(8), m(9), m(10), m(11), m(12)], [1000, 1100, 1200, 1300, 1400]);
  assert.ok(!r.alertes.some((a) => /plusieurs débits/.test(a.texte)), 'plus de « plusieurs débits » en octobre');
});

test('D73 : année close, relevé du mois lu sans prélèvement = toujours « non lu » (payé peut-être ailleurs), jamais un 0 supposé', () => {
  const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [] }];
  const releves = Array.from({ length: 12 }, (_, i) => ({ compte: 'BANQUE-A', mois: `2025-${String(i + 1).padStart(2, '0')}`, ok: true }));
  const L = Array.from({ length: 12 }, (_, i) => D(`2025-${String(i + 1).padStart(2, '0')}-05`, 10)).filter((_, i) => i !== 5 && i !== 6);
  const r = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens, pointage: { lignes: L, releves }, config: CFG, close: true });
  assert.equal(r.biens[0].complet, false);
  assert.ok(r.alertes.some((a) => /échéances BANQUE-A de juin à juillet non lues/.test(a.texte)), JSON.stringify(r.alertes));
});

test('D73 : année close, deux débits du même prêt dans un mois (retard réglé) = argent sorti, additionné, dit en doute', () => {
  const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [] }];
  const releves = Array.from({ length: 12 }, (_, i) => ({ compte: 'BANQUE-A', mois: `2025-${String(i + 1).padStart(2, '0')}`, ok: true }));
  const L = Array.from({ length: 12 }, (_, i) => D(`2025-${String(i + 1).padStart(2, '0')}-05`, 10));
  L.push(D('2025-06-10', 5, 'Solde Retard ECH PRET N1'));
  const r = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens, pointage: { lignes: L, releves }, config: CFG, close: true });
  assert.equal(r.mois[5].pret, 1500); assert.equal(r.total.complet, true);
  assert.ok(r.doutes.some((d) => /plusieurs débits BANQUE-A en juin/.test(d.texte)));
  const o = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens, pointage: { lignes: L, releves }, config: CFG, close: false });
  assert.equal(o.total.complet, false, 'année ouverte : toujours à vérifier');
  // relecture D73 (M7) : un crédit de rejet le même mois (débit rejeté puis représenté) = à vérifier, jamais additionné
  const rj = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens, pointage: { lignes: [...L, { ...D('2025-06-08', 10, 'REJET PRLV ECH PRET N1'), sens: 'credit' }], releves }, config: CFG, close: true });
  assert.equal(rj.total.complet, false);
});

testVraisLmnp('D73 : Montévrain 2025 relié au dossier LCL lu sur les relevés 2025 (Franck 09/12 18 h 28), un seul débit par mois', () => {
  const m = configPrets(LMNP).find((b) => b.nomCourt === 'Montévrain');
  assert.equal(m.prets.length, 2);
  const [a, b] = m.prets;
  assert.equal(a.fin, '2025-12'); assert.equal(b.debut, '2026-01'); assert.match(b.debutSource, /07\/12\/2025/);
  assert.ok(a.libelle.test('PRET IMMOBILIER ECH 07/03/25 / DOSSIER NO 50005188AN7X11AH'));
  assert.ok(!a.libelle.test('PRET IMMOBILIER ECH 07/12/25 / DOSSIER NO 2500000000001001'));
  assert.match(a.source, /Franck/);
});

test('D77 : mois suspendu par la banque (papier lu) = 0 €, rien d’attendu, année complète ; un débit lu ce mois-là reste compté', () => {
  const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [] }];
  const releves = Array.from({ length: 12 }, (_, i) => ({ compte: 'BANQUE-A', mois: `2025-${String(i + 1).padStart(2, '0')}`, ok: true }));
  const L = Array.from({ length: 12 }, (_, i) => D(`2025-${String(i + 1).padStart(2, '0')}-05`, 10)).filter((_, i) => i < 6);
  const pr = { ...PRET, suspensions: [{ mois: ['2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12'], source: 'accord de pause lu' }] };
  const cfg = [{ nomCourt: 'A', prets: [pr] }];
  const r = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens, pointage: { lignes: L, releves }, config: cfg, close: true });
  assert.equal(r.total.complet, true, JSON.stringify(r.alertes)); assert.equal(r.mois[6].pret, 0);
  const r2 = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens, pointage: { lignes: [...L, D('2025-07-05', 10)], releves }, config: cfg, close: true });
  assert.equal(r2.mois[6].pret, 1000);
  const cfg3 = [{ nomCourt: 'A', prets: [{ ...PRET, suspensions: [{ mois: ['2025-7'], source: 'x' }] }] }];
  const r3 = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens, pointage: { lignes: L, releves }, config: cfg3, close: true });
  assert.equal(r3.total.complet, false, 'suspension mal écrite = prêt mal décrit');
});

testD('D78 : suspensions lues par l’appli dans les papiers de la banque (pointage.papiersPret), plus aucune écrite à la main', async () => {
  const fs = await import('node:fs');
  const { lirePapierPret } = await import('../api/_pret_papier.js');
  const papier = { fichier: 'Courbevoie/pause.pdf', ...lirePapierPret(donnee('prets/ca-pause-2512919.txt', 'utf8')) };
  const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [] }];
  const releves = Array.from({ length: 12 }, (_, i) => ({ compte: 'BANQUE-A', mois: `2025-${String(i + 1).padStart(2, '0')}`, ok: true }));
  const L = Array.from({ length: 6 }, (_, i) => D(`2025-${String(i + 1).padStart(2, '0')}-05`, 10));
  const cfg = [{ nomCourt: 'A', prets: [{ ...PRET, numero: '2512919' }] }];
  const sans = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens, pointage: { lignes: L, releves }, config: cfg, close: true });
  assert.equal(sans.total.complet, false, 'sans le papier : juillet à décembre non lus');
  const r = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens, pointage: { lignes: L, releves, papiersPret: [papier] }, config: cfg, close: true });
  assert.equal(r.total.complet, true, JSON.stringify(r.alertes));
  assert.deepEqual(r.biens[0].prets[0].suspendus, ['2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12']);
  assert.ok(r.sources.some((x) => /pause\.pdf/.test(x)));
  // autre numéro de prêt : le papier ne s'applique pas
  const autre = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens, pointage: { lignes: L, releves, papiersPret: [{ ...papier, numero: '999' }] }, config: cfg, close: true });
  assert.equal(autre.total.complet, false);
  assert.ok(LMNP.biens.flatMap((b) => b.prets || []).every((p) => !p.suspensions), 'D78 : aucune suspension écrite à la main dans les réglages');
});

testD('D84 : intérêts de l’année lus dans le tableau de la banque, part du bien appliquée, mois manquants dits', async () => {
  const fs = await import('node:fs');
  const { lirePapierPret } = await import('../api/_pret_papier.js');
  const T = (n) => donnee(`prets/${n}`, 'utf8');
  const papiers = [{ fichier: 'M/2022-07-07 - Tableau amortissement prêt.pdf', ...lirePapierPret(T('lcl-initial-mtv-2022.txt')) },
    { fichier: 'M/2025-06-12 - Tableau amortissement prêt report.pdf', ...lirePapierPret(T('lcl-report-mtv.txt')) }];
  const biens = [{ nom: 'A', lignesRecettes: [], lignesCharges: [] }];
  const cfg = [{ nomCourt: 'A', prets: [{ ...PRET, numero: '50005188AN7X11AH', quotePart: 'bien' }], quotePart: 27.94 }];
  const r = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens, pointage: { lignes: [], releves: [], papiersPret: papiers }, config: cfg, close: true });
  const it = r.biens[0].prets[0].interetsTableau;
  assert.ok(it, JSON.stringify(r.biens[0].prets[0]));
  assert.equal(it.complet, true); assert.equal(it.sources.length, 2);
  assert.equal(it.centimes, 120262, 'part du studio 27,94 % de 4 304,29 €');
  const sans = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens, pointage: { lignes: [], releves: [], papiersPret: [papiers[1]] }, config: cfg, close: true });
  assert.equal(sans.biens[0].prets[0].interetsTableau.complet, false);
  assert.equal(sans.biens[0].prets[0].interetsTableau.manquants.length, 6);
});

// DC41 (Franck, 09/12/2026 20 h 16 : « je veux tous les détails des grandes familles de dépenses ») : dépenses par famille =
// colonne « Catégorie » du registre telle qu'écrite ; achats à amortir à part ; la somme des familles = les dépenses, toujours.
test('DC41 : dépenses par famille (catégorie du registre), par appartement et au total ; somme = dépenses', () => {
  const biens = [
    { nom: 'A', lignesRecettes: [R('2025-01-10', 100000)], lignesCharges: [C('2025-01-05', 20000, 242, 'Charge', 'Ménage'), C('2025-03-05', 5000, 242, 'Charge', 'Ménage'),
      C('2025-02-01', 30000, 244, 'Charge', 'Impôts', 'Taxe foncière'), C('2025-04-01', 7000, 294, 'Charge', 'Intérêts'), C('2025-05-01', 4000, 242, 'Charge', '  Énergie '),
      C('2025-06-01', 9999, 242, 'Perso', 'Ménage'), C('2025', 1500, 242, 'Charge', 'Copropriété')] },
    { nom: 'B', lignesRecettes: [], lignesCharges: [C('2025-02-02', 3000, 242, 'Charge', 'Énergie'), C('2025-02-03', 200, 242, 'Charge', '')] }];
  const acq = [{ bien: 'A', date: '2025-07-01', montant: 131029 }];
  const r = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-09', biens, acquisitions: acq, pointage: { lignes: [] }, config: [{ nomCourt: 'A', prets: [PRET] }, { nomCourt: 'B', prets: [] }], close: true });
  const a = r.biens[0], b = r.biens[1];
  assert.deepEqual(a.familles, [{ nom: 'Achats à amortir', montant: 131029 }, { nom: 'Ménage', montant: 25000 }, { nom: 'Énergie', montant: 4000 }, { nom: 'Copropriété', montant: 1500 }]);
  assert.deepEqual(b.familles, [{ nom: 'Énergie', montant: 3000 }, { nom: 'Divers', montant: 200 }]);
  for (const x of [a, b]) assert.equal(x.familles.reduce((s, f) => s + f.montant, 0), x.depenses);
  assert.deepEqual(r.total.familles, [{ nom: 'Achats à amortir', montant: 131029 }, { nom: 'Ménage', montant: 25000 }, { nom: 'Énergie', montant: 7000 }, { nom: 'Copropriété', montant: 1500 }, { nom: 'Divers', montant: 200 }]);
  assert.equal(r.total.familles.reduce((s, f) => s + f.montant, 0), r.total.depenses);
});

test('DC41 : année ouverte, familles limitées aux mois finis (comme les dépenses) ; lignes sans mois exclues tant que l’année n’est pas close', () => {
  const biens = [{ nom: 'A', lignesRecettes: [R('2026-01-10', 1000)], lignesCharges: [C('2026-01-05', 100, 242, 'Charge', 'Ménage'), C('2026-03-05', 900, 242, 'Charge', 'Ménage'), C('2026', 50, 242, 'Charge', 'Copropriété')] }];
  const r = cashflowLMNP({ an: 2026, aujourdhui: '2026-03-02', biens, pointage: { lignes: [] }, config: [{ nomCourt: 'A', prets: [] }] });
  assert.deepEqual(r.biens[0].familles, [{ nom: 'Ménage', montant: 100 }]);
  assert.equal(r.biens[0].depenses, 100);
});
