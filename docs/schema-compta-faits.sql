-- Faits prouvés de la compta : version SQL du plan de la base v4 (lot base 1, 20/12/2026 ; hors dépôt :
-- cause-profonde/plan-base/plan-v4.md). Même modèle que api/_faits.js, qui range aujourd'hui dans qg_etat.
-- Le script n'est PAS appliqué : une session Claude n'a pas d'accès DDL. Le coordinateur tentera une seule application par le
-- connecteur Supabase. Si elle est refusée, les faits restent dans qg_etat (api/_faits.js › stockageQgEtat).
-- Il réutilise compta_ajout_seul() de schema-compta-journal.sql, déjà appliqué le 18/12.
-- Toutes les tables sont en AJOUT SEUL : un déclencheur refuse toute modification, tout effacement de ligne et tout vidage.
-- Seuls les robots du dépôt y écrivent, en relisant la source, jamais un rapport .md (règle 5 bis du plan).

-- 1. Documents lus : une ligne par fichier et par version du lecteur. Le texte intégral reste dans qg_etat › texte-piece:<sha>.
create table if not exists compta_docs (
  sha text not null check (sha ~ '^[0-9a-f]{64}$'),
  version_lecteur text not null,
  version_code text not null,
  nom text not null,
  pages int check (pages > 0),
  origine text not null check (origine in ('texte', 'ocr', 'tableur')),
  texte_sha text check (texte_sha ~ '^[0-9a-f]{64}$'),   -- empreinte du texte gardé dans lequel les positions sont vérifiées
  lu_le timestamptz not null default now(),
  primary key (sha, version_lecteur)
);

-- 2. Les endroits où le même document a été trouvé (OneDrive, mail, site) : un document garde toutes ses sources.
create table if not exists compta_doc_sources (
  sha text not null check (sha ~ '^[0-9a-f]{64}$'),
  source text not null,                                   -- onedrive:<id> | mail:<id>/<pj> | site:<id>
  modifie timestamptz,
  vu_le timestamptz not null default now(),
  primary key (sha, source)
);

-- 3. Faits : une valeur IMPRIMÉE, recopiée telle quelle. La source (sha + page/rang ou position) est obligatoire.
--    Aucune colonne déduite : entité, bien, nature, exercice et intermédiaire vont dans compta_jeu_lignes.
create table if not exists compta_faits (
  sha text not null check (sha ~ '^[0-9a-f]{64}$'),
  version_lecteur text not null,
  type text not null check (type ~ '^[a-z][a-z0-9-]{0,39}$'),
  page int check (page > 0),
  rang int check (rang > 0),
  position int check (position >= 0),
  libelle_imprime text,
  tiers_imprime text,
  reference text,
  date_imprimee date,
  periode_imprimee text,
  montant bigint,                                         -- centimes, avec le signe de la pièce
  devise text,
  compte_fec text, sens_fec text, journal_fec text,       -- écrits dans le FEC (fait de type ecriture_fec)
  champs jsonb not null default '{}'::jsonb,              -- autres valeurs imprimées
  charge_le timestamptz not null default now(),
  check ((page is not null and rang is not null) or position is not null),
  unique nulls not distinct (sha, version_lecteur, type, page, rang, position),
  foreign key (sha, version_lecteur) references compta_docs (sha, version_lecteur)
);
create index if not exists compta_faits_type on compta_faits (type, sha);

-- 4. Jeux : le résultat d'un passage de robot. L'empreinte porte sur le contenu : un jeu identique n'est jamais réécrit.
create table if not exists compta_jeux (
  jeu text primary key check (jeu ~ '^[0-9a-f]{64}$'),
  robot text not null,
  exercice int not null,
  version_code text not null,
  regles jsonb not null,                                  -- fichiers et clés de config/ utilisés, avec leur empreinte
  cree_le timestamptz not null default now()
);

-- 5. Lignes d'un jeu : tout ce qui est CALCULÉ ou TRANCHÉ (entité, bien, exercice, nature, quote-part, classement, lien,
--    écart, reste, solde), avec ses entrées (faits, lignes de banque). Ces colonnes servent au filtre et au tri.
create table if not exists compta_jeu_lignes (
  jeu text not null references compta_jeux (jeu),
  rang int not null check (rang > 0),
  type text not null,                                     -- produit | charge | lien | ecart | reste | solde | ...
  entite text, bien text, exercice int, intermediaire text, nature text,
  montant bigint,
  statut text not null check (statut in ('prouve', 'a-prouver', 'doublon')),
  raison text,
  entrees jsonb not null,                                 -- [{fait: {sha, version_lecteur, type, page, rang, position}} | {ligne: id}]
  primary key (jeu, rang)
);
create index if not exists compta_jeu_lignes_filtre on compta_jeu_lignes (jeu, type, entite, exercice, intermediaire, bien);

-- 6. Fins de passage : écrites EN DERNIER. Le jeu actif d'un robot est celui de la fin la plus récente.
create table if not exists compta_fins (
  robot text not null,  -- même robot et même exercice que le jeu visé (contrôle ci-dessous)
  exercice int not null,
  fini_le timestamptz not null default now(),
  jeu text not null references compta_jeux (jeu),
  version_code text not null,
  compteurs jsonb not null default '{}'::jsonb,
  primary key (robot, exercice, fini_le)
);

-- une fin vise un jeu du MÊME robot et du MÊME exercice, et n'est jamais datée dans le futur
create or replace function compta_fin_coherente() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from compta_jeux j where j.jeu = new.jeu and j.robot = new.robot and j.exercice = new.exercice) then
    raise exception 'compta_fins : le jeu vise n''est pas de ce robot ou de cet exercice';
  end if;
  if new.fini_le > now() + interval '5 minutes' then raise exception 'compta_fins : date dans le futur'; end if;
  return new;
end $$;
-- une ligne n'entre plus dans un jeu déjà terminé (une fin existe) : le jeu actif ne change jamais après coup
create or replace function compta_jeu_ouvert() returns trigger language plpgsql as $$
begin
  if exists (select 1 from compta_fins f where f.jeu = new.jeu) then raise exception 'compta_jeu_lignes : jeu deja termine'; end if;
  return new;
end $$;
drop trigger if exists compta_jeu_lignes_ouvert on compta_jeu_lignes;
create trigger compta_jeu_lignes_ouvert before insert on compta_jeu_lignes for each row execute function compta_jeu_ouvert();
drop trigger if exists compta_fins_coherente on compta_fins;
create trigger compta_fins_coherente before insert on compta_fins for each row execute function compta_fin_coherente();

do $$ declare t text; begin
  foreach t in array array['compta_docs','compta_doc_sources','compta_faits','compta_jeux','compta_jeu_lignes','compta_fins'] loop
    execute format('drop trigger if exists %I_ajout_seul on %I', t, t);
    execute format('create trigger %I_ajout_seul before update or delete on %I for each row execute function compta_ajout_seul()', t, t);
    execute format('drop trigger if exists %I_sans_vidage on %I', t, t);
    execute format('create trigger %I_sans_vidage before truncate on %I for each statement execute function compta_ajout_seul()', t, t);
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Vues : réponse par un simple filtre, en lisant seulement le jeu actif de chaque robot.
-- Vues avec les droits de l'appelant (security_invoker) : la RLS des tables s'applique aussi à travers les vues.
create or replace view compta_jeux_actifs with (security_invoker = true) as
  select distinct on (robot, exercice) robot, exercice, jeu, fini_le from compta_fins order by robot, exercice, fini_le desc;

create or replace view compta_lignes_actives with (security_invoker = true) as
  select a.robot, l.* from compta_jeu_lignes l join compta_jeux_actifs a on a.jeu = l.jeu;

-- Exemple : revenus d'un intermédiaire pour un bien et un exercice :
--   select sum(montant) from compta_lignes_actives where robot = 'intermediaires' and type = 'produit'
--     and intermediaire = '<id intermediaire>' and bien = '<id bien>' and exercice = <annee> and statut = 'prouve';

-- Aucun accès public : seule la clé du serveur (service_role) lit et ajoute.
revoke all on compta_docs, compta_doc_sources, compta_faits, compta_jeux, compta_jeu_lignes, compta_fins,
  compta_jeux_actifs, compta_lignes_actives from anon, authenticated;
