-- Séjours Orion : une chambre peut être marquée « complète ».
-- À exécuter une fois dans Supabase, APRÈS 20261206000000_solde_espace_personnel.sql :
-- SQL Editor > New query (onglet vide) > coller > Run.
--
-- L'administratrice coche « Complète » sur une chambre : la page du séjour l'affiche avec un
-- bandeau « Complet » et elle n'est plus proposée à la réservation. Une chambre dont toutes les
-- places sont réservées (acompte ou solde payés) s'affiche aussi complète, sans rien cocher.

alter table public.sejour_chambres
  add column complete boolean not null default false;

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
                                          'places', case when c.confirmee then c.places end,
                                          'complete', c.complete or coalesce((
                                            select sum(case when r.duo then 2 else 1 end)
                                              from public.sejour_reservations r
                                             where r.chambre_id = c.id and r.statut in ('acompte', 'payee')), 0)
                                            >= coalesce(c.places, case when c.prix_duo_cents is not null then 2 else 1 end))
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
