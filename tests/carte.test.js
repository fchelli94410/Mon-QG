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
  const r5 = REGLES[4];
  assert.match(r5, /jamais memoire ni recherche large avant/);
  assert.match(r5, /index des documents/);
  assert.match(r5, /CARTE\.md, METHODES\.md et le CLAUDE\.md du dossier restent en vigueur/);
  assert.match(REGLES[2], /document à trouver ou à joindre : chercher_document/);
  assert.match(RAPPEL, /jamais memoire ni recherche large avant/);
  assert.match(INDEX_PC, /cherche\.py/);
});

test('mots de la demande ≠ mots du rangement : « bilans holdings » trouve le thème pro grâce à la ligne Sujets liés', () => {
  const c = CARTE.replace('- Sujets liés : reprise de la compta', '- Sujets liés : holding (FCI = holding de participations de Franck), reprise de la compta');
  assert.deepEqual(dossiersDeLaCarte(c, ['bilans holdings 2025']).dossiers, ['02 - Activités Professionnelles']);
  assert.deepEqual(dossiersDeLaCarte(CARTE, ['bilans holdings 2025']).dossiers, [], 'sans la ligne, rien : c’était le trou du 17/11');
});

test('le rappel montré avant chaque réponse porte la règle des 2 phrases (absente jusqu’au 17/11)', () => {
  assert.match(RAPPEL, /^Rappel des règles de Franck : AVANT D'ÉCRIRE TA RÉPONSE, 2 phrases courtes MAXIMUM/);
});
