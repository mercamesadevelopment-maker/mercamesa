-- Pedido mínimo por comercio: null es «usa el de MercaMesa», y no hay mínimos negativos.

begin;
\ir _helpers/fixtures.inc
select plan(5);

select is((select min_order_price from public.stores where id = '00000000-0000-0000-0000-000000000101'),
  null::numeric, 'un comercio nace sin mínimo propio (usa el de MercaMesa)');

select lives_ok(
  $$update public.stores set min_order_price = 30000, min_order_weight_kg = 2.5
    where id = '00000000-0000-0000-0000-000000000101'$$,
  'el comercio guarda su mínimo de valor y de peso');

select throws_ok(
  $$update public.stores set min_order_price = -1 where id = '00000000-0000-0000-0000-000000000101'$$,
  '23514', null, 'no acepta un valor mínimo negativo');

select throws_ok(
  $$update public.stores set min_order_weight_kg = -0.5 where id = '00000000-0000-0000-0000-000000000101'$$,
  '23514', null, 'ni un peso mínimo negativo');

select throws_ok(
  $$insert into public.pricing_settings_history
      (service_commission_rate, message_unit_price, messages_per_order, platform_commission_rate,
       siigo_delivery_product_code, order_min_weight_kg)
    values (0, 0, 0, 0, 'X', -1)$$,
  '23514', null, 'el peso mínimo de MercaMesa tampoco es negativo');

select * from finish();
rollback;
