-- 0002: permisos de tabla explícitos (la 0001 dependía de los permisos automáticos de Supabase).
-- Ejecutar una vez en SQL Editor. Se puede repetir sin efectos secundarios.
begin;

grant usage on schema public to authenticated, service_role;

-- Partir de cero para que el resultado no dependa de la configuración del proyecto.
revoke all on all tables in schema public from anon, authenticated;

grant select, insert, update, delete on
  public.events, public.notes, public.wishlist_items,
  public.gift_reservations, public.push_subscriptions
  to authenticated;
grant select, insert, delete on public.photos to authenticated;
grant select, update on public.profiles, public.user_settings to authenticated;
grant select, insert on public.audit_log to authenticated;
grant select on public.couples, public.couple_members, public.end_requests to authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
-- invites, superadmins, ics_tokens: sin acceso directo (solo funciones RPC).

-- Edge Functions (ics, send-push, purge-archived).
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

commit;
