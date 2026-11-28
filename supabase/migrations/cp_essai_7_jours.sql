-- Commerce Pro : essai gratuit ramené à 7 jours (nouveaux comptes seulement).
create or replace function cp_priv.apres_commerce() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.cp_membres(commerce_id,user_id,nom,role)
  values(new.id,new.proprietaire,coalesce((select u.raw_user_meta_data->>'nom' from auth.users u where u.id=new.proprietaire),''),'proprietaire')
  on conflict do nothing;
  insert into public.cp_abonnements(proprietaire,formule,fin) values(new.proprietaire,'essai',current_date+7) on conflict do nothing;
  return new;
end $$;
