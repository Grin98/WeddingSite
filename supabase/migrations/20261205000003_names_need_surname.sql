-- שם מגיע שנוסף בטופס: חייב שם פרטי ושם משפחה (לפחות שתי אותיות עבריות בכל אחד)

create or replace function public.submit_rsvp(
  p_code text,
  p_is_attending boolean,
  p_notes text default null,
  p_people jsonb default null,
  p_expected_version timestamptz default null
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
  -- נעילת שורת המוזמן: שליחות באותו רגע ירוצו בזו אחר זו
  select * into me from public.guests where invite_code = p_code and created_by is null for update;
  if not found then return false; end if;

  -- הדף נטען עם גרסה ישנה (למשל לשונית אחרת כבר שמרה תשובה): לא דורסים, הדף יטען מחדש
  if me.responded_at is distinct from p_expected_version then
    raise exception 'stale' using errcode = 'PT409';
  end if;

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
      -- שם מגיע: עברית בלבד (אותיות, רווח, מקף, גרש, גרשיים). רצף רווחים/טאבים/ירידות שורה הופך לרווח אחד
      v_full := btrim(regexp_replace(coalesce(p ->> 'name', ''), '\s+', ' ', 'g'));
      if char_length(v_full) not between 2 and 200
         or v_full !~ '^[א-ת][א-ת''’׳"״ -]*$'
         or char_length(regexp_replace(v_full, '[^א-ת]', '', 'g')) < 2 then
        raise exception 'invalid rsvp' using errcode = '22023';
      end if;
      v_name := split_part(v_full, ' ', 1);
      v_surname := btrim(substr(v_full, char_length(v_name) + 1));
      if char_length(v_name) > 100 or char_length(v_surname) > 100 then
        raise exception 'invalid rsvp' using errcode = '22023';
      end if;
      -- חייבים שם פרטי ושם משפחה: לפחות שתי אותיות בכל אחד
      if char_length(regexp_replace(v_name, '[^א-ת]', '', 'g')) < 2
         or char_length(regexp_replace(v_surname, '[^א-ת]', '', 'g')) < 2 then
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

