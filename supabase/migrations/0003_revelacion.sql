create table public.reveals (
 event_slug text primary key,
 gender text not null check(gender in ('boy','girl')),
 revealed_at timestamptz
);
alter table public.reveals enable row level security;
revoke all on table public.reveals from public, anon, authenticated;
grant all on table public.reveals to service_role;

create function public.guardar_genero(p_event_slug text,p_gender text)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(p_event_slug,0));
 if exists(select 1 from public.reveals where event_slug=p_event_slug and revealed_at is not null) then raise exception 'No disponible'; end if;
 insert into public.reveals(event_slug,gender) values(p_event_slug,p_gender)
 on conflict(event_slug) do update set gender=excluded.gender;
end; $$;
create function public.revelar_evento(p_event_slug text)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(p_event_slug,0));
 update public.reveals set revealed_at=now() where event_slug=p_event_slug and revealed_at is null;
 if not found then raise exception 'No disponible'; end if;
end; $$;
create or replace function public.votar_encuesta(p_event_slug text,p_device_hash text,p_guess text)
returns table(nino bigint,nina bigint) language plpgsql security definer set search_path = pg_catalog, public as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(p_event_slug,0));
 if exists(select 1 from public.reveals where event_slug=p_event_slug and revealed_at is not null) then raise exception 'Encuesta cerrada'; end if;
 insert into public.votes(event_slug,device_hash,guess) values(p_event_slug,p_device_hash,p_guess)
 on conflict(event_slug,device_hash) do update set guess=excluded.guess,updated_at=now();
 return query select count(*) filter(where v.guess='nino'),count(*) filter(where v.guess='nina') from public.votes v where v.event_slug=p_event_slug;
end; $$;
revoke all on function public.guardar_genero(text,text) from public, anon, authenticated;
revoke all on function public.revelar_evento(text) from public, anon, authenticated;
revoke all on function public.votar_encuesta(text,text,text) from public, anon, authenticated;
grant execute on function public.guardar_genero(text,text) to service_role;
grant execute on function public.revelar_evento(text) to service_role;
grant execute on function public.votar_encuesta(text,text,text) to service_role;

create function public.contar_votos(p_event_slug text)
returns table(nino bigint,nina bigint) language sql stable security definer set search_path = pg_catalog, public as $$
 select count(*) filter(where v.guess='nino'),count(*) filter(where v.guess='nina')
 from public.votes v where v.event_slug=p_event_slug;
$$;
revoke all on function public.contar_votos(text) from public, anon, authenticated;
grant execute on function public.contar_votos(text) to service_role;
