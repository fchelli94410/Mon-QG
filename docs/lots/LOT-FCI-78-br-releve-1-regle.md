Verdict : pro

Choix fci-banque-sans-releve : pro (expert-comptable, expert-comptable indépendant, avis avant code FCI-78-br-releve-1 du 29/12/2026)

Avis de l'expert-comptable indépendant, donné avant le code dans l'avis avant code du lot FCI-78-br-releve-1 (29/12/2026), recopié ici par l'auteur du lot sans changement de fond. L'expert-comptable n'est ni l'auteur du lot ni le relecteur du code. Ligne écrite par l'expert :

Choix fci-banque-sans-releve : pro (expert-comptable indépendant, avis avant code FCI-78-br-releve-1 du 29/12/2026)

Choix : Un compte de banque de la société sans relevé lu sur l'exercice n'a aucune écriture tirée du grand livre du cabinet. Ses lignes du grand livre sont listées à part, « à prouver : relevé absent ». Son solde reste celui du FEC de l'exercice précédent, plus les seules écritures prouvées. Exceptions : 1. Un virement interne dont la réception est lue sur le relevé d'un compte suivi (sens inverse, au centime, au plus 5 jours) est passé, avec la date et la pièce de la ligne lue. 2. Un relevé du compte lu et jugé bon plus tard fait revenir l'écriture du jour : jambe de banque prouvée, contrepartie à prouver. Comptes touchés à effet net non nul : « en attente » des relevés manquants.

Source : PCG (règlement ANC n° 2014-03, version au 1er janvier 2025), sha256 89b2f8c3f507619c2b29da9e33f02f5c566586358d095fca3f302a569ffa923b, art. 1032-1 et 1032-2 (texte recopié dans fci/cause-3-journal-br-avis.md § 4)

Passage : Tout enregistrement comptable précise l'origine, le contenu et l'imputation de chaque donnée, ainsi que les références de la pièce justificative qui l'appuie. (art. 1032-1) Chaque écriture s'appuie sur une pièce justificative datée, établie sur papier ou sur un support assurant la fiabilité, la conservation et la restitution en clair de son contenu pendant les délais requis. (art. 1032-2)

Date du texte lu : 2025-01-01

Première année : 2025

Règles liées (avis M1) : dans fci-banques-512 et fci-virement-580, les phrases sur le compte de banque « repris du grand livre du cabinet » sont remplacées par les phrases écrites par l'expert dans le même avis ; le rapport de ces deux règles (docs/lots/LOT-FCI-78-choix-1-regle.md) ne recopie pas encore leur texte réécrit : elles sont dites « en attente » dans la fiche de fin du lot, jusqu'à un rapport de l'expert qui les recopie.

## Règles liées fci-banques-512 et fci-virement-580 : texte réécrit (MOYEN 1 de la relecture du code)

Recopié par l'auteur du lot pour garder la trace, sans changement. Ces deux règles restent « en attente » dans la fiche de fin du lot (`regles_en_attente`). Leurs champs `relecteur` et `rapport` dans config/decisions-compta.json désignent encore l'avis FCI-78-choix-1 et docs/lots/LOT-FCI-78-choix-1-regle.md, qui recopie l'ancien texte. Ils seront mis à jour dans un lot suivant, parce que ce fichier est du code. Aucune des deux règles n'est en ligne (absentes de config/decisions-compta.json sur origin/main) : il n'y a pas de changement de méthode à déclarer.

### Phrases écrites par l'expert-comptable (avis avant code FCI-78-br-releve-1 du 29/12/2026, M1, verdict « pro »)

M1 de l'avis, mot pour mot :

« Règles fci-banques-512 et fci-virement-580 (config/decisions-compta.json, verdict pro, lot FCI-78-choix-1) : leurs phrases sur le compte de banque « repris du grand livre du cabinet » sont remplacées par le renvoi à la règle nouvelle fci-banque-sans-releve. Empreintes et non_couvert de tests/regles-choix.json mis à jour. Si elles sont en ligne au lancement : changements_methode [{ id, raison, effet }] pour chacune dans la fiche de fin. »

Phrases de remplacement :
- dans fci-banques-512 : « Le compte de banque fermé en début d'exercice a aussi sa subdivision ; ses lignes suivent la règle fci-banque-sans-releve (aucune écriture sans relevé lu). »
- dans fci-virement-580 : « Virement depuis un compte de banque sans relevé lu : écriture passée seulement si la réception est lue sur le relevé d'un compte suivi, selon la règle fci-banque-sans-releve ; un 580 soldé à 0 ne la prouve pas seul. »

### fci-banques-512, texte actuel (config/decisions-compta.json au commit relu cc71a5cd8aa80fb964f3b430691c206cd236b790)

Choix : Un compte bancaire de la société = une subdivision distincte de 512 et un journal à lui : 512001 compte courant (BQ1), 512200 compte excédent (BQ2), 512300 compte espèces titres (BQ3), chacun écrit depuis ses relevés lus, son solde gardé à part et jamais compensé avec celui d'un autre compte. Le compte de banque fermé en début d'exercice a aussi sa subdivision ; ses lignes suivent la règle fci-banque-sans-releve (aucune écriture sans relevé lu). Titulaire imprimé sur le relevé (la société) non lu par programme ; solde créditeur d'un compte au 31/12 : présentation au passif sans compensation non jugée ici

Source : PCG (règlement ANC n° 2014-03, version consolidée au 1er janvier 2025, copie du recueil de l'ANC rangée dans OneDrive, sha256 89b2f8c3f507619c2b29da9e33f02f5c566586358d095fca3f302a569ffa923b, relue le 29/12/2026) art. 1215-51 (compte 512) ; avis d'expert du 29/12/2026 (lot FCI-78-choix-1)

Passage : Pour chaque compte bancaire dont elle est titulaire, l'entité utilise une subdivision distincte du compte 512 « Banques ». Aucune compensation ne peut être opérée entre les comptes à solde créditeur et les comptes à solde débiteur. (art. 1215-51)

Date du texte lu : 2025-01-01

Première année : 2025

### fci-virement-580, texte actuel (config/decisions-compta.json au commit relu cc71a5cd8aa80fb964f3b430691c206cd236b790)

Choix : Virement entre deux comptes bancaires suivis de la société : deux écritures, une par journal de banque, chacune contre 580000, les deux lignes appariées par le classement (deux comptes de la société, montants opposés au centime, au plus 5 jours d'écart) ; 580000 soldé au 31/12, sinon les lignes du 580 sont « à prouver » (virement interne non soldé au 31/12) et les contrôles faux, jamais soldées à la main. Virement rejeté puis annulé sur le même compte (même compte, montants opposés au centime, même objet imprimé, au plus 5 jours) : les deux lignes passent aussi par 580000 dans le seul journal de ce compte, qui se solde à 0 ; c'est un choix, permis par « notamment » : le texte vise des virements entre deux comptes ou des opérations enregistrées dans plusieurs journaux. Virement depuis un compte de banque sans relevé lu : écriture passée seulement si la réception est lue sur le relevé d'un compte suivi, selon la règle fci-banque-sans-releve ; un 580 soldé à 0 ne la prouve pas seul. Le 580 de l'appli est comparé au 580 du grand livre du cabinet : statut lu et recopié, sans montant

Source : PCG (règlement ANC n° 2014-03, version consolidée au 1er janvier 2025, copie du recueil de l'ANC rangée dans OneDrive, sha256 89b2f8c3f507619c2b29da9e33f02f5c566586358d095fca3f302a569ffa923b, relue le 29/12/2026) art. 1215-58 (comptes 58) ; avis d'expert du 29/12/2026 (lot FCI-78-choix-1)

Passage : Les comptes 58 « Virements internes » sont des comptes de passage utilisés pour la comptabilisation pratique d'opérations au terme desquelles ils sont soldés. Ces comptes sont notamment destinés à permettre la centralisation, sans risque de double emploi : • des virements de fonds d'un compte de caisse ou de banque à un autre compte de banque ou de caisse ; • et, plus généralement, de toute opération faisant l'objet d'un enregistrement dans plusieurs journaux auxiliaires. (art. 1215-58)

Date du texte lu : 2025-01-01

Première année : 2025
