// CARTE.md lue avant toute recherche de document (raté « bilans FCI » du 17/11) : le bon dossier sort de la carte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dossiersDeLaCarte, ligneFichier, INDEX_PC } from '../api/_chercher.js';
import { REGLES, RAPPEL } from '../api/_regles.js';

const CARTE = `# Carte du second cerveau

## 1. Immobilier
- OneDrive : 01 - Immobilier → 11.LMNP (un dossier par bien : Le Havre, Arles/Loft Le Borie, Saint-Maurice), 12.Loi Robien, 13.SCI & SAS, 99.Archives Immo
- Règles : 01 - Immobilier/11.LMNP/CLAUDE.md
- Sujets liés : location courte durée (Airbnb, Booking), Suffren (Othenys), bateau Saint-Amour

## 2. Activités pro
- OneDrive : 02 - Activités Professionnelles → 21.FCI, 22.Chelsy Invest, 23.Anciennes Entreprises (Altedis, Stimlog), 24.SaintAM, 99 - Archives Pro
- Règles : 21.FCI/CLAUDE.md, 22.Chelsy Invest/CLAUDE.md
- Sujets liés : reprise de la compta, pitch entrepreneur

## 3. Finances perso
- OneDrive : 03 - Finances personnelles → 31 - Impôts, 32 - Banque et crédits, 33 - Assurances
- Sujets liés : PER AG2R (déblocage), crédit BRED

## 5. Carrière et formation
- OneDrive : 04 - Quotidien/42.Carrière & Formation (Uncode School Product Builder, CPF), 05 - Projets/54.Anglais
`;

test('« bilans FCI » : la carte envoie droit dans 21.FCI', () => {
  const r = dossiersDeLaCarte(CARTE, ['bilans FCI 2023 2024 2025', 'bilan holdings']);
  assert.deepEqual(r.dossiers, ['02 - Activités Professionnelles/21.FCI']);
  assert.ok(r.lignes.some((l) => l.includes('21.FCI/CLAUDE.md')), 'les règles du dossier sont rendues');
});

test('sujet lié sans sous-dossier nommé : le dossier du thème', () => {
  assert.deepEqual(dossiersDeLaCarte(CARTE, ['attestation BRED']).dossiers, ['03 - Finances personnelles']);
  assert.deepEqual(dossiersDeLaCarte(CARTE, ['acte Suffren']).dossiers, ['01 - Immobilier']);
});

test('sous-dossiers : accents, pluriel et chemins complets', () => {
  assert.deepEqual(dossiersDeLaCarte(CARTE, ['impot 2025']).dossiers, ['03 - Finances personnelles/31 - Impôts']);
  assert.deepEqual(dossiersDeLaCarte(CARTE, ['cours anglais']).dossiers, ['05 - Projets/54.Anglais']);
  assert.deepEqual(dossiersDeLaCarte(CARTE, ['Chelsy']).dossiers, ['02 - Activités Professionnelles/22.Chelsy Invest']);
});

test('rien qui correspond : aucun dossier, pas de faux lien sur un mot vide ou un nombre', () => {
  assert.deepEqual(dossiersDeLaCarte(CARTE, ['les 2025 de']).dossiers, []);
  assert.deepEqual(dossiersDeLaCarte('', ['FCI']).dossiers, []);
});

// 17/11, cause réelle : memoire (appelée en premier pour « un document ») noyait le fichier sous les mails,
// et l'index des documents du PC n'était cité nulle part.
test('fichier de la mémoire -> ligne lisible avec son dossier', () => {
  const l = ligneFichier({ titre: '2025 - Bilan - FCI.pdf', quand: '2026-10-21 17:46', lien: 'https://x', infos: { dossier: '02 - Activités Professionnelles/21.FCI/217 - Bilans et impôts' } });
  assert.deepEqual(l, { nom: '2025 - Bilan - FCI.pdf', dossier: '02 - Activités Professionnelles/21.FCI/217 - Bilans et impôts', lien: 'https://x', modifie: '2026-10-21' });
});

test('règles : document = chercher_document avant memoire, index du PC cité, CARTE.md toujours en vigueur', () => {
  // 18/11 : règles réduites à 5 phrases ; CARTE.md et l'index du PC sont lus par chercher_document lui-même
  assert.match(REGLES[3], /un document = chercher_document d'abord \(avant memoire\)/);
  assert.match(RAPPEL, /document = chercher_document d'abord/);
  assert.match(INDEX_PC, /cherche\.py/);
});

test('mots de la demande ≠ mots du rangement : « bilans holdings » trouve le thème pro grâce à la ligne Sujets liés', () => {
  const c = CARTE.replace('- Sujets liés : reprise de la compta', '- Sujets liés : holding (FCI = holding de participations de Franck), reprise de la compta');
  assert.deepEqual(dossiersDeLaCarte(c, ['bilans holdings 2025']).dossiers, ['02 - Activités Professionnelles']);
  assert.deepEqual(dossiersDeLaCarte(CARTE, ['bilans holdings 2025']).dossiers, [], 'sans la ligne, rien : c’était le trou du 17/11');
});

test('le rappel montré avant chaque réponse porte la règle des 3 lignes et la relecture avant envoi (18/11 : « bla-bla-bla », 23/11 : 3 lignes)', () => {
  assert.match(RAPPEL, /^Rappel : 3 lignes au plus \(Franck ne lit pas la suite\) ; relis avant d'envoyer et raccourcis tant que ça dépasse/);
  assert.match(RAPPEL, /jamais « tu as raison »/);
  assert.match(REGLES[0], /^3 lignes au plus/);
  assert.match(REGLES[0], /AVANT D'ENVOYER, relis/);
  assert.ok(REGLES[0].length <= 700, 'règle 1 courte : elle ne doit pas elle-même faire du bla-bla');
  assert.match(REGLES[0], /« parfait », « compris », ni « d'accord » en ouverture/);
  assert.match(REGLES[0], /une erreur = une phrase, la bonne valeur/);
  assert.match(REGLES[0], /vérifié étape par étape/);
  assert.match(RAPPEL, /chiffre vérifié avant d'être dit/);
  assert.equal(REGLES.length <= 5, true, '5 règles au plus : au-delà, Claude en oublie');
});

test('jamais renvoyer le travail à Franck ni lister des infos « à fournir » sans avoir tout fouillé (raté du 18/11)', () => {
  assert.match(REGLES[1], /« si tu veux », « c'est une option », « reste à fournir »/);
  assert.match(REGLES[3], /fouille TOUTES les sources/);
  assert.doesNotMatch(REGLES[3], /premier qui répond/);
  assert.match(RAPPEL, /info manquante = fouille tout avant de la lui demander/);
});
