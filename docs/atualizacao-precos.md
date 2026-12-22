# Rotina de atualização de preços — Tá Quanto?

Preço é a matéria-prima do jogo: **nunca inventar, estimar ou "atualizar
pela inflação"**. Só entra preço conferido numa loja/fonte real, com
data. O selo "Valor tirado de: [loja] · conferido em [data]" que o
jogador vê antes de chutar tem que ser verdade.

## Quando rodar

- **Toda semana** (15–30 min): fila dos vencidos há 30+ dias.
- **Todo mês**: passada maior, moeda por moeda.
- Produto da rodada do dia/duelo/relâmpago (fácil/médio) tem prioridade
  — o script já ordena assim.

## Passo a passo

1. Gerar a fila:
   ```bash
   node scripts/precos-revisao.mjs                 # geral, 50 itens
   node scripts/precos-revisao.mjs --currency BRL  # uma moeda
   node scripts/precos-revisao.mjs --format json   # pra automatizar
   ```
2. Para cada item da fila, abrir o `sourceUrl` e conferir:
   - [ ] É o **mesmo produto e mesma especificação** (tamanho, versão,
         ano, memória, quantidade — o que muda o preço está no
         `priceNote`; se a especificação mudou, é outro produto).
   - [ ] Preço atual visível na página (não é "a partir de", não é
         parcelado disfarçado, não é preço de outro vendedor duvidoso).
   - [ ] Loja continua sendo a do campo `store` (se mudou de loja,
         trocar `store` + `sourceUrl` juntos).
3. Atualizar **os três campos juntos**, nunca um só:
   - `priceCents` = preço novo em centavos (inteiro);
   - `collectedAt` = data de hoje (`AAAA-MM-DD`);
   - `store`/`sourceUrl` = onde foi conferido (https).
4. Se o produto sumiu da loja/fonte: procurar o mesmo produto em outra
   loja confiável e trocar loja+fonte+preço+data. Se não achar em
   lugar nenhum, **não chutar preço** — trocar o item por outro produto
   real (com foto real) ou aposentar o slug.
5. Foto continua sendo do produto certo? Se trocou o produto, trocar a
   foto junto (`scripts/fetch-images.mjs` ajuda a baixar).
6. Rodar os testes e a auditoria antes de publicar:
   ```bash
   node --test tests/
   node scripts/precos-revisao.mjs --check   # 0 erros; vencidos = fila
   ```
7. Publicar pelo fluxo normal de deploy e conferir 2–3 produtos no ar.

## Automatizável (sem inventar preço)

- O script só **audita e enfileira**; ele nunca escreve nos catálogos.
- Dá pra agendar (cron/GitHub Actions) um `precos-revisao.mjs --check`
  semanal que avisa quando a fila crescer — a conferência continua
  sendo humana/fonte real.
- `--format json` entrega a fila estruturada pra qualquer automação
  montar a lista da semana.

## Regras que não mudam

- Sem fonte, sem preço novo. Preço velho com data honesta vale mais
  que preço "atualizado" inventado.
- Especificação que muda o preço aparece **antes** do chute
  (`priceNote`) — revisar junto.
- Dificuldade (`facil`/`medio`/`dificil`) é do produto, não do preço:
  não rebaixar/promover só porque o preço mudou.
