-- Tá Quanto? — migração: sala de espera do duelo (cópia do canônico)
--
-- ORDEM DE EXECUÇÃO: 1. schema.sql  2. schema-auth.sql
--   3. ESTE arquivo  4. schema-modos.sql
--
-- ESTE arquivo (schema-duelo-espera.sql) é uma cópia idêntica do
-- canônico schema-duelo-fix.sql, mantida porque documentos/links
-- antigos apontam para cá: rode UM dos dois, nunca precisa dos dois
-- (rodar os dois também não quebra: tudo aqui é idempotente). Se um
-- dia editar um, edite o outro igual.
--
-- Para banco novo, o schema.sql já cria duels com status e tudo: este
-- arquivo vira só uma reafirmação. Ele existe para o banco antigo, de
-- antes da sala de espera, que ainda não tem as colunas status /
-- guest_joined_at / started_at. Aditivo: não apaga nem altera duelos
-- antigos além de classificar o status dos que já estavam completos.
-- O site funciona mesmo sem rodar isto (detecta a entrada pelo
-- guest_name), mas com status o "Começar" de um jogador chama o outro.

-- Colunas da sala de espera (e as demais, por garantia, se o banco
-- antigo estiver ainda mais velho).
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

-- Duelos antigos já completos viram 'done'; com desafiado mas sem
-- placar, 'ready'. Só mexe em quem ainda está 'waiting': rodar de novo
-- não rebaixa duelo que já andou (ready/playing/done ficam como estão).
update public.duels set status = 'done'
  where guest_guesses is not null and status = 'waiting';
update public.duels set status = 'ready'
  where guest_name is not null and guest_guesses is null and status = 'waiting';

-- Constraints de forma, iguais às do schema.sql (nome próprio: rodar de
-- novo não duplica; dado antigo fora da regra faz o script parar).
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

-- Políticas idênticas às do schema.sql (reafirmadas para o banco que só
-- rodou a base antiga): leitura por código, criação nascendo 'waiting'
-- sem desafiado, update público enquanto não terminou — entrar na sala
-- (guest_name), começar (status) e gravar os chutes de cada lado.
-- Depois de 'done', trava.
drop policy if exists "duels read" on public.duels;
create policy "duels read" on public.duels for select using (true);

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

-- Trava de transição idêntica à do schema.sql: código/moeda/criador/
-- produtos imutáveis, status só para a frente, desafiado e chutes já
-- gravados não são reescritos por quem só sabe o código.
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

notify pgrst, 'reload schema';
