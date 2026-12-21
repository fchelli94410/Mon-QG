<!-- copie de feuille-de-route.md, montants masqués (scripts/feuille-de-route.mjs) ; le détail chiffré reste hors dépôt -->
# Plan de travail détaillé (21/12/2026, remplace la version courte de 10 h 47)

Règles de ce plan :
- Une action = un programme, un document ou un compte précis.
- Chaque action a un « fini quand » qu'un programme mesure. Validée = cochée ✅, jamais rouverte.
- Preuve = relevé de banque ou pièce (facture, contrat, avis). Papier du cabinet = seulement « à comparer ».
- Ce qui ne se prouve pas reste « à prouver » avec sa raison. Aucun choix au cas par cas : une règle écrite, testée.
- États : ✅ fait · 🔶 en cours · 🔁 déjà fait, à vérifier (pas à refaire : comparer à la banque ou à la pièce, puis cocher) · ⬜ à faire.
- Ordre : dans un bloc, l'ordre du document (les actions ajoutées après la relecture du 21/12 portent les numéros 55 et suivants, à leur place) ; les blocs indépendants (A, B, C, D) avancent en parallèle (question de Franck 21/12 10 h 28, un fil par bloc) ; une action dépendante attend celles qu'elle cite.
- Chaque action ⬜ a une date prévue (« prévu : jj/mm ») et, finie, sa date réelle ; tableau « travail pro » : docs/TABLEAU-PRO.md du dépôt (14 métriques, test bloquant).

Relecture : pro (21/12/2026, relecteur indépendant a8c9e5d9ebca13477, 3e relecture ; blocs A, E, F ; actions 77 à 79 ajoutées le 21/12 : a287212af85f3821f)

---------------------------------------------------------------
## A. APPARTEMENTS (LMNP) 2025 — 5 biens, 5 comptes de banque
### A1. Banque
1. ✅ Lire les 68 relevés 2025 (LCL, BRED, CA, SG, N26) en base.
   - Fini quand : somme des lignes = totaux imprimés, 68/68. Preuve : run robot [montant].
2. ✅ Soldes au 31/12/2025 des 5 comptes = soldes imprimés au centime, 5/5.
3. ✅ Carte CA à débit différé : 63 achats = 7 prélèvements « dépenses carte » au centime.
4. ✅ Relevé PayPal 2025 (33 versements Airbnb janv.-juin) : chercher dans les documents déjà rangés.
   - Fini quand : relevé trouvé et lu, 33/33 versements reliés ; sinon « à prouver : relevé PayPal 2025 absent » (aucune recherche sur site : ordre du 21/12 9 h 34).
### A2. Plateformes et gérants (ce qui entre)
5. ✅ Baltard (Montévrain) : 12 comptes rendus = 12 virements = FEC.
6. ✅ Cleerz (Courbevoie) : 12 factures = 12 virements = FEC.
7. ✅ Abritel : 10/10 versements reliés.
8. ✅ Loyers bureau Saint-Maurice (FCI, Chelsy) : 24/24.
9. ✅ Airbnb : 44/77 versements reliés à la banque.
   - Fini quand : 77/77 reliés, ou les 33 restants marqués « à prouver : relevé PayPal » (action 4).
10. ✅ Booking : 6 factures lues (juin à novembre) = FEC au centime ; versements en banque aussi en décembre.
   - Fini quand : facture de décembre trouvée dans les documents rangés, ou « à prouver » écrit avec la raison.
11. ✅ Poulet (Le Havre) : relier chaque compte rendu mensuel au virement LCL et au FEC.
   - Fini quand : 12/12 mois, écart 0 au centime, ou écart listé avec sa pièce.
12. ✅ Conciergerie d'Arles : [montant] « perçu » non détaillé.
   - Fini quand : détail trouvé dans les documents rangés et égal au centime, sinon « à prouver ».
### A3. Factures (ce qui sort) — 256 rangées, 111 reliées, 145 restantes
16. ⬜ (après 73) Règle de repli écrite (ordre de Franck 21/12) : dépense sans pièce ni règle = non déduite ; recette sans pièce = comptée. Faite en premier : les actions 13 à 15 l'utilisent. Prévu : 22/12.
   - Fini quand : code + test bloquant ; chaque ligne concernée listée « à prouver » avec la raison ; compteur des lignes en repli affiché.
13. 🔶 Relier les factures de gérants (Poulet, Baltard) aux lignes des comptes rendus (lot 35 relu « pro », en recette le 21/12) ; rejouée avec la règle 16 une fois en ligne. Prévu : 21/12.
   - Fini quand : chaque pièce des biens gérés = reliée à une ligne de compte rendu au centime par une règle nommée, OU « à prouver » avec la raison (liste fermée) ; 0 pièce sans statut ; compteur avant/après.
14. ⬜ Relire les 31 scans mal lus (OCR) avec le lecteur gratuit du robot. Prévu : 22/12.
   - Fini quand : 31/31 ont date + montant + fournisseur lus, OU « à prouver : illisible après OCR » ; reliés à la banque ou classés à l'action 15.
15. ⬜ Classer les 52 autres par règle fixe écrite (config/classement.json). Prévu : 22/12.
   - Fini quand : 52/52 = reliée à une ligne de banque au centime, OU « à prouver » avec la raison ; test bloquant « 0 ligne classée hors règle » créé ici ; 51 le reprend et ajoute le tableau règle ↔ test.
55. ⬜ Taxe de séjour (après 12) : collectée par la plateforme ou par Franck, jamais un loyer. Prévu : 22/12.
   - Fini quand : pour chaque bien × plateforme, « collectée par la plateforme » (lu sur le relevé de la plateforme) ou « collectée par Franck » (montant + reversement en banque) ; test « 0 taxe de séjour dans le 706 ».
56. ⬜ TVA LMNP (après 16) : location meublée exonérée sauf para-hôtellerie (CGI art. 261 D 4°). Prévu : 22/12.
   - Fini quand : chaque bien a un statut TVA écrit en config avec sa source ; test « 0 compte 445 en LMNP sauf bien assujetti prouvé ».
### A4. Prêts
17. ✅ Pauses 2025 prouvées : Arles (juillet), Le Havre (juin-juillet), Courbevoie (juil.-déc.), Montévrain (juil.-août).
18. ⬜ Arles et Le Havre : intérêts et capital 2025 refaits depuis les tableaux d'amortissement (avec pauses). Prévu : 23/12.
   - Fini quand : case 156 et case 294 recalculées = tableau de la banque au centime ; écart avec le cabinet listé.
19. 🔁 Montévrain : part du studio [montant] % (prouvée) appliquée au tableau ; base d'intérêts du cabinet listée comme écart. Prévu : 23/12.
   - Fini quand : intérêts studio = tableau × [montant] % au centime. Déjà prouvé le 20/12 : part [montant] % = lot 76 / attestation VEFA.
20. ⬜ Saint-Maurice : intérêts BRED 2025 (décembre impayé au 31/12 = dette), part privée selon le statut de 25. Prévu : 24/12.
   - Fini quand : intérêts = relevés BRED au centime ; part privée « à prouver » tant que l'action 25 l'est (aucune clé déduite).
21. ⬜ Assurances de prêt CACI (LCL) et CAAE (CA) : certificat qui nomme le prêt. Prévu : 23/12.
   - Fini quand : certificat trouvé dans les documents rangés, ou « à prouver ».
### A5. Liasse 2025 (234 cases + 2031) — départ mesuré : 27 justes
57. ⬜ À-nouveaux LMNP au 01/01/2025 (après 73, avant 22). Prévu : 22/12.
   - Fini quand : chaque compte ouvert au 01/01 = clôture du bilan 2024 déposé (FEC 2024 ou liasse 2024) au centime, N/N, programme.
22. ✅ Lot 34 : case à 0 sans aucune écriture = juste (bilan 2024 déposé, PCG art. 112-2), après 57. FINI le 21/12 : base-liasse:2025 après le robot Classement [montant] = 126 « prouvée » sur 234 (départ 27) ; vérifié contre le FEC et le bilan 2024 déposé, pas contre la banque.
   - Fini quand : règle écrite « case à 0 = juste si aucune écriture ni à-nouveau sur ses comptes ET case imprimée = 0 » ; compteur avant / après affiché par le programme (départ 27).
23. ⬜ Acquisitions 2025 (case 028/182), par composants. Prévu : 24/12.
   - Fini quand : 12/12 = facture + paiement au centime, ou « à prouver » par achat ; chaque immobilisation a composant, durée et source ; terrain = valeur de l'acte × part lue dans l'acte, non amorti (test) ; égal au FEC ou écart avec cause.
58. ⬜ Cessions et sorties d'actifs 2025 (après 23). Prévu : 24/12.
   - Fini quand : 0 crédit de notaire ou de vente non classé ; chaque sortie a son acte ; sinon « aucune cession » prouvé par la règle.
24. ⬜ Clôture : fournisseurs (408), produits à recevoir (séjours finis non versés), charges constatées d'avance, intérêts courus. Prévu : 24/12.
   - Fini quand : chaque compte de régularisation de l'appli = FEC cabinet au centime ou écart avec cause ; pièce trouvée ou « à prouver ».
25. ⬜ Saint-Maurice : part privée. Prévu : 24/12.
   - Fini quand : « à prouver » tant que les nuits Booking 2025 manquent (aucune clé déduite de nuits incomplètes) ; 33 % du cabinet affiché en comparaison seulement.
26. ⬜ Loyers (218), charges (242), impôts (244, CFE et taxe foncière par avis et par commune), intérêts (294), 230 et 262 : recalculés depuis A2, A3, A4. Prévu : 26/12.
   - Fini quand : chaque case = somme des lignes prouvées ; chaque avis CFE/TF 2025 lu = débit bancaire au centime ; reste listé avec la raison.
27. ⬜ Case 195 (dettes à plus d'un an) : anomalie du cabinet (plus grand que le total des dettes). Prévu : 26/12.
   - Fini quand : = capital restant dû à plus d'un an des tableaux de prêt au centime ; écart avec le cabinet listé.
28. 🔁 Dotations (case 254) : 93 lignes du tableau du cabinet recalculées = total du cabinet (fait le 13/12) ; reste à vérifier les achats de l'action 23. Prévu : 26/12.
   - Fini quand : dotation de chaque immobilisation recalculée en jours depuis l'action 23 = tableau du cabinet ou écart avec cause.
59. ⬜ Article 39 C : dotation déduite plafonnée, amortissements différés (après 28). Prévu : 26/12.
   - Fini quand : dotation déduite ≤ loyers − autres charges, calculée par le programme ; ARD au 31/12/2025 = ARD 2024 lus + différé 2025 ; = 2033-B et tableau déposés, ou écart avec cause.
60. ⬜ Déficits BIC non professionnels (10 ans, CGI art. 156 I 1° ter). Prévu : 27/12.
   - Fini quand : tableau par année d'origine lu sur la liasse ou l'avis 2024 ; imputation 2025 = cases déposées ; reste = report 2026 ; 0 ligne sans source.
61. ⬜ Statut LMNP ou LMP (CGI art. 155 IV) et affiliation SSI (CSS L613-1). Prévu : 27/12.
   - Fini quand : après 39 ; le programme calcule les deux tests depuis les recettes de A2 et les revenus d'activité du foyer 2025 lus sur la déclaration déposée et l'avis (action 39) ; écrit « LMNP/LMP » et « SSI oui/non » avec l'article ; valeur absente = « à prouver » ; test « 0 statut vide ».
62. ⬜ Formulaire 2031 (identification, régime, résultat fiscal, déficits). Prévu : 27/12.
   - Fini quand : chaque case imprimée de la 2031 déposée est dans la liste N, avec un statut.
77. ⬜ Journal en partie double de l'appli, LMNP 2025 (après 16 à 28 et 55 à 58 ; avant 63 et 71 ; FCI et Chelsy : actions 78 et 79). Prévu : 27/12.
   - Fini quand, chaque point mesuré par un programme et un test bloquant :
   - (a) choix de méthode écrit dans config/decisions-compta.json avec sa source et le verdict « pro » d'un expert-comptable indépendant (fiche docs/lots) : LMNP sans banque propre (méthode du cabinet, aucun 512 au bilan, contrepartie 108 de l'exploitant) : un compte 512 de passage par compte suivi, ouvert au 01/01 au solde du 31/12/2024 prouvé par la règle 7 du plan (relevé qui contient la date, mouvements après déduits ; page et ligne en source) contre 108 (journal à part des à-nouveaux) ; carte à débit différé : un compte d'attente par carte (achat : 6xx / carte ; débit mensuel : carte / 512), soldé à chaque débit, encours au 31/12 payé en 2026 sur un compte personnel = apport au 108 avec sa source, parts personnelles et quotes-parts privées (actions 19, 20, 25) au 108, solde de chaque 512 viré au 108 au 31/12 ; à-nouveaux = soldes de clôture du bilan 2024 déposé tels quels (action 57, PCG art. 112-2), affectation du résultat 2024 en OD du 01/01 à part avec sa source (comptes 10, 11, 12 comparés ensemble) ; méthode des créances et dettes passées à la clôture (action 24) avec sa source ;
   - (b) un seul programme construit les écritures depuis les faits en base (lignes de banque classées, une écriture par part d'entité avec Σ parts = ligne, carte à débit différé détaillée en achats ; pièces ; comptes intermédiaires des plateformes et gérants ; à-nouveaux de 57 ; OD des actions 16 à 28 et 55 à 58 ; 39 C de l'action 59 hors comptabilité, à la liasse), jamais depuis le FEC du cabinet ;
   - (c) tenue : liste fermée des journaux en config (un par compte suivi, à-nouveaux, OD, plateformes et gérants) ; numéro d'écriture croissant sans trou ni inversion, les premiers = reprise des soldes ; chaque écriture a une référence et une date de pièce (la ligne du relevé peut être la pièce), une date d'écriture dans l'exercice ; OD de clôture au 31/12 ; grand livre et balance produits (C. com. R123-173, R123-174 ; CGI art. 53 A et 54 ; CGI ann. II art. 38 quater) ;
   - (d) équilibre : chaque écriture et la balance au centime (Σ débit = Σ crédit) ; chaque ligne de banque de l'exercice dans les écritures (N/N, ou « à prouver » avec raison) ; solde de chaque 512 de l'appli = solde imprimé à chaque date d'arrêté de relevé, et au 31/12 solde avant le virement de clôture = solde de la règle 7 (rapprochement à [montant]) ; solde de chaque compte de plateforme ou de gérant au 31/12 = somme due lue sur la pièce, lettrée ;
   - (e) validation et intangibilité (PCG art. 921-3 et 921-4 ; BOI-BIC-DECLA-30-10-20-40) : brouillard puis validé, date de validation ; un journal validé est figé ; un fait nouveau après validation donne une écriture de correction, jamais une réécriture ; relancé deux fois = 0 écriture nouvelle ; période de clôture = l'exercice (PCG art. 921-4), le verrou de l'action 29 s'appuie sur ce mécanisme ;
   - (f) FEC 2025 de l'appli sorti de ce journal seul, marqué « FEC de contrôle, non transmissible » (la comptabilité 2025 déposée est celle du cabinet ; LPF art. L47 A, BOI-CF-IOR-60-40-20) ; contrôle complet du format : action 71 ; « pro » = relecteur indépendant (agent, rôle d'expert-comptable senior, non inscrit à l'Ordre), fiche docs/lots.
63. ⬜ FEC LMNP compte par compte (après 77). Prévu : 28/12.
   - Fini quand : chaque compte du FEC cabinet 2025 = appli au centime (débit, crédit, solde) ou « écart + cause » ; 0 écart sans cause. Règle écrite d'avance pour le choix 77(a) : les 512 de passage hors comparaison (cause « choix 77(a) ») ; 108 comparé en solde, et en débit et crédit après neutralisation des écritures de passage étiquetées (ouverture des 512, lignes personnelles, virement de clôture) ; comptes 10, 11, 12 comparés ensemble.
29. ⬜ FINI LMNP 2025. Prévu : 28/12.
   - Fini quand : le programme affiche J justes + P à prouver (raison d'une liste fermée) = N, E = 0 écart sans raison ; N lu sur la liasse et la 2031 déposées (page/case), jamais tapé ; exercice 2025 verrouillé (écritures validées non modifiables, test).
64. ⬜ Erreurs du cabinet sur 2025 (après 29). Prévu : 28/12.
   - Fini quand : chaque erreur du cabinet a son effet sur le résultat et sa voie (rectificative 2025 ou correction en 2026) ; liste remise au coordinateur.
---------------------------------------------------------------
## B. FCI 2025 (société à l'IS, TVA trimestrielle) — mesures réécrites le 21/12 (fil « Vérifier FCI et Chelsy 2025 »), v3 : relecture 1 « non » (19 remarques intégrées), relecture 2 « pro » (moyennes intégrées)
30. ✅ Relevés FCI 2025 lus en base. Un seul lecteur (compta/preuves/releves.js, complété par l'OCR des scans repris de api/_releves.js › lireReleveCA), un juge par type de document, un test du lecteur sur chaque format (PDF texte, scan + OCR) avant de cocher ; le nombre de scans parmi les 22 est écrit par le programme. Fini quand (chercher_base table soldes, domaine fci) :
   - relevés à soldes (22 ; si le relevé au 31/12 ou le livret n’imprime pas de mouvements, juge = solde imprimé seul, écrit) : ancien solde + crédits − débits = nouveau solde, Σ lignes = totaux imprimés, au centime ; numéros de relevé consécutifs sans trou (numéro non imprimé = continuité « à prouver » avec raison) ET nouveau solde = ancien solde du suivant (seule preuve d'un mois sans relevé ; la présomption « mois sans relevé = sans mouvement » de config/fci.json est retirée) ;
31. 🔁 Pièces FCI 2025 reliées à la banque, DÉBITS ET CRÉDITS. Prévu : 22/12 (estimation : action 30 mesurée ≈ 1 h de code + 1 h de relecture/recette/robot ; action 31 = 5 lots). Fini quand (tables pieces, liens, banque) :
   - nombre de lignes des relevés (débits + crédits) = reliées + « à prouver » avec raison ; 0 ligne sans statut ;
   - relié = montant au centime + vendeur ou client du libellé (table d'alias libellé → vendeur en config) ; paiement en plusieurs fois ou groupé : Σ des lignes = la pièce, lettrage écrit ; jamais le montant seul ;
   - pièces attendues aussi pour : prêt (tableau d'amortissement : capital, intérêts, garantie), Urssaf (appels ou échéancier, part de CSG déductible lue sur l'attestation), frais bancaires (relevé de frais) ;
   - crédits : facture de vente ↔ encaissement, coupon ↔ avis, intérêts ↔ relevé, apport ↔ ligne en face ;
32. 🔁 4 CA3 2025 (T1-T4) recalculées. Juge : CA3 déposées introuvables, donc écritures « TVA 03/06/09/12-2025 » du grand livre (comparaison) + débit DGFIP du relevé (preuve). Règles (CGI art. 269-2-c et 271) : FCI vend des services, TVA collectée due à l'ENCAISSEMENT sauf option pour les débits prouvée (mention sur la facture) (date du crédit, lettrage facture ↔ encaissement, TVA lue sur la facture) ; TVA déductible : services = date du débit sur le relevé, biens = date de facture, nature lue sur la pièce sinon « à prouver ». Fini quand, 7 cases × 4 trimestres = 28 : base HT taxable, TVA collectée, TVA déductible (avec OD « TVA sur frais » et « régul »), crédit reporté du trimestre précédent, TVA nette due, crédit à reporter, paiement (débit DGFIP = nette due au centime ; trimestre en crédit : « comparé au grand livre », pas prouvé par la banque, écrit) ; + total annuel collectée/déductible = 2033-D 374/378 ; « déposée introuvable » écrit sur chaque CA3. Prévu : 22/12 (estimation : action 30 mesurée ≈ 1 h de code + 1 h de relecture/recette/robot ; action 31 = 5 lots).
33. ⬜ Grand livre FCI 2025 du cabinet comparé compte par compte (FEC 2025 .txt absent : juge de comparaison = grand livre PDF). Fini quand : 98 lignes (89 généraux + 9 auxiliaires ; les 2 collectifs ne font que les répéter), chacune « égal au centime » (débit, crédit, solde) entre les ÉCRITURES DE L'APPLI (actions 30 à 32 quater, lignes prouvées seulement) et le cabinet, ou « écart » avec cause (banque, pièce, erreur du cabinet prouvée par pièce + règle, à prouver) ; 0 ligne sans cause. Prévu : 23/12 (estimation : action 30 mesurée ≈ 1 h de code + 1 h de relecture/recette/robot ; action 31 = 5 lots).
34. ⬜ Liasse FCI 2025 case par case. Valeurs calculées depuis les écritures de l'appli (lignes prouvées), jamais depuis les soldes du cabinet ; case imprimée = juge de comparaison, à l'euro. Fini quand le programme affiche « N sur N », N fixé dans un fichier de config relu AVANT le code de l'action : base 231 (2033-A 57, 2033-B 64, 2033-C cadres I-II 76, 2033-D cadre I 32, 2065 cadre C 2) + 2033-C cadre III plus-values 17 + 2033-D cadre II déficits 6 (982, 983, 984, 860, 863, 870) + cadre III 5 (325, 327, 374, 378, 381) + 2065 cadre C complet + 2033-E cases chiffrées (codes pris dans la notice 2033-NOT-SD) ; minimum 259. Chaque case : juste, ou « écart / à prouver » avec raison. Réintégrations et déductions de la 2033-B (quotes-parts de SCI, dépréciation de titres, amendes, abandons) : chaque ligne a sa règle (CGI, BOFiP) et sa pièce (comptes de la SCI), jamais recopiée de la page du bilan. Liste exacte des codes (notice 2033-NOT-SD : 982 bis/ter, 398/399, cadre I B et C de la 2033-D, 2065 cadre C compté une fois) fixée en config avant le code. Les chiffres tapés de config/fci.json (annee2025, liasse.annees.2025.balance) sont retirés du calcul (comparaison seulement). 2033-F, G (capital, filiales) : comparés au Kbis et aux statuts, hors N. Prévu : 24/12 (estimation : action 30 mesurée ≈ 1 h de code + 1 h de relecture/recette/robot ; action 31 = 5 lots).
78. ⬜ Journal en partie double de l'appli, FCI 2025 (après 30 à 32 quater ; avant 33, 34 et 71). Prévu : 29/12 (à confirmer par le fil FCI).
   - Fini quand : mêmes points (b) à (f) que l'action 77, avec un vrai 512 au bilan pour la société ; à-nouveaux = clôture du FEC 2024 de la société (action 32 ter) ; journaux de ventes, d'achats et de TVA en plus.
## C. CHELSY 2025 (société civile à l'IS, sans TVA) — réécrit le 21/12 (étape 0, fil « Vérifier Chelsy 2025 », v12 — relecture indépendante n° 12 : « pro », 21/12)
35. ✅ Relevés Chelsy 2025 lus en base, soldes justes. FINI le 21/12 : lot Chelsy-35 (relu « pro », recette [montant]) ; robot « Journal de banque » run [montant] : 22 relevés lus et chargés (courant 13, excédent 7, DAT 2 ; 7 lus par OCR), 0 écart ; jeu releves-chelsy complet, 0 à prouver ; soldes 31/12 prouvés 3/3 (= grand livre [montant], [montant], [montant]) ; ouvertures = « à nouveau » du grand livre ; 26 copies et scans = doublons (même lecture) ; 2e relevé 2026 courant lu en local (soldes justes) ; lignes : 42 lignes courant = 34 lignes [montant] du grand livre regroupées par date, 34/34 au centime ; 6 = 6 en [montant] ; autres entités : 12 loyers reçus au nom de Chelsy (BRED, SG) = 12 débits sur le relevé courant Chelsy, aucun compte oublié ; chaque entité a des lignes 2025 en base.
   - Fini quand (mesuré par le robot) :
     (a) 23/23 relevés lus (courant 12 + 2 de contrôle 2026, excédent 6 + 1, DAT 2) : ancien solde + crédits − débits = nouveau solde imprimé, et totaux imprimés, au centime ; relevé sans mouvements ni totaux imprimés (DAT possible) = juge solde imprimé seul, écrit (comme l'action 30) ;
     (b) chaîne sans trou : nouveau solde d'un relevé = ancien solde du suivant ; ancien solde du relevé n° 001 de 2025 = solde de clôture [montant] / [montant] du FEC 2024 au centime, ou écart égal, ligne par ligne, aux chèques de 2024 débités en 2025 et aux remises de 2024 créditées en 2025 ; DAT : solde [montant] d'ouverture = solde imprimé du relevé du 13/01/2025 corrigé des mouvements imprimés entre le 01/01 et le 13/01 ;
     (c) soldes au 31/12/2025, 3/3 avec statut (prouvé, ou à prouver avec raison) : [montant] (relevé n° 012 ; règle de l'appli : pièce de 2025 sans ligne de banque en 2025 = dette 401, soldée par la ligne de banque de 2026 (différence de présentation avec « 512 crédité à l'émission + chèque non débité au rapprochement », sans effet sur le résultat : listée « explique » si le cabinet fait autrement) ; chaque débit de chèque des relevés de janvier et février 2026 est classé « émis en 2026 », « émis en 2025 + pièce » ou « à prouver »), [montant] (nouveau solde du relevé du 30/11/2025 = ancien solde du relevé de février 2026, et aucune opération de ce relevé datée du 01/12/2025 au 31/12/2025, dates lues sur le relevé), [montant] (relevé DAT avec dates des mouvements ; sinon « à prouver ») ;
     (d) copies : même empreinte = écartée ; empreinte différente = ses lignes comparées au relevé numéroté (identiques = doublon, sinon écart listé) ; 6 scans passés à l'OCR : chacun « doublon du relevé n° x » ou « à prouver » avec raison, jamais « non lu » ;
     (e) sur toutes les lignes de banque en base, toutes entités (le programme affiche le nombre de lignes 2025 lues par entité ; les 5 comptes LMNP/perso sont en base depuis l'action 1, FCI depuis l'action 30 qui passe avant ; une entité à 0 ligne = l'action 35 n'est PAS cochée ; ligne au nom de Chelsy Invest sans IBAN imprimé = suivie si sa ligne inverse est sur un des relevés Chelsy, sinon « à prouver ») : aucune ligne (débit ou crédit) vers ou depuis un IBAN d'un RIB Chelsy rangé, ou un bénéficiaire au nom de Chelsy Invest, hors des 3 comptes suivis (sinon compte oublié = à prouver) ;
     (f) à comparer seulement : lignes 2025 = grand livre (34 lignes [montant], 6 lignes [montant]), soldes = grand livre.
36. 🔁 Chaque ligne de banque Chelsy 2025 reliée à sa preuve (fiches déjà lues, pas relues). Prévu : 21/12.
   - Fini quand : N/N lignes, N = nombre lu à l'action 35 (les 40 lignes du grand livre ne servent qu'à comparer), ont un statut : reliée à une pièce au centime, OU règle écrite et testée (frais = e-relevé de frais du mois, mois sans e-relevé = « à prouver » ; virement interne = ligne inverse de l'autre compte Chelsy ; intérêts = relevé excédent, DAT ou IFU), OU « à prouver » avec raison ; 0 ligne sans statut ; test bloquant « 0 ligne classée hors règle ».
37. ⬜ Grand livre Chelsy 2025 du cabinet comparé compte par compte (pas de FEC 2025 : le grand livre le remplace). Prévu : 22/12.
   - Fini quand : tous les comptes de l'UNION appli + grand livre (au moins 28 généraux + 2 fournisseurs) : débit, crédit et solde de l'appli = grand livre au centime, OU écart listé avec cause (explique / a-corriger avec pièce + article PCG/BOFiP/CGI / a-prouver) ; 0 écart sans raison ; total débits = total crédits ; résultat AVANT IS (produits − charges, hors 695 et 699x) de l'appli = celui de la plaquette ou écart avec cause ; un statut par SCI pour le juge fiscal des quotes-parts (« juge trouvé » ou « à prouver »), son montant étant reporté sur la 2033-B en 38.
38. ⬜ Liasse Chelsy 2025 case par case, avec l'IS 2025. Prévu : 22/12.
   - Fini quand le programme affiche « N sur N », N = taille de la liste de cases du MÊME fichier de config que la liasse FCI (action 34 : base 231 + 2033-C cadre III 17 + 2033-D cadres II 6 et III 5 + 2065 cadre C complet + 2033-E chiffrée ; au moins 259), relue avant le code ; seules les valeurs imprimées sont propres à chaque société. Test bloquant : FCI et Chelsy lisent la même liste ; N Chelsy = taille de la liste.
79. ⬜ Journal en partie double de l'appli, Chelsy 2025 (après 35, 36 ; avant 37, 38 et 71). Prévu : 29/12 (à confirmer par le fil Chelsy).
   - Fini quand : mêmes points (b) à (f) que l'action 77, avec un vrai 512 au bilan pour la société ; à-nouveaux = clôture du FEC 2024 de la société.
## D. PERSO 2025 (déclaration 2042) — réécrit le 21/12 (étape 0, fil « Vérifier ma déclaration perso 2025 », v5, relecture indépendante « pro » le 21/12)
39. ✅ Avis d'impôt 2025 lu en base (programme « lire puis ranger », par empreinte). FAIT le 21/12 : lot avis39 en ligne (main 968c11a, relecture « pro »), robot « Journal de banque » 2025, run [montant] : 26 champs lus, exigés 20/20, contrôles internes 5 justes / 0 faux, 0 écart avec l'ancienne saisie, 0 à prouver ; 2e passage (run [montant]) : déjà rangé, rien relu. 20 champs exigés (acomptes PS en deux : CSG-CRDS et PSOL ; déficit par année d'origine), liste dans config/perso.json papiersFiscaux.avis.attendus.
   - Fini quand : 19 champs lus dans le texte de l'avis et rangés en faits, 19/19 (revenus gérants, déduction 10 %, revenus fonciers nets, CSG déductible, revenu imposable, déficits LMNP déclarés, imputés, 2CK, impôt net, acomptes IR, avance, acomptes PS, remboursement et sa date, RFR, déficit 2020 à reporter, taux moyen, TMI, plafond PER) ; chaque champ trouvé une seule fois (sinon à prouver) ; 1 contrôle interne de l'avis juste (somme algébrique de toutes les lignes imprimées du bloc des revenus, du 1er revenu à « CSG déductible », = « Revenu imposable » imprimé) ; RFR seulement comparé (sa formule demande des réintégrations hors avis) ; écarts avec config/perso.json annee2025.avis listés pour comparaison seulement ; 2e passage = 0 relecture.
40. ⬜ Cases jugées par les sections A, B, C (à faire quand elles sont finies ; la 2042 rejouée du 08/12 sert de comparaison). Prévu : 29/12 (après 29, FINI LMNP prévu le 28/12, et la fin de B et C).
   - Fini quand (programme, « N sur 16 ») : chaque case a un statut juste / écart / à prouver, 0 sans statut.
41. 🔶 IFU, banque et papiers fiscaux lus en base et reportés. 41a FAIT le 21/12 : déclaration déposée lue en base (lot perso41a, main 15e432c, relecture « pro ») ; robot run [montant] : 16 cases exigées sur 16, 8 contrôles justes (payeurs = total = case), 0 à prouver ; 2e passage [montant] : rien relu. Reste 41b (IFU par banque) et 41c (2044, banque, 6DE, [montant], 2086). Prévu : 23/12 (rythme mesuré : action 39 = 1 jour de travail ; 41 a environ 2 fois plus de documents, dont l'OCR de l'IFU CA).
   - Fini quand (programme, « N sur M ») : le programme lit toutes les cases imprimées de la déclaration déposée et échoue si une case n'est ni dans l'action 40 ni dans l'action 41 ; chaque case de l'action 41 a un statut juste / écart / à prouver ; 0 sans statut.
---------------------------------------------------------------
## E. 2026 (sans papiers du cabinet : juge = banque + pièces + règles) — dates : relevés de décembre en janvier 2027, déclarations en mai 2027
65. ⬜ Action 0 du bloc E (après 75) : écrire les mesures précises avant tout code (liste et nombre exacts des relevés, comptes, cases par formulaire 2026 avec leur source, échéances 2027, définition de « juste »). Prévu : 29/12.
   - Fini quand : liste figée en config, relue « pro » ; échéances dans l'action 75 (seule source) ; chaque déclaration 2026 de chaque entité (2031/2033 LMNP, 2065/2033 FCI et Chelsy, 2572, CA3, DAS2, 2561, 2777, comptes au greffe, 2042) a en config son canal (EFI dans l'espace professionnel, partenaire EDI-TDFC nommé, ou saisie en ligne) avec sa source impots.gouv, l'accès à l'espace professionnel vérifié par SIREN en lecture seule, et le format produit par l'appli contrôlé par un test (chaque case de la liste N présente) ; l'envoi reste à Franck.
42. ⬜ LMNP 2026 : relevés des 5 comptes lus, soldes justes. Prévu : 15/01/2027.
   - Fini quand : relevés N/N lus ; solde de chaque mois = solde imprimé au centime ; réimport = 0 ligne.
66. ⬜ LMNP 2026 : à-nouveaux = bilan 2025 déposé, sans retouche (PCG 112-2 ; CGI art. 38-4 bis). Prévu : 15/01/2027.
   - Fini quand : chaque compte au 01/01/2026 = clôture 2025 déposée au centime ; chaque correction de 64 = écriture 2026 datée et sourcée ou rectificative 2025, jamais dans les à-nouveaux ; test.
43. ⬜ LMNP 2026 : chaque dépense = sa facture (même chaîne que A3). Prévu : 31/01/2027.
   - Fini quand : débits N/N avec statut (reliée au centime ou « à prouver » + raison).
76. ⬜ LMNP 2026 : recettes (modèle A2). Prévu : 31/01/2027.
   - Fini quand : chaque crédit 2026 des 5 comptes a un statut, N/N : relié à un relevé de plateforme ou à un compte rendu de gérant (brut et commission lus au centime), ou taxe de séjour (modèle 55), ou « à prouver » avec la raison ; nuits 2026 de Saint-Maurice prouvées par plateforme et clé calculée par le programme.
44. ⬜ LMNP 2026 : clôture et liasse calculées par l'appli, après 76. Prévu : 28/02/2027.
   - Fini quand : actions 16 à 28, 55, 56 et 58 à 62 rejouées (à-nouveaux = 66 ; contrôle du FEC = 71) par les mêmes programmes avec l'année en paramètre (prêts, assurances, quote-part Montévrain, TVA, taxe de séjour, CFE/TF, statut LMNP/LMP, cessions, 39 C, déficits, 2031), chacune N/N ; 0 action du modèle sans résultat 2026 ; J justes + P à prouver = N cases, 0 écart sans raison ; exercice verrouillé.
45. 🔁 FCI 2026 : FEC 2026 déjà fait (PR 92), relevés 2026 lus (D421), CA3 et calendrier TVA dans Ma journée ; à vérifier contre la banque. En deux temps : 45a puis 45b.
   - 45a, prévu le 10/01/2027 (avant l'échéance de la CA3 du T4 lue en 75). Fini quand : CA3 du T4 = écritures TVA de l'appli au centime ; facture électronique : statut de chaque entité (FCI, LMNP, Chelsy) = celui que donne la source citée en config (CGI art. 289 bis et calendrier de la réforme), sinon « à prouver » ; toute entité soumise à la réception : plateforme agréée nommée en config et au moins 1 facture reçue par elle et lue par l'appli ; échéances d'émission inscrites en 75.
   - 45b, prévu le 15/04/2027. Fini quand : modèle du bloc B (relevés N/N, débits et crédits N/N, cases N/N) ; chaque acompte et le solde d'IS = débit DGFiP au centime et = calcul sur l'IS de référence ; rémunération du gérant (641/644) = bulletins ou DSN ; DAS2 et 2777 = écritures ; dividendes et IFU 2561 = décision d'AG ; échéances lues en 75.
46. 🔁 Chelsy 2026 : FEC 2026 déjà fait (PR 92) ; à vérifier contre la banque ; liasse à faire. Prévu : 31/01/2027.
   - Fini quand : modèle du bloc C (relevés N/N, lignes N/N, cases N/N) ; IS 2026, AG, IFU si distribution.
47. ⬜ Perso 2026 : 2042, 2044, 2042 C PRO calculées, après 44, 45b et 46. Prévu : 30/04/2027.
   - Fini quand : modèle du bloc D, cases N/N ; format de dépôt (saisie ou EDI) écrit avec sa source.
---------------------------------------------------------------
## F. OUTIL FINI (écrans, robots, sécurité, mises à jour)
67. ⬜ Action 0 du bloc F : inventaire de l'existant (fichiers api, écrans, robots, outils du connecteur) avec « gardée / refaite / abandonnée » et la raison. Prévu : 22/12 (en parallèle).
   - Fini quand : inventaire en config ; test qui échoue si un fichier ou un outil manque ou n'a pas de statut ; « abandonnée » = robot désactivé ou fichier retiré, vérifié par le programme.
68. ⬜ Tableau « travail pro » (14 métriques, demande de Franck 21/12 10 h 35) : docs/TABLEAU-PRO.md généré par scripts/tableau-pro.mjs. Prévu : 21/12.
   - Fini quand : en ligne ; test bloquant « métrique rouge sans raison écrite » ; une action ✅ qui change fait échouer la recette.
69. ⬜ Métriques du tableau lues dans la base (rapprochement par compte et par mois, débit = crédit, doublons, lignes avec pièce ou « à prouver », compteur non régressif, robots, sauvegarde). Prévu : 23/12.
   - Fini quand : les métriques 10 à 14 sont mesurées par programme (plus « non mesuré ») et mises à jour par le robot de nuit.
70. ⬜ Source de vérité unique : REFERENCE et feuille de route dans le dépôt, sans montants ; CLAUDE.md, lire_en_premier et les skills les citent. Prévu : 23/12.
   - Fini quand : test bloquant qui vérifie ces renvois ; copie du dépôt (docs/FEUILLE-DE-ROUTE.md) = cette version sans montants, différence vide hors montants.
48. ⬜ Écran « X justes sur Y » par entité et année ; un clic sur un chiffre = ligne de banque + pièce. Prévu : 05/01/2027.
   - Fini quand : chaque case de chaque liasse s'ouvre sur sa preuve en moins de 5 s (test d'écran).
49. 🔁 Écrans existants (sous-partie de l'inventaire 67). Prévu : 05/01/2027.
   - Fini quand : chaque écran marqué « gardée » dans l'inventaire s'ouvre en production, test d'écran vert, N/N.
50. ⬜ Robot de nuit : relit seulement le nouveau, refait les calculs, compteur à jour. Prévu : 05/01/2027.
   - Fini quand : 7 passages réussis de suite, compteur ≥ la veille, 0 erreur dans les journaux, durée de chaque passage ≤ budget en minutes écrit en config, lue dans le journal du robot, et l'alerte de contrôle (panne injectée) reçue en moins de 24 h.
51. ⬜ Tests bloquants : 2025 refait = compteur gelé ; un test par règle ; « 0 ligne classée hors règle » (créé en 15, repris ici). Prévu : 29/12.
   - Fini quand : la recette refuse toute baisse du compteur ; tableau règle ↔ test sans trou.
71. ⬜ FEC conforme (LPF art. A47 A-1) pour LMNP, FCI et Chelsy : 2025 prévu le 05/01/2027 ; 2026 prévu le 31/03/2027, après 44, 45b et 46.
   - Fini quand : contrôle des 18 colonnes, ordre chronologique, numérotation continue, équilibre par écriture et par journal ; 0 erreur.
52. ⬜ Sécurité : aucun montant, relevé, nom ou numéro de compte dans le dépôt public ; banques et impôts en lecture seule. Prévu : 23/12 (scan), reste le 29/12.
   - Fini quand : contrôle automatique en recette vert ; scan de tout l'historique git = 0 donnée réelle en clair, ou dépôt privé (accord de Franck) ; remède écrit avant le scan (dépôt privé ou historique réécrit, puis secrets changés ; accord de Franck demandé une seule fois, sous forme de choix) ; contrôle RLS Supabase à 0 erreur ; secret des empreintes sauvegardé.
72. ⬜ (partie de 52) Fichiers config sans montants ni noms (config/fci.json et autres ; règle 25 de REFERENCE, signalé par le fil FCI le 21/12). Prévu : 29/12.
   - Fini quand : 0 montant et 0 nom de personne dans config/ du dépôt, contrôlé par un test bloquant ; les valeurs déplacées en base.
73. ⬜ Sauvegarde et restauration, avant les écritures de masse des blocs A, B, C. Prévu : 22/12.
   - Fini quand : la dernière sauvegarde restaurée dans une base de test, le juge 2025 rejoué, compteur identique ; refait tous les 7 jours (métrique 14).
74. ⬜ Conservation des pièces (C. com. L123-22 : 10 ans ; LPF L102 B : 6 ans). Prévu : 05/01/2027.
   - Fini quand : chaque pièce liée a son empreinte et une copie archivée ; le test relit l'empreinte, 0 écart.
75. ⬜ Calendrier des obligations 2027 dans Ma journée (2031, 2033, 2065, 2572, CA3, 2561, 2777, DAS2, AG et greffe, CFE, taxe de séjour, 2042, déclaration d'occupation « Gérer mes biens immobiliers », e-reporting FCI s'il s'applique), avant 65 et 45a. Prévu : 28/12.
   - Fini quand : chaque déclaration produite par l'appli a une échéance sourcée ; test.
53. ⬜ Mises à jour : nouvelle loi ou nouveau format de relevé = règle + test. Prévu : 05/01/2027.
   - Fini quand : chaque taux ou seuil fiscal est en config avec article et date ; un test refuse une règle sans source ; un exemple de nouveau format de relevé passe le lecteur.
54. ⬜ FINI L'APPLI. Jalon « 2025 vérifié » (A à D cochés) : prévu à la plus tardive des dates de 29, 34, 38 et 41 (les fils B, C, D donnent une date « Prévu » par action ; date provisoire 31/12 d'ici là). Jalon « 2026 produit » (E) : prévu le 30/04/2027. Fin : jalon 2026 + 30 passages du robot (≈ 30/05/2027).
   - Fini quand : A à F cochés, 30 passages du robot de nuit réussis de suite, tableau « travail pro » 14/14 vert.