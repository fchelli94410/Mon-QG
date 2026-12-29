// Lot 2, contrôle X-2 : plafonds de lignes des fichiers du lot (700 ; index.js 820) et api/home.js inchangé depuis le départ
// du lot (même empreinte git qu'au commit de départ ; test sauté si git n'est pas là).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const RACINE = new URL('../', import.meta.url);
const lignes = (f) => fs.readFileSync(new URL(f, RACINE), 'utf8').split('\n').length;
const DEPART = '117a27e5'; // 28/12 : validation enregistrée (lot valider-clic-1) ; 28/12 : home.js a reçu op=valider-annee (lot valider-lecture-2) ; 28/12 : home.js a reçu op=grand-livre-entite (lot grand-livre-entite-1) ; 24/12 : home.js a reçu op=attestation-hors-suivis (lot A77g5) ; 24/12 : home.js a reçu op=grand-livre-lmnp (lot A77gm) ; 24/12 : home.js a reçu op=fec-causes (lot 63h) ; 23/12 : un commentaire sans nom (lot 52b) ; 23/12 : home.js donne le lien de l'écran Dépenses après connexion (lot 72h) ; 23/12 : home.js a reçu op=ecarts-constates (lot EC-1) ; 23/12 : home.js transmet isLoggedIn à op=sans-justificatif (lot SJ-2d) ; 23/12 : home.js a reçu op=sans-justificatif (lot SJ-2c) ; 23/12 : home.js a reçu op=garde quoi=mails-retrait (lot mails-texte-1) ; 23/12 : home.js a reçu op=garde quoi=mails-controle (lot mails-controle-1) ; 23/12 : home.js envoie le seuil de recouvrement à l'écran perso (action 53) ; 22/12 : home.js envoie op=tri à _tri_route.js (D7) ; 22/12 : home.js a reçu op=garde quoi=robots-pc (D479) ; 22/12 : home.js a reçu op=papiers-a-valider et op=papier-image (action 14) ; 17/12 : home.js a reçu op=garde quoi=chiffres-prets (D420) ; 15/12 : home.js a reçu op=registre-ligne (D241) ; home.js a reçu op=a-toi (D225) ; home.js a reçu les routes des boutons des points (D216) ; home.js a reçu les entrées d'argent de la revue unique (D208) ; 09/12 : home.js a reçu l'aiguillage d'une ligne vers la page /compta (D47) ; avant : 71ce280, départ de ce lot : la liste « À faire » en ligne (home.js a reçu depuis des lignes de main, hors lot : dernière fois le 09/12, copie datée des écrans, D43)

test('X-2 : fichiers du lot 2 sous leur plafond', () => {
  const plafonds = {
    'public/tout.js': 700, 'public/fiche.js': 700, 'public/ajouter.js': 700, 'public/carte.js': 700, 'public/pages-v4.css': 700,
    'api/_coeur/toutVue.js': 700, 'api/_coeur/ficheVue.js': 700, 'api/_coeur/comprendreVue.js': 700, 'api/_coeur/ligneInfos.js': 700,
    'api/_coeur/api.js': 700, 'api/_coeur/index.js': 820, 'public/jour.js': 700, 'public/accueil.js': 700
  };
  const trop = Object.entries(plafonds).filter(([f, max]) => lignes(f) > max).map(([f, max]) => `${f} : ${lignes(f)} > ${max}`);
  assert.deepEqual(trop, []);
});

test('X-2 : api/home.js inchangé depuis le départ du lot', (t) => {
  const git = (...a) => execFileSync('git', a, { cwd: new URL('.', RACINE), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  let avant;
  try { avant = git('rev-parse', `${DEPART}:api/home.js`); } catch { t.skip('git ou le commit de départ absent'); return; }
  assert.equal(git('hash-object', 'api/home.js'), avant);
});
