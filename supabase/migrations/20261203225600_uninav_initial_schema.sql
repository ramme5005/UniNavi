-- Applied to the Supabase project "uninav" on 2026-12-03.
-- Profiles, saved places and recent destinations, each locked to its owner with RLS.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  permit text not null default 'all' check (permit in ('all', 'general', 'priority', 'resident', 'visitor')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.saved_places (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('building', 'lot')),
  ref text not null check (char_length(ref) <= 20),
  name text not null check (char_length(name) <= 200),
  created_at timestamptz not null default now(),
  unique (user_id, kind, ref)
);
create index saved_places_user_idx on public.saved_places (user_id, created_at desc);

create table public.recent_destinations (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('building', 'lot')),
  ref text not null check (char_length(ref) <= 20),
  name text not null check (char_length(name) <= 200),
  visited_at timestamptz not null default now(),
  unique (user_id, kind, ref)
);
create index recent_destinations_user_idx on public.recent_destinations (user_id, visited_at desc);

alter table public.profiles enable row level security;
alter table public.saved_places enable row level security;
alter table public.recent_destinations enable row level security;

create policy "Users read own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "Users update own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "Users read own saved places" on public.saved_places
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users add own saved places" on public.saved_places
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users delete own saved places" on public.saved_places
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Users read own recents" on public.recent_destinations
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users add own recents" on public.recent_destinations
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users update own recents" on public.recent_destinations
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users delete own recents" on public.recent_destinations
  for delete to authenticated using ((select auth.uid()) = user_id);

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(new.raw_user_meta_data ->> 'display_name', 80));
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
