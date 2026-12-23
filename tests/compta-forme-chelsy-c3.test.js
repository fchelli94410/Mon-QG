// D121 (lot C3, 14/12/2026) : forme de l'écran Chelsy Invest, 3e passage (affichage seul, aucun chiffre changé). Écrit avec le code.
// Données : réglages réels (config) ; aucun chiffre de Franck dans le test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { configLue, testVraisSocietes } from './aide-reglages-prives.js';

const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const json = (f) => JSON.parse(readFileSync(new URL(`../config/${f}`, import.meta.url), 'utf8'));

test('A-1 : Accueil : « Expliquer N lignes du relevé » et ce que compte enRetard (délai dépassé : 45 jours ou date attenduLe)', async () => {
  const c = src('compta-accueil.js');
  assert.match(c, /`Expliquer \$\{pl\(b\.enRetard\.length, 'ligne du relevé', 'lignes du relevé'\)\}`/);
  assert.match(c, /sans papier, délai dépassé, comprises dans les dépenses à justifier/);
  const { DELAI_JUSTIFIER } = await import('../api/_banque_juge.js');
  assert.equal(DELAI_JUSTIFIER, 45);
});

test('P-3 : Papiers : titre tout en capitales écrit en casse normale, nom brut en infobulle', () => {
  const c = src('compta-papiers.js');
  const m = /const casse1 = \(s\) => \{[\s\S]*?\n  \};\n  const casse = [^\n]*/.exec(c);
  assert.ok(m, 'fonction casse trouvée');
  const casse = new Function(`${m[0]}\nreturn casse;`)();
  assert.equal(casse('AVIS DECHEANCE 79 3M ETH · Les3M'), 'Avis decheance 79 3M ETH · Les3M');
  assert.equal(casse('Facture EDF'), 'Facture EDF');
  assert.equal(casse('ETH'), 'ETH');
  assert.match(c, /<span title="\$\{esc\(N\.titre\)\}">\$\{esc\(casse\(N\.titre\)\)\}<\/span>/);
});

testVraisSocietes('R-6 : Résultats : nom d’écran du compte lu en config (nom), libellé de la balance gardé', () => {
  const ch = JSON.stringify(configLue('chelsy.json'));
  assert.match(ch, /"lib":"CA compte excédent pro","nom":"Crédit Agricole · compte excédent pro"/);
  const t = readFileSync(new URL('../api/_compta_tresorerie_societe.js', import.meta.url), 'utf8');
  assert.match(t, /String\(x\.nom \|\| x\.lib \|\| ''\)/);
});

test('G-3 : Agenda : chaque « à confirmer » de Chelsy a sa note lue en config', () => {
  const cal = json('calendrier.json');
  const liste = cal.echeances;
  const ch = liste.filter((e) => e && /de Chelsy/.test(e.quoi || '') && /^(CFE 202\d de Chelsy|IFU 2561 de Chelsy)/.test(e.quoi));
  assert.equal(ch.length, 3);
  for (const e of ch) assert.ok(e.noteEcran && e.noteEcran.length > 10, e.quoi);
});
