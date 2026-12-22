Verdict : pro

Lot FCI-B3-78a5a (22/12/2026) : attestation de paiement de cotisation d'un assureur (n° d'adhésion de 12 à 20 chiffres, ligne juste après « Adhésion », lignes « jj/mm/aaaa M € », total) lue par releve-assureur-v2 ; famille 4 de banque-entite-10 : « CONTRAT » non précédé d'une lettre immédiatement suivi du n° reconnu, −Σ des lignes = total imprimé au centime, sinon tout le groupe à prouver.

Base : e59ebea7fc89a6511d684275294800c02bba3591
Relu : e0996358e514469b7721aecd1814d7eaaa70ec78

Plan : /mnt/project-files/refaire-zero/fci/plan-B3-78a5a.md, relu « pro » (agent af1722d63db84cced), MOYEN intégrés en v1.1.
Code, relecture 1 (agent aaf24190b455218b8) : « pro », 0 GRAVE ; MOYEN : n° reconnu par préfixe sans borne de fin, risque réel à 8 chiffres → corrigé (borne basse 12 chiffres au lecteur, au libellé et au motif de config, limite écrite dans la règle, test 78a5a-6). FAIBLE : espace insécable avant « € » refusée (échoue sans risque) ; dates d'effet non comparées aux dates de prélèvement (limite commune à la v1) ; titre de test corrigé.
Code, relecture 2 (agent af598e5328e690427) : « pro », 0 GRAVE, 0 MOYEN ; FAIBLE : plan à mettre à jour (12 chiffres), préfixe de 12 à 15 chiffres reconnu (limite écrite, total au centime exigé).
Vérifié en local sur le texte pdftotext -layout de la vraie pièce (hors dépôt) : lue sans réserve, 6 versements, total = somme.
Relecture 3 (agent a898e7ca6e69fe256) : « pro » ; commit e0996358e514469b7721aecd1814d7eaaa70ec78 ne retire que du texte _source de config/lecteurs.json (conflit avec main), version releve-assureur-v2 inchangée, fusion avec main sans conflit, tests ciblés verts.
