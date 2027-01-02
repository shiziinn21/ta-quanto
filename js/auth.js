"use strict";
/* Tá Quanto? — login com Google (Supabase Auth) + perfil/ranking por conta.
   Fonte única do nome: public.profiles.display_name. Renomear atualiza o
   perfil e o ranking (que lê via views ranking_daily/ranking_geral) passa a
   mostrar o nome novo em todo lugar, sem cópia velha.
   Sem Supabase configurado ou sem provedor Google ativo, o jogo funciona
   normalmente sem login — só o botão avisa que falta configurar. */
(function(){
  const CFG = window.TQ_CONFIG || {};
  const configured = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
  let client = null, user = null, profile = null;
  const listeners = [];
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const cleanName = v => [...String(v ?? "")
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,"")
    .replace(/\s+/g," ").trim()].slice(0,24).join("").trim();
  const safeAvatar = u => {
    try{ const url = new URL(String(u ?? "")); return url.protocol==="https:" ? url.href : ""; }
    catch(e){ return ""; }
  };

  function emit(){ listeners.forEach(fn=>{ try{ fn(user, profile); }catch(e){} });
    renderBar(); syncLocalName();
    if(window.TQ_refreshProfileButton) TQ_refreshProfileButton(); }
  function syncLocalName(){
    if(!profile || !profile.display_name) return;
    try{
      const p = JSON.parse(localStorage.getItem("tq_player") || "{}");
      if(p.name !== profile.display_name){ p.name = profile.display_name; localStorage.setItem("tq_player", JSON.stringify(p)); }
    }catch(e){}
    const input = $("#nick-input");
    if(input && document.activeElement !== input) input.value = profile.display_name;
  }

  /* Login só depois da 1ª rodada: quem chega joga sem cadastro e
     sem pedido de Google na primeira tela. O convite ("salva seu
     foguinho") aparece no resultado da rodada do dia e, daí em
     diante, nesta barra. Logado, a barra some (perfil mora no topo). */
  function hasCompletedDaily(){
    try{
      for(let i=0;i<localStorage.length;i++){
        const k = localStorage.key(i);
        if(k && /^tq_daily_[A-Z]{3}_\d{4}-\d{2}-\d{2}$/.test(k)){
          const v = JSON.parse(localStorage.getItem(k) || "null");
          if(v && v.done) return true;
        }
      }
    }catch(e){}
    return false;
  }
  function renderBar(){
    const bar = $("#auth-bar"); if(!bar) return;
    if(!user && !hasCompletedDaily()){ bar.innerHTML = ""; return; }
    if(user && profile){
      const avatar = safeAvatar(profile.avatar_url);
      const displayName = cleanName(profile.display_name) || "Jogador";
      const avatarHtml = window.TQ_avatarHtml
        ? TQ_avatarHtml({name:displayName, avatarUrl:avatar,
            icon:window.TQ_currentAvatarIcon ? TQ_currentAvatarIcon() : profile.avatar_icon,
            size:40, className:"auth-avatar"})
        : (avatar?`<img class="auth-avatar" src="${esc(avatar)}" alt="" width="40" height="40" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.visibility='hidden'">`:`<span class="auth-avatar auth-avatar-fallback">${esc(displayName.slice(0,1).toUpperCase())}</span>`);
      bar.innerHTML = `<div class="auth-user">
        ${avatarHtml}
        <span class="auth-hello">Olá, <strong>${esc(displayName)}</strong><br><span class="muted small">pontuação salva na sua conta</span></span>
        <button class="auth-btn secondary" id="auth-signout">Sair</button></div>`;
      $("#auth-signout").onclick = signOut;
    } else {
      bar.innerHTML = `<div class="auth-user">
        <button class="auth-btn google" id="auth-signin"><span class="g" aria-hidden="true">G</span> Entrar com Google</button>
        <span class="muted small">Salva seu foguinho, seu nick único e sua pontuação na conta. Sem entrar, dá pra jogar normal. Ao entrar, vale a <a href="privacidade.html">Política de Privacidade</a>.</span></div>`;
      $("#auth-signin").onclick = signIn;
    }
  }

  async function ensureProfile(){
    if(!client || !user) { profile = null; return; }
    const meta = user.user_metadata || {};
    const fallbackName = cleanName(meta.full_name || meta.name ||
      (user.email||"Jogador").split("@")[0]) || "Jogador";
    // Cria o perfil na primeira entrada (trigger no banco também faz isso;
    // aqui é a garantia pelo front). ignoreDuplicates: nunca sobrescreve
    // um nome que o jogador já editou. Nick é único: se o nome do Google
    // já for de outra conta, tenta variações (Shi -> Shi2...) em vez de
    // quebrar o primeiro login.
    try{
      const candidates = [fallbackName,
        ...((window.TQ_MODOS && TQ_MODOS.nickSuggestions)
          ? TQ_MODOS.nickSuggestions(fallbackName) : [])];
      for(const cand of candidates){
        const { error } = await client.from("profiles").upsert(
          { id:user.id, display_name:cand,
            avatar_url:safeAvatar(meta.avatar_url || meta.picture) || null },
          { onConflict:"id", ignoreDuplicates:true });
        if(!error) break;
        if(!isNickTakenError(error)) break;
      }
      // avatar_icon pode não existir ainda (schema-perfil.sql não rodado):
      // tenta com a coluna e cai pra leitura sem ela, sem quebrar o login.
      // nick_changed_at/nick_change_credits/nick_ads_progress idem:
      // sem as colunas, a troca de nick degrada pra sessão (front).
      let { data, error } = await client.from("profiles")
        .select("id,display_name,avatar_url,avatar_icon,is_owner,nick_locked,nick_changed_at,nick_change_credits,nick_ads_progress").eq("id", user.id).maybeSingle();
      if(error){
        ({ data, error } = await client.from("profiles")
          .select("id,display_name,avatar_url,avatar_icon,is_owner,nick_locked").eq("id", user.id).maybeSingle());
      }
      if(error){
        ({ data, error } = await client.from("profiles")
          .select("id,display_name,avatar_url,avatar_icon").eq("id", user.id).maybeSingle());
      }
      if(error){
        ({ data } = await client.from("profiles")
          .select("id,display_name,avatar_url").eq("id", user.id).maybeSingle());
      }
      profile = data || { id:user.id, display_name:fallbackName, avatar_url:null };
    }catch(e){
      profile = { id:user.id, display_name:fallbackName, avatar_url:null };
    }
  }

  let signingIn = false;
  /* opts.silencioso: quem chamou mostra o próprio aviso (convite de
     login); sem toast, e a falha volta como false. */
  async function signIn(opts){
    const quieto = !!(opts && opts.silencioso);
    if(signingIn) return;
    signingIn = true;
    const btn = $("#auth-signin");
    if(btn){ btn.disabled = true; btn.setAttribute("aria-busy","true"); }
    if(!configured || !client){
      signingIn = false;
      if(btn){ btn.disabled = false; btn.removeAttribute("aria-busy"); }
      if(quieto) return false;
      (window.TQ_toast||alert)("Login com Google ainda não foi configurado neste endereço. O jogo funciona sem login por enquanto.");
      return;
    }
    const { error } = await client.auth.signInWithOAuth({
      provider:"google",
      options:{ redirectTo: location.origin + location.pathname + location.search }
    });
    if(error){ signingIn = false; if(btn){ btn.disabled = false; btn.removeAttribute("aria-busy"); }
      if(quieto) return false;
      (window.TQ_toast||alert)(navigator.onLine===false
        ? "Você está offline. Confere a conexão e tenta entrar de novo."
        : "Não consegui abrir o login do Google agora. Tenta de novo em instantes — o jogo funciona sem login."); }
  }
  async function signOut(){
    const btn = $("#auth-signout");
    if(btn && btn.disabled) return;
    if(btn) btn.disabled = true;
    try{ if(client) await client.auth.signOut(); }catch(e){/* sai local mesmo assim */}
    user = null; profile = null; emit();
    /* Quem clicou em Sair não quer entrar de novo sozinho:
       o One Tap fica quieto nesta sessão do navegador. */
    try{ sessionStorage.setItem("tq_onetap_off","1"); }catch(e){}
    if(window.TQ_refreshRanking) window.TQ_refreshRanking();
  }

  /* ---------- Login automático (Google One Tap) ----------
     Ao abrir o site, se a pessoa já está conectada a uma conta
     Google no aparelho/navegador, o Google Identity Services
     oferece a entrada com um toque (ou automática, com auto_select)
     e o token entra no Supabase via signInWithIdToken — sem precisar
     caçar o botão "Entrar com Google", que continua como reserva.
     Visitante sem conta Google: nada aparece, joga normal.
     Silencioso por desenho: se o provedor Google do Supabase
     recusar (hoje ele responde 401 disabled_client — a ativação
     final depende da credencial OAuth da conta da empresa, ver
     supabase/AUTH-GOOGLE.md), o One Tap desiste sem erro na tela
     e o botão manual segue funcionando como sempre.
     O Client ID é identificador PÚBLICO (vai na URL de qualquer
     login Google); o segredo nunca passa pelo front. */
  const GOOGLE_CLIENT_ID = CFG.GOOGLE_CLIENT_ID ||
    "923953788217-s886d7ac7r17lrs721523kjf875vtumo.apps.googleusercontent.com";
  let oneTapStarted = false;
  function initOneTap(){
    if(oneTapStarted || user || !client || !GOOGLE_CLIENT_ID) return;
    try{ if(sessionStorage.getItem("tq_onetap_off")) return; }catch(e){}
    oneTapStarted = true;
    const start = ()=>{
      if(user || !(window.google && google.accounts && google.accounts.id)) return;
      try{
        google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          auto_select: true,
          cancel_on_tap_outside: true,
          callback: async resp=>{
            if(!resp || !resp.credential || user) return;
            try{
              const { error } = await client.auth.signInWithIdToken({
                provider: "google", token: resp.credential });
              if(error) return; /* provedor ainda não ativo: fica no manual */
              /* onAuthStateChange assume: perfil, barra e ranking. */
            }catch(e){/* idem: silêncio, botão manual é a reserva */}
          }
        });
        google.accounts.id.prompt();
      }catch(e){/* GSI indisponível: jogo segue sem login automático */}
    };
    if(window.google && google.accounts && google.accounts.id) start();
    else{
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true; s.defer = true;
      s.onload = start;
      s.onerror = ()=>{}; /* sem GSI, sem One Tap — e sem erro pro jogador */
      document.head.appendChild(s);
    }
  }

  /* ---------- Nick único, troca a cada 30 dias ou com anúncio -------
     Ninguém com o mesmo nick (case-insensitive): índice único em
     lower(display_name) no banco (schema-perfil.sql) + checagem aqui
     antes de salvar, pra mensagem ser clara e vir com sugestões.
     Primeira escolha é livre e grava nick_locked=true + o começo da
     contagem. Trocar depois: 1x a cada 30 dias, ou gastando 1 crédito
     (2 anúncios premiados assistidos inteiros = 1 crédito). A regra
     mora no trigger tq_guard_nick_change (banco) e em
     TQ_MODOS.nickChangeState (front) — os dois contam igual.
     Convidado/duelo com nome livre não passa por aqui — só a conta. */
  const nickKey = v => (window.TQ_MODOS && TQ_MODOS.nickKey)
    ? TQ_MODOS.nickKey(v)
    : String(v ?? "").replace(/\s+/g," ").trim().toLowerCase();
  function isNickTakenError(error){
    if(!error) return false;
    const msg = String(error.message || error.details || "");
    return error.code === "23505" ||
      /tq_profiles_display_name|duplicate key|unique/i.test(msg);
  }
  // true = livre (ou já é o meu), false = de outra conta, null = não deu pra checar.
  async function nickAvailable(name){
    name = cleanName(name);
    if(!name || !client) return null;
    if(profile && nickKey(profile.display_name) === nickKey(name)) return true;
    try{
      // ilike com % _ \ escapados = igualdade sem diferenciar caixa.
      const pattern = name.replace(/[\\%_]/g, "\\$&");
      const { data, error } = await client.from("profiles")
        .select("id,display_name").ilike("display_name", pattern).limit(5);
      if(error) return null;
      return !(data || []).some(r =>
        nickKey(r.display_name) === nickKey(name) && (!user || r.id !== user.id));
    }catch(e){ return null; }
  }
  async function freeNickSuggestions(name, max){
    const cands = (window.TQ_MODOS && TQ_MODOS.nickSuggestions)
      ? TQ_MODOS.nickSuggestions(name) : [];
    const free = [];
    for(const cand of cands){
      if(free.length >= (max || 3)) break;
      if(await nickAvailable(cand) !== false) free.push(cand);
    }
    return free;
  }
  async function nickTakenError(name){
    const err = new Error("Esse nick já existe, escolhe outro.");
    err.code = "nick-taken";
    err.suggestions = await freeNickSuggestions(name, 3).catch(()=>[]);
    return err;
  }

  function nickChangeState(){
    if(window.TQ_MODOS && TQ_MODOS.nickChangeState)
      return TQ_MODOS.nickChangeState(profile);
    return { canChange: !(profile && profile.nick_locked),
             reason: profile && profile.nick_locked ? "cooldown" : "first-choice",
             credits:0, adsProgress:0, adsNeeded:2, daysLeft:0, nextChangeAt:null };
  }
  function nickCooldownError(state){
    const days = state && state.daysLeft ? state.daysLeft : 30;
    const err = new Error(
      `Você já trocou de nick há pouco. A próxima troca libera em ${days} ${days===1?"dia":"dias"} — ou assistindo anúncios premiados.`);
    err.code = "nick-cooldown";
    err.state = state || nickChangeState();
    return err;
  }
  async function rename(name){
    name = cleanName(name);
    if(!name) throw new Error("Nome vazio");
    if(!client || !user) return null;
    if(profile && profile.display_name === name) return profile;
    // Troca de nick (não é a primeira escolha): só a cada 30 dias ou
    // com crédito de anúncio premiado. O banco reforça com trigger
    // (schema-perfil.sql: tq_guard_nick_change) — aqui é a mensagem.
    const firstChoice = !(profile && profile.nick_locked);
    const state = nickChangeState();
    if(!firstChoice && !state.canChange) throw nickCooldownError(state);
    if(await nickAvailable(name) === false) throw await nickTakenError(name);
    // Primeira escolha grava display_name + nick_locked=true juntos:
    // a partir daí valem os 30 dias (o trigger marca nick_changed_at).
    // Troca: manda só o nome — quem marca a data e consome o crédito
    // é o trigger, nunca o front.
    let { data, error } = await client.from("profiles")
      .update({ display_name:name, nick_locked:true, updated_at:new Date().toISOString() })
      .eq("id", user.id).select("id,display_name,avatar_url,avatar_icon,is_owner,nick_locked,nick_changed_at,nick_change_credits,nick_ads_progress").single();
    if(error && !isNickTakenError(error)){
      // Colunas novas ainda não existem (SQL não rodado): salva sem
      // elas — o front aplica a regra na sessão assim mesmo.
      ({ data, error } = await client.from("profiles")
        .update({ display_name:name, nick_locked:true, updated_at:new Date().toISOString() })
        .eq("id", user.id).select("id,display_name,avatar_url,avatar_icon,is_owner,nick_locked").single());
    }
    if(error && !isNickTakenError(error)){
      ({ data, error } = await client.from("profiles")
        .update({ display_name:name, updated_at:new Date().toISOString() })
        .eq("id", user.id).select("id,display_name,avatar_url").single());
    }
    // Corrida: alguém pegou o nick entre a checagem e o salvar —
    // o índice único barra e a mensagem continua a mesma.
    if(isNickTakenError(error)) throw await nickTakenError(name);
    // Banco em espera (front desatualizado): trigger recusou a troca.
    if(error && /nick em espera/i.test(String(error.message || "")))
      throw nickCooldownError(nickChangeState());
    if(error) throw error;
    // Espelha no front o que o trigger fez: nova data de troca e,
    // se a troca foi com crédito, um crédito a menos.
    const nowIso = new Date().toISOString();
    const spentCredit = !firstChoice && state.reason === "credit";
    profile = { ...(profile||{}), ...data, nick_locked:true,
      nick_changed_at: (data && data.nick_changed_at) || nowIso,
      nick_change_credits: (data && typeof data.nick_change_credits === "number")
        ? data.nick_change_credits
        : Math.max(0, (state.credits || 0) - (spentCredit ? 1 : 0)) };
    emit();
    if(window.TQ_refreshRanking) window.TQ_refreshRanking();
    return profile;
  }

  /* Crédito de anúncio premiado: registra UMA exibição completa já
     CONFIRMADA pelo provedor (quem chama é js/anuncios.js, dentro do
     onRewarded — nunca clique). O servidor conta: a cada 2 exibições,
     +1 crédito de troca de nick. Devolve o jsonb da RPC ou null. */
  async function registerRewardedNickAd(){
    if(!client || !user) return null;
    const { data, error } = await client.rpc("tq_register_rewarded_nick_ad");
    if(error) return null;
    if(data && profile){
      profile = { ...profile,
        nick_ads_progress: data.ads_progress,
        nick_change_credits: data.credits };
      emit();
    }
    return data;
  }

  /* Ícone de perfil (bichinho) na conta: id da grade ou 'google'.
     Se a coluna avatar_icon ainda não existe (schema-perfil.sql não
     rodado), guarda só localmente e devolve false — jogo não quebra. */
  async function setAvatarIcon(icon){
    const valid = window.TQ_MODOS && TQ_MODOS.normalizeAvatarIcon
      ? TQ_MODOS.normalizeAvatarIcon(icon) : null;
    if(!valid) return false;
    // Founder: só a conta marcada is_owner no banco usa.
    // (O trigger no schema-perfil.sql barra gravar sem ser dono.)
    if(valid === "criador" && !(profile && profile.is_owner)) return false;
    if(profile) profile = { ...profile, avatar_icon:valid };
    emit();
    if(!client || !user) return false;
    const { error } = await client.from("profiles")
      .update({ avatar_icon:valid, updated_at:new Date().toISOString() })
      .eq("id", user.id);
    if(window.TQ_refreshRanking) TQ_refreshRanking();
    return !error;
  }

  /* Salva a rodada diária na conta (uma linha por conta/moeda/dia;
     rejogar no mesmo dia atualiza a mesma linha). */
  async function saveDaily(score, currency, playDate){
    if(!client || !user) return false;
    const { error } = await client.from("daily_results").upsert(
      { user_id:user.id, player_name:profile?profile.display_name:"Jogador",
        currency, play_date:playDate, score },
      { onConflict:"user_id,currency,play_date" });
    if(error) throw error;
    return true;
  }

  /* Ranking lendo o nome do profiles (view), nunca de cópia antiga. */
  async function fetchRanking(currency, playDate, geral){
    if(!client) return null;
    const run = cols => {
      let q = client.from(geral ? "ranking_geral" : "ranking_daily")
        .select(cols)
        .eq("currency", currency).order("score",{ascending:false}).limit(20);
      if(!geral) q = q.eq("play_date", playDate);
      return q;
    };
    let { data, error } = await run("user_id,display_name,avatar_url,avatar_icon,score");
    if(error) ({ data, error } = await run("user_id,display_name,avatar_url,score"));
    if(error) return null;
    return (data||[]).map(r=>({ name:r.display_name, score:r.score,
      avatar:r.avatar_url, icon:r.avatar_icon,
      me: !!(user && r.user_id === user.id) }));
  }

  const ready = (async ()=>{
    renderBar();
    if(!configured || !window.supabase) return;
    client = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
    const { data } = await client.auth.getSession();
    user = data && data.session ? data.session.user : null;
    await ensureProfile(); emit();
    if(!user) initOneTap();
    let authSeq = 0;
    client.auth.onAuthStateChange(async (_event, session)=>{
      const seq = ++authSeq;
      user = session ? session.user : null;
      await ensureProfile();
      if(seq!==authSeq) return;
      emit();
      if(window.TQ_refreshRanking) window.TQ_refreshRanking();
    });
  })().catch(()=>{ renderBar(); });

  /* Acesso ao client para os novos modos (semana/stats/relâmpago):
     as chamadas passam pelo token da sessão, então o RLS enxerga o dono. */
  function getClient(){ return client; }
  async function fetchMyStats(){
    if(!client || !user) return null;
    const { data, error } = await client.from("player_stats").select("*").eq("user_id", user.id).maybeSingle();
    return error ? null : data;
  }
  async function saveMyStats(stats){
    if(!client || !user) return false;
    const { error } = await client.from("player_stats").upsert(
      { user_id:user.id, ...stats, updated_at:new Date().toISOString() }, { onConflict:"user_id" });
    if(error) throw error;
    return true;
  }
  async function saveWeekly(score, currency, weekKey, theme){
    if(!client || !user) return false;
    const { error } = await client.from("weekly_results").upsert(
      { user_id:user.id, player_name:profile?profile.display_name:"Jogador",
        currency, week_key:weekKey, theme, score },
      { onConflict:"user_id,currency,week_key" });
    if(error) throw error;
    return true;
  }
  async function fetchWeekly(currency, weekKey){
    if(!client) return null;
    const run = cols => client.from("ranking_weekly")
      .select(cols)
      .eq("currency", currency).eq("week_key", weekKey)
      .order("score",{ascending:false}).limit(20);
    let { data, error } = await run("user_id,display_name,avatar_url,avatar_icon,score,theme");
    if(error) ({ data, error } = await run("user_id,display_name,avatar_url,score,theme"));
    if(error) return null;
    return (data||[]).map(r=>({ name:r.display_name, score:r.score, avatar:r.avatar_url,
      icon:r.avatar_icon, theme:r.theme, me: !!(user && r.user_id === user.id) }));
  }
  async function myWeekly(currency, weekKey){
    if(!client || !user) return null;
    const { data, error } = await client.from("weekly_results").select("score,theme")
      .eq("user_id", user.id).eq("currency", currency).eq("week_key", weekKey).maybeSingle();
    return error ? null : data;
  }
  async function accountTotals(){
    if(!client || !user) return null;
    const [daily, weekly] = await Promise.all([
      client.from("daily_results").select("score").eq("user_id", user.id),
      client.from("weekly_results").select("score").eq("user_id", user.id).then(r=>r, ()=>({data:[]}))
    ]);
    const sum = rows => (rows||[]).reduce((a,r)=>a+(r.score||0),0);
    return { dailyRounds:(daily.data||[]).length,
             totalPoints: sum(daily.data) + sum(weekly && weekly.data) };
  }

  window.TQ_AUTH = {
    ready,
    get user(){ return user; },
    get profile(){ return profile; },
    get loggedIn(){ return !!user; },
    displayName(){ return profile ? profile.display_name : ""; },
    accessToken(){ return null; }, // supabase-js cuida do token nas chamadas dele
    onChange(fn){ listeners.push(fn); },
    signIn, signOut, rename, refreshBar:renderBar, hasCompletedDaily, nickAvailable, nickChangeState, registerRewardedNickAd, setAvatarIcon, saveDaily, fetchRanking, getClient, fetchMyStats, saveMyStats, saveWeekly, fetchWeekly, myWeekly, accountTotals
  };
  document.addEventListener("DOMContentLoaded", renderBar);
})();
