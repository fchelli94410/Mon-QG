-- Cœur de Mon QG : tables Supabase (Postgres). À exécuter une fois dans Supabase › SQL Editor.
-- Les index uniques sont la garantie anti-doublon : la base refuse un second élément identique.

create table if not exists qg_taches (
  id uuid primary key default gen_random_uuid(),
  cle text not null,                 -- empreinte du titre (mots utiles triés)
  source_id text,                    -- ex. 'mail:<internetMessageId>' : un mail ne crée jamais deux tâches
  titre text not null,
  detail text,
  date date,                         -- null = « Un jour »
  un_jour_depuis date,
  statut text not null default 'ouverte' check (statut in ('ouverte', 'faite', 'supprimee')),
  fait_le timestamptz,
  source text,
  mail_lien text,
  groupe text,                       -- ex. 'retours-amazon' : une seule tâche ouverte par groupe
  nb_groupe int,
  ordre double precision,            -- ordre choisi à la main par Franck (null = ordre automatique)
  dossier_id uuid,
  notion_id text,
  version int not null default 1,
  cree_le timestamptz not null default now(),
  maj timestamptz
);
create unique index if not exists qg_taches_source on qg_taches (source_id) where source_id is not null;
create unique index if not exists qg_taches_cle_ouverte on qg_taches (cle) where statut = 'ouverte';
create unique index if not exists qg_taches_groupe_ouvert on qg_taches (groupe) where statut = 'ouverte' and groupe is not null;
create index if not exists qg_taches_statut on qg_taches (statut, date);

create table if not exists qg_relances (
  id uuid primary key default gen_random_uuid(),
  cle text not null,
  source_id text,                    -- 'envoi:<internetMessageId>' du mail envoyé
  genre text not null default 'attente' check (genre in ('attente', 'echeance')),
  objet text not null,
  contact text,
  destinataires text[] not null default '{}',
  envoye_le date,
  envoye_a_instant timestamptz,
  prochaine date,
  nb_relances int not null default 0,
  statut text not null default 'ouverte' check (statut in ('ouverte', 'fermee')),
  ferme_raison text,
  ferme_par text,
  ferme_le date,
  mail_internet_id text,
  conversation_id text,
  mail_lien text,
  dossier_id uuid,
  source text,
  notion_id text,
  version int not null default 1,
  cree_le timestamptz not null default now(),
  maj timestamptz,
  elements jsonb -- 07/12 (refonte agenda, spec technique § 2.1) : choses attendues, chacune réglée ou non, avec sa preuve et sa date
);
alter table qg_relances add column if not exists elements jsonb;
create unique index if not exists qg_relances_source on qg_relances (source_id) where source_id is not null;
create unique index if not exists qg_relances_cle_ouverte on qg_relances (cle) where statut = 'ouverte';
create index if not exists qg_relances_statut on qg_relances (statut, prochaine);
create index if not exists qg_relances_conv on qg_relances (conversation_id) where statut = 'ouverte';

create table if not exists qg_questions (
  id uuid primary key default gen_random_uuid(),
  cle text not null unique,          -- une question n'est JAMAIS posée deux fois
  texte text not null,
  choix text[] not null default '{Oui,Non}',
  action jsonb not null,
  contexte jsonb,
  statut text not null default 'ouverte' check (statut in ('ouverte', 'repondue', 'expiree')),
  reponse text,
  posee_le date,
  repondu_le date,
  version int not null default 1,
  cree_le timestamptz not null default now(),
  maj timestamptz
);
create index if not exists qg_questions_ouvertes on qg_questions (statut) where statut = 'ouverte';

create table if not exists qg_dossiers (
  id uuid primary key default gen_random_uuid(),
  cle text not null,
  titre text not null,
  objectif_fin text not null check (length(trim(objectif_fin)) > 0), -- pas d'objectif de fin, pas de dossier
  statut text not null default 'ouverte' check (statut in ('ouverte', 'close')),
  avancement int not null default 0 check (avancement between 0 and 100),
  ou_on_en_est text,
  attend_quoi text,
  attend_qui text,
  clos_le date,
  notion_id text,
  version int not null default 1,
  cree_le timestamptz not null default now(),
  maj timestamptz
);
create unique index if not exists qg_dossiers_cle_ouverte on qg_dossiers (cle) where statut = 'ouverte';

-- Chaque mail envoyé ou reçu déjà analysé : jamais analysé deux fois.
create table if not exists qg_mails_suivis (
  id uuid primary key default gen_random_uuid(),
  internet_id text not null unique,
  sens text not null check (sens in ('envoye', 'recu')),
  conversation_id text,
  decision text,                     -- 'relance', 'question', 'rien', 'tache'
  version int not null default 1,
  cree_le timestamptz not null default now(),
  maj timestamptz
);

-- Historique : qui a changé quoi, quand (rien n'est effacé ici).
create table if not exists qg_historique (
  id bigserial primary key,
  table_nom text not null,
  element_id text,
  action text not null,
  avant jsonb,
  apres jsonb,
  par text,
  quand timestamptz not null default now(),
  version int not null default 1,
  cree_le timestamptz not null default now(),
  maj timestamptz
);
create index if not exists qg_historique_element on qg_historique (element_id, quand);

-- Petits états clé → valeur (dernier passage d'un robot, objectif: et dossier-fini: d'un dossier, decide: d'une attente,
-- alias: d'une fiche Notion doublon…). Ajoutée au schéma à l'audit du 03/12 (la table existait déjà en ligne).
create table if not exists qg_etat (
  cle text primary key,
  valeur jsonb,
  maj timestamptz not null default now()
);

-- Fiche d'identité de chaque fichier suivi (05/12, plan « collecte sans trou », étape 1 ; api/_pieces.js) : lue UNE fois dans le
-- CONTENU du fichier (texte du PDF ou OCR, puis IA), relue seulement si le fichier change (modifie). Clé = id OneDrive du fichier.
-- type_doc = id du document attendu (config/lmnp.json, config/gestion.json) ou null ; periode AAAA-MM, AAAA-Qn, AAAA ou null.
create table if not exists qg_pieces (
  id text primary key,
  nom text not null,
  dossier text,
  modifie timestamptz,
  fournisseur text,
  type_doc text,
  periode text check (periode is null or periode ~ '^20[0-9]{2}(-(0[1-9]|1[0-2])|-Q[1-4])?$'),
  montant_centimes bigint,
  bien text,
  confiance real check (confiance is null or (confiance >= 0 and confiance <= 1)),
  source text not null default 'contenu' check (source in ('contenu', 'nom', 'franck')),
  lu_le timestamptz not null default now(),
  erreur text,
  date_piece date -- 07/12 (COL19) : date exacte de la pièce (facture électronique ou nom donné au rangement), lue d'abord par les doublons
);
-- base déjà créée avant le 07/12 : ajouter la colonne (sans elle, api/_pieces.js écrit les fiches sans la date et le signale)
alter table qg_pieces add column if not exists date_piece date;
create index if not exists qg_pieces_bien on qg_pieces (bien, type_doc);

-- Sécurité : personne d'autre que le serveur de Mon QG (clé de service) ne peut lire ou écrire ces tables.
alter table qg_taches enable row level security;
alter table qg_relances enable row level security;
alter table qg_questions enable row level security;
alter table qg_dossiers enable row level security;
alter table qg_mails_suivis enable row level security;
alter table qg_historique enable row level security;
alter table qg_etat enable row level security;
alter table qg_pieces enable row level security;
