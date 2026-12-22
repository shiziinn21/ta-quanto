-- Tá Quanto? — schema base do Supabase (products, daily_results, duels)
--
-- ORDEM DE EXECUÇÃO (SQL Editor do Supabase, plano gratuito):
--   1. supabase/schema.sql            (ESTE arquivo)
--   2. supabase/schema-auth.sql       (profiles + views de ranking)
--   3. supabase/schema-duelo-fix.sql  (sala de espera; schema-duelo-espera.sql
--                                      é cópia idêntica — rode só um dos dois)
--   4. supabase/schema-modos.sql      (semana, estatísticas, relâmpago)
--
-- Idempotente e seguro para rodar de novo sobre o banco já em produção:
-- só create/add column if not exists, drop policy if exists + create,
-- índices if not exists e grants explícitos. Não apaga dados, não remove
-- colunas e não reverte o que os arquivos seguintes criaram — por isso
-- daily_results já nasce com user_id e com a política final de insert
-- (anônimo sem user_id, logado só com o próprio): rodar este arquivo
-- depois do schema-auth.sql não afrouxa nada.
--
-- Visitante joga sem cadastro: leitura pública, escrita anônima só onde o
-- modo permite (rodada diária e duelo), sem delete público. Como o resto
-- do jogo, é confiança no cliente: não há servidor validando chute nem
-- pontuação — jogo casual, sem prêmio. As travas aqui são de forma
-- (moeda, score, tamanhos, transições de status), não de verdade do chute.

-- =====================================================================
-- products — catálogo (fonte é data/catalog-*.json; tabela é espelho
-- opcional populado por supabase/seed.mjs; o front não lê daqui)
-- =====================================================================

create table if not exists public.products (
  slug text primary key,
  name text not null,
  category text not null,
  currency text not null,
  store text not null,
  source_url text,
  collected_at date,
  price_cents bigint not null,
  price_note text,
  image_url text,
  constraint tq_products_currency_check
    check (currency in ('BRL','USD','JPY','EUR','GBP')),
  constraint tq_products_price_check check (price_cents > 0),
  constraint tq_products_slug_check
    check (char_length(slug) between 1 and 200),
  constraint tq_products_name_check
    check (char_length(name) between 1 and 300),
  constraint tq_products_category_check
    check (char_length(category) between 1 and 100),
  constraint tq_products_store_check
    check (char_length(store) between 1 and 200)
);

-- Banco antigo sem alguma coluna: completa sem apagar nada.
alter table public.products add column if not exists name text;
alter table public.products add column if not exists category text;
alter table public.products add column if not exists currency text;
alter table public.products add column if not exists store text;
alter table public.products add column if not exists source_url text;
alter table public.products add column if not exists collected_at date;
alter table public.products add column if not exists price_cents bigint;
alter table public.products add column if not exists price_note text;
alter table public.products add column if not exists image_url text;

-- Constraints também em tabela que já existia sem elas (nome próprio:
-- rodar de novo não duplica; dado fora da regra faz o script parar e
-- apontar o problema em vez de aceitar calado).
do $$
begin
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.products'::regclass
                   and conname = 'tq_products_currency_check') then
    alter table public.products add constraint tq_products_currency_check
      check (currency in ('BRL','USD','JPY','EUR','GBP'));
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.products'::regclass
                   and conname = 'tq_products_price_check') then
    alter table public.products add constraint tq_products_price_check
      check (price_cents > 0);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.products'::regclass
                   and conname = 'tq_products_slug_check') then
    alter table public.products add constraint tq_products_slug_check
      check (char_length(slug) between 1 and 200);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.products'::regclass
                   and conname = 'tq_products_name_check') then
    alter table public.products add constraint tq_products_name_check
      check (char_length(name) between 1 and 300);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.products'::regclass
                   and conname = 'tq_products_category_check') then
    alter table public.products add constraint tq_products_category_check
      check (char_length(category) between 1 and 100);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.products'::regclass
                   and conname = 'tq_products_store_check') then
    alter table public.products add constraint tq_products_store_check
      check (char_length(store) between 1 and 200);
  end if;
end $$;

-- O seed faz upsert com on_conflict=slug: precisa de índice único no slug
-- mesmo se a tabela antiga tiver nascido sem primary key.
create unique index if not exists products_slug_uidx
  on public.products (slug);

alter table public.products enable row level security;

drop policy if exists "products read" on public.products;
create policy "products read" on public.products for select using (true);

-- Grants mínimos explícitos (o default do Supabase concede demais,
-- inclusive truncate, que ignora RLS): público só lê; quem escreve é o
-- seed com service_role, na máquina do dono.
revoke all on table public.products from public, anon, authenticated;
grant select on public.products to anon, authenticated;
grant select, insert, update, delete on public.products to service_role;

-- =====================================================================
-- daily_results — rodada diária (5 produtos, até 5.000 pontos)
-- Anônimo registra sem user_id; logado registra na conta (uma linha por
-- conta/moeda/dia, upsert do js/auth.js saveDaily).
-- =====================================================================

create table if not exists public.daily_results (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  player_name text not null default 'Jogador anônimo',
  currency text not null,
  play_date date not null,
  score int not null,
  created_at timestamptz not null default now(),
  constraint tq_daily_currency_check
    check (currency in ('BRL','USD','JPY','EUR','GBP')),
  constraint tq_daily_score_check check (score between 0 and 5000),
  constraint tq_daily_name_check
    check (char_length(player_name) between 1 and 24)
);

alter table public.daily_results
  add column if not exists user_id uuid
  references auth.users(id) on delete set null;
alter table public.daily_results
  add column if not exists player_name text not null default 'Jogador anônimo';
alter table public.daily_results add column if not exists currency text;
alter table public.daily_results add column if not exists play_date date;
alter table public.daily_results add column if not exists score int;
alter table public.daily_results
  add column if not exists created_at timestamptz not null default now();

do $$
begin
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.daily_results'::regclass
                   and conname = 'tq_daily_currency_check') then
    alter table public.daily_results add constraint tq_daily_currency_check
      check (currency in ('BRL','USD','JPY','EUR','GBP'));
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.daily_results'::regclass
                   and conname = 'tq_daily_score_check') then
    alter table public.daily_results add constraint tq_daily_score_check
      check (score between 0 and 5000);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.daily_results'::regclass
                   and conname = 'tq_daily_name_check') then
    alter table public.daily_results add constraint tq_daily_name_check
      check (char_length(player_name) between 1 and 24);
  end if;
end $$;

create index if not exists daily_results_rank_idx
  on public.daily_results (currency, play_date, score desc);

-- Uma linha por conta/moeda/dia. Dois índices de propósito: o parcial
-- documenta a regra (anônimo, user_id null, pode registrar mais de uma);
-- o comum é o que o upsert do PostgREST consegue inferir a partir de
-- onConflict 'user_id,currency,play_date' (índice parcial ele NÃO infere
-- e o upsert do logado falharia). NULLs não colidem entre si, então o
-- índice comum não muda o comportamento do anônimo.
create unique index if not exists daily_results_user_day_idx
  on public.daily_results (user_id, currency, play_date)
  where user_id is not null;
create unique index if not exists daily_results_user_day_upsert_idx
  on public.daily_results (user_id, currency, play_date);

alter table public.daily_results enable row level security;

-- Ranking público: qualquer visitante lê.
drop policy if exists "daily read" on public.daily_results;
create policy "daily read" on public.daily_results for select using (true);

-- Insert: anônimo sem user_id, ou logado só com o próprio user_id.
-- play_date perto de hoje (±2 dias cobre fuso do aparelho) impede
-- retroagir pontuação para inflar o ranking geral; created_at perto de
-- agora impede forjar a data de registro (o front nunca manda os dois
-- fora disso: play_date é o dia local, created_at é default do banco).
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

-- Update só da própria linha (necessário para o upsert da rodada do dia:
-- rejogar no mesmo dia atualiza a mesma linha, não cria outra).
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

-- Insert com identity precisa de usage na sequence; concede só na
-- sequence desta tabela, achada pelo catálogo (nome pode variar).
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
-- duels — duelo por código com sala de espera (5 ou 10 produtos)
-- status: waiting (esperando adversário) -> ready (adversário entrou)
--         -> playing (um dos dois começou) -> done (placar fechado)
-- =====================================================================

create table if not exists public.duels (
  code text primary key,
  currency text not null,
  creator_name text not null,
  product_slugs jsonb not null,
  creator_guesses jsonb not null default '[]'::jsonb,
  guest_name text,
  guest_guesses jsonb,
  status text not null default 'waiting',
  guest_joined_at timestamptz,
  started_at timestamptz,
  created_at timestamptz not null default now(),
  constraint tq_duels_currency_check
    check (currency in ('BRL','USD','JPY','EUR','GBP')),
  constraint tq_duels_code_check
    check (char_length(code) between 4 and 12),
  constraint tq_duels_creator_name_check
    check (char_length(creator_name) between 1 and 24),
  constraint tq_duels_guest_name_check
    check (guest_name is null or char_length(guest_name) between 1 and 24),
  constraint tq_duels_status_check
    check (status in ('waiting','ready','playing','done')),
  constraint tq_duels_products_check
    check (case when jsonb_typeof(product_slugs) = 'array'
                then jsonb_array_length(product_slugs) between 1 and 10
                else false end),
  constraint tq_duels_creator_guesses_check
    check (case when jsonb_typeof(creator_guesses) = 'array'
                then jsonb_array_length(creator_guesses) between 0 and 10
                else false end),
  constraint tq_duels_guest_guesses_check
    check (guest_guesses is null
           or (case when jsonb_typeof(guest_guesses) = 'array'
                    then jsonb_array_length(guest_guesses) between 0 and 10
                    else false end))
);

-- Banco antigo (antes da sala de espera): completa as colunas sem apagar
-- duelo nenhum. É o mesmo que o schema-duelo-fix.sql faz.
alter table public.duels add column if not exists currency text;
alter table public.duels add column if not exists creator_name text;
alter table public.duels add column if not exists product_slugs jsonb;
alter table public.duels
  add column if not exists creator_guesses jsonb not null default '[]'::jsonb;
alter table public.duels add column if not exists guest_name text;
alter table public.duels add column if not exists guest_guesses jsonb;
alter table public.duels
  add column if not exists status text not null default 'waiting';
alter table public.duels add column if not exists guest_joined_at timestamptz;
alter table public.duels add column if not exists started_at timestamptz;
alter table public.duels
  add column if not exists created_at timestamptz not null default now();

do $$
begin
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.duels'::regclass
                   and conname = 'tq_duels_currency_check') then
    alter table public.duels add constraint tq_duels_currency_check
      check (currency in ('BRL','USD','JPY','EUR','GBP'));
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.duels'::regclass
                   and conname = 'tq_duels_code_check') then
    alter table public.duels add constraint tq_duels_code_check
      check (char_length(code) between 4 and 12);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.duels'::regclass
                   and conname = 'tq_duels_creator_name_check') then
    alter table public.duels add constraint tq_duels_creator_name_check
      check (char_length(creator_name) between 1 and 24);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.duels'::regclass
                   and conname = 'tq_duels_guest_name_check') then
    alter table public.duels add constraint tq_duels_guest_name_check
      check (guest_name is null or char_length(guest_name) between 1 and 24);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.duels'::regclass
                   and conname = 'tq_duels_status_check') then
    alter table public.duels add constraint tq_duels_status_check
      check (status in ('waiting','ready','playing','done'));
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.duels'::regclass
                   and conname = 'tq_duels_products_check') then
    alter table public.duels add constraint tq_duels_products_check
      check (case when jsonb_typeof(product_slugs) = 'array'
                  then jsonb_array_length(product_slugs) between 1 and 10
                  else false end);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.duels'::regclass
                   and conname = 'tq_duels_creator_guesses_check') then
    alter table public.duels add constraint tq_duels_creator_guesses_check
      check (case when jsonb_typeof(creator_guesses) = 'array'
                  then jsonb_array_length(creator_guesses) between 0 and 10
                  else false end);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.duels'::regclass
                   and conname = 'tq_duels_guest_guesses_check') then
    alter table public.duels add constraint tq_duels_guest_guesses_check
      check (guest_guesses is null
             or (case when jsonb_typeof(guest_guesses) = 'array'
                      then jsonb_array_length(guest_guesses) between 0 and 10
                      else false end));
  end if;
end $$;

create unique index if not exists duels_code_uidx on public.duels (code);
create index if not exists duels_created_idx
  on public.duels (status, created_at desc);

alter table public.duels enable row level security;

-- Leitura por código (o polling da sala de espera lê a linha inteira).
drop policy if exists "duels read" on public.duels;
create policy "duels read" on public.duels for select using (true);

-- Criação livre (anônimo joga duelo), sempre nascendo 'waiting' e sem
-- desafiado: quem entra depois é o guest, via update.
drop policy if exists "duels insert" on public.duels;
create policy "duels insert" on public.duels for insert
  with check (
    char_length(code) between 4 and 12
    and char_length(creator_name) between 1 and 24
    and currency in ('BRL','USD','JPY','EUR','GBP')
    and status = 'waiting'
    and guest_name is null and guest_guesses is null
    and guest_joined_at is null and started_at is null
    and created_at between (now() - interval '10 minutes')
                       and (now() + interval '10 minutes')
    and (case when jsonb_typeof(product_slugs) = 'array'
              then jsonb_array_length(product_slugs) between 1 and 10
              else false end)
    and (case when jsonb_typeof(creator_guesses) = 'array'
              then jsonb_array_length(creator_guesses) between 0 and 10
              else false end)
  );

-- Update público enquanto não terminou: adversário entra (guest_name),
-- um dos dois começa (status='playing') e cada lado grava os próprios
-- chutes. 'done' trava. O que pode mudar de verdade é limitado pelo
-- trigger tq_guard_duels logo abaixo (RLS sozinha não compara OLD/NEW).
drop policy if exists "duels complete" on public.duels;
drop policy if exists "duels update" on public.duels;
create policy "duels update" on public.duels for update
  using (status <> 'done')
  with check (
    char_length(code) between 4 and 12
    and char_length(creator_name) between 1 and 24
    and (guest_name is null or char_length(guest_name) between 1 and 24)
    and currency in ('BRL','USD','JPY','EUR','GBP')
    and status in ('waiting','ready','playing','done')
    and (case when jsonb_typeof(product_slugs) = 'array'
              then jsonb_array_length(product_slugs) between 1 and 10
              else false end)
    and (case when jsonb_typeof(creator_guesses) = 'array'
              then jsonb_array_length(creator_guesses) between 0 and 10
              else false end)
    and (guest_guesses is null
         or (case when jsonb_typeof(guest_guesses) = 'array'
                  then jsonb_array_length(guest_guesses) between 0 and 10
                  else false end))
  );

-- Trava de transição: código/moeda/criador/produtos não mudam depois de
-- criado, status só anda para a frente, nome do desafiado e chutes já
-- gravados não são reescritos por terceiros que saibam o código.
create or replace function public.tq_guard_duels()
returns trigger language plpgsql as $$
declare
  old_rank int := case old.status
                    when 'waiting' then 0 when 'ready' then 1
                    when 'playing' then 2 when 'done' then 3 else 0 end;
  new_rank int := case new.status
                    when 'waiting' then 0 when 'ready' then 1
                    when 'playing' then 2 when 'done' then 3 else 0 end;
begin
  if new.code is distinct from old.code
     or new.currency is distinct from old.currency
     or new.creator_name is distinct from old.creator_name
     or new.product_slugs is distinct from old.product_slugs
     or new.created_at is distinct from old.created_at then
    raise exception 'duelo: codigo, moeda, criador e produtos sao imutaveis';
  end if;
  if new_rank < old_rank then
    raise exception 'duelo: status nao volta (% -> %)', old.status, new.status;
  end if;
  if old.guest_name is not null
     and new.guest_name is distinct from old.guest_name then
    raise exception 'duelo: desafiado ja entrou';
  end if;
  if jsonb_typeof(old.creator_guesses) = 'array'
     and jsonb_array_length(old.creator_guesses) > 0
     and new.creator_guesses is distinct from old.creator_guesses then
    raise exception 'duelo: chutes do criador ja gravados';
  end if;
  if old.guest_guesses is not null
     and jsonb_typeof(old.guest_guesses) = 'array'
     and jsonb_array_length(old.guest_guesses) > 0
     and new.guest_guesses is distinct from old.guest_guesses then
    raise exception 'duelo: chutes do desafiado ja gravados';
  end if;
  if old.guest_joined_at is not null
     and new.guest_joined_at is distinct from old.guest_joined_at then
    raise exception 'duelo: guest_joined_at ja gravado';
  end if;
  if old.started_at is not null
     and new.started_at is distinct from old.started_at then
    raise exception 'duelo: started_at ja gravado';
  end if;
  return new;
end $$;

drop trigger if exists duels_guard on public.duels;
create trigger duels_guard
  before update on public.duels
  for each row execute function public.tq_guard_duels();

revoke all on table public.duels from public, anon, authenticated;
grant select, insert, update on public.duels to anon, authenticated;
grant select, insert, update, delete on public.duels to service_role;

-- Faz o PostgREST reler o schema (senão a API pode seguir com cache
-- velho e recusar coluna nova por alguns minutos).
notify pgrst, 'reload schema';
