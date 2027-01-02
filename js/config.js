// Tá Quanto? — configuração do deploy.
// Supabase gratuito conectado (projeto ta-quanto, São Paulo).
// Só a chave pública (anon/publishable) vai aqui — nunca a service_role.
window.TQ_CONFIG = {
  SUPABASE_URL: "https://gfpukxegfbohsyfefmqp.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_XgmrCdRHQpUWuQ0KiIKtPQ_LUG8sPvF",
  /* Trocar para true SÓ quando "Continuar com Google" funcionar de verdade
     (Supabase no ar e credencial OAuth ativa). Com false, o convite de
     login mostra "Login volta já" em vez de levar à tela de erro. */
  GOOGLE_LOGIN_ATIVO: false,
  ADSENSE_CLIENT: "ca-pub-9197068154425454",
  SITE_URL: "https://ta-quanto-inky.vercel.app"
};
