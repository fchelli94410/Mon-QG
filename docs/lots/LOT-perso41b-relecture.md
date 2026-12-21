Verdict : pro

Lot perso41b (action 41b de la feuille de route « refaire de zéro », section D) : les IFU de chaque banque, rangés dans
OneDrive, sont lus une fois par le robot « Journal de banque » (pdftotext -layout, OCR en colonnes si le PDF est un scan),
rangés en faits (compta/faits/ifu.js, lecteur ifu-v1, un lecteur de mise en page par fichier réglé dans config/perso.json)
puis jugés contre les informations connues de l'administration de la déclaration déposée (jeu « declaration », lot 41a) :
par case 2DC/2TR/2BH/2CK et par payeur (SIRET), IFU arrondi à l'euro = montant déclaré ; payeur sans IFU = à prouver ;
IFU non nul absent de la déclaration = écart. Échange serveur par lots de PDF bornés (api/_compta_faits_avis.js, sorte ifu).

Base : 15e432c62dfd51f981439492d6a9604c746d1de1
Relu : 63a44f48832efde4ac0bd3a504b46eb20f177fa0

Dix relectures indépendantes (agents a35f81ea7bd287da7, a0923865df09b3ff4, acc9a628059de29f9, a13c42c764ca56059,
ad7edd767c81c0456, a15c3354c6a1586f9, a7d15c552a88f001b, a921ab368a057993b, aecb579e0dc540b85, a0f01d5b077cf8378).
Les neuf premières « non » : tous les GRAVE et MOYEN corrigés avec un test chacun (rien lu n'est jamais une preuve, garde
des montants hors lecteur, déclaration douteuse, payeur douteux, lots de PDF bornés, formats de montant). Dixième relecture
sur tout le diff : 0 GRAVE, 0 MOYEN, 2 FAIBLE (« code ou code » suivi d'un montant entier égal à un numéro d'imprimé ;
« No 2042 » d'OCR non retiré, faux doute sûr). Tests ifu/declaration/avis : 39 réussis, 0 échec. Sur les 6 IFU réels de
2025 (essai local, hors dépôt) : aucun faux doute, 4 à prouver attendus (payeur sans IFU, IFU qui n'imprime pas 2BH).
Après fusion automatique de origin/main : marques « // inventé » ajoutées aux montants inventés des tests et aux exemples des
commentaires (commits 277f311 et 63a44f4, aucun code changé), relues par l'agent af57309948262bf23 : pro.
