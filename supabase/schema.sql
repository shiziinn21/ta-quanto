-- Tá Quanto? — schema Supabase (plano gratuito)
-- Cole no SQL Editor do projeto e rode uma vez.
-- Visitante joga sem cadastro: leitura pública, escrita só das tabelas do jogo,
-- sem update/delete público (exceto completar o duelo como desafiado).

create table if not exists public.products (
  slug text primary key,
  name text not null,
  category text not null,
  currency text not null check (currency in ('BRL','USD','JPY','EUR','GBP')),
  store text not null,
  source_url text,
  collected_at date,
  price_cents bigint not null,
  price_note text,
  image_url text
);

create table if not exists public.daily_results (
  id bigint generated always as identity primary key,
  player_name text not null default 'Jogador anônimo',
  currency text not null,
  play_date date not null,
  score int not null check (score >= 0 and score <= 5000),
  created_at timestamptz not null default now()
);
create index if not exists daily_results_rank_idx
  on public.daily_results (currency, play_date, score desc);

create table if not exists public.duels (
  code text primary key,
  currency text not null,
  creator_name text not null,
  product_slugs jsonb not null,
  creator_guesses jsonb not null default '[]'::jsonb,
  guest_name text,
  guest_guesses jsonb,
  status text not null default 'waiting', -- waiting | ready | playing | done
  guest_joined_at timestamptz,
  started_at timestamptz,
  created_at timestamptz not null default now()
);
-- Projeto já existente: rode supabase/schema-duelo-fix.sql uma vez.

alter table public.products enable row level security;
alter table public.daily_results enable row level security;
alter table public.duels enable row level security;

-- Produtos: leitura pública (o site também carrega o catálogo dos JSONs;
-- a tabela serve de fonte única para futuras atualizações).
drop policy if exists "products read" on public.products;
create policy "products read" on public.products for select using (true);

-- Ranking: qualquer visitante lê e registra o próprio resultado.
drop policy if exists "daily read" on public.daily_results;
create policy "daily read" on public.daily_results for select using (true);
drop policy if exists "daily insert" on public.daily_results;
create policy "daily insert" on public.daily_results for insert
  with check (char_length(player_name) <= 24 and score between 0 and 5000);

-- Duelos: leitura por código, criação livre (sala de espera), update público
-- enquanto não terminou: adversário entra (guest_name), um dos dois começa
-- (status='playing') e cada lado grava os próprios chutes. 'done' trava.
drop policy if exists "duels read" on public.duels;
create policy "duels read" on public.duels for select using (true);
drop policy if exists "duels insert" on public.duels;
create policy "duels insert" on public.duels for insert
  with check (char_length(code) between 4 and 12 and char_length(creator_name) <= 24);
drop policy if exists "duels complete" on public.duels;
drop policy if exists "duels update" on public.duels;
create policy "duels update" on public.duels for update
  using (status <> 'done')
  with check (
    char_length(coalesce(creator_name,'')) <= 24
    and char_length(coalesce(guest_name,'')) <= 24
    and status in ('waiting','ready','playing','done')
  );
