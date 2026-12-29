Verdict : pro

# Avis d'expert-comptable, avant code, sur le lot FCI-78-choix-1 (règles et fiche de lancement)

Date : 29/12/2026. Relecteur : expert-comptable indépendant (avis FCI-78-choix-1 du 29/12/2026). Je n'ai écrit ni la fiche ni le code, et je ne relirai pas le code.
Lu : fci/brouillon-LOT-FCI-78-choix-1.json, fci/preparation-lot-78-choix-1.md, fci/preparation-etape-78.md, fci/L123-12-sources.md ; code de origin/claude/lot-fci-34-portefeuille-1 à 02297f24a0e4b4950ef8b25e3ca7a1668c880f6d (worktree temporaire, retiré) : CLAUDE.md, docs/lancements/MODELE.json, scripts/controle-lot.mjs (defautsRegles), config/decisions-compta.json (chelsy-societe-is, chelsy-banques-512, chelsy-virement-580, fci-titres-cloture-releve), tests/regles-choix.json (l. 1108-1110), tests/aide-pannes.js (refusPanne), tests/compta-lot51e.test.js, config/fci.json, config/journal-entites.json (bloc FCI), config/classement-entites.json (fci-annulation, fci-interne), compta/faits/banque-entite.js (familles 8 et 9), compta/faits/journal-entite.js (l. 139-141, 536, 630-650), compta/faits/journal.js (l. 175-185), compta/preuves/classement.js (VIREMENT_J = 5).

Le verdict « pro » vaut pour la fiche et pour les deux règles fci-banques-512 et fci-virement-580, **à condition que les corrections MOYEN ci-dessous soient faites dans la fiche avant son commit** (la fiche ne change plus ensuite). Il ne vaut PAS pour fci-societe-is, qui reste en attente.

## 1. Textes officiels : vérifiés mot pour mot

J'ai relu moi-même la copie OneDrive du recueil de l'ANC (« 2025 - ANC - Plan comptable général - Règlement 2014-03 (version au 1er janvier 2025).txt »), téléchargée ce jour : 566 920 octets, sha256 89b2f8c3f507619c2b29da9e33f02f5c566586358d095fca3f302a569ffa923b, la même empreinte que l'auteur.
- Art. 1215-51 (repère « Page 168 sur 178 ») : identique mot pour mot.
- Art. 1215-58 : identique, avec ses deux puces.
- Art. 1214-44 (compte 444) et art. 1221-69 (compte 695) : identiques.
- Art. 1021-3 : identique.
- Art. 112-1 : identique, sauf l'apostrophe : la source porte « l’annexe », avec une apostrophe typographique, et « de l'exercice » avec une apostrophe droite. Recopier les caractères exacts (FAIBLE 1).
- CGI art. 8, 206, 239 et C. com. art. L123-12 : non lus. Je confirme que rien ne doit en être écrit de mémoire.

Ce que fait le code (lu) :
- 512 : `comptes` du bloc FCI donne 512001, 512200 et 512300, avec trois journaux BQ1, BQ2 et BQ3, et `arretes: true`. Le 4e compte 512002 (journal BR) est repris du grand livre du cabinet par `banque_cabinet`.
- 580 : contreparties `fci-interne` → 580000 et `fci-annulation` → 580000.
  - Appariement famille 8 : deux comptes de l'entité, montants opposés au centime, ≤ 5 jours. Ligne trouvée : « reliee » ; sinon « a-prouver ».
  - Appariement famille 9 : même compte, montants opposés, même objet imprimé, ≤ 5 jours. Ligne trouvée : « annulee », écrite contre 580 (journal-entite.js:141) ; sinon « a-prouver », toujours contre 580.
  - journal-entite.js:536 marque les lignes du 580 « virement interne non soldé au 31/12 » seulement si `comparaison` vaut « a-comparer ». C'est le cas pour FCI aujourd'hui.
- Le choix décrit donc bien le code, à deux réserves près : le cas BR (MOYEN 2) et la dépendance à `comparaison` (FAIBLE 3).

**Annulation d'un virement rejeté par le 580 : acceptable, comme CHOIX.** Le texte dit « notamment » : sa liste n'est pas fermée. L'usage d'un compte de passage soldé à 0 pour un aller-retour sur un même compte respecte l'objet du compte 58 : « sans risque de double emploi », et soldé au terme de l'opération. Le choix doit le dire comme un choix et recopier les DEUX puces du texte. Le passage de chelsy-virement-580 coupe la 2e puce : ne pas le recopier tel quel.

## 2. IS : l'auteur a raison

config/fci.json (l. 350-354) dit : SARL à associé unique, personne physique, seul gérant. À ma connaissance professionnelle, une telle société relève de l'impôt sur le revenu de l'associé, sauf option pour l'IS. Les textes sont CGI art. 8 (alinéa sur l'associé unique d'une SARL), 206-3 et 239 ; le délai d'option est en CGI ann. III art. 46 terdecies A. Cette connaissance n'est PAS une source lue : les textes sont à recopier. La phrase de la demande « IS de plein droit, CGI art. 206-1 ; pas d'option à prouver » est fausse sur le fond. Le choix reste écrit, non actif, dans `regles_en_attente`. Il n'a pas de ligne « Choix … : pro » dans ce rapport. Le garder dans le lot est utile : il empêche un lot futur d'écrire « IS de plein droit ».

Pour l'activer (lot suivant), il faut deux choses.

**(a) Les textes, recopiés mot pour mot d'une source officielle lue :**
- CGI art. 8 (alinéa de l'associé unique), 206-3 et 239 ;
- CGI ann. III art. 46 terdecies A (forme et délai de l'option) ;
- le BOI du champ de l'IS qui traite de l'option des sociétés de personnes et des EURL : ouvrir d'abord la série BOI-IS-CHAMP-10-30, déjà lue pour Chelsy. Le numéro exact est à confirmer en le lisant.

Légifrance et BOFiP sont refusés par le réseau des sessions cloud : passer par le robot du PC (après la fouille, `node pc/fouille.mjs`) ou par une copie PDF rangée dans OneDrive.

**(b) La pièce d'option, lue avec sa date.** Par ordre de force :
1. la clause d'option pour l'IS des statuts ;
2. la case « option IS » cochée du formulaire de création (M0 ou dossier du guichet unique) ;
3. la lettre d'option au service des impôts des entreprises et son accusé de réception.

Où chercher :
- le dossier juridique de la société dans OneDrive (statuts, création, courriers au SIE) ;
- les mails du cabinet comptable (création, lettre de mission) ;
- `chercher_document` avec « option impôt sur les sociétés », « statuts », « M0 », « 239 » ;
- puis, après la fouille, l'espace professionnel impots.gouv, page du dossier fiscal qui montre le régime d'imposition des bénéfices.

À défaut des trois pièces, cette page, lue et datée, me suffit pour activer le choix, avec la limite écrite « régime appliqué par l'administration ; pièce d'option elle-même non lue ».

**Ce que la base montre ne prouve pas l'option.** Paiements d'IS ou d'acomptes en banque, liasse 2065 déposée, décision de l'associé unique de l'exercice qui parle d'IS (date lue en base, non recopiée) : ce sont des indices, jamais une preuve. Texte à écrire tel quel dans le choix et dans le statut :

> « Soumise à l'IS : à prouver : option non lue (CGI art. 239). Indices lus, qui ne prouvent pas l'option : <liste : paiement d'impôt sur les sociétés en banque, liasse 2065 déposée, décision de l'associé unique qui mentionne l'IS>. Pièce qui lève : clause d'option des statuts, case d'option du formulaire de création, ou lettre d'option et son accusé de réception. »

Pour 78a, la cause 1 (« choix (a) propre ») peut être levée par 512 et 580 seuls : l'IS relève de 78b. En revanche, fci-societe-is devra être « pro » avant 78b.

## 3. Titres : PCG au lieu de L123-12

Le PCG art. 1021-3 suffit comme texte officiel de l'obligation d'inventaire, avec le PCG art. 112-1 pour le lien entre comptes annuels et inventaire. C'est un règlement de l'ANC homologué, qui porte la même obligation de contrôle annuel des données d'inventaire, ligne par ligne, avec quantité et valeur. Les art. 222-1, 221-6 et 221-2 ne suffisent PAS seuls : ils parlent d'évaluation et de méthode de sortie, pas de l'existence des titres à la clôture.

Le renvoi au lot suivant est juste et bien motivé : la garde est dans journal-entite.js, fichier PRIS. Pour que ce soit « bien écrit », il manque trois précisions (MOYEN 4) :
1. Ce lot ne touche PAS l'entrée fci-titres-cloture-releve de config/decisions-compta.json : ni son texte, ni passage_l123_12, ni verdict. Sinon controle-lot la compte comme « touchée ».
2. La règle du lot suivant est écrite hors du code, dans le PLAN (section Avancement) ou dans fci/, pas dans le choix.
3. Le lot suivant change la source et le passage de fci-titres-cloture-releve, et la garde (nouveau champ du texte d'inventaire, PCG 1021-3 accepté, verdict « pro » exigé). Il demande un nouvel avis d'expert sur la règle entière.

## 4. Cas, pièges, pannes, preuve de fin, dépôt public, fusion

Rien de GRAVE.

### MOYEN 1 : fusion

« Ajout en fin de liste, fusion » sous-estime le conflit. `git merge-tree` entre la base 02297f24 et origin/claude/dette-reglee-1 donne déjà **19 conflits**, dont tests/regles-choix.json et config/journal-entites.json. Aucune des deux branches n'est sur main. dette-reglee-1 ajoute aussi en fin de tests/regles-choix.json (vers la l. 1110).

Texte de remplacement pour la fin de `controles.fichiers_libres.preuve` :

> « Autres fils vus par git le 29/12 sur les mêmes fichiers : lot-fci-34-portefeuille-1 (base) et dette-reglee-1 (decisions-compta.json, regles-choix.json, compta-lot51e.test.js). La base et dette-reglee-1 se contredisent déjà sur 19 fichiers (git merge-tree, dont regles-choix.json et journal-entites.json) : ce conflit n'est pas réglé dans ce lot. Les trois choix sont insérés juste après fci-prevoyance-gerant, et les trois lignes juste après la dernière ligne FCI de regles-choix.json, pas en fin de liste. Ce lot reçoit main par fusion (jamais rebase) une fois portefeuille-1 et dette-reglee-1 en ligne ; tout conflit réglé à la main élargit cette fiche (même nom, même base, nouveau relu) et sa résolution est relue. »

### MOYEN 2 : cas réel manquant (virement de clôture du compte fermé vers un compte suivi)

Le libellé « Virement Fci … clôture du compte » est dans la règle fci-interne. La jambe côté compte fermé vient du journal BR, repris du cabinet, et son 580 entre dans le solde. De plus, `od.a_prouver` du bloc FCI met déjà 580000 « à prouver » via « journal du compte bancaire non suivi ». Le 580 « soldé à 0 » ne prouve donc pas cette jambe, et la cause 2 n'est levée que pour la règle écrite. Le statut du 580 reste « à prouver » tant que la cause 3 dure.

Cas à ajouter dans `cas_reels` :

```json
{
  "cas": "Virement de clôture du compte de banque fermé (journal BR, repris du grand livre du cabinet) vers un compte suivi : la jambe d'arrivée est lue sur un relevé, la jambe de départ ne l'est pas.",
  "attendu": "Les deux jambes passent par 580000, qui peut être soldé à 0 ; la jambe BR reste « à prouver » (cause 3) et le statut du 580 reste « à prouver » (journal du compte bancaire non suivi) ; le choix fci-virement-580 la nomme hors de son champ ; aucune ligne ne devient prouvée par ce lot.",
  "piege": true
}
```

Phrase à ajouter à `preuve_de_fin` (e) :

> « la ligne 580 peut rester « à prouver » à cause de la jambe reprise du compte fermé : la cause 2 est levée pour la règle écrite et la comparaison lue, pas pour le statut du 580. »

### MOYEN 3 : panne mal posée

La panne prévue `"virement_interne": "580000"` → `"471000"` apparaît 3 fois dans config/journal-entites.json. refusPanne la refuse (« morceau vu 3 fois »). Remplacement : `{"fichier":"config/journal-entites.json","de":"\"fci-interne\": \"580000\"","par":"\"fci-interne\": \"471000\""}` (vu 1 fois).

Pour l'annulation, ajouter un essai dont la panne est `"fci-annulation": "580000"` → `"fci-annulation": "471000"` (vu 1 fois). Les deux autres pannes sont uniques : `"fci-ca-excedent": "512200"` et `"fci-impots": "471000"`.

À écrire dans `existant` ou `risques` :

> « Pannes vérifiées uniques avant le code : fci-interne, fci-annulation, fci-ca-excedent, fci-impots (chacune vue 1 fois) ; "virement_interne": "580000" refusée (vue 3 fois). »

### MOYEN 4 : titres (voir § 3)

Ajouter dans `controles.risques.preuve` :

> « Ce lot ne modifie pas l'entrée fci-titres-cloture-releve de config/decisions-compta.json (ni texte, ni passage_l123_12, ni verdict) ; la règle du lot suivant (garde de journal-entite.js : texte d'inventaire PCG art. 1021-3 et 112-1 accepté dans un champ à lui, verdict « pro » exigé, nouvel avis d'expert sur la règle entière) est écrite dans docs/PLAN-RECONSTRUCTION.md (Avancement) ou fci/, jamais dans le choix. »

### MOYEN 5 : point IS de la demande

La demande recopie « IS de plein droit … pas d'option à prouver ». La fin devra mettre ce morceau du point 1 à `fait: false`, avec la raison :

> « avis de l'expert-comptable (29/12) : SARL à associé unique personne physique : impôt sur le revenu sauf option (CGI art. 8, 206-3, 239 à recopier) ; choix écrit en attente, non actif ».

Préparer ce texte dès la fiche, dans `preuve_de_fin` (a).

### FAIBLE

1. Art. 112-1 : recopier « l’annexe » avec l’apostrophe typographique de la source.
2. Dépôt public : dans `source`, ne pas écrire le chemin OneDrive (il contient un nom de société). Écrire « copie du recueil de l'ANC rangée dans OneDrive, sha256 89b2f8c3… ». Aucun montant dans la fin : déjà prévu.
3. Le marquage « virement interne non soldé » dépend de `comparaison: "a-comparer"`. Le test doit lire le réglage FCI réel et vérifier cette valeur. Sinon, mettre dans `non_couvert` : « marquage du 580 non soldé lié au réglage comparaison « a-comparer » (action 33 le changera) ».
4. Solde créditeur d'un 512 au 31/12 (découvert) : présentation au passif sans compensation, non jugée ici (liasse, fichier PRIS). À mettre dans le `non_couvert` de fci-banques-512.
5. Le titulaire imprimé du relevé n'est pas lu par programme : à mettre dans `non_couvert` (comme Chelsy).
6. scripts/tableau-pro.mjs (critère 15) comptera fci-societe-is « sans verdict », en plus de fci-titres-cloture-releve. Ce n'est qu'un affichage : le dire dans la fin.

Pannes de la fiche (réponse illisible, service saturé, donnée absente) : justes. Preuve de fin (a) à (f) : juste, avec les ajouts MOYEN 2 et 5. Les cas réels et les pièges couvrent le virement à cheval, l'annulation, le compte fermé, le prélèvement DGFIP, la forme de la société, L123-12 et la ligne de tableau absente ou périmée ; le seul qui manque est celui du MOYEN 2.

## 5. Texte du champ `avis_avant_code` (format de docs/lancements/MODELE.json)

```json
"avis_avant_code": {
  "relecteur": "expert-comptable indépendant (avis FCI-78-choix-1 du 29/12/2026)",
  "verdict": "pro",
  "avis": "Avis avant code (fci/LOT-FCI-78-choix-1-avis.md, 29/12/2026) : textes PCG 1215-51, 1215-58, 1214-44, 1221-69, 1021-3 et 112-1 relus dans la même copie ANC (sha256 89b2f8c3…a923b), conformes (112-1 : apostrophe typographique à garder). fci-banques-512 et fci-virement-580 : pro ; l'annulation d'un virement rejeté par 580 dans un seul journal est un choix permis par « notamment », à écrire comme tel avec les deux puces du texte. fci-societe-is : la demande se trompe, une SARL à associé unique personne physique relève de l'IR sauf option (CGI 8, 206-3, 239 à recopier) ; choix gardé en attente, jamais actif ; paiements d'IS, 2065 déposée ou PV : indices, pas preuve de l'option. Titres : PCG 1021-3 et 112-1 suffisent au lieu de L123-12, mais c'est un changement de garde dans un fichier PRIS : lot suivant, nouvel avis ; ce lot ne touche pas fci-titres-cloture-releve. Ajouts faits à la fiche : cas du virement de clôture du compte fermé (jambe BR à prouver, statut du 580 à prouver), panne fci-interne au lieu de virement_interne (vue 3 fois), 19 conflits déjà présents entre la base et dette-reglee-1 (insertion après fci-prevoyance-gerant, fusion par main, résolution relue), point IS de la demande à fait: false avec sa raison. Pannes : justes."
}
```

## 6. Règles : texte à porter dans config/decisions-compta.json et lignes d'avis attendues par controle-lot

Le format exact vient de scripts/controle-lot.mjs:229. Le rapport commence par « Verdict : pro ». Il contient une ligne qui commence par `Choix <id> : pro (expert-comptable, <relecteur>)`, où `<relecteur>` est la valeur exacte du champ `relecteur` du choix. Il contient aussi le texte exact du `choix`, de la `source`, du `passage` et « Première année : AAAA ».

Pour que ce rapport serve, il faut deux conditions :
1. Le recopier tel quel en `docs/lots/LOT-FCI-78-choix-1-regle.md`, et l'indiquer dans le champ `rapport` de chaque choix.
2. Reprendre dans la config les champs ci-dessous AU CARACTÈRE PRÈS.

Tout mot changé demande un nouvel avis.

Champs communs aux deux règles :
- `date_texte` : 2025-01-01 ;
- `premiere_annee` : 2025 ;
- `verdict` : pro ;
- `relecteur` : expert-comptable indépendant (avis FCI-78-choix-1 du 29/12/2026) ;
- `rapport` : docs/lots/LOT-FCI-78-choix-1-regle.md ;
- `auteur` : l'auteur du lot, qui ne doit être ni moi ni le relecteur du code.

### fci-banques-512

Choix fci-banques-512 : pro (expert-comptable, expert-comptable indépendant (avis FCI-78-choix-1 du 29/12/2026))

- choix : Un compte bancaire de la société = une subdivision distincte de 512 et un journal à lui : 512001 compte courant (BQ1), 512200 compte excédent (BQ2), 512300 compte espèces titres (BQ3), chacun écrit depuis ses relevés lus, son solde gardé à part et jamais compensé avec celui d'un autre compte. Le compte de banque fermé en début d'exercice (512002, journal BR) a aussi sa subdivision, mais ses mouvements repris du grand livre du cabinet ne sont pas couverts par ce choix : ils restent « à prouver » tant que ses relevés ne sont pas lus. Titulaire imprimé sur le relevé (la société) non lu par programme ; solde créditeur d'un compte au 31/12 : présentation au passif sans compensation non jugée ici
- source : PCG (règlement ANC n° 2014-03, version consolidée au 1er janvier 2025, copie du recueil de l'ANC rangée dans OneDrive, sha256 89b2f8c3f507619c2b29da9e33f02f5c566586358d095fca3f302a569ffa923b, relue le 29/12/2026) art. 1215-51 (compte 512) ; avis d'expert du 29/12/2026 (lot FCI-78-choix-1)
- passage : Pour chaque compte bancaire dont elle est titulaire, l'entité utilise une subdivision distincte du compte 512 « Banques ». Aucune compensation ne peut être opérée entre les comptes à solde créditeur et les comptes à solde débiteur. (art. 1215-51)
- Première année : 2025

### fci-virement-580

Choix fci-virement-580 : pro (expert-comptable, expert-comptable indépendant (avis FCI-78-choix-1 du 29/12/2026))

- choix : Virement entre deux comptes bancaires suivis de la société : deux écritures, une par journal de banque, chacune contre 580000, les deux lignes appariées par le classement (deux comptes de la société, montants opposés au centime, au plus 5 jours d'écart) ; 580000 soldé au 31/12, sinon les lignes du 580 sont « à prouver » (virement interne non soldé au 31/12) et les contrôles faux, jamais soldées à la main. Virement rejeté puis annulé sur le même compte (même compte, montants opposés au centime, même objet imprimé, au plus 5 jours) : les deux lignes passent aussi par 580000 dans le seul journal de ce compte, qui se solde à 0 ; c'est un choix, permis par « notamment » : le texte vise des virements entre deux comptes ou des opérations enregistrées dans plusieurs journaux. Jambe du 580 venue du compte de banque fermé repris du grand livre du cabinet : hors de ce choix, « à prouver » ; un 580 soldé à 0 ne la prouve pas. Le 580 de l'appli est comparé au 580 du grand livre du cabinet : statut lu et recopié, sans montant
- source : PCG (règlement ANC n° 2014-03, version consolidée au 1er janvier 2025, copie du recueil de l'ANC rangée dans OneDrive, sha256 89b2f8c3f507619c2b29da9e33f02f5c566586358d095fca3f302a569ffa923b, relue le 29/12/2026) art. 1215-58 (comptes 58) ; avis d'expert du 29/12/2026 (lot FCI-78-choix-1)
- passage : Les comptes 58 « Virements internes » sont des comptes de passage utilisés pour la comptabilisation pratique d'opérations au terme desquelles ils sont soldés. Ces comptes sont notamment destinés à permettre la centralisation, sans risque de double emploi : • des virements de fonds d'un compte de caisse ou de banque à un autre compte de banque ou de caisse ; • et, plus généralement, de toute opération faisant l'objet d'un enregistrement dans plusieurs journaux auxiliaires. (art. 1215-58)
- Première année : 2025

### fci-societe-is : PAS d'avis « pro »

Ce choix est en attente. Il n'est pas dans `regles_comptables` mais dans `regles_en_attente`, avec :

> raison : « CGI art. 8, 206-3, 239 et ann. III art. 46 terdecies A non recopiés ; option pour l'IS non lue (SARL à associé unique personne physique : impôt sur le revenu sauf option) »

Texte de choix que j'accepte d'écrire en attente :

> « Impôt sur les sociétés de la société : à prouver. SARL à associé unique personne physique : sans option, ses bénéfices relèvent de l'impôt sur le revenu de l'associé (CGI art. 8 et 206-3, à recopier) ; l'impôt sur les sociétés vient d'une option (CGI art. 239, à recopier). Le fait « soumise à l'IS » reste « à prouver : option non lue » tant que la clause d'option des statuts, la case d'option du formulaire de création ou la lettre d'option et son accusé de réception ne sont pas lus avec leur date. Paiements d'impôt sur les sociétés en banque, liasse 2065 déposée ou décision de l'associé unique qui mentionne l'IS : indices, jamais preuve de l'option. Option prouvée : charge au 695, dette ou créance au 444, acomptes et solde lus sur les relevés et la banque ; aucune écriture 695 ou 444 avant cela. »

Source PCG art. 1214-44 et 1221-69, passages relus conformes. `verdict`, `relecteur` et `rapport` restent vides tant que les textes et la pièce ne sont pas lus.

Une ligne « Choix fci-societe-is : pro … » n'est écrite que dans un nouvel avis.
