"use strict";
/* Tá Quanto? — convite de login na primeira visita.
   Cartão pequeno, sem bloquear o jogo. Usa o login que já existe
   (TQ_AUTH.signIn); não cria fluxo novo.
   Regras: só pra quem está deslogado; dispensou ou tentou entrar,
   fica 30 dias sem ver; se o login não responder, frase curta e fecha. */
(function(){
  const KEY = "tq_login_convite";
  const PRAZO = 30*24*3600*1000;
  const FALHA = "Login volta já — dá pra jogar sem entrar, seu progresso de hoje fica neste aparelho.";
  const CFG = window.TQ_CONFIG || {};

  function dispensadoHa(agora){
    try{ const t = Number(localStorage.getItem(KEY)); return t > 0 && agora - t < PRAZO; }
    catch(e){ return false; }
  }
  function dispensar(){ try{ localStorage.setItem(KEY, String(Date.now())); }catch(e){} }
  /* Sessão guardada conta como logado mesmo se o Supabase não carregou. */
  function temSessao(){
    if(window.TQ_AUTH && TQ_AUTH.loggedIn) return true;
    try{
      for(let i=0;i<localStorage.length;i++)
        if(/^sb-.+-auth-token$/.test(localStorage.key(i))) return true;
    }catch(e){}
    return false;
  }

  /* O login redireciona a página inteira: se estiver quebrado, a pessoa
     cairia numa tela de erro. Por isso a checagem vem ANTES. */
  async function loginDisponivel(){
    if(CFG.GOOGLE_LOGIN_ATIVO !== true) return false;
    if(!CFG.SUPABASE_URL || !window.TQ_AUTH || navigator.onLine === false) return false;
    const corta = new AbortController();
    const t = setTimeout(()=>corta.abort(), 4000);
    try{
      const r = await fetch(CFG.SUPABASE_URL + "/auth/v1/settings",
        { headers:{ apikey:CFG.SUPABASE_ANON_KEY }, signal:corta.signal });
      if(!r.ok) return false;
      const j = await r.json();
      return !!(j && j.external && j.external.google);
    }catch(e){ return false; }
    finally{ clearTimeout(t); }
  }

  let card = null;
  function fechar(){ if(card){ card.remove(); card = null; } }

  function abrir(){
    if(card) return;
    card = document.createElement("div");
    card.className = "tq-convite";
    card.setAttribute("role","dialog");
    card.setAttribute("aria-labelledby","tq-convite-titulo");
    card.setAttribute("aria-describedby","tq-convite-texto");
    card.innerHTML =
      '<button type="button" class="tq-convite-x" aria-label="Fechar">×</button>' +
      '<h2 id="tq-convite-titulo">Salve seu progresso</h2>' +
      '<p id="tq-convite-texto">Entre para guardar seu histórico de partidas, sua sequência 🔥 e seu lugar no ranking.</p>' +
      '<button type="button" class="tq-convite-google">' +
        '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48">' +
          '<path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.5 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z"/>' +
          '<path fill="#4285F4" d="M47 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.3 38 47 31.9 47 24.6z"/>' +
          '<path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C1 16.5 0 20.1 0 24s1 7.5 2.6 10.8l7.9-6.2z"/>' +
          '<path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.2C6.5 42.6 14.6 48 24 48z"/>' +
        '</svg>Continuar com Google</button>' +
      '<button type="button" class="tq-convite-nao">Agora não</button>' +
      '<p class="tq-convite-legal">Ao entrar, vale a <a href="privacidade.html">Política de Privacidade</a>.</p>' +
      '<p class="tq-convite-aviso" role="status"></p>';
    document.body.appendChild(card);
    const recusar = ()=>{ dispensar(); fechar(); };
    card.querySelector(".tq-convite-x").onclick = recusar;
    card.querySelector(".tq-convite-nao").onclick = recusar;
    card.addEventListener("keydown", e=>{ if(e.key === "Escape") recusar(); });
    card.querySelector(".tq-convite-google").onclick = entrar;
  }

  async function entrar(){
    const botao = card && card.querySelector(".tq-convite-google");
    if(!botao || botao.disabled) return;
    botao.disabled = true; botao.setAttribute("aria-busy","true");
    dispensar(); /* tentou, deu certo ou não: sem repetir convite */
    let ok = false;
    try{ ok = await loginDisponivel() && await TQ_AUTH.signIn({ silencioso:true }) !== false; }
    catch(e){ ok = false; }
    if(ok || !card) return; /* ok: o navegador está indo pro Google */
    card.classList.add("falhou");
    card.querySelector(".tq-convite-aviso").textContent = FALHA;
    setTimeout(fechar, 4500);
  }

  /* Espera o jogo estar na tela e a pessoa livre (sem digitar e sem
     o aviso de cookies por cima) antes de mostrar. */
  function livre(){
    const jogo = document.querySelector("#screen");
    const carregou = jogo && jogo.querySelector("input, button, .reveal, .opt, a.btn");
    const digitando = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement||{}).tagName || "")
      && document.activeElement.value;
    const cookies = document.querySelector("#tq-cookie-banner:not([hidden])");
    const escolheu = !window.TQ_CONSENT || !!TQ_CONSENT.read();
    /* só conta modal realmente na tela (o painel de perfil fica no DOM, escondido) */
    const outroModal = [...(document.querySelectorAll ? document.querySelectorAll('[aria-modal="true"]') : [])]
      .some(m => m.checkVisibility ? m.checkVisibility({ visibilityProperty:true, opacityProperty:true }) : m.offsetParent);
    return !!(carregou && !digitando && !cookies && escolheu && !outroModal);
  }

  async function iniciar(){
    if(dispensadoHa(Date.now())) return;
    try{ if(window.TQ_AUTH) await TQ_AUTH.ready; }catch(e){}
    if(temSessao()) return;
    if(window.TQ_AUTH && TQ_AUTH.onChange) TQ_AUTH.onChange(u=>{ if(u) fechar(); });
    let seguidas = 0;
    const relogio = setInterval(()=>{
      if(temSessao() || dispensadoHa(Date.now())) return clearInterval(relogio);
      seguidas = livre() ? seguidas + 1 : 0;
      if(seguidas >= 3){ clearInterval(relogio); abrir(); } /* ~1,5 s de jogo visível */
    }, 500);
  }

  window.TQ_CONVITE = { abrir, fechar };
  if(document.readyState === "complete") iniciar();
  else window.addEventListener("load", iniciar);
})();
