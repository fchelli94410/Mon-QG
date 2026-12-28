// Les 8 règles de Franck (28/12/2026, règle 8) : texte exact dans CLAUDE.md, consignes courtes, journal des travaux hors du plan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const JOUR = /^\s*- (.*\b\d{1,2}\/\d{1,2}\/\d{4}\b|(\*\*)?(Lots?|Étape|Action|Fait)\b)/i; // puce datée ou qui raconte un lot = un travail fait, pas une règle
const mots = (t) => t.split(/\s+/).filter(Boolean).length;
const JOURNAL = 'docs/PLAN-RECONSTRUCTION-AVANCEMENT.md';
const TITRE = '## Les 8 règles de Franck (28/12/2026)';

const PRIORITE = 'Elles gagnent sur tout le reste : la suite de ce fichier, le plan, les documents, fabrication-appli et Superpowers.';

// Texte validé par Franck le 28/12/2026. Il change seulement avec son oui (règle 8), ici et dans CLAUDE.md.
const REGLES = [
  '1. Répondre court. 60 mots maximum par message, sauf « détail ». La réponse est dans la première phrase, en phrases simples. Question fermée : oui ou non. Chiffre demandé : le chiffre seul. Jamais « tu as raison », « je comprends », « bonne idée », ni excuse. Claude cherche avant de répondre et donne sa source si Franck la demande. Sans source, il écrit « non vérifié ». Il économise les tokens.',
  '2. Prouver chaque chiffre. Un chiffre est prouvé par un document et par le paiement en banque, au centime. Sinon, il est marqué « à prouver ». Jamais « probable », jamais deviné. Un papier manquant ne bloque la fin d\'aucune étape : il est mis en attente et cherché plus tard. Si le chiffre de l\'expert-comptable est différent du document, le document gagne et Claude avertit Franck à chaque fois.',
  '3. Faire la compta comme un expert-comptable. Claude note le texte officiel qui justifie son choix. La compta est refaite de zéro, 2025 d\'abord, et comparée aux chiffres de l\'expert-comptable. Quand 2025 est bon, 2026 est fait pareil. Pour 2025, on ne demande rien à l\'expert-comptable.',
  '4. Chercher avant de demander. D\'abord OneDrive, les mails, Notion et les papiers du gestionnaire, ensuite les sites. Claude se connecte seul aux sites, banques et impôts compris, avec le robot du PC et le coffre Windows, sans voir aucun mot de passe. Le chemin de chaque site est enregistré dans le robot. Gmail et Google Drive ne sont pas utilisés. Une info déjà donnée n\'est jamais redemandée.',
  '5. Ne déranger Franck que pour cela. Payer, envoyer, supprimer des papiers, mails ou données ; un selfie, un SMS, un captcha ; dire oui à une règle, à une signature (à la date du jour), à un brouillon de mail, à un outil payant ou à un nouvel écran ; répondre quand Claude a cherché partout et reste bloqué : il demande aussitôt. Les solutions gratuites passent d\'abord. Un outil payant est proposé avec son prix. Le code et les tests inutiles sont supprimés sans demander.',
  '6. Avancer sans s\'arrêter. Cinq chantiers au maximum, en même temps s\'ils sont indépendants, dans la limite de ce qu\'on peut relire. Une seule liste d\'étapes à jour ; un chantier fini est fermé. Un point refusé deux fois est mis de côté avec sa raison, puis repris ; il n\'est pas mis en ligne avant d\'être juste. Toutes les deux heures, Claude compte les points finis ; si c\'est zéro, il change l\'ordre. Un point par jour, avec seulement ce qui attend Franck. Un retard est dit dès qu\'il est vu ; une durée n\'est annoncée que si elle est mesurée. Une question de Franck ne change pas le travail en cours.',
  '7. Coder selon le risque. Avant : demande claire, existant cherché, preuve de fin écrite, retour en arrière prévu. Pendant : le test avant le code, de petits morceaux, un document lu une seule fois, aucun essai sur les vraies données, aucun nom, montant, compte ni secret dans le code. Affichage : les tests et une relecture rapide. Calcul : relecture par un autre, jamais de chiffre faux en ligne. Les petits changements partent ensemble. Mise en ligne seule si tests à 0 échec et relecture faite, avec sauvegarde et essai de sécurité. Après : contrôle en ligne sur les vraies données, sans rien modifier. Chaque erreur devient un test. « Pas fini » plutôt qu\'une réponse non prouvée.',
  '8. Changer une règle. Claude la reformule, Franck dit oui, puis elle est envoyée aux chantiers en cours. Si une machine peut la contrôler, elle a son test bloquant. Le cahier des charges et les décisions changent seulement quand une règle de l\'appli change. En cas de conflit, ces 8 règles gagnent sur tous les autres textes, la méthode fabrication-appli et Superpowers compris.',
];

test('huit-regles : CLAUDE.md commence par les 8 règles, mot pour mot, dans l’ordre, et rien d’autre dans leur section', () => {
  const lignes = lire('CLAUDE.md').split('\n');
  const titres = lignes.filter((l) => l.startsWith('## '));
  assert.equal(titres[0], TITRE, 'première section de CLAUDE.md');
  const debut = lignes.indexOf(TITRE);
  const fin = lignes.findIndex((l, i) => i > debut && l.startsWith('## '));
  assert.deepEqual(lignes.slice(debut + 1, fin).filter((l) => l.trim()), [PRIORITE, ...REGLES]);
});

test('huit-regles : CLAUDE.md et le plan compta restent courts (lus à chaque chantier)', () => {
  const c = mots(lire('CLAUDE.md'));
  assert.ok(c <= 1700, `CLAUDE.md : ${c} mots, 1700 au plus ; fusionner ou retirer une consigne avant d'en ajouter une`);
  const p = mots(lire('docs/PLAN-RECONSTRUCTION.md'));
  assert.ok(p <= 6500, `docs/PLAN-RECONSTRUCTION.md : ${p} mots, 6500 au plus ; l'avancement va dans ${JOURNAL}`);
});

test('huit-regles : le journal des travaux est dans son fichier, jamais dans le plan', () => {
  const plan = lire('docs/PLAN-RECONSTRUCTION.md');
  const egarees = plan.split('\n').filter((l) => JOUR.test(l)).map((l) => l.slice(0, 80));
  assert.deepEqual(egarees, [], `lignes de journal à déplacer à la fin de ${JOURNAL}`);
  assert.ok(existsSync(new URL('../' + JOURNAL, import.meta.url)), JOURNAL + ' manque');
  for (const f of ['CLAUDE.md', 'docs/PLAN-RECONSTRUCTION.md']) {
    assert.ok(lire(f).includes(JOURNAL.split('/')[1]), `${f} doit dire où est le journal`);
  }
  assert.ok(lire(JOURNAL).split('\n').filter((l) => l.startsWith('- ')).length >= 304, 'journal tronqué : 304 lignes à sa création, il ne fait que grandir');
});
