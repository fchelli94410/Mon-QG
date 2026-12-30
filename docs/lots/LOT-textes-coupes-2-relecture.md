Verdict : pro

Lot textes-coupes-2, relu par l'agent aff35b128e7374f0c (indépendant de l'auteur, lecture seule), le 29/12/2026.
Base : c3118b77ffd1958d8c4dfd4fe9b2c9132023d1aa
Relu : ef7331dfe83031c72cac958aa6b364085ef1ee04

GRAVE : 0. MOYEN : 0.

FAIBLE :
1. api/_pj.js (marqueCoupe) : un texte OCR court de 4000 caractères exactement, non coupé, est rangé incomplet ; sens prudent.
2. tests/textes-coupes-2.test.js : la branche couche texte avec OCR vraiment coupé n'est prouvée que par marqueCoupe seul ; l'OCR en échec est prouvé de bout en bout dans les deux modes.
3. api/_compta_base.js (garderTextes) : une rétrogradation compte dans « gardes » comme une écriture.
4. Limite écrite dans la fiche : textes d'origine texte rangés complets avant le lot (couche texte + OCR en échec) ni réparés ni rétrogradables ; api/_compta_fait_lu.js:37 les prend comme vrai texte.
5. Fiche et essais citent un nom de bien et 4 caractères d'une empreinte ; aucun montant, rien de réel dans le code.

Vérifié : marqueCoupe n'écrase aucun champ ; lus[] de lirePJ recopie les marques ; api/_compta.js:238 refuse toujours la branche, seul le message change quand l'OCR est coupé ; lecteurs de complet (_compta_base.js:477, _compta_journal_entite.js:252, _compta_faits_entite.js:147, _compta_fait_lu.js:37) sans régression ; robot non modifié ; masquage sans effet sur les en-têtes de page ; rétrogradation une seule fois, texte gardé ; api/_compta_base.js à 700 lignes, garde-fous vert ; 18 cas des essais mot pour mot ; 166 tests voisins verts ; les tests échouent si la correction est retirée.
