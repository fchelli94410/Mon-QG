// D234 (15/12/2026, audit expert G2) : le bilan 2033-A de la location meublée est CALCULÉ (écritures, sinon inventaire + capital
// d'ouverture), jamais équilibré par un solde de calage sur le capital (case 120). Un écart actif − passif s'affiche et bloque.
// Preuve sur les vrais chiffres : 2025 refait depuis le FEC du cabinet = 2033-A de la liasse corrigée déposée
// (config/lmnp.json › plaquettesCorrigees › 2025 › a), case par case, écart 0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFEC } from '../api/_fec.js';
import { bilanLMNP, ouvertureContreCloture } from '../api/_lmnp_liasse.js';
import { postesBilan, capitalOuverture } from '../api/_lmnp_calculs.js';
import { LMNP } from '../api/_config.js';

const TEXTE = readFileSync(new URL('./donnees/lmnp-fec-2025.txt', import.meta.url), 'utf8');
const fec = (t = TEXTE) => ({ ...parseFEC(t), nom: 'FEC 2025 du cabinet' });
const F = fec();
// 2033-C du registre 2025 = immobilisations du FEC (plan d'amortissement du cabinet, config/lmnp.json › immobilisations › total)
const T = LMNP.immobilisations.total, C = { brutFin: Math.round(T.valeur * 100), amortFin: Math.round(T.amortFin * 100), augmentations: 0 };
const euros = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v / 100)]));
const bloquants = (r) => r.controles.filter(([, ok]) => !ok).map(([l]) => l);

test('G2 : 2025 calculé depuis les écritures du cabinet = 2033-A de la liasse déposée, sans calage', () => {
  const r = bilanLMNP({ C, l310: F.resultatComptable, pN: postesBilan([]), fecAn: F, close: true });
  assert.equal(r.ecart, 0);
  assert.deepEqual(bloquants(r), []);
  const cab = LMNP.plaquettesCorrigees['2025'].a, nous = euros(r.cases);
  for (const [k, v] of Object.entries(cab)) assert.equal(nous[k], v, `case ${k}`);
  // le capital est LU (comptes 101 et 108), pas déduit des autres cases
  assert.equal(r.capital.calcul, 'soldes des comptes 101 et 108 dans les écritures');
});

test('G2 : une écriture fausse n’est plus absorbée par le capital : écart affiché et bloquant', () => {
  // +100 € au crédit d'un emprunt sans contrepartie : FEC déséquilibré
  const t = TEXTE.replace(/(\t164100\t[^\n]*\t)0,00(\t\t\t\d+\t)/, '$1100,00$2');
  assert.notEqual(t, TEXTE);
  const r = bilanLMNP({ C, l310: F.resultatComptable, pN: postesBilan([]), fecAn: fec(t), close: false });
  assert.equal(euros(r.cases)['120'], LMNP.plaquettesCorrigees['2025'].a['120'], 'le capital n’a pas bougé pour équilibrer');
  assert.ok(bloquants(r).some((l) => /sans solde de calage/.test(l)));
});

test('G2 : inventaire « Bilan N » différent des écritures = bloquant en année ouverte, « à noter » en année close', () => {
  const pN = postesBilan([{ Poste: 'Emprunts restant dus', Montant: 471424.24 }]);
  const ouverte = bilanLMNP({ C, l310: F.resultatComptable, pN, fecAn: F, close: false });
  assert.ok(bloquants(ouverte).some((l) => /inventaire « Bilan N » \(emprunts\)/.test(l)));
  const close = bilanLMNP({ C, l310: F.resultatComptable, pN, fecAn: F, close: true });
  assert.deepEqual(bloquants(close), []);
  assert.ok(close.points.some((p) => /emprunts/.test(p)));
});

test('G2 : année sans écritures : capital = ouverture (FEC N-1) + apports − prélèvements ; écart affiché et bloquant', () => {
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

test('G2 : bilan d’ouverture = bilan de clôture de l’an dernier (C. com. L123-19)', () => {
  // le FEC 2025 rouvert sur lui-même : ouverture fictive = clôture → aucun écart attendu seulement si les à-nouveaux le portent
  const clot = { ...F, comptes: Object.fromEntries(Object.entries(F.comptes).filter(([n]) => /^[1-5]/.test(n)).map(([n, c]) => [n, { ...c, ouverture: { debit: c.debit, credit: c.credit } }])) };
  const precSansResultat = { ...F, resultatComptable: 0 };
  assert.deepEqual(ouvertureContreCloture(clot, precSansResultat), []);
  const ecarts = ouvertureContreCloture(clot, F);
  assert.deepEqual(ecarts, [{ compte: 'capitaux (10, 11, 12)', ecart: F.resultatComptable }]);
});
