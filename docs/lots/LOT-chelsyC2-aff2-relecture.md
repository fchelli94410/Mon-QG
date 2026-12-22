Verdict : pro

Lot C2-AFF2 : 2e modèle de PV (décisions de l'associé unique) lu par programme, réglé par entité (pieces.<E>.jur.modele_pv, défaut « resolutions », inconnu ou vide = à prouver), et affectation N-1 en euros entiers acceptée seulement pour une ligne unique « en totalité » (résultat d'ouverture au centime). Plan refaire-zero/chelsy/plan-c2-aff2.md v2 relu « pro ».

Base : 2d7c971fbb99e09f1dfecd1869dbc334acd90682
Relu : 9303b6a532c4658be960c8b3216d9975b6378fb7

Relectures indépendantes (Sonnet) :
1. « non » : fin coupée au milieu d'une décision, distribution dans le préambule, non-adoption acceptée (GRAVE) ; sorties d'argent non listées, titre en minuscules absorbé (MOYEN) ; modèle non texte avec repli (FAIBLE). Tout corrigé et testé (AFF2-5, AFF2-6).
2. « pro » avec MOYEN : variantes de prélèvement, versement, restitution, réduction du capital, de non-adoption (différée, renvoyée, caduque, suspendue) ; titre en minuscules suivi de deux-points ; modèle vide. Corrigé et testé (AFF2-7).
3. « pro » avec MOYEN : régression (« prélever sur les disponibilités », « décident de verser ») ; corrigé et testé.
4. « pro », 0 GRAVE, 0 MOYEN (sur f5f7cd585e229ef4735ab165d362f5f258893647). Dernier commit 9303b6a532c4658be960c8b3216d9975b6378fb7 : seule la marque « // inventé » ajoutée en fin d'une ligne de texte de test (contrôle des montants), sans effet sur le code ; tests verts.

FAIBLE reportés (refus prudents ou limites déclarées) : plus de 6 mots entre « prélever » et « sur » vers une cible non listée ; « n'a pas pris cette décision » non vu comme rejet ; dans la décision d'affectation, un versement sans devise ni mot listé ; « la rémunération sera versée » et « le solde est reporté » refusés (prudent) ; extrait annexé après la fin ignoré.

Vérifié : les deux PV réels (modèle 1 Chelsy, modèle 2 FCI) lisent sans refus ; tests chelsy, fci, cartographie, garde-fous : 597 réussis, 0 échec ; tsc sans erreur. Source de l'affectation : PCG (règlement ANC 2014-03 modifié) art. 1211-10 ; C. com. L. 223-31 (associé unique, décisions consignées dans un registre).
