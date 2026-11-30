-- Mi carrito: endurecimiento de RPCs (consistencia de tiendas en get_prices y validación segura en put_list / put_purchase)
-- Ejecutar en Supabase → SQL Editor si ya tienes supabase-5 aplicado.

create or replace function public.get_prices(p_code text)
returns table(store text, price numeric, unit text, n bigint, last_at timestamptz, name text)
language sql stable security definer set search_path = public as $$
  with r as (
    select *, lower(store) skey from prices where code = p_code and created_at > now() - interval '60 days'
  ), nm as (
    select name from prices where code = p_code and name is not null and name <> ''
    group by name order by count(*) desc limit 1
  ), sname as (
    select distinct on (skey) skey, store from r order by skey, created_at desc
  ), per as (
    select skey, price, unit, count(*) c, max(created_at) m from r group by skey, price, unit
  )
  select distinct on (per.skey) (select store from sname s where s.skey = per.skey), per.price, per.unit,
         (select count(*) from r where r.skey = per.skey), (select max(created_at) from r where r.skey = per.skey),
         (select name from nm)
  from per order by per.skey, per.c desc, per.m desc;
$$;

create or replace function public.put_list(p_list text, p_items jsonb)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare it jsonb; p_txt text; p_val numeric(8,2); q_txt text;
begin
  if p_list is null or p_list !~ '^[A-Z0-9]{10}$' then raise exception 'codigo'; end if;
  if jsonb_typeof(p_items) <> 'array' then return now(); end if;
  if jsonb_array_length(p_items) > 200 then raise exception 'demasiados'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    p_txt := trim(coalesce(it->>'price', ''));
    -- precio: se redondea a céntimos (no se descarta por tener más decimales); si no es un número válido, queda sin precio
    p_val := case when p_txt ~ '^[0-9]{1,5}(\.[0-9]+)?$' and round(p_txt::numeric, 2) > 0 then round(p_txt::numeric, 2) else null end;
    q_txt := trim(coalesce(it->>'qty', ''));
    insert into list_items(list_code, id, name, price, qty, done, deleted, store, updated_at)
    values (p_list, left(coalesce(nullif(trim(it->>'id'),''), md5(it::text)), 40),
            coalesce(nullif(left(trim(coalesce(it->>'name','')), 80), ''), '-'),
            p_val, case when q_txt ~ '^[0-9]{1,4}$' then greatest(1, least(99, q_txt::int)) else 1 end,
            coalesce((it->>'done')::boolean, false), coalesce((it->>'deleted')::boolean, false),
            nullif(left(trim(coalesce(it->>'store','')), 40), ''), now())
    on conflict (list_code, id) do update set name = excluded.name, price = excluded.price, qty = excluded.qty,
            done = excluded.done, deleted = excluded.deleted, store = coalesce(excluded.store, list_items.store), updated_at = now();
  end loop;
  return now();
end $$;

create or replace function public.put_purchase(p_list text, p_device text, p jsonb)
returns void language sql security definer set search_path = public as $$
  insert into purchases(list_code, id, device, who, t, store, total, paid, saved, items, deleted, updated_at)
  select p_list, left(p->>'id',40), p_device, left(coalesce((select name from list_members m where m.list_code=p_list and m.device=p_device),''),30),
         to_timestamp((p->>'t')::double precision/1000), left(p->>'store',40),
         least(99999.99, greatest(0, round(coalesce((p->>'total')::numeric, 0), 2))),
         case when p ? 'paid' and p->>'paid' is not null then least(99999.99, greatest(0, round((p->>'paid')::numeric,2))) end,
         greatest(0, round(coalesce((p->>'saved')::numeric,0),2)),
         coalesce((select jsonb_agg(e) from (select e from jsonb_array_elements(case when jsonb_typeof(p->'items')='array' then p->'items' else '[]'::jsonb end) e limit 400) s), '[]'::jsonb),
         coalesce((p->>'deleted')::boolean,false), now()
  where exists (select 1 from list_members m where m.list_code=p_list and m.device=p_device)
  on conflict (list_code, device, id) do update set who=excluded.who, t=excluded.t, store=excluded.store, total=excluded.total, paid=excluded.paid,
    saved=excluded.saved, items=excluded.items, deleted=excluded.deleted, updated_at=now();
$$;
