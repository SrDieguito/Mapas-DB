-- Se ejecuta solo con: node --env-file=.env.local scripts/seed.mjs  (también puedes pegarlo en Supabase > SQL Editor)
create table if not exists users(
  id serial primary key, email text unique not null, customer text, balance integer not null default 0);
create table if not exists products(
  id serial primary key, name text not null, descr text, cents integer not null, file text not null, category text);
alter table products add column if not exists category text;
create table if not exists invoices(
  id serial primary key, user_id integer not null references users(id), cents integer not null,
  kind text not null default 'invoice', status text not null default 'pending', title text, product_id integer);
create table if not exists hits(k text not null, ts bigint not null);
create index if not exists hits_k on hits(k, ts);
-- Seguridad: Supabase expone estas tablas por su API pública. Con RLS activado y sin políticas, nadie entra por ahí.
-- La app se conecta directo a Postgres, y eso no se ve afectado.
alter table users enable row level security;
alter table products enable row level security;
alter table invoices enable row level security;
alter table hits enable row level security;
alter table invoices add column if not exists stripe_payment_intent text unique;

create table if not exists account_links(
  token_hash text primary key, email text not null, destination text not null, expires_at timestamptz not null);
create table if not exists account_sessions(
  token_hash text primary key, user_id integer not null references users(id) on delete cascade, expires_at timestamptz not null);
create index if not exists account_links_expiry on account_links(expires_at);
create index if not exists account_sessions_expiry on account_sessions(expires_at);
alter table account_links enable row level security;
alter table account_sessions enable row level security;

alter table users add column if not exists password_hash text;
create table if not exists password_resets(
  user_id integer primary key references users(id) on delete cascade,
  code_hash text not null, expires_at timestamptz not null, attempts integer not null default 0);
alter table password_resets enable row level security;

alter table invoices add column if not exists account_number integer;
alter table invoices add column if not exists created_at timestamptz;
alter table invoices alter column created_at set default now();
alter table invoices add column if not exists expires_at timestamptz not null default (now() + interval '1 hour');
alter table invoices add column if not exists paid_at timestamptz;

with numbered as (
  select id, row_number() over (partition by user_id order by id) as number from invoices
)
update invoices i set account_number = n.number from numbered n
where i.id = n.id and i.account_number is null;

create unique index if not exists invoices_account_number on invoices(user_id, account_number);
