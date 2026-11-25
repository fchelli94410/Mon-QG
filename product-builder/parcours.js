// Le parcours en mode « jeu » : chaque étape devient un niveau, en mots de tous les jours.
// Les questions au client restent celles des pages Notion ; les « exemples » montrent
// seulement à quoi ressemble une réponse, ils ne sont jamais recopiés dans la fiche.

export const NIVEAUX = [
  {
    code: 'A', emoji: '🗺️', nom: 'Le plan de la mission',
    pourquoi: 'Avant de commencer, regarde le chemin. Il y a 5 niveaux à passer, du problème du client jusqu’au suivi après la livraison. À chaque niveau : tu poses quelques questions au client, puis tu remplis une petite fiche.',
    questions: [], fiche: [], verifs: [],
  },
  {
    code: 'B', emoji: '🔍', nom: 'Comprendre le problème',
    pourquoi: 'Tu écoutes le client pour bien comprendre ce qui ne va pas, et ce qu’il attend de l’outil.',
    questions: [
      { id: 'B1', texte: 'Qu’est-ce qui vous fait perdre le plus de temps ou d’énergie aujourd’hui ?', exemple: '« Je passe une heure chaque matin à trier mes mails. »' },
      { id: 'B2', texte: 'Concrètement, à quoi doit servir l’outil au quotidien ?', exemple: '« Voir d’un coup d’œil ce que j’ai à faire aujourd’hui. »' },
      { id: 'B3', texte: 'Dans trois mois, à quoi verrez-vous que l’outil marche ?', exemple: '« Je n’oublie plus de relancer mes clients. »' },
      { id: 'B4', texte: 'Quel est le critère n°1 sans lequel l’outil est raté ?', exemple: '« Il doit marcher sur mon téléphone. »' },
      { id: 'B5', texte: 'Pour qui est la première version : vous seul, votre équipe, vos clients ?', exemple: '« Moi seul pour commencer. »' },
      { id: 'B6', texte: 'Quel budget, et quels outils payez-vous déjà ? Faut-il que ce soit gratuit ?', exemple: '« Je paie déjà Microsoft 365, je ne veux rien payer de plus. »' },
      { id: 'B7', texte: 'Qu’est-ce qui vous gêne dans votre façon de faire actuelle ?', exemple: '« Mes notes sont éparpillées partout. »' },
      { id: 'B8', texte: 'Qu’est-ce qu’on laisse de côté pour la première version ?', exemple: '« La facturation, on verra plus tard. »' },
    ],
    fiche: [
      { id: 'probleme', titre: 'Le problème du client', aide: 'En une ou deux phrases : ce qui ne va pas aujourd’hui.', depuis: 'B1' },
      { id: 'besoin', titre: 'Ce dont il a besoin', aide: 'À quoi l’outil va lui servir tous les jours.', depuis: 'B2' },
      { id: 'importance', titre: 'Pourquoi c’est important pour lui', aide: 'Ce que ça lui coûte si rien ne change (temps, argent, stress).' },
      { id: 'utilisateurs', titre: 'Qui va s’en servir', aide: 'Le client seul, son équipe, ses clients…', depuis: 'B5' },
      { id: 'fera', titre: 'Ce que l’outil fera', aide: 'La liste des choses que l’outil saura faire.' },
      { id: 'ferapas', titre: 'Ce que l’outil ne fera pas (pour l’instant)', aide: 'Ce qu’on garde pour plus tard.', depuis: 'B8' },
      { id: 'limites', titre: 'Les limites à respecter', aide: 'Budget, outils déjà payés, ce que le client refuse.', depuis: 'B6' },
      { id: 'reussite', titre: 'Comment on saura que c’est réussi, et quand', aide: 'Un résultat qu’on peut constater, avec une date.', depuis: 'B3' },
      { id: 'risques', titre: 'Ce qui pourrait mal tourner', aide: 'Les risques auxquels tu penses.' },
    ],
    verifs: [
      'As-tu vu (ou fait raconter) une vraie journée du client : où il lit ses mails, sur quel appareil, à quel moment ?',
      'Sais-tu combien le client peut payer, ce qu’il paie déjà et ce qu’il refuse ?',
      'As-tu suivi le chemin d’un mail et d’une tâche du début à la fin, y compris quand ça se passe mal (oubli, report, doublon) ?',
      'As-tu vérifié que la solution peut marcher sur l’appareil que le client utilise vraiment ?',
      'As-tu noté ce que l’outil ne doit jamais faire seul (envoyer, supprimer, payer) ?',
    ],
  },
  {
    code: 'C', emoji: '💡', nom: 'Imaginer la solution',
    pourquoi: 'Tu imagines l’outil : qui s’en sert, comment se passe une journée avec, et ce qu’il doit faire en premier.',
    questions: [
      { id: 'C1', texte: 'Qui utilisera l’outil, et comment travaille chacun ?', exemple: '« Moi, surtout sur mon téléphone, entre deux rendez-vous. »' },
      { id: 'C2', texte: 'Racontez une journée avec l’outil, du matin au soir.', exemple: '« Le matin je regarde ma liste, à midi j’ajoute une tâche… »' },
      { id: 'C3', texte: 'Quelles informations manipulez-vous (clients, tâches, factures…), et où sont-elles aujourd’hui ?', exemple: '« Mes clients sont dans un tableau Excel. »' },
      { id: 'C4', texte: 'Qu’aimeriez-vous ajouter plus tard, sans le faire tout de suite ?', exemple: '« Un fichier clients, ou la facturation. »' },
    ],
    fiche: [
      { id: 'profils', titre: 'Les utilisateurs et leur façon de travailler', aide: 'Pour chacun : qui il est, où et quand il utilise l’outil.', depuis: 'C1' },
      { id: 'journee', titre: 'Une journée avec l’outil', aide: 'Étape par étape, du matin au soir.', depuis: 'C2' },
      { id: 'fonctions', titre: 'Ce que l’outil doit faire, du plus important au moins important', aide: 'Une ligne par chose, la plus importante en premier.' },
      { id: 'infos', titre: 'Les informations que l’outil garde', aide: 'Clients, tâches, factures… et où elles sont aujourd’hui.', depuis: 'C3' },
      { id: 'choix', titre: 'L’outil choisi pour le construire, et la solution de secours', aide: 'Avec quoi tu le fabriques, et quoi faire si ça ne convient pas.' },
      { id: 'plustard', titre: 'Les prochaines versions, avec des dates', aide: 'Ce qu’on ajoutera ensuite, et quand.', depuis: 'C4' },
    ],
    verifs: [],
  },
  {
    code: 'D', emoji: '⚙️', nom: 'Comment ça marche dedans',
    pourquoi: 'Tu décris comment l’outil est fabriqué, à quoi il est relié, et comment on le protège.',
    questions: [
      { id: 'D1', texte: 'Quels outils doivent être reliés (mail, agenda, stockage, compta) ?', exemple: '« Outlook pour les mails et l’agenda. »' },
      { id: 'D2', texte: 'Qui a accès à quoi ? Y a-t-il des informations personnelles ou sensibles ?', exemple: '« Moi seul. Il y a les adresses de mes clients. »' },
      { id: 'D3', texte: 'Qui donne le feu vert pour mettre en ligne ? Qu’est-ce qui ne doit jamais se faire sans votre accord ?', exemple: '« Moi. Jamais envoyer de mail sans que je valide. »' },
    ],
    fiche: [
      { id: 'morceaux', titre: 'Les morceaux de l’outil', aide: 'Les écrans, les informations gardées, les règles de fonctionnement, l’IA s’il y en a, les fichiers.' },
      { id: 'relies', titre: 'Les outils reliés', aide: 'Mail, agenda, stockage… et ce qui passe de l’un à l’autre.', depuis: 'D1' },
      { id: 'tests', titre: 'Ce qu’on va tester', aide: 'Les essais à faire pour être sûr que tout marche.' },
      { id: 'enligne', titre: 'La mise en ligne', aide: 'Qui donne le feu vert, et comment revenir en arrière si ça casse.', depuis: 'D3' },
      { id: 'protection', titre: 'Qui a accès à quoi, et ce qu’il faut protéger', aide: 'Les informations personnelles et les règles à respecter (RGPD).', depuis: 'D2' },
    ],
    verifs: [],
  },
  {
    code: 'E', emoji: '🎤', nom: 'Présenter au client',
    pourquoi: 'Tu prépares la démonstration au client, et un petit mode d’emploi.',
    questions: [
      { id: 'E1', texte: 'À qui présente-t-on l’outil, et qu’attend-on à la fin ?', exemple: '« Au gérant ; on attend son accord pour démarrer. »' },
      { id: 'E2', texte: 'Quelles sont les 3 à 5 choses que l’on fera le plus souvent avec l’outil ?', exemple: '« Ajouter une tâche, voir sa journée, relancer un client. »' },
    ],
    fiche: [
      { id: 'butdemo', titre: 'Le but de la démonstration', aide: 'À qui on la montre, et ce qu’on attend à la fin.', depuis: 'E1' },
      { id: 'deroule', titre: 'Le déroulé, minute par minute', aide: 'La phrase pour commencer, puis chaque moment de la démo.' },
      { id: 'secours', titre: 'Si ça ne marche pas pendant la démo', aide: 'Ce que tu montres à la place.' },
      { id: 'modeemploi', titre: 'Le mode d’emploi', aide: 'Pour chaque chose courante : ce qu’on obtient et les étapes à suivre.', depuis: 'E2' },
    ],
    verifs: [],
  },
  {
    code: 'F', emoji: '📈', nom: 'Après la livraison',
    pourquoi: 'Tu organises la suite : qui décide des changements, quand on fait le point, et comment on voit que l’outil est vraiment utilisé.',
    questions: [
      { id: 'F1', texte: 'Qui décide des changements, et à quel rythme fait-on le point ?', exemple: '« Moi, une fois par mois. »' },
      { id: 'F2', texte: 'Qu’est-ce que les utilisateurs risquent de perdre avec l’outil (habitudes, contrôle) ?', exemple: '« Mon carnet papier, auquel je suis habitué. »' },
      { id: 'F3', texte: 'Quel chiffre suivre pour savoir que l’outil est vraiment utilisé ?', exemple: '« Le nombre de tâches cochées par semaine. »' },
    ],
    fiche: [
      { id: 'pointsreguliers', titre: 'Qui décide, et quand on fait le point', aide: 'La personne qui décide, et le rythme des rendez-vous.', depuis: 'F1' },
      { id: 'risquesf', titre: '3 risques, avec quoi faire et pour quand', aide: 'Pour chaque risque : l’action et la date.' },
      { id: 'gagneperd', titre: 'Ce que l’utilisateur gagne et ce qu’il perd', aide: 'Et comment l’aider à changer ses habitudes.', depuis: 'F2' },
      { id: 'chiffres', titre: 'Les chiffres à surveiller', aide: 'Et quoi faire si un chiffre devient mauvais.', depuis: 'F3' },
      { id: 'reposer', titre: 'Les questions à se reposer régulièrement', aide: 'Pour faire évoluer l’outil avec le temps.' },
    ],
    verifs: [],
  },
  {
    code: 'I', emoji: '🎨', nom: 'Bonus : les écrans', bonus: true,
    pourquoi: 'Niveau en plus, seulement si tu dessines aussi les écrans de l’outil.',
    questions: [
      { id: 'I1', texte: 'Avez-vous des couleurs ou un logo à garder ?', exemple: '« Le bleu de mon logo. »' },
      { id: 'I2', texte: 'Sur quels appareils l’outil sera-t-il utilisé, et lequel le plus souvent ?', exemple: '« Surtout le téléphone, un peu l’ordinateur. »' },
      { id: 'I3', texte: 'Quelles sont les 3 choses à voir en premier en ouvrant l’outil ?', exemple: '« Mes rendez-vous, mes tâches, mes relances. »' },
      { id: 'I4', texte: 'Pour vous, que veut dire « ludique », « simple » ou « pro », concrètement ?', exemple: '« Simple : pas plus de 3 boutons par écran. »' },
      { id: 'I5', texte: 'Qui est votre public, et quelles règles respecter (accessibilité, RGPD, cookies) ?', exemple: '« Mes clients particuliers. »' },
      { id: 'I6', texte: 'Avec quel outil construit-on, et qu’est-ce qu’il ne sait pas faire ?', exemple: '« Notion ; il ne sait pas envoyer de SMS. »' },
    ],
    fiche: [
      { id: 'listeecrans', titre: 'La liste des écrans', aide: 'Tous les écrans, et comment on passe de l’un à l’autre.' },
      { id: 'couleurs', titre: 'Couleurs et polices', aide: 'Vérifie que le texte se lit bien sur le fond.', depuis: 'I1' },
      { id: 'appareils', titre: 'Les appareils', aide: 'Téléphone, ordinateur… et lequel compte le plus.', depuis: 'I2' },
      { id: 'accueil', titre: 'Ce qu’on voit en premier', aide: 'Les 3 choses de l’écran d’accueil.', depuis: 'I3' },
      { id: 'style', titre: 'Le style voulu', aide: 'Ce que « simple », « ludique » ou « pro » veut dire ici.', depuis: 'I4' },
      { id: 'regles', titre: 'Les règles à respecter', aide: 'Lisible par tout le monde, RGPD, cookies.', depuis: 'I5' },
      { id: 'limitesoutil', titre: 'Ce que l’outil de construction ne sait pas faire', aide: 'Et comment on fait autrement.', depuis: 'I6' },
    ],
    verifs: [],
  },
];

export const niveau = (code) => NIVEAUX.find((n) => n.code === code);
export const OBLIGATOIRES = NIVEAUX.filter((n) => !n.bonus);
export const cleFiche = (code, id) => `${code}:${id}`;
