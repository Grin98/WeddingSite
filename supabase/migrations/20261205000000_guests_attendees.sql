-- כל מגיע הוא שורה בטבלת guests. מי שממלא את הטופס עבור עוד אנשים יוצר להם שורות
-- (created_by = ה-id של המזמין). מחליף את number_of_arrivals ב-is_attending.

drop function public.get_my_rsvp(text);
drop function public.submit_rsvp(text, int, text, boolean, text);

alter table public.guests
  drop column number_of_arrivals,
  add column is_attending          boolean,   -- null = עוד לא ענה
  add column is_child              boolean,
  add column food_preference_notes text check (char_length(food_preference_notes) <= 200),
  add column notes                 text check (char_length(notes) <= 1000),
  add column created_by            bigint references public.guests(id) on delete cascade;

create index guests_created_by_idx on public.guests (created_by);

-- הנתונים של המזמין: הוא עצמו (me) ומי שהוא הוסיף (others). רק לפי הקוד, בלי טלפון/שולחן
create function public.get_my_rsvp(p_code text)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', g.name, 'surname', g.surname,
    'is_attending', g.is_attending, 'notes', g.notes, 'responded_at', g.responded_at,
    'me', jsonb_build_object(
      'is_child', g.is_child,
      'food_preference', g.food_preference,
      'food_preference_notes', g.food_preference_notes,
      'shuttle', case when g.is_need_a_ride then g.ride_from else 'no' end),
    'others', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id,
        'name', btrim(o.name || ' ' || o.surname),
        'is_child', o.is_child,
        'food_preference', o.food_preference,
        'food_preference_notes', o.food_preference_notes,
        'shuttle', case when o.is_need_a_ride then o.ride_from else 'no' end) order by o.id)
      from public.guests o where o.created_by = g.id), '[]'::jsonb))
  from public.guests g
  where g.invite_code = p_code and g.created_by is null;
$$;

-- שליחה/עדכון. p_people: מערך, האיבר הראשון הוא המזמין עצמו, השאר מוספים על ידו.
-- איבר עם id מעדכן שורה קיימת של המזמין, בלי id יוצר חדשה, ושורות שלא נשלחו נמחקות.
-- איבר: {id?, name, is_child, food_preference, food_preference_notes, shuttle}
create function public.submit_rsvp(
  p_code text,
  p_is_attending boolean,
  p_notes text default null,
  p_people jsonb default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.guests;
  n int;
  i int;
  p jsonb;
  v_id bigint;
  v_full text;
  v_name text;
  v_surname text;
  v_food text;
  v_shuttle text;
  v_kept bigint[] := '{}';
begin
  select * into me from public.guests where invite_code = p_code and created_by is null;
  if not found then return false; end if;

  if p_is_attending is null or char_length(coalesce(p_notes, '')) > 1000 then
    raise exception 'invalid rsvp' using errcode = '22023';
  end if;

  if not p_is_attending then
    update public.guests
    set is_attending = false, notes = p_notes, responded_at = now(),
        is_child = null, food_preference = null, food_preference_notes = null,
        is_need_a_ride = null, ride_from = null
    where id = me.id;
    delete from public.guests where created_by = me.id;
    return true;
  end if;

  if p_people is null or jsonb_typeof(p_people) <> 'array' then
    raise exception 'invalid rsvp' using errcode = '22023';
  end if;
  n := jsonb_array_length(p_people);
  if n not between 1 and 50 then
    raise exception 'invalid rsvp' using errcode = '22023';
  end if;

  for i in 0 .. n - 1 loop
    p := p_people -> i;
    v_food := p ->> 'food_preference';
    v_shuttle := coalesce(p ->> 'shuttle', 'no');
    if jsonb_typeof(p) <> 'object'
       or v_food is null or v_food not in ('none', 'vegetarian', 'vegan', 'allergy', 'other')
       or v_shuttle not in ('no', 'haifa', 'tel_aviv_herzliya')
       or char_length(coalesce(p ->> 'food_preference_notes', '')) > 200
       or (v_food in ('allergy', 'other') and btrim(coalesce(p ->> 'food_preference_notes', '')) = '') then
      raise exception 'invalid rsvp' using errcode = '22023';
    end if;

    if i = 0 then
      update public.guests
      set is_attending = true, notes = p_notes, responded_at = now(),
          is_child = coalesce((p ->> 'is_child')::boolean, false),
          food_preference = v_food,
          food_preference_notes = nullif(btrim(p ->> 'food_preference_notes'), ''),
          is_need_a_ride = v_shuttle <> 'no',
          ride_from = nullif(v_shuttle, 'no')
      where id = me.id;
    else
      v_full := btrim(coalesce(p ->> 'name', ''));
      if char_length(v_full) not between 2 and 200 then
        raise exception 'invalid rsvp' using errcode = '22023';
      end if;
      v_name := split_part(v_full, ' ', 1);
      v_surname := btrim(substr(v_full, char_length(v_name) + 1));
      if char_length(v_name) > 100 or char_length(v_surname) > 100 then
        raise exception 'invalid rsvp' using errcode = '22023';
      end if;
      v_id := (p ->> 'id')::bigint;

      if v_id is not null then
        update public.guests
        set name = v_name, surname = v_surname, is_attending = true, responded_at = now(),
            is_child = coalesce((p ->> 'is_child')::boolean, false),
            food_preference = v_food,
            food_preference_notes = nullif(btrim(p ->> 'food_preference_notes'), ''),
            is_need_a_ride = v_shuttle <> 'no',
            ride_from = nullif(v_shuttle, 'no')
        where id = v_id and created_by = me.id;
        if not found then
          raise exception 'invalid rsvp' using errcode = '22023';
        end if;
      else
        insert into public.guests (name, surname, category, invited_by, created_by, is_attending,
                                   responded_at, is_child, food_preference, food_preference_notes,
                                   is_need_a_ride, ride_from)
        values (v_name, v_surname, me.category, me.invited_by, me.id, true,
                now(), coalesce((p ->> 'is_child')::boolean, false), v_food,
                nullif(btrim(p ->> 'food_preference_notes'), ''),
                v_shuttle <> 'no', nullif(v_shuttle, 'no'))
        returning id into v_id;
      end if;
      v_kept := v_kept || v_id;
    end if;
  end loop;

  delete from public.guests where created_by = me.id and id <> all (v_kept);
  return true;
end;
$$;

revoke all on function public.get_my_rsvp(text) from public;
revoke all on function public.submit_rsvp(text, boolean, text, jsonb) from public;
grant execute on function public.get_my_rsvp(text) to anon;
grant execute on function public.submit_rsvp(text, boolean, text, jsonb) to anon;
