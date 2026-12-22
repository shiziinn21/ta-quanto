# Login com Google — o que falta configurar (uma vez só)

O código já está pronto (js/auth.js + supabase/schema-auth.sql). Para o
botão "Entrar com Google" funcionar de verdade, faltam 3 passos de
configuração nas contas do dono do site. Nada disso custa dinheiro.

Projeto Supabase: `ta-quanto` (ref `gfpukxegfbohsyfefmqp`, sa-east-1)
Site: https://ta-quanto-inky.vercel.app

## 1. Rodar a migração no Supabase
Supabase → projeto ta-quanto → SQL Editor → colar o conteúdo de
`supabase/schema-auth.sql` → Run. (Aditivo e idempotente.)

## 2. Criar a credencial OAuth no Google Cloud
1. https://console.cloud.google.com → criar projeto (ex.: "ta-quanto").
2. APIs e serviços → Tela de consentimento OAuth → tipo Externo →
   nome do app "Tá Quanto?", e-mail de suporte do dono → salvar.
   (Pode ficar em modo de teste/publicado; escopos padrão bastam.)
3. APIs e serviços → Credenciais → Criar credenciais →
   ID do cliente OAuth → tipo **Aplicativo da Web**.
4. Em **URIs de redirecionamento autorizados**, adicionar exatamente:
   `https://gfpukxegfbohsyfefmqp.supabase.co/auth/v1/callback`
5. Criar e copiar o **Client ID** e o **Client secret**.

## 3. Ligar o provedor Google no Supabase
1. Supabase → Authentication → Providers → **Google** → ativar.
2. Colar Client ID e Client secret do passo 2 → Save.
3. Supabase → Authentication → URL Configuration:
   - **Site URL**: `https://ta-quanto-inky.vercel.app`
   - **Redirect URLs**: adicionar
     `https://ta-quanto-inky.vercel.app/**`
     (o `/**` cobre o retorno com `?duelo=CODIGO`).
   - Para testar local, pode adicionar também `http://localhost:8000/**`.

Pronto: o botão entra, a sessão fica salva no aparelho, o nome vem do
Google, editar o nome muda o ranking, e a rodada diária pontua na conta.
