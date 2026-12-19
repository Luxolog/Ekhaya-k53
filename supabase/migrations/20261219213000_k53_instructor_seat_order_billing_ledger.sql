-- Secure paid instructor seat order and activation ledger.
begin;

create table if not exists public.k53_instructor_seat_orders (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  requested_by uuid not null references auth.users(id),
  seat_quantity integer not null check (seat_quantity between 1 and 10),
  unit_price_cents integer not null default 9900 check (unit_price_cents = 9900),
  total_price_cents integer generated always as (seat_quantity * unit_price_cents) stored,
  status text not null default 'payment_pending'
    check (status in ('payment_pending','payment_submitted','approved','rejected','cancelled')),
  payment_reference text,
  payment_method text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists k53_instructor_seat_orders_school_created
  on public.k53_instructor_seat_orders(school_id, created_at desc);

alter table public.k53_instructor_seat_orders enable row level security;
drop policy if exists k53_seat_orders_owner_read on public.k53_instructor_seat_orders;
create policy k53_seat_orders_owner_read on public.k53_instructor_seat_orders
  for select to authenticated using (
    exists(select 1 from public.schools s where s.id=school_id and s.owner_user_id=auth.uid())
    or private.is_platform_admin()
  );
revoke insert, update, delete on public.k53_instructor_seat_orders from anon, authenticated;
grant select on public.k53_instructor_seat_orders to authenticated;

create or replace function public.k53_request_instructor_seats(p_school_id uuid, p_quantity integer)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare v_order uuid;
begin
  if auth.uid() is null or p_quantity not between 1 and 10 then
    raise exception 'Sign in and request between 1 and 10 instructor seats.';
  end if;
  if not exists(select 1 from public.schools s where s.id=p_school_id and s.owner_user_id=auth.uid() and s.status='active') then
    raise exception 'Only the active registered school owner may request additional seats.';
  end if;
  insert into public.k53_instructor_seat_orders(school_id,requested_by,seat_quantity)
  values(p_school_id,auth.uid(),p_quantity) returning id into v_order;
  return v_order;
end;
$$;

create or replace function public.k53_submit_instructor_seat_payment(p_order_id uuid,p_payment_method text,p_payment_reference text)
returns boolean
language plpgsql
security definer
set search_path=''
as $$
begin
  if auth.uid() is null or length(trim(coalesce(p_payment_reference,'')))<4
     or p_payment_method not in ('eft','payfast','other') then
    raise exception 'Enter a valid payment method and payment reference.';
  end if;
  update public.k53_instructor_seat_orders o
    set status='payment_submitted',payment_method=p_payment_method,
        payment_reference=left(trim(p_payment_reference),120),updated_at=now()
  where o.id=p_order_id and o.status='payment_pending'
    and exists(select 1 from public.schools s where s.id=o.school_id and s.owner_user_id=auth.uid());
  if not found then raise exception 'Order not found, not owned by you, or no longer awaiting payment.'; end if;
  return true;
end;
$$;

create or replace function public.k53_review_instructor_seat_order(p_order_id uuid,p_approve boolean,p_review_note text default null)
returns boolean
language plpgsql
security definer
set search_path=''
as $$
declare v_order public.k53_instructor_seat_orders%rowtype;
begin
  if coalesce(auth.role(),'')<>'service_role' and not private.is_platform_admin() then
    raise exception 'Only Ekhaya platform billing administrators may review seat payments.';
  end if;
  select * into v_order from public.k53_instructor_seat_orders where id=p_order_id for update;
  if not found or v_order.status<>'payment_submitted' then
    raise exception 'Order not found or payment has not been submitted for review.';
  end if;
  if p_approve then
    update public.schools set paid_instructor_seats=paid_instructor_seats+v_order.seat_quantity
      where id=v_order.school_id;
    update public.k53_instructor_seat_orders set status='approved',reviewed_by=auth.uid(),
      reviewed_at=now(),review_note=left(coalesce(p_review_note,'Payment verified'),500),updated_at=now()
      where id=p_order_id;
  else
    update public.k53_instructor_seat_orders set status='rejected',reviewed_by=auth.uid(),
      reviewed_at=now(),review_note=left(coalesce(p_review_note,'Payment could not be verified'),500),updated_at=now()
      where id=p_order_id;
  end if;
  return true;
end;
$$;

revoke all on function public.k53_request_instructor_seats(uuid,integer) from public,anon;
revoke all on function public.k53_submit_instructor_seat_payment(uuid,text,text) from public,anon;
revoke all on function public.k53_review_instructor_seat_order(uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.k53_request_instructor_seats(uuid,integer) to authenticated;
grant execute on function public.k53_submit_instructor_seat_payment(uuid,text,text) to authenticated;
grant execute on function public.k53_review_instructor_seat_order(uuid,boolean,text) to authenticated,service_role;

commit;
