Verdict : pro

Lot FCI-71h (étape 71, 24/12/2026) : FEC brouillard de Chelsy, libellé PCG pour les comptes créés par la config du notaire (compte associé, natures, correction ; jamais le compte du notaire ni celui du cabinet), seulement quand ni le FEC N-1 ni le grand livre n'en donnent. compta/faits/journal-entite.js › comptesCreesNotaire ; compta/preuves/forme-fec.js (forme-fec-7) ; config/journal-entites.json › libelles_pcg.

Base : f0ca762ea3207ac1c5345307a49737644d54b97f
Relu : bcdf04f9927fce54b5d4cfb26e188d022b2e99bd

Avis avant code : agent a7415826890b59648, « pro » (455100 = libellé lu du compte 455, fonction unique protégée, cas ajoutés).
Relecture du code : agent a52e5f43a1e15e12b, indépendant, lecture seule : 0 GRAVE, 0 MOYEN. Ordre gardé (renuméroté, FEC N-1, ambigu, grand livre, PCG) ; fonction protégée contre une config mal formée ; libellés mot pour mot ; aucune boucle d'import ; FCI et location meublée inchangés ; 75 tests verts ; aucun nom réel.
FAIBLE gardés : forme-fec charge journal-entite.js (plus lourd, sans boucle) ; texte officiel ANC à relire ; 622600 compté comme créé sans libellé PCG (cas prévu).

Essais : docs/essais/LOT-FCI-71h.json (base réelle : les 4 lignes sans libellé sont 622700, 635800 ×2 et 678000 ; 455100 garde son libellé du FEC N-1).
