# Tá Quanto? — site standalone (100% grátis)

Jogo de adivinhar o preço de produtos reais. HTML/CSS/JS puro, sem build.
Funciona só com hospedagem estática; Supabase (grátis) entra para ranking
global e duelo por código curto. Sem Supabase, ranking fica no aparelho e o
duelo viaja codificado dentro do próprio link.

## Estrutura
- `index.html` — jogo (rodada diária, modo livre, duelo, ranking, moedas)
- `sobre.html`, `contato.html`, `privacidade.html`, `termos.html`
- `css/style.css`, `js/app.js`, `js/config.js` (preencher no deploy)
- `data/catalog-{BRL,USD,JPY,EUR,GBP}.json` — 630 produtos reais com
  loja, fonte e data de coleta (21/12/2026)
- `supabase/schema.sql` + `supabase/seed.mjs` — banco gratuito opcional
- `scripts/fetch-images.mjs` — busca foto (og:image) na página da loja
- `ads.txt`, `robots.txt`, `sitemap.xml`, `vercel.json`, `favicon.svg`

## Deploy passo a passo (contas que o Shi já tem)
1. **GitHub**: criar repositório novo `ta-quanto` (público ou privado) e
   enviar o conteúdo desta pasta para a branch `main`.
2. **Vercel**: Add New → Project → importar `ta-quanto`. Framework preset:
   *Other*. Sem build command, sem output directory (raiz). Deploy.
   O endereço sai como `ta-quanto-inky.vercel.app` (se o nome estiver livre;
   senão a Vercel sugere variação — ajustar `SITE_URL` em `js/config.js`,
   canonical/OG em `index.html`, `robots.txt` e `sitemap.xml`).
3. **Supabase** (opcional, mas recomendado p/ ranking global + duelo por código):
   - New project gratuito (região São Paulo, sa-east-1).
   - SQL Editor → colar `supabase/schema.sql` → Run.
   - Settings → API: copiar *Project URL* e chave *anon public* para
     `js/config.js` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`) e commitar.
   - Seed do catálogo (opcional): na máquina local,
     `SUPABASE_URL=... SUPABASE_SERVICE_KEY=... node supabase/seed.mjs`
     (a service key nunca vai para o repositório/site).
4. **Conferir ao vivo**: rodada do dia, modo livre com categorias, duelo
   (criar → abrir link em outro aparelho/aba anônima → placar), troca de
   moeda, ranking, páginas Sobre/Contato/Privacidade/Termos.
5. **Google**: Search Console → adicionar a propriedade do endereço
   vercel.app → enviar `sitemap.xml`.

## Anúncios (depois)
- Os espaços já estão marcados no site (`.ad-slot`: home, resultado,
  revelações, duelo, rodapé).
- AdSense pagando exige domínio próprio e conta aprovada do Shi — fica
  para quando ele quiser investir no domínio (plano em
  `~/workspace/goals/rede-de-sites-criativos-do-shi/files/ta-quanto-lancamento.md`).
- Quando aprovar: preencher `ADSENSE_CLIENT` em `js/config.js` e a linha
  do `ads.txt`. Nenhum redesenho necessário.

## Atualizar preços/catálogo
Editar os JSONs em `data/` (preço sempre real, com loja/fonte/data) e
commitar. Fotos: `node scripts/fetch-images.mjs BRL` preenche `imageUrl`
a partir da página da loja; produto sem foto mostra cartão tipográfico.
