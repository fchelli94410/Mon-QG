-- Texte complet de toutes les fonctions qg_* de la base (Supabase / Postgres), copié de la vraie base le 04/12/2026 (qg_chercher : refait le 22/12/2026, C184 et C186).
-- Chaque nuit, le robot de sauvegarde compare ce fichier au texte renvoyé par la base (fonction qg_definitions,
-- scripts/comparer-fonctions.mjs) : la moindre différence = tâche « Robot en panne » ; le texte à recopier ici se lit dans la base (journal public : noms seulement, 22/12).
-- tests/schema.test.js vérifie aussi que les signatures restent celles de api/_schema.js. Pour recréer les fonctions : exécuter ce fichier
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
  tq_niv tsquery;
  mots text[];
  ids text[] := '{}';
  lot text[];
  voulu int := greatest(1, least(limite, 50));
begin
  tq_and := websearch_to_tsquery('french', qn);
  tq_or := to_tsquery('french', nullif(array_to_string(array(select quote_literal(w) || ':*' from regexp_split_to_table(regexp_replace(qn, '[^a-z0-9@._-]+', ' ', 'g'), '\s+') w where length(w) > 1), ' | '), ''));
  -- C184 (22/12/2026) : classer un texte coûte cher ; un mot courant (« 2025 ») en faisait classer des milliers (7 à 20 s, coupé à 8 s).
  -- Dès 2 mots : d'abord les éléments qui ont tous les mots (8 au plus, les plus longs), puis tous sauf un, etc., jusqu'à 2 mots.
  -- On ajoute tous les éléments d'un mot rare (400 au plus dans toute la mémoire, compté avant les filtres : C186, sinon un mot courant dans les mails faisait tout relire) et ceux dont le titre ressemble, et on ne classe que ceux-là.
  -- Rien trouvé ainsi, ou un seul mot : recherche complète.
  mots := array(select w from (select distinct w from regexp_split_to_table(regexp_replace(qn, '[^a-z0-9@._-]+', ' ', 'g'), '\s+') w where length(w) > 1) z
    where numnode(to_tsquery('french', quote_literal(w) || ':*')) > 0 order by length(w) desc, w limit 8);
  for niv in reverse cardinality(mots)..2 loop
    with recursive c(i, n, e) as (
      select i, 1, quote_literal(mots[i]) || ':*' from generate_subscripts(mots, 1) i
      union all
      select j, c.n + 1, c.e || ' & ' || quote_literal(mots[j]) || ':*' from c join generate_subscripts(mots, 1) j on j > c.i where c.n < niv)
    select to_tsquery('french', string_agg('(' || c.e || ')', ' | ')) into tq_niv from c where c.n = niv;
    lot := array(select m.id from public.qg_memoire m where m.tsv @@ tq_niv and (sources is null or m.source = any(sources)) and (depuis is null or m.quand >= depuis) and (jusqua is null or m.quand <= jusqua) order by m.quand desc nulls last limit 400);
    ids := ids || lot;
    exit when cardinality(lot) >= voulu;
  end loop;
  if cardinality(mots) >= 2 then
    for i in 1..cardinality(mots) loop
      lot := array(select x.id from (select m.id from public.qg_memoire m where m.tsv @@ to_tsquery('french', quote_literal(mots[i]) || ':*') offset 0) x limit 401);
      if cardinality(lot) <= 400 then ids := ids || array(select m.id from public.qg_memoire m where m.id = any(lot) and (sources is null or m.source = any(sources)) and (depuis is null or m.quand >= depuis) and (jusqua is null or m.quand <= jusqua)); end if;
    end loop;
    ids := array(select distinct x from unnest(ids) x);
  end if;
  if cardinality(ids) > 0 then
    ids := ids || array(select m.id from public.qg_memoire m where qn <% public.qg_immutable_unaccent(lower(m.titre || ' ' || m.personnes)) and (sources is null or m.source = any(sources)) and (depuis is null or m.quand >= depuis) and (jusqua is null or m.quand <= jusqua) order by m.quand desc nulls last limit 200);
    ids := ids || array(select m.id from public.qg_memoire m where m.tsv @@ tq_and and (sources is null or m.source = any(sources)) and (depuis is null or m.quand >= depuis) and (jusqua is null or m.quand <= jusqua) order by m.quand desc nulls last limit 200);
    return query
    with c as (
      select m.*,
        (case when m.tsv @@ tq_and then 2.0 else 0 end
         + coalesce(ts_rank_cd(m.tsv, tq_or, 32), 0) * 4
         + case when to_tsvector('french', public.qg_immutable_unaccent(lower(coalesce(m.titre, '')))) @@ tq_and then 1.5 else 0 end
         + word_similarity(qn, public.qg_immutable_unaccent(lower(m.titre || ' ' || m.personnes)))
         + case when m.quand > now() - interval '30 days' then 0.3 when m.quand > now() - interval '180 days' then 0.1 else 0 end)::real as s
      from public.qg_memoire m where m.id = any(ids)
    )
    select c.id, c.source, c.titre, c.personnes, c.quand, c.lien,
      ts_headline('french', left(c.texte, 4000), coalesce(tq_or, tq_and), 'MaxWords=40, MinWords=15, MaxFragments=2, StartSel=«, StopSel=»') as extrait,
      c.meta, c.s
    from c order by c.s desc, c.quand desc nulls last limit greatest(1, least(limite, 50));
    return;
  end if;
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

CREATE OR REPLACE FUNCTION public.qg_compte()
 RETURNS json
 LANGUAGE sql
 STABLE
AS $function$ select coalesce(json_object_agg(source, n), $j${}$j$::json) from (select source, count(*) n from qg_memoire group by source) t $function$;

CREATE OR REPLACE FUNCTION public.qg_definitions()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$ select jsonb_object_agg(proname, pg_get_functiondef(oid)) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'qg\_%' $function$;

CREATE OR REPLACE FUNCTION public.qg_immutable_unaccent(text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE STRICT
 SET search_path TO 'public', 'extensions'
AS $function$ select extensions.unaccent('extensions.unaccent'::regdictionary, $1) $function$;

CREATE OR REPLACE FUNCTION public.qg_enregistrer_discussion(j jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  did text := j->>'id';
  d public.qg_discussions;
  txt text;
begin
  insert into public.qg_discussions(id, titre, resume, echanges, sujets, debut, maj, origine)
  values (did, coalesce(j->>'titre',''), coalesce(j->>'resume',''), coalesce(j->'echanges','[]'::jsonb), coalesce(j->>'sujets',''),
          coalesce((j->>'debut')::timestamptz, now()), now(), coalesce(j->>'origine','claude-code'))
  on conflict (id) do update set
    titre = case when excluded.titre <> '' then excluded.titre else qg_discussions.titre end,
    resume = case when excluded.resume <> '' then excluded.resume else qg_discussions.resume end,
    echanges = excluded.echanges, maj = now()
  returning * into d;
  select string_agg('[' || left(coalesce(e->>'quand',''),16) || '] Franck : ' || coalesce(e->>'franck','') || E'\nClaude : ' || coalesce(e->>'claude',''), E'\n')
    into txt from (select e from jsonb_array_elements(d.echanges) e offset greatest(jsonb_array_length(d.echanges) - 40, 0)) s;
  insert into public.qg_memoire(id, source, titre, texte, personnes, quand, lien, meta, maj)
  values ('discussion:' || d.id, 'discussion', d.titre,
          left(concat_ws(E'\n', nullif(d.resume,''), (select string_agg('- ' || f, E'\n') from jsonb_array_elements_text(d.faits) f), txt), 12000),
          d.sujets, d.maj, j->>'lien', jsonb_build_object('discussion_id', d.id, 'debut', d.debut, 'origine', d.origine), now())
  on conflict (id) do update set titre = excluded.titre, texte = excluded.texte, quand = excluded.quand, lien = coalesce(excluded.lien, qg_memoire.lien), meta = excluded.meta, maj = now();
  return d.id;
end $function$;

-- 23/12/2026 (lot mails-texte-1) : retire de la copie le texte des vieux mails donnés, sauf les mails envoyés gardés (règle : api/_mails_texte.js).
-- ecrire = false : compte seulement. Refuse toute date plus large que la règle. Réservée au serveur : droits plus bas.
CREATE OR REPLACE FUNCTION public.qg_alleger_mails(ids text[], limite timestamp with time zone, envoyes_depuis timestamp with time zone, ecrire boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  n_trouves int; n_gardes int; n_retires int; n_caracteres bigint;
begin
  if limite is null or envoyes_depuis is null or limite > now() - interval '90 days'
    or envoyes_depuis > (date_trunc('year', now() at time zone 'Europe/Paris') - interval '1 year') at time zone 'Europe/Paris' then
    raise exception 'dates refusées' using errcode = '22023';
  end if;
  if coalesce(cardinality(ids), 0) > 1000 then raise exception 'trop de mails' using errcode = '22023'; end if;
  with vieux as (
    select m.id, m.source = 'mail_envoye' and m.quand >= envoyes_depuis as garde, m.texte,
      case when m.meta ? 'pieces_jointes' and m.texte like 'Pièces jointes : %' then split_part(m.texte, e'\n', 1) else '' end as reste
    from public.qg_memoire m
    where m.id = any(array(select 'mail:' || x from unnest(ids) x)) and m.source in ('mail_recu', 'mail_envoye') and m.quand < limite
  ), a_faire as (select v.id, v.texte, v.reste from vieux v where not v.garde and v.reste <> v.texte), fait as (
    update public.qg_memoire m set texte = a.reste, meta = (coalesce(m.meta, '{}'::jsonb) - 'garder_texte') || '{"texte_retire": true}'::jsonb
    from a_faire a where ecrire and m.id = a.id returning m.id
  )
  select (select count(*) from vieux), (select count(*) from vieux v where v.garde), case when ecrire then (select count(*) from fait) else (select count(*) from a_faire) end,
    (select coalesce(sum(length(a.texte) - length(a.reste)), 0) from a_faire a)
  into n_trouves, n_gardes, n_retires, n_caracteres;
  return jsonb_build_object('trouves', n_trouves, 'gardes', n_gardes, 'retires', n_retires, 'caracteres', n_caracteres, 'base', pg_database_size(current_database()));
end $function$;
-- Chez Supabase, une fonction neuve est appelable par les visiteurs : retiré nommément (preuve lue en base : has_function_privilege).
revoke all on function public.qg_alleger_mails(text[], timestamp with time zone, timestamp with time zone, boolean) from public, anon, authenticated;
grant execute on function public.qg_alleger_mails(text[], timestamp with time zone, timestamp with time zone, boolean) to service_role;

-- 23/12/2026 (lot mails-vieux-1) : lignes qui citent un mail, lues avant d'effacer de vieilles copies. morceau 0 = petites tables, 1 = fiches, tâches,
-- journal, relances et discussions de la mémoire, 2 à 9 = qg_etat, sauf le cache de fouille du robot compta et la liste des fichiers (pas des preuves).
CREATE OR REPLACE FUNCTION public.qg_mails_cites(morceau integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  r jsonb;
begin
  if morceau is null or morceau not between 0 and 12 then raise exception 'morceau refusé' using errcode = '22023'; end if;
  with l as (
    select 'taches' as t, to_jsonb(x) as j from public.qg_taches x where morceau < 4
    union all select 'relances', to_jsonb(x) from public.qg_relances x where morceau < 4
    union all select 'questions', to_jsonb(x) from public.qg_questions x where morceau < 4
    union all select 'historique', to_jsonb(x) from public.qg_historique x where morceau < 4
    union all select 'suivis', to_jsonb(x) from public.qg_mails_suivis x where morceau < 4
    union all select 'dossiers', to_jsonb(x) from public.qg_dossiers x where morceau < 4
    union all select 'pieces', to_jsonb(x) from public.qg_pieces x where morceau < 4
    union all select 'discussions', to_jsonb(x) from public.qg_discussions x where morceau < 4
    union all select 'memoire', to_jsonb(x) - 'tsv' from public.qg_memoire x where morceau = 4 and x.source in ('fiche', 'tache', 'journal', 'relance', 'discussion')
    union all select 'etat', to_jsonb(x) from public.qg_etat x where morceau > 4 and (hashtext(x.cle) & 7) = morceau - 5 and x.cle not like 'cache-robot:%' and x.cle not like 'listefichiers%'
  ), v as materialized (select l.t, l.j, l.j::text as x from l where morceau > 3 or (hashtext(l.j::text) & 3) = morceau -- petites tables en 4 parts : Outlook a le temps de répondre
  ), c as (
    select v.t, v.j,
      -- identifiant décodé comme Outlook l'écrit : « / » devient « - », « + » devient « _ » ; la suite d'une adresse est ôtée
      array(select distinct translate(regexp_replace(regexp_replace(regexp_replace(regexp_replace(g[1], '(/(attachments|messages|\$value)|%26|%3F).*$', '', 'i'), '%3D', '=', 'gi'), '%2B', '_', 'gi'), '%2F', '-', 'gi'), '/+', '-_')
        from regexp_matches(v.x, 'A[AQ](?:Mk|kA|Qk)[A-Za-z0-9_=%+/$-]{40,}', 'g') g) as jetons,
      -- numéro de message : entre chevrons juste après « : » ou un guillemet, ou nu après un préfixe ou une clé connus (jamais « Paul <adresse> »)
      array(select distinct coalesce(g[1], g[2], g[3]) from regexp_matches(v.x, '[:"]<([^<>"\s\\]+@[^<>"\s\\]+)>|(?<![\w-])(?:envoi|mail|outlook|echeance|attente|rdv|lire|envoi-tache|envoi-attente):([^<>"\s:\\]+@[^<>"\s:\\]+)|"(?:mail_internet_id|internet_id|internetMessageId|imid|message|mail_id|ferme_par)": "([^<>"\s\\]+@[^<>"\s\\]+)', 'g') g) as numeros
    from v where v.x ~ 'A[AQ](Mk|kA|Qk)[A-Za-z0-9_=%+/-]{40}' or v.x like '%@%'
  )
  select coalesce(jsonb_agg(jsonb_build_object('t', c.t, 'jetons', c.jetons, 'numeros', c.numeros,
    'titres', array(select distinct q #>> '{}' from (select jsonb_path_query(c.j, '$.**.titre') union all select jsonb_path_query(c.j, '$.**.objet')) z(q) where jsonb_typeof(q) = 'string'))), '[]'::jsonb)
  into r from c where cardinality(c.jetons) + cardinality(c.numeros) > 0;
  return r;
end $function$;
revoke all on function public.qg_mails_cites(integer) from public, anon, authenticated;
grant execute on function public.qg_mails_cites(integer) to service_role;

-- 23/12/2026 (lot mails-vieux-1) : efface de la base les vieilles copies données (les mails restent dans Outlook). Gardées : liée à un dossier, envoyé
-- gardé, sans la marque « texte_retire » (jamais vue dans un dossier ordinaire d'Outlook), citée (cites, titres, et tâches, relances et questions relues
-- ici), même message qu'une copie liée, plus récente que la plus ancienne attente ouverte. ecrire = false : compte seulement.
CREATE OR REPLACE FUNCTION public.qg_effacer_mails(ids text[], cites text[], titres text[], limite timestamp with time zone, envoyes_depuis timestamp with time zone, ecrire boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  n jsonb; vives text; borne timestamptz; sujets text[];
begin
  if limite is null or envoyes_depuis is null or limite > now() - interval '90 days'
    or envoyes_depuis > (date_trunc('year', now() at time zone 'Europe/Paris') - interval '1 year') at time zone 'Europe/Paris' then
    raise exception 'dates refusées' using errcode = '22023';
  end if;
  if coalesce(cardinality(ids), 0) > 1000 then raise exception 'trop de mails' using errcode = '22023'; end if;
  if cites is null or titres is null then raise exception 'citations absentes' using errcode = '22023'; end if;
  select least(limite, min(r.envoye_le)::timestamptz - interval '3 days', min(r.cree_le) - interval '3 days') into borne from public.qg_relances r where r.statut = 'ouverte';
  select regexp_replace(regexp_replace(regexp_replace(coalesce(string_agg(x, ' '), ''), '%3D', '=', 'gi'), '%2B', '_', 'gi'), '%2F', '-', 'gi') into vives from (
    select to_jsonb(a)::text as x from public.qg_taches a union all select to_jsonb(b)::text from public.qg_relances b union all select to_jsonb(c)::text from public.qg_questions c) z;
  select array(select distinct s from (select regexp_replace(lower(trim(u)), '^((re|tr|fw|fwd)\s*:\s*)+', '') as s from unnest(titres) u) y where length(s) >= 10) into sujets;
  with choix as (
  select v.id, case when v.fiche_id is not null then 'lies' when v.source = 'mail_envoye' and v.quand >= envoyes_depuis then 'envoyes'
    when coalesce(v.meta->>'texte_retire', '') <> 'true' then 'sans_marque' when v.quand >= borne then 'attente'
    when substr(v.id, 6) = any(cites) or strpos(vives, substr(v.id, 6)) > 0 or (v.conv <> '' and (v.conv = any(cites) or strpos(vives, v.conv) > 0))
      or exists (select 1 from unnest(sujets) s where v.sujet = s or strpos(v.sujet, s) > 0 or (length(v.sujet) >= 10 and strpos(s, v.sujet) > 0)) then 'cites'
    when exists (select 1 from public.qg_memoire j where j.quand = v.quand and j.id <> v.id and j.fiche_id is not null and coalesce(j.meta->>'conv', '') = v.conv) then 'jumelles' end as raison
  from (select m.*, coalesce(m.meta->>'conv', '') as conv, regexp_replace(lower(trim(coalesce(m.titre, ''))), '^((re|tr|fw|fwd)\s*:\s*)+', '') as sujet
    from public.qg_memoire m where m.id = any(array(select 'mail:' || x from unnest(ids) x)) and m.source in ('mail_recu', 'mail_envoye') and m.quand < limite offset 0) v -- offset 0 : titre préparé une seule fois par ligne
  ), efface as (
    -- conditions répétées sur la ligne elle-même : un dossier lié au même instant est revu après l'attente du verrou
    delete from public.qg_memoire m using choix c where ecrire and c.id = m.id and c.raison is null and m.fiche_id is null and m.meta->>'texte_retire' = 'true'
      and m.source in ('mail_recu', 'mail_envoye') and m.quand < limite and not (m.source = 'mail_envoye' and m.quand >= envoyes_depuis) returning m.id
  )
  select jsonb_build_object('trouves', count(*), 'lies', count(*) filter (where c.raison = 'lies'), 'envoyes', count(*) filter (where c.raison = 'envoyes'),
    'sans_marque', count(*) filter (where c.raison = 'sans_marque'), 'attente', count(*) filter (where c.raison = 'attente'), 'cites', count(*) filter (where c.raison = 'cites'),
    'jumelles', count(*) filter (where c.raison = 'jumelles'), 'effaces', case when ecrire then (select count(*) from efface) else count(*) filter (where c.raison is null) end) into n from choix c;
  return n || jsonb_build_object('base', pg_database_size(current_database()));
end $function$;
revoke all on function public.qg_effacer_mails(text[], text[], text[], timestamp with time zone, timestamp with time zone, boolean) from public, anon, authenticated;
grant execute on function public.qg_effacer_mails(text[], text[], text[], timestamp with time zone, timestamp with time zone, boolean) to service_role;

-- Ménage de la base (procédure gardée par ordre de l'utilisateur, 23/12) : range les lignes, n'en efface aucune ; recopiée le 29/12 (lot boite-lue-1).
CREATE OR REPLACE PROCEDURE public.qg_serrer(IN toast boolean, IN seuil integer, IN lot integer, IN secondes integer, INOUT lignes integer DEFAULT 0, INOUT fin text DEFAULT ''::text)
 LANGUAGE plpgsql
AS $procedure$
declare ids text[]; r2 text[]; tr text; q text; tours int; t0 timestamptz := clock_timestamp(); g0 bigint; gonfle bigint; j0 pg_lsn; t1 timestamptz; taille text;
begin
  select reltoastrelid::regclass::text into tr from pg_class where oid = 'public.qg_memoire'::regclass;
  if toast then
    q := format('select array(select m.id from public.qg_memoire m where %%s (%s) limit %s)', (select string_agg(format('pg_column_toast_chunk_id(m.%I) in (select chunk_id from %s where ctid >= ''(%s,0)''::tid)', c, tr, seuil), ' or ') from unnest(array['texte', 'tsv', 'meta', 'refs', 'personnes']) c), lot);
  else q := format('select array(select m.id from public.qg_memoire m where %%s m.ctid >= ''(%s,0)''::tid limit %s)', seuil, lot); end if;
  taille := format('select pg_relation_size(''public.qg_memoire'') + pg_relation_size(%L::regclass)', tr);
  loop
    if not pg_try_advisory_xact_lock(20261223) then fin := 'déjà en cours'; exit; end if; -- rendu seul à chaque lot, même après une erreur
    perform set_config('lock_timeout', '2s', true);
    if clock_timestamp() - t0 > make_interval(secs => secondes) then fin := 'temps'; exit; end if;
    if (select pg_wal_lsn_diff(pg_current_wal_lsn(), redo_lsn) from pg_control_checkpoint()) > 200e6 then fin := 'journal'; exit; end if;
    execute format(q, '') into ids;
    if cardinality(ids) = 0 then fin := 'fini'; exit; end if;
    -- lignes prises dans l'ordre, sans attendre celles que l'appli écrit
    t1 := clock_timestamp();
    ids := array(select m.id from public.qg_memoire m where m.id = any(ids) order by m.id for update skip locked);
    if cardinality(ids) = 0 then commit; fin := 'lignes occupées'; exit; end if;
    r2 := ids; tours := 0; gonfle := 0; execute taille into g0; j0 := pg_current_wal_lsn();
    while cardinality(r2) > 0 and tours < (case when toast then 15 else 60 end) and gonfle < 8e6 and pg_wal_lsn_diff(pg_current_wal_lsn(), j0) < 100e6 and clock_timestamp() - t1 < interval '3 seconds' loop
      if toast then update public.qg_memoire set texte = texte || '', refs = refs || '', personnes = personnes || '', meta = case when jsonb_typeof(meta) = 'object' then meta || '{}' else meta end where id = any(r2);
      else update public.qg_memoire set maj = maj where id = any(r2); end if;
      execute format(q, 'm.id = any($1) and') using ids into r2; tours := tours + 1; execute taille into gonfle; gonfle := gonfle - g0;
    end loop;
    lignes := lignes + cardinality(ids);
    commit;
    if cardinality(r2) > 0 then fin := case when gonfle < 8e6 and clock_timestamp() - t1 >= interval '3 seconds' then 'lent' else 'plus de place' end; exit; end if;
  end loop;
end $procedure$;
revoke all on procedure public.qg_serrer(boolean, integer, integer, integer, integer, text) from public, anon, authenticated;
