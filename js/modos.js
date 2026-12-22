"use strict";
/* Tá Quanto? — novos modos: desafio da semana, duelo relâmpago,
   história do preço, perfil (nível/título/conquistas) e compartilhar
   resultado com imagem. Lógica pura em js/modos-core.js (window.TQ_MODOS).
   Reusa globais do app.js: catalog, currency, CUR, fmt, scoreFor, bandFor,
   productCard, revealHtml, guessFormHtml, bindGuess, dotsHtml, store,
   player, savePlayer, sb, sbOn, initAds, setMode, shareText, esc, $. */
(function(){
  const M = window.TQ_MODOS;
  if(!M) return;

  /* ---------- Estatísticas / conquistas ---------- */
  function localStats(){
    return store.get("stats", {totalGuesses:0, closeGuesses:0, duelWins:0, duelPlayed:0,
      flashWins:0, flashPlayed:0, weeklyWins:0, dailyRounds:0});
  }
  function saveLocalStats(s){ store.set("stats", s); }
  let statsSyncTimer = null;
  function syncStatsToAccount(){
    if(!(window.TQ_AUTH && TQ_AUTH.loggedIn && TQ_AUTH.saveMyStats)) return;
    clearTimeout(statsSyncTimer);
    statsSyncTimer = setTimeout(async ()=>{
      try{
        const remote = await TQ_AUTH.fetchMyStats();
        const local = localStats();
        const merged = {
          total_guesses: Math.max(local.totalGuesses||0, remote?remote.total_guesses||0:0),
          close_guesses: Math.max(local.closeGuesses||0, remote?remote.close_guesses||0:0),
          duel_wins: Math.max(local.duelWins||0, remote?remote.duel_wins||0:0),
          duel_played: Math.max(local.duelPlayed||0, remote?remote.duel_played||0:0),
          flash_wins: Math.max(local.flashWins||0, remote?remote.flash_wins||0:0),
          flash_played: Math.max(local.flashPlayed||0, remote?remote.flash_played||0:0),
          best_streak: Math.max(player().bestStreak||0, remote?remote.best_streak||0:0),
          weekly_wins: Math.max(local.weeklyWins||0, remote?remote.weekly_wins||0:0),
          total_points: Math.max(player().totalPoints||0, remote?remote.total_points||0:0),
          daily_rounds: Math.max(local.dailyRounds||0, remote?remote.daily_rounds||0:0)
        };
        await TQ_AUTH.saveMyStats(merged);
        saveLocalStats({ totalGuesses:merged.total_guesses, closeGuesses:merged.close_guesses,
          duelWins:merged.duel_wins, duelPlayed:merged.duel_played, flashWins:merged.flash_wins,
          flashPlayed:merged.flash_played, weeklyWins:merged.weekly_wins,
          dailyRounds: local.dailyRounds||0 });
        renderProfile();
      }catch(e){/* stats são bônus; jogo não quebra */}
    }, 600);
  }
  window.TQ_recordGuess = function(guessCents, priceCents){
    const s = localStats();
    s.totalGuesses = (s.totalGuesses||0) + 1;
    if(priceCents && Math.abs(guessCents-priceCents)/priceCents <= 0.05)
      s.closeGuesses = (s.closeGuesses||0) + 1;
    saveLocalStats(s);
    syncStatsToAccount();
  };
  window.TQ_recordDuelResult = function(duel, cPts, gPts){
    const flag = "duel_counted_" + duel.code;
    if(store.get(flag,false)) return;
    const mine = (typeof myDuelRole==="function") ? myDuelRole(duel.code) : null;
    if(!mine) return; // só conta para quem jogou neste aparelho
    store.set(flag, true);
    const myPts = mine.role==="creator" ? cPts : gPts;
    const pl = player(); pl.totalPoints=(pl.totalPoints||0)+myPts; savePlayer(pl);
    const s = localStats();
    s.duelPlayed = (s.duelPlayed||0) + 1;
    const iWon = (mine.role==="creator" && cPts>gPts) || (mine.role==="guest" && gPts>cPts);
    if(iWon) s.duelWins = (s.duelWins||0) + 1;
    saveLocalStats(s);
    syncStatsToAccount();
    renderProfile();
  };

  /* ---------- Compartilhar resultado com imagem ---------- */
  function resultCanvas(opts){
    const W=1080, H=1350;
    const c = document.createElement("canvas"); c.width=W; c.height=H;
    const x = c.getContext("2d");
    x.fillStyle = "#000"; x.fillRect(0,0,W,H);
    x.strokeStyle = "#b4ff39"; x.lineWidth = 10; x.strokeRect(36,36,W-72,H-72);
    x.textAlign = "center";
    x.fillStyle = "#b4ff39"; x.font = "900 300px system-ui, Arial, sans-serif";
    x.fillText("?", W/2, 420);
    x.fillStyle = "#fff"; x.font = "900 92px system-ui, Arial, sans-serif";
    x.fillText("tá quanto?", W/2, 540);
    x.fillStyle = "#9a9a9a"; x.font = "600 46px system-ui, Arial, sans-serif";
    x.fillText(opts.modeLabel || "Resultado", W/2, 630);
    x.fillStyle = "#b4ff39"; x.font = "900 190px system-ui, Arial, sans-serif";
    x.fillText((opts.score||0).toLocaleString("pt-BR"), W/2, 850);
    x.fillStyle = "#fff"; x.font = "700 52px system-ui, Arial, sans-serif";
    x.fillText("de " + (opts.max||5000).toLocaleString("pt-BR") + " pontos", W/2, 930);
    const p = player();
    x.font = "600 48px system-ui, Arial, sans-serif"; x.fillStyle = "#d8d8d8";
    if(opts.subtitle) x.fillText(opts.subtitle, W/2, 1020);
    else if(p.streak) x.fillText("🔥 " + p.streak + (p.streak===1?" dia":" dias") + " seguidos", W/2, 1020);
    x.fillStyle = "#9a9a9a"; x.font = "600 42px system-ui, Arial, sans-serif";
    x.fillText("Quanto custa de verdade? Vem chutar também!", W/2, 1160);
    x.fillStyle = "#b4ff39"; x.font = "800 44px system-ui, Arial, sans-serif";
    x.fillText((CFG.SITE_URL || location.origin).replace(/^https?:\/\//,""), W/2, 1240);
    return c;
  }
  window.TQ_shareResult = function(opts){
    opts = opts || {};
    const canvas = resultCanvas(opts);
    const text = (opts.text || `Fiz ${(opts.score||0).toLocaleString("pt-BR")} pontos no Tá Quanto?`) +
      "\n" + (CFG.SITE_URL || location.origin);
    canvas.toBlob(async blob=>{
      if(!blob){ shareText([opts.text || "Joguei o Tá Quanto?"]); return; }
      const file = new File([blob], "ta-quanto-resultado.png", {type:"image/png"});
      if(!opts.downloadOnly && navigator.canShare && navigator.canShare({files:[file]})){
        try{ await navigator.share({files:[file], text}); return; }catch(e){ if(e && e.name==="AbortError") return; }
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "ta-quanto-resultado.png";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href), 4000);
      if(!opts.downloadOnly && navigator.clipboard)
        navigator.clipboard.writeText(text).then(()=>alert("Imagem baixada e texto copiado! Cola onde quiser.")).catch(()=>{});
    }, "image/png");
  };
  function shareButtonsHtml(idPrefix){
    return `<div class="share-row">
      <button class="btn" id="${idPrefix}-share">Compartilhar resultado</button>
      <button class="btn secondary" id="${idPrefix}-download">Baixar imagem</button></div>`;
  }
  function bindShareButtons(idPrefix, opts){
    const s = document.getElementById(idPrefix+"-share");
    const d = document.getElementById(idPrefix+"-download");
    if(s) s.onclick = ()=>TQ_shareResult(opts);
    if(d) d.onclick = ()=>TQ_shareResult({...opts, downloadOnly:true});
  }

  /* ---------- Perfil: nível, título, conquistas ---------- */
  async function profileData(){
    const p = player(), s = localStats();
    let totalPoints = p.totalPoints||0, dailyRounds = s.dailyRounds||0;
    try{
      let counted = 0;
      for(let i=0;i<localStorage.length;i++){
        const k = localStorage.key(i);
        if(k && /^tq_daily_[A-Z]{3}_\d{4}-\d{2}-\d{2}$/.test(k)){
          const v = JSON.parse(localStorage.getItem(k)||"null");
          if(v && v.done) counted++;
        }
      }
      dailyRounds = Math.max(dailyRounds, counted);
    }catch(e){}
    let remote = null;
    if(window.TQ_AUTH && TQ_AUTH.loggedIn){
      try{
        const [totals, stats] = await Promise.all([
          TQ_AUTH.accountTotals ? TQ_AUTH.accountTotals() : null,
          TQ_AUTH.fetchMyStats ? TQ_AUTH.fetchMyStats() : null
        ]);
        if(totals){ totalPoints = Math.max(totalPoints, totals.totalPoints||0);
                    dailyRounds = Math.max(dailyRounds, totals.dailyRounds||0); }
        remote = stats;
        if(remote && remote.total_points) totalPoints = Math.max(totalPoints, remote.total_points);
      }catch(e){}
    }
    const stats = {
      dailyRounds,
      bestStreak: Math.max(p.bestStreak||0, p.streak||0, remote?remote.best_streak||0:0),
      closeGuesses: Math.max(s.closeGuesses||0, remote?remote.close_guesses||0:0),
      totalGuesses: Math.max(s.totalGuesses||0, remote?remote.total_guesses||0:0),
      duelWins: Math.max(s.duelWins||0, remote?remote.duel_wins||0:0),
      flashWins: Math.max(s.flashWins||0, remote?remote.flash_wins||0:0),
      weeklyWins: Math.max(s.weeklyWins||0, remote?remote.weekly_wins||0:0),
      totalPoints
    };
    return { totalPoints, stats, level: M.levelFor(totalPoints),
             achievements: M.achievementsFor(stats) };
  }
  async function renderProfile(){
    const el = $("#profile"); if(!el) return;
    const logged = window.TQ_AUTH && TQ_AUTH.loggedIn;
    const data = await profileData();
    const lv = data.level;
    const head = logged && TQ_AUTH.profile
      ? `<div class="profile-head">${TQ_AUTH.profile.avatar_url?`<img src="${esc(TQ_AUTH.profile.avatar_url)}" alt="" width="52" height="52" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:""}
         <div><strong>${esc(TQ_AUTH.profile.display_name)}</strong><br>
         <span class="muted small">${data.totalPoints.toLocaleString("pt-BR")} pts acumulados na conta</span></div></div>`
      : `<p class="muted small">Entre com o Google para seu nível, título e medalhas ficarem salvos na sua conta. Jogando sem entrar, vale neste aparelho.</p>`;
    const progress = lv.nextTitle
      ? `<div class="progress"><i style="width:${Math.round((lv.progress0a1||0)*100)}%"></i></div>
         <div class="level-next">Faltam ${(lv.pointsToNext||0).toLocaleString("pt-BR")} pts para <strong style="color:#fff">${esc(lv.nextTitle)}</strong></div>`
      : `<div class="level-next">Nível máximo — você virou Lenda do Chute. 👑</div>`;
    el.innerHTML = `${head}
      <div class="level-line"><span class="level-icon">${esc(lv.icon||"🎯")}</span>
        <div><div class="level-title">${esc(lv.title)}</div>
        <div class="level-next">Nível ${lv.level} de ${M.LEVELS.length}</div></div></div>
      ${progress}
      <h3 style="margin:18px 0 4px">Medalhas</h3>
      <div class="ach-grid">${data.achievements.map(a=>`
        <div class="ach ${a.unlocked?"unlocked":"locked"}">
          <div class="ach-ico">${esc(a.icon)}</div>
          <div class="ach-title">${esc(a.title)}</div>
          <div class="ach-desc">${esc(a.description)}</div>
          <div class="ach-prog">${a.unlocked?"Desbloqueada ✅":`${Math.min(a.current,a.goal).toLocaleString("pt-BR")} / ${a.goal.toLocaleString("pt-BR")}`}</div>
        </div>`).join("")}</div>`;
  }
  window.TQ_renderProfile = renderProfile;

  /* ---------- Desafio da semana ---------- */
  function eligibleCategories(){
    const counts = {};
    catalog.forEach(p=>counts[p.category]=(counts[p.category]||0)+1);
    const big = Object.keys(counts).filter(c=>counts[c]>=8).sort();
    return big.length ? big : Object.keys(counts).sort();
  }
  async function renderWeekly(){
    const wk = M.weeklyProducts(catalog, new Date(), currency, 10);
    const products = wk.products;
    const localKey = "weekly_"+currency+"_"+wk.weekKey;
    const localDone = store.get(localKey, null);
    let accountDone = null, ranking = null;
    if(window.TQ_AUTH && TQ_AUTH.loggedIn && TQ_AUTH.myWeekly){
      try{ accountDone = await TQ_AUTH.myWeekly(currency, wk.weekKey); }catch(e){}
    }
    if(window.TQ_AUTH && TQ_AUTH.fetchWeekly){
      try{ ranking = await TQ_AUTH.fetchWeekly(currency, wk.weekKey); }catch(e){}
    }
    const done = accountDone || localDone;
    // Campeão da semana: se semana passada terminei em 1º, conta a medalha (uma vez).
    if(window.TQ_AUTH && TQ_AUTH.loggedIn && TQ_AUTH.fetchWeekly){
      try{
        const prevKey = M.isoWeekKey(new Date(Date.now()-7*864e5));
        const flag = "weekly_win_counted_"+currency+"_"+prevKey;
        if(!store.get(flag,false)){
          const prev = await TQ_AUTH.fetchWeekly(currency, prevKey);
          if(prev && prev.length && prev[0].me){
            store.set(flag,true);
            const st = localStats(); st.weeklyWins=(st.weeklyWins||0)+1;
            saveLocalStats(st); syncStatsToAccount();
          } else if(prev && prev.length){ store.set(flag,true); }
        }
      }catch(e){}
    }
    const rankHtml = ranking && ranking.length
      ? `<div class="week-rank"><h3>Ranking da semana</h3><table class="rank">
         <tr><th>#</th><th>Jogador</th><th>Pontos</th></tr>
         ${ranking.map((r,i)=>`<tr class="${r.me?"me":""}"><td>${["🥇","🥈","🥉"][i]||i+1}</td>
           <td>${r.avatar?`<img class="ravatar" src="${esc(r.avatar)}" alt="" width="24" height="24" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:""}${esc(r.name)}${r.me?' <span class="you">você</span>':""}</td>
           <td>${r.score.toLocaleString("pt-BR")}</td></tr>`).join("")}</table></div>`
      : `<p class="muted small" style="margin-top:12px">Ranking da semana: entre com o Google e seja o primeiro desta semana.</p>`;
    $("#screen").innerHTML = `<div class="card"><div class="mode-hero">
      <div class="mode-big">🏆</div><h2>Desafio da semana</h2>
      <p class="muted">Tema fechado da semana ${esc(wk.weekKey)} · ${products.length} produtos · uma tentativa valendo${window.TQ_AUTH&&TQ_AUTH.loggedIn?" na sua conta":""}. Depois dá pra treinar sem valer.</p>
      <div class="theme-badge">${esc(wk.theme)}</div>
      ${wk.completedWithOthers?'<p class="muted small">Tema com poucos produtos nesta moeda — completamos com outros para fechar a rodada.</p>':""}
      ${done?`<p>Você já fez <strong style="color:var(--lime)">${done.score.toLocaleString("pt-BR")} pts</strong> valendo nesta semana.</p>
        ${shareButtonsHtml("weekly")}
        <button class="btn secondary" id="weekly-train">Treinar sem valer</button>`
      :`<button class="btn" id="weekly-start">Jogar valendo</button>
        <button class="btn secondary" id="weekly-train">Treinar antes (sem valer)</button>`}
      ${rankHtml}</div></div>
      <div class="ad-slot" data-ad-slot="weekly">Publicidade</div>`;
    initAds();
    if(done) bindShareButtons("weekly", {modeLabel:`Desafio da semana · ${wk.theme}`,
      score:done.score, max:products.length*1000,
      text:`Fiz ${done.score.toLocaleString("pt-BR")} pts no Desafio da semana (${wk.theme}) do Tá Quanto?`});
    const start = document.getElementById("weekly-start");
    if(start) start.onclick = ()=>playWeekly(wk, products, true);
    document.getElementById("weekly-train").onclick = ()=>playWeekly(wk, products, false);
  }
  function playWeekly(wk, products, scoring){
    let i=0; const guesses=[];
    const step = ()=>{
      if(i>=products.length){ finishWeekly(wk, products, guesses, scoring); return; }
      const p = products[i];
      $("#screen").innerHTML = `<div class="card"><div class="muted small">🏆 Semana ${esc(wk.weekKey)} · ${esc(wk.theme)} · produto ${i+1} de ${products.length}${scoring?"":" · treino"}</div>
        ${dotsHtml(products.length,i)}${productCard(p)}${guessFormHtml("Chutar")}</div>`;
      bindGuess(g=>{
        guesses.push(g); i++;
        $("#screen").innerHTML = `<div class="card"><div class="cat">${esc(p.category)}</div><div class="pname">${esc(p.name)}</div>
          ${revealHtml(p,g)}<button class="btn" id="next">${i>=products.length?"Ver resultado":"Próximo produto"}</button></div>
          <div class="ad-slot" data-ad-slot="weekly-reveal">Publicidade</div>`;
        document.getElementById("next").onclick = step; initAds();
      }, {priceCents:p.priceCents, context:"weekly"});
    };
    step();
  }
  async function finishWeekly(wk, products, guesses, scoring){
    const score = guesses.reduce((s,g,j)=>s+scoreFor(g,products[j].priceCents),0);
    if(scoring){
      store.set("weekly_"+currency+"_"+wk.weekKey, {done:true, score, theme:wk.theme});
      const p = player(); p.totalPoints=(p.totalPoints||0)+score; savePlayer(p);
      if(window.TQ_AUTH && TQ_AUTH.loggedIn && TQ_AUTH.saveWeekly){
        try{ await TQ_AUTH.saveWeekly(score, currency, wk.weekKey, wk.theme); }catch(e){}
      }
      renderProfile();
    }
    $("#screen").innerHTML = `<div class="card"><div class="mode-hero"><div class="mode-big">🏆</div>
      <h2>${scoring?"Desafio da semana feito!":"Treino feito!"}</h2>
      <p class="muted">Tema <strong style="color:#fff">${esc(wk.theme)}</strong> · semana ${esc(wk.weekKey)}</p>
      <div class="bigq">${score.toLocaleString("pt-BR")} pts</div>
      <p class="muted">de ${(products.length*1000).toLocaleString("pt-BR")} possíveis${scoring?"":" · treino não conta no ranking"}</p></div>
      ${shareButtonsHtml("weekly")}
      <button class="btn secondary" id="weekly-back">Voltar ao desafio</button></div>
      <div class="ad-slot" data-ad-slot="weekly-result">Publicidade</div>`;
    initAds();
    bindShareButtons("weekly", {modeLabel:`Desafio da semana · ${wk.theme}`, score,
      max:products.length*1000,
      text:`Fiz ${score.toLocaleString("pt-BR")} pts no Desafio da semana (${wk.theme}) do Tá Quanto?`});
    document.getElementById("weekly-back").onclick = renderWeekly;
  }

  /* ---------- História do preço (série histórica, ano aleatório) ----------
     Cada item é o MESMO produto exato (mesma grama/tamanho/versão) com
     preços reais de vários anos, cada um com fonte. Na rodada sorteia
     produto + dois anos distintos da série: origem aparece com preço e
     fonte; destino (ano aleatório, qualquer direção) é o chute. */
  let historyItems = null;
  async function loadHistory(){
    if(historyItems) return historyItems;
    const r = await fetch("data/historia-precos.json");
    if(!r.ok) throw new Error("historia-precos.json não encontrado");
    const data = await r.json();
    const items = Array.isArray(data) ? data : (data.items || []);
    historyItems = items.filter(it=>it && Array.isArray(it.prices) && it.prices.length>=2);
    return historyItems;
  }
  function pickHistoryRound(items, count){
    const shuffled = [...items].sort(()=>Math.random()-0.5);
    return shuffled.slice(0, Math.min(count, shuffled.length)).map(item=>{
      const prices = [...item.prices].sort((a,b)=>a.year-b.year);
      let a = Math.floor(Math.random()*prices.length);
      let b = Math.floor(Math.random()*prices.length);
      while(b===a) b = Math.floor(Math.random()*prices.length);
      return { item, origin:prices[a], target:prices[b] };
    });
  }
  async function renderHistory(){
    let items;
    try{ items = await loadHistory(); }
    catch(e){
      $("#screen").innerHTML = `<div class="card" role="alert"><h2 style="margin-top:0">🕰️ História do preço</h2>
        <p class="muted">Não consegui carregar os preços históricos agora. Confere a internet e tenta de novo.</p>
        <button class="btn" id="history-retry">Tentar de novo</button></div>`;
      document.getElementById("history-retry").onclick = renderHistory;
      return;
    }
    const points = items.reduce((n,it)=>n+it.prices.length,0);
    const years = items.flatMap(it=>it.prices.map(p=>p.year));
    $("#screen").innerHTML = `<div class="card"><div class="mode-hero"><div class="mode-big">🕰️</div>
      <h2>História do preço</h2>
      <p class="muted">${items.length} produtos brasileiros, ${points} preços reais de ${Math.min(...years)} a ${Math.max(...years)}, todos com fonte. Cai um produto e dois anos: um aparece com o preço, o outro — <strong style="color:#fff">ano aleatório</strong> — é o seu chute. Mesmo produto, mesma grama/tamanho. Rodada de 5, em reais.</p>
      <button class="btn" id="history-start">Começar rodada</button></div></div>
      <div class="ad-slot" data-ad-slot="history">Publicidade</div>`;
    initAds();
    document.getElementById("history-start").onclick = ()=>{
      playHistory(pickHistoryRound(items,5), 0, []);
    };
  }
  function historyPriceBox(label, point){
    return `<div><div class="muted small">${esc(label)}</div><div class="hp">${fmt(point.priceCents,"BRL")}</div>
      <div class="source">${esc(point.source||"")}${point.sourceUrl?` · <a href="${esc(point.sourceUrl)}" target="_blank" rel="noopener nofollow">fonte</a>`:""}</div></div>`;
  }
  function playHistory(picks, i, guesses){
    if(i>=picks.length){
      const score = guesses.reduce((s,g,j)=>s+scoreFor(g, picks[j].target.priceCents),0);
      const p = player(); p.totalPoints=(p.totalPoints||0)+score; savePlayer(p); renderProfile();
      $("#screen").innerHTML = `<div class="card"><div class="mode-hero"><div class="mode-big">🕰️</div>
        <h2>História do preço feita!</h2><div class="bigq">${score.toLocaleString("pt-BR")} pts</div>
        <p class="muted">de ${(picks.length*1000).toLocaleString("pt-BR")} possíveis</p></div>
        ${shareButtonsHtml("history")}
        <button class="btn secondary" id="history-again">Jogar outra rodada</button></div>
        <div class="ad-slot" data-ad-slot="history-result">Publicidade</div>`;
      initAds();
      bindShareButtons("history", {modeLabel:"História do preço 🕰️", score, max:picks.length*1000,
        text:`Fiz ${score.toLocaleString("pt-BR")} pts na História do preço do Tá Quanto?`});
      document.getElementById("history-again").onclick = renderHistory;
      return;
    }
    const {item, origin, target} = picks[i];
    $("#screen").innerHTML = `<div class="card"><div class="muted small">🕰️ História do preço · produto ${i+1} de ${picks.length}</div>
      ${dotsHtml(picks.length,i)}
      <div class="cat">${esc(item.category||"História")}</div>
      ${item.imageUrl?`<img class="pimg" src="${esc(item.imageUrl)}" alt="${esc(item.name)}" width="800" height="600" loading="eager" fetchpriority="high" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">`:""}
      <div class="pname">${esc(item.name)}</div>
      ${item.note?`<p class="source">${esc(item.note)}</p>`:""}
      <div class="history-then"><div class="muted small">Em ${origin.year} custava</div>
        <div class="then-price">${fmt(origin.priceCents,"BRL")}</div>
        <div class="source">Fonte: ${esc(origin.source||"")}${origin.sourceUrl?` · <a href="${esc(origin.sourceUrl)}" target="_blank" rel="noopener nofollow">Ver fonte</a>`:""}</div></div>
      <div class="pname" style="text-align:center">Quanto custava em ${target.year}?</div>
      <div class="bigq" style="text-align:center">R$ ?</div>
      ${guessFormHtml("Chutar","BRL")}</div>`;
    bindGuess(g=>{
      guesses.push(g);
      const pts = scoreFor(g, target.priceCents);
      const ordered = [origin,target].sort((a,b)=>a.year-b.year);
      $("#screen").innerHTML = `<div class="card"><div class="cat">${esc(item.category||"História")}</div>
        <div class="pname">${esc(item.name)}</div>
        <div class="reveal" role="status" aria-live="polite"><div class="band">${bandFor(g,target.priceCents)} <span style="color:var(--lime)" aria-hidden="true">+${pts} pts</span><span class="sr-only">mais ${pts} pontos</span></div></div>
        <div class="history-reveal-grid">
          ${historyPriceBox("Em "+ordered[0].year, ordered[0])}
          ${historyPriceBox("Em "+ordered[1].year, ordered[1])}
        </div>
        <p class="source">Seu chute para ${target.year}: ${fmt(g,"BRL")}</p>
        <button class="btn" id="next">${i+1>=picks.length?"Ver resultado":"Próximo produto"}</button></div>
        <div class="ad-slot" data-ad-slot="history-reveal">Publicidade</div>`;
      document.getElementById("next").onclick = ()=>playHistory(picks, i+1, guesses);
      initAds();
    }, {cur:"BRL", priceCents:target.priceCents, context:"history"});
  }

  /* ---------- Duelo relâmpago (pessoa real, sem bot) ---------- */
  let flashTimer = null, flashState = null;
  function stopFlash(){ if(flashTimer){ clearInterval(flashTimer); flashTimer=null; } }
  window.TQ_stopFlash = stopFlash;
  let flashKeyCache = null;
  function flashKey(){
    if(!flashKeyCache)
      flashKeyCache = "p_" + Math.random().toString(36).slice(2,12) + Date.now().toString(36);
    return flashKeyCache;
  }
  function newFlashKey(){ flashKeyCache = null; return flashKey(); }
  function myName(){
    if(window.TQ_AUTH && TQ_AUTH.loggedIn && TQ_AUTH.profile) return TQ_AUTH.profile.display_name;
    return player().name || "";
  }
  function renderFlash(){
    stopFlash(); flashState = null;
    $("#screen").innerHTML = `<div class="card"><div class="mode-hero"><div class="mode-big">⚡</div>
      <h2>Duelo relâmpago</h2>
      <p class="muted">Um produto só, contra uma <strong style="color:#fff">pessoa aleatória de verdade</strong> (sem robô). Você entra na fila e, quando outra pessoa clicar também, vocês jogam em tempo real. Quem chegar mais perto ganha.</p></div>
      <label class="f" for="flash-name">Seu nome no relâmpago</label>
      <input type="text" id="flash-name" maxlength="24" placeholder="Ex.: Shi" style="font-size:20px" value="${esc(myName())}">
      <button class="btn" id="flash-go">⚡ Procurar adversário</button>
      <p class="muted small" id="flash-error" role="alert" style="color:#ff7a7a"></p></div>
      <div class="ad-slot" data-ad-slot="flash">Publicidade</div>`;
    initAds();
    document.getElementById("flash-go").onclick = startFlashSearch;
  }
  async function flashInsertQueue(name){
    const row = { player_key:flashKey(), player_name:name, currency, status:"waiting",
      user_id: (window.TQ_AUTH && TQ_AUTH.loggedIn && TQ_AUTH.user) ? TQ_AUTH.user.id : null,
      expires_at: new Date(Date.now()+90000).toISOString() };
    // upsert pela chave do aparelho: voltar pra fila reaproveita a linha
    const r = await fetch(CFG.SUPABASE_URL + "/rest/v1/flash_queue?on_conflict=player_key", {
      method:"POST",
      headers:{ apikey:CFG.SUPABASE_ANON_KEY,
        Authorization:"Bearer "+(await authToken() || CFG.SUPABASE_ANON_KEY),
        "Content-Type":"application/json",
        Prefer:"resolution=merge-duplicates,return=representation" },
      body: JSON.stringify(row)
    });
    if(!r.ok) throw new Error("fila "+r.status);
    return row;
  }
  async function authToken(){
    try{
      const client = window.TQ_AUTH && TQ_AUTH.getClient && TQ_AUTH.getClient();
      if(!client) return null;
      const { data } = await client.auth.getSession();
      return data && data.session ? data.session.access_token : null;
    }catch(e){ return null; }
  }
  async function flashFetch(path){
    const r = await fetch(CFG.SUPABASE_URL + "/rest/v1/" + path, {
      headers:{ apikey:CFG.SUPABASE_ANON_KEY,
        Authorization:"Bearer "+(await authToken() || CFG.SUPABASE_ANON_KEY) }
    });
    if(!r.ok) throw new Error("flash "+r.status);
    return r.json();
  }
  async function flashPatch(path, body){
    const r = await fetch(CFG.SUPABASE_URL + "/rest/v1/" + path, {
      method:"PATCH",
      headers:{ apikey:CFG.SUPABASE_ANON_KEY,
        Authorization:"Bearer "+(await authToken() || CFG.SUPABASE_ANON_KEY),
        "Content-Type":"application/json", Prefer:"return=representation" },
      body: JSON.stringify(body)
    });
    if(!r.ok) throw new Error("flash patch "+r.status);
    const t = await r.text(); return t ? JSON.parse(t) : [];
  }
  async function flashCreateMatch(partner){
    const product = catalog[Math.floor(Math.random()*catalog.length)];
    const match = { currency, product_slug:product.slug, price_cents:product.priceCents,
      player_a_key:flashKey(), player_b_key:partner.player_key,
      player_a_name:flashState.name, player_b_name:partner.player_name,
      player_a_user:(window.TQ_AUTH&&TQ_AUTH.loggedIn&&TQ_AUTH.user)?TQ_AUTH.user.id:null,
      player_b_user:partner.user_id||null, status:"playing" };
    const r = await fetch(CFG.SUPABASE_URL + "/rest/v1/flash_matches", {
      method:"POST",
      headers:{ apikey:CFG.SUPABASE_ANON_KEY,
        Authorization:"Bearer "+(await authToken() || CFG.SUPABASE_ANON_KEY),
        "Content-Type":"application/json", Prefer:"return=representation" },
      body: JSON.stringify(match)
    });
    if(!r.ok) throw new Error("match "+r.status);
    const rows = await r.json();
    return rows[0];
  }
  let flashStarting = false;
  async function startFlashSearch(){
    if(flashStarting) return;
    flashStarting = true;
    const goBtn = document.getElementById("flash-go");
    if(goBtn){ goBtn.disabled = true; goBtn.textContent = "Entrando na fila…"; }
    const nameInput = document.getElementById("flash-name");
    const name = (nameInput && nameInput.value.trim()) || myName() || "Jogador";
    const err = document.getElementById("flash-error");
    if(!sbOn()){
      flashStarting = false;
      if(goBtn){ goBtn.disabled = false; goBtn.textContent = "⚡ Procurar adversário"; }
      err.textContent = "O relâmpago precisa do servidor do jogo, que não está configurado neste endereço.";
      return;
    }
    newFlashKey();
    flashState = { name, startedAt:Date.now(), matchId:null, role:null, counted:false };
    try{ await flashInsertQueue(name); }
    catch(e){
      flashStarting = false;
      if(goBtn){ goBtn.disabled = false; goBtn.textContent = "⚡ Procurar adversário"; }
      err.textContent = "Não consegui entrar na fila agora. Confere a internet e tenta de novo.";
      return;
    }
    flashStarting = false;
    renderFlashSearching();
    flashTimer = setInterval(flashTick, 2000);
    flashTick();
  }
  function renderFlashSearching(message){
    $("#screen").innerHTML = `<div class="card"><div class="flash-search">
      <div class="flash-radar">⚡</div>
      <h2>Procurando adversário…</h2>
      <p class="muted">${message || "Assim que outra pessoa clicar no relâmpago, vocês caem na mesma partida. Pessoa de verdade, sem robô."}</p>
      <p class="muted small" id="flash-wait-time" role="status" aria-live="polite"></p>
      <button class="btn secondary" id="flash-cancel">Cancelar busca</button></div></div>`;
    document.getElementById("flash-cancel").onclick = async (e)=>{
      if(e.currentTarget.disabled) return;
      e.currentTarget.disabled = true;
      stopFlash();
      try{ await flashPatch(`flash_queue?player_key=eq.${encodeURIComponent(flashKey())}`,
        {status:"cancelled"}); }catch(e){}
      renderFlash();
    };
  }
  async function flashTick(){
    if(!flashState) return;
    const waitEl = document.getElementById("flash-wait-time");
    const waited = Math.floor((Date.now()-flashState.startedAt)/1000);
    if(waitEl) waitEl.textContent = waited>=5 ? `Esperando há ${waited}s…` : "";
    if(waited >= 60 && !flashState.timeoutShown){
      flashState.timeoutShown = true;
      renderFlashSearching("Ainda não apareceu ninguém. O relâmpago só pareia com pessoa real — continua esperando, cancela, ou chama um amigo pelo duelo com código.");
      const again = document.createElement("button");
      again.className = "btn"; again.textContent = "Continuar esperando";
      again.onclick = async ()=>{
        flashState.startedAt = Date.now(); flashState.timeoutShown = false;
        try{ await flashInsertQueue(flashState.name); }catch(e){}
        renderFlashSearching();
      };
      const cancel = document.getElementById("flash-cancel");
      if(cancel) cancel.before(again);
      const duelBtn = document.createElement("button");
      duelBtn.className = "btn secondary"; duelBtn.textContent = "Chamar amigo no duelo com código";
      duelBtn.onclick = async ()=>{
        stopFlash();
        try{ await flashPatch(`flash_queue?player_key=eq.${encodeURIComponent(flashKey())}`,
          {status:"cancelled"}); }catch(e){}
        setMode("duel");
      };
      if(cancel) cancel.before(duelBtn);
    }
    let rows;
    try{
      rows = await flashFetch(`flash_queue?currency=eq.${currency}&status=in.(waiting,matched)&order=created_at.asc&select=*`);
    }catch(e){ return; }
    const now = Date.now();
    const decision = M.nextMatchAction(rows, flashKey(), now);
    if(decision.action === "expired"){
      try{ await flashInsertQueue(flashState.name); }catch(e){}
      return;
    }
    if(decision.action === "matched" && decision.matchId){
      stopFlash();
      await openFlashMatch(decision.matchId);
      return;
    }
    if(decision.action === "pair"){
      const partner = rows.find(r=>r.player_key===decision.partnerKey);
      if(!partner) return;
      stopFlash();
      try{
        // Cria a partida e reivindica o parceiro só se ele ainda estiver
        // waiting (corrida: se outra pessoa pareou antes, o update
        // condicional volta vazio e a partida órfã é encerrada).
        const match = await flashCreateMatch(partner);
        const claimed = await flashPatch(
          `flash_queue?player_key=eq.${encodeURIComponent(partner.player_key)}&status=eq.waiting`,
          {status:"matched", match_id:match.id});
        if(!claimed.length){
          try{ await flashPatch(`flash_matches?id=eq.${encodeURIComponent(match.id)}`,
            {status:"done"}); }catch(e){}
          flashTimer = setInterval(flashTick, 2000); return;
        }
        await flashPatch(`flash_queue?player_key=eq.${encodeURIComponent(flashKey())}`,
          {status:"matched", match_id:match.id});
        await openFlashMatch(match.id);
      }catch(e){
        flashTimer = setInterval(flashTick, 2000);
      }
    }
  }
  async function openFlashMatch(matchId){
    let rows;
    try{ rows = await flashFetch(`flash_matches?id=eq.${encodeURIComponent(matchId)}&select=*`); }
    catch(e){ renderFlash(); return; }
    const match = rows && rows[0];
    if(!match){ renderFlash(); return; }
    const role = match.player_a_key===flashKey() ? "a" : "b";
    flashState = { ...(flashState||{}), matchId, role, counted:false };
    const product = catalog.find(p=>p.slug===match.product_slug) ||
      {slug:match.product_slug, name:"Produto misterioso", category:"Relâmpago",
       store:"loja", collectedAt:"", priceCents:match.price_cents};
    const rivalName = role==="a" ? match.player_b_name : match.player_a_name;
    const myNameNow = role==="a" ? match.player_a_name : match.player_b_name;
    $("#screen").innerHTML = `<div class="card"><div class="muted small">⚡ Duelo relâmpago · 1 produto · quem chegar mais perto ganha</div>
      <div class="flash-vs"><div class="who">${esc(myNameNow)}<br><span class="muted small">você</span></div>
      <div class="vs">×</div><div class="who">${esc(rivalName)}</div></div>
      ${productCard(product)}${guessFormHtml("Chutar e torcer")}</div>`;
    bindGuess(async g=>{
      const col = role==="a" ? "guess_a_cents" : "guess_b_cents";
      try{ await flashPatch(`flash_matches?id=eq.${encodeURIComponent(matchId)}`, {[col]:g}); }catch(e){}
      renderFlashWaitingGuess(match, product, role, g);
      flashTimer = setInterval(()=>flashResultTick(matchId, product, role), 2000);
      flashResultTick(matchId, product, role);
    }, {priceCents:match.price_cents, context:"flash"});
  }
  function renderFlashWaitingGuess(match, product, role, myGuess){
    const rivalName = role==="a" ? match.player_b_name : match.player_a_name;
    $("#screen").innerHTML = `<div class="card"><div class="flash-search">
      <div class="flash-radar">⚡</div><h2>Chute enviado!</h2>
      <p class="muted">Seu chute: <strong style="color:var(--lime)">${fmt(myGuess, match.currency)}</strong></p>
      <p class="muted">⏳ Aguardando ${esc(rivalName)} chutar… o resultado aparece aqui sozinho.</p></div></div>`;
  }
  async function flashResultTick(matchId, product, role){
    let rows;
    try{ rows = await flashFetch(`flash_matches?id=eq.${encodeURIComponent(matchId)}&select=*`); }
    catch(e){ return; }
    const match = rows && rows[0];
    if(!match) return;
    if(match.guess_a_cents==null || match.guess_b_cents==null) return;
    stopFlash();
    const winner = M.flashWinner(match.guess_a_cents, match.guess_b_cents, match.price_cents);
    if(match.status!=="done"){
      const winnerKey = winner==="tie" ? null :
        (winner==="a" ? match.player_a_key : match.player_b_key);
      try{ await flashPatch(`flash_matches?id=eq.${encodeURIComponent(matchId)}`,
        {status:"done", winner_key:winnerKey}); }catch(e){}
    }
    if(flashState && !flashState.counted){
      flashState.counted = true;
      const s = localStats();
      s.flashPlayed = (s.flashPlayed||0)+1;
      if(winner===role) s.flashWins = (s.flashWins||0)+1;
      saveLocalStats(s);
      const pl = player(); pl.totalPoints=(pl.totalPoints||0)+scoreFor(role==="a"?match.guess_a_cents:match.guess_b_cents, match.price_cents); savePlayer(pl);
      syncStatsToAccount(); renderProfile();
    }
    const myGuess = role==="a" ? match.guess_a_cents : match.guess_b_cents;
    const rivalGuess = role==="a" ? match.guess_b_cents : match.guess_a_cents;
    const myNameNow = role==="a" ? match.player_a_name : match.player_b_name;
    const rivalName = role==="a" ? match.player_b_name : match.player_a_name;
    const title = winner==="tie" ? "Empate! 🤝" : winner===role ? "🏆 Você ganhou o relâmpago!" : `⚡ ${esc(rivalName)} ganhou dessa vez`;
    $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">${title}</h2>
      <div class="cat">${esc(product.category)}</div><div class="pname">${esc(product.name)}</div>
      <div class="reveal" role="status" aria-live="polite"><div class="price">${fmt(match.price_cents, match.currency)}</div>
      <p class="source">Preço real · ${esc(product.store||"")}${product.collectedAt?` · conferido em ${fmtDate(product.collectedAt)}`:""}</p></div>
      <table class="rank"><tr><th>Jogador</th><th>Chute</th><th>Pontos</th></tr>
      <tr class="me"><td>${esc(myNameNow)} <span class="you">você</span></td><td>${fmt(myGuess,match.currency)}</td><td>${scoreFor(myGuess,match.price_cents)}</td></tr>
      <tr><td>${esc(rivalName)}</td><td>${fmt(rivalGuess,match.currency)}</td><td>${scoreFor(rivalGuess,match.price_cents)}</td></tr></table>
      ${shareButtonsHtml("flash")}
      <button class="btn" id="flash-again">⚡ Buscar outro adversário</button>
      <button class="btn secondary" id="flash-back">Voltar</button></div>
      <div class="ad-slot" data-ad-slot="flash-result">Publicidade</div>`;
    initAds();
    bindShareButtons("flash", {modeLabel:"Duelo relâmpago ⚡",
      score:scoreFor(myGuess,match.price_cents), max:1000,
      subtitle:`${myNameNow} × ${rivalName}`,
      text:`Duelo relâmpago no Tá Quanto? ⚡ ${myNameNow} ${fmt(myGuess,match.currency)} × ${fmt(rivalGuess,match.currency)} ${rivalName} (preço: ${fmt(match.price_cents,match.currency)})`});
    document.getElementById("flash-again").onclick = (e)=>{
      if(e.currentTarget.disabled) return;
      e.currentTarget.disabled = true; e.currentTarget.textContent = "Entrando na fila…";
      newFlashKey();
      flashState = { name:myNameNow, startedAt:Date.now(), matchId:null, role:null, counted:false };
      flashInsertQueue(myNameNow).then(()=>{
        renderFlashSearching();
        flashTimer = setInterval(flashTick, 2000); flashTick();
      }).catch(()=>renderFlash());
    };
    document.getElementById("flash-back").onclick = renderFlash;
  }

  /* ---------- Roteador dos novos modos ---------- */
  window.TQ_MODOS_UI = {
    render(m){
      if(m==="weekly") renderWeekly();
      else if(m==="flash") renderFlash();
      else if(m==="history") renderHistory();
    }
  };
  document.addEventListener("DOMContentLoaded", ()=>{
    renderProfile();
    if(window.TQ_AUTH && TQ_AUTH.onChange) TQ_AUTH.onChange(()=>{ renderProfile(); syncStatsToAccount(); });
  });
})();
