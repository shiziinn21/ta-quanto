-- Tá Quanto? — modos novos: Desafio da Semana, estatísticas/conquistas
-- e Duelo Relâmpago (migração aditiva)
--
-- ORDEM DE EXECUÇÃO (SQL Editor do Supabase, plano gratuito):
--   1. supabase/schema.sql          (products, daily_results, duels)
--   2. supabase/schema-auth.sql     (profiles, ranking_daily/geral)
--   3. supabase/schema-duelo-fix.sql (sala de espera; a cópia
--      schema-duelo-espera.sql é idêntica — rode só um dos dois)
--   4. ESTE arquivo (schema-modos.sql)
--
-- Idempotente e seguro para rodar de novo sobre o banco de produção já
-- adaptado à mão: create/add column if not exists, drop policy if
-- exists + create, drop view + create, índices if not exists e grants
-- explícitos. Não apaga dados, não remove coluna nenhuma e não reverte
-- a adaptação manual — pelo contrário, este arquivo agora descreve o
-- formato que o front (js/modos.js, js/auth.js) realmente usa:
--   weekly_results.theme; player_stats com total_guesses, close_guesses,
--   daily_rounds, total_points, duel_wins/played, flash_wins/played,
--   best_streak, weekly_wins; flash_queue com player_key/user_id/
--   player_name/currency/status/match_id/expires_at; flash_matches com
--   product_slug/price_cents/player_a_*/player_b_*/guess_*_cents/
--   winner_key. Colunas extras que a produção possa ter (best_score,
--   streak_days, weekly_rounds, last_play_date em player_stats) são
--   mantidas e também criadas aqui por compatibilidade, mesmo o front
--   atual não lendo nem escrevendo nelas.
--
-- DECISÃO flash_claim: a RPC não é criada por este arquivo. O front
-- nunca chamou flash_claim (pareia com update condicional na fila, ver
-- "CORRIDA DE PAREAMENTO" abaixo) e a versão antiga da função falhava
-- sempre por match_id ambíguo. Se a produção ainda tiver uma flash_claim
-- corrigida à mão, ela fica intocada e sem uso; num banco novo ela
-- simplesmente não nasce. Não recriar sem um chamador de verdade.
--
-- Visitante sem login continua jogando: leitura pública onde o ranking
-- precisa, escrita anônima só onde o modo permite (relâmpago; a semana
-- só grava logado, igual ao front). Como o resto do jogo, é confiança
-- no cliente: não há servidor validando chute/pontuação — jogo casual,
-- sem prêmio. As travas aqui são de forma e de transição.

-- gen_random_uuid() já é nativo do Postgres 13+, mas habilitar o
-- pgcrypto garante a função em qualquer projeto.
create extension if not exists pgcrypto;

-- Título por pontos (mesma função do schema-auth.sql, redefinida
-- idêntica para a ranking_weekly não depender de qual versão do auth
-- rodou antes). Limiares = LEVELS de js/modos-core.js.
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
-- a) DESAFIO DA SEMANA — public.weekly_results + view ranking_weekly
-- =====================================================================
-- Uma rodada por semana/moeda: 10 produtos do tema da semana
-- (js/modos-core.js: weekTheme/weeklyProducts), até 10.000 pontos.
-- week_key é a semana ISO ('2026-W52', segunda a domingo); theme é a
-- categoria-tema daquela semana/moeda, guardada para o ranking mostrar
-- qual foi o tema mesmo depois que a semana vira. Só conta logada grava
-- (js/auth.js saveWeekly retorna sem login; anônimo joga e fica no
-- aparelho), então a escrita aqui é só do dono — nada de linha anônima
-- forjável no ranking da semana.

create table if not exists public.weekly_results (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  player_name text not null default 'Jogador anônimo',
  currency text not null,
  week_key text not null,
  theme text,
  score int not null,
  created_at timestamptz not null default now(),
  constraint tq_weekly_currency_check
    check (currency in ('BRL','USD','JPY','EUR','GBP')),
  constraint tq_weekly_name_check
    check (char_length(player_name) between 1 and 24),
  constraint tq_weekly_week_key_check
    check (week_key ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$'),
  constraint tq_weekly_theme_check
    check (theme is null or char_length(theme) between 1 and 40),
  constraint tq_weekly_score_check check (score between 0 and 10000)
);

alter table public.weekly_results
  add column if not exists user_id uuid
  references auth.users(id) on delete set null;
alter table public.weekly_results
  add column if not exists player_name text not null default 'Jogador anônimo';
alter table public.weekly_results add column if not exists currency text;
alter table public.weekly_results add column if not exists week_key text;
alter table public.weekly_results add column if not exists theme text;
alter table public.weekly_results add column if not exists score int;
alter table public.weekly_results
  add column if not exists created_at timestamptz not null default now();

do $$
begin
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.weekly_results'::regclass
                   and conname = 'tq_weekly_currency_check') then
    alter table public.weekly_results add constraint tq_weekly_currency_check
      check (currency in ('BRL','USD','JPY','EUR','GBP'));
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.weekly_results'::regclass
                   and conname = 'tq_weekly_name_check') then
    alter table public.weekly_results add constraint tq_weekly_name_check
      check (char_length(player_name) between 1 and 24);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.weekly_results'::regclass
                   and conname = 'tq_weekly_week_key_check') then
    alter table public.weekly_results add constraint tq_weekly_week_key_check
      check (week_key ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$');
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.weekly_results'::regclass
                   and conname = 'tq_weekly_theme_check') then
    alter table public.weekly_results add constraint tq_weekly_theme_check
      check (theme is null or char_length(theme) between 1 and 40);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.weekly_results'::regclass
                   and conname = 'tq_weekly_score_check') then
    alter table public.weekly_results add constraint tq_weekly_score_check
      check (score between 0 and 10000);
  end if;
end $$;

-- Uma linha por conta/moeda/semana. Dois índices de propósito: o parcial
-- documenta a regra; o comum é o que o upsert do PostgREST infere de
-- onConflict 'user_id,currency,week_key' (índice parcial ele NÃO
-- infere). NULLs não colidem entre si, então o comum não muda nada para
-- linhas antigas sem conta, se existirem.
create unique index if not exists weekly_results_user_week_idx
  on public.weekly_results (user_id, currency, week_key)
  where user_id is not null;
create unique index if not exists weekly_results_user_week_upsert_idx
  on public.weekly_results (user_id, currency, week_key);
create index if not exists weekly_results_rank_idx
  on public.weekly_results (currency, week_key, score desc);

alter table public.weekly_results enable row level security;

-- Leitura pública (ranking da semana e conferência do campeão anterior).
drop policy if exists "weekly read" on public.weekly_results;
create policy "weekly read" on public.weekly_results for select using (true);

-- Insert/update só do dono logado, na semana corrente (±1 semana cobre
-- fuso e a virada de segunda; impede plantar pontuação em semana
-- passada/futura) e com created_at de agora (o front nunca manda
-- created_at; é default do banco).
drop policy if exists "weekly insert" on public.weekly_results;
create policy "weekly insert" on public.weekly_results for insert
  with check (
    user_id is not null and user_id = auth.uid()
    and char_length(player_name) between 1 and 24
    and score between 0 and 10000
    and currency in ('BRL','USD','JPY','EUR','GBP')
    and (theme is null or char_length(theme) between 1 and 40)
    and week_key in (
      to_char(current_date - interval '7 days', 'IYYY"-W"IW'),
      to_char(current_date, 'IYYY"-W"IW'),
      to_char(current_date + interval '7 days', 'IYYY"-W"IW'))
    and created_at between (now() - interval '10 minutes')
                       and (now() + interval '10 minutes')
  );

drop policy if exists "weekly update own" on public.weekly_results;
create policy "weekly update own" on public.weekly_results for update
  using (user_id is not null and user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and char_length(player_name) between 1 and 24
    and score between 0 and 10000
    and currency in ('BRL','USD','JPY','EUR','GBP')
    and (theme is null or char_length(theme) between 1 and 40)
    and week_key in (
      to_char(current_date - interval '7 days', 'IYYY"-W"IW'),
      to_char(current_date, 'IYYY"-W"IW'),
      to_char(current_date + interval '7 days', 'IYYY"-W"IW'))
  );

revoke all on table public.weekly_results from public, anon, authenticated;
grant select on public.weekly_results to anon, authenticated;
grant insert, update on public.weekly_results to authenticated;
grant select, insert, update, delete on public.weekly_results to service_role;

do $$
declare seq text;
begin
  seq := pg_get_serial_sequence('public.weekly_results', 'id');
  if seq is not null then
    execute format('grant usage, select on sequence %s to authenticated', seq);
    execute format('grant usage, select, update on sequence %s to service_role', seq);
  end if;
end $$;

-- Ranking da semana: nome/avatar do profiles (renomeou, mudou aqui),
-- title da soma diária da conta na moeda — mesmo padrão das views do
-- schema-auth.sql. Drop + create, nunca create or replace: inserir
-- title no meio de view existente com replace falha ("cannot change
-- name of view column"). O front filtra currency + week_key, ordena
-- por score desc e lê user_id/display_name/avatar_url/score/theme.
drop view if exists public.ranking_weekly;
create view public.ranking_weekly as
select w.user_id,
       coalesce(p.display_name, w.player_name) as display_name,
       p.avatar_url,
       case when w.user_id is null then null
            else public.tq_title_for_points(coalesce(g.total, 0))
       end as title,
       w.currency, w.week_key, w.theme, w.score, w.created_at
from public.weekly_results w
left join public.profiles p on p.id = w.user_id
left join (
  select user_id, currency, sum(score)::int as total
  from public.daily_results
  where user_id is not null
  group by user_id, currency
) g on g.user_id = w.user_id and g.currency = w.currency;

revoke all on table public.ranking_weekly from public, anon, authenticated;
grant select on public.ranking_weekly to anon, authenticated;
grant select on public.ranking_weekly to service_role;

-- =====================================================================
-- b) ESTATÍSTICAS / CONQUISTAS — public.player_stats
-- =====================================================================
-- Uma linha por conta, com os contadores agregados que alimentam níveis
-- e conquistas (js/modos-core.js: LEVELS/ACHIEVEMENTS). Tabela agregada
-- simples em vez de um evento por chute: as conquistas são só limiares
-- sobre totais. O front lê a linha, funde com os contadores locais pelo
-- maior valor (js/modos.js syncStatsToAccount) e faz upsert
-- (onConflict 'user_id'). Confiança no cliente, assumida: jogo casual,
-- sem prêmio; quem trapacear só infla o próprio perfil.
--
-- O que o front grava: total_guesses, close_guesses, duel_wins,
-- duel_played (duelo normal por código), flash_wins, flash_played
-- (relâmpago, separado do duelo normal), best_streak, weekly_wins,
-- total_points, daily_rounds, updated_at. last_weekly_win_claim fica
-- por compatibilidade (o front atual marca o campeão da semana no
-- aparelho, não aqui). best_score/streak_days/weekly_rounds/
-- last_play_date idem: colunas de compatibilidade com o banco adaptado,
-- sem leitor nem escritor no front atual — mantidas para rodar este
-- arquivo nunca reverter coluna que a produção já tenha.
--
-- Leitura só do dono: o front só lê a própria linha (fetchMyStats) e o
-- title do ranking sai da soma diária, não daqui. Sem delete público.

create table if not exists public.player_stats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  total_guesses int not null default 0,
  close_guesses int not null default 0,
  daily_rounds int not null default 0,
  total_points int not null default 0,
  duel_wins int not null default 0,
  duel_played int not null default 0,
  flash_wins int not null default 0,
  flash_played int not null default 0,
  best_streak int not null default 0,
  weekly_wins int not null default 0,
  last_weekly_win_claim text,
  best_score int not null default 0,
  streak_days int not null default 0,
  weekly_rounds int not null default 0,
  last_play_date date,
  updated_at timestamptz not null default now(),
  constraint tq_stats_counters_check check (
    total_guesses >= 0 and close_guesses >= 0 and daily_rounds >= 0
    and total_points >= 0 and duel_wins >= 0 and duel_played >= 0
    and flash_wins >= 0 and flash_played >= 0 and best_streak >= 0
    and weekly_wins >= 0 and streak_days >= 0 and weekly_rounds >= 0),
  constraint tq_stats_best_score_check
    check (best_score between 0 and 10000),
  constraint tq_stats_close_check check (close_guesses <= total_guesses),
  constraint tq_stats_duel_check check (duel_wins <= duel_played),
  constraint tq_stats_flash_check check (flash_wins <= flash_played),
  constraint tq_stats_weekly_claim_check
    check (last_weekly_win_claim is null
           or last_weekly_win_claim ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$')
);

alter table public.player_stats
  add column if not exists total_guesses int not null default 0;
alter table public.player_stats
  add column if not exists close_guesses int not null default 0;
alter table public.player_stats
  add column if not exists daily_rounds int not null default 0;
alter table public.player_stats
  add column if not exists total_points int not null default 0;
alter table public.player_stats
  add column if not exists duel_wins int not null default 0;
alter table public.player_stats
  add column if not exists duel_played int not null default 0;
alter table public.player_stats
  add column if not exists flash_wins int not null default 0;
alter table public.player_stats
  add column if not exists flash_played int not null default 0;
alter table public.player_stats
  add column if not exists best_streak int not null default 0;
alter table public.player_stats
  add column if not exists weekly_wins int not null default 0;
alter table public.player_stats
  add column if not exists last_weekly_win_claim text;
alter table public.player_stats
  add column if not exists best_score int not null default 0;
alter table public.player_stats
  add column if not exists streak_days int not null default 0;
alter table public.player_stats
  add column if not exists weekly_rounds int not null default 0;
alter table public.player_stats add column if not exists last_play_date date;
-- Raridade por progresso (22/12/2026): partidas concluídas + cravados exatos
alter table public.player_stats
  add column if not exists matches_played int not null default 0;
alter table public.player_stats
  add column if not exists exact_guesses int not null default 0;
alter table public.player_stats
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.player_stats'::regclass
                   and conname = 'tq_stats_counters_check') then
    alter table public.player_stats add constraint tq_stats_counters_check
      check (total_guesses >= 0 and close_guesses >= 0 and daily_rounds >= 0
             and total_points >= 0 and duel_wins >= 0 and duel_played >= 0
             and flash_wins >= 0 and flash_played >= 0 and best_streak >= 0
             and weekly_wins >= 0 and streak_days >= 0 and weekly_rounds >= 0);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.player_stats'::regclass
                   and conname = 'tq_stats_best_score_check') then
    alter table public.player_stats add constraint tq_stats_best_score_check
      check (best_score between 0 and 10000);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.player_stats'::regclass
                   and conname = 'tq_stats_close_check') then
    alter table public.player_stats add constraint tq_stats_close_check
      check (close_guesses <= total_guesses);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.player_stats'::regclass
                   and conname = 'tq_stats_duel_check') then
    alter table public.player_stats add constraint tq_stats_duel_check
      check (duel_wins <= duel_played);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.player_stats'::regclass
                   and conname = 'tq_stats_flash_check') then
    alter table public.player_stats add constraint tq_stats_flash_check
      check (flash_wins <= flash_played);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.player_stats'::regclass
                   and conname = 'tq_stats_weekly_claim_check') then
    alter table public.player_stats add constraint tq_stats_weekly_claim_check
      check (last_weekly_win_claim is null
             or last_weekly_win_claim ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$');
  end if;
end $$;

-- Upsert do front usa onConflict 'user_id'.
create unique index if not exists player_stats_user_id_uidx
  on public.player_stats (user_id);

alter table public.player_stats enable row level security;

drop policy if exists "stats read" on public.player_stats;
create policy "stats read" on public.player_stats for select
  using (auth.uid() = user_id);
drop policy if exists "stats insert own" on public.player_stats;
create policy "stats insert own" on public.player_stats for insert
  with check (auth.uid() = user_id);
drop policy if exists "stats update own" on public.player_stats;
create policy "stats update own" on public.player_stats for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- updated_at sempre fresco no upsert, sem depender do relógio do cliente
-- (o front manda updated_at, o trigger sobrescreve com o do banco).
create or replace function public.tq_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists player_stats_set_updated_at on public.player_stats;
create trigger player_stats_set_updated_at
  before update on public.player_stats
  for each row execute function public.tq_set_updated_at();

revoke all on table public.player_stats from public, anon, authenticated;
grant select, insert, update on public.player_stats to authenticated;
grant select, insert, update, delete on public.player_stats to service_role;

-- =====================================================================
-- c) DUELO RELÂMPAGO — public.flash_matches + public.flash_queue
-- =====================================================================
-- Matchmaking com pessoa real, sem bot: quem quer jogar entra na fila
-- (flash_queue, status 'waiting', expires_at de 90s) e faz polling;
-- quem chegou depois pareia com o waiting mais antigo da mesma moeda
-- (decisão pura em js/modos-core.js: nextMatchAction), cria a partida
-- (flash_matches) com UM produto e marca as duas linhas da fila como
-- 'matched' com o match_id. O outro jogador detecta pelo polling da
-- própria linha, lê a partida e os dois chutam; quem chutou mais perto
-- vence (flashWinner). Sem ninguém na fila, a linha expira e o front
-- avisa que não achou adversário — nunca inventa um bot.
--
-- player_key é identificador aleatório gerado pelo front a cada busca
-- ('p_' + aleatório + timestamp). Linha 'cancelled'/'done' não volta
-- para 'waiting' (trigger abaixo): busca nova usa player_key novo, que
-- é o que o front já faz. user_id é opcional (anônimo joga relâmpago;
-- logado liga à conta — o front manda o token da sessão nessas
-- chamadas, então auth.uid() enxerga o dono).
--
-- product_slug e price_cents vêm do catálogo do cliente que pareia: o
-- outro lado acha o produto pelo slug no catálogo dele para exibir, e o
-- price_cents gravado é o preço oficial da partida. Confiança no
-- cliente que pareia, aceita no jogo casual; a partida fica registrada
-- e auditável depois. Depois de criada, produto/preço/jogadores são
-- imutáveis (trigger), chute só grava uma vez e 'done' trava.
--
-- CORRIDA DE PAREAMENTO (o limite deste desenho sem servidor): dois
-- jogadores podem enxergar o mesmo waiting no mesmo polling e tentar
-- parear com ele. O front resolve com update condicional — só pareia
-- quem conseguir atualizar a linha do parceiro com status ainda
-- 'waiting' (where player_key = parceiro and status = 'waiting',
-- conferindo que voltou 1 linha). Quem atualizar 0 linhas perdeu a
-- corrida: marca a partida que criou como 'done' (órfã, ninguém joga)
-- e volta a esperar. Só quem chegou depois inicia o pareamento, então
-- a corrida normal é rara. Resíduo aceito: se o pareador sumir no meio
-- (fechou a aba entre criar a partida e marcar a fila), sobra partida
-- 'playing' órfã e/ou parceiro esperando — o front trata por timeout
-- (fila expira pelo expires_at; partida sem o chute do rival fecha em
-- 2 minutos com W.O. para quem chutou). Linhas velhas ficam na tabela
-- (sem delete público); o volume é pequeno e a limpeza, se um dia
-- precisar, é manual/service_role.
--
-- É por isso que não existe RPC de pareamento (flash_claim): o update
-- condicional acima é o mecanismo, e ele já está no front.

create table if not exists public.flash_matches (
  id uuid primary key default gen_random_uuid(),
  currency text not null,
  product_slug text not null,
  player_a_key text not null,
  player_b_key text not null,
  player_a_name text not null default 'Jogador anônimo',
  player_b_name text not null default 'Jogador anônimo',
  player_a_user uuid references auth.users(id) on delete set null,
  player_b_user uuid references auth.users(id) on delete set null,
  guess_a_cents bigint,
  guess_b_cents bigint,
  price_cents bigint not null,
  status text not null default 'playing',
  winner_key text,
  created_at timestamptz not null default now(),
  constraint tq_flash_matches_currency_check
    check (currency in ('BRL','USD','JPY','EUR','GBP')),
  constraint tq_flash_matches_slug_check
    check (char_length(product_slug) between 1 and 200),
  constraint tq_flash_matches_keys_check
    check (char_length(player_a_key) between 4 and 128
           and char_length(player_b_key) between 4 and 128
           and player_a_key <> player_b_key),
  constraint tq_flash_matches_names_check
    check (char_length(player_a_name) between 1 and 24
           and char_length(player_b_name) between 1 and 24),
  constraint tq_flash_matches_price_check check (price_cents > 0),
  constraint tq_flash_matches_guesses_check
    check ((guess_a_cents is null or guess_a_cents > 0)
           and (guess_b_cents is null or guess_b_cents > 0)),
  constraint tq_flash_matches_status_check
    check (status in ('playing','done')),
  constraint tq_flash_matches_winner_check
    check (winner_key is null or winner_key in (player_a_key, player_b_key))
);

alter table public.flash_matches add column if not exists currency text;
alter table public.flash_matches add column if not exists product_slug text;
alter table public.flash_matches add column if not exists player_a_key text;
alter table public.flash_matches add column if not exists player_b_key text;
alter table public.flash_matches
  add column if not exists player_a_name text not null default 'Jogador anônimo';
alter table public.flash_matches
  add column if not exists player_b_name text not null default 'Jogador anônimo';
alter table public.flash_matches
  add column if not exists player_a_user uuid
  references auth.users(id) on delete set null;
alter table public.flash_matches
  add column if not exists player_b_user uuid
  references auth.users(id) on delete set null;
alter table public.flash_matches add column if not exists guess_a_cents bigint;
alter table public.flash_matches add column if not exists guess_b_cents bigint;
alter table public.flash_matches add column if not exists price_cents bigint;
alter table public.flash_matches
  add column if not exists status text not null default 'playing';
alter table public.flash_matches add column if not exists winner_key text;
alter table public.flash_matches
  add column if not exists created_at timestamptz not null default now();

do $$
begin
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.flash_matches'::regclass
                   and conname = 'tq_flash_matches_currency_check') then
    alter table public.flash_matches
      add constraint tq_flash_matches_currency_check
      check (currency in ('BRL','USD','JPY','EUR','GBP'));
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.flash_matches'::regclass
                   and conname = 'tq_flash_matches_slug_check') then
    alter table public.flash_matches add constraint tq_flash_matches_slug_check
      check (char_length(product_slug) between 1 and 200);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.flash_matches'::regclass
                   and conname = 'tq_flash_matches_keys_check') then
    alter table public.flash_matches add constraint tq_flash_matches_keys_check
      check (char_length(player_a_key) between 4 and 128
             and char_length(player_b_key) between 4 and 128
             and player_a_key <> player_b_key);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.flash_matches'::regclass
                   and conname = 'tq_flash_matches_names_check') then
    alter table public.flash_matches add constraint tq_flash_matches_names_check
      check (char_length(player_a_name) between 1 and 24
             and char_length(player_b_name) between 1 and 24);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.flash_matches'::regclass
                   and conname = 'tq_flash_matches_price_check') then
    alter table public.flash_matches add constraint tq_flash_matches_price_check
      check (price_cents > 0);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.flash_matches'::regclass
                   and conname = 'tq_flash_matches_guesses_check') then
    alter table public.flash_matches
      add constraint tq_flash_matches_guesses_check
      check ((guess_a_cents is null or guess_a_cents > 0)
             and (guess_b_cents is null or guess_b_cents > 0));
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.flash_matches'::regclass
                   and conname = 'tq_flash_matches_status_check') then
    alter table public.flash_matches add constraint tq_flash_matches_status_check
      check (status in ('playing','done'));
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.flash_matches'::regclass
                   and conname = 'tq_flash_matches_winner_check') then
    alter table public.flash_matches add constraint tq_flash_matches_winner_check
      check (winner_key is null or winner_key in (player_a_key, player_b_key));
  end if;
end $$;

create index if not exists flash_matches_created_idx
  on public.flash_matches (status, created_at desc);

create table if not exists public.flash_queue (
  id uuid primary key default gen_random_uuid(),
  player_key text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  player_name text not null default 'Jogador anônimo',
  currency text not null,
  status text not null default 'waiting',
  match_id uuid references public.flash_matches(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '90 seconds'),
  constraint tq_flash_queue_key_check
    check (char_length(player_key) between 4 and 128),
  constraint tq_flash_queue_name_check
    check (char_length(player_name) between 1 and 24),
  constraint tq_flash_queue_currency_check
    check (currency in ('BRL','USD','JPY','EUR','GBP')),
  constraint tq_flash_queue_status_check
    check (status in ('waiting','matched','cancelled','done'))
);

alter table public.flash_queue add column if not exists player_key text;
alter table public.flash_queue
  add column if not exists user_id uuid
  references auth.users(id) on delete set null;
alter table public.flash_queue
  add column if not exists player_name text not null default 'Jogador anônimo';
alter table public.flash_queue add column if not exists currency text;
alter table public.flash_queue
  add column if not exists status text not null default 'waiting';
alter table public.flash_queue
  add column if not exists match_id uuid
  references public.flash_matches(id) on delete set null;
alter table public.flash_queue
  add column if not exists created_at timestamptz not null default now();
alter table public.flash_queue
  add column if not exists expires_at timestamptz
  not null default (now() + interval '90 seconds');

do $$
begin
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.flash_queue'::regclass
                   and conname = 'tq_flash_queue_key_check') then
    alter table public.flash_queue add constraint tq_flash_queue_key_check
      check (char_length(player_key) between 4 and 128);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.flash_queue'::regclass
                   and conname = 'tq_flash_queue_name_check') then
    alter table public.flash_queue add constraint tq_flash_queue_name_check
      check (char_length(player_name) between 1 and 24);
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.flash_queue'::regclass
                   and conname = 'tq_flash_queue_currency_check') then
    alter table public.flash_queue add constraint tq_flash_queue_currency_check
      check (currency in ('BRL','USD','JPY','EUR','GBP'));
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.flash_queue'::regclass
                   and conname = 'tq_flash_queue_status_check') then
    alter table public.flash_queue add constraint tq_flash_queue_status_check
      check (status in ('waiting','matched','cancelled','done'));
  end if;
end $$;

-- Upsert da fila usa on_conflict=player_key.
create unique index if not exists flash_queue_player_key_uidx
  on public.flash_queue (player_key);
-- Polling da fila: moeda + status, mais antigo primeiro.
create index if not exists flash_queue_waiting_idx
  on public.flash_queue (status, currency, created_at);
create index if not exists flash_queue_poll_idx
  on public.flash_queue (currency, status, created_at);
create index if not exists flash_queue_expires_idx
  on public.flash_queue (expires_at);

alter table public.flash_queue enable row level security;
alter table public.flash_matches enable row level security;

-- Fila: leitura pública (é assim que o polling acha adversário; não há
-- dado sensível — nome de exibição e chave aleatória da tentativa).
drop policy if exists "flash queue read" on public.flash_queue;
create policy "flash queue read" on public.flash_queue for select using (true);

-- Entrar na fila: qualquer um (anônimo ou logado), sempre como
-- 'waiting' e sem match_id; logado só pode ligar a própria conta.
-- expires_at/created_at perto de agora: sem isso daria para plantar
-- linha 'waiting' eterna ou com created_at antigo para furar a fila
-- (quem pareia é o mais novo, com o mais antigo). O front manda
-- expires_at = agora+90s do relógio dele; ±15min cobre relógio torto.
drop policy if exists "flash queue insert" on public.flash_queue;
create policy "flash queue insert" on public.flash_queue for insert
  with check (
    status = 'waiting' and match_id is null
    and char_length(player_key) between 4 and 128
    and char_length(player_name) between 1 and 24
    and currency in ('BRL','USD','JPY','EUR','GBP')
    and (user_id is null or user_id = auth.uid())
    and created_at between (now() - interval '10 minutes')
                       and (now() + interval '10 minutes')
    and expires_at between (now() - interval '15 minutes')
                       and (now() + interval '15 minutes')
  );

-- Update público enquanto não terminou: parear (marcar a linha do outro
-- e a própria como 'matched' + match_id), renovar a própria espera
-- (upsert waiting->waiting com expires_at novo), cancelar a busca.
-- Sem exigir user_id = auth.uid() de propósito: quem pareia atualiza a
-- linha DO PARCEIRO, que pode estar logado com outra conta. O que pode
-- mudar em cada transição é limitado pelo trigger tq_guard_flash_queue.
drop policy if exists "flash queue update" on public.flash_queue;
create policy "flash queue update" on public.flash_queue for update
  using (status in ('waiting','matched'))
  with check (
    status in ('waiting','matched','cancelled','done')
    and char_length(player_key) between 4 and 128
    and char_length(player_name) between 1 and 24
    and currency in ('BRL','USD','JPY','EUR','GBP')
    and (status <> 'matched' or match_id is not null)
    and expires_at <= (now() + interval '15 minutes')
  );

-- Partida: leitura pública (os dois lados leem por polling).
drop policy if exists "flash matches read" on public.flash_matches;
create policy "flash matches read" on public.flash_matches for select using (true);

-- Criar partida: só quem pareia, já 'playing', sem chutes e sem
-- vencedor. player_a é quem pareia: se ligar conta, tem de ser a dele.
-- player_b_user vem da linha da fila do parceiro (não dá para exigir
-- auth.uid() dos dois lados — confiança no cliente, como o resto).
drop policy if exists "flash matches insert" on public.flash_matches;
create policy "flash matches insert" on public.flash_matches for insert
  with check (
    status = 'playing' and winner_key is null
    and guess_a_cents is null and guess_b_cents is null
    and price_cents > 0
    and player_a_key <> player_b_key
    and char_length(player_a_key) between 4 and 128
    and char_length(player_b_key) between 4 and 128
    and char_length(product_slug) between 1 and 200
    and char_length(player_a_name) between 1 and 24
    and char_length(player_b_name) between 1 and 24
    and currency in ('BRL','USD','JPY','EUR','GBP')
    and (player_a_user is null or player_a_user = auth.uid())
    and created_at between (now() - interval '10 minutes')
                       and (now() + interval '10 minutes')
  );

-- Update público enquanto 'playing': gravar o próprio chute e fechar a
-- partida ('done' + winner_key, ou 'done' sem vencedor na órfã/W.O.
-- empatado). Depois de 'done', trava.
drop policy if exists "flash matches update" on public.flash_matches;
create policy "flash matches update" on public.flash_matches for update
  using (status = 'playing')
  with check (
    status in ('playing','done')
    and price_cents > 0
    and (guess_a_cents is null or guess_a_cents > 0)
    and (guess_b_cents is null or guess_b_cents > 0)
    and (winner_key is null or winner_key in (player_a_key, player_b_key))
    and char_length(product_slug) between 1 and 200
    and char_length(player_a_name) between 1 and 24
    and char_length(player_b_name) between 1 and 24
    and currency in ('BRL','USD','JPY','EUR','GBP')
  );

-- Travas de transição (RLS não compara OLD/NEW):
-- fila — player_key/created_at imutáveis; 'cancelled'/'done' não volta;
-- 'matched' não volta para 'waiting' (renovar espera de quem já foi
-- pareado não desfaz o pareamento); match_id uma vez gravado não troca;
-- fora da renovação waiting->waiting, nome/moeda/conta/expires não
-- mudam (parear/cancelar só mexe em status e match_id).
create or replace function public.tq_guard_flash_queue()
returns trigger language plpgsql as $$
begin
  if new.player_key is distinct from old.player_key
     or new.created_at is distinct from old.created_at then
    raise exception 'fila relampago: player_key e created_at sao imutaveis';
  end if;
  if old.status in ('cancelled','done') and new.status <> old.status then
    raise exception 'fila relampago: linha encerrada nao reabre';
  end if;
  if old.status = 'matched' and new.status = 'waiting' then
    raise exception 'fila relampago: pareado nao volta para a fila';
  end if;
  if old.match_id is not null and new.match_id is distinct from old.match_id then
    raise exception 'fila relampago: match_id ja gravado';
  end if;
  if not (old.status = 'waiting' and new.status = 'waiting') then
    if new.player_name is distinct from old.player_name
       or new.currency is distinct from old.currency
       or new.user_id is distinct from old.user_id
       or new.expires_at is distinct from old.expires_at then
      raise exception 'fila relampago: parear/cancelar so muda status e match_id';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists flash_queue_guard on public.flash_queue;
create trigger flash_queue_guard
  before update on public.flash_queue
  for each row execute function public.tq_guard_flash_queue();

-- partida — identidade/produto/preço imutáveis, chute grava uma vez só
-- (reenviar o mesmo valor, como o front faz se a rede caiu, pode),
-- vencedor só ao fechar, 'done' não reabre.
create or replace function public.tq_guard_flash_matches()
returns trigger language plpgsql as $$
begin
  if new.id is distinct from old.id
     or new.currency is distinct from old.currency
     or new.product_slug is distinct from old.product_slug
     or new.price_cents is distinct from old.price_cents
     or new.player_a_key is distinct from old.player_a_key
     or new.player_b_key is distinct from old.player_b_key
     or new.player_a_name is distinct from old.player_a_name
     or new.player_b_name is distinct from old.player_b_name
     or new.player_a_user is distinct from old.player_a_user
     or new.player_b_user is distinct from old.player_b_user
     or new.created_at is distinct from old.created_at then
    raise exception 'partida relampago: produto, preco e jogadores sao imutaveis';
  end if;
  if old.status = 'done' and new.status <> 'done' then
    raise exception 'partida relampago: encerrada nao reabre';
  end if;
  if old.guess_a_cents is not null
     and new.guess_a_cents is distinct from old.guess_a_cents then
    raise exception 'partida relampago: chute A ja gravado';
  end if;
  if old.guess_b_cents is not null
     and new.guess_b_cents is distinct from old.guess_b_cents then
    raise exception 'partida relampago: chute B ja gravado';
  end if;
  if new.status = 'playing' and new.winner_key is not null then
    raise exception 'partida relampago: vencedor so ao fechar';
  end if;
  return new;
end $$;

drop trigger if exists flash_matches_guard on public.flash_matches;
create trigger flash_matches_guard
  before update on public.flash_matches
  for each row execute function public.tq_guard_flash_matches();

revoke all on table public.flash_queue from public, anon, authenticated;
revoke all on table public.flash_matches from public, anon, authenticated;
grant select, insert, update on public.flash_queue to anon, authenticated;
grant select, insert, update on public.flash_matches to anon, authenticated;
grant select, insert, update, delete on public.flash_queue to service_role;
grant select, insert, update, delete on public.flash_matches to service_role;

notify pgrst, 'reload schema';
