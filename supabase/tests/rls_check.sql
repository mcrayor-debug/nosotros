-- Prueba de humo de RLS. Ejecutar en SQL Editor. Termina en ROLLBACK: no deja datos.
-- Resultado esperado: cada fila de salida debe decir PASS.
begin;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@test.local'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'b@test.local'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'c@test.local');

create table public._rls_results(test text, result text);
grant all on public._rls_results to authenticated;

create or replace function public._rls_as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', u, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end $$;

-- A crea pareja; B se une con invitación.
select public._rls_as_user('aaaaaaaa-0000-0000-0000-000000000001');
select public.create_couple('Prueba', null);
reset role;  -- los claims de A siguen activos: create_invite() usa su uid
create table public._rls_inv as select public.create_invite() as code;
grant all on public._rls_inv to authenticated;
select public._rls_as_user('aaaaaaaa-0000-0000-0000-000000000002');
select public.join_couple((select code from public._rls_inv));

-- A crea datos: un deseo visible, uno oculto y un evento.
reset role; select public._rls_as_user('aaaaaaaa-0000-0000-0000-000000000001');
insert into public.wishlist_items(couple_id, owner_id, title, visible_to_partner)
  select public.my_couple(), auth.uid(), 'visible', true;
insert into public.wishlist_items(couple_id, owner_id, title, visible_to_partner)
  select public.my_couple(), auth.uid(), 'oculto', false;
insert into public.events(couple_id, title, starts_at, created_by)
  select public.my_couple(), 'cena', now() + interval '1 day', auth.uid();

-- B: ve el evento y solo el deseo visible; reserva; A no ve la reserva.
reset role; select public._rls_as_user('aaaaaaaa-0000-0000-0000-000000000002');
insert into public._rls_results select 'B ve el evento', case when (select count(*) from public.events) = 1 then 'PASS' else 'FAIL' end;
insert into public._rls_results select 'B ve solo el deseo visible', case when (select count(*) from public.wishlist_items) = 1 then 'PASS' else 'FAIL' end;
insert into public.gift_reservations(item_id, couple_id, reserved_by)
  select id, couple_id, auth.uid() from public.wishlist_items where title = 'visible';
insert into public._rls_results select 'B ve su reserva', case when (select count(*) from public.gift_reservations) = 1 then 'PASS' else 'FAIL' end;

reset role; select public._rls_as_user('aaaaaaaa-0000-0000-0000-000000000001');
insert into public._rls_results select 'A no ve la reserva', case when (select count(*) from public.gift_reservations) = 0 then 'PASS' else 'FAIL' end;
insert into public._rls_results select 'A ve sus 2 deseos', case when (select count(*) from public.wishlist_items) = 2 then 'PASS' else 'FAIL' end;

-- C (ajeno): no ve nada.
reset role; select public._rls_as_user('aaaaaaaa-0000-0000-0000-000000000003');
insert into public._rls_results select 'C no ve eventos', case when (select count(*) from public.events) = 0 then 'PASS' else 'FAIL' end;
insert into public._rls_results select 'C no ve deseos', case when (select count(*) from public.wishlist_items) = 0 then 'PASS' else 'FAIL' end;
insert into public._rls_results select 'C no ve parejas', case when (select count(*) from public.couples) = 0 then 'PASS' else 'FAIL' end;

-- Sin aal2 nadie ve nada.
reset role;
select set_config('request.jwt.claims',
  json_build_object('sub','aaaaaaaa-0000-0000-0000-000000000001','role','authenticated','aal','aal1')::text, true);
set local role authenticated;
insert into public._rls_results select 'aal1 no ve eventos', case when (select count(*) from public.events) = 0 then 'PASS' else 'FAIL' end;

reset role;
select * from public._rls_results;
rollback;
