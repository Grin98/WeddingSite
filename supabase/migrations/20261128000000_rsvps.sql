-- טבלת אישורי הגעה: שורה אחת לכל שליחה של הטופס בדף rsvp.html.
-- הפרטים של כל מגיע (שם, ילד/ה, מנה מיוחדת, הסעה) נשמרים ברשימה (jsonb) בעמודה guests.
create table public.rsvps (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),

  attending    boolean not null,                              -- האם יגיעו
  guests_count int  check (guests_count between 1 and 50),    -- כמה אנשים
  -- רשימה, איבר אחד לכל מגיע:
  -- {"name": "...", "child": false, "dietary": "none|vegetarian|vegan|allergy|other",
  --  "dietary_details": "...", "shuttle": "no|haifa|tel_aviv_herzliya"}
  guests       jsonb check (
                 guests is null
                 or (case when jsonb_typeof(guests) = 'array'
                          then jsonb_array_length(guests) between 1 and 50
                          else false end)),
  notes        text check (char_length(notes) <= 1000),       -- הערות

  -- מי שמגיע חייב לציין כמה אנשים, ופרטים לכל אחד מהם
  constraint rsvps_attending_fields check (
    not attending
    or (guests_count is not null and guests is not null
        and jsonb_array_length(guests) = guests_count))
);

alter table public.rsvps enable row level security;

-- אורחים (anon) יכולים רק לשלוח אישור חדש. אין להם מדיניות קריאה/עדכון/מחיקה,
-- לכן הם לא יכולים לראות תשובות של אחרים. את הנתונים רואים דרך Supabase / Adminer.
create policy "anyone can submit an rsvp" on public.rsvps
  for insert to anon with check (true);

-- תצוגה נוחה לקריאה: שורה אחת לכל מגיע (למשל: כמה צמחונים, כמה בהסעה מחיפה).
-- רק לבעלים של הפרויקט; האורחים לא יכולים לקרוא אותה.
create view public.rsvp_guests with (security_invoker = true) as
  select r.id          as rsvp_id,
         r.created_at,
         g.position,
         g.guest ->> 'name'            as name,
         (g.guest ->> 'child')::boolean as is_child,
         g.guest ->> 'dietary'         as dietary,
         g.guest ->> 'dietary_details' as dietary_details,
         g.guest ->> 'shuttle'         as shuttle
  from public.rsvps r
  cross join lateral jsonb_array_elements(r.guests) with ordinality as g(guest, position)
  where r.attending;

revoke all on public.rsvp_guests from anon, authenticated;
