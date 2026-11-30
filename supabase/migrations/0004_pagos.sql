-- Aportes en dinero (PayPal / PayPhone). Solo el servidor (service_role) accede; sin políticas públicas.
create table public.payments (
 id uuid primary key default gen_random_uuid(),
 event_slug text not null,
 gift_id text not null,
 guest_name text not null check(length(guest_name) between 2 and 80),
 amount numeric(12,2) not null check(amount>0),
 currency text not null default 'USD' check(currency='USD'),
 provider text not null check(provider in ('paypal','payphone')),
 provider_ref text,
 message text check(length(message)<=280),
 lang text not null default 'es' check(lang in ('es','en')),
 status text not null default 'pending' check(status in ('pending','paid','failed','cancelled')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 -- Idempotencia: una referencia de pasarela solo puede pertenecer a un pago.
 unique(provider,provider_ref)
);
alter table public.payments enable row level security;
revoke all on table public.payments from public, anon, authenticated;
grant all on table public.payments to service_role;

-- Las contribuciones ahora pueden venir de un pago en vez de una reserva de gift card.
alter table public.contributions alter column reservation_id drop not null;
alter table public.contributions add column payment_id uuid unique references public.payments(id);
alter table public.contributions drop constraint if exists contributions_method_check;
alter table public.contributions add constraint contributions_method_check check(method in ('amazon_gift_card','paypal','payphone'));
alter table public.contributions add constraint contributions_origen_check check(reservation_id is not null or payment_id is not null);

-- Un producto con aportes no se reserva por el monto completo: se ofrece aportar lo que falta.
create or replace function public.reservar_regalo(p_event_slug text,p_gift_id text,p_guest_name text,p_token_hash text,p_price numeric,p_type text)
returns setof public.gift_reservations language plpgsql security definer set search_path = pg_catalog, public as $$
begin
 if p_type <> 'producto' then raise exception 'No disponible'; end if;
 insert into public.gifts(event_slug,id,price,type) values(p_event_slug,p_gift_id,p_price,p_type)
 on conflict(event_slug,id) do update set price=excluded.price,type=excluded.type;
 if exists(select 1 from public.payments where event_slug=p_event_slug and gift_id=p_gift_id and status='pending' and created_at>now()-interval '30 minutes') then raise exception 'No disponible'; end if;
 if (select coalesce(sum(amount),0) from public.contributions where event_slug=p_event_slug and gift_id=p_gift_id) > 0 then raise exception 'No disponible'; end if;
 -- El upsert bloquea la fila del regalo y serializa las reservas concurrentes.
 update public.gift_reservations set status='cancelada' where event_slug=p_event_slug and gift_id=p_gift_id and status='activa' and expires_at<=now();
 return query insert into public.gift_reservations(event_slug,gift_id,guest_name,token_hash,expires_at,amount)
 values(p_event_slug,p_gift_id,p_guest_name,p_token_hash,now()+interval '24 hours',p_price) returning *;
end; $$;

-- El servidor fija la moneda (USD); el monto se valida aquí con las mismas reglas que lib/datos/pagos-reglas.ts.
create function public.crear_pago(p_event_slug text,p_gift_id text,p_guest_name text,p_amount numeric,p_message text,p_provider text,p_lang text,p_price numeric,p_type text)
returns setof public.payments language plpgsql security definer set search_path = pg_catalog, public as $$
declare aportado numeric; falta numeric;
begin
 if p_type not in ('producto','efectivo') or p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) then raise exception 'No disponible'; end if;
 insert into public.gifts(event_slug,id,price,type) values(p_event_slug,p_gift_id,p_price,p_type)
 on conflict(event_slug,id) do update set price=excluded.price,type=excluded.type;
 if p_type='efectivo' then
  if p_amount<5 or p_amount>2000 then raise exception 'No disponible'; end if;
 else
  select coalesce(sum(amount),0) into aportado from public.contributions where event_slug=p_event_slug and gift_id=p_gift_id;
  falta := greatest(0,p_price-aportado);
  if exists(select 1 from public.gift_reservations where event_slug=p_event_slug and gift_id=p_gift_id and (status='completada' or status='activa' and expires_at>now()))
   or falta<=0 or p_amount>falta or p_amount<least(1,falta) then raise exception 'No disponible'; end if;
 end if;
 return query insert into public.payments(event_slug,gift_id,guest_name,amount,message,provider,lang)
 values(p_event_slug,p_gift_id,p_guest_name,p_amount,p_message,p_provider,p_lang) returning *;
end; $$;

-- Pago + contribución + (recálculo derivado de las contribuciones) en una sola transacción. Idempotente.
create function public.confirmar_pago(p_id uuid,p_amount numeric,p_currency text,p_ref text,p_mensaje text)
returns text language plpgsql security definer set search_path = pg_catalog, public as $$
declare p public.payments;
begin
 -- Orden común con reserva y creación: regalo primero, pago después.
 select * into p from public.payments where id=p_id;
 if not found then raise exception 'No disponible'; end if;
 perform 1 from public.gifts where event_slug=p.event_slug and id=p.gift_id for update;
 select * into p from public.payments where id=p_id for update;
 if not found then raise exception 'No disponible'; end if;
 if p.status in ('cancelled','failed') then raise exception 'Estado terminal'; end if;
 if (p_ref is not null and length(trim(p_ref))=0) or (p.provider_ref is not null and p.provider_ref is distinct from p_ref)
 or exists(select 1 from public.payments where provider=p.provider and provider_ref=p_ref and id<>p.id) then raise exception 'Referencia no coincide'; end if;
 if p.status='paid' then return 'ya_pagado'; end if;
 if exists(select 1 from public.gift_reservations where event_slug=p.event_slug and gift_id=p.gift_id and (status='completada' or status='activa' and expires_at>now())) then raise exception 'No disponible'; end if;
 if p_currency<>p.currency or p_amount<>p.amount or p_mensaje is null or length(trim(p_mensaje)) not between 1 and 280 then raise exception 'Monto no coincide'; end if;
 update public.payments set status='paid',provider_ref=p_ref,updated_at=now() where id=p.id;
 insert into public.contributions(payment_id,event_slug,gift_id,guest_name,amount,method,thank_you_message)
 values(p.id,p.event_slug,p.gift_id,p.guest_name,p.amount,p.provider,p_mensaje);
 return 'pagado';
end; $$;

revoke all on function public.crear_pago(text,text,text,numeric,text,text,text,numeric,text) from public, anon, authenticated;
revoke all on function public.confirmar_pago(uuid,numeric,text,text,text) from public, anon, authenticated;
grant execute on function public.crear_pago(text,text,text,numeric,text,text,text,numeric,text) to service_role;
grant execute on function public.confirmar_pago(uuid,numeric,text,text,text) to service_role;

-- Una referencia asignada es inmutable, también fuera de confirmar_pago.
create function public.proteger_referencia_pago() returns trigger
language plpgsql set search_path = pg_catalog, public as $$
begin
 if old.provider_ref is not null and new.provider_ref is distinct from old.provider_ref then
  raise exception 'Referencia no coincide';
 end if;
 return new;
end; $$;
create trigger payments_referencia_inmutable before update on public.payments
for each row execute function public.proteger_referencia_pago();

revoke all on function public.proteger_referencia_pago() from public, anon, authenticated;
grant execute on function public.proteger_referencia_pago() to service_role;
