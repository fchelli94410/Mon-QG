-- Texte complet des 2 fonctions de recherche de la mémoire (Supabase / Postgres), copié de la vraie base le 04/12/2026
-- (SQL Editor : select pg_get_functiondef(oid) from pg_proc where proname in ('qg_chercher','qg_sujet');).
-- Leur nom et leurs paramètres sont comparés à la vraie base après chaque mise en ligne et chaque nuit (api/_schema.js) ;
-- tests/schema.test.js vérifie que ce fichier garde la même signature. Pour recréer les fonctions : exécuter ce fichier
-- dans Supabase › SQL Editor (create or replace : rien n'est effacé). Après une modification dans Supabase, recopier ici.

CREATE OR REPLACE FUNCTION public.qg_chercher(q text, sources text[] DEFAULT NULL::text[], depuis timestamp with time zone DEFAULT NULL::timestamp with time zone, jusqua timestamp with time zone DEFAULT NULL::timestamp with time zone, limite integer DEFAULT 15)
 RETURNS TABLE(id text, source text, titre text, personnes text, quand timestamp with time zone, lien text, extrait text, meta jsonb, score real)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  qn text := public.qg_immutable_unaccent(lower(coalesce(q,'')));
  tq_and tsquery;
  tq_or tsquery;
begin
  tq_and := websearch_to_tsquery('french', qn);
  tq_or := to_tsquery('french', nullif(array_to_string(array(select quote_literal(w) || ':*' from regexp_split_to_table(regexp_replace(qn, '[^a-z0-9@._-]+', ' ', 'g'), '\s+') w where length(w) > 1), ' | '), ''));
  return query
  with c as (
    select m.*,
      (case when m.tsv @@ tq_and then 2.0 else 0 end
       + coalesce(ts_rank_cd(m.tsv, tq_or, 32), 0) * 4
       + case when to_tsvector('french', public.qg_immutable_unaccent(lower(coalesce(m.titre, '')))) @@ tq_and then 1.5 else 0 end
       + word_similarity(qn, public.qg_immutable_unaccent(lower(m.titre || ' ' || m.personnes)))
       + case when m.quand > now() - interval '30 days' then 0.3 when m.quand > now() - interval '180 days' then 0.1 else 0 end)::real as s
    from public.qg_memoire m
    where (sources is null or m.source = any(sources))
      and (depuis is null or m.quand >= depuis)
      and (jusqua is null or m.quand <= jusqua)
      and (m.tsv @@ tq_and or (tq_or is not null and m.tsv @@ tq_or) or qn <% public.qg_immutable_unaccent(lower(m.titre || ' ' || m.personnes)))
  )
  select c.id, c.source, c.titre, c.personnes, c.quand, c.lien,
    ts_headline('french', left(c.texte, 4000), coalesce(tq_or, tq_and), 'MaxWords=40, MinWords=15, MaxFragments=2, StartSel=«, StopSel=»') as extrait,
    c.meta, c.s
  from c order by c.s desc, c.quand desc nulls last limit greatest(1, least(limite, 50));
end $function$;

CREATE OR REPLACE FUNCTION public.qg_sujet(q text DEFAULT NULL::text, fid text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  f public.qg_memoire;
  cands jsonb := '[]'::jsonb;
  nid text;
begin
  if fid is not null and fid <> '' then
    select * into f from public.qg_memoire m where m.source = 'fiche' and replace(m.id, '-', '') = 'notion:' || replace(fid, '-', '') limit 1;
  end if;
  if f.id is null and coalesce(q, '') <> '' then
    select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'titre', c.titre, 'score', c.score, 'clos', (c.meta ? 'clos'))), '[]'::jsonb)
      into cands from public.qg_chercher(q, array['fiche'], null, null, 6) c;
    -- sujet ouvert d'abord ; si les deux premiers sont trop proches, on renvoie aussi les candidats
    select m.* into f from public.qg_memoire m
      where m.id = coalesce((select x->>'id' from jsonb_array_elements(cands) x where not (x->>'clos')::boolean limit 1), cands->0->>'id');
  end if;
  if f.id is null then return jsonb_build_object('trouve', false, 'candidats', cands); end if;
  nid := replace(f.id, 'notion:', '');
  return jsonb_build_object(
    'trouve', true,
    'fiche', jsonb_build_object('id', nid, 'titre', f.titre, 'lien', f.lien, 'modifie', f.meta->>'modifie', 'clos', f.meta ? 'clos', 'dossier', f.meta->'dossier', 'references', nullif(f.refs, '')),
    'taches_ouvertes', coalesce((select jsonb_agg(jsonb_build_object('id', replace(t.id,'notion:',''), 'titre', t.titre, 'date', t.meta->>'date', 'lien', case when t.meta->>'parent' = nid then 'projet' else 'auto ' || round(coalesce(t.lien_score,0)*100) || ' %' end) order by t.meta->>'date' nulls last)
        from public.qg_memoire t where t.source = 'tache' and not (t.meta ? 'clos') and (t.meta->>'parent' = nid or t.fiche_id = nid)), '[]'::jsonb),
    'relances', coalesce((select jsonb_agg(jsonb_build_object('id', replace(r.id,'notion:',''), 'titre', r.titre, 'statut', r.meta->>'statut', 'prochaine', r.meta->>'prochaine', 'contact', nullif(r.personnes,'')))
        from public.qg_memoire r where r.source = 'relance' and r.fiche_id = nid and coalesce(r.meta->>'statut','') not in ('Répondu','Clos')), '[]'::jsonb),
    'mails', coalesce((select jsonb_agg(x) from (select jsonb_build_object('id', m.id, 'sens', case when m.source = 'mail_envoye' then 'envoyé' else 'reçu' end, 'quand', to_char(m.quand at time zone 'Europe/Paris', 'DD/MM HH24:MI'), 'sujet', m.titre, 'personnes', left(m.personnes, 160), 'extrait', left(regexp_replace(m.texte, '\s+', ' ', 'g'), 220), 'lien', m.lien) x
        from public.qg_memoire m where m.source in ('mail_recu','mail_envoye') and m.fiche_id = nid order by m.quand desc nulls last limit 10) s), '[]'::jsonb),
    'journal', coalesce((select jsonb_agg(x) from (select jsonb_build_object('quand', left(j.quand::text, 16), 'type', j.meta->>'type', 'titre', j.titre) x
        from public.qg_memoire j where j.source = 'journal' and j.fiche_id = nid order by j.quand desc nulls last limit 8) s), '[]'::jsonb),
    'discussions', coalesce((select jsonb_agg(x) from (select jsonb_build_object('id', d.id, 'quand', left(d.quand::text, 16), 'titre', d.titre) x
        from public.qg_memoire d where d.source = 'discussion' and d.fiche_id = nid order by d.quand desc nulls last limit 4) s), '[]'::jsonb),
    'autres_sujets_possibles', (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(cands) x where x->>'id' <> f.id)
  );
end $function$;
