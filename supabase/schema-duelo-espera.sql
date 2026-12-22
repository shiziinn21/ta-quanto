-- Tá Quanto? — migração: sala de espera do duelo
-- Rode UMA vez no SQL Editor do projeto Supabase já existente.
-- Aditiva e idempotente: não apaga nem altera duelos antigos.
-- O site funciona mesmo sem rodar isto (detecta a entrada pelo guest_name),
-- mas com a coluna status o "Começar" de um jogador chama o outro pra partida.

alter table public.duels add column if not exists status text not null default 'waiting';
alter table public.duels add column if not exists guest_joined_at timestamptz;
alter table public.duels add column if not exists started_at timestamptz;

-- Duelos antigos já completos viram 'done'; com desafiado mas sem placar, 'ready'.
update public.duels set status = 'done'
  where guest_guesses is not null and status = 'waiting';
update public.duels set status = 'ready'
  where guest_name is not null and guest_guesses is null and status = 'waiting';

-- Update público enquanto o duelo não terminou: entrar na sala (guest_name),
-- começar (status), e gravar os chutes de cada lado. Depois de 'done', trava.
drop policy if exists "duels complete" on public.duels;
drop policy if exists "duels update" on public.duels;
create policy "duels update" on public.duels for update
  using (status <> 'done')
  with check (
    char_length(coalesce(creator_name,'')) <= 24
    and char_length(coalesce(guest_name,'')) <= 24
    and status in ('waiting','ready','playing','done')
  );
