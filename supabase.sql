-- À lancer une fois dans Supabase (SQL Editor), après avoir créé ton utilisateur.
create table if not exists public.items (
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (owner, id)
);
alter table public.items enable row level security;
revoke all on public.items from anon;
grant select, insert, update, delete on public.items to authenticated;
-- Chaque personne ne voit et ne modifie que ses propres fiches.
drop policy if exists "mes fiches" on public.items;
create policy "mes fiches" on public.items for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
do $$ begin
  alter publication supabase_realtime add table public.items;
exception when duplicate_object then null; end $$;
