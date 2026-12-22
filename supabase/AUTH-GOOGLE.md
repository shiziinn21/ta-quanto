# Login com Google — estado atual e o que falta (uma vez só)

**Estado em 21/12/2026: o login com Google ainda NÃO funciona.** O
código está pronto (`js/auth.js` + `supabase/schema-auth.sql`), mas a
credencial OAuth ainda não foi criada. Sem login o jogo funciona
normal (ranking anônimo, duelo, semana e relâmpago); entrar com Google
é só para salvar pontuação/perfil na conta.

**Atualização 22/12/2026 — One Tap implementado:** o `js/auth.js` já
traz o login automático (Google Identity Services + One Tap com
`auto_select`, token via `signInWithIdToken` do Supabase, Client ID
público do projeto no próprio auth.js, substituível por
`GOOGLE_CLIENT_ID` no `js/config.js`). Quem já está logado numa
conta Google no aparelho entra sem clicar em nada; o botão manual
continua de reserva e quem clica em Sair não é logado de novo na
mesma sessão. **A ativação final depende da credencial OAuth abaixo**
(o provedor Google do Supabase segue respondendo 401
`disabled_client`): enquanto ela não estiver ativa, o One Tap
desiste em silêncio e nada muda pro jogador.

**Conta certa:** a credencial OAuth será criada na conta da empresa,
`taquanto.jogo@gmail.com` — **não** na conta pessoal do dono. Essa
conta ainda está em criação, aguardando a verificação por QR code no
celular. Só depois de ela existir e estar acessível é que os passos
abaixo andam. (O AdSense é outra coisa e continua na conta pessoal;
não misturar.)

Projeto Supabase: `ta-quanto` (ref `gfpukxegfbohsyfefmqp`, sa-east-1)
Site: https://ta-quanto-inky.vercel.app

Nenhum segredo neste arquivo nem no repositório: o Client secret do
Google vai direto do Google Cloud para o painel do Supabase, sem
passar por chat, commit ou arquivo.

## 0. Terminar a conta da empresa

1. Concluir a criação de `taquanto.jogo@gmail.com`, incluindo a
   verificação por QR code no celular.
2. Ligar a verificação em duas etapas (2SV) nessa conta e guardar os
   códigos de recuperação em lugar seguro (fora do repositório).
3. Fazer os passos 2–3 logado **nessa** conta. Se o navegador estiver
   na conta pessoal, trocar de conta antes — projeto criado na conta
   errada é o erro clássico aqui.

## 1. Rodar os SQLs no Supabase (pode ser antes do OAuth)

Supabase → projeto `ta-quanto` → SQL Editor, nesta ordem (todos
aditivos e idempotentes, pode rodar de novo sem apagar dados):

1. `supabase/schema.sql`
2. `supabase/schema-auth.sql` (profiles, trigger de perfil, views de
   ranking — é este que o login usa)
3. `supabase/schema-duelo-fix.sql` (a cópia
   `schema-duelo-espera.sql` é idêntica; rode só um dos dois)
4. `supabase/schema-modos.sql`

## 2. Criar a credencial OAuth no Google Cloud (conta da empresa)

1. https://console.cloud.google.com logado como
   `taquanto.jogo@gmail.com` → criar projeto (ex.: "ta-quanto").
2. APIs e serviços → Tela de consentimento OAuth → tipo **Externo** →
   nome do app "Tá Quanto?", e-mail de suporte da conta da empresa →
   salvar. Escopos padrão (openid, e-mail, perfil) bastam; não pedir
   escopo sensível nenhum.
3. Publicar a tela de consentimento (sair do modo de teste), senão só
   e-mails cadastrados como testadores conseguem entrar.
4. APIs e serviços → Credenciais → Criar credenciais →
   ID do cliente OAuth → tipo **Aplicativo da Web**.
5. Em **URIs de redirecionamento autorizados**, adicionar exatamente:
   `https://gfpukxegfbohsyfefmqp.supabase.co/auth/v1/callback`
   (é o callback do Supabase; o retorno para o site é o passo 3.)
6. Criar e copiar o **Client ID** e o **Client secret** — direto para
   o passo 3, sem salvar em arquivo.

## 3. Ligar o provedor Google no Supabase

1. Supabase → Authentication → Providers → **Google** → ativar.
2. Colar Client ID e Client secret do passo 2 → Save.
3. Supabase → Authentication → URL Configuration:
   - **Site URL**: `https://ta-quanto-inky.vercel.app`
   - **Redirect URLs**: adicionar
     `https://ta-quanto-inky.vercel.app/**`
     (o `/**` cobre o retorno com `?duelo=CODIGO`, que o front usa
     como `redirectTo`).
   - Para testar local, pode adicionar também
     `http://localhost:8000/**` (remover depois, se não for usar).

Se um dia o site ganhar domínio próprio, atualizar Site URL e Redirect
URLs aqui (o callback do Google no passo 2.5 não muda, é do Supabase).

## 4. Conferir de verdade (só depois dos passos 0–3)

- [ ] "Entrar com Google" abre a tela do Google e volta logado, com
      nome/foto do perfil na barra.
- [ ] Renomear no perfil muda o nome no ranking (hoje e geral).
- [ ] Rodada diária logado grava uma linha só por dia/moeda (rejogar
      atualiza, não duplica) e soma no ranking geral.
- [ ] Desafio da semana e estatísticas/conquistas salvam na conta.
- [ ] Entrar a partir de um link `?duelo=CODIGO` volta para o duelo.
- [ ] Sair e entrar de novo mantém nome editado e pontuação.

Enquanto qualquer item falhar, o estado honesto continua sendo
"login ainda não funciona" — não anunciar como pronto.
