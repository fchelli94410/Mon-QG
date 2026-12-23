Verdict : pro

base : 8cb128cfc25ea2d8fddee71bb6adada9b47a549c
relu : 1c86953f589cac6ec377266b9ac431232b65e70b

Relecteur : agent indépendant (23/12/2026), dans une copie à part.

GRAVE : aucun.

MOYEN
- api/_config.js:25 : ce point et deux lectures de perso.json posent les valeurs ; d'autres réglages sont lus directement ailleurs (api/_compta_faits_taxe.js, api/_suivi.js…). Avant de lister un autre fichier que perso.json, ses lectures directes passeront aussi par poser(), avec le test 72a-9 élargi à ce fichier. À faire au lot qui listera ce fichier ; la liste est vide dans ce lot.
- config/prives.json est vide : la preuve en ligne avec l'empreinte est impossible tant que l'utilisateur n'a pas accepté l'écriture en base ; dit « fait : false » dans la fiche de fin.

FAIBLE
- vercel.json : la commande de construction n'a jamais tourné sur Vercel ; à contrôler à la mise en ligne.
- api/_prive.js:43 : une ligne au journal à chaque réveil. api/_prive.js:29 : une clé qui contient un point ne peut pas être listée.

Essais du relecteur : 25 sur 25, types et style sans erreur ; écriture impossible : la construction continue ; base ou clé invalide : ni valeur ni clé au journal ; aucun cycle d'import. Essayé avec Node 22, pas 24.
