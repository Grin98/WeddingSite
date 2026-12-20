-- טבלת זבל + תפקיד מוגבל, כדי שפרויקט ה-Supabase החינמי לא יושהה בגלל חוסר פעילות.
-- GitHub Action (.github/workflows/supabase-keepalive.yml) מתחבר כתפקיד keepalive
-- ישירות ל-Postgres (דרך ה-pooler), מעדכן שורות ומריץ שאילתות על הטבלה הזו בלבד.
-- התפקיד לא יכול לגעת בשום דבר אחר, בעיקר לא ב-guests.
-- הסיסמה לא נקבעת כאן. מי שמריץ את המיגרציה קובע אותה בנפרד:
--   alter role keepalive password '...';

create table public.keepalive_junk (
  id         int primary key,
  value      bigint not null,
  touched_at timestamptz not null default now()
);

insert into public.keepalive_junk (id, value)
select g, (random() * 1000000)::bigint from generate_series(1, 200) g;

-- RLS פעיל, ורק ל-keepalive יש policy. anon/authenticated לא רואים כלום.
alter table public.keepalive_junk enable row level security;
revoke all on table public.keepalive_junk from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'keepalive') then
    create role keepalive login nosuperuser nocreatedb nocreaterole noinherit connection limit 2;
  end if;
end
$$;

-- בלי סיסמה התפקיד לא יכול להתחבר עד שקובעים אותה
alter role keepalive set statement_timeout = '10s';
alter role keepalive set search_path = public;

grant usage on schema public to keepalive;
grant select, update on public.keepalive_junk to keepalive;

create policy keepalive_all on public.keepalive_junk
  for all to keepalive using (true) with check (true);
