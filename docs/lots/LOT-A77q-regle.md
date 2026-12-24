Verdict : pro

Choix a-nouveaux-bilan-cloture : pro (expert-comptable, agent ab9be5c5e3e8c0ad8)
Choix affectation-resultat-exploitant-individuel : pro (expert-comptable, agent ab9be5c5e3e8c0ad8)

Avis d'expert-comptable du lot A77q (24/12/2026), donné par un agent expert-comptable senior indépendant de l'auteur des choix et du relecteur du lot. Le second choix a été jugé « non » dans sa première rédaction (intitulés des comptes 120 et 129 mal recopiés ; affirmations sans texte lu) ; le texte ci-dessous reprend mot pour mot la correction de l'expert, condition de son « pro ».

## Choix a-nouveaux-bilan-cloture

choix : Bilan d'ouverture de l'année N = bilan de clôture de N-1, avant répartition : les à-nouveaux du 1er janvier reprennent tels quels les soldes des comptes de bilan (classes 1 à 5) du bilan de clôture de N-1, lus dans son FEC, jamais recalculés ; le résultat de N-1 y reste au 120 (bénéfice) ou au 129 (perte) ; son affectation est une écriture distincte, passée après les à-nouveaux. FEC de N-1 absent ou illisible : aucun à-nouveau inventé, raison dite (à prouver).

source : PCG (règlement ANC n° 2014-03), art. 112-2, version consolidée au 1er janvier 2026 lue sur anc.gouv.fr

passage : « Le bilan d'ouverture d'un exercice correspond au bilan de clôture avant répartition de l'exercice précédent. »

Première année : 2025

## Choix affectation-resultat-exploitant-individuel

choix : Entreprise individuelle (location meublée d'une personne physique) : aucun texte lu ne prévoit d'assemblée ni de décision d'affectation pour une entreprise individuelle ; le bénéfice est défini par la variation de l'actif net de l'entreprise (CGI art. 38-2). Au 1er janvier N, après les à-nouveaux, une écriture distincte (journal des opérations diverses, pièce AFF<N-1>) solde le 120 ou le 129 contre le 108 « Compte de l'exploitant » : bénéfice = débit 120, crédit 108 ; perte = débit 108, crédit 129. Aucune réserve ni report à nouveau n'est créé : aucun texte lu ne l'impose à une entreprise individuelle. Résultat nul : pas d'écriture. Compte de destination absent de la configuration : erreur dite, résultat laissé au 120 ou 129. Le 108 plutôt que le 101 est un choix interne qu'aucun texte lu ne fixe ; il ne change ni le résultat ni le total des capitaux propres : la comparaison avec un cabinet regroupe les comptes 10, 11 et 12. Un report à nouveau (11), ou un 120 ou 129 d'une année antérieure encore présent à l'ouverture, n'est pas traité par ce choix : à prouver.

source : CGI art. 38-2, cité par BOI-BIC-BASE-10-10 (03/02/2016) ; PCG (règlement ANC n° 2014-03), art. 112-2, version au 1er janvier 2026 ; plan de comptes du PCG 2025 (anc.gouv.fr), intitulés lus : 101 « Capital », 108 « Compte de l'exploitant », 11 « Report à nouveau », 12 « Résultat de l'exercice », 120 « Résultat de l'exercice - bénéfice », 129 « Résultat de l'exercice – perte » ; articles de fonctionnement des comptes 101 et 108 non lus ; aucun texte lu sur l'affectation du résultat d'une entreprise individuelle

passage : (CGI art. 38-2) le bénéfice net « est constitué par la différence entre les valeurs de l'actif net à la clôture et à l'ouverture de la période », « diminuée des suppléments d'apport et augmentée des prélèvements effectués au cours de cette période par l'exploitant ou par les associés »

Première année : 2025

## Avis

Les à-nouveaux reprennent le bilan de clôture avant répartition, conformément à l'art. 112-2 du PCG. L'affectation est une écriture distincte du 1er janvier, au compte de l'exploitant ; elle est sans effet sur le résultat et sur le total des capitaux propres. Toute affirmation sans texte officiel lu est écrite « aucun texte lu ».

## Réserves

- Si le FEC de N-1 ne porte pas l'écriture de détermination du résultat, le 120 ou le 129 est le solde net des classes 6 et 7 lues dans ce FEC (regroupement de soldes lus, pas une déduction).
- Le repli sur le journal d'à-nouveaux du FEC de l'année N tenu par le cabinet (api/_lmnp_pieces.js) n'est pas couvert par le premier choix.
- Le code actuel (api/_ecritures.js › affecter) apure un report à nouveau débiteur avant d'affecter un bénéfice, et peut signaler une réserve légale qui ne vaut pas pour une entreprise individuelle : à régler dans le lot qui écrira l'affectation dans le journal (a11).
- Une première année d'activité, sans exercice précédent, ne doit pas être classée « à prouver ».

## Textes lus

- PCG, règlement ANC n° 2014-03, version consolidée au 1er janvier 2026, art. 112-2 ; lu en partie (texte servi jusqu'à l'art. 512-2) : https://www.anc.gouv.fr/files/anc/files/1_Normes_fran%C3%A7aises/recueil/2026/PCG--1er-janvier-2026.pdf
- Plan de comptes PCG 2025, intitulés des comptes 10, 101, 108, 11, 110, 119, 12, 120, 129 : https://www.anc.gouv.fr/files/anc/files/1_Normes_fran%C3%A7aises/Plans%20comptables/Plan-de-comptes-PCG-2025.pdf
- BOI-BIC-BASE-10-10 (03/02/2016), § 1, 110, 160, 190, 230 à 320, qui cite le CGI art. 38-2 : https://bofip.impots.gouv.fr/doctrine/BOI-BIC-BASE-10-10
- Non lus : les articles de fonctionnement des comptes 101 et 108, et le Code de commerce L232-10 et L232-11.
