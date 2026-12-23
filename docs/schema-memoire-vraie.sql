-- Mémoire et discussions telles qu'elles sont dans la vraie base, lues le 23/12/2026 (pg_indexes, information_schema) : colonne de
-- recherche calculée et index compris. Sert seulement à la base d'essai de scripts/essai-allegement.mjs (restaurer, mesurer).
-- Différence voulue : Postgres 16 au robot, 17 en vrai ; ordre des textes de la base d'essai non français (sans effet sur les tailles).
create schema if not exists extensions;
create extension if not exists unaccent schema extensions;
create extension if not exists pg_trgm schema extensions;
create function public.qg_immutable_unaccent(text) returns text language sql immutable parallel safe strict set search_path to 'public', 'extensions'
  as $f$ select extensions.unaccent('extensions.unaccent'::regdictionary, $1) $f$;
create table public.qg_memoire (
  id text primary key, source text not null, titre text not null default '', texte text not null default '', personnes text not null default '',
  quand timestamptz, lien text, meta jsonb not null default '{}', maj timestamptz not null default now(), fiche_id text, lien_score real, refs text not null default '',
  tsv tsvector generated always as (
    setweight(to_tsvector('french'::regconfig, public.qg_immutable_unaccent(coalesce(titre, ''))), 'A') || setweight(to_tsvector('simple'::regconfig, public.qg_immutable_unaccent(coalesce(personnes, ''))), 'A')
    || setweight(to_tsvector('simple'::regconfig, public.qg_immutable_unaccent(coalesce(refs, ''))), 'A') || setweight(to_tsvector('french'::regconfig, public.qg_immutable_unaccent(coalesce(texte, ''))), 'B')) stored
);
create table public.qg_discussions (
  id text primary key, titre text not null default '', resume text not null default '', faits jsonb not null default '[]', echanges jsonb not null default '[]',
  sujets text not null default '', debut timestamptz not null default now(), maj timestamptz not null default now(), origine text not null default 'claude'
);
create index qg_discussions_maj on public.qg_discussions (maj desc);
