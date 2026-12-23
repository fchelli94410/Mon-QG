# Configuration de Mon QG (04/12/2026)

Décision de Franck du 04/12 : l'outil marche avec n'importe quel bien et n'importe quels chiffres, **sans toucher au code**.
Pas de comptes utilisateurs ni de multi-clients. Les vrais biens, chiffres et documents de Franck sont la **première configuration** :
tout a été migré tel quel, avec les mêmes résultats avant et après (preuve : `tests/config.test.js`, instantané
`tests/donnees/reference-avant-config.json.enc`, chiffré).

## Fichiers

| Fichier | Contenu | Lu par |
|---|---|---|
| `config/lmnp.json` | chemins OneDrive, motifs partagés, les biens (id, nom, nom court, type, mots qui le reconnaissent, entité, couleur, dossiers, documents attendus), hors LMNP, introuvables, provisions de départ, comptes pointés, collecte des mails, boîte de rangement, robots (sites, contrats AXA, OHM, liste affichée à l’écran, `passageMensuel` : robots passés chaque mois le jour donné, COL13) ; sur un document : `marge` (jours entre sa date habituelle et sa limite, 7 par défaut, lue par cases() et l'agenda) et `limiteAnSuivant` (papier annuel dû en janvier N + 1 : limite au mois « limite » de N + 1, fichier d'export annuel daté jusqu'à ce mois rangé en N : export, historique des transactions, régularisation, décompte annuel ; échéancier, versement, facture restent dans leur année), documents de travail jamais demandés, `fecComptes` (rattachement des comptes du FEC de Fideliance : produits → bien, charges → ligne de liasse, pour dire d'où vient un écart) | `api/_lmnp.js`, `api/_fec.js`, `api/_lmnp_mails.js`, `api/_boite.js`, `api/_lmnp_coffre.js`, `robots/sites.mjs`, `robots/ohm.mjs`, `api/_agenda_collecte.js`, écrans par l'API |
| `config/gestion.json` | chemins, motifs et sociétés (participations, FCI, Chelsy Invest, perso) avec leurs documents attendus | `api/_gestion.js` |
| `config/commun.json` | base commune (chiffres partagés entre outils), contrôles entre registre et base, **écarts expliqués** | `api/_commun.js` |
| `config/fci.json`, `config/chelsy.json` | bilan 2025 lu dans les documents, hypothèses de l'estimation 2026 | `api/_fci.js`, `api/_chelsy.js` |
| `config/perso.json` | déclaration et avis 2025, revenus connus 2026, 2044 par immeuble (`d2044` : lignes 211 à 250, déficits d'avant, cases déclarées pour contrôle), DRI (`dri`) et comptes à l'étranger déclarés (`d3916`) par année, cases déposées (`cases2042`, et `expliquees` : cause écrite d'une case disparue) | `api/_perso.js` |
| `config/liasse_is.json` | passage des comptes aux cases 2033-A, B, C, D (règles lues de haut en bas, la première gagne) ; blocs « liasse » (balance, corrections fiscales par année) et « societe » (2033-F, 2033-G) dans `config/fci.json` et `config/chelsy.json` | `api/_liasse_is.js` |
| `config/fiscalite.json` | barème de l'impôt sur le revenu, impôt sur les sociétés, déduction 10 %, prélèvements sociaux ; chaque valeur avec sa source | `api/_perso.js`, `api/_chelsy.js`, `api/_lmnp.js` |
| `config/pointage.json` | règles du pointage bancaire (sans facture, fournisseurs, enseignes, villes, comptes mixtes…) | `robots/pointage.mjs` |
| `config/fermeture.json` | fermeture seule des attentes : seuils, mots vides, synonymes, accusés, promesses, texte cité, domaines grand public | `api/_fermeture.js` |

`api/_config.js` lit ces fichiers, les **vérifie** (bien sans id, bien en double, document sans fréquence, expression illisible…) et les compile.
Une configuration fausse **arrête le chargement** avec un message clair : jamais un écran faux en silence.

## Format

- `{ "re": "source", "f": "i" }` : expression régulière (`f` vaut `i` par défaut).
- `"@NOM"` : motif partagé, défini une fois dans `motifs` du même fichier.
- `{ "unDe": [ re, re ] }` : vrai si l'une des expressions reconnaît le texte.
- `"{LMNP}/…"`, `"{COMPTA}/…"` : chemin OneDrive tiré du bloc `chemins`.
- `{an}`, `{an+1}`, `{an-1}`, `{aa}` dans une chaîne : chemin qui dépend de l'année.
- JSON n'a pas « infini » : la dernière tranche du barème est écrite `null`.
- Montants : en euros dans les fichiers de chiffres (comme dans les documents) ; les contrôles travaillent en centimes entiers.

## Ajouter ou changer

- **Un bien** : copier un bien de `config/lmnp.json`, changer `id`, `nom`, `nomCourt`, `reconnaitre`, `couleur`, `dossiers`, `docs`. Lancer `npm test`.
- **Libellé du FEC qui ne cite pas le bien** (« LOCATION HABITATION PRINCIPALE » = Saint-Maurice) : `fecComptes.recettes.<id du bien>` dans `config/lmnp.json`.
- **Un chiffre de référence** (bilan, déclaration) : le corriger dans le fichier de la société ; le test de référence dira ce qui change.
  Un changement voulu : refaire la référence sur le poste qui a la clé, la chiffrer AVANT tout envoi (`node scripts/donnees-test.mjs chiffrer <fichier clé> <copie en clair> tests/donnees/reference-avant-config.json.enc`), et n'envoyer que le fichier `.enc`, avec la raison dans le message. Jamais la copie en clair : le dépôt est public.
- **Dossier d'arrivée unique** (COL19, 06/12) : `config/commun.json › dossierArrivee` (« 00 - Claude/À classer »), seul endroit où il est écrit. Tout papier téléchargé ou déposé à la main y va ; la boîte (`api/_boite.js`, envoi sans entité reconnue) y range, et le robot du PC (`pc/ranger.mjs`, `sourcesDuRobot`) le lit toujours parmi ses sources, puis copie au bon endroit sous le nom unique. Personne d'autre ne range à la main.
- **Un écart accepté** : l'écrire dans `config/commun.json › ecartsExpliques` : `{ "libelle", "an", "ecart" (centimes, signé), "cause" }`.
  Sans cause écrite, tout écart, même d'1 centime, reste signalé (règle C1, `docs/REGLES.md`).
- **Une règle fiscale** : `config/fiscalite.json`, avec la source (loi de finances, site officiel).

## Gardes (tests)

- `tests/config.test.js` : mêmes résultats qu'avant ; configuration fausse refusée ; bien ajouté reconnu sans code ;
  **aucun nom de bien ni montant de Franck écrit en dur** dans le code des comptes (commentaires exclus).
- `tests/garde-fous.test.js` : zéro écart, pas de code en double, taille des fichiers, limite Vercel, registre des règles.

## Historique des décisions (commentaires retirés du code le 04/12)

Ces décisions étaient écrites en commentaire à côté des listes déplacées dans `config/`. Elles restent valables.

### LMNP
- Fréquences : `mois` (liste des mois attendus, jour habituel d'arrivée), `trimestre`, `an` (limite = mois), `an+1` (document de l'année reçu l'année suivante, avant le mois « limite »).
- Source : `mail` (arrive dans Outlook), `site` (à télécharger sur le site « ou »), `toi` (fourni par Franck). `activite: true` = n'existe que s'il y a eu des réservations ce mois-là (absence = « à vérifier », pas « manquant »).
- Collecte : `mail` = rangé seul par le robot du tri ; `robot:<site>` = robot du site ; `api:bunq` = accès officiel bunq (à brancher) ; `toi` = à télécharger par Franck (code SMS).
- 26/11 : un avis de passage (entretien, intervention) n'est qu'une information, jamais un justificatif à classer.
- Documents « à vie » (tant qu'on a le bien, puis 6 ans après la vente) : base des amortissements, du prix de revient et de la plus-value.
- Copropriété : PV de l'assemblée générale de l'année (décide les travaux, approuve les comptes).
- 26/11 (Franck) : la box Free est payée par FCI depuis août 2025 → plus attendue côté LMNP après 2025.
- 16/11/2026 (Franck) : pas de copropriété à Arles (ni syndic, ni bénévole).
- EDF facturait tous les 2 mois jusqu'en juillet, puis OHM chaque mois.
- 26/11 (Franck) : la box de Courbevoie est passée chez Sosh (marque d'Orange, même compte) depuis un peu moins d'un an.
- 16/11 : toutes les banques et moyens de paiement servant aux biens (oubli corrigé de N26, Trade Republic, PayPal) ; « cumul » = export sur période, à jour à moins de 40 jours (bunq par sous-compte, Trade Republic, PayPal).

### Sociétés, perso
- Relevé du mois M : daté de la fin du mois, arrive début M+1 (« jour: 28 », attendu vers le 5 du mois suivant).
- 20/11 : un Kbis du greffe n'est pas le dépôt des comptes ; un certificat de dépôt qui cite aussi le Kbis l'est (le dépôt domine le nom).
- 20/11 : relevé du mois et relevé annuel des frais : le premier mot du nom décide.
- 20/11 : le dossier 223 de Chelsy Invest contient aussi les bilans et comptes courants des SCI : un nom qui cite une SCI ne vaut jamais pour un document propre à Chelsy Invest.
- Dans un dossier Juridique, une décision ne vaut approbation que si elle parle des comptes.
- 20/11 : avis d'impôt et attestation AG2R : celui qui vient en premier dans le nom décide.
- 26/11 (Franck) : sociétés où il a des intérêts suivies en CONTRÔLE seulement (bilan, PV d'AG, solde du compte courant).
- Champs : `freq` `mois` | `trimestre` | `an` | `an-1` | `unique` (+ `apres` : mois de l'année suivante pour un document nommé avec l'année des revenus) ; `collecte` `mail` | `toi` | `comptable` | `outil` | `robot:<site>` (vérifiée par `verifierDocs`, api/_config.js ; `outil` = produit par Mon QG pour l'exercice : « à produire », jamais demandé, jamais sur un papier `unique`). 04/12 : `horsMails: false` sur un document perso : la demande peut citer une société (revenu de gérant FCI demandé à Fideliance).
- 07/12 : `aPartirDe` { « AAAA » : champs } = changement durable à partir d'un exercice (la plus grande année ≤ celle des cases l'emporte, `parAn` passe par-dessus) : papiers du cabinet (Fideliance) jusqu'à l'exercice 2025, produits par Mon QG ensuite (décision D01). `collecte: comptable` (brouillon au comptable) seulement s'il n'existe aucune autre source ; `absent: true` seul = document sans objet toutes les années (ex. dépôt au greffe de Chelsy, société civile). Racine `cabinet` { `dernierExercice` } (config/gestion.json) : tout papier `mail` manquant (quel que soit l'expéditeur) d'un exercice ≤ dernierExercice (d'avant le suivi par Mon QG) est « à retrouver » (mails reçus, puis OneDrive), jamais « pas encore demandé » ; toujours introuvable 30 jours après sa date attendue : brouillon de demande « dernier recours » (au comptable si « ou » nomme Fideliance, sinon à Franck lui-même), jamais envoyé ; un papier `unique` manquant aussi. Écran Sites et agenda : un papier `an-1`, `cloture` ou `apres` collecté en N suit la règle de l'exercice N − 1 (api/_doc_annee.js).
- 26/11 : compte-titres de FCI suivi ; 25/11 : en 2025 les factures d'abonnement sont dans les justificatifs du mois ; facture du bilan rangée dans les frais de l'année d'après.
- 26/11 (Franck) : FCI est une SARLU ; gérant majoritaire = indépendant (pas de fiche de paie) ; cotisations Urssaf payées par FCI.
- 20/11 : « CI » en majuscules, en début de texte ou après une espace (pas « celle-ci ») ; 04/12 : aussi après un « / » (« dossier/CI »).
- 26/11 : depuis 2026 le Crédit Agricole n'émet l'e-relevé de frais que les mois où des frais sont prélevés (janvier, avril, juillet, octobre).
- 20/11 : le bilan 2025 de Chelsy compte aussi les avances aux SCI Le Trident (5 035 €) et Les Freeriders (8 958 €) ; le don de 1 000 € donne 600 € de réduction mécénat → reçu fiscal obligatoire.
- « Revenus AAAA » = justificatifs des revenus de l'année ; l'avis et la déclaration sont dans « Revenus AAAA-1 » et « Déclarations et avis » ; la taxe foncière de Montévrain est rangée avec le bien ; chaque case remplie de la déclaration a son justificatif.
