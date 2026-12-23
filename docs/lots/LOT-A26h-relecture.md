Verdict : pro
Base : f954aa717c551150d46650a918d708db73613c30
Relu : 0d1a4bec21213f43a9b3f3a830985b0ebb8bfc84

Relecteur neuf a399b06e585de8f70 (23/12/2026), relecture entière du lot A26h, lecture seule. Aucune remarque GRAVE ni MOYEN.

Historique : relecture du code 1 (a532cda7fae29ee65) « non » : dates de débit réelles copiées dans un test (GRAVE), nombre de virements non comparé, signature prise sur une autre ligne, règle « une date = une ligne » sans test propre ; relecture 2 (ac7cba082377578f0) « non » : deux montants réels dans un commentaire (GRAVE). Tout corrigé avant le premier envoi (les versions fautives n'ont jamais été poussées). Lot mis de côté (consigne 22), repris sur ordre du coordinateur avec ce relecteur neuf.

Vérifié : suite complète 7 830 tests, 4 échecs hors lot (rendu PDF, polices absentes en local) ; tests du lot et voisins 117/117 ; retirer la règle « une date = une ligne » fait échouer un test ; attestation réelle lue sans réserve, 18 faits aux clés distinctes, référence = reference_sha ; banque réelle (SELECT) : chaque crédit loyer-fci répond à une date attestée, aucun débit inverse ; nom et dossier du fichier réel = motif et dossier ; aucune donnée réelle dans les lignes ajoutées ; avenant Chelsy inchangé ; familles [] sans lien dans le journal de FCI ; pret-pge non touché ; fichiers sous 700 lignes.

FAIBLE : « sans modification » encore lâche (barrage réel : empreinte signes) ; parts contrôlées seulement si « pour le bureau » est imprimé ; ligne de tableau sans « € » ignorée (nombre et total restent contrôlés) ; doublon, en double, OCR couverts par le mécanisme générique (api/_compta_faits_documents.js), pas par un test A26h ; reference_sha retrouvable par essais, et la référence figure déjà en clair dans des fiches A26d antérieures ; débits attestés non croisés avec le compte de la société. Information : les deux signatures ont un tracé identique (même personne, image apposée deux fois ?) : peut affaiblir la pièce devant un contrôleur.

Complément (relecteur abe54f5d34ccc0682, « pro », 0 GRAVE) : relecture entière jusqu'à 4012dbec7e1829d6372e649ee96bbb7d6de07118, puis delta jusqu'à 0d1a4bec : fusion f4c7a176 de origin/recette = fusion automatique (merge-tree identique, remerge-diff vide ; aucun fichier du lot touché par recette hors config/inventaire.json, gardé) ; 0d1a4bec ne change qu'un commentaire (exemple de montants retiré, contrôle « liste pro ») ; 67 tests ciblés verts.
