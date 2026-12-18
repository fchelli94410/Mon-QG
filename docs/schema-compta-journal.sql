-- Journal de banque de la compta (plan de reconstruction, docs/PLAN-RECONSTRUCTION.md, règles 1, 5 bis, 8, 9 ; étape 2B).
-- À exécuter une fois dans Supabase › SQL Editor. Tables en AJOUT SEUL : un déclencheur refuse toute modification, tout effacement
-- de ligne et tout vidage de table.
-- Écrites seulement par le programme du dépôt (compta/preuves/charger.mjs → api/compta.js › charger), jamais à la main.
-- Une correction = un nouveau chargement avec une nouvelle version du lecteur ; l'ancien reste.
-- Appliqué le 18/12/2026 sur la base de Mon QG (tables neuves, vides) par le coordinateur du projet, en 3 exécutions, message du
-- déclencheur sans accents. La colonne « page » (relecture du 18/12, règle 8) est ajoutée ensuite, tables encore vides :
--   alter table compta_lignes add column page int not null check (page > 0);

create table if not exists compta_releves (
  empreinte text not null check (empreinte ~ '^[0-9a-f]{64}$'),   -- SHA-256 du PDF (règle 8)
  version_lecteur text not null,                                  -- compta/preuves/releves.js › VERSION_LECTEUR
  version_code text not null,                                     -- commit du dépôt qui a chargé
  compte text not null,                                           -- id dans config/comptes-suivis.json
  banque text not null,
  fichier text not null,                                          -- chemin OneDrive du relevé
  du date,
  au date not null,
  ancien bigint not null,                                         -- centimes, imprimés sur le relevé
  nouveau bigint not null,
  total_debit bigint not null,
  total_credit bigint not null,
  operations int not null check (operations >= 0),
  charge_le timestamptz not null default now(),
  primary key (empreinte, version_lecteur)
);

create table if not exists compta_lignes (
  id bigserial primary key,
  releve text not null check (releve ~ '^[0-9a-f]{64}$'),
  version_lecteur text not null,
  version_code text not null,
  compte text not null,
  rang int not null check (rang > 0),                             -- rang de l'opération dans le relevé (règles 8 et 9)
  date_op date not null,
  montant bigint not null check (montant <> 0),                   -- centimes : débit < 0, crédit > 0
  libelle text not null,
  charge_le timestamptz not null default now(),
  page int not null check (page > 0),                             -- page du relevé où l'opération est imprimée (règle 8)
  unique (releve, version_lecteur, rang),
  foreign key (releve, version_lecteur) references compta_releves (empreinte, version_lecteur)
);
create index if not exists compta_lignes_compte_date on compta_lignes (compte, date_op);

create or replace function compta_ajout_seul() returns trigger language plpgsql as $$
begin
  raise exception 'compta : table en ajout seul (plan de reconstruction, regle 5 bis) : % refuse sur %', tg_op, tg_table_name;
end $$;

drop trigger if exists compta_releves_ajout_seul on compta_releves;
create trigger compta_releves_ajout_seul before update or delete on compta_releves for each row execute function compta_ajout_seul();
drop trigger if exists compta_releves_sans_vidage on compta_releves;
create trigger compta_releves_sans_vidage before truncate on compta_releves for each statement execute function compta_ajout_seul();
drop trigger if exists compta_lignes_ajout_seul on compta_lignes;
create trigger compta_lignes_ajout_seul before update or delete on compta_lignes for each row execute function compta_ajout_seul();
drop trigger if exists compta_lignes_sans_vidage on compta_lignes;
create trigger compta_lignes_sans_vidage before truncate on compta_lignes for each statement execute function compta_ajout_seul();

-- Aucun accès public (clés anon / authenticated) : seule la clé du serveur (service_role) lit et ajoute.
alter table compta_releves enable row level security;
alter table compta_lignes enable row level security;
revoke all on compta_releves, compta_lignes from anon, authenticated;
