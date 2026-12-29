"use strict";
/* Tá Quanto? — consentimento de cookies (LGPD).
   Regras:
   - Cookies/armazenamento do próprio jogo (progresso, nick, moeda,
     sessão de login) são necessários pro jogo funcionar: não pedem
     aceite, mas estão declarados na Política de Privacidade.
   - Cookies de PUBLICIDADE (Google AdSense) só ligam depois do
     aceite explícito aqui. Sem aceite (ou na recusa), o script do
     AdSense nem é carregado — ver a trava em initAds (js/app.js).
   - A escolha fica salva neste aparelho (localStorage tq_consent_v1)
     e pode ser mudada a qualquer momento pelo botão "Cookies" no
     rodapé, que reabre este aviso.
   - O aviso só aparece depois que a página renderiza (nunca por
     cima do carregamento) e some assim que a pessoa escolhe. */
(function(){
  const KEY = "tq_consent_v1";
  function read(){
    try{ const v = JSON.parse(localStorage.getItem(KEY) || "null");
      return (v && typeof v.ads === "boolean") ? v : null;
    }catch(e){ return null; }
  }
  function save(ads){
    const v = { ads: !!ads, ts: new Date().toISOString() };
    try{ localStorage.setItem(KEY, JSON.stringify(v)); }catch(e){}
    try{ window.dispatchEvent(new CustomEvent("tq:consent", { detail: v })); }catch(e){}
    return v;
  }
  function allowsAds(){ const v = read(); return !!(v && v.ads); }

  let banner = null;
  function ensureBanner(){
    if(banner) return banner;
    banner = document.createElement("div");
    banner.id = "tq-cookie-banner";
    banner.className = "tq-cookie-banner";
    banner.setAttribute("role", "region");
    banner.setAttribute("aria-label", "Aviso de cookies");
    banner.hidden = true;
    banner.innerHTML =
      '<p class="tq-cookie-text">A gente guarda seu progresso neste aparelho ' +
      '(cookies do jogo) e, <strong>só com a sua permissão</strong>, usa cookies ' +
      'de publicidade do Google AdSense. Sem permissão, nenhum anúncio com ' +
      'cookie é carregado. Detalhes na <a href="privacidade.html">Política de ' +
      'Privacidade</a>.</p>' +
      '<div class="tq-cookie-actions">' +
      '<button type="button" class="tq-cookie-btn primary" id="tq-cookie-accept">Aceitar publicidade</button>' +
      '<button type="button" class="tq-cookie-btn" id="tq-cookie-essential">Só o necessário</button>' +
      '</div>';
    document.body.appendChild(banner);
    banner.querySelector("#tq-cookie-accept").addEventListener("click", ()=>{ save(true); hide(); });
    banner.querySelector("#tq-cookie-essential").addEventListener("click", ()=>{ save(false); hide(); });
    return banner;
  }
  function show(focusFirst){
    const b = ensureBanner();
    b.hidden = false;
    if(focusFirst){ const btn = b.querySelector("#tq-cookie-accept"); if(btn) btn.focus(); }
  }
  function hide(){ if(banner) banner.hidden = true; }
  function open(){ show(true); }

  window.TQ_CONSENT = { allowsAds, open, read };

  // Botões "Cookies" do rodapé (qualquer página) reabrem o aviso.
  document.addEventListener("click", e=>{
    const t = e.target && e.target.closest ? e.target.closest("[data-cookie-prefs]") : null;
    if(t){ e.preventDefault(); open(); }
  });

  // Primeira visita (sem escolha salva): mostra depois do conteúdo.
  function boot(){ if(!read()) show(false); }
  if(document.readyState === "complete") setTimeout(boot, 600);
  else window.addEventListener("load", ()=>setTimeout(boot, 600));
})();
