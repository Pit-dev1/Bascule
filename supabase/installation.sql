-- =====================================================================
--  BASCULE : INSTALLATION COMPLÈTE DE LA BASE (un seul script)
--  À coller dans Supabase : SQL Editor > New query > Run
--
--  - Nouvelle installation : lance-le une fois, il crée tout.
--  - Base existante : tu peux le relancer sans risque, il ne recrée
--    que ce qui manque et ne supprime aucune donnée.
--
--  ⚠️ Avant de lancer, modifie les 2 lignes marquées ★ :
--     ★1 le code d'invitation (vide '' = inscription libre)
--     ★2 l'adresse de TON projet Supabase (Project URL + /functions/v1/rappels)
--  Si la base existe déjà, le code d'invitation n'est pas écrasé
--  (pour le changer, voir README.md).
-- =====================================================================

-- #####################################################################
--  1. Tables de base : profils, pesées, séances
-- #####################################################################

create table if not exists public.profils (
  id uuid primary key references auth.users on delete cascade,
  prenom text,
  sexe text,                       -- 'homme' | 'femme'
  date_naissance date,
  taille_cm numeric not null,
  poids_depart numeric not null,
  date_depart date not null,
  poids_objectif numeric not null,
  jour_pesee int default 1,        -- 0 = dimanche ... 6 = samedi
  niveau text default 'sedentaire',-- sedentaire | debutant | intermediaire | confirme
  limitations text[] default '{}', -- genoux | dos | epaules | poignets
  lieu text default 'maison',      -- maison | salle
  materiel_maison text[] default '{}',
  materiel_salle text[] default '{}',
  jours_sport int[] default '{1,3,5}',
  duree_seance int default 45,
  programme_debut date default current_date,
  palier int default 0,
  palier_maj date,
  created_at timestamptz default now()
);

create table if not exists public.pesees (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  date date not null,
  poids numeric not null,
  tour_taille numeric,
  note text,
  unique (user_id, date)
);

create table if not exists public.seances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  date date not null,
  lieu text,
  type text,
  contenu jsonb,
  terminee boolean default false,
  ressenti int,                    -- 1 trop facile ... 5 trop dur
  douleur boolean default false,
  duree_min int,
  note text,
  unique (user_id, date)
);

alter table public.profils enable row level security;
alter table public.pesees  enable row level security;
alter table public.seances enable row level security;

drop policy if exists "profil perso" on public.profils;
create policy "profil perso" on public.profils
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "pesees perso" on public.pesees;
create policy "pesees perso" on public.pesees
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "seances perso" on public.seances;
create policy "seances perso" on public.seances
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- #####################################################################
--  2. Code d'invitation, rappels, notifications, planificateur
-- #####################################################################

-- ---------- Réglages privés (invisibles depuis l'appli) ----------
create table if not exists public.reglages_prives (cle text primary key, valeur text);
alter table public.reglages_prives enable row level security;   -- aucune règle = personne n'y accède via l'appli
revoke all on public.reglages_prives from anon, authenticated;

insert into public.reglages_prives (cle, valeur) values
  ('code_invitation', 'A-CHANGER'),                         -- ★1 ton code d'invitation, EN MAJUSCULES (ne le publie jamais ici)
  ('cron_secret', replace(gen_random_uuid()::text, '-', ''))
on conflict (cle) do nothing;

-- ---------- Inscription : vérifie le code d'invitation ----------
create or replace function public.verifier_code_invitation() returns trigger
language plpgsql security definer set search_path = public as $$
declare attendu text;
begin
  select valeur into attendu from public.reglages_prives where cle = 'code_invitation';
  if attendu is null or attendu = '' then return new; end if;   -- code vide = inscription libre
  if coalesce(new.raw_user_meta_data->>'code_invitation', '') <> attendu then
    raise exception 'CODE_INVITATION_INVALIDE';
  end if;
  return new;
end $$;
drop trigger if exists verifier_code_invitation on auth.users;
create trigger verifier_code_invitation before insert on auth.users
  for each row execute function public.verifier_code_invitation();

-- ---------- Réglages des rappels dans le profil ----------
alter table public.profils
  add column if not exists fuseau text default 'Europe/Paris',
  add column if not exists rappel_sport boolean default false,
  add column if not exists rappel_sport_semaine text default '17:15',
  add column if not exists rappel_sport_weekend text default '09:00',
  add column if not exists rappel_pesee boolean default false,
  add column if not exists rappel_pesee_heure text default '08:00',
  add column if not exists rappel_sport_envoye date,
  add column if not exists rappel_pesee_envoye date;

-- Pesée quotidienne (2026-12-18) : une heure de rappel par jour, clés "0" (dimanche) à "6" (samedi),
-- valeur "HH:MM" ou "" (pas de rappel ce jour). Absente : rappel_pesee_heure tous les jours.
alter table public.profils add column if not exists rappel_pesee_heures jsonb;

-- ---------- Appareils abonnés aux notifications ----------
create table if not exists public.abonnements_push (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  appareil text,
  created_at timestamptz default now()
);
alter table public.abonnements_push enable row level security;
drop policy if exists "abonnements perso" on public.abonnements_push;
create policy "abonnements perso" on public.abonnements_push
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.abonnements_push to authenticated;

-- ---------- Planificateur : appelle la fonction « rappels » toutes les 5 min ----------
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('rappels-ma-forme') where exists (select 1 from cron.job where jobname = 'rappels-ma-forme');  -- ancien nom
select cron.unschedule('rappels-bascule') where exists (select 1 from cron.job where jobname = 'rappels-bascule');
select cron.schedule('rappels-bascule', '*/5 * * * *', $job$
  select net.http_post(
    url := 'https://maebasyyfdueqtzkonie.supabase.co/functions/v1/rappels',   -- ★2 adresse de ton projet
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-cron-secret', (select valeur from public.reglages_prives where cle = 'cron_secret')),
    body := '{}'::jsonb
  );
$job$);

-- ---------- Correctif : droits du serveur (fonction « rappels ») ----------
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;

-- #####################################################################
--  3. Repas, calories, aliments favoris, activités libres
-- #####################################################################

-- Réglages calories dans le profil
alter table public.profils
  add column if not exists activite_quotidienne text default 'assis',  -- assis | debout | physique
  add column if not exists objectif_kcal int;                          -- vide = calcul automatique

-- Aliments mangés (valeurs pour 100 g gardées pour pouvoir les réutiliser)
create table if not exists public.repas_entrees (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  date date not null,
  repas text not null,            -- petit_dej | dejeuner | diner | collation
  source text,                    -- ciqual | off (Open Food Facts) | rapide
  code text,
  nom text not null,
  quantite_g numeric,
  kcal numeric not null,
  proteines numeric, glucides numeric, lipides numeric,
  kcal100 numeric, prot100 numeric, gluc100 numeric, lip100 numeric,
  portion_g numeric, portion_label text,
  created_at timestamptz default now()
);
create index if not exists repas_entrees_jour on public.repas_entrees (user_id, date);

-- Aliments favoris
create table if not exists public.aliments_favoris (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  cle text not null,              -- source:code
  source text, code text, nom text not null,
  kcal100 numeric, prot100 numeric, gluc100 numeric, lip100 numeric,
  portion_g numeric, portion_label text,
  created_at timestamptz default now(),
  unique (user_id, cle)
);

-- Activités libres (marche, vélo, jardinage…)
create table if not exists public.activites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  date date not null,
  type text, nom text not null,
  minutes int not null,
  met numeric not null,
  created_at timestamptz default now()
);

alter table public.repas_entrees enable row level security;
alter table public.aliments_favoris enable row level security;
alter table public.activites enable row level security;

drop policy if exists "repas perso" on public.repas_entrees;
create policy "repas perso" on public.repas_entrees for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "favoris perso" on public.aliments_favoris;
create policy "favoris perso" on public.aliments_favoris for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "activites perso" on public.activites;
create policy "activites perso" on public.activites for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update, delete on public.repas_entrees, public.aliments_favoris, public.activites to authenticated;
grant all on public.repas_entrees, public.aliments_favoris, public.activites to service_role;

-- #####################################################################
--  4. Rappels de repas
-- #####################################################################

alter table public.profils
  add column if not exists rappel_pdj boolean default false,
  add column if not exists rappel_pdj_heure text default '08:30',
  add column if not exists rappel_pdj_envoye date,
  add column if not exists rappel_dej boolean default false,
  add column if not exists rappel_dej_heure text default '13:00',
  add column if not exists rappel_dej_envoye date,
  add column if not exists rappel_din boolean default false,
  add column if not exists rappel_din_heure text default '20:00',
  add column if not exists rappel_din_envoye date;

-- #####################################################################
--  5. Import des données de l'app Santé (montre)
-- #####################################################################

-- Clé personnelle qui relie le raccourci iPhone au compte
alter table public.profils add column if not exists cle_sante text;
create unique index if not exists profils_cle_sante on public.profils (cle_sante) where cle_sante is not null;

-- Activités venant de la montre (une ligne par jour, remplacée à chaque envoi)
alter table public.activites
  add column if not exists source text,
  add column if not exists ext_id text;

-- Totaux du jour envoyés par le raccourci
create table if not exists public.sante_jour (
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  date date not null,
  pas int,
  kcal_actives int,
  minutes_exercice int,
  maj timestamptz default now(),
  primary key (user_id, date)
);
alter table public.sante_jour enable row level security;
drop policy if exists "sante perso" on public.sante_jour;
create policy "sante perso" on public.sante_jour for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.sante_jour to authenticated;
grant all on public.sante_jour to service_role;

-- #####################################################################
--  6. Rythme de perte et part du sport dans le budget calories
-- #####################################################################

alter table public.profils add column if not exists rythme_perte numeric default 0.5;
alter table public.profils add column if not exists part_sport integer default 100;

-- #####################################################################
--  7. Menus de la semaine : réponses au questionnaire de goûts
--     (régime, allergies, aliments évités, temps, matériel, budget…)
-- #####################################################################

alter table public.profils add column if not exists pref_repas jsonb;

-- Menus de la semaine proposés par l'appli (une ligne par semaine)
create table if not exists public.menus_semaine (
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  lundi date not null,
  contenu jsonb not null,
  maj timestamptz default now(),
  primary key (user_id, lundi)
);
alter table public.menus_semaine enable row level security;
drop policy if exists "menus perso" on public.menus_semaine;
create policy "menus perso" on public.menus_semaine for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.menus_semaine to authenticated;
grant all on public.menus_semaine to service_role;

-- Placard : ce que l'utilisateur a déjà à la maison (liste d'ingrédients de js/recettes.js)
alter table public.profils add column if not exists placard jsonb;

-- Tickets de caisse importés (dépenses de courses, pour le budget)
create table if not exists public.tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  date date not null,
  magasin text,
  total numeric(8,2) not null,
  lignes jsonb,
  created_at timestamptz default now()
);
create index if not exists tickets_user_date on public.tickets (user_id, date);
alter table public.tickets enable row level security;
drop policy if exists "tickets perso" on public.tickets;
create policy "tickets perso" on public.tickets for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.tickets to authenticated;
grant all on public.tickets to service_role;

-- Unité des aliments du journal et des favoris : « ml » pour les liquides (vide = grammes)
alter table public.repas_entrees add column if not exists unite text;
alter table public.aliments_favoris add column if not exists unite text;

-- Pas ajoutés à la main dans l'appli (s'ajoutent à ceux de la montre, jamais écrasés par ses envois)
alter table public.sante_jour add column if not exists pas_ajoutes integer default 0;

-- Eau bue dans la journée (ml), notée avec le bouton « + un verre » (jamais écrite par la montre)
alter table public.sante_jour add column if not exists eau_ml integer;

-- #####################################################################
--  Garmin Connect (fonction « garmin ») : import des activités et des
--  totaux du jour, bouton « Synchroniser maintenant » + chaque soir 23 h 59
-- #####################################################################

-- Accès Garmin de chaque personne (jetons seulement, JAMAIS le mot de passe).
-- Aucune règle d'accès = illisible depuis l'appli, seule la fonction y touche.
create table if not exists public.garmin_comptes (
  user_id uuid primary key references auth.users on delete cascade,
  jeton_acces text,
  jeton_renouv text,
  client_id text,
  nom_garmin text,
  mfa_etat jsonb,
  relie_le timestamptz,
  derniere_synchro timestamptz,
  erreur text
);
alter table public.garmin_comptes enable row level security;
revoke all on public.garmin_comptes from anon, authenticated;
grant all on public.garmin_comptes to service_role;

-- Ce que l'appli peut afficher (relié ou non, dernière synchro, message)
alter table public.profils
  add column if not exists garmin_relie boolean default false,
  add column if not exists garmin_synchro timestamptz,
  add column if not exists garmin_message text;

-- Détails des activités venues de Garmin
alter table public.activites
  add column if not exists kcal integer,
  add column if not exists distance_m integer,
  add column if not exists fc_moy integer,
  add column if not exists fc_max integer,
  add column if not exists heure text;

-- Origine des totaux du jour : 'garmin' l'emporte sur le raccourci Santé
alter table public.sante_jour add column if not exists source text;

-- Synchro automatique à 23 h 59 heure de Paris (21 h 59 et 22 h 59 UTC :
-- la fonction ne garde que l'appel qui tombe à 23 h, été comme hiver)
select cron.unschedule('garmin-ma-forme') where exists (select 1 from cron.job where jobname = 'garmin-ma-forme');  -- ancien nom
select cron.unschedule('garmin-bascule') where exists (select 1 from cron.job where jobname = 'garmin-bascule');
select cron.schedule('garmin-bascule', '59 21,22 * * *', $job$
  select net.http_post(
    url := 'https://maebasyyfdueqtzkonie.supabase.co/functions/v1/garmin',   -- ★2 adresse de ton projet
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-cron-secret', (select valeur from public.reglages_prives where cle = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$job$);

-- Raccourci Santé désactivable (Profil › Montre & app Santé) quand Garmin Connect suffit
alter table public.profils add column if not exists raccourci_sante boolean default true;

-- Objectifs choisis (Profil › Mes objectifs) : poids, sport, repas (menus), cal (journal).
-- Vide = pas encore choisi : l'appli affiche tout et propose le choix une fois.
alter table public.profils add column if not exists modules text[];

-- Plats maison : un plat cuisiné pour plusieurs repas (ingrédients + poids cuit).
-- Dans le journal, on note ensuite le poids mangé ; les calories suivent (pour 100 g du plat).
create table if not exists public.plats_maison (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  nom text not null,
  ingredients jsonb not null default '[]'::jsonb,   -- [{source, code, nom, g, unite, kcal100, prot100, gluc100, lip100}]
  poids_cuit numeric,           -- poids du plat une fois cuit (vide = somme des ingrédients)
  parts int,                    -- nombre de parts prévues (facultatif)
  kcal100 numeric, prot100 numeric, gluc100 numeric, lip100 numeric,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index if not exists plats_maison_user on public.plats_maison (user_id);
alter table public.plats_maison enable row level security;
drop policy if exists "plats perso" on public.plats_maison;
create policy "plats perso" on public.plats_maison for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.plats_maison to authenticated;
grant all on public.plats_maison to service_role;
