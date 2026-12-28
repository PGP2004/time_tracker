-- Half-hour slots: `slot` becomes the half hour of the day (0–47) and
-- each logged slot is 30 minutes. Every existing hour becomes its two
-- halves, with the same category, note, and day.

alter table public.time_entries drop constraint time_entries_slot_check;

-- Hour h becomes halves 2h and 2h+1. Move slots out of the way first so
-- the (user, date, slot) unique index never sees a collision.
update public.time_entries set slot = slot * 2 + 1000, minutes = 30 where slot is not null;
update public.time_entries set slot = slot - 1000 where slot >= 1000;
insert into public.time_entries (user_id, date, category, minutes, slot, note, created_at)
  select user_id, date, category, 30, slot + 1, note, created_at
  from public.time_entries
  where slot is not null
  order by id;

alter table public.time_entries
  add constraint time_entries_slot_check check (slot between 0 and 47);

-- Fill or clear half hours of a day in one transaction.
create or replace function public.replace_slots(p_date text, p_slots int[], p_category text, p_note text)
returns void language sql security invoker set search_path = '' as $$
  delete from public.time_entries
    where user_id = auth.uid() and date = p_date and slot = any (p_slots);
  insert into public.time_entries (date, category, minutes, slot, note)
    select p_date, p_category, 30, s, p_note
    from unnest(p_slots) as s
    where p_category is not null;
$$;
