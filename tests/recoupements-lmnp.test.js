// Recoupements de la liasse LMNP (06/12/2026, lot L2, L7, L8, L14 de docs/MATRICE-EXIGENCES.md). Tests écrits avant le code.
// Règle commune : jamais de faux vert. Sans donnée : « à venir », « à renseigner » ou « inconnu », toujours ok = false.
// Montants en centimes (outil, FEC), euros dans la config (plaquette, prix d'achat, écarts expliqués).
import test from 'node:test';
import { donnee, testDonnees } from './donnees-lues.js';
const testD = testDonnees('lmnp-fec-2025.txt');
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { recouperPlaquette, composantsDepuisFEC, controleComposants, controleQuotesParts, soldesGrandLivre, comparerGrandLivreFEC, recoupementsLMNP } from '../api/_lmnp_recoupements.js';
import { controlesAmortissement } from '../api/_controles_compta.js';
import { parseFEC } from '../api/_fec.js';
import { LMNP, COMMUN } from '../api/_config.js';

const cfg = /** @type {any} */ (LMNP);
const biens = cfg.biens.filter((b) => b.type === 'bien');
const ko = (r) => r.filter((x) => !x.ok);

// ---------- L2 : liasse ↔ plaquette du cabinet, piloté par l'année ----------
const LIASSE = { b: { 218: 9612600, 310: 1328500 }, c: { brutFin: 76809600 }, d: { 870: 837700 }, d2031: { benefice: 1328500 } };
const PLAQ = { 2025: { source: 'plaquette test', b: { 218: 96126, 310: 13285 }, c: { brutFin: 768096 }, d: { 870: 8377 }, d2031: { benefice: 13285 } } };

// D70 (Franck 09/12) : la liasse est en euros arrondis ; un écart jusqu'à config/commun.json › arrondiLiasse.euros = arrondi, ok
const TOL = COMMUN.arrondiLiasse.euros * 100;
test('L2 : plaquette de l’année présente et identique → chaque case ok ; écart au-delà de l’arrondi → bloquant', () => {
  const r = recouperPlaquette(2025, LIASSE, PLAQ);
  assert.equal(r.length, 5);
  assert.deepEqual(ko(r), []);
  assert.ok(r.every((x) => x.etat === 'ok' && x.bloquant));
  const faux = recouperPlaquette(2025, { ...LIASSE, b: { ...LIASSE.b, 310: 1328500 + TOL + 100 } }, PLAQ);
  assert.deepEqual(ko(faux).map((x) => [x.code, x.case, x.etat, x.bloquant]), [['plaquette_ecart', 'b.310', 'ecart', true]]);
  assert.deepEqual(ko(recouperPlaquette(2025, { ...LIASSE, b: { ...LIASSE.b, 310: 1328500 + TOL } }, PLAQ)), [], 'cabinet arrondi à l’euro : écart d’arrondi = ok (D70)');
});

test('L2 : plaquette absente avant 2026 → « à venir », jamais vert, pas bloquant ; à partir de 2026 → sans objet (D01), relecture de l’expert (D07)', () => {
  const r = recouperPlaquette(2024, LIASSE, PLAQ);
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].code, r[0].etat, r[0].ok, r[0].bloquant], ['plaquette_a_venir', 'a_venir', false, false]);
  assert.match(r[0].nom, /2024.*à venir/);
  // 07/12 (DC24) : plus de plaquette du cabinet dès 2026 : jamais « à venir » à vie
  for (const an of [2026, 2027]) {
    const s = recouperPlaquette(an, LIASSE, cfg.plaquettes);
    assert.deepEqual([s[0].code, s[0].etat, s[0].ok, s[0].bloquant], ['plaquette_sans_objet', 'sans_objet', false, false], String(an));
    assert.match(s[0].nom, /plus d'expert-comptable dès 2026.*D07/); // 07/12 (T13) : année lue dans config/lmnp.json › cabinet
  }
});


test('L2 : case de la plaquette que l’outil ne calcule pas → inconnu (jamais vert) ; écart expliqué dans la config → ok « expliqué »', () => {
  const r = recouperPlaquette(2025, LIASSE, { 2025: { b: { 999: 10 } } });
  assert.deepEqual(r.map((x) => [x.etat, x.ok, x.bloquant]), [['inconnu', false, true]]);
  const e = recouperPlaquette(2025, { ...LIASSE, b: { 218: 9612600 + TOL + 100 } }, { 2025: { b: { 218: 96126 }, ecartsExpliques: { 'b.218': { ecart: TOL / 100 + 1, raison: 'écart connu du cabinet' } } } });
  assert.deepEqual(e.map((x) => [x.etat, x.ok]), [['explique', true]]);
  const mauvais = recouperPlaquette(2025, { ...LIASSE, b: { 218: 9612600 + TOL + 300 } }, { 2025: { b: { 218: 96126 }, ecartsExpliques: { 'b.218': { ecart: TOL / 100 + 1, raison: 'écart connu' } } } });
  assert.equal(mauvais[0].ok, false, 'explication d’un autre montant : l’écart reste bloquant');
});

// ---------- L7 : composants = prix d'achat hors terrain ----------
testD('L7 (règle) : prix hors terrain non renseigné = « à renseigner », bloquant, jamais vert', () => {
  const r = controlesAmortissement({ dotationsParCategorie: {}, avant: 0, apresAmort: 0, ard: { utilise: 0 }, composants: { Arles: 20000000 }, prixHorsTerrain: {} });
  const p = r.find((x) => x.code === 'prix_a_renseigner');
  assert.ok(p); assert.equal(p.ok, false); assert.equal(p.bloquant, true);
});

const FEC25 = parseFEC(donnee('lmnp-fec-2025.txt', 'latin1'));

testD('L7 : composants de chaque bien lus dans le FEC (immobilisations hors terrain 211), rattachés par le libellé', () => {
  const c = composantsDepuisFEC(FEC25, biens, cfg.fecComptes);
  assert.deepEqual(c.nonRattaches, []);
  // D95 (13/12) : construction seule (213) ; terrain 211, agencements 2181 et mobilier 2184 exclus
  assert.equal(c.parBien.Arles, 7413000);
  assert.equal(c.parBien['Saint-Maurice'], 10546800);
  assert.equal(c.parBien['Montévrain'], 6160000, '211300 STUDIO MONTEVRAIN est un terrain : exclu');
  assert.equal(Object.keys(c.parBien).length, 5);
});

test('L7 : contrôle par bien : prix non renseigné → à renseigner bloquant ; égal → ok ; écart > 1 € → bloquant sauf écart expliqué du même montant', () => {
  const comp = { parBien: { Arles: 8544166 }, nonRattaches: [] };
  const sans = controleComposants(comp, [{ nomCourt: 'Arles', prixAchatHorsTerrain: null }]);
  assert.deepEqual(sans.map((x) => [x.code, x.etat, x.ok, x.bloquant]), [['prix_a_renseigner', 'a_renseigner', false, true]]);
  assert.deepEqual(ko(controleComposants(comp, [{ nomCourt: 'Arles', prixAchatHorsTerrain: 85441.66 }])), []);
  assert.equal(controleComposants(comp, [{ nomCourt: 'Arles', prixAchatHorsTerrain: 80000 }])[0].etat, 'ecart');
  const ex = controleComposants(comp, [{ nomCourt: 'Arles', prixAchatHorsTerrain: 80000, composantsEcart: { ecart: 5441.66, raison: 'meubles achetés après l’acte' } }]);
  assert.deepEqual(ex.map((x) => [x.etat, x.ok]), [['explique', true]]);
  const inc = controleComposants(null, [{ nomCourt: 'Arles', prixAchatHorsTerrain: 80000 }]);
  assert.deepEqual(inc.map((x) => [x.etat, x.ok, x.bloquant]), [['inconnu', false, true]], 'pas de FEC : composants inconnus');
});

testD('L7 : config réelle : chaque bien loué a sa case prixAchatHorsTerrain (null = à renseigner)', () => {
  for (const b of biens) assert.ok('prixAchatHorsTerrain' in b, `${b.nom} : prixAchatHorsTerrain absent de config/lmnp.json`);
  const r = controleComposants(composantsDepuisFEC(FEC25, biens, cfg.fecComptes), biens);
  assert.equal(r.length, biens.length);
  assert.ok(r.every((x) => x.ok === (x.etat === 'ok' || x.etat === 'explique')), 'jamais de vert sans prix');
});

// ---------- L8 : quote-part recalculée au centime sur chaque ligne mixte ----------
const ligne = (montant, deductible, remarque = 'Mixte 64,1 %', traitement = 'Charge') => ({ date: '2026-01-15', fournisseur: 'F', objet: 'O', montant, deductible, remarque, traitement });
const chDe = (nom, lignes) => ({ biens: [{ nom, lignesCharges: lignes }] });

test('L8 : quote-parts lues dans la config : Montévrain 27,94 %, Saint-Maurice 64,1 %', () => {
  const q = Object.fromEntries(biens.filter((b) => b.quotePart != null).map((b) => [b.nomCourt, b.quotePart]));
  assert.deepEqual(q, { 'Montévrain': 27.94, 'Saint-Maurice': 64.1 });
});

test('L8 : chaque ligne mixte recalculée au centime (arrondi au plus proche) ; 1 centime d’écart = à noter (non bloquant), plus = bloquant', () => {
  const qp = [{ nomCourt: 'Saint-Maurice', quotePart: 64.1 }, { nomCourt: 'Montévrain', quotePart: 27.94 }];
  assert.deepEqual(ko(controleQuotesParts(chDe('Saint-Maurice', [ligne(157275, 100813), ligne(37114, 23790)]), qp)), []); // 1 572,75 × 64,1 % = 1 008,13
  const r = controleQuotesParts(chDe('Saint-Maurice', [ligne(157275, 100812), ligne(54500, 34934), ligne(157275, 100811), ligne(157275, 100815)]), qp);
  assert.deepEqual(ko(r).map((x) => [x.code, x.etat, x.bloquant, x.attendu, x.lu]), [
    ['quote_part_a_noter', 'a_noter', false, 100813, 100812], // faute d'1 centime
    ['quote_part_a_noter', 'a_noter', false, 34935, 34934], // 545 × 64,1 % = 349,345 : demi-centime exact
    ['quote_part_ecart', 'ecart', true, 100813, 100811], ['quote_part_ecart', 'ecart', true, 100813, 100815]]);
  assert.match(r[1].nom, /demi-centime exact/); assert.doesNotMatch(r[0].nom, /demi-centime/);
  assert.deepEqual(ko(controleQuotesParts(chDe('Montévrain', [ligne(110996, 31012, 'mixte 27,94 %')]), qp)), []);
  assert.equal(ko(controleQuotesParts(chDe('Saint-Maurice', [ligne(10000, 6000, 'Mixte 60 %')]), qp))[0].code, 'quote_part_taux', 'taux écrit ≠ taux de la config');
  assert.deepEqual(controleQuotesParts(chDe('Saint-Maurice', [ligne(10000, 10000, ''), ligne(10000, 0, 'Mixte 64,1 %', 'Perso')]), qp), [], 'lignes non mixtes ou non déduites : rien');
  const sansTaux = controleQuotesParts(chDe('Arles', [ligne(10000, 5000, 'Mixte 50 %')]), qp);
  assert.deepEqual(sansTaux.map((x) => [x.code, x.etat, x.ok, x.bloquant]), [['quote_part_a_renseigner', 'a_renseigner', false, true]]);
});

// ---------- L14 : grand livre ↔ FEC, compte par compte ----------
const GL = `=== Page 1 ===
GRAND LIVRE LMNP 2025
Compte 606100 EAU ELECTRICITE
15/03/2025 AC EDF 2 977,32
Total compte 606100 2 977,32 0,00
Compte 706100 LOYERS ARLES
Total compte 706100 0,00 4 802,35
Compte 408100 FACTURES NON PARVENUES
Total compte 408100 0,00 1 128,00`; // inventé

test('L14 : soldes du grand livre lus compte par compte (débit, crédit)', () => {
  const s = soldesGrandLivre(GL);
  assert.deepEqual(s.erreurs, []);
  assert.deepEqual(s.comptes['606100'], { lib: 'EAU ELECTRICITE', debit: 297732, credit: 0 });
  assert.deepEqual(s.comptes['706100'], { lib: 'LOYERS ARLES', debit: 0, credit: 480235 });
  assert.equal(soldesGrandLivre('').lu, false);
});

const fec = (comptes) => ({ comptes: Object.fromEntries(Object.entries(comptes).map(([n, [d, c]]) => [n, { lib: n, debit: d, credit: c }])) });

test('L14 : écart par compte nul → ok ; écart non expliqué → bloquant ; expliqué du même montant → ok', () => {
  const f = fec({ 606100: [297732, 0], 706100: [0, 480235], 408100: [0, 112800] });
  assert.deepEqual(ko(comparerGrandLivreFEC(soldesGrandLivre(GL), f, {})), []);
  const f2 = fec({ 606100: [297832, 0], 706100: [0, 480235], 408100: [0, 112800], 622600: [112800, 0] });
  const r = comparerGrandLivreFEC(soldesGrandLivre(GL), f2, {});
  assert.deepEqual(ko(r).map((x) => [x.compte, x.ecart, x.bloquant]), [['606100', -100, true], ['622600', -112800, true]]);
  const ex = comparerGrandLivreFEC(soldesGrandLivre(GL), f2, { 606100: { ecart: -1, raison: 'facture EDF saisie après l’édition du grand livre' }, 622600: { ecart: -1128, raison: 'honoraires passés après l’édition' } });
  assert.deepEqual(ko(ex), []);
  assert.ok(ex.filter((x) => x.etat === 'explique').length === 2);
});

test('L14 : le sens du solde compte : solde inversé = rouge ; solde sans sens écrit = inconnu', () => {
  const f = fec({ 706100: [0, 480235], 408100: [0, 112800] });
  const inverse = comparerGrandLivreFEC(soldesGrandLivre('Compte 706100 LOYERS ARLES\nTotal compte 706100 4 802,35 0,00'), fec({ 706100: [0, 480235] }), {});
  assert.deepEqual(inverse.map((x) => [x.etat, x.ok, x.ecart]), [['ecart', false, 960470]], 'débit au grand livre, crédit au FEC');
  const un = (t) => comparerGrandLivreFEC(soldesGrandLivre(`Compte 408100 FNP\nTotal compte 408100 ${t}\nCompte 706100 LOYERS\nTotal compte 706100 0,00 4 802,35`), f, {}).find((x) => x.compte === '408100');
  assert.deepEqual([un('1 128,00 C').etat, un('1 128,00 Créditeur').etat, un('-1 128,00').etat], ['ok', 'ok', 'ok']); // inventé
  assert.deepEqual([un('1 128,00 D').etat, un('1 128,00 D').ok, un('1 128,00 Débiteur').ecart], ['ecart', false, 225600], 'solde inversé : rouge'); // inventé
  assert.deepEqual([un('1 128,00').etat, un('1 128,00').ok, un('1 128,00').bloquant], ['inconnu', false, true], 'sens non écrit : jamais vert'); // inventé
  assert.equal(un('1 000,00').etat, 'ecart', 'montant différent : rouge même sans sens');
});

test('L14 : grand livre ou FEC absent → inconnu / à venir, jamais vert', () => {
  const f = fec({ 606100: [100, 0] });
  assert.deepEqual(comparerGrandLivreFEC(null, f, {}).map((x) => [x.etat, x.ok]), [['inconnu', false]]);
  assert.deepEqual(comparerGrandLivreFEC(soldesGrandLivre(GL), null, {}).map((x) => [x.etat, x.ok]), [['inconnu', false]]);
  assert.deepEqual(comparerGrandLivreFEC(null, null, {}).map((x) => [x.etat, x.ok, x.bloquant]), [['a_venir', false, false]]);
  assert.deepEqual(comparerGrandLivreFEC({ lu: true, comptes: {}, erreurs: ['ligne illisible'] }, f, {}).filter((x) => x.etat === 'inconnu').length, 1);
});

testD('L14 : FEC 2025 réel contre un grand livre qui en reprend les soldes : 0 écart sur tous les comptes', () => {
  const eur = (c) => (c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 }).replace(/ /g, ' ');
  const texte = Object.entries(FEC25.comptes).map(([n, v]) => `Compte ${n} ${v.lib.replace(/\d/g, '')}\nTotal compte ${n} ${eur(v.debit)} ${eur(v.credit)}`).join('\n');
  const r = comparerGrandLivreFEC(soldesGrandLivre(texte), FEC25, {});
  assert.deepEqual(ko(r), []);
  assert.equal(r.filter((x) => x.etat === 'ok').length, Object.keys(FEC25.comptes).length);
});

// ---------- Assemblage : la liste des recoupements de l'année ----------
testD('recoupementsLMNP : 2026 sans plaquette ni FEC 2026 → plaquette sans objet (D01), grand livre à venir ; année close → rien de bloquant', () => {
  const ch = chDe('Saint-Maurice', [ligne(157275, 100812)]);
  const r = recoupementsLMNP({ an: 2026, ch, liasse: LIASSE, fecPrec: FEC25, fecAn: null, grandLivre: null, cfg });
  const codes = new Set(r.map((x) => x.code));
  // 07/12 (D01) : plaquette et grand livre du cabinet sans objet dès 2026
  for (const c of ['plaquette_sans_objet', 'grand_livre_sans_objet', 'composants_prix', 'quote_part_a_noter'] /* D95 (13/12) : prix hors terrain renseignés */) assert.ok(codes.has(c), c);
  assert.ok(r.every((x) => x.exigence && ['L2', 'L7', 'L8', 'L14'].includes(x.exigence)));
  assert.ok(!r.some((x) => x.ok && !['ok', 'explique'].includes(x.etat)), 'vert seulement si vérifié');
  const close = recoupementsLMNP({ an: 2026, ch, liasse: LIASSE, fecPrec: FEC25, fecAn: null, grandLivre: null, cfg, close: true });
  assert.ok(close.every((x) => !x.bloquant));
});

// 06/12/2026 : vrai grand livre Fideliance (2025, loyers Saint-Maurice, PDF du 26/10/2026) : débit vide, « Total crédit solde ».
const GL_FIDELIANCE = `Grands-livres des comptes généraux Du 01/01/2025 au 31/12/2025
Exprimé en euros
Date Pièce Jnl Libellé Let. Débit Crédit Solde
Libellé compte 1CHELLI - Monsieur CHELLI Franck
Débit Let. Pièce Jnl Compte 706300 LOCATION HABITATION PRINCIPALE
03/07/2025 2507-VE -000001 VE BOOKING SAINT MAURICE 06/2025 852,00 -852,00
03/08/2025 2508-VE -000001 VE BOOKING SAINT MAURICE 07/2025 1 819,60 -2 671,60
31/12/2025 2512-OD -000009 OD AIRBNB 2025 23 786,90 -47 239,87
Total 47 239,87 -47 239,87
Total Classe 7 47 239,87 -47 239,87
Total des Mouvements
Total du Grand-Livre 47 239,87 47 239,87 -47 239,87 -47 239,87
FIDELIANCE SERRIS 26/10/2026 - 15:30 Page - 1`;

test('L14 : vrai grand livre Fideliance lu (débit vide : « Total crédit solde ») et comparé au FEC', () => {
  const gl = soldesGrandLivre(GL_FIDELIANCE);
  assert.deepEqual(gl.erreurs, []);
  assert.deepEqual(Object.keys(gl.comptes), ['706300']);
  assert.deepEqual([gl.comptes['706300'].debit, gl.comptes['706300'].credit], [0, 4723987]);
  assert.deepEqual(comparerGrandLivreFEC(gl, fec({ 706300: [0, 4723987] }), {}).map((x) => [x.etat, x.ok]), [['ok', true]]);
  assert.deepEqual(comparerGrandLivreFEC(gl, fec({ 706300: [0, 4700000] }), {}).map((x) => x.etat), ['ecart']);
  const bizarre = soldesGrandLivre('Compte 706300 LOC\nTotal 47 239,87 -40 000,00');
  assert.equal(bizarre.erreurs.length, 1, 'crédit et solde différents : illisible, jamais deviné');
  const egal = comparerGrandLivreFEC(soldesGrandLivre('Compte 606100 ACHATS\nTotal 100,00 100,00'), fec({ 606100: [10000, 0] }), {});
  assert.deepEqual(egal.map((x) => [x.etat, x.ok]), [['ecart', false]], 'débit et solde égaux lus débit = crédit : rouge, jamais faux vert');
});
