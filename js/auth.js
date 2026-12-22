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

  function emit(){ listeners.forEach(fn=>{ try{ fn(user, profile); }catch(e){} }); renderBar(); syncLocalName(); }
  function syncLocalName(){
    if(!profile || !profile.display_name) return;
    try{
      const p = JSON.parse(localStorage.getItem("tq_player") || "{}");
      if(p.name !== profile.display_name){ p.name = profile.display_name; localStorage.setItem("tq_player", JSON.stringify(p)); }
    }catch(e){}
    const input = $("#player-name"); if(input) input.value = profile.display_name;
  }

  function renderBar(){
    const bar = $("#auth-bar"); if(!bar) return;
    if(user && profile){
      bar.innerHTML = `<div class="auth-user">
        ${profile.avatar_url?`<img class="auth-avatar" src="${esc(profile.avatar_url)}" alt="" width="40" height="40" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:`<span class="auth-avatar auth-avatar-fallback">${esc((profile.display_name||"?").slice(0,1).toUpperCase())}</span>`}
        <span class="auth-hello">Olá, <strong>${esc(profile.display_name)}</strong><br><span class="muted small">pontuação salva na sua conta</span></span>
        <button class="auth-btn secondary" id="auth-signout">Sair</button></div>`;
      $("#auth-signout").onclick = signOut;
    } else {
      bar.innerHTML = `<div class="auth-user">
        <button class="auth-btn google" id="auth-signin"><span class="g">G</span> Entrar com Google</button>
        <span class="muted small">Entre para salvar sua pontuação no ranking com a sua conta. Sem entrar, dá pra jogar normal.</span></div>`;
      $("#auth-signin").onclick = signIn;
    }
  }

  async function ensureProfile(){
    if(!client || !user) { profile = null; return; }
    const meta = user.user_metadata || {};
    const fallbackName = (meta.full_name || meta.name || (user.email||"Jogador").split("@")[0] || "Jogador").slice(0,24);
    // Cria o perfil na primeira entrada (trigger no banco também faz isso;
    // aqui é a garantia pelo front). ignoreDuplicates: nunca sobrescreve
    // um nome que o jogador já editou.
    await client.from("profiles").upsert(
      { id:user.id, display_name:fallbackName, avatar_url:meta.avatar_url || meta.picture || null },
      { onConflict:"id", ignoreDuplicates:true });
    const { data } = await client.from("profiles").select("id,display_name,avatar_url").eq("id", user.id).single();
    profile = data || { id:user.id, display_name:fallbackName, avatar_url:null };
  }

  let signingIn = false;
  async function signIn(){
    if(signingIn) return;
    signingIn = true;
    const btn = $("#auth-signin");
    if(btn){ btn.disabled = true; btn.setAttribute("aria-busy","true"); }
    if(!configured || !client){
      signingIn = false;
      if(btn){ btn.disabled = false; btn.removeAttribute("aria-busy"); }
      alert("Login com Google ainda não foi configurado neste endereço. O jogo funciona sem login por enquanto.");
      return;
    }
    const { error } = await client.auth.signInWithOAuth({
      provider:"google",
      options:{ redirectTo: location.origin + location.pathname + location.search }
    });
    if(error){ signingIn = false; if(btn){ btn.disabled = false; btn.removeAttribute("aria-busy"); } alert("Não consegui abrir o login do Google: " + error.message); }
  }
  async function signOut(){
    const btn = $("#auth-signout");
    if(btn && btn.disabled) return;
    if(btn) btn.disabled = true;
    if(client) await client.auth.signOut();
    user = null; profile = null; emit();
    if(window.TQ_refreshRanking) window.TQ_refreshRanking();
  }

  async function rename(name){
    name = String(name||"").trim().slice(0,24);
    if(!name) throw new Error("Nome vazio");
    if(!client || !user) return null;
    const { data, error } = await client.from("profiles")
      .update({ display_name:name, updated_at:new Date().toISOString() })
      .eq("id", user.id).select("id,display_name,avatar_url").single();
    if(error) throw error;
    profile = data; emit();
    if(window.TQ_refreshRanking) window.TQ_refreshRanking();
    return profile;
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
    let q = client.from(geral ? "ranking_geral" : "ranking_daily")
      .select("user_id,display_name,avatar_url,score")
      .eq("currency", currency).order("score",{ascending:false}).limit(20);
    if(!geral) q = q.eq("play_date", playDate);
    const { data, error } = await q;
    if(error) return null;
    return (data||[]).map(r=>({ name:r.display_name, score:r.score,
      avatar:r.avatar_url, me: !!(user && r.user_id === user.id) }));
  }

  const ready = (async ()=>{
    renderBar();
    if(!configured || !window.supabase) return;
    client = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
    const { data } = await client.auth.getSession();
    user = data && data.session ? data.session.user : null;
    await ensureProfile(); emit();
    client.auth.onAuthStateChange(async (_event, session)=>{
      user = session ? session.user : null;
      await ensureProfile(); emit();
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
    const { data, error } = await client.from("ranking_weekly")
      .select("user_id,display_name,avatar_url,score,theme")
      .eq("currency", currency).eq("week_key", weekKey)
      .order("score",{ascending:false}).limit(20);
    if(error) return null;
    return (data||[]).map(r=>({ name:r.display_name, score:r.score, avatar:r.avatar_url,
      theme:r.theme, me: !!(user && r.user_id === user.id) }));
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
    signIn, signOut, rename, saveDaily, fetchRanking, getClient, fetchMyStats, saveMyStats, saveWeekly, fetchWeekly, myWeekly, accountTotals
  };
  document.addEventListener("DOMContentLoaded", renderBar);
})();
