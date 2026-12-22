-- Tá Quanto? — login com Google + ranking por conta (migração aditiva)
--
-- ORDEM DE EXECUÇÃO: 1. schema.sql  2. ESTE arquivo
--   3. schema-duelo-fix.sql (ou a cópia schema-duelo-espera.sql, só um)
--   4. schema-modos.sql
-- Configuração do OAuth em si: supabase/AUTH-GOOGLE.md (ainda pendente;
-- este SQL pode rodar antes, sem o provedor Google ligado).
--
-- Idempotente: pode rodar de novo sobre produção sem quebrar e sem
-- apagar dados. As views são drop + create (nunca create or replace):
-- trocar/inserir coluna no meio de view existente com create or replace
-- falha com "cannot change name of view column" — foi assim que a
-- coluna title entrou em produção. Drop sem cascade: se alguma outra
-- view depender destas, o script para e avisa em vez de derrubar junto.
--
-- Fonte única do nome: public.profiles.display_name. As views de ranking
-- leem nome/avatar daí, então renomear no perfil muda o ranking inteiro.
-- O title (Novato...Lenda do Chute) é calculado na view a partir da soma
-- diária da conta na moeda, com os mesmos limiares de js/modos-core.js
-- (LEVELS); o front atual ainda calcula o título no cliente e não lê a
-- coluna, mas ela fica para não reverter o banco já adaptado.

-- =====================================================================
-- profiles — nome/avatar públicos, escrita só do dono
-- =====================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tq_profiles_name_check
    check (char_length(display_name) between 1 and 24),
  constraint tq_profiles_avatar_check
    check (avatar_url is null or char_length(avatar_url) <= 4096)
);

alter table public.profiles add column if not exists display_name text;
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles
  add column if not exists created_at timestamptz not null default now();
alter table public.profiles
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.profiles'::regclass
                   and conname = 'tq_profiles_name_check') then
    alter table public.profiles add constraint tq_profiles_name_check
      check (char_length(display_name) between 1 and 24);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.profiles'::regclass
                   and conname = 'tq_profiles_avatar_check') then
    alter table public.profiles add constraint tq_profiles_avatar_check
      check (avatar_url is null or char_length(avatar_url) <= 4096);
  end if;
end $$;

-- Upsert do front usa onConflict 'id': garante índice único mesmo se a
-- tabela antiga tiver nascido sem primary key.
create unique index if not exists profiles_id_uidx on public.profiles (id);

alter table public.profiles enable row level security;

drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select using (true);
drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles for insert
  with check (
    auth.uid() = id
    and char_length(display_name) between 1 and 24
    and created_at between (now() - interval '10 minutes')
                       and (now() + interval '10 minutes')
  );
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and char_length(display_name) between 1 and 24
  );

revoke all on table public.profiles from public, anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles to service_role;

-- Perfil nasce junto com a conta (nome/foto vindos do Google).
-- Nome vazio/só espaços cai para o próximo candidato e por fim para
-- 'Jogador': sem isso, um full_name vazio violaria o check de tamanho
-- dentro do trigger e derrubaria a criação da conta inteira.
-- Nick é único (índice em schema-perfil.sql): nome do Google igual
-- ao de outra conta ganha variação (Nome2, Nome3...) em vez de
-- quebrar o cadastro. Mesma função do schema-perfil.sql.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  base text;
  candidate text;
  suffix text;
begin
  base := left(coalesce(
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(trim(new.raw_user_meta_data->>'name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Jogador'), 24);
  foreach suffix in array array['','2','3','7','21','_tq','_real','_oficial']
  loop
    candidate := left(base, 24 - length(suffix)) || suffix;
    begin
      insert into public.profiles (id, display_name, avatar_url)
      values (
        new.id,
        candidate,
        nullif(coalesce(new.raw_user_meta_data->>'avatar_url',
                        new.raw_user_meta_data->>'picture'), '')
      )
      on conflict (id) do nothing;
      return new;
    exception when unique_violation then
      -- nick já é de outra conta: tenta a próxima variação
      continue;
    end;
  end loop;
  -- Último recurso (todas as variações ocupadas): nick com pedaço do id.
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    left(base, 15) || '-' || left(replace(new.id::text, '-', ''), 8),
    nullif(coalesce(new.raw_user_meta_data->>'avatar_url',
                    new.raw_user_meta_data->>'picture'), '')
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill de contas que já existam (não sobrescreve perfil existente).
-- Nick único: se o nome já for de outra conta (ou repetir entre os
-- próprios backfills), entra com sufixo do id em vez de quebrar.
insert into public.profiles (id, display_name, avatar_url)
select id,
       case when rn = 1 and not taken then base
            else left(base, 15) || '-' || left(replace(id::text, '-', ''), 8)
       end,
       avatar_url
from (
  select u.id,
         left(coalesce(
           nullif(trim(u.raw_user_meta_data->>'full_name'), ''),
           nullif(trim(u.raw_user_meta_data->>'name'), ''),
           nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
           'Jogador'), 24) as base,
         nullif(coalesce(u.raw_user_meta_data->>'avatar_url',
                         u.raw_user_meta_data->>'picture'), '') as avatar_url,
         row_number() over (
           partition by regexp_replace(lower(btrim(left(coalesce(
             nullif(trim(u.raw_user_meta_data->>'full_name'), ''),
             nullif(trim(u.raw_user_meta_data->>'name'), ''),
             nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
             'Jogador'), 24))), '\s+', ' ', 'g')
           order by u.created_at, u.id) as rn,
         exists (
           select 1 from public.profiles p
           where regexp_replace(lower(btrim(p.display_name)), '\s+', ' ', 'g')
               = regexp_replace(lower(btrim(left(coalesce(
                   nullif(trim(u.raw_user_meta_data->>'full_name'), ''),
                   nullif(trim(u.raw_user_meta_data->>'name'), ''),
                   nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
                   'Jogador'), 24))), '\s+', ' ', 'g')
         ) as taken
  from auth.users u
  where not exists (select 1 from public.profiles p where p.id = u.id)
) b
on conflict (id) do nothing;

-- =====================================================================
-- daily_results ligado à conta (coluna/índices/políticas idênticos aos
-- do schema.sql — repetidos aqui para este arquivo também consertar um
-- banco que só rodou a versão antiga da base)
-- =====================================================================

alter table public.daily_results
  add column if not exists user_id uuid
  references auth.users(id) on delete set null;

-- Uma linha por conta/moeda/dia. O índice comum (sem where) é o que o
-- upsert do PostgREST infere de onConflict 'user_id,currency,play_date';
-- só o parcial, o upsert do logado falha. NULLs não colidem, então o
-- anônimo continua podendo registrar mais de uma linha no dia.
create unique index if not exists daily_results_user_day_idx
  on public.daily_results (user_id, currency, play_date)
  where user_id is not null;
create unique index if not exists daily_results_user_day_upsert_idx
  on public.daily_results (user_id, currency, play_date);

drop policy if exists "daily insert" on public.daily_results;
create policy "daily insert" on public.daily_results for insert
  with check (
    char_length(player_name) between 1 and 24
    and score between 0 and 5000
    and currency in ('BRL','USD','JPY','EUR','GBP')
    and play_date between (current_date - 2) and (current_date + 2)
    and created_at between (now() - interval '10 minutes')
                       and (now() + interval '10 minutes')
    and (user_id is null or user_id = auth.uid())
  );

drop policy if exists "daily update own" on public.daily_results;
create policy "daily update own" on public.daily_results for update
  using (user_id is not null and user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and char_length(player_name) between 1 and 24
    and score between 0 and 5000
    and currency in ('BRL','USD','JPY','EUR','GBP')
    and play_date between (current_date - 2) and (current_date + 2)
  );

revoke all on table public.daily_results from public, anon, authenticated;
grant select, insert on public.daily_results to anon, authenticated;
grant update on public.daily_results to authenticated;
grant select, insert, update, delete on public.daily_results to service_role;

do $$
declare seq text;
begin
  seq := pg_get_serial_sequence('public.daily_results', 'id');
  if seq is not null then
    execute format('grant usage, select on sequence %s to anon, authenticated', seq);
    execute format('grant usage, select, update on sequence %s to service_role', seq);
  end if;
end $$;

-- =====================================================================
-- Título por pontos acumulados — mesmos limiares de LEVELS em
-- js/modos-core.js. Se mudar lá, mude aqui (e no schema-modos.sql, que
-- redefine a função idêntica antes da ranking_weekly).
-- =====================================================================

create or replace function public.tq_title_for_points(points int)
returns text language sql immutable as $$
  select case
    when coalesce(points, 0) >= 120000 then 'Lenda do Chute'
    when coalesce(points, 0) >= 80000  then 'Campeão do Chute'
    when coalesce(points, 0) >= 50000  then 'Grão-Mestre'
    when coalesce(points, 0) >= 30000  then 'Mestre do Preço'
    when coalesce(points, 0) >= 15000  then 'Profissional'
    when coalesce(points, 0) >= 7500   then 'Promessa'
    when coalesce(points, 0) >= 2500   then 'Amador'
    else 'Novato'
  end
$$;

-- =====================================================================
-- Views de ranking: nome/avatar do profiles, title da soma diária da
-- conta na moeda (anônimo não tem title). Drop + create, nessa ordem:
-- nenhuma das duas depende da outra; a ranking_weekly (schema-modos.sql)
-- também não depende delas, só das tabelas.
-- =====================================================================

drop view if exists public.ranking_daily;
create view public.ranking_daily as
-- Contas: uma linha por conta/moeda/dia (o upsert do saveDaily garante).
select d.user_id,
       coalesce(p.display_name, d.player_name) as display_name,
       p.avatar_url,
       public.tq_title_for_points(coalesce(g.total, 0)) as title,
       d.currency, d.play_date, d.score
from public.daily_results d
left join public.profiles p on p.id = d.user_id
left join (
  select user_id, currency, sum(score)::int as total
  from public.daily_results
  where user_id is not null
  group by user_id, currency
) g on g.user_id = d.user_id and g.currency = d.currency
where d.user_id is not null
union all
-- Visitante: envios repetidos com o mesmo nome+pontos no mesmo
-- dia/moeda são a mesma pessoa — UMA linha no mural (distinct).
select null, g.player_name, null, null,
       g.currency, g.play_date, g.score
from (
  select distinct player_name, currency, play_date, score
  from public.daily_results
  where user_id is null
) g;

-- Ranking geral: soma de todas as rodadas diárias da conta, por moeda.
-- Só conta logada entra (anônimo não acumula).
drop view if exists public.ranking_geral;
create view public.ranking_geral as
select d.user_id,
       coalesce(p.display_name, max(d.player_name)) as display_name,
       p.avatar_url,
       public.tq_title_for_points(sum(d.score)::int) as title,
       d.currency,
       sum(d.score)::int as score
from public.daily_results d
left join public.profiles p on p.id = d.user_id
where d.user_id is not null
group by d.user_id, p.display_name, p.avatar_url, d.currency;

revoke all on table public.ranking_daily from public, anon, authenticated;
revoke all on table public.ranking_geral from public, anon, authenticated;
grant select on public.ranking_daily to anon, authenticated;
grant select on public.ranking_geral to anon, authenticated;
grant select on public.ranking_daily to service_role;
grant select on public.ranking_geral to service_role;

notify pgrst, 'reload schema';
