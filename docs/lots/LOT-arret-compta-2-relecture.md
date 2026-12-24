Verdict : pro

Base : e5a6ce712b4047bab22596dc2de80a5df39cd861
Relu : 761768378b21f22e607bd074aa56de4db025c2ab

Relectures indépendantes du code, en lecture seule, dans une copie : agent aabbce7c91b87a4be « pro » sur c39c573ddceccb2c83450bd398332dfbe06b0454, agent a683cdccc6045a77e « pro » sur a67e5e8eb2936ebe35332fd6778c2e109448d604, puis agent a012bc2d6b1fb2800 « pro » sur la version relue ci-dessus. 0 GRAVE. Avant le code : un avis « non » (a1f7d2189857aa686), plan corrigé, puis « pro » (ac2b6dbfe1325963d).

GRAVE : aucun.
La version relue par le dernier agent est 6ef9a21d812a865873fad4ead111d1d40f10ea98 ; la seule différence avec « Relu » est une ligne de docs/essais (le SHA essayé).

MOYEN corrigé : l'Archive du mois comptait comme un des trois robots de chaque nuit et rendait leur place trop tôt.
FAIBLE corrigés : une réponse reçue est traitée avant qu'un appel en attente n'arrête le programme ; un essai prouve que l'hébergement est cumulé entre les programmes d'un passage.

Remarques laissées, écrites ici
- Une réponse dont le traitement enchaîne un téléchargement OneDrive peut encore être coupée par l'arrêt ; elle est reprise au passage suivant.
- Le 3 du mois, l'Archive prend sur le même jour de 60 Mo : si tous les robots prennent leur maximum, le dernier est refusé, en rouge.
- Le chiffrement de la pièce jointe échoue : rien n'est envoyé, passage rouge, ces octets ne sont pas comptés par les suivants.
- Fichier de compte abîmé pendant une Archive programmée : elle est nommée « nuit ».

Vérifié par les relecteurs : essais tous verts, six mutations dont une non attrapée au premier tour et attrapée ensuite, YAML et droits des quatre robots, annulation, lecture de la sauvegarde inchangée, aucun nom ni donnée privée dans le journal public ou la pièce jointe.
