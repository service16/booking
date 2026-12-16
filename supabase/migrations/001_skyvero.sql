create extension if not exists pgcrypto;

create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  tracking_reference text not null unique default
    ('SV-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16))),
  passenger_first_name text not null,
  passenger_last_name text not null,
  email text not null,
  phone text,
  origin text not null,
  destination text not null,
  departure_date date not null,
  notes text,
  status text not null default 'request_received'
    check (status in (
      'request_received', 'quote_sent', 'reservation_pending', 'confirmed',
      'ticketed', 'checked_in', 'boarding', 'in_flight', 'landed',
      'delayed', 'cancelled'
    )),
  quote_amount numeric(12,2) check (quote_amount is null or quote_amount >= 0),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'paid', 'refunded')),
  payment_reference text,
  supplier_reference text,
  ticket_number text,
  flight_number text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint paid_requires_reference check (
    payment_status <> 'paid' or nullif(trim(payment_reference), '') is not null
  )
);

alter table public.admins enable row level security;
alter table public.bookings enable row level security;

-- Browser clients cannot directly read or change private records.
revoke all on public.admins, public.bookings from anon, authenticated;
