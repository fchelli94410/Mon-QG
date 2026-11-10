-- Base Product Builder (Supabase / Postgres). PRÉPARÉ, PAS ENCORE EXÉCUTÉ : à lancer après accord.
-- Plusieurs utilisateurs possibles dès le départ : chaque ligne appartient à un compte,
-- et chaque compte ne voit que ses missions (Row Level Security).

create table espaces (
  id uuid primary key default gen_random_uuid(),
  proprietaire uuid not null references auth.users(id) on delete cascade,
  nom text not null default 'Missions clients',
  cree_le timestamptz not null default now()
);

create table missions (
  id uuid primary key default gen_random_uuid(),
  espace_id uuid not null references espaces(id) on delete cascade,
  proprietaire uuid not null references auth.users(id) on delete cascade,
  client text not null,
  projet text not null,
  etape_courante text not null default 'A',
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);

create table etapes_mission (
  mission_id uuid not null references missions(id) on delete cascade,
  code text not null check (code in ('A','B','C','D','E','F','I')),
  livrable text not null default '',
  coches jsonb not null default '{}'::jsonb,
  validee_le timestamptz,
  primary key (mission_id, code)
);

create table reponses (
  mission_id uuid not null references missions(id) on delete cascade,
  question_id text not null,          -- ex. B3
  texte text not null default '',
  inconnue boolean not null default false,  -- true = [À COMPLÉTER]
  modifie_le timestamptz not null default now(),
  primary key (mission_id, question_id)
);

create table journal (
  id bigint generated always as identity primary key,
  mission_id uuid not null references missions(id) on delete cascade,
  qui uuid not null references auth.users(id),
  quoi text not null,
  quand timestamptz not null default now()
);

alter table espaces enable row level security;
alter table missions enable row level security;
alter table etapes_mission enable row level security;
alter table reponses enable row level security;
alter table journal enable row level security;

create policy "mes espaces" on espaces for all using (proprietaire = auth.uid()) with check (proprietaire = auth.uid());
create policy "mes missions" on missions for all using (proprietaire = auth.uid()) with check (proprietaire = auth.uid());
create policy "mes étapes" on etapes_mission for all
  using (exists (select 1 from missions m where m.id = mission_id and m.proprietaire = auth.uid()))
  with check (exists (select 1 from missions m where m.id = mission_id and m.proprietaire = auth.uid()));
create policy "mes réponses" on reponses for all
  using (exists (select 1 from missions m where m.id = mission_id and m.proprietaire = auth.uid()))
  with check (exists (select 1 from missions m where m.id = mission_id and m.proprietaire = auth.uid()));
create policy "mon journal" on journal for all
  using (exists (select 1 from missions m where m.id = mission_id and m.proprietaire = auth.uid()))
  with check (qui = auth.uid());
