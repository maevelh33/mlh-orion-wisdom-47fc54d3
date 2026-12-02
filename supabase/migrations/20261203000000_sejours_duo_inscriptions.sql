-- Séjours Orion : offre Duo sur les chambres, date limite d'inscription et minimum de participants.
-- À exécuter une fois dans Supabase, APRÈS 20261202000000_sejours_reservations.sql :
-- SQL Editor > New query (onglet vide) > coller > Run.
--
-- Une chambre peut avoir, en plus de son prix par personne, un prix Duo : le prix total
-- pour deux personnes qui la partagent (couple, ami·e…). La personne retenue après l'appel
-- choisit alors « Seul·e » ou « En duo ».
-- Une réservation en duo compte pour deux places de la chambre.
--
-- Chaque séjour peut aussi avoir une date limite d'inscription et un nombre minimum de
-- participants. Après cette date, plus d'appel ni de nouvelle réservation. Si le minimum
-- n'est pas atteint, l'administratrice annule le séjour : tout le monde est remboursé à 100 %.
-- Une fois le séjour confirmé, les participants qui ont payé reçoivent le lien du groupe
-- WhatsApp privé (jamais visible du public : il n'est pas dans sejour_detail).

alter table public.sejour_chambres
  add column prix_duo_cents integer check (prix_duo_cents >= 0);   -- prix total pour deux personnes

alter table public.sejour_reservations
  add column duo boolean not null default false;   -- réservation en duo (deux places)

alter table public.sejours
  add column date_limite_inscription date,                                   -- dernier jour pour s'inscrire
  add column participants_min        integer check (participants_min > 0),   -- en dessous, le séjour est annulé
  add column annule_le               timestamptz,                            -- séjour annulé (tous remboursés)
  add column whatsapp_url            text;                                   -- groupe privé des participants

-- Le prix Duo est flouté (null) tant que la chambre n'est pas confirmée, comme les autres champs.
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
