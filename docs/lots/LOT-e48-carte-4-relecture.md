Verdict : pro

Lot e48-carte-4 (la pièce d'une écriture de la carte « cases prouvées » s'ouvre dans OneDrive). Rapport du relecteur indépendant a972dfba5163d7417 (agent sonnet, lecture seule), recopié tel quel.

Base 5ced8b6cd51004cc263f6c393832e64936a1fd9b
Relu cb0cc239aa33d129eccd546e87306712f32655f4

GRAVE : aucun. MOYEN : aucun.

Les cinq remarques précédentes sont corrigées : base coupée à 15 s et jeton à 10 s ; dossier ou nom non lu = « lien non lu » ; session robot = 403 ; erreurs de la pièce en HTML (sauf session expirée, gardée en JSON comme prévu) ; `guard` reste appliqué avant la vue. Société, année, clé, identifiant, redirection et XSS : rien cassé trouvé. Aucune valeur réelle vue. Les 22 tests passent ; npm test complet non lancé.

FAIBLE
1. api/_compta_piece_doc.js:56-57 : `jetonServeur` rend null quand Microsoft refuse le jeton et ne lève pas `reconnect` (api/_tri_boite.js:81, 235-238). Un jeton révoqué affiche « ne répond pas : réessaie », alors que la fiche prévoit « à reconnecter ».
2. api/_compta_piece_doc.js:40,49 : base non branchée ou toute erreur de lecture = « La base répond trop lentement », cause non lue.
3. tests/e48-carte.test.js:353 (E48K-15) : la route (403, 405, 302, page HTML) n'est vérifiée que par motifs sur le source, pas exécutée.
4. api/_locataires.js (inchangé) : un nom banal dans un dossier « Baux » ou « Loc. X » n'est pas reconnu comme papier de locataire.

Relecture précédente (a6555d7671922a567, sur cf16e8bc2cb5e063e62ff1f8057b0b7242a1800c) : « Verdict : non » pour deux MOYEN (base et jeton sans délai ; dossier non lu dit « papier de locataire »), corrigés par cb0cc239.
