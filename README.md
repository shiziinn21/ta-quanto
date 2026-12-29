# Tá Quanto? — jogo de adivinhar o preço de produtos reais

**No ar:** https://ta-quanto-inky.vercel.app
(`ta-quanto.vercel.app`, sem o `-inky`, é de outra pessoa — não usar.)

Jogo diário em HTML/CSS/JS puro, sem build e sem framework, visual
"Lima 4" (preto + verde-lima `#b4ff39`). Você vê um produto real, a loja
de onde o valor foi tirado e a data da conferência — mas não o preço.
Chuta quanto custa de verdade: quanto mais perto, mais pontos (até 1.000
por produto). Hospedagem estática na Vercel (plano gratuito); Supabase
(gratuito, região sa-east-1) guarda ranking, duelos e perfis. Sem
Supabase configurado, o jogo continua funcionando no navegador: ranking
e sequência ficam no aparelho e o duelo viaja codificado no próprio link.

## Modos de jogo

- **Rodada do dia** — 5 produtos novos por dia, valendo ranking
  (abas Hoje/Geral) e sequência de dias jogados (🔥). O dia do jogo é
  o de **America/Sao_Paulo**: rodada e desafio da semana viram à
  meia-noite de São Paulo para todo mundo, em qualquer fuso do aparelho
  (`spDateKey`/`isoWeekKey` em `js/modos-core.js`).
- **Desafio da semana** — tema fechado (categoria da semana), 10
  produtos, ranking próprio da semana.
- **Modo livre** — você escolhe as categorias e joga sem pressa.
- **Duelo** — cria uma sala com código curto/link para mandar a um
  amigo; tem sala de espera (o "Começar" de um chama o outro).
- **Relâmpago** — um produto só contra uma pessoa aleatória.
- **História do preço** — chute quanto um produto custava em outro ano
  (ou quanto custa hoje), com fonte de cada preço histórico.

Extras: 5 moedas/países (🇧🇷 BRL, 🇺🇸 USD, 🇯🇵 JPY, 🇵🇹 EUR, 🇬🇧 GBP),
termômetro visual quente/frio a cada chute, perfil com nível, título e
conquistas/medalhas, compartilhamento do resultado com imagem e login
opcional com Google (ver pendências). Jogar não exige cadastro.

## Catálogo

770 produtos reais com loja, fonte (`sourceUrl`), data de coleta e
especificações que mudam o preço (`priceNote`), coletados em
21/12/2026 — é um **snapshot**: os preços envelhecem e precisam de
recoleta periódica (ver "Atualizar catálogo e fotos").

| Arquivo | Moeda | Produtos |
| --- | --- | ---: |
| `data/catalog-BRL.json` | Real (Brasil) | 375 |
| `data/catalog-USD.json` | Dólar (EUA) | 116 |
| `data/catalog-JPY.json` | Iene (Japão) | 97 |
| `data/catalog-EUR.json` | Euro (Portugal) | 102 |
| `data/catalog-GBP.json` | Libra (Reino Unido) | 80 |
| `data/historia-precos.json` | História do preço | 33 itens |

## Estrutura do repositório

```
index.html                  o jogo (todas as telas/modos)
sobre.html                  página Sobre
contato.html                página Contato (e-mail ainda placeholder)
privacidade.html            política de privacidade
termos.html                 termos de uso
404.html                    página de erro personalizada (noindex)
og-image.png                imagem de compartilhamento 1200×630
favicon.svg                 "?" verde-lima em fundo preto
robots.txt / sitemap.xml    SEO (domínio ta-quanto-inky.vercel.app)
ads.txt                     autorização do AdSense (ver Anúncios)
vercel.json                 cache + headers de segurança (ver abaixo)
.env.example                referência de variáveis (sem segredos)
css/
  style.css                 base Lima 4, layout, cartões, botões
  auth.css                  login com Google + ranking por conta
  polish.css                animações curtas, rodapé, responsivo desktop
  termometro.css            termômetro quente/frio
  modos.css                 abas e telas dos modos novos
js/
  config.js                 configuração do deploy (Supabase, AdSense, SITE_URL)
  app.js                    jogo principal: diária, livre, duelo, ranking, moedas
  auth.js                   login com Google (Supabase Auth) + perfil
  modos-core.js             lógica pura dos modos novos (testável, sem DOM)
  modos.js                  semana, relâmpago, história, perfil, compartilhar
  polish.js                 feedback quente/frio, pontos contando, confete
  termometro.js             termômetro visual (só observa o DOM)
data/
  catalog-{BRL,USD,JPY,EUR,GBP}.json   produtos por moeda
  historia-precos.json                 preços históricos com fonte
img/                        fotos dos produtos em WebP (parte do catálogo;
                            o restante usa imageUrl remota da loja)
scripts/
  fetch-images.mjs          busca a foto (og:image) na página da loja
supabase/
  schema.sql                tabelas base: products, daily_results, duels
  schema-auth.sql           perfis + ranking por conta (views)
  schema-duelo-fix.sql      sala de espera do duelo (coluna status)
  schema-duelo-espera.sql   cópia idêntica do schema-duelo-fix.sql
  schema-modos.sql          semana, estatísticas/conquistas, relâmpago
  schema-perfil.sql         ícones de perfil (bichinhos) + views
  seed.mjs                  popula a tabela products a partir de data/
  AUTH-GOOGLE.md            passo a passo do login com Google
```

## Rodar local

Não precisa instalar nada além de um servidor estático (abrir o
`index.html` direto com `file://` não funciona, porque o jogo busca os
JSONs de `data/` com `fetch`):

```bash
cd ta-quanto-site
python3 -m http.server 8000
# abrir http://localhost:8000
```

(Alternativa: `npx serve .`.) Para testar o login com Google local,
adicione `http://localhost:8000/**` nas Redirect URLs do Supabase
(ver `supabase/AUTH-GOOGLE.md`).

## Deploy (GitHub → Vercel → Supabase)

Estado atual: repositório público `shiziinn21/ta-quanto` no GitHub,
projeto na Vercel (plano Hobby/gratuito) servindo
https://ta-quanto-inky.vercel.app e projeto Supabase gratuito
`ta-quanto` (sa-east-1) conectado. Push na branch `main` republica o
site automaticamente.

Para recriar do zero:

1. **GitHub** — criar o repositório e enviar o conteúdo desta pasta
   para a branch `main`.
2. **Vercel** — Add New → Project → importar o repositório. Framework
   preset: *Other*. Sem build command, sem output directory (raiz do
   repositório é a raiz do site). Deploy. Se o subdomínio mudar,
   atualizar `SITE_URL` em `js/config.js`, canonical/OG das páginas,
   `robots.txt`, `sitemap.xml` e o `CANONICAL_URL` em `js/app.js` para o endereço real.
3. **Supabase** — New project gratuito (região São Paulo, sa-east-1).
   No SQL Editor, rodar os arquivos **nesta ordem** (todos aditivos e
   idempotentes — pode rodar de novo sem apagar dados):
   1. `supabase/schema.sql` — products, daily_results, duels;
   2. `supabase/schema-auth.sql` — profiles, ranking por conta;
   3. `supabase/schema-duelo-fix.sql` — sala de espera do duelo
      (`schema-duelo-espera.sql` é uma cópia idêntica; rodar só um);
   4. `supabase/schema-modos.sql` — desafio da semana,
      estatísticas/conquistas e duelo relâmpago;
   5. `supabase/schema-perfil.sql` — ícones de perfil (bichinhos)
      na conta, no duelo/relâmpago e nas views de ranking.
4. **Configurar o site** — em Settings → API do Supabase, copiar a
   *Project URL* e a chave *anon public* para `js/config.js`
   (`SUPABASE_URL`, `SUPABASE_ANON_KEY`) e commitar. A anon key é
   pública por desenho: quem protege os dados são as policies RLS.
   A chave `service_role` **nunca** vai para o site nem para o
   repositório — ela só é usada localmente, no seed.
5. **Seed do catálogo (opcional)** — na máquina local:
   `SUPABASE_URL=... SUPABASE_SERVICE_KEY=... node supabase/seed.mjs`
6. **Login com Google** — seguir `supabase/AUTH-GOOGLE.md`
   (credencial OAuth no Google Cloud + provedor Google no Supabase).
7. **Conferir ao vivo** — rodada do dia, modo livre com categorias,
   semana, duelo (criar → abrir o link em outro aparelho/aba anônima
   → sala de espera → placar), relâmpago, história, troca de moeda,
   ranking, perfil e as páginas Sobre/Contato/Privacidade/Termos.
8. **Google** — Search Console: adicionar a propriedade do endereço
   publicado e enviar o `sitemap.xml`.

## Configuração e segredos

O site é estático e não lê variáveis de ambiente: a configuração do
navegador fica em `js/config.js` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`ADSENSE_CLIENT`, `SITE_URL`). O `.env.example` é só referência para
scripts locais e um futuro build — copie para `.env` na sua máquina se
precisar, nunca commite o `.env` e nunca coloque a
`SUPABASE_SERVICE_KEY` no repositório.

## Anúncios (AdSense)

- Os espaços já estão marcados no site (`.ad-slot`: home, resultado,
  revelações, duelo, rodapé) e ficam discretos enquanto vazios.
- A conta do AdSense do dono já foi criada e a **revisão do site foi
  pedida em 21/12/2026**; o `ads.txt` e o `ADSENSE_CLIENT` em
  `js/config.js` já estão no repositório. Falta a aprovação do Google
  para os anúncios aparecerem e pagarem.
- Nunca clicar nos próprios anúncios nem pedir clique — isso derruba a
  conta. Domínio próprio (pendência abaixo) tende a ajudar na
  aprovação e na receita.

## Privacidade, cookies e conformidade (29/12/2026)

- `privacidade.html` — política completa (LGPD): dados por finalidade,
  direitos do titular (acesso, correção, exclusão de conta/dados pelo
  e-mail oficial, resposta em até 15 dias), botão que apaga os dados
  guardados no aparelho e inventário de terceiros (Vercel, Supabase,
  Google). Sem Google Analytics nem pixel de rede social.
- `termos.html` — declara que o jogo é 100% gratuito, sem vendas:
  não há compra para reembolsar; pontos não valem dinheiro (sem
  aposta/prêmio); imagens e marcas são das lojas, com fonte e canal
  de remoção.
- `js/cookies.js` + `css/cookies.css` — aviso de consentimento:
  cookie de publicidade (AdSense) só carrega após o aceite;
  `initAds` (js/app.js) respeita `TQ_CONSENT.allowsAds()`. A escolha
  muda pelo botão **Cookies** no rodapé de todas as páginas.
- Acessibilidade: fotos de produto com `alt` descritivo (nome do
  produto), contraste AA conferido na paleta Lima 4, navegação por
  teclado com foco visível e diálogos com armadilha de foco.
- Testes: `tests/conformidade.test.mjs` cobre os itens acima e a
  presença de fonte/loja/data/imagem em 100% do catálogo.

## Cache e headers (`vercel.json`)

- `img/` — cache de 1 ano `immutable`. Como os nomes não têm hash,
  **ao trocar a foto de um produto, salve com nome de arquivo novo**
  e atualize o `imageUrl`; reusar o nome serve a foto velha por até
  1 ano para quem já visitou.
- `css/` e `js/` — cache curto (5 min + revalidação), porque os nomes
  também não têm hash e o HTML precisa casar com o JS novo.
- `data/` — cache curto no navegador (5 min), 1 h no CDN.
- HTML — sem cache longo (`max-age=0, must-revalidate`).
- Segurança: `X-Content-Type-Options: nosniff`, `Referrer-Policy`,
  `X-Frame-Options: SAMEORIGIN` e `Permissions-Policy` desligando
  câmera/microfone/geolocalização. **Sem CSP de propósito**: uma CSP
  mal calibrada quebraria AdSense, Supabase e o login com Google;
  só adicionar com teste completo dos três.

## Atualizar catálogo e fotos

Rotina completa (fila de vencidos + checklist, sem inventar preço):
`docs/atualizacao-precos.md`. Resumo: `node scripts/precos-revisao.mjs`
monta a fila de revisão (30+ dias, fácil/médio primeiro) e audita os
campos; a conferência é sempre na fonte real.

1. Edite o JSON da moeda em `data/`. Cada produto tem: `slug` (único),
   `name`, `category`, `currency`, `store`, `sourceUrl`, `collectedAt`
   (data da conferência), `priceCents` (preço em centavos, inteiro),
   `priceNote` (especificações que mudam o preço — tamanho, voltagem,
   etc., mostradas antes do chute) e `imageUrl`.
2. Preço sempre real e conferido na loja na data indicada — nada de
   preço inventado ou estimado. Ao recoletar, atualize `priceCents`,
   `collectedAt` e a fonte juntos.
3. Foto: prefira arquivo local em `img/` (WebP, nome pelo slug, ex.:
   `img/brl-air-fryer.webp`) e aponte o `imageUrl` para ele; foto
   remota da loja pode sair do ar ou bloquear hotlink. Para buscar a
   foto automaticamente a partir da página da loja:
   `node scripts/fetch-images.mjs BRL` (preenche o `imageUrl` com a
   og:image). Produto sem foto mostra cartão tipográfico.
4. História do preço: `data/historia-precos.json`, com `prices`
   (ano, `priceCents`, `source`, `sourceUrl`) sempre com fonte.
5. Valide o JSON antes de commitar (`python3 -m json.tool data/catalog-BRL.json`)
   e, se usar a tabela `products`, rode o seed de novo (passo 5 do
   deploy). Commit na `main` republica o site.

## Tamanho do pacote (medição da auditoria)

| Parte | Arquivos | Tamanho |
| --- | ---: | ---: |
| Total | 372 | ≈ 5,0 MiB |
| `img/` (WebP) | 332 | ≈ 4,4 MiB |
| `data/` | 6 | ≈ 391 KiB |
| `js/` | 7 | ≈ 122 KiB |
| `css/` | 5 | ≈ 21 KiB |

Maior imagem: `img/usd-usd-masterpieces-hillside-cottage-1000-piece-puzzle.webp`
(≈ 82 KiB); mediana das fotos ≈ 10 KiB. O restante do catálogo usa
`imageUrl` remota (298 produtos), que não pesa no pacote mas depende
da loja estar no ar.

## Pendências honestas

- **Login com Google** — código pronto (`js/auth.js` +
  `supabase/schema-auth.sql` + `supabase/AUTH-GOOGLE.md`), mas o OAuth
  ainda não entra: a conta Google da empresa está em criação/verificação
  e o provedor ainda não foi ligado nela. Sem isso, o botão avisa e o
  jogo sem login funciona normalmente. Antes de publicar qualquer
  mudança, conferir `js/config.js`: `SUPABASE_URL`/`SUPABASE_ANON_KEY`
  preenchidos e `SITE_URL` igual ao endereço canônico
  (https://ta-quanto-inky.vercel.app) — compartilhar usa esse endereço.
- **AdSense** — conta criada e revisão pedida em 21/12/2026;
  aprovação (e receita) ainda pendentes.
- **Domínio próprio** — hoje o site vive no subdomínio gratuito
  `ta-quanto-inky.vercel.app`. Um domínio próprio fica para quando o
  dono quiser investir; ao trocar, atualizar `SITE_URL`, canonical/OG,
  `robots.txt`, `sitemap.xml`, AdSense e as Redirect URLs do Supabase.
- **E-mail de contato** — o endereço na página de Contato ainda é
  placeholder; trocar por um e-mail real monitorado.
- **Preços são snapshot de 21/12/2026** — envelhecem rápido; recoletar
  periodicamente (principalmente BRL) e atualizar `collectedAt`.
- **Fotos remotas** — 298 produtos apontam para a imagem na loja;
  migrar aos poucos para `img/` local deixa o jogo mais rápido e
  imune a link quebrado.
- **Sem CSP** — decisão consciente (ver Cache e headers); revisitar
  só com teste de AdSense + Supabase + login.
