-- Mémoire totale de Mon QG : table qg_memoire (Supabase / Postgres).
-- Écrit le 04/12/2026 : la table existait dans la base mais n'était décrite dans AUCUN fichier du dépôt
-- (écart relevé à l'audit des bonnes pratiques, docs/BONNES-PRATIQUES.md).
-- Colonnes reconstituées depuis le code qui la lit et l'écrit (api/_souvenirs.js, api/_coeur/guichetProd.js).
-- Tout est « if not exists » : relancer ce fichier ne casse rien et n'efface rien.
-- À exécuter dans Supabase › SQL Editor (gratuit). Contrôle après coup : requêtes « Vérification » en bas.

create table if not exists qg_memoire (
  id text primary key,          -- préfixe = nature : 'mail:<id Graph>', 'fichier:<id OneDrive>', 'fiche:…', 'tache:…', 'journal:…', 'discussion:…'
  source text not null,         -- mail_recu | mail_envoye | mail_pub | fiche | tache | journal | relance | document | discussion
  titre text,
  personnes text,
  texte text,
  quand timestamptz,
  lien text,
  meta jsonb not null default '{}'::jsonb,   -- ex. { dossier } pour un fichier, { type, clos } pour journal / fiche
  refs text,
  fiche_id text,                -- fiche du sujet à laquelle l'élément est rattaché
  lien_score real,
  maj timestamptz,
  tsv tsvector                  -- texte indexé pour la recherche plein texte (lu par qg_chercher) ; colonne vue dans la base le 04/12
);

-- Règle d'identifiant (verrouillée par tests/souvenirs-pagination.test.js) : tout fichier OneDrive a un id « fichier:… ».
-- La recherche des fichiers d'une année lit la tranche [« fichier: » ; « fichier; »[ de la clé primaire : aucun index
-- de plus n'est nécessaire pour que l'écran « Ce qui manque » réponde (correction 04/12 de la coupure 57014).

-- Index utiles (sûrs à créer, n'effacent rien ; « concurrently » = la base reste utilisable pendant la création) :
create extension if not exists pg_trgm;
create index concurrently if not exists qg_memoire_source_quand on qg_memoire (source, quand desc);
create index concurrently if not exists qg_memoire_fiche on qg_memoire (fiche_id) where fiche_id is not null;
-- « titre contient 2025 » (ilike '%2025%') sur les fichiers : index trigrammes, limité aux documents.
create index concurrently if not exists qg_memoire_doc_titre_trgm on qg_memoire using gin (titre gin_trgm_ops) where source = 'document';

-- Discussions avec Claude gardées par l'outil « retenir » (api/_souvenirs.js, retenirDiscussion).
-- Table vue dans la vraie base le 04/12 par le contrôle « schéma de la base » ; noms des colonnes vérifiés chaque nuit,
-- types déduits du code qui l'écrit.
create table if not exists qg_discussions (
  id text primary key,          -- identifiant de la discussion (ex. d20261204-…, fil-…)
  titre text,
  resume text,
  faits jsonb not null default '[]'::jsonb,     -- liste de faits retenus (120 au plus)
  echanges jsonb not null default '[]'::jsonb,  -- [{ quand, franck, claude }] (200 au plus)
  sujets text,
  debut timestamptz,
  maj timestamptz,
  origine text                  -- claude | appli
);

-- Petite table d'état (curseurs de synchro, objectifs de dossiers…) : décrite aussi dans docs/schema-coeur.sql.
-- 15/12 (D204) : clés « listefichiers » (liste des fichiers des années récentes, compressée) et « listefichiers:+:<id> »
-- (fichier écrit ou effacé depuis), écrites par api/_fichiers_annees.js.
create table if not exists qg_etat (
  cle text primary key,
  valeur jsonb not null default '{}'::jsonb,
  maj timestamptz not null default now()
);
-- C186 (22/12) : « cle like 'prefixe:%' » relisait les 29 000 lignes à chaque appel (la clé primaire suit l'ordre français, pas utilisable
-- pour un début de clé). Environ 3 Mo. Retour en arrière : drop index concurrently qg_etat_cle_debut;
create index concurrently if not exists qg_etat_cle_debut on qg_etat (cle text_pattern_ops);

-- Fonctions appelées par le code. Leur signature (nom et paramètres) est comparée à la vraie base après chaque mise
-- en ligne et chaque nuit (api/_schema.js FONCTIONS, contrôle « schéma de la base ») : tout écart = alerte.
-- Texte complet de qg_chercher et qg_sujet : docs/fonctions-memoire.sql (copié de la vraie base le 04/12).
-- create or replace function qg_chercher(q text, sources text[], depuis timestamptz, jusqua timestamptz, limite int)
--   returns table (id, source, titre, personnes, quand, lien, extrait, meta, score) : recherche plein texte, plus récents d'abord
-- create or replace function qg_sujet(q text, fid text)
--   returns jsonb : fiche + tâches ouvertes + relances + mails reliés + journal + discussions d'un sujet
-- Vues dans la base le 04/12 (pas appelées par le code du dépôt aujourd'hui) :
-- create or replace function qg_immutable_unaccent(text)
--   returns text : enlève les accents (version « immutable », utilisable dans un index ou la colonne tsv)
-- create or replace function qg_enregistrer_discussion(j jsonb)
--   enregistre une discussion dans qg_discussions
-- create or replace function qg_compte()
--   nombre de lignes de la mémoire
-- create or replace function qg_definitions()
--   returns jsonb { nom: texte complet } des fonctions qg_* : comparé chaque nuit à docs/fonctions-memoire.sql (créée le 04/12)
-- create or replace function qg_alleger_mails(ids text[], limite timestamptz, envoyes_depuis timestamptz, ecrire boolean)
--   returns jsonb (nombres) : retire le texte des vieux mails donnés (lot mails-texte-1, 23/12) ; serveur seulement
-- create or replace function qg_mails_cites(morceau integer)
--   returns jsonb : lignes qui citent un mail (identifiants, numéros, titres), par morceau (lot mails-vieux-1, 23/12) ; serveur seulement
-- create or replace function qg_effacer_mails(ids text[], cites text[], titres text[], limite timestamptz, envoyes_depuis timestamptz, ecrire boolean)
--   returns jsonb (nombres) : efface les vieilles copies données, sans dossier et non citées (lot mails-vieux-1, 23/12) ; serveur seulement

-- Vérification
-- select count(*) from qg_memoire where id >= 'fichier:' and id < 'fichier;';             -- nombre de fichiers
-- select count(*) from qg_memoire where source = 'document' and not (id >= 'fichier:' and id < 'fichier;'); -- doit valoir 0
-- explain analyze select id from qg_memoire where id >= 'fichier:' and id < 'fichier;' and source = 'document'
--   and (titre ilike '%2025%' or titre ilike '%2026%') order by id limit 500;            -- doit utiliser qg_memoire_pkey
