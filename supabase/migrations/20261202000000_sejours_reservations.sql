-- Séjours Orion, suite : réservation et paiement par les personnes retenues après l'appel.
-- À exécuter une fois dans Supabase, APRÈS 20261201000000_sejours.sql :
-- SQL Editor > New query (onglet vide) > coller > Run.
--
-- Déroulé : après l'appel, l'administratrice passe la demande en « Retenu » et envoie une
-- invitation. La personne reçoit un lien personnel (valable 72 h), choisit sa chambre parmi
-- celles qui ont encore de la place et paie l'acompte. Le solde se paie ensuite depuis le
-- même lien. Le paiement passe par Stripe ; le webhook met la réservation à jour.

-- ---------------------------------------------------------------------------
-- Réglages de paiement de chaque séjour
-- ---------------------------------------------------------------------------
alter table public.sejours
  add column acompte_pourcent  integer not null default 30 check (acompte_pourcent between 1 and 100),
  add column date_debut        date;   -- premier jour du séjour (règle d'annulation, échéance du solde)

-- Séjour « à venir » : inscriptions fermées, page visible seulement par l'administratrice (aperçu).
-- (Déjà dans la migration précédente ; répété ici pour les bases où elle a été exécutée avant ce changement.)
create or replace function public.sejour_detail(sejour text)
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
  where s.id = sejour and s.publie and (s.statut <> 'envisage' or public.is_admin());
$$;

-- ---------------------------------------------------------------------------
-- Réservations
-- ---------------------------------------------------------------------------
create table public.sejour_reservations (
  id                        uuid primary key default gen_random_uuid(),
  sejour_id                 text not null references public.sejours (id) on update cascade,
  demande_id                uuid references public.appel_demandes (id) on delete set null,
  user_id                   uuid references auth.users (id) on delete set null,
  email                     text not null,
  prenom                    text not null,
  nom                       text not null,
  -- Lien personnel : /sejours/reserver/<token>. L'invitation expire, pas le paiement du solde.
  token                     text not null unique,
  expire_le                 timestamptz not null,
  -- invitee : lien envoyé ; acompte : place réservée ; payee : tout est réglé ; annulee : place libérée
  statut                    text not null default 'invitee' check (statut in ('invitee', 'acompte', 'payee', 'annulee')),
  chambre_id                uuid references public.sejour_chambres (id) on delete set null,
  chambre_nom               text,                    -- gardé si la chambre est renommée ou supprimée
  prix_cents                integer,                 -- prix de la chambre au moment de la réservation
  acompte_cents             integer,
  montant_paye_cents        integer not null default 0,
  acompte_rembourse_cents   integer not null default 0,
  solde_rembourse_cents     integer not null default 0,
  acompte_session_id        text unique,
  acompte_payment_intent_id text unique,
  acompte_paye_le           timestamptz,
  solde_session_id          text unique,
  solde_payment_intent_id   text unique,
  solde_paye_le             timestamptz,
  solde_demande_le          timestamptz,             -- dernier e-mail « solde à régler »
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

create index sejour_reservations_sejour_idx on public.sejour_reservations (sejour_id);
create index sejour_reservations_email_idx on public.sejour_reservations (lower(email));
create index sejour_reservations_user_idx on public.sejour_reservations (user_id);

create trigger sejour_reservations_touch before update on public.sejour_reservations
  for each row execute function public.touch_updated_at();

alter table public.sejour_reservations enable row level security;

-- L'administratrice voit et gère tout ; chacun voit ses propres réservations (espace client).
-- Les paiements sont enregistrés par le serveur (fonctions Netlify, webhook Stripe).
create policy "sejour_reservations_admin" on public.sejour_reservations for all
  using (public.is_admin()) with check (public.is_admin());
create policy "sejour_reservations_own" on public.sejour_reservations for select
  using (user_id = auth.uid());

-- À l'inscription : rattache aussi les réservations de séjour faites avec le même e-mail.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  update public.orders set user_id = new.id
   where user_id is null and lower(email) = lower(new.email);
  update public.enrollments set user_id = new.id
   where user_id is null and lower(email) = lower(new.email);
  update public.sejour_reservations set user_id = new.id
   where user_id is null and lower(email) = lower(new.email);
  return new;
end;
$$;
