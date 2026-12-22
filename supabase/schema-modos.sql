-- Tá Quanto? — modos novos: Desafio da Semana, estatísticas/conquistas
-- e Duelo Relâmpago (migração aditiva)
--
-- ORDEM DE EXECUÇÃO (SQL Editor do Supabase, plano gratuito):
--   1. supabase/schema.sql          (products, daily_results, duels)
--   2. supabase/schema-auth.sql     (profiles, daily_results.user_id,
--                                    ranking_daily, ranking_geral)
--      + supabase/schema-duelo-fix.sql, se ainda não rodou
--   3. ESTE arquivo (schema-modos.sql)
--
-- Idempotente: pode rodar de novo sem quebrar e sem apagar dados.
-- Não altera nenhuma tabela existente; só cria tabelas/views/policies novas.
-- A lógica pura que acompanha (tema/produtos da semana, níveis, conquistas,
-- decisão de pareamento) fica em js/modos-core.js.
--
-- Visitante sem login continua jogando: leitura pública em tudo, escrita
-- anônima onde o modo permite (semana e relâmpago); logado salva por conta
-- (semana e estatísticas). Como o resto do jogo, é confiança no cliente:
-- não há servidor validando chute/pontuação — jogo casual, sem prêmio.

-- gen_random_uuid() já é nativo do Postgres 13+, mas habilitar o pgcrypto
-- garante a função em qualquer projeto.
create extension if not exists pgcrypto;

-- =====================================================================
-- a) DESAFIO DA SEMANA — public.weekly_results + view ranking_weekly
-- =====================================================================
-- Uma rodada por semana/moeda: 10 produtos do tema da semana
-- (js/modos-core.js: weekTheme/weeklyProducts), até 10.000 pontos.
-- week_key é a semana ISO ('2026-W52', segunda a domingo), theme é a
-- categoria-tema daquela semana/moeda, guardada para o ranking mostrar
-- qual foi o tema mesmo depois que a semana vira.

create table if not exists public.weekly_results (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  player_name text not null default 'Jogador anônimo'
    check (char_length(player_name) between 1 and 24),
  currency text not null check (currency in ('BRL','USD','JPY','EUR','GBP')),
  week_key text not null
    check (week_key ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$'),
  theme text check (theme is null or char_length(theme) between 1 and 40),
  score int not null check (score between 0 and 10000),
  created_at timestamptz not null default now()
);

-- Uma linha por conta/moeda/semana (anônimo, sem user_id, pode registrar
-- mais de uma — igual ao daily_results). O índice parcial é a regra; o
-- índice comum logo abaixo existe porque o upsert do PostgREST
-- (.upsert(..., { onConflict: 'user_id,currency,week_key' })) não infere
-- índice parcial. Como NULLs não colidem entre si no Postgres, o índice
-- comum tem o mesmo efeito prático e faz o upsert do front funcionar.
create unique index if not exists weekly_results_user_week_idx
  on public.weekly_results (user_id, currency, week_key)
  where user_id is not null;
create unique index if not exists weekly_results_user_week_upsert_idx
  on public.weekly_results (user_id, currency, week_key);

create index if not exists weekly_results_rank_idx
  on public.weekly_results (currency, week_key, score desc);

alter table public.weekly_results enable row level security;

-- Ranking da semana: qualquer visitante lê.
drop policy if exists "weekly read" on public.weekly_results;
create policy "weekly read" on public.weekly_results for select using (true);

-- Insert: anônimo sem user_id, ou logado só com o próprio user_id.
drop policy if exists "weekly insert" on public.weekly_results;
create policy "weekly insert" on public.weekly_results for insert
  with check (
    char_length(player_name) <= 24 and score between 0 and 10000
    and (user_id is null or user_id = auth.uid())
  );

-- Update só da própria linha (necessário para o upsert da rodada da semana:
-- rejogar/melhorar a pontuação atualiza a mesma linha, não cria outra).
drop policy if exists "weekly update own" on public.weekly_results;
create policy "weekly update own" on public.weekly_results for update
  using (user_id is not null and user_id = auth.uid())
  with check (user_id = auth.uid() and score between 0 and 10000);

-- Ranking da semana: nome/avatar sempre do profiles (renomeou, mudou aqui),
-- mesmo padrão da ranking_daily. O front filtra currency + week_key e
-- ordena por score desc.
create or replace view public.ranking_weekly as
select w.user_id,
       coalesce(p.display_name, w.player_name) as display_name,
       p.avatar_url,
       w.currency, w.week_key, w.theme, w.score, w.created_at
from public.weekly_results w
left join public.profiles p on p.id = w.user_id;

grant select on public.ranking_weekly to anon, authenticated;
grant select, insert on public.weekly_results to anon, authenticated;
grant update on public.weekly_results to authenticated;

-- =====================================================================
-- b) ESTATÍSTICAS / CONQUISTAS — public.player_stats
-- =====================================================================
-- Uma linha por conta, com os contadores agregados que alimentam níveis e
-- conquistas (js/modos-core.js: LEVELS/ACHIEVEMENTS). Escolhida a tabela
-- agregada simples em vez de uma player_events (um evento por chute):
-- as conquistas são só limiares sobre totais, então evento a evento só
-- gastaria escrita/espaço do plano gratuito sem mudar o resultado — e
-- continuaria sendo o cliente quem grava. O front lê a linha, incrementa
-- em memória e faz upsert (onConflict: 'user_id'). Confiança no cliente,
-- assumida: é jogo casual, sem prêmio; quem trapacear só infla o próprio
-- perfil. Sem delete: estatística não se apaga pelo front.
--
-- O que o front incrementa, por modo:
--   rodada diária/semana/livre: total_guesses (+1 por produto),
--     close_guesses (+1 por "quentíssimo"/"cravou"), daily_rounds (+1 por
--     rodada diária concluída), total_points (+ pontos da rodada),
--     best_streak = maior sequência de dias (front calcula dos dias
--     jogados e grava o máximo).
--   DUELO NORMAL (por código, tabela duels): ao terminar, os DOIS lados
--     registram duel_played +1 e o vencedor registra duel_wins +1.
--     duel_wins/duel_played contam os duelos normais — é daí que saem as
--     conquistas "venceu 1/10 duelos". Sem isso, duelo normal não contaria
--     para conquista nenhuma.
--   duelo relâmpago: flash_played +1 para os dois, flash_wins +1 para o
--     vencedor (NÃO entra em duel_wins, para não misturar as conquistas).
--   campeão da semana: ao abrir o jogo numa semana nova, o front confere
--     se a conta terminou em 1º na ranking_weekly da semana anterior e,
--     se sim, faz weekly_wins +1 gravando last_weekly_win_claim com o
--     week_key premiado — só incrementa se o claim for diferente, para
--     não contar a mesma semana duas vezes em aparelhos diferentes.
-- total_points/daily_rounds ficam aqui (e não só somados do daily_results)
-- para nível/conquista contarem também semana, duelo e relâmpago, e para
-- o perfil carregar com uma leitura só.

create table if not exists public.player_stats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  total_guesses int not null default 0 check (total_guesses >= 0),
  close_guesses int not null default 0 check (close_guesses >= 0),
  daily_rounds int not null default 0 check (daily_rounds >= 0),
  total_points int not null default 0 check (total_points >= 0),
  duel_wins int not null default 0 check (duel_wins >= 0),
  duel_played int not null default 0 check (duel_played >= 0),
  flash_wins int not null default 0 check (flash_wins >= 0),
  flash_played int not null default 0 check (flash_played >= 0),
  best_streak int not null default 0 check (best_streak >= 0),
  weekly_wins int not null default 0 check (weekly_wins >= 0),
  last_weekly_win_claim text
    check (last_weekly_win_claim is null
           or last_weekly_win_claim ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$'),
  updated_at timestamptz not null default now(),
  check (close_guesses <= total_guesses),
  check (duel_wins <= duel_played),
  check (flash_wins <= flash_played)
);

alter table public.player_stats enable row level security;

-- Estatística é pública (perfil/ranking mostram nível e conquistas);
-- insert/update só do próprio dono. Anônimo não tem linha aqui.
drop policy if exists "stats read" on public.player_stats;
create policy "stats read" on public.player_stats for select using (true);
drop policy if exists "stats insert own" on public.player_stats;
create policy "stats insert own" on public.player_stats for insert
  with check (auth.uid() = user_id);
drop policy if exists "stats update own" on public.player_stats;
create policy "stats update own" on public.player_stats for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- updated_at sempre fresco no upsert, sem o front precisar lembrar.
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

grant select on public.player_stats to anon, authenticated;
grant insert, update on public.player_stats to authenticated;

-- =====================================================================
-- c) DUELO RELÂMPAGO — public.flash_queue + public.flash_matches
-- =====================================================================
-- Matchmaking com pessoa real, sem bot: quem quer jogar entra na fila
-- (flash_queue, status 'waiting', expires_at curto) e faz polling; quem
-- chegou depois pareia com o waiting mais antigo da mesma moeda
-- (decisão pura em js/modos-core.js: nextMatchAction), cria a partida
-- (flash_matches) com UM produto e marca as duas linhas da fila como
-- 'matched' com o match_id. O outro jogador detecta pelo polling da
-- própria linha, lê a partida e os dois chutam; quem chutou mais perto
-- vence (flashWinner). Sem ninguém na fila, a linha expira e o front
-- avisa que não achou adversário — nunca inventa um bot.
--
-- player_key é um identificador aleatório gerado pelo front (ex.:
-- crypto.randomUUID()) — único por sessão/tentativa. Gere um NOVO a cada
-- busca: linha 'done'/'cancelled' não volta para 'waiting' (a policy de
-- update trava), então reaproveitar a chave travaria a próxima busca.
-- user_id é opcional (anônimo joga relâmpago; logado liga à conta para
-- registrar flash_wins/flash_played em player_stats).
--
-- product_slug e price_cents vêm do catálogo do cliente que pareia: o
-- outro lado acha o produto pelo slug no catálogo dele para exibir, e o
-- price_cents gravado é o preço oficial da partida. Confiança no cliente
-- que pareia (poderia gravar preço errado): aceito no jogo casual; a
-- partida fica registrada e auditável depois.
--
-- CORRIDA DE PAREAMENTO (o limite deste desenho sem servidor): dois
-- jogadores podem enxergar o mesmo waiting no mesmo polling e tentar
-- parear com ele. O front resolve com update condicional — só pareia quem
-- conseguir atualizar a linha do parceiro com status ainda 'waiting':
--   update flash_queue set status='matched', match_id=<novo>
--   where player_key=<parceiro> and status='waiting'  -- conferir 1 linha
-- Quem atualizar 0 linhas perdeu a corrida: marca a partida que criou
-- como 'done' (órfã, ninguém joga) e volta a esperar na fila, sem tocar
-- na própria linha. O desenho ainda ajuda: só quem chegou depois inicia
-- o pareamento (o mais antigo espera), então a corrida normal é rara.
-- Resíduo aceito: se o pareador sumir no meio (fechou a aba entre criar a
-- partida e marcar a fila), sobra partida 'playing' órfã e/ou parceiro
-- 'matched' esperando — o front trata por timeout (flashExpired, 60s):
-- partida sem os dois chutes nesse prazo é encerrada por quem estiver
-- nela (quem chutou vence; ninguém chutou, empate) e a fila expira pelo
-- expires_at. Linhas velhas ficam na tabela (sem delete público); o
-- volume é pequeno e a limpeza, se um dia precisar, é manual/service_role.
--
-- Chutes: cada lado grava só o próprio guess, com update condicional
-- (where id=<partida> and guess_a_cents is null) para não sobrescrever.
-- Quem vir os dois chutes (ou o timeout) fecha: status='done' e
-- winner_key = player_key do vencedor; done com winner_key null = empate
-- (distância igual ou ninguém chutou). Os dois lados calculam o mesmo
-- vencedor com flashWinner, então fechar duas vezes dá no mesmo.

create table if not exists public.flash_matches (
  id uuid primary key default gen_random_uuid(),
  currency text not null check (currency in ('BRL','USD','JPY','EUR','GBP')),
  product_slug text not null check (char_length(product_slug) between 1 and 200),
  player_a_key text not null check (char_length(player_a_key) between 4 and 128),
  player_b_key text not null check (char_length(player_b_key) between 4 and 128),
  player_a_name text not null default 'Jogador anônimo'
    check (char_length(player_a_name) between 1 and 24),
  player_b_name text not null default 'Jogador anônimo'
    check (char_length(player_b_name) between 1 and 24),
  player_a_user uuid references auth.users(id) on delete set null,
  player_b_user uuid references auth.users(id) on delete set null,
  guess_a_cents bigint check (guess_a_cents is null or guess_a_cents > 0),
  guess_b_cents bigint check (guess_b_cents is null or guess_b_cents > 0),
  price_cents bigint not null check (price_cents > 0),
  status text not null default 'playing' check (status in ('playing','done')),
  winner_key text check (winner_key is null
                         or winner_key in (player_a_key, player_b_key)),
  created_at timestamptz not null default now(),
  check (player_a_key <> player_b_key)
);

create table if not exists public.flash_queue (
  id uuid primary key default gen_random_uuid(),
  player_key text not null unique check (char_length(player_key) between 4 and 128),
  user_id uuid references auth.users(id) on delete set null,
  player_name text not null default 'Jogador anônimo'
    check (char_length(player_name) between 1 and 24),
  currency text not null check (currency in ('BRL','USD','JPY','EUR','GBP')),
  status text not null default 'waiting'
    check (status in ('waiting','matched','cancelled','done')),
  match_id uuid references public.flash_matches(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '60 seconds')
);

-- Polling da fila: waiting da moeda, mais antigo primeiro.
create index if not exists flash_queue_waiting_idx
  on public.flash_queue (status, currency, created_at);
create index if not exists flash_queue_expires_idx
  on public.flash_queue (expires_at);
create index if not exists flash_matches_created_idx
  on public.flash_matches (status, created_at desc);

alter table public.flash_queue enable row level security;
alter table public.flash_matches enable row level security;

-- Fila: leitura pública (é assim que o polling acha adversário; não há
-- dado sensível — nome de exibição e chave aleatória da tentativa).
drop policy if exists "flash queue read" on public.flash_queue;
create policy "flash queue read" on public.flash_queue for select using (true);

-- Entrar na fila: qualquer um (anônimo ou logado), sempre como 'waiting'
-- e sem match_id; logado só pode ligar a própria conta.
drop policy if exists "flash queue insert" on public.flash_queue;
create policy "flash queue insert" on public.flash_queue for insert
  with check (
    status = 'waiting' and match_id is null
    and char_length(player_key) between 4 and 128
    and char_length(player_name) <= 24
    and (user_id is null or user_id = auth.uid())
  );

-- Update público enquanto não terminou: parear (marcar a linha do outro e
-- a própria como 'matched' + match_id), cancelar a própria busca e fechar
-- como 'done'. 'done'/'cancelled' trava — busca nova usa player_key novo.
-- O update condicional (status='waiting' no WHERE do front) é o que impede
-- roubar um pareamento já feito; ver "CORRIDA DE PAREAMENTO" acima.
-- Sem exigir user_id = auth.uid() aqui de propósito: quem pareia atualiza
-- a linha DO PARCEIRO, que pode estar logado com outra conta.
drop policy if exists "flash queue update" on public.flash_queue;
create policy "flash queue update" on public.flash_queue for update
  using (status in ('waiting','matched'))
  with check (
    status in ('waiting','matched','cancelled','done')
    and char_length(player_name) <= 24
    and (status <> 'matched' or match_id is not null)
  );

-- Partida: leitura pública (os dois lados leem por polling).
drop policy if exists "flash matches read" on public.flash_matches;
create policy "flash matches read" on public.flash_matches for select using (true);

-- Criar partida: só quem pareia, já 'playing', sem chutes e sem vencedor.
-- Contas ligadas, se houver, têm de ser a do próprio pareador ou nenhuma
-- (o user_id do parceiro vem da linha da fila dele; por isso aqui não dá
-- para exigir auth.uid() nos dois lados — confiança no cliente, como o
-- resto do relâmpago).
drop policy if exists "flash matches insert" on public.flash_matches;
create policy "flash matches insert" on public.flash_matches for insert
  with check (
    status = 'playing' and winner_key is null
    and guess_a_cents is null and guess_b_cents is null
    and price_cents > 0
    and player_a_key <> player_b_key
    and char_length(product_slug) between 1 and 200
    and char_length(player_a_name) <= 24
    and char_length(player_b_name) <= 24
  );

-- Update público enquanto 'playing': gravar o próprio chute e fechar a
-- partida ('done' + winner_key). Depois de 'done', trava.
drop policy if exists "flash matches update" on public.flash_matches;
create policy "flash matches update" on public.flash_matches for update
  using (status = 'playing')
  with check (
    status in ('playing','done')
    and price_cents > 0
    and (guess_a_cents is null or guess_a_cents > 0)
    and (guess_b_cents is null or guess_b_cents > 0)
    and (winner_key is null or winner_key in (player_a_key, player_b_key))
    and char_length(player_a_name) <= 24
    and char_length(player_b_name) <= 24
  );

grant select, insert, update on public.flash_queue to anon, authenticated;
grant select, insert, update on public.flash_matches to anon, authenticated;
