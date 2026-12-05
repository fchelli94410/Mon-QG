# Déclaration d'impôt sur le revenu du foyer : outils, sources de données, contraintes et pièges (état au 05/12/2026, en vue de la déclaration 2027 des revenus 2026)

Périmètre : foyer français, 2042 (salaires préremplis), 2042 C PRO (LMNP), 2044 (revenus fonciers, parts de SCI), 2042 RICI (Pinel), 3916 (comptes à l'étranger), prélèvements sociaux. Recherche faite le 05/12/2026 ; la loi de finances 2027 n'était pas encore votée.

## 1. Outils qui aident à faire la déclaration ou l'automatisent ; y a-t-il une API officielle ?

### Takeaway
Aucun outil grand public ne remplit la déclaration d'un particulier à sa place sur impots.gouv.fr. L'API Impôt particulier fonctionne dans un seul sens : la DGFiP envoie des données (revenu fiscal de référence, parts, situation familiale, adresse) à des administrations ou à des entreprises habilitées, pour des missions d'intérêt général. Un outil personnel ne peut pas s'en servir pour remplir une déclaration. Il existe bien une voie d'envoi par un tiers, la filière EDI-IR (partenaires agréés comme Teledec ou Net Déclaration), mais elle passe par un prestataire agréé. Pour un outil fait maison, le scénario réaliste reste celui de Mon QG : l'outil prépare les montants case par case et l'usager les tape lui-même.

### Cited Findings
- L'API Impôt particulier permet « l'échange d'informations fiscales entre la DGFiP et une entité administrative (administration, ministère, organisme public, collectivité) ou une entreprise dans le cadre de leurs obligations légales et réglementaires pour des missions d'intérêt général ». — [data.gouv.fr – API Impôt particulier](https://www.data.gouv.fr/dataservices/api-impot-particulier)
- Données restituées par l'API : revenu fiscal de référence, nombre de parts, situation familiale, adresse fiscale de taxation, et d'autres données de la déclaration annuelle de revenus listées dans la documentation donnée avec le formulaire d'habilitation. L'API accepte FranceConnect. Sans FranceConnect, il faut le numéro fiscal (SPI) ou l'état civil complet. — [data.gouv.fr](https://www.data.gouv.fr/dataservices/api-impot-particulier)
- L'accès se demande par une habilitation DataPass (« Vérifier votre éligibilité »). — [DataPass – API Impôt Particulier](https://datapass.api.gouv.fr/demandes/api-impot-particulier/nouveau)
- La DGFiP demande un fondement légal pour accéder aux données de l'API Impôt particulier et de l'API SFiP. Le demandeur doit aussi prouver que son système d'information est assez sécurisé. — [impots.gouv.fr – Comment accéder aux API de la DGFiP ?](https://www.impots.gouv.fr/comment-acceder-aux-api-de-la-dgfip)
- La filière EDI existe pour les particuliers : « déclaration de revenus 2042 et annexes par la filière EDI », réservée aux partenaires EDI. — [impots.gouv.fr – Partenaires EDI](https://www.impots.gouv.fr/partenaires-edi-0)
- Net Déclaration se présente comme « partenaire EDI habilité » pour envoyer à la DGFiP les déclarations personnelles 2042 (service EDI-IR). — [netdeclaration.net – EDI-IR](https://www.netdeclaration.net/servicetype-impot-sur-le-revenu-st11)
- Teledec propose de saisir la déclaration en ligne puis se charge des contrôles de cohérence et de l'envoi. — [Trustpilot – teledec.fr](https://www.trustpilot.com/review/teledec.fr)
- Ramify propose un « diagnostic fiscal » gratuit tourné vers la baisse d'impôt, et met en avant son PER. C'est un outil d'optimisation, pas un outil de déclaration. — [ramify.fr/fiscalite](https://www.ramify.fr/fiscalite)
- Finary fournit des guides (crypto : formulaires 2086 et 3916), des vidéos et un fil de questions sur la déclaration 2026, mais ne remplit pas la déclaration. — [Finary – fiscalité crypto](https://finary.com/fr/blog/crypto/investir/fiscalite-cryptomonnaie) ; [Forum Finary – Déclaration 2026](https://community.finary.com/t/declaration-2026-des-revenus-2025-posez-toutes-vos-questions-ici/35383)
- Assistants avec IA : Fiscaly.ai se présente comme un assistant gratuit qui analyse la situation fiscale. — [infonet.fr](https://infonet.fr/actualite/articles-sur-lactualite-technologique/fiscaly-assistant-fiscal-2024/). Frandroid (avril 2026) déconseille de remplir sa déclaration avec ChatGPT ou Gemini : ces outils ne suivent pas les dernières modifications du Code, font des erreurs coûteuses et posent un problème de confidentialité. L'article renvoie vers impots.gouv.fr et vers AMI, l'assistant virtuel de la DGFiP. — [Frandroid](https://www.frandroid.com/culture-tech/intelligence-artificielle/3060207_impots-2026-pourquoi-utiliser-chatgpt-pour-sa-declaration-est-dangereux)
- Côté officiel : l'espace Finances publiques permet de consulter les avis et les déclarations, de déclarer, de payer et de gérer le prélèvement à la source. La déclaration automatique existe pour les foyers simples. — [impots.gouv.fr – Quoi de neuf 2026](https://www.impots.gouv.fr/quoi-de-neuf-pour-la-declaration-de-revenus-en-2026) ; [FAQ déclaration automatique](https://www.impots.gouv.fr/particulier/questions/quest-ce-que-la-declaration-automatique-suis-je-eligible)

### Inferences
- Pour Mon QG, l'automatisation possible s'arrête à préparer les montants et à les contrôler (écarts N-1/N, cohérence). La saisie finale reste manuelle. Les foyers avec LMNP, SCI et Pinel ne relèvent de toute façon pas de la déclaration automatique.
- Il n'existe pas d'API officielle qui permette à un particulier de récupérer ses propres données déclarées (préremplissage, cases N-1) par programme. La seule voie est le téléchargement manuel des PDF (avis, déclaration) depuis l'espace Finances publiques.
- Passer par la filière EDI supposerait un contrat avec un partenaire agréé : c'est disproportionné pour un usage personnel.

### Gaps
- Je n'ai pas trouvé la liste complète des champs de l'API Impôt particulier : la documentation n'est donnée qu'à l'intérieur du formulaire d'habilitation.
- Je n'ai pas trouvé de prix ou de description fiable pour les offres de déclaration IR des cabinets comptables (Advyse et d'autres apparaissent seulement dans une liste Trustpilot : [fr.trustpilot.com](https://fr.trustpilot.com/categories/tax_preparation)). Je n'ai pas non plus trouvé de détails sur Yomoni ou Nalo.
- Je n'ai trouvé aucune source officielle sur l'assistant AMI au-delà de la mention dans Frandroid.

## 2. Données que l'outil peut récupérer, et quand elles sont disponibles

### Takeaway
Les pièces arrivent par vagues : les IFU bancaires sont déposés à la DGFiP au plus tard le 15 février. La 2072 de la SCI est due début ou mi-mai (5 mai 2026, avec un délai en ligne jusqu'au 20 mai 2026), c'est-à-dire pendant la campagne IR. L'avis d'impôt arrive fin juillet. La CSG déductible (case 6DE) et les reports de déficits LMNP (5GA-5GJ) sont préremplis, mais il faut les vérifier.

### Cited Findings
- IFU : la date légale de dépôt est le 15 février de l'année qui suit le versement, donc le 15 février 2027 pour les revenus 2026. — [l-expert-comptable.com – Déclaration IFU](https://www.l-expert-comptable.com/a/declaration-ifu.html). Cette date est parfois repoussée (exemple : report au 22 février). — [EFL](https://www.efl.fr/actualite/actu_faf35a3b5-bf01-4e55-8e15-eb1b1751fda2)
- 2072 (SCI à l'IR) : à envoyer avant le 5 mai 2026, avec un délai jusqu'au 20 mai 2026 pour les revenus 2025. — [corrigetonimpot.fr](https://www.corrigetonimpot.fr/date-limite-declaration-impots-societe-civile-immobiliere-2018-2072/). impots.gouv.fr confirme un délai supplémentaire de 15 jours calendaires pour la 2072-C-SD envoyée en ligne. — [impots.gouv.fr – résultats de ma SCI](https://www.impots.gouv.fr/professionnel/questions/comment-declarer-les-resultats-de-ma-sci)
- Les associés de SCI déclarent leur quote-part sur la 2044 (ou la 2044 spéciale), qui détaille les loyers bruts, les charges et le résultat net. — [fiscalite-sci.com](https://fiscalite-sci.com/declaration/)
- Avis d'impôt 2026 : mis en ligne entre le 24 et le 31 juillet 2026 ; la version papier arrive entre le 23 juillet et le 28 août. — [economie.gouv.fr – calendrier 2026](https://www.economie.gouv.fr/particuliers/impots-et-fiscalite/gerer-mon-impot-sur-le-revenu/impot-sur-le-revenu-le-calendrier-de-la-declaration-en-2026)
- La CSG déductible sur les revenus du patrimoine est préremplie en case 6DE de la 2042 de l'année où les prélèvements sociaux sont payés (revenu foncier N, prélèvements payés en N+1, case 6DE de la déclaration des revenus N+1). — [impots.gouv.fr – prélèvements sociaux location](https://www.impots.gouv.fr/particulier/questions/je-donne-un-bien-en-location-dois-je-payer-des-prelevements-sociaux)
- Déficits LMNP antérieurs : ils sont préremplis en 5GA-5GJ (selon l'année du déficit), mais il faut vérifier qu'ils le sont bien. — [jedeclaremonmeuble.com](https://www.jedeclaremonmeuble.com/deficit-reportable-lmnp/) ; [corrigetonimpot.fr](https://www.corrigetonimpot.fr/location-meublee-lmnp-et-lmp-les-cases-a-remplir-sur-la-declaration-dimpot/)
- Pinel : le montant de réduction à reporter les années suivantes figure sur l'avis d'impôt de la première année où la réduction a été obtenue. — [impots.gouv.fr – ligne Pinel](https://www.impots.gouv.fr/particulier/questions/ou-puis-je-trouver-la-ligne-pour-indiquer-mon-investissement)

### Inferences
- Rétroplanning conseillé pour Mon QG : de janvier à mi-février, collecter les attestations (dons, emploi à domicile) ; de fin février à mars, les IFU ; de mars à avril, la liasse LMNP 2031/2033 (faite par l'expert-comptable ou le service en ligne) ; en mai, la 2072 de la SCI. La 2072 peut arriver après l'ouverture du service en ligne et coincer la 2044 si les dates limites zone 1 ou 2 tombent juste après. Il faut donc relancer le gérant de la SCI dès avril.
- Les données de comparaison N-1 se trouvent dans le PDF de la déclaration N-1 et dans l'avis d'impôt. Il faut les archiver chaque année, puisqu'aucune API ne permet de les récupérer.

### Gaps
- Je n'ai pas trouvé d'information sur un préremplissage des quotes-parts de SCI (2072) dans la 2044 de l'associé. Il faut supposer que la saisie est manuelle.
- Comptes à l'étranger : aucune source sur un préremplissage du 3916 ; il faut supposer une saisie manuelle chaque année.

## 3. Calendrier 2027, corrections et sanctions

### Takeaway
Le calendrier 2027 n'était pas encore publié au 05/12/2026. La référence est 2026 : ouverture le 9 avril, puis dates limites par zone (21 mai pour les départements 01-19, 28 mai pour 20-54, 4 juin pour 55-976). Le service de correction en ligne a été ouvert du 29 juillet au 30 novembre 2026 ; après cette date, il faut passer par une réclamation. Omettre un compte au 3916 coûte 1 500 € par compte et par an (10 000 € si l'État ne pratique pas l'assistance administrative), avec un délai de reprise de 10 ans.

### Cited Findings
- 2026 : déclaration en ligne ouverte le jeudi 9 avril 2026. Dates limites : 21 mai (départements 01-19 et non-résidents), 28 mai (20-54), 4 juin (55-974/976), à 23h59. Déclaration papier : 19 mai 2026. — [economie.gouv.fr](https://www.economie.gouv.fr/particuliers/impots-et-fiscalite/gerer-mon-impot-sur-le-revenu/impot-sur-le-revenu-le-calendrier-de-la-declaration-en-2026) ; [impots.gouv.fr – modalités 2026](https://www.impots.gouv.fr/les-modalites-de-la-declaration-de-revenus-en-2026)
- Le département retenu est celui de résidence au 1er janvier. — [toutsurmesfinances.com](https://www.toutsurmesfinances.com/impots/declaration-de-revenus-dates-limites-par-departement.html)
- Pendant la campagne, on peut faire autant de déclarations rectificatives en ligne qu'on veut, même après signature. — [impots.gouv.fr – modifier ma déclaration](https://www.impots.gouv.fr/particulier/questions/jusqua-quelle-date-puis-je-modifier-ma-declaration-de-revenus)
- Service de correction en ligne 2026 : du 29 juillet au 30 novembre 2026. Il permet de modifier montants et cases cochées ; un nouvel avis est émis et le taux de prélèvement à la source est recalculé. Il ne permet pas de corriger un changement de situation de famille, l'état civil, l'adresse ou le tiers de confiance. Une fois le service fermé, il faut faire une réclamation. Le « droit à l'erreur » s'applique. — [service-public.fr A17433](https://www.service-public.gouv.fr/particuliers/actualites/A17433). La FAQ impots.gouv parle plus largement d'une ouverture « de début août à début décembre » chaque année, et economie.gouv donne « jusqu'au 30 novembre 2026 ». — [impots.gouv.fr](https://www.impots.gouv.fr/particulier/questions/jusqua-quelle-date-puis-je-modifier-ma-declaration-de-revenus) ; [economie.gouv.fr](https://www.economie.gouv.fr/particuliers/impots-et-fiscalite/gerer-mon-impot-sur-le-revenu/impot-sur-le-revenu-corrigez-votre-declaration-en-ligne-jusquau-30-novembre-2026)
- Le formulaire 3916 officiel indique que ne pas déclarer un compte ouvert, détenu, utilisé ou clos à l'étranger expose à 1 500 € d'amende par compte non déclaré. — [impots.gouv.fr – formulaire 3916 (2025)](https://www.impots.gouv.fr/sites/default/files/formulaires/3916/2025/3916_5173.pdf)
- Cette amende s'applique par compte et par année. Elle passe à 10 000 € si l'État ne pratique pas l'assistance administrative (CGI art. 1649 A et 1736). La même règle vaut pour les contrats d'assurance-vie (CGI art. 1766). Délai de prescription : 10 ans. Exemple : 5 comptes non déclarés pendant 6 ans = 45 000 €. — [Bensaid Avocats](https://www.bensaid-avocats.fr/declaration-fiscale-compte-etranger/) ; [LCL Banque privée](https://www.lcl.fr/banque-privee/actualites/juridique-fiscalite/comptes-etrangers-non-declares) ; [Aflalo avocat](https://www.aflalo-avocat.fr/avocat-regularisation-comptes-bancaires) (Aflalo mentionne aussi une majoration de 80 %).
- Les comptes chez un courtier étranger et les comptes d'actifs numériques (crypto) doivent aussi être déclarés. Les non-résidents ne déposent pas le 3916. — [DGFiP Non-résidents (Facebook)](https://www.facebook.com/Direction.des.Non.Residents/posts/bon-%C3%A0-savoir-les-formulaires-3916-et-3916-bis-ne-sont-pas-%C3%A0-d%C3%A9poser-pour-les-non/262418772851123/) ; [Finary – 3916 crypto](https://finary.com/fr/blog/crypto/investir/fiscalite-cryptomonnaie)
- Solde de l'impôt 2026 prélevé selon le montant, à partir du 25 septembre et jusqu'à des prélèvements les 26 octobre, 25 novembre et 28 décembre 2026. — [toutsurmesfinances.com](https://www.toutsurmesfinances.com/impots/declaration-de-revenus-dates-limites-par-departement.html)

### Inferences
- 2027 (non confirmé) : si le schéma habituel se répète, ouverture vers début ou mi-avril 2027 et dates limites échelonnées entre fin mai et début juin 2027. Mon QG doit garder ces dates en paramètres et les mettre à jour quand la DGFiP les publiera, en général fin mars.
- Le 3916 se répète chaque année : un compte déclaré en N-1 et oublié en N est une omission. Le comparatif N-1/N doit donc signaler toute ligne 3916 qui disparaît, y compris pour un compte fermé dans l'année, puisque le formulaire vise aussi les comptes « clos ».

### Gaps
- Calendrier officiel 2027 : non publié au 05/12/2026.
- « DRI » : je n'ai pas pu déterminer avec certitude à quel formulaire le sigle renvoie (voir l'hypothèse dans le compte rendu). Je n'ai donc trouvé ni source ni date pour lui.
- Pénalités générales de retard (10 % ou plus, intérêts de retard) : je ne les ai pas vérifiées sur une source primaire pendant cette recherche. Voir [service-public F34175](https://www.service-public.gouv.fr/particuliers/vosdroits/F34175).

## 4. Pinel/Denormandie, prélèvement à la source, déficit foncier, LMNP, CSG déductible : règles et pièges

### Takeaway
Plusieurs règles sont des pièges classiques. Le déficit foncier ne s'impute sur le revenu global que dans la limite de 10 700 € (21 400 € pour certains travaux de rénovation énergétique payés en 2026-2027), et à condition de continuer à louer 3 ans. Le déficit LMNP ne s'impute que sur des revenus LMNP, pendant 10 ans. Les prélèvements sociaux sont désormais de 18,6 % en meublé contre 17,2 % en location nue. Pour le Pinel, l'investissement ne se déclare que la première année, puis on reporte les fractions ; la prorogation au-delà de 9 ans fait passer la réduction à 1 %.

### Cited Findings
- **Déficit foncier** : imputable sur le revenu global jusqu'à 10 700 €, hors intérêts d'emprunt ; 15 300 € pour un logement Périssol ou Cosse. Le reste se reporte sur les revenus fonciers futurs. Si un déficit est imputé sur le revenu global, le bien doit rester loué 3 ans. — [Que Choisir](https://www.quechoisir.org/actualite-passoire-thermique-le-super-deficit-foncier-est-prolonge-n175162/)
- **Plafond relevé à 21 400 €** pour les travaux de rénovation énergétique d'une « passoire thermique » : prolongé de 2 ans, pour des dépenses payées entre le 1er janvier 2026 et le 31 décembre 2027. Il se compose de 10 700 € pour les charges courantes et de 10 700 € pour les travaux. — [Que Choisir](https://www.quechoisir.org/actualite-passoire-thermique-le-super-deficit-foncier-est-prolonge-n175162/) ; [SOREC](https://www.sorec.fr/deficit-foncier-le-plafond-de-21-400-e-maintenu-jusquen-2027/) ; doctrine : [BOFiP ACTU-2024-00211](https://bofip.impots.gouv.fr/bofip/14449-PGP.html/ACTU-2024-00211). Attention : Investir / Les Echos écrit « 21.700 € », ce qui ressemble à une coquille face à 21 400 € chez les autres sources. — [Investir](https://investir.lesechos.fr/placements/immobilier/prolongation-en-vue-du-doublement-du-deficit-foncier-pour-les-logements-a-renover-2199279)
- Au-delà de 15 000 € de loyers bruts par an, le régime réel s'applique (2044 obligatoire). — [Que Choisir](https://www.quechoisir.org/actualite-passoire-thermique-le-super-deficit-foncier-est-prolonge-n175162/)
- On peut déclarer dans la même déclaration un bien loué nu et un bien loué meublé. — [impots.gouv.fr FAQ](https://www.impots.gouv.fr/particulier/questions/jai-un-logement-en-location-nue-et-un-en-location-meublee-puis-je-indiquer-0)
- **LMNP** : la liasse 2031/2033 est déposée, puis le résultat est reporté sur la 2042 C PRO. Bénéfice au réel en 5NA/5OA/5PA, déficit en 5NY/5OY/5PY. Le déficit n'est reportable que sur les bénéfices LMNP des 10 années suivantes. Pendant une période en LMP, le déficit LMNP est gelé. — [jedeclaremonmeuble.com](https://www.jedeclaremonmeuble.com/deficit-reportable-lmnp/) ; [Nopillo](https://www.nopillo.com/blog/report-du-deficit-en-lmnp-comment-ca-marche) ; doctrine : [BOFiP BOI-BIC-DEF-20-20](https://bofip.impots.gouv.fr/bofip/2011-PGP.html/identifiant%3DBOI-BIC-DEF-20-20-20120912)
- Les sources ne sont pas d'accord sur les cases. corrigetonimpot.fr cite 5NY « avec centre de gestion agréé » et 5NZ sinon (micro-BIC en 5ND). Jedeclaremonmeuble cite 5NY/5OY/5PY sans distinction. Un lecteur, rapportant l'avis de son expert-comptable, ajoute qu'une LMNP exercée via une SARL à l'IR va en 5KF/5LF et non en 5NY. — [corrigetonimpot.fr](https://www.corrigetonimpot.fr/location-meublee-lmnp-et-lmp-les-cases-a-remplir-sur-la-declaration-dimpot/) ; [jedeclaremonmeuble.com](https://www.jedeclaremonmeuble.com/deficit-reportable-lmnp/)
- **Prélèvements sociaux** : 17,2 % sur la location nue (CSG 9,2 %) ; 18,6 % sur la location meublée (CSG 10,6 %). Les deux s'appliquent même si le foyer n'est pas imposable. La CSG sur les revenus du patrimoine imposés au barème est déductible à hauteur de 6,8 % du revenu brut global de l'année de paiement (case 6DE). — [impots.gouv.fr (mis à jour 17/07/2026)](https://www.impots.gouv.fr/particulier/questions/je-donne-un-bien-en-location-dois-je-payer-des-prelevements-sociaux)
- Le taux de 18,6 % en LMNP vient de la LFSS 2026 et s'applique dès l'imposition des revenus 2025. Les revenus fonciers de location nue en sont exclus. — [jedeclaremonmeuble.com](https://www.jedeclaremonmeuble.com/lmplmnp-location-meublee-quels-sont-les-prelevements-sociaux/) ; [PAP](https://www.pap.fr/actualites/proprietaires-vous-echapperez-a-la-hausse-de-la-csg-en-2026-sauf-si/a29229) ; [Que Choisir](https://www.quechoisir.org/actualite-hausse-de-la-csg-vos-revenus-sont-ils-concernes-n173786/)
- **Pinel** : le montant de l'investissement n'est déclaré que la première année, dans la section 7 de la 2042 RICI. Les années suivantes, on reporte la fraction de réduction dans « Report concernant les investissements des années antérieures ». — [impots.gouv.fr](https://www.impots.gouv.fr/particulier/questions/ou-puis-je-trouver-la-ligne-pour-indiquer-mon-investissement). La brochure IR 2026 liste les cases de première année (Pinel + 7VW/7VX…, Pinel 7QM/7QN…, Denormandie 7NM/7NN…). Lors d'une prorogation, il faut joindre des pièces l'année où chaque période se termine. — [Brochure IR 2026 – RICI](https://www.impots.gouv.fr/www2/fichiers/documentation/brochure/ir_2026/pdf_som/14-RICI_2042C_257a296.pdf)
- Durée du Pinel : réduction de 2 %/an pendant les 9 premières années, puis 1 %/an en années 10 à 12. Un engagement de 6 ans peut être prorogé deux fois de 3 ans ; un engagement de 9 ans une seule fois. — [corrigetonimpot.fr](https://www.corrigetonimpot.fr/pinel-declarer-engagement-6-ou-9-ans/) ; [taxcut.fr](https://www.taxcut.fr/blog/prorogation-pinel)
- Vendre avant la fin de l'engagement fait reprendre toute la réduction déjà obtenue. Une fois l'engagement terminé, la réduction est définitivement acquise. — [Kohen Avocats](https://kohenavocats.com/revendre-pinel-avant-fin-engagement-reprise-reduction-impot-exceptions-avance-janvier-2027/) ; [CPIM](https://www.cpim.fr/sortie-pinel-conserver-ou-revendre/)
- Engagement Pinel de location : formulaire 2044 EB. — [YouTube – Pinel case par case](https://www.youtube.com/watch?v=RzEST4CdU6I)
- La déclaration en ligne ou la correction recalcule le taux de prélèvement à la source. — [service-public.fr A17433](https://www.service-public.gouv.fr/particuliers/actualites/A17433)

### Inferences
- Règles de contrôle à mettre dans Mon QG :
  - (a) La somme 5NY + 5GA-5GJ ne doit jamais se retrouver soustraite du revenu global.
  - (b) La part du déficit foncier imputée sur le revenu global (case 4BC) est plafonnée à 10 700 €, ou 21 400 € seulement pour des travaux énergétiques éligibles payés en 2026-2027.
  - (c) Après une imputation, alerte si le bien n'est plus loué dans les 3 ans.
  - (d) Contrôle de la case 6DE par rapport aux prélèvements sociaux payés l'année précédente.
  - (e) Ligne Pinel : passage du montant d'investissement la première année au report les années suivantes, puis passage de 2 % à 1 % après la 9e année.
- Une ligne de report Pinel qui disparaît d'une année sur l'autre peut être normale (fin d'engagement) ou être un oubli. Le comparatif N-1/N doit relier chaque ligne à la date d'échéance de l'engagement.

### Gaps
- **Case 7JW** : je n'ai pas pu confirmer sur une source primaire à quoi elle correspond dans la 2042 RICI 2026 (Pinel ou autre report). Il faut la vérifier sur la notice 2042 RICI 2027 dès sa publication.
- Je n'ai pas trouvé d'information sur la modulation du prélèvement à la source ou sur le taux personnalisé ou individualisé (seuil de modulation à la baisse, pénalités en cas de sous-estimation). Ce point n'a pas été couvert faute d'appels disponibles.
- Fin du Denormandie (prolongé jusqu'en 2027 ?) : je ne l'ai pas vérifié.

## 5. Erreurs rapportées dans les déclarations complexes (LMNP + SCI + sociétés) et rôle ou responsabilité des outils

### Takeaway
Les erreurs qui reviennent le plus souvent : déficits LMNP mal reportés ou absents du préremplissage, mauvaise case pour une LMNP exercée via une société, déficit foncier imputé au-delà du plafond, 2072 reçue trop tard, 3916 oubliés (notamment pour les comptes crypto ou chez des courtiers étrangers). Le contribuable reste seul responsable de ce qu'il déclare. Le droit à l'erreur et la correction en ligne permettent de régulariser une erreur de bonne foi.

### Cited Findings
- Exemple rapporté par un lecteur : le déficit LMNP de l'année précédente n'avait pas été reporté par l'administration, et il a posé la question de l'ajouter à la main en 5GJ. Il signale aussi que les 10 cases de report ne suffisent pas pour des déficits qui s'étalent sur plus de 10 ans. — [corrigetonimpot.fr (commentaires)](https://www.corrigetonimpot.fr/location-meublee-lmnp-et-lmp-les-cases-a-remplir-sur-la-declaration-dimpot/)
- Il faut vérifier que les déficits antérieurs sont bien préremplis en 5GA-5GJ. — [jedeclaremonmeuble.com](https://www.jedeclaremonmeuble.com/deficit-reportable-lmnp/)
- Doubler le déficit foncier imputé peut faire perdre de l'argent si le foyer devient non imposable l'année suivante. Exemple chiffré : 6 000 € d'économie contre 4 840 €. — [Que Choisir](https://www.quechoisir.org/actualite-passoire-thermique-le-super-deficit-foncier-est-prolonge-n175162/)
- Les chatbots généralistes donnent des réponses fausses ou périmées et posent un risque de confidentialité. — [Frandroid](https://www.frandroid.com/culture-tech/intelligence-artificielle/3060207_impots-2026-pourquoi-utiliser-chatgpt-pour-sa-declaration-est-dangereux)
- Droit à l'erreur : une erreur de bonne foi peut être régularisée sans sanction. — [service-public.fr A17433](https://www.service-public.gouv.fr/particuliers/actualites/A17433) ; [F34677](https://www.service-public.gouv.fr/particuliers/vosdroits/F34677)
- Une omission au 3916 se cumule par compte et par année, sur 10 ans. — [Bensaid Avocats](https://www.bensaid-avocats.fr/declaration-fiscale-compte-etranger/)

### Inferences
- Un outil personnel n'a aucune responsabilité juridique. La responsabilité reste celle du foyer, et un prestataire agréé (expert-comptable, partenaire EDI) n'engage la sienne que dans le cadre de son contrat. Mon QG devrait garder une trace pour chaque case : la source (pièce), le calcul et la date de vérification. Cette piste d'audit sert en cas de contrôle ou de réclamation.
- Il vaut mieux présenter les recommandations de Mon QG comme « à vérifier » que comme « à saisir », surtout pour les cases qui changent d'une année sur l'autre (numérotation RICI, nouvelles lignes Pinel après 9 ans).

### Gaps
- Je n'ai trouvé aucune statistique officielle sur les erreurs de déclaration des foyers multi-revenus.
- Je n'ai trouvé aucune jurisprudence ou doctrine sur la responsabilité d'un éditeur de logiciel d'aide à la déclaration envers un particulier.

## Annexe : incertitudes sur la loi de finances 2027 (barème applicable aux revenus 2026)
- Le PLF 2027 prévoyait une revalorisation du barème de 2,10 % (article 2), en suivant l'inflation prévue. Ce n'est qu'un projet. — [francetransactions.com](https://www.francetransactions.com/impots/calculette-impot-2027-pensions-retraites-2026.html)
- Les députés avaient déjà modifié certaines mesures IR, et le Sénat a proposé un effort supplémentaire d'environ 6 Md€ (dont la fin de l'abattement de 10 % des retraités). — [renseignementeconomique.fr](https://renseignementeconomique.fr/plf-2027-ce-que-les-deputes-ont-deja-modifie-pour-l-impot-sur-le-revenu) ; [Public Sénat](https://www.publicsenat.fr/actualites/parlementaire/fin-de-labattement-pour-les-retraites-non-remplacement-dun-fonctionnaire-sur-deux-le-senat-veut-renforcer-leffort-budgetaire-de-lordre-de-6)
- Si aucune loi de finances n'est votée (loi spéciale), le barème n'est pas indexé tant qu'une loi ne le prévoit pas. — [aladom.fr](https://www.aladom.fr/actualites/secteur-service/11344/budget-de-letat-et-de-la-secu-que-se-passerait-t-il-sans-vote-du-parlement/)
- Au 05/12/2026, la loi de finances 2027 n'était pas définitivement adoptée (vote attendu avant le 31/12/2026). — [CFDT Retraités](https://www.xn--cfdt-retraits-mhb.fr/Mesures-retraites-PLFSS-et-PLF-2027)
