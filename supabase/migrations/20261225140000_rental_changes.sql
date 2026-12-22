-- Changes of a rental (odd/tasks/single-class-rental-changes S4 S6): a rental is
-- postponed, keeping its rent and payments, and what was agreed with the renter
-- is recorded, with a refund if there was one. Admin only.
--
-- rental_postponements keeps one row per move: where the rental was. It is
-- written only by admin_postpone_rental, which moves the rental in the same
-- transaction. The room rules are those of any rental: the table's constraints
-- and private.check_room_clashes.
--
-- rental_agreements is of one rental, or of a repeating rental and its month, as
-- rent_payments. The refund is here and not a negative payment: every reader of
-- rent_payments adds them. A rental with agreements is not deleted.

create table public.rental_postponements (
  id uuid primary key default gen_random_uuid (),
  rental_id uuid not null references public.rentals (id) on delete cascade,
  old_date date not null,
  old_starts_at time not null,
  old_ends_at time not null,
  reason text check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now (),
  created_by uuid references public.profiles (id) on delete set null
);

create index rental_postponements_rental_id_idx on public.rental_postponements (rental_id);

create table public.rental_agreements (
  id uuid primary key default gen_random_uuid (),
  rental_id uuid references public.rentals (id) on delete restrict,
  recurring_rental_id uuid references public.recurring_rentals (id) on delete restrict,
  month date,
  agreement text not null check (char_length(agreement) between 1 and 500),
  amount numeric(10, 2) check (amount > 0),
  method text check (method in ('cash', 'qr', 'transfer', 'card')),
  refunded_on date,
  created_at timestamptz not null default now (),
  created_by uuid default auth.uid () references public.profiles (id) on delete set null,
  constraint rental_agreements_one_target check (
    (rental_id is not null and recurring_rental_id is null and month is null)
    or (rental_id is null and recurring_rental_id is not null and month is not null)
  ),
  constraint rental_agreements_month_start check (extract(day from month) = 1),
  constraint rental_agreements_refund_whole check (num_nulls(amount, method, refunded_on) in (0, 3))
);

create index rental_agreements_rental_id_idx on public.rental_agreements (rental_id);
create index rental_agreements_recurring_rental_id_idx on public.rental_agreements (recurring_rental_id);

create function public.admin_postpone_rental(
  p_rental_id uuid,
  p_date date,
  p_starts_at time,
  p_ends_at time,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rental public.rentals%rowtype;
begin
  if not private.is_admin () then
    raise exception 'admin role required' using errcode = '42501';
  end if;
  select * into v_rental from public.rentals where id = p_rental_id for update;
  if not found then
    raise exception 'no rental has this id' using errcode = 'P0002';
  end if;
  if v_rental.cancelled_at is not null then
    raise exception 'the rental is cancelled' using errcode = '22023';
  end if;
  if p_date is null or p_starts_at is null or p_ends_at is null then
    raise exception 'the new date and hours are required' using errcode = '22023';
  end if;
  if (p_date, p_starts_at, p_ends_at) = (v_rental.date, v_rental.starts_at, v_rental.ends_at) then
    raise exception 'the date and hours are the same' using errcode = '22023';
  end if;
  if p_date < private.lima_today () then
    raise exception 'the date is past' using errcode = '22023';
  end if;
  insert into public.rental_postponements (rental_id, old_date, old_starts_at, old_ends_at, reason, created_by)
  values (
    p_rental_id, v_rental.date, v_rental.starts_at, v_rental.ends_at,
    nullif(btrim(p_reason), ''), auth.uid ()
  );
  update public.rentals set date = p_date, starts_at = p_starts_at, ends_at = p_ends_at
  where id = p_rental_id;
end;
$$;

revoke execute on function public.admin_postpone_rental (uuid, date, time, time, text) from public, anon, authenticated;
grant execute on function public.admin_postpone_rental (uuid, date, time, time, text) to authenticated;

alter table public.rental_postponements enable row level security;
alter table public.rental_agreements enable row level security;

revoke all on public.rental_postponements from public, anon, authenticated;
revoke all on public.rental_agreements from public, anon, authenticated;
grant select on public.rental_postponements to authenticated;
grant select, insert, delete on public.rental_agreements to authenticated;

create policy rental_postponements_admin_select on public.rental_postponements for select to authenticated
using ((select private.is_admin ()));
create policy rental_agreements_admin_select on public.rental_agreements for select to authenticated
using ((select private.is_admin ()));
create policy rental_agreements_admin_insert on public.rental_agreements for insert to authenticated
with check ((select private.is_admin ()));
create policy rental_agreements_admin_delete on public.rental_agreements for delete to authenticated
using ((select private.is_admin ()));
