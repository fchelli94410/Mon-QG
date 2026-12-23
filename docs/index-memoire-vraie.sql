-- Index de la vraie table qg_memoire, lus le 23/12/2026 : créés après le chargement (scripts/essai-allegement.mjs), en plus de la clé.
create index qg_memoire_quand on public.qg_memoire (quand desc);
create index qg_memoire_source on public.qg_memoire (source, quand desc);
create index qg_memoire_fiche on public.qg_memoire (fiche_id, source, quand desc);
create index qg_memoire_parent on public.qg_memoire ((meta ->> 'parent'));
create index qg_memoire_tsv on public.qg_memoire using gin (tsv);
create index qg_memoire_trgm on public.qg_memoire using gin (public.qg_immutable_unaccent(lower(titre || ' ' || personnes)) extensions.gin_trgm_ops);
