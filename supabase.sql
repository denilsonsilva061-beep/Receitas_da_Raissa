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

drop policy if exists "Cada pessoa acessa somente suas receitas" on public.recipes;
create policy "Cada pessoa acessa somente suas receitas"
on public.recipes for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create index if not exists recipes_user_id_idx on public.recipes(user_id);


-- ARMAZENAMENTO DE FOTOS DAS RECEITAS
-- Cria um bucket público para exibir as fotos nas páginas do livro.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-photos', 'recipe-photos', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

-- Cada usuário autenticado só pode enviar, alterar ou excluir arquivos na própria pasta (UID).
drop policy if exists "Usuário envia suas fotos" on storage.objects;
create policy "Usuário envia suas fotos" on storage.objects for insert to authenticated
with check (bucket_id = 'recipe-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Usuário atualiza suas fotos" on storage.objects;
create policy "Usuário atualiza suas fotos" on storage.objects for update to authenticated
using (bucket_id = 'recipe-photos' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'recipe-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Usuário exclui suas fotos" on storage.objects;
create policy "Usuário exclui suas fotos" on storage.objects for delete to authenticated
using (bucket_id = 'recipe-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Permitir que as imagens do bucket público sejam visualizadas.
DROP POLICY IF EXISTS recipe_photos_public_read ON storage.objects;
CREATE POLICY recipe_photos_public_read ON storage.objects FOR SELECT USING (bucket_id = 'recipe-photos');
