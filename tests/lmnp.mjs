// Tests des règles de l'outil LMNP (sans réseau) : node tests/lmnp.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { destination, nomFichier, factureConnue, nomFacture, sujetCompta, COMPTABLE, DOSSIERS_COMPTA } from '../api/_lmnp_mails.js';
import { recouperPlaquette, controleQuotesParts, recoupementsLMNP } from '../api/_lmnp_recoupements.js'; // 06/12 (L2, L8)
import { LMNP as CONFIG_LMNP } from '../api/_config.js';
import { jeuEmploye } from '../api/_prive.js';
import { BIENS, cases, dateDuNom, calculerChiffres, repartirParMois, centimes, projeter, liasseLMNP, ligneLiasse, dotationAchat, appliquerDecisions, cleDoc, voyant, catalogueRegle, decisionsCorrigees, decisionValide, nonReconnus } from '../api/_lmnp.js';
import { registreEssai, registreVrai } from './aide-registre.js';

if (!registreVrai || ['lmnp.json', 'commun.json'].some((n) => jeuEmploye(n) !== 'vrai')) {
  if (process.env.CI && process.env.QG_CLE_DONNEES_TEST) throw new Error('clé des données de test donnée, mais jeu inventé employé');
  console.log('tests/lmnp.mjs : sautés, vrais montants LMNP ou vrai registre absents sur ce poste (lancés en recette)');
  process.exit(0);
}
const doc = (bien, id) => BIENS.find((b) => b.id === bien).docs.find((d) => d.id === id);
const f = (...noms) => noms.map((nom) => ({ nom, lien: 'x' }));
const etats = (cs) => cs.map((c) => c.etat);
const AUJ = '2026-11-09';

// Dates lues dans les noms
assert.deepEqual(dateDuNom('2026-05-19 - EDF - Arles.pdf'), { an: 2026, mois: 5, jour: 19 });
assert.deepEqual(dateDuNom('2026-03 - Ohm Energie - Courbevoie.pdf'), { an: 2026, mois: 3, jour: null });
assert.deepEqual(dateDuNom('2026 - Liste depenses Arles.xlsx'), { an: 2026, mois: null, jour: null });
assert.equal(dateDuNom('courbevoie.pdf'), null);
assert.equal(dateDuNom('20261 - x'), null);

// Box RED Arles : janv.–oct. présents, novembre pas encore dû (20/11 + 7 j), décembre à venir
const red = f(...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((m) => `2026-${String(m).padStart(2, '0')}-20 - RED by SFR - Box internet - 24,46 € - Arles.pdf`));
assert.deepEqual(etats(cases(doc('arles', 'box'), red, 2026, AUJ)), ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'a_venir', 'a_venir']);

// Électricité Arles : EDF tous les 2 mois puis OHM ; le relevé d'eau « pas une facture » ne compte jamais
const elec = f('2026-01-19 - EDF facture electricite - Arles.pdf', '2026-03-19 - EDF facture electricite - Arles.pdf',
  '2026-05-19 - EDF facture electricite - Arles.pdf', '2026-07 - Ohm Energie facture electricite R1 - Arles.pdf',
  '2026-08 - Ohm Energie facture electricite R2 - Arles.pdf', '2026-10 - Ohm Energie facture electricite R4 - Arles.pdf');
const ce = cases(doc('arles', 'elec'), elec, 2026, AUJ);
assert.deepEqual(ce.map((c) => c.libelle + ':' + c.etat), ['janv.:ok', 'mars:ok', 'mai:ok', 'juil.:ok', 'août:ok', 'sept.:manque', 'oct.:ok', 'nov.:a_venir', 'déc.:a_venir']);
const eau = cases(doc('arles', 'eau'), f('2026-02-28 - ACCM Eau - Relevé compteur (info, pas une facture) - Arles.msg'), 2026, AUJ);
assert.equal(eau[0].etat, 'manque');

// Booking : absence = « à vérifier » (pas de réservation possible), jamais « manquant »
const bk = cases(doc('saintmaurice', 'booking'), f('2026-02-03 - Booking - Commission janvier - 56,45 € - Saint-Maurice.pdf'), 2026, AUJ);
// 05/12 : la facture émise le 3 du mois couvre les nuits du mois d'avant (moisSuivant) : « Commission janvier » reçue le 03/02 = janvier
assert.equal(bk[0].etat, 'ok');
assert.equal(bk[1].etat, 'a_verifier');

// Cleerz : rapport et facture ne se confondent pas
const cl = f('2026-01 Rapport gestion Cleerz Courbevoie (fiche1).pdf', '2026-01 - CBV Cleerz Facture FAC-2026-02-623 (janvier).pdf', '2026-02 Facture Cleerz Courbevoie F-554.pdf');
assert.deepEqual(etats(cases(doc('courbevoie', 'rapport'), cl, 2026, AUJ)).slice(0, 2), ['ok', 'manque']);
assert.deepEqual(etats(cases(doc('courbevoie', 'facture'), cl, 2026, AUJ)).slice(0, 2), ['ok', 'ok']);

// Copro par trimestre (Saint-Maurice, ETC Gestion)
const co = f('2026-01-15 - AF T1 2026 - ETC Gestion - Saint-Maurice.pdf', '2026-04-24 - AF T2 2026 - ETC Gestion - Saint-Maurice.pdf', '2026-10-05 - AF T4 2026 - ETC Gestion - Saint-Maurice.pdf');
assert.deepEqual(etats(cases(doc('saintmaurice', 'copro'), co, 2026, AUJ)), ['ok', 'ok', 'manque', 'ok']);

// Attestation d'intérêts 2026 : attendue début 2027 → à venir
assert.equal(cases(doc('lehavre', 'pret'), [], 2026, AUJ)[0].etat, 'a_venir');
assert.equal(cases(doc('lehavre', 'pret'), f('2027-01-15 - LCL attestation intérêts 2026 - Le Havre.pdf'), 2026, '2027-03-10')[0].etat, 'ok');
assert.equal(cases(doc('lehavre', 'pret'), [], 2026, '2027-03-10')[0].etat, 'manque');

// Taxe foncière : à venir jusqu'au 31/10, manquante ensuite
assert.equal(cases(doc('lehavre', 'tf'), [], 2026, '2026-10-31')[0].etat, 'a_venir');
assert.equal(cases(doc('lehavre', 'tf'), [], 2026, AUJ)[0].etat, 'manque');
assert.equal(cases(doc('lehavre', 'tf'), f('2026-09-01 - Taxe foncière 2026 - 734 € - Le Havre.pdf'), 2026, AUJ)[0].etat, 'ok');

// ---------- Chiffres ----------
assert.equal(centimes(1234.5), 123450);
assert.equal(centimes('1 234,56 €'), 123456);
assert.equal(centimes('-13,13'), -1313);
assert.equal(centimes('abc'), null);

// Registre 2026 (copie refaite le 05/12 depuis le vrai registre, faille A13 ; empreinte dans config/lmnp.json › copieTest)
const j = registreEssai();
const obj = (v) => { const [h, ...l] = v; return l.map((r) => Object.fromEntries(h.map((c, i) => [c, r[i]]))); };
const ch = calculerChiffres({ charges: obj(j.Charges), recettes: obj(j.Recettes), amortissements: obj(j.Amortissements), reports: obj(j.Reports) });
const parNom = Object.fromEntries(ch.biens.map((b) => [b.nom, b]));
assert.equal(parNom['Saint-Maurice'].charges, 1023041); // + honoraires Fideliance, clé, ticket Monoprix, double de clé (ajoutés le 16-18/11)
assert.equal(parNom.Courbevoie.charges, 2005536);
assert.equal(parNom.Arles.charges, 1119697); // + factures de la conciergerie (25/11)
assert.equal(parNom['Saint-Maurice'].recettes, 2376474); // Gervais (Compté = Non) exclu
assert.equal(ch.total.avantAmort, 2409075);
assert.equal(ch.fiscal.imposable, 0);
// Achats 2026 à amortir (chauffe-eau, ballon, volet : 3 399,55 € en avril) : 10 ans, 275 jours en 2026 → 256,13 €
assert.equal(ch.acquisitions.length, 1);
assert.equal(ch.acquisitions[0].dotation, 25613);
assert.equal(ch.fiscal.reportsFin.ard, 2382938); // 23 361 € reportés (liasse 2025 corrigée) + part non déduite en 2026
assert.equal(ch.fiscal.reportsFin.deficits, 2193700); // 14 219 + 7 718, intacts
assert.equal(ch.fiscal.marge, 2193700 + 2382938);
assert.deepEqual(ch.erreurs, []);
const li = liasseLMNP(ch, { immobilisations: obj(j.Immobilisations), bilan: obj(j['Bilan N-1']) });
assert.deepEqual(li.controles.filter((x) => !x.ok), []);
assert.equal(ch.reportsProvisoires, null); // liasse 2025 corrigée reçue : plus de report « provisoire »
assert.equal(li.b[218], ch.total.recettes);
assert.equal(li.c.brutFin, 71859355); // 715 194 + 3 399,55 €
assert.equal(li.a.empruntsN1, 47132400);
// 06/12 (L8, CP17) : chaque ligne mixte du vrai registre 2026 recalculée au centime avec la quote-part de la config (64,1 %).
// Le registre arrondit au plus proche (21 lignes sur 26 le montrent). 5 lignes ont 1 centime de moins : 3 fautes d'1 centime
// (appels T1 et T2, taxe foncière) et 2 demi-centimes exacts (349,345 et 246,785) : « à noter », non bloquantes
assert.deepEqual(controleQuotesParts(ch, BIENS).filter((x) => !x.ok).map((x) => [x.objet, x.lu, x.attendu]), [
  ['Appel de fonds T1 2026', 100812, 100813], ['Appel de fonds T2 2026', 81570, 81571], ['Taxe foncière 2026', 118969, 118970],
  ['Travaux plomberie (acompte)', 34934, 34935], ['Travaux plomberie (solde)', 24678, 24679]]);
assert.equal(controleQuotesParts(ch, BIENS).filter((x) => x.ok).length, 21);
assert.ok(controleQuotesParts(ch, BIENS).filter((x) => !x.ok).every((x) => x.etat === 'a_noter' && !x.bloquant));
assert.equal(controleQuotesParts(ch, BIENS).filter((x) => /demi-centime exact/.test(x.nom)).length, 2);
// 06/12 (L2, L7, L14) : liasse 2026 avec ses recoupements : plaquette 2026 et FEC 2026 « à venir », prix d'achat hors terrain à renseigner
// 07/12 (L14) : plus de grand livre du cabinet dès l'exercice 2026 (D01) : « sans objet », non bloquant
const li26 = liasseLMNP(ch, { immobilisations: obj(j.Immobilisations), bilan: obj(j['Bilan N-1']), verifs: { an: 2026, fecPrec: null, fecAn: null, grandLivre: null } });
assert.deepEqual([...new Set(li26.recoupements.filter((x) => !x.ok).map((x) => x.etat))].sort(), ['a_noter', 'inconnu', 'sans_objet']); // 07/12 (DC24) : plaquette 2026 sans objet (D01), plus rien « à venir » (test aligné après la fusion DC24 + audit-suite)
assert.equal(li26.points.filter((p) => /^À noter \(non bloquant\)/.test(p)).length, 5);
assert.ok(li26.controles.some((x) => !x.ok && /prix d'achat hors terrain|composants/i.test(x.libelle)), 'composants non vérifiés = bloquant');
assert.ok(!li26.controles.some((x) => /à venir/.test(x.libelle)), 'à venir : pas bloquant');
assert.equal(recoupementsLMNP({ an: 2026, ch, liasse: li26, cfg: CONFIG_LMNP, close: true }).filter((x) => x.bloquant).length, 0);

// ---------- Déclaration : on refait la liasse 2025 de Fideliance avec le moteur ----------
const R25 = [['Saint-Maurice', 47240], ['Courbevoie', 23275], ['Montévrain', 8249], ['Le Havre', 5688], ['Arles', 4503]];
const AM25 = [ // [bien, bâti, agencements, mobilier] — plaquette 2025
  ['Le Havre', 1365, 104, 77], ['Montévrain', 1848, 1147, 346], ['Saint-Maurice', 2647, 1076, 0], ['Arles', 2224, 244, 218], ['Courbevoie', 3927, 12449, 2254]];
const in25 = (ard) => ({
  an: 2025,
  recettes: R25.map(([Bien, Montant]) => ({ Date: '2025-12', Bien, Montant, 'Compté': 'Oui' })),
  charges: [
    { Date: '2025-12', Bien: 'Arles', 'Catégorie': 'Entretien', Objet: 'Autres charges externes', 'Montant TTC': 35113, 'Déductible': 35113, Traitement: 'Charge' },
    { Date: '2025-12', Bien: 'Arles', 'Catégorie': 'Impôts', Objet: 'Taxes foncières + CFE', 'Montant TTC': 3214, 'Déductible': 3214, Traitement: 'Charge' },
    { Date: '2025-12', Bien: 'Arles', 'Catégorie': 'Prêt', Objet: "Intérêts d'emprunt", 'Montant TTC': 6606, 'Déductible': 6606, Traitement: 'Charge' },
    ...[['Terrain', 31020], ['Construction', 105468], ['Agencements', 19790], ['Mobilier', 2637]].map(([Objet, m]) => ({ Date: '2025-03', Bien: 'Saint-Maurice', 'Catégorie': 'Immobilisation', Objet, 'Montant TTC': m, 'Déductible': 0, Traitement: 'À amortir', Remarque: 'Entrée Saint-Maurice, dotation déjà comptée' }))],
  amortissements: AM25.flatMap(([Bien, b, ag, mo]) => [{ Bien, Composant: 'Bâti', Montant: b }, { Bien, Composant: 'Agencements', Montant: ag }, { Bien, Composant: 'Mobilier', Montant: mo }]),
  reports: [{ Nature: 'Déficits antérieurs', Montant: 21937 }, { Nature: 'Amortissements reportés', Montant: ard }]
});
const IM25 = [['Terrains', 133770, 0], ['Constructions', 312130, 44503], ['Agencements', 83038, 60511], ['Mobilier', 27341, 23613]]
  .map(([c, b, a]) => ({ 'Catégorie': c, 'Valeur brute début': b, 'Amortissements début': a }));
const c25 = calculerChiffres(in25(0));
const l25 = liasseLMNP(c25, { immobilisations: IM25 });
assert.equal(c25.reportsProvisoires, null); // sans « provisoire » : pas d'avertissement
const E = (x) => x * 100;
// Lignes de la liasse Fideliance 2025 (2033-B)
assert.deepEqual([l25.b[218], l25.b[232], l25.b[242], l25.b[244], l25.b[254], l25.b[264], l25.b[270], l25.b[294], l25.b[310], l25.b[352], l25.b[360], l25.b[370]],
  [88955, 88955, 35113, 3214, 29926, 68253, 20702, 6606, 14096, 14096, 14096, 0].map(E));
// 2033-C : 556 279 + 158 915 = 715 194 ; amortissements 128 627 + 29 926 = 158 553 (Fideliance arrondit le début à 128 628)
assert.equal(l25.c.brutFin, E(715194));
assert.equal(l25.c.amortFin, E(158553));
assert.deepEqual(l25.c.lignes.map((x) => x.amortFin), [0, 56514, 75531, 26508].map(E));
// 2033-D : 21 937 − 14 096 = 7 841 ; 2031 ligne 7 et case 5NA = 14 096
assert.deepEqual([l25.d[982], l25.d[983], l25.d[870]], [21937, 14096, 7841].map(E));
assert.equal(l25.d2031.benefice, E(14096));
assert.equal(l25.d2042['5NA'], E(14096));
assert.deepEqual(l25.controles.filter((x) => !x.ok), []);
// Règle du Conseil d'État (15/04/2015) : les amortissements reportés passent avant les déficits
const l25b = liasseLMNP(calculerChiffres(in25(13292)), { immobilisations: IM25 });
assert.deepEqual([l25b.b[350], l25b.b[352], l25b.b[360], l25b.d[870], l25b.d.ard.fin], [13292, 804, 804, 21133, 0].map(E));
assert.deepEqual(l25b.controles.filter((x) => !x.ok), []);
// D234 (15/12/2026, audit G2) : plus de capital individuel « solde » : sans écritures de l'an dernier (capital d'ouverture) ni
// apports et prélèvements, le 2033-A reste « à compléter », jamais équilibré de force. Le bilan 2025 refait depuis les écritures du
// cabinet = liasse déposée, case par case : tests/bilan-lmnp-sans-calage.test.js.
const BN25 = [{ Poste: 'Emprunts', Montant: 471324 }, { Poste: 'Fournisseurs', Montant: 1032 }, { Poste: 'Disponibilités', Montant: 0 }];
const a25 = liasseLMNP(c25, { immobilisations: IM25, bilanN: BN25 }).a;
assert.equal(a25.cases, null);
assert.ok(a25.manque.some((m) => /capital de l'exploitant/.test(m)) && a25.manque.some((m) => /^apports de l'exploitant/.test(m)) && a25.manque.some((m) => /^prélèvements de l'exploitant/.test(m)));
assert.equal(liasseLMNP(c25, { immobilisations: IM25 }).a.cases, null); // sans onglet « Bilan N » : à compléter, jamais 0
// 2031 bis (cadres E et I) = 14 096 ; état 39 C 2025 avec 13 292 reportés : tout imputé (G = 13 292, H = 0, règle du Conseil d État)
assert.equal(l25.d2031bis.E.quotePartNonPro, E(14096));
// 06/12 (L2) : le même recoupement, générique et piloté par l'année (config/lmnp.json › plaquettes) : 2025 identique case par case,
// 2026 « sans objet » (D01, DC24), jamais vert
const rp25 = recouperPlaquette(2025, l25, CONFIG_LMNP.plaquettes);
assert.ok(rp25.length >= 17); assert.deepEqual(rp25.filter((x) => !x.ok), []);
assert.deepEqual(recouperPlaquette(2026, l25, CONFIG_LMNP.plaquettes).map((x) => [x.etat, x.ok]), [['sans_objet', false]]); // 07/12 (DC24) : plus de plaquette du cabinet dès 2026 (D01), relecture de l'expert (D07)
assert.equal(l25.d2031bis.I.autresLocationsMeublees.benefice, E(14096));
assert.deepEqual([l25b.e39.total.B, l25b.e39.total.C, l25b.e39.total.G, l25b.e39.total.H], [13292, 0, 13292, 0].map(E));
// Lignes de la liasse : impôts → 244, intérêts → 294, assurance emprunteur (catégorie Prêt) → 242
assert.equal(ligneLiasse('Impôts', 'Taxe foncière'), 244);
assert.equal(ligneLiasse('Prêt', 'Intérêts prêt 2026'), 294);
assert.equal(ligneLiasse('Prêt', 'Assurance emprunteur'), 242);
assert.equal(dotationAchat(100000, '2026-07-01', '', 2026).dotation, Math.round(100000 * 184 / 3650));

// Cas simples : l'amortissement ne crée jamais de déficit ; déficit passé imputé en dernier
const un = (rec, chg, am, def, ard) => calculerChiffres({
  recettes: [{ Bien: 'Arles', Montant: rec, 'Compté': 'Oui' }], charges: [{ Bien: 'Arles', 'Montant TTC': chg, 'Déductible': chg, Traitement: 'Charge' }],
  amortissements: [{ Bien: 'Arles', Montant: am }], reports: [{ Nature: 'Déficits antérieurs', Montant: def }, { Nature: 'Amortissements reportés', Montant: ard }] }).fiscal;
assert.deepEqual([un(10000, 2000, 5000, 1000, 0).imposable, un(10000, 2000, 5000, 1000, 0).marge], [200000, 0]);
assert.deepEqual([un(10000, 2000, 9000, 0, 0).imposable, un(10000, 2000, 9000, 0, 0).reportsFin.ard], [0, 100000]);
assert.deepEqual([un(1000, 3000, 500, 0, 0).reportsFin.deficits, un(1000, 3000, 500, 0, 0).reportsFin.ard], [200000, 50000]);
assert.equal(un(10000, 2000, 5000, 4000, 0).imposable, 0); // 8 000 − 5 000 − 3 000 de déficit (sur 4 000)
assert.equal(un(10000, 2000, 5000, 4000, 0).reportsFin.deficits, 100000);

// Projection : rythme moyen par bien, ou montants saisis
const pr = projeter(ch, { tmi: 30 });
assert.equal(pr.biens.find((b) => b.nom === 'Le Havre').moisCouverts, 9);
assert.equal(pr.biens.find((b) => b.nom === 'Le Havre').auto.recettes, 198000); // 5 940 / 9 × 3
const zero = projeter(ch, { tmi: 30, plus: Object.fromEntries(ch.biens.map((b) => [b.nom, { recettes: 0, charges: 0 }])) });
assert.equal(zero.fiscal.imposable, ch.fiscal.imposable);
const beaucoup = projeter(ch, { tmi: 30, plus: { ...Object.fromEntries(ch.biens.map((b) => [b.nom, { recettes: 0, charges: 0 }])), Arles: { recettes: ch.fiscal.marge + 100000, charges: 0 } } });
assert.equal(beaucoup.fiscal.imposable, 100000); // 1 000 € au-delà de la marge
assert.equal(beaucoup.impot.total, 30000 + 18600);


// ---------- Réponses de Franck dans « On en est où ? » ----------
{
  const cs = [{ periode: '2026-09', etat: 'manque' }, { periode: '2026-10', etat: 'manque' }, { periode: '2026-11', etat: 'a_venir' }];
  const dec = { [cleDoc('arles', 'box', '2026-09')]: 'sansobjet', [cleDoc('arles', 'box', '2026-10')]: 'depose|2026-11-09', [cleDoc('arles', 'box', '2026-11')]: 'sansobjet' };
  const r = appliquerDecisions('arles', { id: 'box' }, cs, dec, '2026-11-10');
  assert.deepEqual(r.map((c) => c.etat), ['ok', 'manque', 'a_venir']); // sans objet → réglé ; déposé → reste « manque » mais marqué ; à venir inchangé
  assert.equal(r[1].depose, '2026-11-09');
  assert.equal(appliquerDecisions('arles', { id: 'box' }, cs, dec, '2026-11-20')[1].depose, undefined); // déposé il y a plus de 3 jours et toujours pas rangé : redemandé
}

// ---------- « Introuvable » (17/11) : ni reçu, ni redemandé ----------
{
  const cs = [{ periode: 'unique', etat: 'manque' }];
  const r = appliquerDecisions('arles', { id: 'diag' }, cs, { 'doc|arles|diag|unique': 'introuvable' }, '2026-11-17');
  assert.equal(r[0].etat, 'introuvable');
  // les 4 documents marqués « sans objet » le 16/11 passent en « introuvable » ; une vraie décision « sans objet » reste
  const d = decisionsCorrigees({ 'doc|courbevoie|mandat|unique': 'sansobjet', 'doc|arles|box|2026-09': 'sansobjet' });
  assert.equal(d['doc|courbevoie|mandat|unique'], 'introuvable');
  assert.equal(d['doc|arles|box|2026-09'], 'sansobjet');
  // 04/12 : DPE / meubles d'Arles gris en 2026, rouges en 2025 — une décision de Franck sur un document unique vaut pour toutes les années
  const d25 = decisionsCorrigees({}, [{ 'doc|lehavre|origine|unique': 'depose|2026-11-20', 'doc|arles|box|2026-09': 'sansobjet' }]);
  assert.equal(d25['doc|lehavre|origine|unique'], 'depose|2026-11-20');
  assert.equal(d25['doc|arles|box|2026-09'], undefined);
  assert.equal(d25['doc|arles|diag|unique'], 'introuvable');
  assert.equal(decisionsCorrigees({ 'doc|lehavre|origine|unique': 'sansobjet' }, [{ 'doc|lehavre|origine|unique': 'introuvable' }])['doc|lehavre|origine|unique'], 'sansobjet');
  assert.ok(decisionValide('doc|arles|diag|unique', 'introuvable'));
  assert.ok(decisionValide('fic|01ABCDEF2345', 'montevrain|copro'));
  assert.ok(decisionValide('fic|01ABCDEF2345', 'ignore'));
  assert.ok(!decisionValide('fic|01ABCDEF2345', 'n importe quoi'));
  assert.ok(!decisionValide('doc|arles|diag|unique', 'perso'));
}

// ---------- « À classer » : fichiers rangés que l'outil ne reconnaît pas (17/11) ----------
{
  const docsM = BIENS.find((b) => b.id === 'montevrain').docs;
  const fic = (id, nom) => ({ id, nom, lien: 'x', dossier: '01 - Immobilier/11.LMNP/114-Montévrain - Studio FM' });
  const liste = [
    fic('a1', '2026-03-20 - Immo Baltard CRG - Montévrain.pdf'), // reconnu (relevé de gérance)
    fic('a2', '2026-04-02 - Courrier ASL - Montévrain.pdf'), // pas reconnu → à classer
    fic('a3', '2026-05-10 - Leroy Merlin - robinet 34,90 € - Montévrain.pdf'), // facture de dépense (montant) → pointage
    fic('a4', '2025-06-01 - Courrier ancien - Montévrain.pdf'), // autre année
    fic('a5', 'scan sans date.pdf'), // pas de date
    fic('a6', '2026-07-01 - notes.json'), // pas un document
    fic('a7', '2026-08-01 - Lettre inconnue - Montévrain.pdf') // déjà classé par Franck
  ];
  const r = nonReconnus(docsM, liste, 2026, { 'fic|a7': 'ignore' });
  assert.deepEqual(r.map((x) => x.id), ['a2']);
  // fichier classé à la main : compte pour le document choisi même si son nom ne contient pas les bons mots
  const copro = docsM.find((x) => x.id === 'copro');
  const cs = cases(copro, [{ ...fic('a2', '2026-04-02 - Courrier ASL - Montévrain.pdf'), pour: 'copro' }], 2026, '2026-11-17');
  assert.deepEqual(cs.map((c) => c.etat), ['manque', 'ok', 'manque', 'a_venir']);
}

// ---------- Onglet « Collecte » ----------
assert.equal(voyant([]).etat, 'jamais');
assert.equal(voyant([{ status: 'completed', conclusion: 'success', created_at: 'x' }]).etat, 'ok');
assert.equal(voyant([{ status: 'completed', conclusion: 'failure', created_at: 'x' }, { status: 'completed', conclusion: 'success' }]).etat, 'panne');
assert.equal(voyant([{ status: 'in_progress' }, { status: 'completed', conclusion: 'success' }]).etat, 'encours');
{
  const cat = catalogueRegle(BIENS, { methodes: { 'arles|box': { collecte: 'seance', ou: 'Nouvel opérateur' } }, ajouts: [{ id: 'aj1', bien: 'arles', nom: 'Box Bouygues', mots: 'bouygues, bbox', freq: 'mois', collecte: 'mail', ou: 'Bouygues' }] });
  const arles = cat.find((b) => b.id === 'arles');
  const box = arles.docs.find((d) => d.id === 'box');
  assert.deepEqual([box.collecte, box.ou, box.regle], ['seance', 'Nouvel opérateur', true]);
  const aj = arles.docs.find((d) => d.id === 'aj1');
  assert.equal(aj.mots.test('2026-11-20 - BBox facture.pdf'), true);
  assert.equal(cases(aj, f('2026-10-20 - Bouygues - Box - Arles.pdf'), 2026, AUJ)[9].etat, 'ok');
  assert.equal(BIENS.find((b) => b.id === 'arles').docs.find((d) => d.id === 'box').collecte, 'robot:redsfr'); // le catalogue d'origine n'est pas modifié
}
// ---------- Collecte des mails ----------
const mail = (adr, sujet, recu = '2026-11-12T09:00:00Z') => ({ from: { emailAddress: { address: adr, name: '' } }, subject: sujet, receivedDateTime: recu });
assert.equal(destination(mail('elg@pouletimmobilier.fr', 'Relevé de gérance octobre')).dossier, '01 - Immobilier/11.LMNP/116-Comptabilité & Fiscalité LMNP/LMNP26/Le Havre');
assert.equal(destination(mail('agence@immobaltard.com', 'CRG novembre'), 'compte 00435').bien, 'Montévrain F2 (Pinel, hors LMNP)');
assert.equal(destination(mail('agence@immobaltard.com', 'CRG novembre'), 'compte 00433').bien, 'Montévrain');
assert.equal(destination(mail('service-client@ohm-energie.com', 'Votre facture'), 'PDL 22487698879756').bien, 'Saint-Maurice');
assert.equal(destination(mail('service-client@ohm-energie.com', 'Votre facture'), 'rien').dossier.endsWith('Justificatifs à classer'), true);
assert.equal(destination(mail('contact@axa.fr', 'Votre avis d\'échéance'), 'contrat 10473214904').bien, 'Arles');
assert.equal(destination(mail('contact@axa.fr', 'Votre attestation'), 'contrat auto 999'), null); // AXA perso : ignoré
assert.equal(destination(mail('ami@gmail.com', 'Facture')), null);
// 18/11 : documents des comptables rangés d'après leur CONTENU
assert.equal(sujetCompta('Grands-livres Monsieur CHELLI Franck STUDIO MONTEVRAIN LOYERS ARLES LE HAVRE COURBEVOIE CHELSY INVEST 2025 FCI 2025'), 'LMNP');
assert.equal(sujetCompta('Bilan 2025 FCI SAS holding, comptes annuels de FCI'), 'FCI');
assert.equal(sujetCompta('Liasse fiscale Chelsy Invest 2025'), 'Chelsy Invest');
assert.equal(sujetCompta('Déclaration 2042 impôt sur le revenu 2025'), 'Impôts perso');
assert.equal(sujetCompta('Facture honoraires'), null); // rien de sûr : pas deviné
assert.equal(sujetCompta('FCI et Chelsy Invest'), null); // ex aequo : pas deviné
assert.equal(sujetCompta('BOOST INVEST plaquette du 01 01 2025 au 31 12 2025, SCI Boost Invest'), 'BoostInvest');
assert.equal(DOSSIERS_COMPTA.BoostInvest, '01 - Immobilier/13.SCI & SAS/135.BoostInvest (SCI)/Administratif');
assert.equal(sujetCompta('SCI LES FREERIDERS comptes annuels'), 'Freeriders');
assert.equal(COMPTABLE.test('v.soubrier@crowe-fideliance.fr'), true);
assert.equal(DOSSIERS_COMPTA.LMNP, '01 - Immobilier/11.LMNP/116-Comptabilité & Fiscalité LMNP/Échanges comptables');
assert.equal(destination(mail('inconnu@exemple.fr', 'Facture LMNP Courbevoie')).dossier, '01 - Immobilier/11.LMNP/116-Comptabilité & Fiscalité LMNP/LMNP26/Courbevoie');
assert.equal(destination(mail('inconnu@exemple.fr', 'Documents'), '', 'Attestation LMNP 2025.pdf').dossier.endsWith('LMNP26/Justificatifs à classer'), true);
assert.equal(destination(mail('inconnu@exemple.fr', 'Facture'), 'parle de LMNP dans le corps', 'facture.pdf'), null); // corps non lu
assert.equal(destination(mail('csar@etcgestion.fr', 'AF T1 2027', '2027-01-15T09:00:00Z')).dossier.endsWith('LMNP27/Saint-Maurice'), true);
const nomF = nomFichier(mail('elg@pouletimmobilier.fr', 'x'), destination(mail('elg@pouletimmobilier.fr', 'x')), { nom: 'releve 10-2026.PDF' });
assert.equal(nomF, '2026-11-12 - Relevé de gérance Poulet (releve 10-2026) - Le Havre.pdf');
// 04/12 (audit LMNP-H1) : relevé de gérance reçu le 12/11 et qui cite « 10-2026 » = relevé d'OCTOBRE (moisSuivant), plus novembre
assert.equal(cases(doc('lehavre', 'crg'), f(nomF), 2026, '2026-12-31')[9].etat, 'ok'); // reconnu par « Ce qui manque »
assert.equal(cases(doc('lehavre', 'crg'), f(nomF), 2026, '2026-12-31')[10].etat, 'manque');


// Encaissé par mois
const sm = parNom['Saint-Maurice'];
assert.equal(sm.parMois[0], 30900 + 43900 + 79900 + 24900); // janvier : Booking 309 + Airbnb 439 + FCI 799 + Chelsy 249
assert.equal(sm.parMois[7], 226925 + 24900); // août : Booking 2 269,25 + Chelsy 249 (FCI fini en juillet)
assert.deepEqual(sm.aDetailler, []); // Booking détaillé par mois depuis le 18/11
assert.equal(parNom['Le Havre'].parMois[8], 66000); // sept. : 620 + 40
for (const b of ch.biens) assert.equal(b.parMois.reduce((s, v) => s + v, 0) + b.aDetailler.reduce((s, x) => s + x.montant, 0), b.recettes);
assert.deepEqual(repartirParMois('2026-03-12', 'Virement', 5000).mois, [{ mois: 3, montant: 5000 }]);
assert.equal(repartirParMois('2026-10', 'Versements 2026', 5000).mois.length, 0);
assert.equal(repartirParMois('2026-05', 'Loyers (3 x 100)', 29900).mois.length, 0); // total faux : pas réparti

// Factures Fideliance (14/11) : rangées directement chez la bonne société
const fid = (sujet) => ({ subject: sujet, from: { emailAddress: { address: 'contact-serris@crowe-fideliance.fr', name: 'Contact-serris' } }, receivedDateTime: '2026-11-13T14:58:52Z' });
const fFCI = factureConnue(fid('FIDELIANCE SERRIS - Facture n°00406342 à la date du 13/11/2026 pour FCI'));
assert.equal(fFCI.dossier, '02 - Activités Professionnelles/21.FCI/214 - Factures fournisseurs et frais/FRAIS 2026/1126');
assert.equal(nomFacture(fid('x'), fFCI, { nom: 'FCI Facture N° 00406342 13_11_2026.pdf' }), '2026-11-13 - Fideliance - Facture 00406342 - FCI.pdf'); // 07/12 (COL19) : nom unique
assert.equal(factureConnue(fid('FIDELIANCE SERRIS - Facture n°00406301 à la date du 13/11/2026 pour CHELSY INVEST')).dossier, '02 - Activités Professionnelles/22.Chelsy Invest/224 - Factures et frais');
assert.equal(factureConnue(fid('FIDELIANCE SERRIS - Facture n°00406300 à la date du 13/11/2026 pour CHELLI')).dossier, '01 - Immobilier/11.LMNP/116-Comptabilité & Fiscalité LMNP/LMNP26/Commun');
assert.equal(factureConnue(fid('RE: LMNP 2025 – vérification loyers')), null); // pas une facture : pas touché
assert.equal(factureConnue({ ...fid('Facture n°123456 pour FCI'), from: { emailAddress: { address: 'x@autre.fr' } } }), null);

console.log('OK : règles LMNP');
