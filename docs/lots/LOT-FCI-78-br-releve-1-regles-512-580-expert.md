Verdict : pro

> **Note pour l'auteur du lot (à lire avant de copier).**
> 1. Ce fichier doit être recopié tel quel, octet pour octet, dans le dépôt sous **`docs/lots/LOT-FCI-78-br-releve-1-regles-512-580-expert.md`**. Le nom passe le filtre de controle-lot (`^docs/lots/LOT-[A-Za-z0-9-]+\.md$`). La 1re ligne doit rester exactement « Verdict : pro ». Ne rien écrire au-dessus.
> 2. Dans `config/decisions-compta.json`, pour **fci-banques-512** et pour **fci-virement-580** :
>    - champ **`rapport`** = `docs/lots/LOT-FCI-78-br-releve-1-regles-512-580-expert.md` ;
>    - champ **`relecteur`** = `expert-comptable indépendant, avis règles 512 et 580 du lot FCI-78-br-releve-1 du 29/12/2026` (au caractère près : controle-lot cherche la ligne « Choix <id> : pro (expert-comptable, <relecteur>) » avec cette valeur exacte).
>    - Ne changer ni `choix`, ni `source`, ni `passage`, ni `premiere_annee` : ils sont recopiés ci-dessous tels qu'au commit abe17b0bfba92dc155948c2ed0829e1bdc14c022. Un seul caractère changé = avis à refaire.
> 3. Ces deux règles passent alors de `regles_en_attente` à `regles_comptables` dans une fiche de lot (le changement de config est du code : il lui faut sa fiche, selon la règle 15a de CLAUDE.md). Les deux règles ne sont pas en ligne (absentes de config/decisions-compta.json sur origin/main) : il n'y a pas de `changements_methode` à déclarer.
> 4. Le relecteur nommé au point 2 n'est ni l'auteur du lot, ni le relecteur du code (fiche docs/lots/LOT-FCI-78-br-releve-1.json), ni l'auteur de l'avis FCI-78-choix-1, ni l'auteur de l'avis avant code FCI-78-br-releve-1.

# Avis d'expert-comptable sur les règles fci-banques-512 et fci-virement-580 réécrites par le lot FCI-78-br-releve-1

Date : 29/12/2026. Relecteur : expert-comptable indépendant, avis règles 512 et 580 du lot FCI-78-br-releve-1 du 29/12/2026. Je n'ai écrit ni le lot, ni sa fiche, ni son code, ni l'avis avant code, ni la relecture du code.

Lu, en lecture seule, dans un worktree temporaire de origin/claude/lot-fci-78-br-releve-1 à abe17b0bfba92dc155948c2ed0829e1bdc14c022 (retiré à la fin) : config/decisions-compta.json (fci-banques-512, fci-virement-580, fci-banque-sans-releve ; diff de ces entrées depuis la base du lot), docs/lots/LOT-FCI-78-choix-1-regle.md, docs/lots/LOT-FCI-78-br-releve-1-regle.md, docs/lots/LOT-FCI-78-br-releve-1.json, scripts/controle-lot.mjs (defautsRegles). Dans fci/ : LOT-FCI-78-br-releve-1-avis-avant-code.md (M1), preparation-lot-78-choix-1.md (copie mot pour mot des art. 1215-51 et 1215-58 tirée du recueil de l'ANC, sha256 89b2f8c3f507619c2b29da9e33f02f5c566586358d095fca3f302a569ffa923b). Je n'ai pas rouvert moi-même le fichier ANC entier : ma comparaison porte sur la copie de la préparation, déjà vérifiée mot pour mot par l'avis FCI-78-choix-1.

## 1. Texte officiel : recopié mot pour mot

- Comparaison faite par programme, caractère par caractère, entre le champ `passage` et la citation de preparation-lot-78-choix-1.md (lignes rejointes par un espace, guillemets de citation retirés, suffixe « (art. …) » ajouté) : **identique** pour les deux règles.
- 1215-51 : apostrophes droites, guillemets « » comme dans la source.
- 1215-58 : les **deux puces** « • » sont recopiées. La 2e puce n'est pas coupée, comme le demandait l'avis FCI-78-choix-1.
- Les articles sont les bons : 1215-51 pour le compte 512, 1215-58 pour les comptes 58. La source cite la version consolidée au 1er janvier 2025 et l'empreinte du fichier. `date_texte` 2025-01-01 est cohérente.
- Le lot ne change ni `source`, ni `passage`, ni `premiere_annee` : seul `choix` change.

## 2. Le choix réécrit : juste

Changements lus dans le diff : dans chaque `choix`, une phrase de l'ancien texte est remplacée par la phrase écrite par l'expert en M1 de l'avis avant code. La phrase est recopiée **au caractère près**.

**fci-banques-512 : pro.**
- Une subdivision de 512 par compte, avec son journal, sans compensation : c'est le texte de 1215-51.
- Le compte fermé garde sa subdivision : c'est juste. 1215-51 dit « pour chaque compte bancaire dont elle est titulaire », même un compte clos en cours d'exercice.
- Le renvoi à fci-banque-sans-releve est cohérent avec PCG art. 1032-1 et 1032-2 : chaque écriture doit s'appuyer sur une pièce justificative datée.
- Ne pas reprendre en écriture « prouvée » les lignes d'un grand livre tiers sans relevé lu est un choix prudent et défendable. Ce n'est pas une règle d'évaluation : le solde du compte n'est pas présenté comme définitif, il est dit « en attente ».

**fci-virement-580 : pro.**
- La phrase nouvelle borne bien le cas : une jambe venue d'un compte sans relevé lu n'est passée que si la réception est lue sur le relevé d'un compte suivi.
- La pièce datée qui appuie l'écriture est alors la ligne du relevé lu (art. 1032-1 et 1032-2).
- « Un 580 soldé à 0 ne la prouve pas seul » est juste : un compte de passage soldé prouve l'équilibre, pas l'existence du mouvement.
- Le reste du choix (deux journaux, appariement, 580 soldé au 31/12 sinon « à prouver », annulation d'un virement rejeté dans un seul journal comme choix permis par « notamment ») est inchangé et déjà jugé pro.

### FAIBLE (ne bloquent pas, pour un lot futur)

1. **Parenthèse de fci-banques-512 trop courte.** « (aucune écriture sans relevé lu) » est trop court. fci-banque-sans-releve admet une écriture prouvée par le relevé de l'autre compte. La règle renvoyée fait foi ; la parenthèse est lisible comme « aucun relevé lu de ce compte ».
2. **Numéros du compte fermé retirés.** L'ancien texte nommait 512002 et le journal BR ; le nouveau ne nomme plus ni le numéro ni le journal du compte fermé. Pas faux, mais moins traçable.
3. **Virement à cheval sur le 31/12, compte fermé vers compte suivi.** La jambe du compte fermé prend la date de la ligne lue à l'arrivée (règle fci-banque-sans-releve, exception 1). Si le départ est en N et l'arrivée en N+1, la jambe passe en N+1. Ce cas de coupure n'est pas jugé ici : sans relevé du compte fermé, la date de départ n'est pas lue.
4. **Virement d'un compte suivi vers le compte fermé.** Ce sens n'est pas visé par la phrase nouvelle. Il reste couvert par la 1re phrase du choix : la jambe d'arrivée n'est pas passée, donc le 580 n'est pas soldé et ses lignes sont « à prouver ». C'est cohérent ; à dire en clair un jour.
5. **Nom de l'avis dans la source.** `source` cite toujours « avis d'expert du 29/12/2026 (lot FCI-78-choix-1) ». Le choix actuel tient aussi au présent avis. C'est une trace historique, pas une erreur ; à compléter si `source` change un jour, ce qui demandera un nouvel avis.

## 3. Lignes d'avis et texte actuel recopié (format de scripts/controle-lot.mjs)

### fci-banques-512

Choix fci-banques-512 : pro (expert-comptable, expert-comptable indépendant, avis règles 512 et 580 du lot FCI-78-br-releve-1 du 29/12/2026)

Choix : Un compte bancaire de la société = une subdivision distincte de 512 et un journal à lui : 512001 compte courant (BQ1), 512200 compte excédent (BQ2), 512300 compte espèces titres (BQ3), chacun écrit depuis ses relevés lus, son solde gardé à part et jamais compensé avec celui d'un autre compte. Le compte de banque fermé en début d'exercice a aussi sa subdivision ; ses lignes suivent la règle fci-banque-sans-releve (aucune écriture sans relevé lu). Titulaire imprimé sur le relevé (la société) non lu par programme ; solde créditeur d'un compte au 31/12 : présentation au passif sans compensation non jugée ici

Source : PCG (règlement ANC n° 2014-03, version consolidée au 1er janvier 2025, copie du recueil de l'ANC rangée dans OneDrive, sha256 89b2f8c3f507619c2b29da9e33f02f5c566586358d095fca3f302a569ffa923b, relue le 29/12/2026) art. 1215-51 (compte 512) ; avis d'expert du 29/12/2026 (lot FCI-78-choix-1)

Passage : Pour chaque compte bancaire dont elle est titulaire, l'entité utilise une subdivision distincte du compte 512 « Banques ». Aucune compensation ne peut être opérée entre les comptes à solde créditeur et les comptes à solde débiteur. (art. 1215-51)

Date du texte lu : 2025-01-01

Première année : 2025

### fci-virement-580

Choix fci-virement-580 : pro (expert-comptable, expert-comptable indépendant, avis règles 512 et 580 du lot FCI-78-br-releve-1 du 29/12/2026)

Choix : Virement entre deux comptes bancaires suivis de la société : deux écritures, une par journal de banque, chacune contre 580000, les deux lignes appariées par le classement (deux comptes de la société, montants opposés au centime, au plus 5 jours d'écart) ; 580000 soldé au 31/12, sinon les lignes du 580 sont « à prouver » (virement interne non soldé au 31/12) et les contrôles faux, jamais soldées à la main. Virement rejeté puis annulé sur le même compte (même compte, montants opposés au centime, même objet imprimé, au plus 5 jours) : les deux lignes passent aussi par 580000 dans le seul journal de ce compte, qui se solde à 0 ; c'est un choix, permis par « notamment » : le texte vise des virements entre deux comptes ou des opérations enregistrées dans plusieurs journaux. Virement depuis un compte de banque sans relevé lu : écriture passée seulement si la réception est lue sur le relevé d'un compte suivi, selon la règle fci-banque-sans-releve ; un 580 soldé à 0 ne la prouve pas seul. Le 580 de l'appli est comparé au 580 du grand livre du cabinet : statut lu et recopié, sans montant

Source : PCG (règlement ANC n° 2014-03, version consolidée au 1er janvier 2025, copie du recueil de l'ANC rangée dans OneDrive, sha256 89b2f8c3f507619c2b29da9e33f02f5c566586358d095fca3f302a569ffa923b, relue le 29/12/2026) art. 1215-58 (comptes 58) ; avis d'expert du 29/12/2026 (lot FCI-78-choix-1)

Passage : Les comptes 58 « Virements internes » sont des comptes de passage utilisés pour la comptabilisation pratique d'opérations au terme desquelles ils sont soldés. Ces comptes sont notamment destinés à permettre la centralisation, sans risque de double emploi : • des virements de fonds d'un compte de caisse ou de banque à un autre compte de banque ou de caisse ; • et, plus généralement, de toute opération faisant l'objet d'un enregistrement dans plusieurs journaux auxiliaires. (art. 1215-58)

Date du texte lu : 2025-01-01

Première année : 2025

Cet avis ne vaut que pour ce texte. Tout mot changé dans `choix`, `source`, `passage` ou `premiere_annee` demande un nouvel avis.
