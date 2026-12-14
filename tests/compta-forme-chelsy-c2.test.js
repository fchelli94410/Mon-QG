// D119 (lot C2, 14/12/2026) : forme de l'écran Chelsy Invest (affichage seul, aucun chiffre changé). Écrit avec le code.
// Données : réglages réels des sociétés (config), copies modifiées pour les cas ; aucun chiffre de Franck dans le test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ETATS } from '../api/_compta_bilan.js';
import { etapesBilanSociete } from '../api/_compta_bilan_societe.js';
import { chiffresSociete } from '../api/_config.js';

const FCI = chiffresSociete('fci'), CHELSY = chiffresSociete('chelsy');
const CLOSE = Number(Object.keys(FCI.approbation.decisionsLues).find((a) => /^\d{4}$/.test(a)));
const EN_COURS = CLOSE + 1, AUJ = `${EN_COURS}-12-14`;
const par = (l, id) => l.find((e) => e.id === id);
const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');

test('T-2 : greffe d’une société sans dépôt obligatoire = « sans objet », jamais « fait » ; FCI inchangée', () => {
  assert.equal(ETATS.sansObjet, 'sans objet');
  assert.equal(CHELSY.greffe.depotObligatoire, false, 'prémisse : pas de dépôt au greffe');
  for (const an of [CLOSE, EN_COURS]) {
    const g = par(etapesBilanSociete({ an, auj: AUJ, cfg: CHELSY, decl: null, papiers: null }), 'greffe');
    assert.equal(g.etat, ETATS.sansObjet, `${an}`);
    assert.ok(g.source.includes(CHELSY.greffe.raison), g.source);
  }
  const f = par(etapesBilanSociete({ an: CLOSE, auj: AUJ, cfg: FCI }), 'greffe');
  assert.notEqual(f.etat, ETATS.sansObjet);
});

test('T-2 : « sans objet » gris et jamais compté « à faire » à l’écran', () => {
  const c = src('compta-comptable.js');
  assert.match(c, /'sans objet': 'tagv bc-tard'/);
  assert.match(c, /x\.etat !== 'fait' && x\.etat !== 'sans objet'/);
  assert.match(c, /x\.etat === 'fait' \|\| x\.etat === 'sans objet' \? ''/);
});

test('T-1 : société non soumise à la TVA « à confirmer » : texte et bouton de la réponse des impôts', () => {
  const c = src('compta-comptable.js');
  assert.match(c, /\/\^Pas soumise\/\.test\(String\(x\.detail \|\| ''\)\) \? 'Déposer la réponse des impôts' : 'Ajouter les déclarations de TVA'/);
  const a = readFileSync(new URL('../api/_compta_bilan_societe.js', import.meta.url), 'utf8');
  assert.ok(!a.includes("'Pas soumise à la TVA : à confirmer.'"));
  assert.equal(a.split('Pas soumise à la TVA : à confirmer aux impôts.').length - 1, 2);
});

test('A-1 : Accueil : lignes du relevé en retard avec le nombre lu, sinon « à vérifier »', () => {
  const c = src('compta-accueil.js');
  // D121 (C3) : le nombre lu devient une action, « Expliquer N lignes du relevé » ; « à vérifier » sans nombre inchangé
  assert.match(c, /b\.enRetard\.length \? `Expliquer \$\{pl\(b\.enRetard\.length, 'ligne du relevé', 'lignes du relevé'\)\}` : 'Lignes du relevé en retard : à vérifier'/);
});

test('P-1, P-2 : Papiers : singulier pour 0 et 1', () => {
  const c = src('compta-papiers.js');
  for (const [k, s] of [['manquants', 'papier manquant'], ['doublons', 'papier peut-être en double'], ['depenses', 'dépense à justifier']]) {
    assert.ok(c.includes(`L.${k}.n <= 1 ? '${s}'`), k);
  }
});
