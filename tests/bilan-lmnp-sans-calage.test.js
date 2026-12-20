// D234 (15/12/2026, audit expert G2) : le bilan 2033-A de la location meublée est CALCULÉ (écritures, sinon inventaire + capital
// d'ouverture), jamais équilibré par un solde de calage sur le capital (case 120). Un écart actif − passif s'affiche et bloque.
// Preuve sur les vrais chiffres : 2025 refait depuis le FEC du cabinet = 2033-A de la liasse corrigée déposée
// (config/lmnp.json › plaquettesCorrigees › 2025 › a), case par case, écart 0.
import test from 'node:test';
import { donnee, testDonnees } from './donnees-lues.js';
const testD = testDonnees('lmnp-fec-2025.txt');
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFEC } from '../api/_fec.js';
import { bilanLMNP, ouvertureContreCloture } from '../api/_lmnp_liasse.js';
import { postesBilan, capitalOuverture } from '../api/_lmnp_calculs.js';
import { LMNP } from '../api/_config.js';

const TEXTE = donnee('lmnp-fec-2025.txt');
const fec = (t = TEXTE) => ({ ...parseFEC(t), nom: 'FEC 2025 du cabinet' });
const F = fec();
// 2033-C du registre 2025 = immobilisations du FEC (plan d'amortissement du cabinet, config/lmnp.json › immobilisations › total)
const T = LMNP.immobilisations.total, C = { brutFin: Math.round(T.valeur * 100), amortFin: Math.round(T.amortFin * 100), augmentations: 0 };
const euros = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v / 100)]));
const bloquants = (r) => r.controles.filter(([, ok]) => !ok).map(([l]) => l);

testD('G2 : 2025 calculé depuis les écritures du cabinet = 2033-A de la liasse déposée, sans calage', () => {
  const r = bilanLMNP({ C, l310: F.resultatComptable, pN: postesBilan([]), fecAn: F, close: true });
  assert.equal(r.ecart, 0);
  assert.deepEqual(bloquants(r), []);
  const cab = LMNP.plaquettesCorrigees['2025'].a, nous = euros(r.cases);
  for (const [k, v] of Object.entries(cab)) assert.equal(nous[k], v, `case ${k}`);
  // le capital est LU (comptes 101 et 108), pas déduit des autres cases
  assert.equal(r.capital.calcul, 'soldes des comptes 101 et 108 dans les écritures');
});

testD('G2 : une écriture fausse n’est plus absorbée par le capital : écart affiché et bloquant', () => {
  // +100 € au crédit d'un emprunt sans contrepartie : FEC déséquilibré
  const t = TEXTE.replace(/(\t164100\t[^\n]*\t)0,00(\t\t\t\d+\t)/, '$1100,00$2');
  assert.notEqual(t, TEXTE);
  const r = bilanLMNP({ C, l310: F.resultatComptable, pN: postesBilan([]), fecAn: fec(t), close: false });
  assert.equal(euros(r.cases)['120'], LMNP.plaquettesCorrigees['2025'].a['120'], 'le capital n’a pas bougé pour équilibrer');
  assert.ok(bloquants(r).some((l) => /sans solde de calage/.test(l)));
});

testD('G2 : inventaire « Bilan N » différent des écritures = bloquant en année ouverte, « à noter » en année close', () => {
  const pN = postesBilan([{ Poste: 'Emprunts restant dus', Montant: 471424.24 }]);
  const ouverte = bilanLMNP({ C, l310: F.resultatComptable, pN, fecAn: F, close: false });
  assert.ok(bloquants(ouverte).some((l) => /inventaire « Bilan N » \(emprunts\)/.test(l)));
  const close = bilanLMNP({ C, l310: F.resultatComptable, pN, fecAn: F, close: true });
  assert.deepEqual(bloquants(close), []);
  assert.ok(close.points.some((p) => /emprunts/.test(p)));
});

testD('G2 : année sans écritures : capital = ouverture (FEC N-1) + apports − prélèvements ; écart affiché et bloquant', () => {
  const ouv = capitalOuverture(F);
  assert.equal(ouv, 9435306 - 1006884, 'capital 2025 + résultat 2025 affecté');
  // année suivante fictive cohérente : 10 000 € de capital remboursé payé par l'exploitant (apport), résultat 0
  const C2 = { brutFin: C.brutFin, amortFin: C.amortFin, augmentations: 0 };
  const lignes = [{ Poste: 'Emprunts', Montant: 461324.24 }, { Poste: 'Disponibilités', Montant: 0 }, { Poste: 'Fournisseurs', Montant: 1032 }, { Poste: 'Apports', Montant: 10000 }, { Poste: 'Prélèvements', Montant: 0 }];
  const ok = bilanLMNP({ C: C2, l310: 0, pN: postesBilan(lignes), fecPrec: F });
  assert.equal(ok.ecart, 0); assert.deepEqual(bloquants(ok), []);
  assert.equal(ok.cases['120'], ouv + 1000000);
  // l'apport oublié : 10 000 € d'écart, jamais recalé sur le capital
  const faux = bilanLMNP({ C: C2, l310: 0, pN: postesBilan(lignes.map((l) => (l.Poste === 'Apports' ? { ...l, Montant: 0 } : l))), fecPrec: F });
  assert.equal(faux.ecart, 1000000);
  assert.equal(faux.cases['120'], ouv);
  assert.ok(bloquants(faux).some((l) => /écart/.test(l)));
  // apports non saisis : bilan « à compléter », pas de chiffre
  const manque = bilanLMNP({ C: C2, l310: 0, pN: postesBilan(lignes.filter((l) => l.Poste !== 'Apports')), fecPrec: F });
  assert.equal(manque.cases, null);
  assert.ok(manque.manque.some((m) => /apports/.test(m)));
  // sans écritures de l'an dernier : capital d'ouverture inconnu, « à compléter »
  assert.equal(bilanLMNP({ C: C2, l310: 0, pN: postesBilan(lignes) }).cases, null);
});

testD('G2 : bilan d’ouverture = bilan de clôture de l’an dernier (C. com. L123-19)', () => {
  // le FEC 2025 rouvert sur lui-même : ouverture fictive = clôture → aucun écart attendu seulement si les à-nouveaux le portent
  const clot = { ...F, comptes: Object.fromEntries(Object.entries(F.comptes).filter(([n]) => /^[1-5]/.test(n)).map(([n, c]) => [n, { ...c, ouverture: { debit: c.debit, credit: c.credit } }])) };
  const precSansResultat = { ...F, resultatComptable: 0 };
  assert.deepEqual(ouvertureContreCloture(clot, precSansResultat), []);
  const ecarts = ouvertureContreCloture(clot, F);
  assert.deepEqual(ecarts, [{ compte: 'capitaux (10, 11, 12)', ecart: F.resultatComptable }]);
});

// D270 (15/12/2026) : 2026, sources prouvées. Emprunts au 31/12 = capital restant dû LU dans les tableaux de la banque.
import { lirePapierPret } from '../api/_pret_papier.js';
import { empruntsFinAnnee } from '../api/_lmnp_calculs.js';
import { liasseLMNP } from '../api/_lmnp_liasse.js';
const PRETS = (n) => readFileSync(new URL(`./donnees/prets/${n}`, import.meta.url), 'utf8');
const papier = (n, fichier) => ({ fichier, ...lirePapierPret(PRETS(n)) });

test('D270 : capital restant dû lu dans les tableaux (BRED : capital et franchise ; LCL : capital et intérêts différés)', () => {
  const b = papier('bred-rectif-06146137.txt', 'x/2026-01-09 - BRED tableau.pdf').echeances.find((e) => e.mois === '2026-12');
  assert.deepEqual([b.capital, b.differe], [15309761, 147562]); // « 153 097,61 1 475,62 » (échéance du 05/12/2026)
  const l = papier('lcl-report-mtv.txt', 'x/2025-07 - LCL report.pdf').echeances.find((e) => e.mois === '2026-01');
  assert.deepEqual([l.capital, l.differe], [28179879, 0]); // « 281 798,79 0,00 »
});

test('D270 : emprunts au 31/12 : dernière échéance ≤ décembre du papier le plus récent, part du bien, prêt fini ou absent', () => {
  const biens = [
    { nom: 'Saint-Maurice', quotePart: 64.1, prets: [{ banque: 'BRED', numero: '06146137', quotePart: 'bien' }] },
    { nom: 'Montévrain', quotePart: 27.94, prets: [{ banque: 'LCL', numero: '50005188AN7X11AH', quotePart: 'bien', fin: '2025-12' }] }
  ];
  const P = [papier('bred-rectif-06146137.txt', 'x/2026-01-09 - BRED tableau.pdf'), papier('lcl-report-mtv.txt', 'x/2025-07 - LCL report.pdf')];
  const r = empruntsFinAnnee(biens, P, 2026);
  assert.deepEqual(r.manque, []);
  assert.equal(r.centimes, Math.round(15309761 * 64.1 / 100)); // Montévrain : prêt fini fin 2025, hors du total
  assert.equal(r.detail[0].mois, '2026-12');
  assert.equal(r.differe, Math.round(147562 * 64.1 / 100));
  // 2025 : le prêt LCL compte (échéance de décembre 2025), la BRED n'a pas de tableau lu pour 2025 : « à compléter », jamais 0
  const r25 = empruntsFinAnnee(biens, P, 2025);
  assert.equal(r25.centimes, null);
  assert.ok(r25.manque.some((m) => /06146137/.test(m)));
  // un tableau qui s'arrête en 2025 ne donne jamais la dette de fin 2026
  assert.equal(empruntsFinAnnee([{ nom: 'M', quotePart: 27.94, prets: [{ numero: '50005188AN7X11AH', quotePart: 'bien' }] }], [papier('lcl-initial-mtv-2022.txt', 'x/2022-07 - LCL.pdf')], 2026).centimes, null);
  // prêt commun sans quote-part du bien : manque, rien deviné
  assert.equal(empruntsFinAnnee([{ nom: 'X', prets: [{ numero: '06146137', quotePart: 'bien' }] }], P, 2026).centimes, null);
});

testD('D270 : bilan 2026 depuis l’inventaire prouvé (tableaux, clôture, relevés), écart bloquant, source citée', () => {
  const F25 = fec();
  const biens = [{ nom: 'Saint-Maurice', quotePart: 64.1, prets: [{ banque: 'BRED', numero: '06146137', quotePart: 'bien' }] }];
  const P = [papier('bred-rectif-06146137.txt', 'x/2026-01-09 - BRED tableau.pdf')];
  const emp = Math.round(15309761 * 64.1 / 100), ouv = capitalOuverture(F25);
  const C2 = { brutFin: C.brutFin, amortFin: C.amortFin, augmentations: 0 };
  // une situation qui tombe juste : dispo 1 000 €, 408 200 €, 418 300 €, 486 50 €, 1688 10 €, apports/prélèvements lus
  const net = C2.brutFin - C2.amortFin + 100000 + 30000 + 5000;
  const apports = net - (ouv + 0) - (emp + 1000 + 20000); // résultat 0
  const inventaire = { papiersPret: P, disponibilites: { centimes: 100000, source: 'relevé de décembre' }, fournisseurs: { centimes: 15000, source: '408 : facture X' }, fournisseurs401: { centimes: 5000, source: '401 : facture Z non payée' }, clients: { centimes: 30000, source: '418 : séjour Y' },
    apports: { centimes: apports, source: 'virements perso → LMNP' }, prelevements: { centimes: 0, source: 'aucun' } };
  const cloture = { ecritures: [{ type: 'charge_constatee', montant: -5000 }, { type: 'interets_courus', montant: 1000 }, { type: 'extourne', montant: 99999, extourne: true }] };
  const r = bilanLMNP({ C: C2, l310: 0, pN: postesBilan([]), fecPrec: F25, inventaire, cloture, biens, an: 2026 });
  // 401 non listé par la clôture : « à compléter », jamais 0 supposé
  assert.equal(bilanLMNP({ C: C2, l310: 0, pN: postesBilan([]), fecPrec: F25, inventaire: { ...inventaire, fournisseurs401: null }, cloture, biens, an: 2026 }).cases, null);
  // 486 de signe inattendu : dit, pas corrigé en silence
  assert.ok(bilanLMNP({ C: C2, l310: 0, pN: postesBilan([]), fecPrec: F25, inventaire, cloture: { ecritures: [{ type: 'charge_constatee', montant: 5000, piece: 'P1' }] }, biens, an: 2026 }).manque.some((m) => /signe inattendu/.test(m)));
  assert.deepEqual(r.manque, []);
  assert.equal(r.ecart, 0);
  assert.deepEqual([r.cases['156'], r.cases['068'], r.cases['092'], r.cases['166'], r.cases['084']], [emp + 1000, 30000, 5000, 20000, 100000]);
  assert.match(r.source, /tableaux d'amortissement de la banque/);
  // apports non lus : « à compléter » avec la raison, jamais un chiffre
  const sans = bilanLMNP({ C: C2, l310: 0, pN: postesBilan([]), fecPrec: F25, inventaire: { ...inventaire, apports: null }, cloture, biens, an: 2026 });
  assert.equal(sans.cases, null);
  assert.ok(sans.manque.some((m) => /apports.*relevés/.test(m)));
  // un emprunt mal lu (tableau absent) : « à compléter » ; l'onglet « Bilan N » ne remplace pas un tableau manquant
  const sansTableau = bilanLMNP({ C: C2, l310: 0, pN: postesBilan([{ Poste: 'Emprunts', Montant: 1 }]), fecPrec: F25, inventaire: { ...inventaire, papiersPret: [] }, cloture, biens, an: 2026 });
  assert.equal(sansTableau.cases, null);
});

test('D270 : liasseLMNP lit l’option inventaire passée par chiffresLMNP', () => {
  const li = liasseLMNP({ an: 2026, fiscal: { etapes: [], reportsDebut: { ard: 0, deficits: 0 }, reportsFin: { ard: 0, deficits: 0 }, imposable: 0 }, total: { recettes: 0, charges: 0, amort: 0 }, parLigne: { 242: 0, 244: 0, 294: 0 }, biens: [], acquisitions: [], dotationsParCategorie: {} },
    { verifs: { an: 2026, fecPrec: null, fecAn: null, grandLivre: null, close: false }, inventaire: { papiersPret: [] } });
  assert.equal(li.a.cases, null);
  assert.ok(li.a.manque.some((m) => /emprunts restant dus au 31\/12 :/.test(m)) || li.a.manque.length > 0);
});
