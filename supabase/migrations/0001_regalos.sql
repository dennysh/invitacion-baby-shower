create table public.rsvps (
 id uuid primary key default gen_random_uuid(), event_slug text not null, nombre text not null check(length(nombre) between 2 and 80),
 asiste boolean not null, acompanantes integer not null check(acompanantes between 0 and 10), mensaje text check(length(mensaje)<=280), created_at timestamptz not null default now(), check(asiste or acompanantes=0)
);
create table public.gifts (
 event_slug text not null, id text not null, price numeric(12,2) not null check(price>=0), type text not null check(type in ('producto','efectivo')), primary key(event_slug,id)
);
create table public.gift_reservations (
 id uuid primary key default gen_random_uuid(), event_slug text not null, gift_id text not null, guest_name text not null,
 token_hash text not null, expires_at timestamptz not null, status text not null default 'activa' check(status in ('activa','completada','cancelada')),
 amount numeric(12,2) not null, foreign key(event_slug,gift_id) references public.gifts(event_slug,id)
);
create unique index gift_one_active on public.gift_reservations(event_slug,gift_id) where status in ('activa','completada');
create table public.contributions (
 id uuid primary key default gen_random_uuid(), reservation_id uuid not null unique references public.gift_reservations(id), event_slug text not null,
 gift_id text not null, guest_name text not null, amount numeric(12,2) not null, method text not null check(method='amazon_gift_card'), created_at timestamptz not null default now()
);
alter table public.rsvps enable row level security;
alter table public.gifts enable row level security;
alter table public.gift_reservations enable row level security;
alter table public.contributions enable row level security;
create function public.reservar_regalo(p_event_slug text,p_gift_id text,p_guest_name text,p_token_hash text,p_price numeric,p_type text)
returns setof public.gift_reservations language plpgsql security definer set search_path = pg_catalog, public as $$
begin
 if p_type <> 'producto' then raise exception 'No disponible'; end if;
 insert into public.gifts(event_slug,id,price,type) values(p_event_slug,p_gift_id,p_price,p_type)
 on conflict(event_slug,id) do update set price=excluded.price,type=excluded.type;
 if (select coalesce(sum(amount),0) from public.contributions where event_slug=p_event_slug and gift_id=p_gift_id) >= p_price and p_price>0 then raise exception 'No disponible'; end if;
 -- El upsert bloquea la fila del regalo y serializa las reservas concurrentes.
 update public.gift_reservations set status='cancelada' where event_slug=p_event_slug and gift_id=p_gift_id and status='activa' and expires_at<=now();
 return query insert into public.gift_reservations(event_slug,gift_id,guest_name,token_hash,expires_at,amount)
 values(p_event_slug,p_gift_id,p_guest_name,p_token_hash,now()+interval '24 hours',p_price) returning *;
end; $$;
create function public.cambiar_reserva(p_event_slug text,p_id uuid,p_token_hash text,p_accion text)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
declare r public.gift_reservations;
begin
 if p_accion not in ('enviado','cancelar') then raise exception 'Accion invalida'; end if;
 select * into r from public.gift_reservations where id=p_id and event_slug=p_event_slug for update;
 if not found or r.token_hash<>p_token_hash or r.status<>'activa' or r.expires_at<=now() then raise exception 'Reserva no disponible'; end if;
 update public.gift_reservations set status=case when p_accion='enviado' then 'completada' else 'cancelada' end where id=p_id;
 if p_accion='enviado' then
 insert into public.contributions(reservation_id,event_slug,gift_id,guest_name,amount,method) values(r.id,r.event_slug,r.gift_id,r.guest_name,r.amount,'amazon_gift_card');
 end if;
end; $$;
revoke all on function public.reservar_regalo(text,text,text,text,numeric,text) from public, anon, authenticated;
revoke all on function public.cambiar_reserva(text,uuid,text,text) from public, anon, authenticated;
grant execute on function public.reservar_regalo(text,text,text,text,numeric,text) to service_role;
grant execute on function public.cambiar_reserva(text,uuid,text,text) to service_role;
