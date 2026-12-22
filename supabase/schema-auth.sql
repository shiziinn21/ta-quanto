-- Tá Quanto? — login com Google + ranking por conta (migração aditiva)
-- Rode no SQL Editor do projeto Supabase DEPOIS do schema.sql.
-- Idempotente: pode rodar de novo sem quebrar.
-- Fonte única do nome: public.profiles.display_name. As views de ranking
-- leem o nome daí, então renomear no perfil muda o ranking inteiro.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 24),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Nome/avatar são públicos (ranking); escrita só do próprio dono.
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select using (true);
drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles for insert
  with check (auth.uid() = id);
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update
  using (auth.uid() = id) with check (auth.uid() = id);

-- Perfil nasce junto com a conta (nome/foto vindos do Google).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data->>'full_name',
                  new.raw_user_meta_data->>'name',
                  split_part(coalesce(new.email,'Jogador'),'@',1)), 24),
    coalesce(new.raw_user_meta_data->>'avatar_url',
             new.raw_user_meta_data->>'picture')
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill de contas que já existam.
insert into public.profiles (id, display_name, avatar_url)
select u.id,
       left(coalesce(u.raw_user_meta_data->>'full_name',
                     u.raw_user_meta_data->>'name',
                     split_part(coalesce(u.email,'Jogador'),'@',1)), 24),
       coalesce(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture')
from auth.users u
on conflict (id) do nothing;

-- Pontuação ligada à conta (anônimo continua podendo registrar, sem user_id).
alter table public.daily_results
  add column if not exists user_id uuid references auth.users(id) on delete set null;

-- Uma linha por conta/moeda/dia (upsert do front usa este índice).
create unique index if not exists daily_results_user_day_idx
  on public.daily_results (user_id, currency, play_date)
  where user_id is not null;

-- Insert: anônimo sem user_id, ou logado só com o próprio user_id.
drop policy if exists "daily insert" on public.daily_results;
create policy "daily insert" on public.daily_results for insert
  with check (
    char_length(player_name) <= 24 and score between 0 and 5000
    and (user_id is null or user_id = auth.uid())
  );

-- Update só da própria linha (necessário para o upsert da rodada do dia).
drop policy if exists "daily update own" on public.daily_results;
create policy "daily update own" on public.daily_results for update
  using (user_id is not null and user_id = auth.uid())
  with check (user_id = auth.uid() and score between 0 and 5000);

-- Ranking do dia: nome sempre do profiles (renomeou, mudou aqui).
create or replace view public.ranking_daily as
select d.user_id,
       coalesce(p.display_name, d.player_name) as display_name,
       p.avatar_url,
       d.currency, d.play_date, d.score
from public.daily_results d
left join public.profiles p on p.id = d.user_id;

-- Ranking geral: soma de todas as rodadas diárias da conta, por moeda.
create or replace view public.ranking_geral as
select d.user_id,
       coalesce(p.display_name, max(d.player_name)) as display_name,
       p.avatar_url,
       d.currency,
       sum(d.score)::int as score
from public.daily_results d
left join public.profiles p on p.id = d.user_id
where d.user_id is not null
group by d.user_id, p.display_name, p.avatar_url, d.currency;

grant select on public.ranking_daily to anon, authenticated;
grant select on public.ranking_geral to anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.profiles to anon;
