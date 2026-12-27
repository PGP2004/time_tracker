-- Limits on the category tables (the same ones the app enforces), only
-- signed-in people can call the functions, and the list of categories
-- in use comes from the database instead of re-reading every entry.

alter table public.category_colors
  add constraint category_colors_category_length check (char_length(category) between 1 and 40),
  add constraint category_colors_color_format check (color ~ '^#[0-9a-f]{6}$');
alter table public.category_state
  add constraint category_state_category_length check (char_length(category) between 1 and 40);

revoke execute on function public.replace_slots(text, int[], text, text) from public, anon;
grant execute on function public.replace_slots(text, int[], text, text) to authenticated;

-- The signed-in person's categories that appear in their log, most
-- recently used first.
create function public.used_categories()
returns setof text language sql stable security invoker set search_path = '' as $$
  select category from public.time_entries
  where user_id = auth.uid()
  group by category
  order by max(date) desc, max(id) desc;
$$;
revoke execute on function public.used_categories() from public, anon;
grant execute on function public.used_categories() to authenticated;
