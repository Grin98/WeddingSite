-- ב-Supabase האמיתי התפקידים האלה כבר קיימים. כאן יוצרים אותם ידנית.
create role anon nologin;
create role authenticated nologin;
create role authenticator login noinherit password 'postgres';
grant anon, authenticated to authenticator;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
