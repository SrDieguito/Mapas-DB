-- Se ejecuta solo con: node --env-file=.env.local scripts/seed.mjs  (también puedes pegarlo en Supabase > SQL Editor)
create table if not exists users(
  id serial primary key, email text unique not null, customer text, balance integer not null default 0);
create table if not exists products(
  id serial primary key, name text not null, descr text, cents integer not null, file text not null, category text);
alter table products add column if not exists category text;
create table if not exists invoices(
  id serial primary key, user_id integer not null references users(id), cents integer not null,
  kind text not null default 'invoice', status text not null default 'pending', title text, product_id integer);
alter table invoices add column if not exists account text;

create table if not exists customers(
  id serial primary key, user_id integer not null references users(id) on delete cascade,
  account text not null, customer text not null, unique(user_id, account));

create index if not exists invoices_user_id_idx on invoices(user_id);
create index if not exists invoices_product_id_idx on invoices(product_id);
create index if not exists invoices_account_idx on invoices(account);
create index if not exists invoices_status_idx on invoices(status);
create index if not exists users_customer_idx on users(customer);
create index if not exists customers_customer_idx on customers(customer);
create unique index if not exists invoices_pending_uniq on invoices(user_id, product_id) where status = 'pending';

alter table users enable row level security;
alter table products enable row level security;
alter table invoices enable row level security;
alter table customers enable row level security;
