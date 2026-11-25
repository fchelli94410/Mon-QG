// Étapes, questions et livrables : repris mot pour mot des pages Notion
// « Guide Product Builder » et « Mission product builder — questions client et livrables (A à F + interfaces) ».

export const ETAPES = [
  {
    code: 'A',
    titre: 'S’orienter',
    but: 'Avoir sous les yeux tous les documents de la mission et l’ordre des étapes. Pas de question au client ici : prépare le brouillon, relis-le, coche les points, valide.',
    livrables: ['Tableau des documents à produire (étape, document, avancement)', 'Schéma des étapes'],
    questions: [],
    coches: [
      'Tableau des documents à produire : étape, document, avancement',
      'Schéma des étapes de la mission',
    ],
  },
  {
    code: 'B',
    titre: 'Cadrer le besoin',
    but: 'Comprendre le problème du client et fixer ce que l’outil fera, et ce qu’il ne fera pas. Pose les questions au client et note ses réponses avec ses mots.',
    livrables: ['Analyse du besoin', 'Note de cadrage'],
    questions: [
      { id: 'B1', texte: 'Qu’est-ce qui vous fait perdre le plus de temps ou d’énergie aujourd’hui ?' },
      { id: 'B2', texte: 'Concrètement, à quoi doit servir l’outil au quotidien ?' },
      { id: 'B3', texte: 'Dans trois mois, à quoi verrez-vous que l’outil marche ?' },
      { id: 'B4', texte: 'Quel est le critère n°1 sans lequel l’outil est raté ? (ex. usage à l’oral, rapidité)' },
      { id: 'B5', texte: 'Pour qui est la première version : vous seul, votre équipe, vos clients ?' },
      { id: 'B6', texte: 'Quel budget et quels outils déjà payés ? Contrainte de gratuité ?' },
      { id: 'B7', texte: 'Qu’est-ce qui vous gêne dans l’outil ou la méthode actuelle ?' },
      { id: 'B8', texte: 'Qu’est-ce qui est hors sujet pour la première version ?' },
    ],
    sections: {
      'Analyse du besoin': ['Problème', 'Besoin', 'Pourquoi c’est important'],
      'Note de cadrage': ['Objectif', 'Utilisateurs', 'Ce que l’outil fera', 'Ce qu’il ne fera pas', 'Contraintes', 'Critères de réussite datés', 'Risques'],
    },
    coches: [
      'Analyse du besoin : problème, besoin, pourquoi c’est important',
      'Note de cadrage : objectif, utilisateurs, ce que l’outil fera, ce qu’il ne fera pas',
      'Note de cadrage : contraintes, critères de réussite datés, risques',
      'Découverte : observer une vraie journée du client (où il lit ses mails, sur quel appareil, à quel moment)',
      'Découverte : budget et outils déjà payés fixés, et ce que le client refuse',
      'Découverte : parcours complet d’un mail et d’une tâche dessiné, y compris les erreurs (report, oubli, doublon)',
      'Découverte : faisabilité vérifiée sur l’appareil réel du client',
      'Découverte : actions interdites à l’outil listées (envoyer, supprimer, payer)',
    ],
  },
  {
    code: 'C',
    titre: 'Concevoir la solution',
    but: 'Imaginer la solution : qui l’utilise, sa journée avec l’outil, les informations gérées, l’outil choisi et le calendrier.',
    livrables: ['Profils des utilisateurs', 'Parcours', 'Liste des fonctions par priorité', 'Plan des données', 'Comparaison des outils', 'Vision et calendrier'],
    questions: [
      { id: 'C1', texte: 'Qui utilisera l’outil, et comment travaille chacun ?', reprend: ['B5'] },
      { id: 'C2', texte: 'Décrivez une journée type avec l’outil, du matin au soir.' },
      { id: 'C3', texte: 'Quelles données manipulez-vous (clients, tâches, factures…) et où sont-elles aujourd’hui ?' },
      { id: 'C4', texte: 'Quelles évolutions futures prévoir (fichier clients, logiciel de gestion, vente…), sans les construire tout de suite ?' },
    ],
    sections: {
      'Profils des utilisateurs': [],
      'Parcours (journée type, étape par étape)': [],
      'Liste des fonctions par priorité': ['Priorité / fonction / état'],
      'Plan des données': ['Informations gérées et liens entre elles'],
      'Comparaison des outils possibles (sans programmation)': ['Choix', 'Solution de secours'],
      'Vision et calendrier daté des versions': [],
    },
    coches: [
      'Profils des utilisateurs',
      'Parcours (journée type, étape par étape)',
      'Liste des fonctions par priorité (priorité / fonction / état)',
      'Plan des données (informations gérées et liens entre elles)',
      'Comparaison des outils possibles (sans programmation), avec choix et solution de secours',
      'Vision et calendrier daté des versions',
    ],
  },
  {
    code: 'D',
    titre: 'Dossier technique',
    but: 'Décrire comment l’outil est fait, à quoi il se relie, comment le tester, le mettre en ligne et le protéger.',
    livrables: ['Composition de l’outil', 'Liens avec les autres outils', 'Plan de tests', 'Mise en ligne', 'Sécurité'],
    questions: [
      { id: 'D1', texte: 'Quels outils doivent être connectés (mail, agenda, stockage, compta) ?' },
      { id: 'D2', texte: 'Qui a accès à quoi ? Y a-t-il des données sensibles ou personnelles ?' },
      { id: 'D3', texte: 'Qui valide une mise en ligne ? Qu’est-ce qui ne doit jamais se faire sans accord (envoyer, supprimer, payer) ?' },
    ],
    sections: {
      'Composition de l’outil': ['Écrans', 'Données', 'Règles de fonctionnement', 'IA', 'Fichiers'],
      'Liens avec les autres outils (mail, agenda, stockage…)': [],
      'Plan de tests': [],
      'Mise en ligne et retour en arrière en cas de problème': [],
      'Sécurité et règles à respecter (RGPD)': [],
    },
    coches: [
      'Composition de l’outil (écrans, données, règles de fonctionnement, IA, fichiers)',
      'Liens avec les autres outils (mail, agenda, stockage…)',
      'Plan de tests',
      'Mise en ligne et retour en arrière en cas de problème',
      'Sécurité et règles à respecter (RGPD)',
    ],
  },
  {
    code: 'E',
    titre: 'Préparer la livraison',
    but: 'Préparer la démonstration au client et le mode d’emploi des tâches les plus courantes.',
    livrables: ['Déroulé de la démonstration', 'Mode d’emploi'],
    questions: [
      { id: 'E1', texte: 'À qui présente-t-on la démo, et qu’attend-on à la fin ?' },
      { id: 'E2', texte: 'Quelles sont les 3 à 5 tâches les plus fréquentes à documenter ?' },
    ],
    sections: {
      'Déroulé de la démonstration': ['Objectif', 'Phrase d’ouverture', 'Parcours minuté', 'Passages à couper si le temps manque', 'Solution de secours'],
      'Mode d’emploi': ['Une page par tâche : résultat, contexte, étapes'],
    },
    coches: [
      'Déroulé de la démonstration (objectif, phrase d’ouverture, parcours minuté, passages à couper si le temps manque, solution de secours)',
      'Mode d’emploi (une page par tâche : résultat, contexte, étapes)',
    ],
  },
  {
    code: 'F',
    titre: 'Suivre la prise en main',
    but: 'Organiser le suivi après la livraison : qui décide des changements, quand on fait le point, quels chiffres montrent que l’outil est utilisé.',
    livrables: ['Plan de suivi', 'Accompagnement du changement', 'Chiffres à suivre'],
    questions: [
      { id: 'F1', texte: 'Qui décide des évolutions, et à quel rythme fait-on le point ?' },
      { id: 'F2', texte: 'Qu’est-ce que les utilisateurs risquent de perdre avec l’outil (habitudes, contrôle) ?' },
      { id: 'F3', texte: 'Quel chiffre suivre pour savoir que l’outil est adopté ?' },
    ],
    sections: {
      'Plan de suivi': ['Qui fait quoi', 'Dates clés', 'Point régulier', 'Suivi', '3 risques avec action datée'],
      'Accompagnement du changement': ['Ce que l’utilisateur gagne et ce qu’il perd', 'Ses réticences et les preuves pour y répondre', 'Chiffre qui montre que l’outil est utilisé'],
      '4 chiffres à suivre, avec l’action à mener si un seuil est dépassé': [],
      'Veille : questions à se reposer régulièrement': [],
    },
    coches: [
      'Plan de suivi (qui fait quoi, dates clés, point régulier, suivi, 3 risques avec action datée)',
      'Accompagnement du changement (ce que l’utilisateur gagne et perd, ses réticences et les preuves pour y répondre, chiffre d’utilisation)',
      '4 chiffres à suivre, avec l’action à mener si un seuil est dépassé',
      'Veille : questions à se reposer régulièrement',
    ],
  },
  {
    code: 'I',
    titre: 'Interfaces',
    facultative: true,
    but: 'Étape en plus, à faire seulement si la mission comprend les écrans : liste des écrans, couleurs, maquette et lisibilité pour tous.',
    livrables: ['Inventaire des écrans', 'Charte', 'Composants', 'Maquette', 'Accessibilité'],
    questions: [
      { id: 'I1', texte: 'Avez-vous une charte (couleurs, polices) à garder ?' },
      { id: 'I2', texte: 'Sur quels appareils, et dans quelle proportion ?' },
      { id: 'I3', texte: 'Quelles sont les 3 choses à voir en premier sur l’accueil ?' },
      { id: 'I4', texte: 'Que veut dire pour vous « ludique », « simple » ou « pro », concrètement ?' },
      { id: 'I5', texte: 'Statut juridique et public visé (accessibilité, RGPD, cookies) ?' },
      { id: 'I6', texte: 'Avec quel outil construit-on, et quelles sont ses limites ?' },
    ],
    sections: {
      'Inventaire des écrans et navigation': [],
      'Charte avec contrastes mesurés': ['Texte 4,5:1', 'Grand texte et composants 3:1'],
      'Composants et états': [],
      'Maquette': ['Claude Design, mobile d’abord, écran par écran'],
      'Accessibilité': [],
      'Choix sobres': [],
      'Conformité': [],
      'Plan de test': [],
      'Écarts avec l’outil de construction': [],
    },
    coches: [
      'Inventaire des écrans et navigation',
      'Charte avec contrastes mesurés (texte 4,5:1, grand texte et composants 3:1)',
      'Composants et états',
      'Maquette (Claude Design, mobile d’abord, écran par écran)',
      'Accessibilité',
      'Choix sobres',
      'Conformité',
      'Plan de test',
      'Écarts avec l’outil de construction',
    ],
  },
];

// Point commun à toutes les étapes (règle 6 de la page Notion).
export const COCHE_COMMUNE = 'Rien n’est inventé : ce que le client n’a pas dit est marqué « à compléter »';

export const etape = (code) => ETAPES.find((e) => e.code === code);
export const etapeSuivante = (code) => {
  // L'étape facultative (Interfaces) n'est jamais « la suivante » : la mission se termine après F.
  const i = ETAPES.findIndex((e) => e.code === code);
  return ETAPES.slice(i + 1).find((e) => !e.facultative) || null;
};
