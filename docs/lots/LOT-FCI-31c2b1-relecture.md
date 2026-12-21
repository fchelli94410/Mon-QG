Verdict : pro

Lot FCI-31c-2b-1 (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-31c2b.md v3 « Lot 31c-2b-1 », relu « pro ») : famille 7 (virements de notes de frais au gérant) reliée au document du dossier FRAIS de l'exercice. compta/faits/frais-entite.js : mois et forme (note ou relevé de km) lus sur le libellé net du virement, seulement après un mot repère (frais, km, kilometrique), jamais déduits de la date ; document contrôlé de même forme et même mois imprimé, total imprimé = montant au centime, candidat unique des deux côtés ; statut toujours « à prouver » (justificatifs ligne à ligne, carte grise et relevé de compteur non reliés), raison fermée, preuve = clé du document ; documents contrôlés sans virement listés « sans ligne » (jamais un document candidat). api/_compta_faits_documents.js › fraisControles ; branchement dans le classement (banque-entite-5, compteur notes_reliees) ; journal du robot. FAIBLE de 31c-2a repris (en-tête : montant après le mois jamais une année ; date de tableur « 45000.0 » ; texte déplacé w:moveFrom non lu ; lecteur note-frais-v3).

Base : 32d5d25f15b2f5d01ee3566b30534098366ade3a
Relu : edee35f4a8bb40a2fb23be2cccd15003a3ca76d1

Relecture 1 : agent a3b08ad44e19ce340 (Sonnet), « pro », 1 MOYEN (une ligne à plusieurs candidats ne comptait pas pour eux : un document candidat de deux lignes pouvait être relié à l'une) corrigé dans edee35f4 avec son test ; FAIBLE : forme lue sur tout le libellé (corrigé : à partir du mot repère) ; version de lecteur différente = aucun document (non bloquant) ; forme d'un document à prouver lue dans le nom ; document contrôlé sans mois invisible.
Relecture 2 : agent afded074850dfcc09 (Sonnet), « pro », 0 GRAVE, 0 MOYEN : correction vérifiée sur 5 essais (ordre inversé, 3 lignes et 2 documents), compteurs et sans ligne justes, autres familles inchangées.
npm test sur cd5c4928 : 5 576 tests, 0 échec ; tests du lot relancés après la correction : 0 échec.
