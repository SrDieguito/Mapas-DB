-- Después de aplicar schema.sql, ejecuta: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/migrate-customers.sql
-- Aplica este script si todos los registros históricos pertenecen a la cuenta 1.
begin;

insert into customers(user_id, account, customer)
select id, '1', customer from users where customer is not null and customer <> ''
on conflict (user_id, account) do nothing;

update invoices set account = '1' where account is null;

commit;
