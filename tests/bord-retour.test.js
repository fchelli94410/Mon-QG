// C80 (09/12/2026), ECR19 et ECR20 : retour par le bord gauche (point 5) et focus rendu à la ligne quand la fenêtre change de
// côté des 1 000 px (point 7). Règles pures, sans navigateur ; le vrai geste est vérifié dans tests/ecrans-lot8.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BANDE, departBord, finBord, dansSaisie } from '../public/bord.js';
import { inscrireFiche, fermerFiches } from '../public/accueil.js';

test('C80 : le geste part des 24 premiers px, au doigt, animations permises', () => {
  assert.equal(BANDE, 24);
  assert.equal(departBord({ x: 0, type: 'touch', doux: true }), true);
  assert.equal(departBord({ x: 23, type: 'touch', doux: true }), true);
  assert.equal(departBord({ x: 24, type: 'touch', doux: true }), false, 'hors de la bande : c’est le balayage d’une ligne');
  assert.equal(departBord({ x: 5, type: 'mouse', doux: true }), false, 'rien à la souris');
  assert.equal(departBord({ x: 5, type: 'pen', doux: true }), false);
  assert.equal(departBord({ x: 5, type: 'touch', doux: false }), false, 'animations réduites : rien');
  assert.equal(departBord({ x: NaN, type: 'touch', doux: true }), false);
  assert.equal(departBord({ x: -1, type: 'touch', doux: true }), false);
});

test('C80 : retour au-delà d’un tiers de la largeur, plus horizontal que vertical', () => {
  assert.equal(finBord({ dx: 126, dy: 0, largeur: 375 }), true);
  assert.equal(finBord({ dx: 125, dy: 0, largeur: 375 }), false, 'exactement un tiers : pas encore');
  assert.equal(finBord({ dx: 200, dy: 210, largeur: 375 }), false, 'plutôt vertical : on défile, pas de retour');
  assert.equal(finBord({ dx: -200, dy: 0, largeur: 375 }), false, 'vers la gauche : rien');
  assert.equal(finBord({ dx: 200, largeur: 375 }), true);
  assert.equal(finBord({ dx: NaN, dy: 0, largeur: 375 }), false);
});

test('C80 : fermerFiches passe le focus demandé à chaque fiche (fermeture par redimensionnement)', () => {
  const vus = [];
  inscrireFiche('essai-c80', ({ focus }) => vus.push(focus));
  fermerFiches();
  fermerFiches({ focus: true });
  fermerFiches({ focus: true, sauf: ['essai-c80'] });
  assert.deepEqual(vus, [false, true]);
});

test('C80 : passer les 1 000 px ferme la fiche en rendant le focus à la ligne ; les 4 fiches passent par public/bord.js', () => {
  const lire = (f) => readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
  assert.match(lire('accueil.js'), /matchMedia\('\(min-width: 1000px\)'\)\.addEventListener\?\.\('change', \(\) => fermerFiches\(\{ focus: focusDansFiche\(\) \}\)\)/);
  assert.match(lire('accueil.js'), /a === document\.body \|\| !!\(a\.closest && a\.closest\('\.fiche4'\)\)/, 'F6 : le focus n’est rendu que s’il était dans la fiche ou sur body');
  for (const [f, fermer] of [['fiche.js', 'fermerFiche'], ['attente.js', 'fermerAttente'], ['dossiers.js', 'fermerDossier'], ['question.js', 'fermerQuestion']]) {
    const s = lire(f);
    assert.ok(s.includes(`brancherBordFiche(sec, ${fermer}, doux)`), `${f} : retour par le bord commun`);
    assert.ok(!/bord\.addEventListener/.test(s), `${f} : plus de geste du bord écrit à part`);
  }
  // le balayage d'une ligne ne démarre pas dans la bande du retour (hors accueil)
  assert.match(lire('accueil.js'), /!document\.body\.classList\.contains\('v-jour'\) && departBord\(\{ x: e\.clientX, type: e\.pointerType, doux: doux\(\) \}\)\) return;/);
});

test('relecture C80 (M3) : un geste parti d’une zone de saisie ne lance jamais le retour', () => {
  const vus = [];
  const el = (dedans) => ({ closest: (sel) => { vus.push(sel); return dedans ? {} : null; } });
  assert.equal(dansSaisie(el(true)), true);
  assert.equal(dansSaisie(el(false)), false);
  assert.equal(dansSaisie(null), false);
  for (const s of ['textarea', '.rp-modif', '.idees7.en-revue', 'input:not([type=checkbox])']) assert.ok(vus[0].includes(s), `zone de saisie : ${s}`);
});
