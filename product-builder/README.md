# Product Builder

Application séparée de Mon QG : guide une mission de product builder, étape par étape (A, B, C, D, E, F, Interfaces).

- `index.html`, `app.js`, `style.css` : les écrans (accueil, mission, étape en cours).
- `etapes.js` : questions, livrables et points à cocher, repris des pages Notion.
- `stockage.js` : données (dans le navigateur pour l'instant, Supabase ensuite).
- `livrables.js` : brouillon des livrables (Claude à brancher après accord).
- `supabase/schema.sql` : base en ligne prête, pas encore créée.

Tester sur l'ordinateur : `npx serve product-builder` puis ouvrir l'adresse affichée.
