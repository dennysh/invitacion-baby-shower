alter table public.contributions add column thank_you_message text
 check (length(thank_you_message) between 1 and 280);
update public.contributions set thank_you_message = '¡Gracias, ' || guest_name || ', por acompañarnos en esta etapa!';

create table public.votes (
 id uuid primary key default gen_random_uuid(),
 event_slug text not null,
 device_hash text not null check(device_hash ~ '^[a-f0-9]{64}$'),
 guess text not null check(guess in ('nino','nina')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(event_slug,device_hash)
);
alter table public.votes enable row level security;
revoke all on table public.votes from anon, authenticated;
grant all on table public.votes to service_role;

create function public.votar_encuesta(p_event_slug text,p_device_hash text,p_guess text)
returns table(nino bigint,nina bigint) language plpgsql security definer set search_path = pg_catalog, public as $$
begin
 -- Serializa votos del mismo evento, incluido el recuento devuelto.
 perform pg_advisory_xact_lock(hashtextextended(p_event_slug,0));
 insert into public.votes(event_slug,device_hash,guess) values(p_event_slug,p_device_hash,p_guess)
 on conflict(event_slug,device_hash) do update set guess=excluded.guess,updated_at=now();
 return query select count(*) filter(where v.guess='nino'),count(*) filter(where v.guess='nina')
 from public.votes v where v.event_slug=p_event_slug;
end; $$;
revoke all on function public.votar_encuesta(text,text,text) from public, anon, authenticated;
grant execute on function public.votar_encuesta(text,text,text) to service_role;

create or replace function public.cambiar_reserva(p_event_slug text,p_id uuid,p_token_hash text,p_accion text,p_mensaje text)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
declare r public.gift_reservations;
begin
 if p_accion not in ('enviado','cancelar') then raise exception 'Accion invalida'; end if;
 select * into r from public.gift_reservations where id=p_id and event_slug=p_event_slug for update;
 if not found or r.token_hash<>p_token_hash or r.status<>'activa' or r.expires_at<=now() then raise exception 'Reserva no disponible'; end if;
 if p_accion='enviado' and (p_mensaje is null or length(trim(p_mensaje)) not between 1 and 280) then raise exception 'Mensaje invalido'; end if;
 update public.gift_reservations set status=case when p_accion='enviado' then 'completada' else 'cancelada' end where id=p_id;
 if p_accion='enviado' then
 insert into public.contributions(reservation_id,event_slug,gift_id,guest_name,amount,method,thank_you_message)
 values(r.id,r.event_slug,r.gift_id,r.guest_name,r.amount,'amazon_gift_card',p_mensaje);
 end if;
end; $$;
revoke all on function public.cambiar_reserva(text,uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.cambiar_reserva(text,uuid,text,text,text) to service_role;

-- Conserva la firma anterior sin permitir contribuciones nuevas sin agradecimiento.
create or replace function public.cambiar_reserva(p_event_slug text,p_id uuid,p_token_hash text,p_accion text)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
declare nombre text;
begin
 select guest_name into nombre from public.gift_reservations where id=p_id and event_slug=p_event_slug;
 perform public.cambiar_reserva(p_event_slug,p_id,p_token_hash,p_accion,'¡Gracias, ' || nombre || ', por acompañarnos en esta etapa!');
end; $$;
revoke all on function public.cambiar_reserva(text,uuid,text,text) from public, anon, authenticated;
grant execute on function public.cambiar_reserva(text,uuid,text,text) to service_role;
