-- טבלת בדיקה לוודא שהחיבור למסד הנתונים עובד
create table public.test_rows (
  id         bigint generated always as identity primary key,
  value      text not null,
  created_at timestamptz not null default now()
);

alter table public.test_rows enable row level security;

-- זמני, לבדיקה בלבד: כל אחד יכול לקרוא ולהוסיף. למחוק לפני עלייה לאוויר אמיתית.
create policy "test anon read"   on public.test_rows for select to anon using (true);
create policy "test anon insert" on public.test_rows for insert to anon with check (true);
