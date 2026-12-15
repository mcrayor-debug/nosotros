-- =====================================================================
-- Nosotros - esquema inicial. Ejecutar completo en Supabase > SQL Editor.
-- Principios: RLS en todas las tablas, aal2 (TOTP) obligatorio a nivel BD,
-- lo privado solo lo ve su dueño, el superadmin no tiene vías de lectura.
-- =====================================================================

-- ---------- Helpers de seguridad ----------
create or replace function public.aal2() returns boolean
language sql stable as $$ select coalesce(auth.jwt()->>'aal','') = 'aal2' $$;

-- Step-up: TOTP y login OAuth recientes (10 min) en el JWT (claim amr).
create or replace function public.step_up_ok() returns boolean
language sql stable as $$
  select public.aal2() and (
    select count(distinct x->>'method')
    from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]'::jsonb)) x
    where x->>'method' in ('oauth','totp')
      and (x->>'timestamp')::bigint > extract(epoch from now())::bigint - 600
  ) = 2
$$;

-- ---------- Tablas ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

create table public.user_settings (          -- PRIVADO de cada usuario
  user_id uuid primary key references public.profiles(id) on delete cascade,
  locale text not null default 'es',
  theme text not null default 'system' check (theme in ('system','light','dark')),
  partner_phone text check (partner_phone ~ '^\+52[0-9]{10}$'),
  whatsapp_enabled boolean not null default false
);

create table public.couples (
  id uuid primary key default gen_random_uuid(),
  name text,
  since date,
  status text not null default 'active' check (status in ('active','archived')),
  archived_at timestamptz,
  purge_after timestamptz,
  end_flow_enabled boolean not null default false,   -- lo habilita el superadmin
  storage_cap_bytes bigint not null default 104857600, -- 100 MB por pareja
  created_at timestamptz not null default now()
);

create table public.couple_members (          -- un usuario, una pareja
  user_id uuid primary key references public.profiles(id) on delete cascade,
  couple_id uuid not null references public.couples(id) on delete cascade,
  joined_at timestamptz not null default now()
);
create index on public.couple_members(couple_id);

create table public.invites (
  code text primary key,
  couple_id uuid not null references public.couples(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null,
  used_by uuid,
  used_at timestamptz
);

create table public.end_requests (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  requested_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  handled_at timestamptz
);

create table public.superadmins (user_id uuid primary key references auth.users(id) on delete cascade);

create table public.audit_log (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  action text not null,
  created_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  notes text,
  starts_at timestamptz not null,
  all_day boolean not null default false,   -- all_day: starts_at = medianoche UTC de la fecha
  remind_before text not null default 'none' check (remind_before in ('none','1h','1d','1w')),
  reminded_at timestamptz,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create index on public.events(couple_id, starts_at);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  title text not null default '' check (char_length(title) <= 200),
  body text not null default '',
  created_by uuid not null references public.profiles(id),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  owner_id uuid not null references public.profiles(id),
  title text not null check (char_length(title) between 1 and 200),
  note text,
  url text,
  wish_date date,
  visible_to_partner boolean not null default true,
  photo_path text,
  photo_size int not null default 0,
  photo_visible boolean not null default true,
  created_at timestamptz not null default now()
);

-- Reservas ocultas: tabla aparte; el dueño del ítem NO puede leerla.
create table public.gift_reservations (
  item_id uuid primary key references public.wishlist_items(id) on delete cascade,
  couple_id uuid not null references public.couples(id) on delete cascade,
  reserved_by uuid not null references public.profiles(id),
  status text not null default 'reserved' check (status in ('reserved','bought')),
  created_at timestamptz not null default now()
);

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id),
  path text not null,
  thumb_path text not null,
  album text,
  size_bytes int not null,
  created_at timestamptz not null default now()
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  couple_id uuid references public.couples(id) on delete cascade,
  kind text not null,
  data jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications(user_id, created_at desc);

create table public.ics_tokens (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now()
);

-- ---------- Funciones de pertenencia ----------
create or replace function public.my_couple() returns uuid
language sql stable security definer set search_path = public as $$
  select couple_id from couple_members where user_id = auth.uid() and public.aal2()
$$;

create or replace function public.is_member(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.aal2() and exists (select 1 from couple_members where couple_id = c and user_id = auth.uid())
$$;

create or replace function public.is_active_member(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_member(c) and exists (select 1 from couples where id = c and status = 'active')
$$;

create or replace function public.shares_couple(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.aal2() and exists (
    select 1 from couple_members a join couple_members b on a.couple_id = b.couple_id
    where a.user_id = auth.uid() and b.user_id = u)
$$;

create or replace function public.is_superadmin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.aal2() and exists (select 1 from superadmins where user_id = auth.uid())
$$;

-- ---------- RLS ----------
alter table public.profiles          enable row level security;
alter table public.user_settings     enable row level security;
alter table public.couples           enable row level security;
alter table public.couple_members    enable row level security;
alter table public.invites           enable row level security;
alter table public.end_requests      enable row level security;
alter table public.superadmins       enable row level security;
alter table public.audit_log         enable row level security;
alter table public.events            enable row level security;
alter table public.notes             enable row level security;
alter table public.wishlist_items    enable row level security;
alter table public.gift_reservations enable row level security;
alter table public.photos            enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notifications     enable row level security;
alter table public.ics_tokens        enable row level security;
-- invites, superadmins, ics_tokens: sin políticas = sin acceso directo (solo RPC).

create policy profiles_select on public.profiles for select to authenticated
  using ((id = auth.uid() and public.aal2()) or public.shares_couple(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() and public.aal2()) with check (id = auth.uid());

create policy settings_all on public.user_settings for all to authenticated
  using (user_id = auth.uid() and public.aal2()) with check (user_id = auth.uid());

create policy couples_select on public.couples for select to authenticated using (public.is_member(id));
create policy members_select on public.couple_members for select to authenticated using (public.is_member(couple_id));
create policy end_requests_select on public.end_requests for select to authenticated using (public.is_member(couple_id));

create policy audit_select on public.audit_log for select to authenticated using (user_id = auth.uid());
create policy audit_insert on public.audit_log for insert to authenticated with check (user_id = auth.uid());

create policy events_select on public.events for select to authenticated using (public.is_member(couple_id));
create policy events_insert on public.events for insert to authenticated
  with check (public.is_active_member(couple_id) and created_by = auth.uid());
create policy events_update on public.events for update to authenticated
  using (public.is_active_member(couple_id)) with check (public.is_active_member(couple_id));
create policy events_delete on public.events for delete to authenticated using (public.is_active_member(couple_id));

create policy notes_select on public.notes for select to authenticated using (public.is_member(couple_id));
create policy notes_insert on public.notes for insert to authenticated
  with check (public.is_active_member(couple_id) and created_by = auth.uid());
create policy notes_update on public.notes for update to authenticated
  using (public.is_active_member(couple_id)) with check (public.is_active_member(couple_id));
create policy notes_delete on public.notes for delete to authenticated using (public.is_active_member(couple_id));

create policy photos_select on public.photos for select to authenticated using (public.is_member(couple_id));
create policy photos_insert on public.photos for insert to authenticated
  with check (public.is_active_member(couple_id) and uploaded_by = auth.uid());
create policy photos_delete on public.photos for delete to authenticated using (public.is_active_member(couple_id));

-- Deseos: el dueño ve todo lo suyo; la pareja solo lo marcado como visible.
create policy wish_select on public.wishlist_items for select to authenticated
  using (public.is_member(couple_id) and (owner_id = auth.uid() or visible_to_partner));
create policy wish_insert on public.wishlist_items for insert to authenticated
  with check (public.is_active_member(couple_id) and owner_id = auth.uid());
create policy wish_update on public.wishlist_items for update to authenticated
  using (owner_id = auth.uid() and public.is_active_member(couple_id))
  with check (owner_id = auth.uid() and public.is_active_member(couple_id));
create policy wish_delete on public.wishlist_items for delete to authenticated
  using (owner_id = auth.uid() and public.is_member(couple_id));  -- también en modo archivado

-- Reservas: solo quien reservó. El subselect respeta RLS: solo ítems visibles y ajenos.
create policy resv_select on public.gift_reservations for select to authenticated
  using (reserved_by = auth.uid() and public.aal2());
create policy resv_insert on public.gift_reservations for insert to authenticated
  with check (reserved_by = auth.uid() and public.is_active_member(couple_id)
    and exists (select 1 from public.wishlist_items w where w.id = item_id and w.owner_id <> auth.uid()));
create policy resv_update on public.gift_reservations for update to authenticated
  using (reserved_by = auth.uid() and public.is_active_member(couple_id)) with check (reserved_by = auth.uid());
create policy resv_delete on public.gift_reservations for delete to authenticated
  using (reserved_by = auth.uid() and public.aal2());

create policy push_all on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid() and public.aal2()) with check (user_id = auth.uid());

create policy notif_select on public.notifications for select to authenticated
  using (user_id = auth.uid() and public.aal2());
create policy notif_update on public.notifications for update to authenticated
  using (user_id = auth.uid() and public.aal2()) with check (user_id = auth.uid());
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- ---------- Triggers ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles(id, display_name) values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(coalesce(new.email,''), '@', 1)));
  insert into user_settings(user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.member_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from couple_members where couple_id = new.couple_id) >= 2 then
    raise exception 'couple_full';
  end if;
  return new;
end $$;
create trigger couple_members_limit before insert on public.couple_members
  for each row execute function public.member_limit();

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger notes_touch before update on public.notes for each row execute function public.touch_updated_at();

create or replace function public.events_bu() returns trigger language plpgsql as $$
begin
  if new.starts_at is distinct from old.starts_at or new.remind_before is distinct from old.remind_before then
    new.reminded_at = null;
  end if;
  return new;
end $$;
create trigger events_before_update before update on public.events for each row execute function public.events_bu();

create or replace function public.events_ai() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into notifications(user_id, couple_id, kind, data)
  select m.user_id, new.couple_id, 'event_new',
         jsonb_build_object('event_id', new.id, 'title', new.title, 'starts_at', new.starts_at,
           'by', (select display_name from profiles where id = new.created_by))
  from couple_members m where m.couple_id = new.couple_id and m.user_id <> new.created_by;
  return new;
end $$;
create trigger events_after_insert after insert on public.events for each row execute function public.events_ai();

-- Tope de almacenamiento por pareja
create or replace function public.couple_usage_bytes(c uuid) returns bigint
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_member(c) then raise exception 'forbidden'; end if;
  return coalesce((select sum(size_bytes) from photos where couple_id = c), 0)
       + coalesce((select sum(photo_size) from wishlist_items where couple_id = c), 0);
end $$;

create or replace function public.photos_cap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.couple_usage_bytes(new.couple_id) + new.size_bytes >
     (select storage_cap_bytes from couples where id = new.couple_id) then
    raise exception 'storage_cap_exceeded';
  end if;
  return new;
end $$;
create trigger photos_cap_check before insert on public.photos for each row execute function public.photos_cap();

create or replace function public.wish_cap() returns trigger
language plpgsql security definer set search_path = public as $$
declare delta int;
begin
  delta := new.photo_size - (case when tg_op = 'INSERT' then 0 else old.photo_size end);
  if delta > 0 and public.couple_usage_bytes(new.couple_id) + delta >
     (select storage_cap_bytes from couples where id = new.couple_id) then
    raise exception 'storage_cap_exceeded';
  end if;
  return new;
end $$;
create trigger wish_cap_check before insert or update of photo_size on public.wishlist_items
  for each row execute function public.wish_cap();

-- ---------- RPC: pareja e invitaciones ----------
create or replace function public.create_couple(p_name text, p_since date) returns uuid
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if not public.aal2() then raise exception 'aal2_required'; end if;
  if exists (select 1 from couple_members where user_id = auth.uid()) then raise exception 'already_in_couple'; end if;
  insert into couples(name, since) values (nullif(trim(p_name), ''), p_since) returning id into cid;
  insert into couple_members(user_id, couple_id) values (auth.uid(), cid);
  return cid;
end $$;

create or replace function public.create_invite() returns text
language plpgsql security definer set search_path = public as $$
declare cid uuid; code text := ''; i int; chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea;
begin
  cid := public.my_couple();
  if cid is null then raise exception 'no_couple'; end if;
  if not exists (select 1 from couples where id = cid and status = 'active') then raise exception 'archived'; end if;
  if (select count(*) from couple_members where couple_id = cid) >= 2 then raise exception 'couple_full'; end if;
  delete from invites where couple_id = cid and used_at is null;
  b := extensions.gen_random_bytes(8);
  for i in 0..7 loop code := code || substr(chars, 1 + (get_byte(b, i) % 32), 1); end loop;
  insert into invites(code, couple_id, created_by, expires_at) values (code, cid, auth.uid(), now() + interval '48 hours');
  return code;
end $$;

-- Devuelve null si el código no sirve (y lo registra para limitar intentos).
create or replace function public.join_couple(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare inv invites; uname text;
begin
  if not public.aal2() then raise exception 'aal2_required'; end if;
  if (select count(*) from audit_log where user_id = auth.uid() and action = 'join_fail'
        and created_at > now() - interval '10 minutes') >= 5 then raise exception 'too_many_attempts'; end if;
  if exists (select 1 from couple_members where user_id = auth.uid()) then raise exception 'already_in_couple'; end if;
  select * into inv from invites
   where code = upper(trim(p_code)) and used_at is null and expires_at > now() for update;
  if not found or not exists (select 1 from couples where id = inv.couple_id and status = 'active') then
    insert into audit_log(user_id, action) values (auth.uid(), 'join_fail');
    return null;
  end if;
  insert into couple_members(user_id, couple_id) values (auth.uid(), inv.couple_id);
  update invites set used_by = auth.uid(), used_at = now() where code = inv.code;
  select display_name into uname from profiles where id = auth.uid();
  insert into notifications(user_id, couple_id, kind, data)
    select user_id, inv.couple_id, 'partner_joined', jsonb_build_object('name', uname)
    from couple_members where couple_id = inv.couple_id and user_id <> auth.uid();
  return inv.couple_id;
end $$;

-- ---------- RPC: fin de relación ----------
create or replace function public.request_end_flow() returns void
language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_couple();
begin
  if cid is null then raise exception 'no_couple'; end if;
  if not exists (select 1 from end_requests where couple_id = cid and handled_at is null) then
    insert into end_requests(couple_id, requested_by) values (cid, auth.uid());
  end if;
end $$;

create or replace function public.end_relationship() returns void
language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_couple();
begin
  if not public.step_up_ok() then raise exception 'step_up_required'; end if;
  if cid is null then raise exception 'no_couple'; end if;
  update couples set status = 'archived', archived_at = now(), purge_after = now() + interval '30 days'
   where id = cid and status = 'active' and end_flow_enabled;
  if not found then raise exception 'end_flow_disabled'; end if;
  insert into notifications(user_id, couple_id, kind, data)
    select user_id, cid, 'relationship_archived', '{}'::jsonb from couple_members where couple_id = cid;
end $$;

-- ---------- RPC: superadmin (solo metadatos, nunca contenido) ----------
create or replace function public.admin_end_requests()
returns table(request_id uuid, couple_id uuid, requested_by_name text, created_at timestamptz, end_flow_enabled boolean)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_superadmin() then raise exception 'forbidden'; end if;
  return query
    select r.id, r.couple_id, p.display_name, r.created_at, c.end_flow_enabled
    from end_requests r join profiles p on p.id = r.requested_by join couples c on c.id = r.couple_id
    where r.handled_at is null order by r.created_at;
end $$;

create or replace function public.admin_set_end_flow(p_couple uuid, p_enabled boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_superadmin() then raise exception 'forbidden'; end if;
  update couples set end_flow_enabled = p_enabled where id = p_couple;
  update end_requests set handled_at = now() where couple_id = p_couple and handled_at is null;
end $$;

-- ---------- RPC: agenda .ics y exportación (requieren step-up) ----------
create or replace function public.get_ics_token() returns text
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not public.step_up_ok() then raise exception 'step_up_required'; end if;
  insert into ics_tokens(user_id, token)
    values (auth.uid(), replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
    on conflict (user_id) do nothing;
  select token into t from ics_tokens where user_id = auth.uid();
  return t;
end $$;

create or replace function public.regenerate_ics_token() returns text
language plpgsql security definer set search_path = public as $$
declare t text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not public.step_up_ok() then raise exception 'step_up_required'; end if;
  insert into ics_tokens(user_id, token) values (auth.uid(), t)
    on conflict (user_id) do update set token = excluded.token, created_at = now();
  return t;
end $$;

-- SECURITY INVOKER: corre con los permisos del usuario, así RLS decide qué entra.
create or replace function public.export_my_data() returns jsonb
language plpgsql security invoker set search_path = public as $$
begin
  if not public.step_up_ok() then raise exception 'step_up_required'; end if;
  if (select count(*) from audit_log where user_id = auth.uid() and action = 'export'
        and created_at > now() - interval '24 hours') >= 3 then raise exception 'rate_limited'; end if;
  insert into audit_log(user_id, action) values (auth.uid(), 'export');
  return jsonb_build_object(
    'exported_at', now(),
    'profile',      (select to_jsonb(p) from profiles p where p.id = auth.uid()),
    'settings',     (select to_jsonb(s) from user_settings s where s.user_id = auth.uid()),
    'couple',       (select to_jsonb(c) from couples c limit 1),
    'events',       (select coalesce(jsonb_agg(to_jsonb(e) order by e.starts_at), '[]') from events e),
    'notes',        (select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at), '[]') from notes n),
    'photos',       (select coalesce(jsonb_agg(to_jsonb(f) order by f.created_at), '[]') from photos f),
    'wishlist',     (select coalesce(jsonb_agg(to_jsonb(w) order by w.created_at), '[]') from wishlist_items w),
    'my_reservations', (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from gift_reservations r));
end $$;

-- ---------- Recordatorios (los programa pg_cron: ver supabase/sql/schedule.sql) ----------
create or replace function public.dispatch_reminders() returns void
language plpgsql security definer set search_path = public as $$
begin
  with due as (
    update events e set reminded_at = now()
    from couples c
    where c.id = e.couple_id and c.status = 'active'
      and e.remind_before <> 'none' and e.reminded_at is null
      and e.starts_at - (case e.remind_before when '1h' then interval '1 hour'
                                              when '1d' then interval '1 day' else interval '7 days' end) <= now()
      and e.starts_at > now() - interval '1 day'
    returning e.id, e.couple_id, e.title, e.starts_at, e.remind_before
  )
  insert into notifications(user_id, couple_id, kind, data)
  select m.user_id, d.couple_id, 'event_reminder',
         jsonb_build_object('event_id', d.id, 'title', d.title, 'starts_at', d.starts_at, 'lead', d.remind_before)
  from due d join couple_members m on m.couple_id = d.couple_id;
end $$;

-- ---------- Permisos ----------
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;

-- ---------- Realtime ----------
alter publication supabase_realtime add table
  public.events, public.notes, public.wishlist_items, public.photos, public.notifications, public.gift_reservations, public.couple_members;

-- ---------- Storage (bucket privado) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 5242880, array['image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;

-- Rutas: {couple}/gallery/{archivo}  y  {couple}/wish/{dueño}/{archivo}
create policy media_select on storage.objects for select to authenticated using (
  bucket_id = 'media' and public.aal2()
  and (storage.foldername(name))[1] = public.my_couple()::text
  and (
    (storage.foldername(name))[2] = 'gallery'
    or ((storage.foldername(name))[2] = 'wish' and (
          (storage.foldername(name))[3] = auth.uid()::text
          or exists (select 1 from public.wishlist_items w
                     where w.photo_path = name and w.visible_to_partner and w.photo_visible))));

create policy media_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'media' and public.aal2()
  and (storage.foldername(name))[1] = public.my_couple()::text
  and exists (select 1 from public.couples c where c.id = public.my_couple() and c.status = 'active')
  and ((storage.foldername(name))[2] = 'gallery'
       or ((storage.foldername(name))[2] = 'wish' and (storage.foldername(name))[3] = auth.uid()::text)));

create policy media_delete on storage.objects for delete to authenticated using (
  bucket_id = 'media' and public.aal2()
  and (storage.foldername(name))[1] = public.my_couple()::text
  and (
    ((storage.foldername(name))[2] = 'wish' and (storage.foldername(name))[3] = auth.uid()::text)
    or ((storage.foldername(name))[2] = 'gallery'
        and exists (select 1 from public.couples c where c.id = public.my_couple() and c.status = 'active'))));
