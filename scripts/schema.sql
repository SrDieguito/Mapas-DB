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

-- Cuentas de cliente (inicio de sesión), separadas de los "users" de compras como invitado.
create table if not exists accounts(
  id serial primary key, email text unique not null, pass text not null, customer text, created_at timestamptz not null default now());
alter table invoices add column if not exists customer text;
alter table invoices add column if not exists account_id integer references accounts(id);
alter table invoices add column if not exists created_at timestamptz not null default now();
alter table accounts enable row level security;
