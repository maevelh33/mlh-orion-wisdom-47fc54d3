-- Séjours Orion : offre Duo sur les chambres.
-- À exécuter une fois dans Supabase, APRÈS 20261202000000_sejours_reservations.sql :
-- SQL Editor > New query (onglet vide) > coller > Run.
--
-- Une chambre peut avoir, en plus de son prix par personne, un prix Duo : le prix total
-- pour deux personnes qui la partagent (couple, ami·e…). La personne retenue après l'appel
-- choisit alors « Seul·e » ou « En duo » et indique le nom de la personne qui l'accompagne.
-- Une réservation en duo compte pour deux places de la chambre.

alter table public.sejour_chambres
  add column prix_duo_cents integer check (prix_duo_cents >= 0);   -- prix total pour deux personnes

alter table public.sejour_reservations
  add column duo          boolean not null default false,
  add column accompagnant text;                                     -- nom de la personne qui accompagne (duo)

-- Le prix Duo est flouté (null) tant que la chambre n'est pas confirmée, comme les autres champs.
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
