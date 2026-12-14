-- Zerconda accounts. Run once in the Supabase dashboard: SQL Editor → New query → paste → Run.

-- Players sign up with an email and password only. Each player's unique ID is their
-- auth user id (a UUID); everything they own is stored against that ID.
-- Public: the display name other players see (not unique, changeable in the profile).
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) <= 24),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "display names are public" on public.profiles;
create policy "display names are public" on public.profiles for select using (true);

-- Private: each player's saved character and settings. Only the player can read or write their row.
create table if not exists public.player_saves (
  id uuid primary key references auth.users (id) on delete cascade,
  appearance jsonb,   -- body, hair, clothes (the game's zerconda-player-appearance-v1)
  settings jsonb,     -- display name, graphics, sound (the game's zerconda-profile-settings-v1)
  state jsonb,        -- everything else the game keeps for the player: homes, garden, wardrobe, inventory, scores
  updated_at timestamptz not null default now()
);
alter table public.player_saves enable row level security;
drop policy if exists "own save: read" on public.player_saves;
drop policy if exists "own save: write" on public.player_saves;
drop policy if exists "own save: update" on public.player_saves;
create policy "own save: read" on public.player_saves for select using (auth.uid() = id);
create policy "own save: write" on public.player_saves for insert with check (auth.uid() = id);
create policy "own save: update" on public.player_saves for update using (auth.uid() = id) with check (auth.uid() = id);

-- Create the profile when a player signs up (display name defaults to the start of the email).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1)));
  insert into public.player_saves (id) values (new.id);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Upgrading an earlier setup: add the state column if the table already existed.
alter table public.player_saves add column if not exists state jsonb;

-- Access for the game (newer Supabase projects don't grant this automatically).
-- Row-level security above still limits every player to their own save.
grant usage on schema public to anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update (display_name) on public.profiles to authenticated;
drop policy if exists "own profile: update" on public.profiles;
create policy "own profile: update" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
grant select, insert, update on public.player_saves to authenticated;
