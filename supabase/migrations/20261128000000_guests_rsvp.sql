-- טבלת אורחים + RSVP. אנון לא ניגש לטבלה ישירות, רק דרך שתי פונקציות לפי קוד הזמנה.

-- טבלת הבדיקה כבר לא נחוצה (היא פתוחה לכולם)
drop table if exists public.test_rows;

create table public.guests (
  id                  bigint generated always as identity primary key,
  invite_code         text not null unique
                        default substr(replace(gen_random_uuid()::text, '-', ''), 1, 8),
  name                text not null check (char_length(name) <= 100),
  surname             text not null check (char_length(surname) <= 100),
  phone_number        text check (char_length(phone_number) <= 30),
  category            text check (char_length(category) <= 50),   -- למשל: משפחה, חברים, עבודה
  table_number        int  check (table_number > 0),
  -- השדות שהאורח ממלא:
  number_of_arrivals  int  check (number_of_arrivals between 0 and 20),  -- null = עוד לא ענה, 0 = לא מגיע
  food_preference     text check (char_length(food_preference) <= 100),
  is_need_a_ride      boolean,
  ride_from           text check (char_length(ride_from) <= 100),
  responded_at        timestamptz,
  created_at          timestamptz not null default now()
);

-- RLS פעיל ובלי אף policy: anon/authenticated לא יכולים לקרוא או לכתוב ישירות
alter table public.guests enable row level security;
revoke all on public.guests from anon, authenticated;

-- קריאת ההזמנה של אורח לפי הקוד (מחזיר רק את השורה שלו, בלי שולחן/קטגוריה/טלפון)
create function public.get_my_rsvp(p_code text)
returns table (
  name text, surname text,
  number_of_arrivals int, food_preference text,
  is_need_a_ride boolean, ride_from text, responded_at timestamptz
)
language sql
security definer
set search_path = ''
as $$
  select g.name, g.surname, g.number_of_arrivals, g.food_preference,
         g.is_need_a_ride, g.ride_from, g.responded_at
  from public.guests g
  where g.invite_code = p_code;
$$;

-- שליחה/עדכון של RSVP לפי קוד. מעדכנת רק את שדות ה-RSVP, מחזירה true אם הקוד קיים
create function public.submit_rsvp(
  p_code text,
  p_number_of_arrivals int,
  p_food_preference text default null,
  p_is_need_a_ride boolean default false,
  p_ride_from text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- ולידציה כאן ולא רק ב-CHECK: שגיאת CHECK מחזירה את כל השורה (טלפון, שולחן) ללקוח
  if p_number_of_arrivals is null or p_number_of_arrivals not between 0 and 20
     or char_length(coalesce(p_food_preference, '')) > 100
     or char_length(coalesce(p_ride_from, '')) > 100 then
    raise exception 'invalid rsvp' using errcode = '22023';
  end if;

  update public.guests
  set number_of_arrivals = p_number_of_arrivals,
      food_preference    = p_food_preference,
      is_need_a_ride     = p_is_need_a_ride,
      ride_from          = case when p_is_need_a_ride then p_ride_from else null end,
      responded_at       = now()
  where invite_code = p_code;
  return found;
end;
$$;

revoke all on function public.get_my_rsvp(text) from public;
revoke all on function public.submit_rsvp(text, int, text, boolean, text) from public;
grant execute on function public.get_my_rsvp(text) to anon;
grant execute on function public.submit_rsvp(text, int, text, boolean, text) to anon;
