-- Séjours Orion : l'espace personnel affiche la date limite du solde (30 jours avant le début).
-- À exécuter une fois dans Supabase, APRÈS 20261205000000_liste_prioritaire.sql :
-- SQL Editor > New query (onglet vide) > coller > Run.
--
-- Seul changement : mes_sejours() renvoie aussi la date de début du séjour (date_debut) ;
-- le site en déduit la date limite du solde.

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
                 'date_debut', s.date_debut,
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
