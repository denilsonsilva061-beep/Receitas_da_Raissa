-- Execute este SQL no SQL Editor do seu projeto Supabase.
create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null,
  category text not null default 'Outras',
  prep_time text,
  photo_url text,
  ingredients text not null,
  steps text not null,
  notes text,
  favorite boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.recipes enable row level security;

create policy "Cada pessoa acessa somente suas receitas"
on public.recipes for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create index if not exists recipes_user_id_idx on public.recipes(user_id);
