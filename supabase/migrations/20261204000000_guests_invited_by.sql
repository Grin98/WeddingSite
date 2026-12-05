-- מי הזמין את האורח (למשל: רוני, בן/בת הזוג)
alter table public.guests
  add column invited_by text check (char_length(invited_by) <= 50);
