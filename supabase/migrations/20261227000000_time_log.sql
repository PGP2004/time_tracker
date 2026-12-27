-- Time Log, hosted: the same three tables as the SQLite version, plus
-- user_id. Row level security means each signed-in person can only
-- ever read or write their own rows; the app never sees anyone else's.

create table public.time_entries (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date text not null check (date ~ '^\d{4}-\d{2}-\d{2}$'),
  category text not null check (char_length(category) between 1 and 40),
  minutes int not null check (minutes between 1 and 1440),
  slot int check (slot between 0 and 23),
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);
create unique index time_entries_user_date_slot
  on public.time_entries (user_id, date, slot) where slot is not null;
create index time_entries_user_order on public.time_entries (user_id, date desc, id desc);

create table public.category_colors (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  category text not null,
  color text not null,
  primary key (user_id, category)
);

create table public.category_state (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  category text not null,
  state text not null check (state in ('added', 'hidden')),
  primary key (user_id, category)
);

alter table public.time_entries enable row level security;
alter table public.category_colors enable row level security;
alter table public.category_state enable row level security;

create policy "own entries" on public.time_entries for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own colors" on public.category_colors for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own states" on public.category_state for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Fill or clear whole hours of a day in one transaction.
create function public.replace_slots(p_date text, p_slots int[], p_category text, p_note text)
returns void language sql security invoker set search_path = '' as $$
  delete from public.time_entries
    where user_id = auth.uid() and date = p_date and slot = any (p_slots);
  insert into public.time_entries (date, category, minutes, slot, note)
    select p_date, p_category, 60, s, p_note
    from unnest(p_slots) as s
    where p_category is not null;
$$;
