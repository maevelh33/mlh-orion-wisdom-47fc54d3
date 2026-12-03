-- Séjours Orion : liste prioritaire et 48 h d'avance pour réserver.
-- À exécuter une fois dans Supabase, APRÈS 20261204000000_mes_sejours.sql :
-- SQL Editor > New query (onglet vide) > coller > Run.
--
-- Les adresses de la liste prioritaire sont gardées ici, visibles de la seule administratrice.
-- (Elles ne sont jamais écrites dans le code : le dépôt est public.)
-- Chaque séjour peut avoir une date d'ouverture des inscriptions : pendant les 48 h qui
-- suivent, seules les personnes de la liste peuvent réserver leur appel découverte ;
-- ensuite, les inscriptions sont ouvertes à tous.

create table public.liste_prioritaire (
  email     text primary key check (email = lower(email) and email like '%_@_%'),
  ajoute_le timestamptz not null default now()
);

alter table public.liste_prioritaire enable row level security;
create policy "liste_prioritaire_admin" on public.liste_prioritaire for all
  using (public.is_admin()) with check (public.is_admin());

alter table public.sejours
  add column ouverture_inscriptions timestamptz;   -- début des 48 h réservées à la liste prioritaire

-- La date d'ouverture est publique (affichée sur la page du séjour).
create or replace function public.sejour_detail(sejour text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', s.id, 'titre', s.titre, 'sous_titre', s.sous_titre, 'resume', s.resume,
    'presentation', s.presentation, 'statut', s.statut, 'format', s.format, 'ambiance', s.ambiance,
    'lieu', case when s.lieu_confirme and s.lieu <> '' then s.lieu end,
    'dates', case when s.dates_confirmees and s.dates <> '' then s.dates end,
    'date_limite_inscription', s.date_limite_inscription,
    'participants_min', s.participants_min,
    'ouverture_inscriptions', s.ouverture_inscriptions,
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
                                          'prix_duo_cents', case when c.confirmee then c.prix_duo_cents end,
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

-- L'espace personnel indique aussi si la personne fait partie de la liste prioritaire.
create or replace function public.mes_sejours()
returns jsonb
language sql stable security definer set search_path = public as $$
  with moi as (
    select u.id, lower(u.email) as email from auth.users u where u.id = auth.uid()
  ),
  inscrits as (
    select r.sejour_id, sum(case when r.duo then 2 else 1 end)::int as n
      from public.sejour_reservations r
     where r.statut in ('acompte', 'payee')
     group by r.sejour_id
  ),
  sejours as (
    select s.*,
           (s.annule_le is null and (s.participants_min is null or coalesce(i.n, 0) >= s.participants_min)) as confirme
      from public.sejours s left join inscrits i on i.sejour_id = s.id
  )
  select jsonb_build_object(
    'prioritaire', exists (select 1 from public.liste_prioritaire l join moi on l.email = moi.email),
    'reservations', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', r.id,
               'token', case when r.statut <> 'annulee' then r.token end,
               'statut', r.statut,
               'expire_le', r.expire_le,
               'chambre', r.chambre_nom,
               'duo', r.duo,
               'prix_cents', r.prix_cents,
               'acompte_cents', r.acompte_cents,
               'paye_cents', r.montant_paye_cents,
               'rembourse_cents', r.acompte_rembourse_cents + r.solde_rembourse_cents,
               'acompte_paye_le', r.acompte_paye_le,
               'solde_paye_le', r.solde_paye_le,
               'sejour', jsonb_build_object(
                 'id', s.id, 'titre', s.titre, 'sous_titre', s.sous_titre,
                 'lieu', case when s.lieu_confirme and s.lieu <> '' then s.lieu end,
                 'dates', case when s.dates_confirmees and s.dates <> '' then s.dates end,
                 'date_limite_inscription', s.date_limite_inscription,
                 'participants_min', s.participants_min,
                 'annule', s.annule_le is not null,
                 'confirme', s.confirme,
                 'whatsapp', case when s.confirme and r.statut in ('acompte', 'payee') then s.whatsapp_url end))
             order by r.created_at desc)
        from public.sejour_reservations r
        join sejours s on s.id = r.sejour_id
        join moi on r.user_id = moi.id or lower(r.email) = moi.email), '[]'::jsonb),
    'appels', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', d.id,
               'sejour', coalesce(s.titre, 'Séjour Orion'),
               'sejour_id', d.sejour_id,
               'appel_le', d.appel_le,
               'etat', case when d.appel_le is null then 'a_planifier' else 'prevu' end)
             order by d.created_at desc)
        from public.appel_demandes d
        join moi on lower(d.email) = moi.email
        left join public.sejours s on s.id = d.sejour_id
       -- Seulement les appels à venir : une fois l'appel passé, il disparaît de l'espace.
       where d.statut = 'a_appeler' and (d.appel_le is null or d.appel_le > now())), '[]'::jsonb)
  );
$$;

revoke all on function public.mes_sejours() from public;
grant execute on function public.mes_sejours() to authenticated;
