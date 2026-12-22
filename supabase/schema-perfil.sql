-- Tá Quanto? — ícones de perfil (bichinhos estilo gamerpic)
--
-- ORDEM DE EXECUÇÃO: depois de schema.sql + schema-auth.sql +
-- schema-duelo-fix.sql + schema-modos.sql, rodar ESTE arquivo uma vez
-- no SQL Editor do Supabase. Idempotente: rodar de novo não quebra nem
-- apaga dados. O front tolera a ausência das colunas (ícone fica só no
-- aparelho), então o deploy pode ir antes deste SQL — mas o ícone só
-- salva na conta e aparece no ranking dos outros depois dele.
--
-- profiles.avatar_icon: id do ícone da grade (js/modos-core.js
-- PROFILE_ICONS + SPECIAL_PROFILE_ICONS desbloqueáveis) ou 'google'
-- (pessoa prefere a foto do Google) ou null (sem escolha: foto do
-- Google, senão inicial do nome). Ícone especial desbloqueia derivado
-- das estatísticas — nenhuma tabela de desbloqueio.
-- profiles.is_owner: só a conta do criador/desenvolvedor (marcada
-- manualmente, ver bloco comentado no fim). É o que libera o ícone
-- exclusivo 'criador' ("Founder"); trigger abaixo impede
-- qualquer outra conta de gravar esse ícone ou de se marcar dona.
-- duels/flash_*: ícone de cada lado da partida, pra mostrar no duelo e
-- no relâmpago mesmo para visitante sem conta.

-- =====================================================================
-- profiles.avatar_icon
-- =====================================================================

alter table public.profiles add column if not exists avatar_icon text;

-- Check recriado sempre (drop + add): rodar de novo com ids novos na
-- grade atualiza a lista, sem apagar dado nenhum.
alter table public.profiles
  drop constraint if exists tq_profiles_avatar_icon_check;
alter table public.profiles add constraint tq_profiles_avatar_icon_check
  check (avatar_icon is null or avatar_icon in (
    -- grade atual: 29 coleção simples + 10 especiais; ids removidos/legados
    -- (axolote, polvo, tubarão, preguiça, corvo etc.) continuam aceitos
    -- pra escolha já salva não quebrar — o front mapeia pro mais próximo
    'google', 'dc-pinguim-moeda', 'dc-raposa-confiante', 'dc-coelho-curioso', 'dc-raposa-dormindo', 'dc-panda-dinheiro', 'dc-dino-moeda', 'dc-fantasma-curioso', 'dc-capivara-coroa', 'dc-guaxinim-moedas', 'dc-sapo-desconfiado', 'dc-hamster-moeda', 'dc-axolote', 'dc-coruja-misteriosa', 'dc-gato-preto', 'dc-polvo-moedas', 'dc-porquinho-cofrinho', 'dc-dragao-tesouro', 'dc-tubarao-travesso', 'dc-ursinho-sonolento', 'dc-preguica-moedas', 'dc-morcego', 'dc-corvo-moeda', 'dc-coelho-orelha-caida', 'dc-monstrinho', 'dc-raposa-sombria', 'dc-garoto', 'dc-garota', 'dc-termometro-fofo', 'dc-calculadora-sonolenta', 'dc-calendario-foguinho', 'dc-fantasma-pergunta', 'dc-coroa-torta', 'dc-etiqueta-preco', 'dc-chave-dourada', 'gato-preto', 'gato', 'ninja', 'astronauta', 'garoto', 'coelho', 'pinguim-moeda', 'dino-moeda', 'corgi', 'cachorro', 'gato-laranja', 'gato-interrogacao', 'pato-oculos', 'coelho-fofo', 'gato-etiqueta', 'coelho-sacola', 'raposa-calculadora', 'pinguim-carrinho', 'urso-cofrinho', 'demonio-moeda', 'caveira-laco', 'shiba-feliz', 'guaxinim-nota', 'pato-sacola', 'sacola-compras', 'calculadora', 'moeda-pergunta', 'etiqueta-ouro', 'cerebro-ouro', 'trofeu-campeao', 'cabra-lendaria', 'vulcao', 'sol-30-dias', 'medalha-semana', 'centenario', 'diamante-50k', 'tempestade', 'termometro', 'trofeu-preco', 'raio-duelo', 'foguinho-coroa', 'alvo-cifrao', 'estrela-premiada', 'criador', 'raro-panda', 'raro-dino', 'raro-fantasma', 'epico-pinguim', 'epico-garoto', 'epico-garota', 'lendario-raposa', 'coruja', 'robo', 'alien', 'polvo', 'leao', 'tigre', 'urso', 'koala', 'macaco', 'porco', 'unicornio', 'dragao', 'tartaruga', 'abelha', 'cavalo', 'peixe', 'borboleta', 'flamingo', 'estrela', 'raio', 'foguete', 'controle', 'coroa', 'diamante', 'fogo', 'fantasma', 'pirata', 'etiqueta-pergunta', 'cofrinho', 'carrinho-mercado', 'codigo-barras', 'lupa-preco', 'nota-asas', 'cofre', 'balanca-preco', 'cartao', 'diamante-pix', 'cerebro-moeda', 'olho-preco', 'bau-tesouro', 'caixa-registradora', 'chave-preco', 'carteira', 'foguete-preco', 'astronauta-etiqueta', 'capivara-coroa', 'pinguim', 'sapo', 'raposa', 'panda', 'demonio', 'tubarao', 'dinossauro', 'pinguim-bravo', 'cogumelo', 'lobo-lua', 'caveira', 'raposa-fofa', 'vaca', 'guaxinim', 'foca-laranja', 'pinguim-bone', 'gato-chamas', 'panda-dormindo', 'panda-moeda', 'sapo-coroa-moeda', 'fantasma-pergunta', 'coruja-lupa', 'lobo-dark', 'ourico-carteira', 'dino-termometro', 'luva-ouro', 'disco-mil', 'alvo-perfeito', 'primeiro-duelo'
  ));

-- =====================================================================
-- Founder: profiles.is_owner + trava no banco
-- =====================================================================

alter table public.profiles
  add column if not exists is_owner boolean not null default false;

-- Quem pode mexer em is_owner: só service_role / SQL Editor (postgres).
-- Jogador logado (authenticated) e visitante (anon) têm o valor
-- preservado à força — não dá pra se marcar dono pela API.
-- E avatar_icon = 'criador' só grava com is_owner = true.
create or replace function public.tq_guard_owner_icon()
returns trigger language plpgsql as $$
begin
  if coalesce(auth.role(), '') not in ('service_role')
     and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    if tg_op = 'INSERT' then
      new.is_owner := false;
    elsif new.is_owner is distinct from old.is_owner then
      new.is_owner := old.is_owner;
    end if;
  end if;
  if new.avatar_icon = 'criador' and not coalesce(new.is_owner, false) then
    raise exception 'icone exclusivo do criador (Founder)';
  end if;
  return new;
end $$;

drop trigger if exists tq_profiles_guard_owner on public.profiles;
create trigger tq_profiles_guard_owner
  before insert or update on public.profiles
  for each row execute function public.tq_guard_owner_icon();

-- ---------------------------------------------------------------------
-- MARCAÇÃO DO DONO — rodar UMA vez, manualmente, no SQL Editor,
-- trocando pelo e-mail da conta Google que o Shi usa pra jogar:
--
-- update public.profiles p
-- set is_owner = true
-- from auth.users u
-- where u.id = p.id and u.email = 'EMAIL_DO_SHI_AQUI';
--
-- (Conferir depois: select display_name, is_owner from public.profiles
--  where is_owner;  — tem que voltar só a conta dele.)
-- ---------------------------------------------------------------------

-- =====================================================================
-- Ícone nos lados do duelo / relâmpago (só se as tabelas já existem)
-- =====================================================================

do $$
begin
  if to_regclass('public.duels') is not null then
    alter table public.duels add column if not exists creator_icon text;
    alter table public.duels add column if not exists guest_icon text;
  end if;
  if to_regclass('public.flash_queue') is not null then
    alter table public.flash_queue add column if not exists player_icon text;
  end if;
  if to_regclass('public.flash_matches') is not null then
    alter table public.flash_matches add column if not exists player_a_icon text;
    alter table public.flash_matches add column if not exists player_b_icon text;
  end if;
end $$;

-- =====================================================================
-- Ranking do dia sem duplicata de visitante (22/12/2026): o envio de
-- quem não tem conta era um insert por clique em "Ver resultado" —
-- a mesma pessoa entrava várias vezes com o mesmo nome+pontos.
-- Limpeza: apaga as cópias exatas de visitante (mesmo nome, moeda,
-- dia e pontos), mantendo a linha mais antiga de cada grupo.
-- Trava: índice único parcial impede gravar a cópia de novo
-- (conta logada não é afetada: o índice só vale pra user_id null,
-- e o saveDaily da conta já é upsert por dia/moeda).
-- =====================================================================
delete from public.daily_results a
using public.daily_results b
where a.user_id is null and b.user_id is null
  and a.player_name = b.player_name
  and a.currency = b.currency
  and a.play_date = b.play_date
  and a.score = b.score
  and a.id > b.id;

create unique index if not exists daily_results_guest_once_idx
  on public.daily_results (player_name, currency, play_date, score)
  where user_id is null;

-- =====================================================================
-- Views de ranking expondo avatar_icon (drop + create, nunca replace:
-- inserir coluna no meio de view existente com replace falha).
-- Definições idênticas às de schema-auth.sql/schema-modos.sql + a
-- coluna nova logo depois de avatar_url.
-- =====================================================================

drop view if exists public.ranking_daily;
create view public.ranking_daily as
-- Contas: uma linha por conta/moeda/dia (o upsert do saveDaily garante).
select d.user_id,
       coalesce(p.display_name, d.player_name) as display_name,
       p.avatar_url,
       p.avatar_icon,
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
-- Visitante: sem conta, cada envio é um insert novo; envios repetidos
-- com o mesmo nome+pontos no mesmo dia/moeda são a mesma pessoa
-- (clique repetido, recarregar na tela de resultado) — o mural mostra
-- UMA linha por nome+pontos (distinct), não uma por envio.
select null, g.player_name, null, null, null,
       g.currency, g.play_date, g.score
from (
  select distinct player_name, currency, play_date, score
  from public.daily_results
  where user_id is null
) g;

drop view if exists public.ranking_geral;
create view public.ranking_geral as
select d.user_id,
       coalesce(p.display_name, max(d.player_name)) as display_name,
       p.avatar_url,
       p.avatar_icon,
       public.tq_title_for_points(sum(d.score)::int) as title,
       d.currency,
       sum(d.score)::int as score
from public.daily_results d
left join public.profiles p on p.id = d.user_id
where d.user_id is not null
group by d.user_id, p.display_name, p.avatar_url, p.avatar_icon, d.currency;

revoke all on table public.ranking_daily from public, anon, authenticated;
revoke all on table public.ranking_geral from public, anon, authenticated;
grant select on public.ranking_daily to anon, authenticated;
grant select on public.ranking_geral to anon, authenticated;
grant select on public.ranking_daily to service_role;
grant select on public.ranking_geral to service_role;

-- ranking_weekly só existe depois do schema-modos.sql; recria com a
-- coluna nova apenas se a tabela da semana já estiver lá.
do $$
begin
  if to_regclass('public.weekly_results') is not null then
    execute 'drop view if exists public.ranking_weekly';
    execute $view$
      create view public.ranking_weekly as
      select w.user_id,
             coalesce(p.display_name, w.player_name) as display_name,
             p.avatar_url,
             p.avatar_icon,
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
      ) g on g.user_id = w.user_id and g.currency = w.currency
    $view$;
    execute 'revoke all on table public.ranking_weekly from public, anon, authenticated';
    execute 'grant select on public.ranking_weekly to anon, authenticated';
    execute 'grant select on public.ranking_weekly to service_role';
  end if;
end $$;

-- =====================================================================
-- Nickname ÚNICO (conta logada): ninguém com o mesmo nick, nem com
-- caixa diferente ("Shi" = "shi" = " SHI "). Convidado/duelo com nome
-- livre não entra aqui — a trava é só em profiles.display_name.
-- =====================================================================

-- Índice único na forma normalizada (minúsculas, espaços colapsados —
-- mesma normalização de nickKey() em js/modos-core.js).
-- CUIDADO com duplicados que já existam: se houver, o índice NÃO é
-- criado (o script não quebra nem apaga nada) e um NOTICE lista os
-- nicks repetidos pra resolver na mão; rodar de novo depois de
-- resolver cria o índice. Enquanto isso, o front já barra nick novo
-- repetido na checagem de disponibilidade (js/auth.js).
do $$
declare
  dupes text;
begin
  select string_agg(
           format('%s (%s contas)', norm, n), ', ' order by norm)
    into dupes
  from (
    select regexp_replace(lower(btrim(display_name)), '\s+', ' ', 'g') as norm,
           count(*) as n
    from public.profiles
    group by 1
    having count(*) > 1
  ) d;
  if dupes is null then
    create unique index if not exists tq_profiles_display_name_uidx
      on public.profiles
      (regexp_replace(lower(btrim(display_name)), '\s+', ' ', 'g'));
    raise notice 'Nick único ativo: índice tq_profiles_display_name_uidx criado (ou já existia).';
  else
    raise notice 'ATENÇÃO: nicks duplicados já existem (%) — índice único NÃO criado. Renomeie as contas repetidas e rode este arquivo de novo.', dupes;
  end if;
end $$;

-- Conferência manual dos duplicados (se o NOTICE acima acusar):
-- select regexp_replace(lower(btrim(display_name)), '\s+', ' ', 'g') as nick,
--        count(*) as contas, array_agg(display_name) as como_esta_escrito
-- from public.profiles group by 1 having count(*) > 1;

-- Conta nova com nome do Google igual ao nick de outra conta NÃO pode
-- quebrar o cadastro: o trigger tenta o nome, depois variações
-- (Nome2, Nome3, ... Nome21) até achar um livre.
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

-- =====================================================================
-- Troca de nick: 1x a cada 30 dias, ou com crédito de anúncio premiado
-- (decisão do Shi, 22/12/2026 — substitui o "nick permanente")
-- =====================================================================
-- A pessoa escolhe o nick (único, ver índice acima) e a primeira
-- escolha é livre: profiles.nick_locked vira true (o front grava
-- display_name + nick_locked=true no mesmo update) e nick_changed_at
-- marca o começo da contagem. Depois disso, trocar de nick só:
--   (a) passados 30 dias da última troca, OU
--   (b) gastando 1 crédito de troca (nick_change_credits > 0).
-- Crédito nasce de anúncio premiado assistido INTEIRO: a cada 2
-- exibições completas confirmadas, +1 crédito (ver a função
-- tq_register_rewarded_nick_ad abaixo). Clique NÃO gera crédito e o
-- front nunca credita sozinho — só a confirmação do provedor de
-- anúncio premiado chama o registro (js/anuncios.js). Enquanto o
-- formato não é aprovado (AdSense em revisão, sem H5 Games Ads),
-- ninguém ganha crédito: o botão no front fica "em breve".
-- Conta nova nasce com nick_locked=false (o nome inicial vem do
-- Google e ainda não é "a escolha" — a escolha é o primeiro Salvar).
-- Visitante sem login não passa por aqui: nome livre no aparelho.

alter table public.profiles
  add column if not exists nick_locked boolean not null default false;

-- Controle da troca (22/12/2026):
--   nick_changed_at      última escolha/troca (começo da contagem)
--   nick_change_credits  trocas liberadas por anúncio premiado
--   nick_ads_progress    anúncios completos rumo ao próximo crédito (0..1)
--   nick_last_ad_at      trava anti-robô do registro de anúncio
alter table public.profiles
  add column if not exists nick_changed_at timestamptz;
alter table public.profiles
  add column if not exists nick_change_credits integer not null default 0;
alter table public.profiles
  add column if not exists nick_ads_progress integer not null default 0;
alter table public.profiles
  add column if not exists nick_last_ad_at timestamptz;

-- Quem JÁ tem nick fica com ele escolhido (não muda nome de ninguém)
-- e a contagem dos 30 dias começa na rodada desta migração.
update public.profiles
set nick_locked = true
where display_name is not null and btrim(display_name) <> '';
update public.profiles
set nick_changed_at = now()
where nick_locked and nick_changed_at is null;

create or replace function public.tq_guard_nick_change()
returns trigger language plpgsql as $$
begin
  -- Correção manual continua possível: service_role / SQL Editor.
  if coalesce(auth.role(), '') in ('service_role')
     or current_user in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    -- As colunas de controle são do sistema (trigger/RPC), nunca da
    -- API: o que o jogador mandar nelas é ignorado/preservado.
    new.nick_change_credits := coalesce(old.nick_change_credits, 0);
    new.nick_ads_progress := coalesce(old.nick_ads_progress, 0);
    new.nick_last_ad_at := old.nick_last_ad_at;
    -- Ninguém "destrava" o próprio nick pela API (true -> false volta).
    if coalesce(old.nick_locked, false)
       and not coalesce(new.nick_locked, false) then
      new.nick_locked := true;
    end if;
    if new.display_name is distinct from old.display_name then
      if not coalesce(old.nick_locked, false) then
        -- Primeira escolha: livre. Travar junto começa a contagem.
        if coalesce(new.nick_locked, false) then
          new.nick_changed_at := now();
        end if;
      elsif coalesce(old.nick_change_credits, 0) > 0 then
        -- Troca com crédito de anúncio premiado: consome 1 e reinicia
        -- a contagem dos 30 dias.
        new.nick_change_credits := old.nick_change_credits - 1;
        new.nick_changed_at := now();
      elsif old.nick_changed_at is null
         or old.nick_changed_at <= now() - interval '30 days' then
        -- Troca pelo tempo: 30 dias desde a última.
        new.nick_changed_at := now();
      else
        raise exception 'nick em espera: troca liberada a cada 30 dias ou com credito de anuncio premiado';
      end if;
    end if;
  end if;
  return new;
end $$;

-- Trigger antigo do "nick permanente" sai; entra o da regra nova.
drop trigger if exists tq_profiles_nick_permanente on public.profiles;
drop function if exists public.tq_guard_nick_permanente();
drop trigger if exists tq_profiles_nick_change on public.profiles;
create trigger tq_profiles_nick_change
  before update on public.profiles
  for each row execute function public.tq_guard_nick_change();

-- ---------------------------------------------------------------------
-- Crédito de troca por anúncio premiado (assistir INTEIRO)
-- ---------------------------------------------------------------------
-- A CADA 2 exibições completas confirmadas, +1 crédito de troca.
-- Quem chama: SOMENTE o gancho do provedor de anúncio premiado depois
-- da confirmação de exibição completa (js/anuncios.js ->
-- TQ_AUTH.registerRewardedNickAd). Clique, abertura ou abandono NÃO
-- chamam esta função. Sem provedor aprovado, ninguém chama — e o
-- front mostra o botão como "em breve", desabilitado.
-- Trava anti-robô: mínimo de 20s entre registros (anúncio premiado
-- dura mais que isso; script chamando em rajada não credita).
create or replace function public.tq_register_rewarded_nick_ad()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  prof public.profiles%rowtype;
  prog integer;
  cred integer;
begin
  if uid is null then
    raise exception 'precisa estar logado pra creditar anuncio premiado';
  end if;
  select * into prof from public.profiles where id = uid;
  if not found then
    raise exception 'perfil nao encontrado';
  end if;
  if prof.nick_last_ad_at is not null
     and prof.nick_last_ad_at > now() - interval '20 seconds' then
    return jsonb_build_object(
      'ok', false, 'reason', 'too-fast',
      'ads_progress', coalesce(prof.nick_ads_progress, 0),
      'ads_needed', 2,
      'credits', coalesce(prof.nick_change_credits, 0));
  end if;
  prog := coalesce(prof.nick_ads_progress, 0) + 1;
  cred := coalesce(prof.nick_change_credits, 0);
  if prog >= 2 then
    prog := prog - 2;
    cred := cred + 1;
  end if;
  update public.profiles
  set nick_ads_progress = prog,
      nick_change_credits = cred,
      nick_last_ad_at = now()
  where id = uid;
  return jsonb_build_object(
    'ok', true, 'reason', 'credited',
    'ads_progress', prog,
    'ads_needed', 2,
    'credits', cred);
end $$;

revoke all on function public.tq_register_rewarded_nick_ad() from public, anon;
grant execute on function public.tq_register_rewarded_nick_ad()
  to authenticated, service_role;

-- =====================================================================
-- DONO/DESENVOLVEDOR — as duas contas do Shi com is_owner = true
-- =====================================================================
-- is_owner libera TODOS os ícones no front (Founder, raros, épicos,
-- lendário e "em breve"), sem requisito — ver iconUnlockState com
-- opts.isOwner em js/modos-core.js e o trigger tq_guard_owner_icon
-- acima, que só deixa gravar o ícone 'criador' com is_owner = true.
-- Rodar depois que ele logar no jogo com cada conta (a linha em
-- profiles só existe depois do primeiro login); se voltar 0 linhas
-- pra um e-mail, é porque aquela conta ainda não entrou no jogo.
update public.profiles p
set is_owner = true
from auth.users u
where u.id = p.id
  and lower(u.email) in ('robsonjr0712@gmail.com', 'taquanto.jogo@gmail.com');

-- Conferência: tem que voltar no máximo as duas contas dele.
-- select u.email, p.display_name, p.is_owner, p.nick_locked
-- from public.profiles p join auth.users u on u.id = p.id
-- where p.is_owner;

notify pgrst, 'reload schema';
