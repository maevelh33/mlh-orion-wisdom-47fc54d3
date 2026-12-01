-- Séjours Orion : séjours (photos, chambres, activités) et appels découverte.
-- À exécuter une fois dans Supabase : SQL Editor > New query (onglet vide) > coller > Run.
-- Tout se modifie depuis l'administration (onglet « Séjours »). Ce qui n'est pas encore
-- « confirmé » est masqué par le serveur : le site l'affiche flouté, sans le vrai contenu.

-- ---------------------------------------------------------------------------
-- Séjours
-- ---------------------------------------------------------------------------
create table public.sejours (
  id                 text primary key,                -- dans l'adresse : /sejours/chalet
  position           integer not null default 0,
  titre              text not null,                   -- « Séjour dans un Chalet »
  sous_titre         text not null default '',        -- « La neige, le calme, … »
  resume             text not null default '',        -- quelques lignes sur la carte
  presentation       text not null default '',        -- texte de la page du séjour
  -- ouvert : inscriptions ouvertes (page et appel) ; envisage : à venir, carte seule ; complet : page sans appel
  statut             text not null default 'envisage' check (statut in ('ouvert', 'envisage', 'complet')),
  format             text not null default '',        -- « Week-end », « Semaine »…
  lieu               text not null default '',
  lieu_confirme      boolean not null default false,
  dates              text not null default '',
  dates_confirmees   boolean not null default false,
  ambiance           text[] not null default array['#efe3cc', '#b59a6e', '#4b3a30'],  -- couleurs sans photo
  publie             boolean not null default true,
  updated_at         timestamptz not null default now()
);

create table public.sejour_photos (
  id          uuid primary key default gen_random_uuid(),
  sejour_id   text not null references public.sejours (id) on delete cascade on update cascade,
  position    integer not null default 0,
  path        text not null,                          -- dans le stockage « sejours »
  legende     text not null default '',
  confirmee   boolean not null default false,
  created_at  timestamptz not null default now()
);

create table public.sejour_chambres (
  id           uuid primary key default gen_random_uuid(),
  sejour_id    text not null references public.sejours (id) on delete cascade on update cascade,
  position     integer not null default 0,
  nom          text not null,                         -- « Chambre double », « Suite »
  vip          boolean not null default false,        -- rangée dans « Catégorie VIP »
  description  text not null default '',
  couchage     text not null default '',              -- « 1 lit double », « 2 lits simples »
  avantages    text not null default '',              -- un avantage par ligne (VIP surtout)
  prix_cents   integer check (prix_cents >= 0),       -- prix par personne pour le séjour
  places       integer check (places > 0),            -- nombre de personnes dans cette formule
  photo_path   text,
  confirmee    boolean not null default false,
  created_at   timestamptz not null default now()
);

create table public.sejour_activites (
  id           uuid primary key default gen_random_uuid(),
  sejour_id    text not null references public.sejours (id) on delete cascade on update cascade,
  position     integer not null default 0,
  moment       text not null default '',              -- « Jour 1 · soir »
  titre        text not null,
  description  text not null default '',
  confirmee    boolean not null default false,
  created_at   timestamptz not null default now()
);

create index sejour_photos_idx on public.sejour_photos (sejour_id, position);
create index sejour_chambres_idx on public.sejour_chambres (sejour_id, position);
create index sejour_activites_idx on public.sejour_activites (sejour_id, position);

create trigger sejours_touch before update on public.sejours
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Appels découverte (15 minutes, gratuits) avant toute réservation
-- ---------------------------------------------------------------------------
create table public.appel_creneaux (
  id             uuid primary key default gen_random_uuid(),
  debut          timestamptz not null unique,
  duree_minutes  integer not null default 15 check (duree_minutes > 0),
  created_at     timestamptz not null default now()
);

create table public.appel_demandes (
  id              uuid primary key default gen_random_uuid(),
  sejour_id       text references public.sejours (id) on delete set null on update cascade,
  prenom          text not null,
  nom             text not null,
  email           text not null,
  telephone       text not null,
  message         text not null default '',
  creneau_id      uuid unique references public.appel_creneaux (id) on delete set null,  -- un appel par créneau
  appel_le        timestamptz,                       -- date de l'appel (gardée si le créneau est libéré)
  disponibilites  text not null default '',          -- si aucun créneau ne convenait
  -- Suivi privé de l'administratrice (jamais montré aux participants).
  statut          text not null default 'a_appeler'
                    check (statut in ('a_appeler', 'appele', 'retenu', 'non_retenu', 'annule')),
  notes           text not null default '',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index appel_demandes_created_idx on public.appel_demandes (created_at desc);

create trigger appel_demandes_touch before update on public.appel_demandes
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Règles d'accès : tout est réservé à l'administratrice ; le public passe par
-- les fonctions ci-dessous, qui masquent ce qui n'est pas confirmé.
-- Les demandes d'appel sont enregistrées par le serveur (fonction Netlify).
-- ---------------------------------------------------------------------------
alter table public.sejours enable row level security;
alter table public.sejour_photos enable row level security;
alter table public.sejour_chambres enable row level security;
alter table public.sejour_activites enable row level security;
alter table public.appel_creneaux enable row level security;
alter table public.appel_demandes enable row level security;

create policy "sejours_admin" on public.sejours for all using (public.is_admin()) with check (public.is_admin());
create policy "sejour_photos_admin" on public.sejour_photos for all using (public.is_admin()) with check (public.is_admin());
create policy "sejour_chambres_admin" on public.sejour_chambres for all using (public.is_admin()) with check (public.is_admin());
create policy "sejour_activites_admin" on public.sejour_activites for all using (public.is_admin()) with check (public.is_admin());
create policy "appel_creneaux_admin" on public.appel_creneaux for all using (public.is_admin()) with check (public.is_admin());
create policy "appel_demandes_admin" on public.appel_demandes for all using (public.is_admin()) with check (public.is_admin());

-- Liste publique des séjours (cartes) : sans lieu ni dates.
create function public.sejours_liste()
returns table (id text, titre text, sous_titre text, resume text, statut text, format text, ambiance text[], couverture text, couverture_confirmee boolean)
language sql stable security definer set search_path = public as $$
  select s.id, s.titre, s.sous_titre, s.resume, s.statut, s.format, s.ambiance, c.path, c.confirmee
    from public.sejours s
    left join lateral (
      select p.path, p.confirmee from public.sejour_photos p where p.sejour_id = s.id order by p.position, p.created_at limit 1
    ) c on true
   where s.publie
   order by s.position, s.titre;
$$;

-- Page publique d'un séjour. Ce qui n'est pas confirmé revient vide (null) : le site
-- l'affiche flouté, et le vrai contenu ne quitte jamais le serveur.
create function public.sejour_detail(sejour text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', s.id, 'titre', s.titre, 'sous_titre', s.sous_titre, 'resume', s.resume,
    'presentation', s.presentation, 'statut', s.statut, 'format', s.format, 'ambiance', s.ambiance,
    'lieu', case when s.lieu_confirme and s.lieu <> '' then s.lieu end,
    'dates', case when s.dates_confirmees and s.dates <> '' then s.dates end,
    'photos', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'path', p.path, 'confirmee', p.confirmee,
                                          'legende', case when p.confirmee then p.legende end)
                       order by p.position, p.created_at)
        from public.sejour_photos p where p.sejour_id = s.id), '[]'::jsonb),
    'chambres', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'nom', c.nom, 'vip', c.vip, 'confirmee', c.confirmee,
                                          'photo_path', c.photo_path,
                                          'description', case when c.confirmee then c.description end,
                                          'couchage', case when c.confirmee then c.couchage end,
                                          'avantages', case when c.confirmee then c.avantages end,
                                          'prix_cents', case when c.confirmee then c.prix_cents end,
                                          'places', case when c.confirmee then c.places end)
                       order by c.position, c.created_at)
        from public.sejour_chambres c where c.sejour_id = s.id), '[]'::jsonb),
    'activites', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'moment', a.moment, 'confirmee', a.confirmee,
                                          'titre', case when a.confirmee then a.titre end,
                                          'description', case when a.confirmee then a.description end)
                       order by a.position, a.created_at)
        from public.sejour_activites a where a.sejour_id = s.id), '[]'::jsonb)
  )
  from public.sejours s
  -- Séjour « à venir » : inscriptions fermées, page visible seulement par l'administratrice (aperçu).
  where s.id = sejour and s.publie and (s.statut <> 'envisage' or public.is_admin());
$$;

-- Créneaux d'appel encore libres (au moins 2 h à l'avance), sans rien sur les autres demandes.
create function public.creneaux_libres()
returns table (id uuid, debut timestamptz, duree_minutes integer)
language sql stable security definer set search_path = public as $$
  select c.id, c.debut, c.duree_minutes
    from public.appel_creneaux c
   where c.debut > now() + interval '2 hours'
     and not exists (select 1 from public.appel_demandes d where d.creneau_id = c.id and d.statut <> 'annule')
   order by c.debut;
$$;

-- ---------------------------------------------------------------------------
-- Photos : stockage public « sejours » (seule l'administratrice y dépose des fichiers)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('sejours', 'sejours', true)
on conflict (id) do nothing;

create policy "sejours_photos_admin_insert" on storage.objects for insert
  with check (bucket_id = 'sejours' and public.is_admin());
create policy "sejours_photos_admin_update" on storage.objects for update
  using (bucket_id = 'sejours' and public.is_admin());
create policy "sejours_photos_admin_delete" on storage.objects for delete
  using (bucket_id = 'sejours' and public.is_admin());

-- ---------------------------------------------------------------------------
-- Séjours de départ (à compléter depuis l'administration)
-- ---------------------------------------------------------------------------
insert into public.sejours (id, position, titre, sous_titre, resume, statut, ambiance) values
  ('chalet', 1, 'Séjour dans un Chalet', 'La neige, le calme, les conversations au coin du feu',
   'Un chalet sous la neige, une cheminée, des lectures partagées et des soirées qui s''étirent. Le premier séjour Orion.',
   'ouvert', array['#dfe7ef', '#7d8fa6', '#4a3326']),
  ('chateau', 2, 'Séjour au Château', 'Les jardins, la bibliothèque, la beauté et l''éphémère',
   'Quelques jours dans un château, entre jardins, bibliothèque et longues promenades.',
   'envisage', array['#e9e1cf', '#8fa27a', '#5b6b4a']),
  ('villa', 3, 'Séjour dans une Villa', 'Le soleil, la mer, la joie de penser',
   'Une villa face à la mer, des matins lumineux et des conversations jusqu''au coucher du soleil.',
   'envisage', array['#f6d9a8', '#e3a46b', '#2f6f8f']),
  ('bord-de-mer', 4, 'Séjour en bord de mer', 'La mémoire, la mélancolie, la lumière d''automne',
   'Une maison face à la mer, des plages à perte de vue et la douceur de l''arrière-saison.',
   'envisage', array['#d9dcd6', '#9aa7a8', '#6b5a4a']),
  ('paris', 5, 'Séjour à Paris', 'Philosophie et littérature, dans l''esprit des salons',
   'Un appartement d''exception, des cafés littéraires et des maisons d''écrivains.',
   'envisage', array['#efe3cc', '#b59a6e', '#4b3a30']),
  ('bordeaux', 6, 'Séjour à Bordeaux', 'L''amitié, le rapport à soi, l''art de vivre',
   'Sur les pas de Montaigne, pour parler d''amitié et de ce qui nous rend heureux.',
   'envisage', array['#eadbc8', '#a8736a', '#5e1f2c']),
  ('lyon', 7, 'Séjour à Lyon', 'La table, le rire, la gourmandise',
   'Dans la ville de Rabelais, le séjour le plus festif.',
   'envisage', array['#f2dcb5', '#c98b4e', '#6a2f22']);

-- Exemple pour le chalet, entièrement flouté tant que rien n'est confirmé.
insert into public.sejour_chambres (sejour_id, position, nom, vip) values
  ('chalet', 1, 'Chambre partagée', false),
  ('chalet', 2, 'Chambre privée', false),
  ('chalet', 3, 'Suite', true);
insert into public.sejour_activites (sejour_id, position, moment, titre) values
  ('chalet', 1, 'Jour 1 · soir', 'Dîner d''accueil et premier cercle de conversation'),
  ('chalet', 2, 'Jour 2 · matin', 'Promenade dans la neige'),
  ('chalet', 3, 'Jour 2 · soir', 'Lectures au coin du feu');
