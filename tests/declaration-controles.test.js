// P7 et FC3 (06/12/2026) : déficits LMNP préremplis par l'administration comparés au registre (cases 5GA à 5GJ), et montants
// relus sur impots.gouv après la saisie comparés case par case à la feuille de contrôle (api/_declaration_controles.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { casesDeficitsLMNP, verifierDeficitsPreremplis, comparerSaisie, casesDuTexte, valeurCase, CASES_NON_GEREES } from '../api/_declaration_controles.js';
import { validerSaisie, fusionnerSaisie, saisieEffective, casesPourDeficits, TAILLE_MAX } from '../api/_saisie_relue.js';
import { calculerChiffres } from '../api/_lmnp.js';
import { construireFeuille } from '../api/_feuille.js';
import { feuillePerso } from '../api/_signature.js';
import { EFI, PERSO } from '../api/_config.js';
import { testVraisPerso } from './aide-reglages-prives.js';
import { registreEssai, essaiVraiRegistre } from './aide-registre.js';

const REG = [{ an: 2019, montant: 13408 }, { an: 2020, montant: 8254 }];

test('P7 : 5GA = N-10 … 5GJ = N-1 (2042 C PRO des revenus 2025 : 5GA = 2015, 5GF = 2020, 5GJ = 2024)', () => {
  const c = casesDeficitsLMNP(2025);
  assert.equal(Object.keys(c).length, 10);
  assert.equal(c['5GA'], 2015); assert.equal(c['5GF'], 2020); assert.equal(c['5GJ'], 2024);
  assert.equal(casesDeficitsLMNP(2024)['5GF'], 2019);
});

test('P7 : préremplissage juste = rien à signaler', () => {
  const r = verifierDeficitsPreremplis({ revenus: 2025, registre: REG, declare: { '5GE': 13408, '5GF': '8 254' } });
  assert.equal(r.ok, true);
  assert.deepEqual(r.ecarts, []);
  assert.deepEqual(r.lignes.map((x) => [x.case, x.an, x.monQG, x.declare]), [['5GE', 2019, 13408, 13408], ['5GF', 2020, 8254, 8254]]);
});

test('P7 : préremplissage faux = signalé case par case (montant faux, déficit oublié, déficit en trop)', () => {
  const r = verifierDeficitsPreremplis({ revenus: 2025, registre: REG, declare: { '5GF': 8377, '5GH': 500 } });
  assert.equal(r.ok, false);
  assert.equal(r.ecarts.length, 3);
  assert.match(r.ecarts.find((e) => e.includes('5GE')), /déficit de 2019.*impots\.gouv dit 0 €, Mon QG 13 408 €/);
  assert.match(r.ecarts.find((e) => e.includes('5GF')), /impots\.gouv dit 8 377 €, Mon QG 8 254 € \(écart 123 €\)/);
  assert.match(r.ecarts.find((e) => e.includes('5GH')), /déficit de 2022.*500 €, Mon QG 0 €/);
  assert.ok(r.controles.some((c) => /5GF/.test(c.nom) && !c.ok));
});

test('P7 : déficit sans année, déficit de plus de dix ans et case BIC hors meublé remplie : signalés', () => {
  const r = verifierDeficitsPreremplis({ revenus: 2025, registre: [...REG, { an: null, montant: 100 }, { an: 2014, montant: 50 }], declare: { '5GE': 13408, '5GF': 8254, '5RO': 8254, '5GX': 1 } });
  assert.equal(r.ok, false, 'année inconnue : impossible de vérifier');
  assert.ok(r.points.some((p) => /sans année d'origine/.test(p)));
  assert.ok(r.points.some((p) => /2014.*plus de dix ans/.test(p)));
  assert.ok(r.points.some((p) => /5RO.*écrit deux fois/.test(p)));
});

essaiVraiRegistre(testVraisPerso)('P7 sur les vraies données : déclaration des revenus 2024 (5GF, 5GG) = registre ; doublon 5RO / 5RP signalé', () => {
  const j = registreEssai();
  const obj = (v) => { const [h, ...l] = v; return l.map((x) => Object.fromEntries(h.map((c, k) => [c, x[k]]))); };
  const ch = calculerChiffres({ charges: obj(j.Charges), recettes: obj(j.Recettes), amortissements: obj(j.Amortissements), reports: obj(j.Reports), an: 2026 });
  const registre = ch.fiscal.deficitsParAn.debut.map((x) => ({ an: x.an, montant: Math.round(x.montant / 100) }));
  const r = verifierDeficitsPreremplis({ revenus: 2024, registre, declare: PERSO.annee2024.cases2042.cases });
  assert.deepEqual(r.ecarts, [], 'les cases 5GF (2019) et 5GG (2020) de la déclaration 2024 tombent juste');
  assert.equal(r.lignes.length, 2);
  assert.ok(r.points.some((p) => p.includes('5RO')) && r.points.some((p) => p.includes('5RP')), 'doublon de la déclaration 2024 vu');
});

// --- FC3 ---
const liasse = { b: { 310: 1328500, 352: 1328500, 354: 0 }, a: { cases: { 180: 5566400 } }, d2042: { '5NA': 1328500, '5NY': 0 }, controles: [] };
const efiMini = { id: 'lmnp', declaration: 'LMNP', lignes: EFI.lmnp.lignes.filter((l) => ['180', '310', '352', '354', '5NA'].includes(l.case)), totaux: EFI.lmnp.totaux };
const feuille = () => construireFeuille(/** @type {any} */ (efiMini), liasse, { an: 2025, sources: {} });

test('FC3 : saisie identique à la feuille = rien à signaler ; tout relu = complet', () => {
  const f = feuille();
  const r = comparerSaisie(f, { cases: { 180: 55664, 310: '13 285', 352: 13285, 354: 0, '5NA': 13285 }, totaux: { 'Total du bilan (2033-A, case 180)': 55664 } });
  assert.equal(r.ok, true); assert.equal(r.complet, true);
  assert.ok(r.lignes.every((x) => x.statut === 'ok'));
});

test('FC3 : un écart de saisie est signalé avec sa case, son formulaire et les deux montants ; le total donne la ligne probable', () => {
  const f = feuille();
  const r = comparerSaisie(f, { cases: { '2033-B 310': 13258, '5NA': 13285 }, totaux: { 'Résultat comptable (2033-B, ligne 310)': 13258 } });
  assert.equal(r.ok, false); assert.equal(r.complet, false);
  assert.equal(r.lignes.find((x) => x.case === '310').statut, 'écart');
  assert.match(r.ecarts[0], /2033-B case 310 .*saisi 13 258 €, feuille 13 285 € \(écart -27 €\)/);
  assert.ok(r.ecarts.some((e) => /Résultat comptable.*ligne probable : 2033-B 310/.test(e)));
  assert.ok(r.nonRelues > 0, 'les cases non relues sont comptées');
});

test('FC3 : case saisie absente de la feuille, montant illisible : signalés', () => {
  const r = comparerSaisie(feuille(), { cases: { '5NY': 300, '5NA': '13.285' } });
  assert.ok(r.ecarts.some((e) => /5NY saisie \(300 €\) mais absente de la feuille/.test(e)));
  assert.ok(r.ecarts.some((e) => /5NA : montant relu illisible/.test(e)));
});

test('FC3 : même numéro sur deux formulaires = il faut écrire le formulaire (pas de comparaison au hasard)', () => {
  const efi = { id: 'is', declaration: 'IS', unite: 'euros', lignes: [{ formulaire: '2065', case: 'impot', clair: 'IS', valeur: 'x' }, { formulaire: '2572', case: 'impot', clair: 'IS', valeur: 'y' }] };
  const f = construireFeuille(/** @type {any} */ (efi), { x: 100, y: 100, controles: [] }, { an: 2025 });
  assert.ok(comparerSaisie(f, { cases: { impot: 90 } }).lignes.every((x) => x.statut === 'non relue'));
  const r = comparerSaisie(f, { cases: { '2572 impot': 90 } });
  assert.deepEqual(r.lignes.map((x) => x.statut), ['non relue', 'écart']);
});

test('FC3 : cases lues dans le texte du PDF de la déclaration (lecture mécanique), absentes rendues à part', () => {
  const t = 'Rémunérations 1GB 28 765\nDéficits 2020 5GF : 8 377,00 €\nCSG 6DE 163'; // inventé
  const r = casesDuTexte(t, ['1GB', '5GF', '6DE', '7JW']);
  assert.deepEqual(r.cases, { '1GB': 28765, '5GF': 8377, '6DE': 163 });
  assert.deepEqual(r.nonTrouvees, ['7JW']);
});

test('D143 (point 28, FC3) : récapitulatif de télédéclaration (« CASE Libellé - Déclarant 1 : N ») lu ligne par ligne', () => {
  const t = 'Traitements, salaires\n1GB Revenus des associés et gérants - Déclarant 1 : 12345\n2TR Produits de placement à revenu fixe sans abattement  : 678\n'
    + '8HW Acomptes d\'impôt sur le revenu déjà payés - Déclarant 1  : 4321\n8UU Case à cocher : compte bancaire à l\'étranger  : X\n'
    + '5GF Locations meublées non professionnelles - Déficit de 2020 : 2222\nDSEC Rémunération des associés et gérants article 62 du CGI brute de cotisations - Déclarant 1  : 33333\n'
    + '2DC) Dividendes ouvrant droit à abattement\n77566561500347 - BANQUE : 1 euros\nTotal : 1 euros';
  const r = casesDuTexte(t, ['1GB', '2TR', '8HW', '5GF', 'DSEC', '8UU', '5GE']);
  assert.deepEqual(r.cases, { '1GB': 12345, '2TR': 678, '8HW': 4321, '5GF': 2222, DSEC: 33333 });
  assert.deepEqual(r.nonTrouvees, ['8UU', '5GE'], 'case à cocher (X) et case absente : non trouvées, jamais devinées');
  assert.equal(casesDuTexte('Infos connues\n2DC) Dividendes\nBANQUE : 1 euros', ['2DC']).nonTrouvees[0], '2DC', '« 2DC) » (informations connues de l’administration) n’est pas la case déclarée');
  const piege = casesDuTexte('5GA Déficit de 2019 : X\r\n5GB Déficits de 2018 non encore déduits :\r\n4 000\r\n1GB Revenus - Déclarant 1 : 100 Déclarant 2 : 50\r\n6DE CSG : 12\r\n2DC) Dividendes ouvrant droit à abattement 77566561500347 - BANQUE : 1945 euros\r\nRécap 8UU 2', ['5GA', '5GB', '1GB', '6DE', '2DC', '8UU']);
  assert.deepEqual(piege.cases, { '6DE': 12, '8UU': 2 }, 'fins \\r\\n ; année du libellé, montant à la ligne suivante, deux nombres, SIRET : jamais pris');
  assert.deepEqual(piege.nonTrouvees, ['5GA', '5GB', '1GB', '2DC']);
});

testVraisPerso('FC3 sur la vraie feuille perso 2025 : les cases en vigueur (corrective comprise) relues = feuille, un chiffre changé = écart', async () => {
  const f = await feuillePerso(2025);
  assert.ok(f, 'feuille perso 2025');
  const { casesEnVigueur } = await import('../api/_comparer_cases.js');
  const cases = casesEnVigueur(PERSO.annee2025.cases2042);
  assert.equal(cases['5GF'], 7718, '08/12 : la feuille suit la corrective du 30/11/2026 (relue sur impots.gouv)');
  assert.equal(comparerSaisie(f, { cases }).ok, true);
  const r = comparerSaisie(f, { cases: { ...cases, '1GB': 27565 } });
  assert.equal(r.ok, false);
  assert.match(r.ecarts.join(' '), /1GB .*saisi 27 565 €, feuille 27 655 €/);
});

// --- 06/12, relecture : clés de l'écran, rien de relu, cases non gérées, saisie gardée sans rien écraser ---
test('P7 : clés envoyées par l’écran (« 2042 C PRO 5GF ») lues comme « 5GF » (pas de faux rouge à 0 €)', () => {
  assert.equal(valeurCase({ '2042 C PRO 5GF': '8 254' }, '5GF'), '8 254');
  assert.equal(valeurCase({ '5gf': 1 }, '5GF'), 1);
  const r = verifierDeficitsPreremplis({ revenus: 2025, registre: [{ an: 2019, montant: 13408 }, { an: 2020, montant: 8254 }],
    declare: { '2042 C PRO 5GE': '13 408', '2042 C PRO 5GF': '8254', '2042 C PRO 5GA': '0' } });
  assert.equal(r.ok, true, r.ecarts.join(' '));
  assert.deepEqual(r.lignes.map((x) => [x.case, x.declare]), [['5GE', 13408], ['5GF', 8254]]);
});

test('P7 : cases non gérées (déclarant 2, personne à charge, micro-BIC) remplies = point « à vérifier à la main »', () => {
  assert.deepEqual(CASES_NON_GEREES.slice(0, 4), ['5OA', '5PA', '5OY', '5PY']);
  const r = verifierDeficitsPreremplis({ revenus: 2025, registre: [], declare: { '2042 C PRO 5OY': 500, '5NG': 1200, '5PA': 0 } });
  assert.equal(r.points.length, 2);
  assert.match(r.points.join(' '), /Case 5OY remplie \(500 €\) : non gérée par Mon QG/);
  assert.match(r.points.join(' '), /Case 5NG remplie/);
});

test('FC3 : rien de relu (PDF sans aucune case trouvée) = « non relu », jamais « aucun écart »', () => {
  const feuille = { lignes: [{ n: 1, formulaire: '2042', case: '1GB', montant: 100 }], totaux: [] };
  const c = comparerSaisie(feuille, { cases: {} });
  assert.equal(c.rienRelu, true);
  assert.equal(c.etat, 'non relu');
  assert.equal(c.ok, false);
  assert.equal(c.complet, false);
  const deficitsSeuls = comparerSaisie(feuille, { cases: { '2042 C PRO 5GF': 8254 } });
  assert.deepEqual(deficitsSeuls.enTrop, [], 'déficits 5G : contrôlés par P7, pas « en trop »');
  assert.equal(comparerSaisie(feuille, { cases: { '2042 1GB': 100 } }).etat, 'complet');
});

test('saisie relue : taille limitée (50 Ko), objets simples de nombres, sinon refus', () => {
  assert.equal(TAILLE_MAX, 50000);
  assert.throws(() => validerSaisie({ cases: { A: '1' } }, TAILLE_MAX + 1), (e) => e.status === 413);
  for (const corps of [[1], 'x', { cases: [1] }, { cases: { A: { b: 1 } } }, { totaux: { T: 'douze' } }, { cases: { A: true } }]) {
    assert.throws(() => validerSaisie(corps), (e) => e.status === 400, JSON.stringify(corps));
  }
  assert.deepEqual(validerSaisie({ cases: { '2042 C PRO 5GF': '8 254', '1GB': '' }, depuisPdf: 'oui' }), { cases: { '2042 C PRO 5GF': 8254 }, totaux: {}, depuisPdf: false });
});

test('saisie relue : une lecture du PDF n’écrase pas la saisie manuelle ; la saisie manuelle passe avant, case par case', () => {
  let g = fusionnerSaisie(null, { cases: { '2042 C PRO 5GF': 8254 }, totaux: { T: 1 } }, 't1');
  g = fusionnerSaisie(g, { pdf: 'Decl.pdf', cases: { '5GF': 8377, '1GB': 28765 }, nonTrouvees: ['8HW'] }, 't2');
  assert.deepEqual(g.manuel.cases, { '2042 C PRO 5GF': 8254 }, 'saisie manuelle gardée');
  const e = saisieEffective(g);
  assert.deepEqual(e.cases, { '2042 C PRO 5GF': 8254, '1GB': 28765 });
  assert.deepEqual(e.nonTrouvees, ['8HW']);
  assert.match(e.source, /recopié par Franck \+ PDF Decl\.pdf/);
  assert.equal(saisieEffective({}), null, 'mémoire vide = rien de relu');
  assert.deepEqual(saisieEffective({ cases: { A: 1 }, quand: 't0' }).cases, { A: 1 }, 'ancienne forme à plat = saisie manuelle');
});

test('P7 : déficits relus remplacent les 5G de la déclaration déposée, les autres cases restent ; rien des deux = null', () => {
  const deposees = { '5GF': 8377, '5RO': 5000, '1GB': 1 };
  const r = casesPourDeficits(deposees, { cases: { '2042 C PRO 5GE': 13408 } });
  assert.deepEqual(r.declare, { '5RO': 5000, '1GB': 1, '2042 C PRO 5GE': 13408 });
  assert.equal(r.source, 'relu sur impots.gouv');
  assert.equal(casesPourDeficits(deposees, { cases: { '1GB': 2 } }).source, 'déclaration en vigueur, corrective comprise (config/perso.json)');
  assert.equal(casesPourDeficits(null, null), null);
  assert.equal(casesPourDeficits({}, { cases: { '1GB': 2 } }), null);
});

test('P7 : registre des déficits non lu = « non vérifié », jamais vert (même sans case 5G)', () => {
  for (const registre of [undefined, null]) {
    const r = verifierDeficitsPreremplis({ revenus: 2025, registre, declare: {} });
    assert.equal(r.ok, null);
    assert.match(r.points[0], /non lu/);
  }
  assert.equal(verifierDeficitsPreremplis({ revenus: 2025, registre: [], declare: {} }).ok, true, 'registre lu et vide, aucune case : rien à redire');
});

// 08/12 (n° 5, notice 2027) : la correspondance case → année est lue dans config/fiscalite.json, avec sa source et ses années
test('n° 5 : cases 5GA à 5GJ lues dans la règle casesDeficitsLMNP ; règle fausse refusée ; veille « pas confirmée » pour 2026', async () => {
  const { FISCALITE } = await import('../api/_config.js');
  const { reglesAVerifier } = await import('../api/_veille.js');
  const r = /** @type {any} */ (FISCALITE).casesDeficitsLMNP;
  assert.ok(r.source && r.verifieLe && r.annees.includes(2025));
  assert.deepEqual(casesDeficitsLMNP(2025, { premiere: '5GA', derniere: '5GC', ecart: 3 }), { '5GA': 2022, '5GB': 2023, '5GC': 2024 });
  assert.throws(() => casesDeficitsLMNP(2025, { premiere: '5GA', derniere: '5GJ', ecart: 9 }), /10 cases pour 9/);
  assert.throws(() => casesDeficitsLMNP(2025, {}), /illisible/);
  const v26 = reglesAVerifier(FISCALITE, 2026, '2026-12-08').find((x) => x.regle === 'casesDeficitsLMNP');
  assert.ok(v26 && v26.raisons.some((t) => /pas confirmée pour les revenus 2026/.test(t)), 'à relire sur la notice des revenus 2026');
  assert.match(v26.nom, /5GA à 5GJ/);
  assert.ok(!reglesAVerifier(FISCALITE, 2025, '2026-12-08').some((x) => x.regle === 'casesDeficitsLMNP'), 'confirmée pour 2025');
});

test('D145 (point 28) : case à cocher du récapitulatif (« : X ») = 1, seulement pour une case marquée « coche » dans config/efi.json', async () => {
  const t = '8UU Case à cocher : compte bancaire à l\'étranger  : X\nDSAE Vous êtes affilié - Déclarant 1 : X\n5GA Déficit de 2019 : X\n';
  const r = casesDuTexte(t, ['8UU', 'DSAE', '5GA'], ['8UU', 'DSAE']);
  assert.deepEqual(r.cases, { '8UU': 1, DSAE: 1 });
  assert.deepEqual(r.nonTrouvees, ['5GA'], 'un « X » sur une case de montant reste non trouvé');
  assert.deepEqual(casesDuTexte(t, ['8UU']).nonTrouvees, ['8UU'], 'sans la liste des cases à cocher : non trouvée');
  for (const l of ['8UU Libellé : 2 : X', '8UU Libellé : XX', '8UU Libellé : x', '8UU Libellé : X autre texte']) assert.deepEqual(casesDuTexte(l, ['8UU'], ['8UU']).nonTrouvees, ['8UU'], l);
  const { EFI } = await import('../api/_config.js');
  assert.deepEqual(EFI.perso.lignes.filter((x) => x.coche === true).map((x) => x.case).sort(), ['8UU', 'DSAE']);
});
