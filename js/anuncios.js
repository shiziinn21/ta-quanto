"use strict";
/* Tá Quanto? — anúncio premiado (rewarded): gancho oficial.
   Uso atual: liberar a troca de nick antes dos 30 dias (2 anúncios
   premiados assistidos INTEIROS = 1 crédito de troca — regra do Shi,
   22/12/2026; ver nickChangeState em js/modos-core.js e a função
   tq_register_rewarded_nick_ad em supabase/schema-perfil.sql).

   ⚠️ ESTADO REAL: o formato premiado ainda NÃO foi aprovado — o
   AdSense está em revisão e não há H5 Games Ads no site. Sem
   provedor, NADA aqui credita: watchRewarded() devolve
   {status:"coming-soon"} e a interface mostra o botão como
   "em breve", desabilitado. Clique NUNCA gera crédito e este
   arquivo NUNCA simula um anúncio.

   Quando o provedor aprovar, a integração é SÓ plugar aqui:
     window.TQ_REWARDED_PROVIDER = {
       showRewarded(handlers){ ... chama o anúncio premiado real e
         invoca handlers.onRewarded() APENAS na confirmação de
         exibição completa do provedor; handlers.onDismissed() se a
         pessoa fechar antes; handlers.onError(err) em falha. }
     };
   O crédito só nasce dentro de onRewarded — confirmação do provedor,
   nunca de clique, abertura ou tempo na tela. */
(function(){
  function provider(){
    const p = window.TQ_REWARDED_PROVIDER;
    return (p && typeof p.showRewarded === "function") ? p : null;
  }
  function available(){ return !!provider(); }

  let watching = false;
  /* Mostra 1 anúncio premiado de verdade e, SOMENTE na confirmação
     de exibição completa do provedor, credita 1 exibição no servidor
     (RPC tq_register_rewarded_nick_ad via TQ_AUTH). Retorna:
       {status:"coming-soon"}              sem provedor — nada creditado
       {status:"credited", adsProgress, credits}  exibição completa
       {status:"incomplete"}               fechou antes / erro — nada
       {status:"busy"}                     já tem um anúncio aberto   */
  async function watchRewarded(){
    const p = provider();
    if(!p) return { status:"coming-soon" };
    if(watching) return { status:"busy" };
    watching = true;
    try{
      const outcome = await new Promise(resolve=>{
        let settled = false;
        const done = v => { if(!settled){ settled = true; resolve(v); } };
        try{
          p.showRewarded({
            onRewarded: ()=>done("rewarded"),
            onDismissed: ()=>done("dismissed"),
            onError: ()=>done("error")
          });
        }catch(e){ done("error"); }
      });
      if(outcome !== "rewarded") return { status:"incomplete" };
      // Exibição completa CONFIRMADA pelo provedor: só agora credita.
      if(!(window.TQ_AUTH && TQ_AUTH.registerRewardedNickAd))
        return { status:"incomplete" };
      const r = await TQ_AUTH.registerRewardedNickAd();
      if(!r || r.ok === false) return { status:"incomplete" };
      return { status:"credited",
               adsProgress: r.ads_progress, credits: r.credits };
    }finally{
      watching = false;
    }
  }

  window.TQ_REWARDED = { available, watchRewarded };
})();
