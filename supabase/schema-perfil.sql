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
    -- grade atual: 26 coleção simples + 10 especiais; ids removidos/legados
    -- (axolote, polvo, tubarão, preguiça, corvo etc.) continuam aceitos
    -- pra escolha já salva não quebrar — o front mapeia pro mais próximo
    'google', 'dc-pinguim-moeda', 'dc-raposa-confiante', 'dc-coelho-curioso', 'dc-raposa-dormindo', 'dc-panda-dinheiro', 'dc-dino-moeda', 'dc-fantasma-curioso', 'dc-capivara-coroa', 'dc-guaxinim-moedas', 'dc-sapo-desconfiado', 'dc-hamster-moeda', 'dc-axolote', 'dc-coruja-misteriosa', 'dc-gato-preto', 'dc-polvo-moedas', 'dc-porquinho-cofrinho', 'dc-dragao-tesouro', 'dc-tubarao-travesso', 'dc-ursinho-sonolento', 'dc-preguica-moedas', 'dc-morcego', 'dc-corvo-moeda', 'dc-coelho-orelha-caida', 'dc-monstrinho', 'dc-raposa-sombria', 'dc-garoto', 'dc-garota', 'dc-termometro-fofo', 'dc-calculadora-sonolenta', 'dc-calendario-foguinho', 'dc-fantasma-pergunta', 'gato-preto', 'gato', 'ninja', 'astronauta', 'garoto', 'coelho', 'pinguim-moeda', 'dino-moeda', 'corgi', 'cachorro', 'gato-laranja', 'gato-interrogacao', 'pato-oculos', 'coelho-fofo', 'gato-etiqueta', 'coelho-sacola', 'raposa-calculadora', 'pinguim-carrinho', 'urso-cofrinho', 'demonio-moeda', 'caveira-laco', 'shiba-feliz', 'guaxinim-nota', 'pato-sacola', 'sacola-compras', 'calculadora', 'moeda-pergunta', 'etiqueta-ouro', 'cerebro-ouro', 'trofeu-campeao', 'cabra-lendaria', 'vulcao', 'sol-30-dias', 'medalha-semana', 'centenario', 'diamante-50k', 'tempestade', 'termometro', 'trofeu-preco', 'raio-duelo', 'foguinho-coroa', 'alvo-cifrao', 'estrela-premiada', 'criador', 'coruja', 'robo', 'alien', 'polvo', 'leao', 'tigre', 'urso', 'koala', 'macaco', 'porco', 'unicornio', 'dragao', 'tartaruga', 'abelha', 'cavalo', 'peixe', 'borboleta', 'flamingo', 'estrela', 'raio', 'foguete', 'controle', 'coroa', 'diamante', 'fogo', 'fantasma', 'pirata', 'etiqueta-pergunta', 'cofrinho', 'carrinho-mercado', 'codigo-barras', 'lupa-preco', 'nota-asas', 'cofre', 'balanca-preco', 'cartao', 'diamante-pix', 'cerebro-moeda', 'olho-preco', 'bau-tesouro', 'caixa-registradora', 'chave-preco', 'carteira', 'foguete-preco', 'astronauta-etiqueta', 'capivara-coroa', 'pinguim', 'sapo', 'raposa', 'panda', 'demonio', 'tubarao', 'dinossauro', 'pinguim-bravo', 'cogumelo', 'lobo-lua', 'caveira', 'raposa-fofa', 'vaca', 'guaxinim', 'foca-laranja', 'pinguim-bone', 'gato-chamas', 'panda-dormindo', 'panda-moeda', 'sapo-coroa-moeda', 'fantasma-pergunta', 'coruja-lupa', 'lobo-dark', 'ourico-carteira', 'dino-termometro', 'luva-ouro', 'disco-mil', 'alvo-perfeito', 'primeiro-duelo'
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
-- Views de ranking expondo avatar_icon (drop + create, nunca replace:
-- inserir coluna no meio de view existente com replace falha).
-- Definições idênticas às de schema-auth.sql/schema-modos.sql + a
-- coluna nova logo depois de avatar_url.
-- =====================================================================

drop view if exists public.ranking_daily;
create view public.ranking_daily as
select d.user_id,
       coalesce(p.display_name, d.player_name) as display_name,
       p.avatar_url,
       p.avatar_icon,
       case when d.user_id is null then null
            else public.tq_title_for_points(coalesce(g.total, 0))
       end as title,
       d.currency, d.play_date, d.score
from public.daily_results d
left join public.profiles p on p.id = d.user_id
left join (
  select user_id, currency, sum(score)::int as total
  from public.daily_results
  where user_id is not null
  group by user_id, currency
) g on g.user_id = d.user_id and g.currency = d.currency;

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

notify pgrst, 'reload schema';
