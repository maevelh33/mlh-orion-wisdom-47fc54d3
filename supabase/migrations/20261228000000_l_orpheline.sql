-- « Chaton » devient « L'orpheline » (commandes, paiement, e-mails, administration).
-- À exécuter une fois dans Supabase : SQL Editor > New query (onglet vide) > coller > Run.
-- L'identifiant du livre reste « chaton » : les commandes déjà passées y sont rattachées.
update public.products set title = 'L''orpheline' where id = 'chaton';
