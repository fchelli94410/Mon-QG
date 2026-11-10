// Étapes, questions et livrables : repris mot pour mot des pages Notion
// « Guide Product Builder » et « Mission product builder — questions client et livrables (A à F + interfaces) ».

export const ETAPES = [
  {
    code: 'A',
    titre: 'S’orienter',
    livrables: ['Carte des livrables (tableau étape / livrable / statut)', 'Schéma global Mermaid'],
    questions: [],
    coches: [
      'Carte des livrables : tableau étape / livrable / statut',
      'Schéma global Mermaid',
    ],
  },
  {
    code: 'B',
    titre: 'Cadrer le besoin',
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
      'Note de cadrage': ['Objectif', 'Utilisateurs', 'Périmètre', 'Hors périmètre', 'Contraintes', 'Critères de réussite datés', 'Risques'],
    },
    coches: [
      'Analyse du besoin : problème, besoin, pourquoi c’est important',
      'Note de cadrage : objectif, utilisateurs, périmètre, hors périmètre',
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
    livrables: ['Profils', 'Parcours', 'Backlog priorisé', 'Modèle de données', 'Comparatif d’architecture', 'Vision et roadmap'],
    questions: [
      { id: 'C1', texte: 'Qui utilisera l’outil, et comment travaille chacun ?', reprend: ['B5'] },
      { id: 'C2', texte: 'Décrivez une journée type avec l’outil, du matin au soir.' },
      { id: 'C3', texte: 'Quelles données manipulez-vous (clients, tâches, factures…) et où sont-elles aujourd’hui ?' },
      { id: 'C4', texte: 'Quelles évolutions futures prévoir (CRM, ERP, vente…), sans les construire tout de suite ?' },
    ],
    sections: {
      'Profils': [],
      'Parcours': [],
      'Backlog priorisé': ['Priorité / fonction / état'],
      'Modèle de données': ['ERD Mermaid'],
      'Comparatif d’architecture no-code': ['Choix', 'Plan B'],
      'Vision et roadmap datée': [],
    },
    coches: [
      'Profils',
      'Parcours',
      'Backlog priorisé (priorité / fonction / état)',
      'Modèle de données (ERD Mermaid)',
      'Comparatif d’architecture no-code avec choix et plan B',
      'Vision et roadmap datée',
    ],
  },
  {
    code: 'D',
    titre: 'Dossier technique',
    livrables: ['Anatomie', 'Flux et intégrations', 'Plan de tests', 'Mise en production', 'Sécurité'],
    questions: [
      { id: 'D1', texte: 'Quels outils doivent être connectés (mail, agenda, stockage, compta) ?' },
      { id: 'D2', texte: 'Qui a accès à quoi ? Y a-t-il des données sensibles ou personnelles ?' },
      { id: 'D3', texte: 'Qui valide une mise en ligne ? Qu’est-ce qui ne doit jamais se faire sans accord (envoyer, supprimer, payer) ?' },
    ],
    sections: {
      'Anatomie': ['Interface', 'Données', 'Logique', 'IA', 'Fichiers'],
      'Flux et intégrations': [],
      'Plan de tests': [],
      'Mise en production et repli': [],
      'Sécurité et conformité': [],
    },
    coches: [
      'Anatomie (interface, données, logique, IA, fichiers)',
      'Flux et intégrations',
      'Plan de tests',
      'Mise en production et repli',
      'Sécurité et conformité',
    ],
  },
  {
    code: 'E',
    titre: 'Préparer la livraison',
    livrables: ['Conducteur de démo', 'Documentation utilisateur'],
    questions: [
      { id: 'E1', texte: 'À qui présente-t-on la démo, et qu’attend-on à la fin ?' },
      { id: 'E2', texte: 'Quelles sont les 3 à 5 tâches les plus fréquentes à documenter ?' },
    ],
    sections: {
      'Conducteur de démo': ['Objectif', 'Accroche', 'Parcours chronométré', 'Coupes', 'Plan B'],
      'Documentation utilisateur': ['Une page = une tâche : résultat, contexte, étapes'],
    },
    coches: [
      'Conducteur de démo (objectif, accroche, parcours chronométré, coupes, plan B)',
      'Documentation utilisateur (une page = une tâche : résultat, contexte, étapes)',
    ],
  },
  {
    code: 'F',
    titre: 'Piloter l’adaptation',
    livrables: ['Plan de pilotage', 'Conduite du changement', 'Indicateurs'],
    questions: [
      { id: 'F1', texte: 'Qui décide des évolutions, et à quel rythme fait-on le point ?' },
      { id: 'F2', texte: 'Qu’est-ce que les utilisateurs risquent de perdre avec l’outil (habitudes, contrôle) ?' },
      { id: 'F3', texte: 'Quel chiffre suivre pour savoir que l’outil est adopté ?' },
    ],
    sections: {
      'Plan de pilotage': ['RACI court', 'Jalons', 'Rituel', 'Suivi', '3 risques avec action datée'],
      'Conduite du changement': ['Impacts gagné/perdu', 'Résistances et preuves', 'Indicateur d’adoption'],
      '4 indicateurs avec action si seuil franchi': [],
      'Veille par questions': [],
    },
    coches: [
      'Plan de pilotage (RACI court, jalons, rituel, suivi, 3 risques avec action datée)',
      'Conduite du changement (impacts gagné/perdu, résistances et preuves, indicateur d’adoption)',
      '4 indicateurs avec action si seuil franchi',
      'Veille par questions',
    ],
  },
  {
    code: 'I',
    titre: 'Interfaces',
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
export const COCHE_COMMUNE = 'Rien d’inventé : chaque info manquante est en [À COMPLÉTER]';

export const etape = (code) => ETAPES.find((e) => e.code === code);
export const etapeSuivante = (code) => {
  const i = ETAPES.findIndex((e) => e.code === code);
  return ETAPES[i + 1] || null;
};
