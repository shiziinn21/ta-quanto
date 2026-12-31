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
      flashWins:0, flashPlayed:0, weeklyWins:0, dailyRounds:0,
      matchesPlayed:0, exactGuesses:0, freeGuesses:0});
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
          daily_rounds: Math.max(local.dailyRounds||0, remote?remote.daily_rounds||0:0),
          matches_played: Math.max(local.matchesPlayed||0, remote?remote.matches_played||0:0),
          exact_guesses: Math.max(local.exactGuesses||0, remote?remote.exact_guesses||0:0)
        };
        await TQ_AUTH.saveMyStats(merged);
        saveLocalStats({ totalGuesses:merged.total_guesses, closeGuesses:merged.close_guesses,
          duelWins:merged.duel_wins, duelPlayed:merged.duel_played, flashWins:merged.flash_wins,
          flashPlayed:merged.flash_played, weeklyWins:merged.weekly_wins,
          dailyRounds: local.dailyRounds||0,
          matchesPlayed:merged.matches_played, exactGuesses:merged.exact_guesses,
          freeGuesses: local.freeGuesses||0 });
        renderProfile();
      }catch(e){/* stats são bônus; jogo não quebra */}
    }, 600);
  }
  window.TQ_recordGuess = function(guessCents, priceCents, context){
    const s = localStats();
    s.totalGuesses = (s.totalGuesses||0) + 1;
    if(priceCents && Math.abs(guessCents-priceCents)/priceCents <= 0.05)
      s.closeGuesses = (s.closeGuesses||0) + 1;
    if(priceCents && guessCents === priceCents)
      s.exactGuesses = (s.exactGuesses||0) + 1;
    // Modo livre é infinito: cada 5 produtos concluídos = 1 partida.
    if(context === "free"){
      s.freeGuesses = (s.freeGuesses||0) + 1;
      if(s.freeGuesses % 5 === 0) s.matchesPlayed = (s.matchesPlayed||0) + 1;
    }
    saveLocalStats(s);
    syncStatsToAccount();
    if(window.TQ_checkIconUnlocks) TQ_checkIconUnlocks(profileStatsSnapshot());
  };
  /* Partida válida concluída (rodada do dia/semana/história/duelo/
     relâmpago). dedupeKey evita contar a mesma partida 2x ao
     re-renderizar; treino da semana NÃO chama isto. */
  window.TQ_recordMatch = function(mode, dedupeKey){
    if(dedupeKey){
      const flag = "match_counted_" + dedupeKey;
      if(store.get(flag,false)) return;
      store.set(flag, true);
    }
    const s = localStats();
    s.matchesPlayed = (s.matchesPlayed||0) + 1;
    saveLocalStats(s);
    syncStatsToAccount();
    if(window.TQ_checkIconUnlocks) TQ_checkIconUnlocks(profileStatsSnapshot());
  };
  function profileStatsSnapshot(){
    const s = localStats(), p = player();
    return { ...s, totalPoints:p.totalPoints||0,
             bestStreak: Math.max(p.bestStreak||0, p.streak||0) };
  }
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
    s.matchesPlayed = (s.matchesPlayed||0) + 1;
    const iWon = (mine.role==="creator" && cPts>gPts) || (mine.role==="guest" && gPts>cPts);
    if(iWon) s.duelWins = (s.duelWins||0) + 1;
    saveLocalStats(s);
    syncStatsToAccount();
    renderProfile();
  };

  /* ---------- Compartilhar resultado com imagem ---------- */
  function resultCanvas(opts, iconImg){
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
    if(opts.subtitle){
      let sub = String(opts.subtitle);
      while(sub.length>4 && x.measureText(sub).width > W-140) sub = sub.slice(0,-2);
      if(sub!==String(opts.subtitle)) sub = sub.trim()+"…";
      x.fillText(sub, W/2, 1020);
    }
    else if(p.streak) x.fillText("🔥 " + p.streak + (p.streak===1?" dia":" dias") + " seguidos", W/2, 1020);
    const myIcon = window.TQ_currentAvatarIcon && TQ_currentAvatarIcon();
    const iconDef = myIcon && myIcon!=="google" && M.profileIconById(myIcon);
    if(iconDef){
      x.beginPath(); x.arc(W/2, 1092, 34, 0, Math.PI*2);
      x.fillStyle = iconDef.color; x.fill();
      x.lineWidth = iconDef.tier === "lendario" ? 7 : 4;
      x.strokeStyle = iconDef.tier === "lendario" ? "#ffd23f"
        : iconDef.tier === "raro" ? "#c084fc" : "#b4ff39";
      x.stroke();
      if(iconImg){
        x.save(); x.beginPath(); x.arc(W/2, 1092, 32, 0, Math.PI*2); x.clip();
        x.drawImage(iconImg, W/2-32, 1092-32, 64, 64); x.restore();
      }else{
        x.font = "40px system-ui, Arial, sans-serif"; x.fillStyle = "#fff";
        x.fillText(iconDef.emoji, W/2, 1107);
      }
    }
    x.fillStyle = "#9a9a9a"; x.font = "600 42px system-ui, Arial, sans-serif";
    x.fillText("Quanto custa de verdade? Vem chutar também!", W/2, iconDef ? 1186 : 1160);
    x.fillStyle = "#b4ff39"; x.font = "800 44px system-ui, Arial, sans-serif";
    x.fillText(siteUrl().replace(/^https?:\/\//,""), W/2, 1240);
    return c;
  }
  let shareBusy = false;
  window.TQ_shareResult = async function(opts){
    opts = opts || {};
    if(shareBusy) return; // duplo clique não baixa/compartilha 2x
    shareBusy = true;
    try{ await shareResultInner(opts); }
    finally{ shareBusy = false; }
  };
  async function shareResultInner(opts){
    let iconImg = null;
    try{
      const myIcon = window.TQ_currentAvatarIcon && TQ_currentAvatarIcon();
      const def = myIcon && myIcon!=="google" && M.profileIconById(myIcon);
      if(def && def.img){
        iconImg = await Promise.race([
          new Promise(res=>{ const im=new Image();
            im.onload=()=>res(im); im.onerror=()=>res(null); im.src=def.img; }),
          new Promise(res=>setTimeout(()=>res(null), 1500))]);
      }
    }catch(e){ iconImg = null; }
    const canvas = resultCanvas(opts, iconImg);
    const text = (opts.text || `Fiz ${(opts.score||0).toLocaleString("pt-BR")} pontos no Tá Quanto?`) +
      "\n" + siteUrl();
    await new Promise(resolve=>canvas.toBlob(async blob=>{
      try{ await shareBlob(blob); }catch(e){}
      resolve();
    }, "image/png"));
    async function shareBlob(blob){
      if(!blob){ shareText([opts.text || "Joguei o Tá Quanto?"]); return; }
      const file = new File([blob], "ta-quanto-resultado.png", {type:"image/png"});
      if(!opts.downloadOnly && navigator.canShare && navigator.canShare({files:[file]})){
        try{ await navigator.share({files:[file], text}); return; }catch(e){ if(e && e.name==="AbortError") return; }
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "ta-quanto-resultado.png";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href), 4000);
      if(!opts.downloadOnly && navigator.clipboard && navigator.clipboard.writeText)
        navigator.clipboard.writeText(text)
          .then(()=>{ if(window.TQ_toast) TQ_toast("Imagem baixada e texto copiado! Cola onde quiser."); })
          .catch(()=>{ if(window.TQ_toast) TQ_toast("Imagem baixada! ✅"); });
      else if(window.TQ_toast)
        TQ_toast(opts.downloadOnly ? "Imagem baixada! ✅"
          : "Imagem baixada! Manda ela onde quiser. ✅");
    }
  }
  function shareButtonsHtml(idPrefix){
    return `<div class="share-row">
      <button class="btn" id="${idPrefix}-share">Compartilhar resultado</button>
      <button class="btn secondary" id="${idPrefix}-download">Baixar imagem</button></div>`;
  }
  function bindShareButtons(idPrefix, opts){
    const s = document.getElementById(idPrefix+"-share");
    const d = document.getElementById(idPrefix+"-download");
    const run = async (btn, o)=>{
      if(!btn || btn.disabled) return;
      const label = btn.textContent;
      [s,d].forEach(b=>{ if(b) b.disabled = true; });
      btn.setAttribute("aria-busy","true"); btn.textContent = "Preparando…";
      try{ await TQ_shareResult(o); }
      finally{ [s,d].forEach(b=>{ if(b) b.disabled = false; });
        btn.removeAttribute("aria-busy");
        if(document.contains(btn)) btn.textContent = label; }
    };
    if(s) s.onclick = ()=>run(s, opts);
    if(d) d.onclick = ()=>run(d, {...opts, downloadOnly:true});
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
      duelPlayed: Math.max(s.duelPlayed||0, remote?remote.duel_played||0:0),
      flashWins: Math.max(s.flashWins||0, remote?remote.flash_wins||0:0),
      flashPlayed: Math.max(s.flashPlayed||0, remote?remote.flash_played||0:0),
      weeklyWins: Math.max(s.weeklyWins||0, remote?remote.weekly_wins||0:0),
      // Anúncio premiado ainda não existe; a stat fica pronta pro
      // ícone "Estrela Premiada" quando o formato oficial aprovar.
      rewardedAds: Math.max(s.rewardedAds||0, remote?remote.rewarded_ads||0:0),
      matchesPlayed: Math.max(s.matchesPlayed||0, remote?remote.matches_played||0:0),
      exactGuesses: Math.max(s.exactGuesses||0, remote?remote.exact_guesses||0:0),
      totalPoints
    };
    return { totalPoints, stats, level: M.levelFor(totalPoints),
             achievements: M.achievementsFor(stats),
             nextReward: M.nextReward ? M.nextReward(stats,
               {isOwner:!!(window.TQ_isOwner && TQ_isOwner())}) : null };
  }
  let profileRenderSeq = 0;
  async function renderProfile(){
    const el = $("#profile"); if(!el) return;
    const seq = ++profileRenderSeq;
    // Re-render dentro do painel aberto não joga a rolagem pro topo
    // (trocar ícone/nick no meio da grade tem que ficar onde estava).
    const panel = document.querySelector("#profile-panel");
    const keepScroll = panel && window.TQ_profileIsOpen && TQ_profileIsOpen()
      ? panel.scrollTop : null;
    const logged = window.TQ_AUTH && TQ_AUTH.loggedIn;
    el.setAttribute("aria-busy","true");
    const data = await profileData();
    // Dois renders ao mesmo tempo (ícone + conta mudando): o velho não
    // sobrescreve o novo.
    if(seq !== profileRenderSeq) return;
    /* O innerHTML abaixo troca todos os botões: sem isto, tocar num
       ícone (ou a conta atualizar no meio) derrubava o foco pro body
       e apagava o nick sendo digitado. Guarda onde o foco estava. */
    const active = document.activeElement;
    const focusInPanel = active && el.contains(active) ? active : null;
    const focusIcon = focusInPanel && focusInPanel.dataset
      ? focusInPanel.dataset.avatarIcon : null;
    const focusId = focusInPanel && focusInPanel.id ? focusInPanel.id : null;
    const nickEl = el.querySelector("#nick-input");
    const nickTyped = nickEl && (focusInPanel === nickEl ||
      nickEl.value !== (logged && TQ_AUTH.profile
        ? TQ_AUTH.profile.display_name : (player().name || "")))
      ? { value:nickEl.value,
          start:nickEl.selectionStart, end:nickEl.selectionEnd } : null;
    const lv = data.level;
    const nick = logged && TQ_AUTH.profile
      ? TQ_AUTH.profile.display_name : (player().name || "");
    const streak = window.TQ_streakData ? TQ_streakData()
      : { current: player().streak || 0, best: player().bestStreak || 0 };
    // Visitante: a MESMA regra vale pro nick local do aparelho
    // (localNickChangeState em modos-core.js, data no localStorage).
    // Sem crédito de anúncio: premiado de visitante segue "em breve".
    const guestNickState = (!logged && M.localNickChangeState)
      ? M.localNickChangeState(player()) : null;
    const nickLocked = !!(logged && TQ_AUTH.profile && TQ_AUTH.profile.nick_locked)
      || !!(guestNickState && guestNickState.hasNick);
    // Troca de nick: 1x a cada 30 dias ou com crédito de anúncio
    // premiado (nickChangeState em modos-core.js; banco reforça).
    const nickState = (logged && window.TQ_AUTH && TQ_AUTH.nickChangeState)
      ? TQ_AUTH.nickChangeState()
      : (guestNickState || { canChange:!nickLocked, reason: nickLocked ? "cooldown" : "first-choice",
          credits:0, adsProgress:0, adsNeeded:2, daysLeft:0, nextChangeAt:null });
    const nickFormFields = hint => `
        <div class="profile-nick-row">
          <input type="text" id="nick-input" maxlength="24" autocomplete="nickname"
            placeholder="Ex.: ChuteCerto" value="${esc(nick)}" aria-describedby="nick-status">
          <button type="button" class="btn" id="nick-save">Salvar</button>
        </div>
        <p class="muted small" id="nick-status" role="status" aria-live="polite">${hint}</p>
        <p class="muted small">Seu nick aparece publicamente no ranking e nas partidas — evite nome completo ou dado pessoal.</p>
        <div class="nick-suggestions" id="nick-suggestions"></div>`;
    const nickForm = `<div class="profile-nick-form">
        <label class="f" for="nick-input" style="margin-top:0">Seu nick${logged?" (único — só você usa)":""}</label>
        ${nickFormFields(logged
          ? "Escolhe bem: o nick é único. Depois de salvar, trocar só 1x a cada 30 dias — ou na hora, assistindo 2 anúncios premiados."
          : "Sem entrar, o nome vale neste aparelho — e a regra é a mesma: primeira escolha livre, depois de salvar trocar só 1x a cada 30 dias (ou com anúncio premiado, em breve). Entrando com o Google, o nick fica único e salvo na conta.")}
      </div>`;
    const nickChangeForm = `<div class="profile-nick-form" id="nick-change-form" hidden>
        <label class="f" for="nick-input" style="margin-top:0">Novo nick${logged?" (único — só você usa)":""}</label>
        ${nickFormFields(nickState.reason === "credit"
          ? `Você tem ${nickState.credits} ${nickState.credits===1?"crédito":"créditos"} de troca: salvar usa 1 crédito e reinicia a contagem de 30 dias.`
          : logged
            ? "Já passaram 30 dias: pode trocar agora. A próxima troca libera em 30 dias — ou com 2 anúncios premiados."
            : "Já passaram 30 dias: pode trocar agora. A próxima troca libera em 30 dias — ou com anúncio premiado (em breve).")}
      </div>`;
    const rewardedReady = !!(window.TQ_REWARDED && TQ_REWARDED.available());
    // Anúncio premiado que credita é só de conta logada (RPC
    // authenticated): pra visitante o caminho segue "em breve",
    // botão desabilitado e nenhum crédito nasce neste aparelho.
    const nickAdsReady = !!(logged && rewardedReady);
    const nickAdsBox = nickState.canChange ? "" : `<div class="nick-ads-box">
        <p class="small" style="margin:0">Quer trocar agora? Assiste <strong>${nickState.adsNeeded} anúncios premiados</strong> (inteiros) pra liberar a troca sem esperar.</p>
        <div class="progress" role="progressbar" aria-label="Progresso de anúncios premiados pra liberar a troca" aria-valuemin="0" aria-valuemax="${nickState.adsNeeded}" aria-valuenow="${nickState.adsProgress}"><i style="width:${Math.round(nickState.adsProgress/nickState.adsNeeded*100)}%"></i></div>
        <p class="muted small" style="margin:4px 0 8px">Progresso: ${nickState.adsProgress}/${nickState.adsNeeded} anúncios</p>
        ${nickAdsReady
          ? `<button type="button" class="btn secondary" id="nick-ad-watch">Assistir anúncio premiado</button>`
          : `<button type="button" class="btn secondary" id="nick-ad-watch" disabled>Assistir anúncio pra liberar — em breve</button>
             <p class="muted small" style="margin:6px 0 0">O anúncio premiado entra quando o formato for aprovado. Crédito só vale com o anúncio assistido inteiro — clique não conta.</p>`}
        <p class="muted small" id="nick-ad-status" role="status" aria-live="polite"></p>
      </div>`;
    const nickLockedBlock = `<div class="profile-nick-form profile-nick-locked">
        <span class="f" style="margin-top:0">Seu nick</span>
        <div class="profile-nick-value">${esc(nick)} <span class="nick-lock" title="${logged?"Nick único — só você usa":"Nick deste aparelho — troca a cada 30 dias"}" aria-label="Nick único">🔒</span></div>
        ${nickState.canChange
          ? `<p class="muted small" id="nick-status">${nickState.reason === "credit"
              ? `Troca liberada: você tem ${nickState.credits} ${nickState.credits===1?"crédito":"créditos"} de anúncio premiado.`
              : "Troca liberada: já passaram 30 dias da última troca."}</p>
             <button type="button" class="btn secondary" id="nick-change-start">Trocar nick</button>
             ${nickChangeForm}`
          : `<p class="muted small" id="nick-status">Troca de nick disponível em ${nickState.daysLeft} ${nickState.daysLeft===1?"dia":"dias"} — 1 troca a cada 30 dias.</p>
             ${nickAdsBox}`}
      </div>`;
    const head = `<div class="profile-hero">
      ${window.TQ_myAvatarHtml?TQ_myAvatarHtml(96):""}
      ${nickLocked ? nickLockedBlock : nickForm}
    </div>`;
    const progress = lv.nextTitle
      ? `<div class="progress"><i style="width:${Math.round((lv.progress0a1||0)*100)}%"></i></div>
         <div class="level-next">Faltam ${(lv.pointsToNext||0).toLocaleString("pt-BR")} pts para <strong style="color:#fff">${esc(lv.nextTitle)}</strong></div>`
      : `<div class="level-next">Nível máximo — você virou Lenda do Chute. 👑</div>`;
    const statsRow = `<div class="profile-stats">
      <button type="button" class="profile-stat" id="profile-streak"
        aria-haspopup="dialog" aria-expanded="false" aria-label="Foguinho: ${streak.current} dias seguidos. Abrir painel da sequência">
        <strong>🔥 ${streak.current}</strong>
        <span>${streak.current===1?"dia seguido":"dias seguidos"} · recorde ${streak.best}</span>
      </button>
      <div class="profile-stat" role="img"
        aria-label="${data.totalPoints.toLocaleString("pt-BR")} pontos acumulados">
        <strong>${data.totalPoints.toLocaleString("pt-BR")}</strong>
        <span>pontos acumulados${logged?" na conta":""}</span>
      </div>
    </div>`;
    const account = logged
      ? `<div class="profile-account">
           <p class="muted small">Conta Google conectada — nick, ícone, pontos e medalhas salvos nela.</p>
           <button type="button" class="btn secondary" id="profile-signout">Sair da conta</button>
         </div>`
      : `<div class="profile-account">
           <p class="muted small">Entre com o Google pra garantir seu nick único e salvar nível, título, medalhas e ícone na conta. Sem entrar, dá pra jogar normal.</p>
           <button type="button" class="btn" id="profile-signin">Entrar com Google</button>
         </div>`;
    el.innerHTML = `${head}
      <div class="level-line"><span class="level-icon">${esc(lv.icon||"🎯")}</span>
        <div><div class="level-title">${esc(lv.title)}</div>
        <div class="level-next">Nível ${lv.level} de ${M.LEVELS.length}</div></div></div>
      ${progress}
      ${statsRow}
      ${data.nextReward?`<div class="next-reward">
        <div class="nr-ico" aria-hidden="true">${esc(data.nextReward.icon||"🎁")}</div>
        <div class="nr-body"><div class="nr-kicker">Próxima recompensa · ${esc(data.nextReward.kind)}</div>
        <div class="nr-title">${esc(data.nextReward.title)}</div>
        <div class="nr-missing">${esc(data.nextReward.missingText)}</div>
        <div class="progress" role="progressbar" aria-label="Progresso até ${esc(data.nextReward.title)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round((data.nextReward.progress0a1||0)*100)}"><i style="width:${Math.round((data.nextReward.progress0a1||0)*100)}%"></i></div></div></div>`:""}
      <h3 style="margin:18px 0 4px">Medalhas</h3>
      <div class="ach-grid">${data.achievements.map(a=>`
        <div class="ach ${a.unlocked?"unlocked":"locked"}">
          <div class="ach-ico">${esc(a.icon)}</div>
          <div class="ach-title">${esc(a.title)}</div>
          <div class="ach-desc">${esc(a.description)}</div>
          <div class="ach-prog">${a.unlocked?"Desbloqueada ✅":`${Math.min(a.current,a.goal).toLocaleString("pt-BR")} / ${a.goal.toLocaleString("pt-BR")}`}</div>
        </div>`).join("")}</div>
      ${window.TQ_profilePickerHtml ? TQ_profilePickerHtml(data.stats) : ""}
      ${account}`;
    if(window.TQ_bindProfilePicker) TQ_bindProfilePicker(el, data.stats);
    if(window.TQ_bindNickForm) TQ_bindNickForm(el);
    // Trocar nick: o botão revela o formulário (a regra de 30 dias /
    // crédito quem aplica é TQ_AUTH.rename + o trigger no banco).
    const changeStart = el.querySelector("#nick-change-start");
    if(changeStart) changeStart.onclick = ()=>{
      const form = el.querySelector("#nick-change-form");
      if(form){ form.hidden = false; changeStart.hidden = true;
        const inp = form.querySelector("#nick-input"); if(inp) inp.focus(); }
    };
    // Anúncio premiado pra liberar a troca: só credita na confirmação
    // de exibição completa do provedor (js/anuncios.js). Sem provedor
    // o botão nasce desabilitado ("em breve") e este handler nem roda.
    const adWatch = el.querySelector("#nick-ad-watch");
    if(adWatch && !adWatch.disabled) adWatch.onclick = async ()=>{
      const st = el.querySelector("#nick-ad-status");
      adWatch.disabled = true; adWatch.setAttribute("aria-busy","true");
      if(st) st.textContent = "Abrindo anúncio premiado…";
      const r = await window.TQ_REWARDED.watchRewarded();
      if(r.status === "credited"){
        if(st) st.textContent = `Anúncio completo ✅ Progresso: ${r.adsProgress}/2${r.credits>0?" — troca liberada!":""}`;
        await renderProfile();
      }else if(r.status === "coming-soon"){
        if(st) st.textContent = "Anúncio premiado ainda não disponível.";
        adWatch.disabled = false; adWatch.removeAttribute("aria-busy");
      }else{
        if(st) st.textContent = "Pra valer, precisa assistir o anúncio até o fim.";
        adWatch.disabled = false; adWatch.removeAttribute("aria-busy");
      }
    };
    const streakBtn = el.querySelector("#profile-streak");
    if(streakBtn) streakBtn.onclick = ()=>{
      if(window.TQ_openStreak) TQ_openStreak(); };
    const signin = el.querySelector("#profile-signin");
    if(signin) signin.onclick = ()=>{
      if(window.TQ_AUTH && TQ_AUTH.signIn) TQ_AUTH.signIn(); };
    const signout = el.querySelector("#profile-signout");
    if(signout) signout.onclick = ()=>{
      if(window.TQ_AUTH && TQ_AUTH.signOut) TQ_AUTH.signOut(); };
    if(window.TQ_refreshProfileButton) TQ_refreshProfileButton();
    if(window.TQ_checkIconUnlocks) TQ_checkIconUnlocks(data.stats);
    if(keepScroll !== null && panel) panel.scrollTop = keepScroll;
    el.removeAttribute("aria-busy");
    // Devolve o foco pra onde estava (ícone tocado, campo, botão).
    // Alvo que nasceu desabilitado (Salvar/Cancelar após salvar):
    // foco vai pro ícone selecionado, não pro body.
    if(focusInPanel && window.TQ_profileIsOpen && TQ_profileIsOpen()){
      let target = focusIcon
        ? el.querySelector(`[data-avatar-icon="${focusIcon}"]`)
        : focusId ? document.getElementById(focusId) : null;
      if(!target || target.disabled)
        target = el.querySelector(".icon-pick.on") ||
                 document.querySelector("#profile-close");
      if(target) target.focus({preventScroll:true});
      if(nickTyped && target && target.id === "nick-input"){
        target.value = nickTyped.value;
        try{ target.setSelectionRange(nickTyped.start, nickTyped.end); }
        catch(e){}
      }
    } else if(nickTyped){
      const freshNick = el.querySelector("#nick-input");
      if(freshNick) freshNick.value = nickTyped.value;
    }
  }
  window.TQ_renderProfile = renderProfile;

  /* ---------- Desafio da semana ---------- */
  async function renderWeekly(){
    const cur = currency;
    // Busca conta/ranking antes de desenhar: sem isto a tela anterior
    // (ou "Carregando produtos…") ficava parada fingindo ser a semana.
    $("#screen").innerHTML =
      '<div class="card" aria-busy="true"><p class="muted" role="status">Carregando o desafio da semana…</p></div>';
    const wk = M.weeklyProducts(catalog, new Date(), cur, 10);
    const products = wk.products;
    const localKey = "weekly_"+cur+"_"+wk.weekKey;
    const localDone = store.get(localKey, null);
    let accountDone = null, ranking = null;
    if(window.TQ_AUTH && TQ_AUTH.loggedIn && TQ_AUTH.myWeekly){
      try{ accountDone = await TQ_AUTH.myWeekly(cur, wk.weekKey); }catch(e){}
    }
    if(window.TQ_AUTH && TQ_AUTH.fetchWeekly){
      try{ ranking = await TQ_AUTH.fetchWeekly(cur, wk.weekKey); }catch(e){}
    }
    let done = accountDone || localDone;
    if(done && !isFinite(Number(done.score))) done = null;
    if(done) done = {score:Math.floor(Number(done.score))};
    // Campeão da semana: se semana passada terminei em 1º, conta a medalha (uma vez).
    if(window.TQ_AUTH && TQ_AUTH.loggedIn && TQ_AUTH.fetchWeekly){
      try{
        const prevKey = M.isoWeekKey(M.addDaysKey(M.spDateKey(),-7));
        const flag = "weekly_win_counted_"+cur+"_"+prevKey;
        if(!store.get(flag,false)){
          const prev = await TQ_AUTH.fetchWeekly(cur, prevKey);
          if(prev && prev.length && prev[0].me){
            store.set(flag,true);
            const st = localStats(); st.weeklyWins=(st.weeklyWins||0)+1;
            saveLocalStats(st); syncStatsToAccount();
          } else if(prev && prev.length){ store.set(flag,true); }
        }
      }catch(e){}
    }
    if(mode!=="weekly" || currency!==cur) return; // trocou de aba/moeda no meio
    const rankingFailed = ranking === null;
    ranking = (Array.isArray(ranking)?ranking:[])
      .filter(r=>r && isFinite(Number(r.score)))
      .map(r=>({name:cleanName(r.name)||"Jogador", score:Math.floor(Number(r.score)),
                avatar:safeUrl(r.avatar), icon:r.icon, me:!!r.me}));
    if(rankingFailed) ranking = null;
    // ranking null = não deu pra buscar (offline/servidor); [] = vazio
    // de verdade. A mensagem antiga mandava "entrar com o Google" até
    // pra quem já estava logado e só estava sem internet.
    const rankEmptyMsg = ranking === null
      ? (navigator.onLine===false
          ? "Ranking da semana indisponível offline — o desafio continua jogável."
          : "Não consegui carregar o ranking da semana agora. O desafio continua jogável.")
      : (window.TQ_AUTH && TQ_AUTH.loggedIn)
        ? "Ranking da semana: ninguém pontuou ainda — seja o primeiro desta semana."
        : "Ranking da semana: entre com o Google e seja o primeiro desta semana.";
    const rankHtml = ranking && ranking.length
      ? `<div class="week-rank"><h3>Ranking da semana</h3><table class="rank">
         <tr><th scope="col">#</th><th scope="col">Jogador</th><th scope="col">Pontos</th></tr>
         ${ranking.map((r,i)=>`<tr class="${r.me?"me":""}"><td>${["🥇","🥈","🥉"][i]||i+1}</td>
           <td>${window.TQ_avatarHtml?TQ_avatarHtml({name:r.name,avatarUrl:r.avatar,icon:r.me&&window.TQ_currentAvatarIcon?TQ_currentAvatarIcon():r.icon,size:26}):""}${esc(r.name)}${r.me?' <span class="you">você</span>':""}</td>
           <td>${r.score.toLocaleString("pt-BR")}</td></tr>`).join("")}</table></div>`
      : `<p class="muted small" style="margin-top:12px">${rankEmptyMsg}</p>`;
    $("#screen").innerHTML = `<div class="card"><div class="mode-hero">
      <div class="mode-big">🏆</div><h2>Desafio da semana</h2>
      <p class="muted">Tema fechado da semana ${esc(wk.weekKey)} · ${products.length} produtos · uma tentativa valendo${window.TQ_AUTH&&TQ_AUTH.loggedIn?" na sua conta":""}. Depois dá pra treinar sem valer.</p>
      <div class="theme-badge">${esc(wk.theme)}</div>
      <p class="muted small">O desafio puxa mais que a rodada do dia: até metade pode ser difícil/absurdo, o resto é fácil/médio${wk.composition?` — nesta semana são ${wk.composition.dificil} ${wk.composition.dificil===1?"difícil":"difíceis"} e ${wk.composition.facil+wk.composition.medio} fáceis/médios`:""}.</p>
      ${wk.completedWithOthers?'<p class="muted small">Tema com poucos produtos nesta moeda — completamos com outros para fechar a rodada.</p>':""}
      ${done?`<p>Você já fez <strong style="color:var(--lime)">${done.score.toLocaleString("pt-BR")} pts</strong> valendo nesta semana.</p>
        ${shareButtonsHtml("weekly")}
        <button class="btn secondary" id="weekly-train">Treinar sem valer</button>`
      :`<button class="btn" id="weekly-start">${(store.get("weekly_progress_"+cur+"_"+wk.weekKey,null)||[]).length?"Continuar valendo":"Jogar valendo"}</button>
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
    const progKey = "weekly_progress_"+currency+"_"+wk.weekKey;
    const savedProg = scoring ? store.get(progKey, null) : null;
    const guesses = (Array.isArray(savedProg) && savedProg.length<products.length &&
        savedProg.every(g=>isFinite(Number(g)) && Number(g)>0))
      ? savedProg.map(Number) : [];
    let i=guesses.length;
    let finished = false;
    const step = ()=>{
      if(i>=products.length){
        /* Fechar é uma vez só: clique repetido em "Ver resultado"
           não soma os pontos de novo (o saveWeekly já é upsert). */
        if(finished) return;
        finished = true;
        finishWeekly(wk, products, guesses, scoring); return; }
      const p = products[i];
      $("#screen").innerHTML = `<div class="card"><div class="muted small">🏆 Semana ${esc(wk.weekKey)} · ${esc(wk.theme)} · produto ${i+1} de ${products.length}${scoring?"":" · treino"}</div>
        ${dotsHtml(products.length,i)}${productCard(p)}${guessFormHtml("Chutar")}</div>`;
      bindGuess(g=>{
        guesses.push(g); i++;
        if(scoring) store.set(progKey, guesses);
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
      store.set("weekly_progress_"+currency+"_"+wk.weekKey, null);
      store.set("weekly_"+currency+"_"+wk.weekKey, {done:true, score, theme:wk.theme});
      TQ_recordMatch("weekly", "weekly_"+currency+"_"+wk.weekKey);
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
    const r = await fetchTimeout("data/historia-precos.json");
    if(!r.ok) throw new Error("historia-precos.json não encontrado");
    const data = await r.json();
    const items = Array.isArray(data) ? data : (data.items || []);
    historyItems = items.filter(it=>it && Array.isArray(it.prices) &&
      it.prices.filter(x=>x && isFinite(Number(x.year)) && Number(x.priceCents)>0).length>=2)
      .map(it=>({...it, prices:it.prices.filter(x=>x && isFinite(Number(x.year)) && Number(x.priceCents)>0)}));
    if(!historyItems.length) throw new Error("história vazia");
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
      if(mode!=="history") return;
      $("#screen").innerHTML = `<div class="card" role="alert"><h2 style="margin-top:0">🕰️ História do preço</h2>
        <p class="muted">Não consegui carregar os preços históricos agora. Confere a internet e tenta de novo.</p>
        <button class="btn" id="history-retry">Tentar de novo</button></div>`;
      document.getElementById("history-retry").onclick = renderHistory;
      return;
    }
    if(mode!=="history") return; // trocou de aba enquanto carregava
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
      <div class="source">${esc(point.source||"")}${safeUrl(point.sourceUrl)?` · <a href="${esc(safeUrl(point.sourceUrl))}" target="_blank" rel="noopener noreferrer nofollow">fonte</a>`:""}</div></div>`;
  }
  function playHistory(picks, i, guesses){
    if(i>=picks.length){
      const score = guesses.reduce((s,g,j)=>s+scoreFor(g, picks[j].target.priceCents),0);
      TQ_recordMatch("history");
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
      <div class="p-head">${safeUrl(item.imageUrl)?`<img class="pimg" src="${esc(safeUrl(item.imageUrl))}" alt="Foto de ${esc(displayName(item.name)||"produto")}" width="560" height="560" loading="eager" fetchpriority="high" decoding="async" referrerpolicy="no-referrer" onerror="if(!this.dataset.r){this.dataset.r=1;this.src=this.src.split('?')[0]+'?r=1'}">`:""}<div class="p-info"><div class="cat">${esc(item.category||"História")}</div>
      <div class="pname${[...displayName(item.name)].length>64?" pname-long":""}">${esc(displayName(item.name))}</div>
      ${item.note?`<p class="source">${esc(item.note)}</p>`:""}</div></div>
      <div class="history-then"><div class="muted small">Em ${origin.year} custava</div>
        <div class="then-price">${fmt(origin.priceCents,"BRL")}</div>
        <div class="source-seal"><span class="seal-tag" aria-hidden="true">🏷️</span><span>Fonte: <strong>${esc(origin.source||"")}</strong>${safeUrl(origin.sourceUrl)?` · <a href="${esc(safeUrl(origin.sourceUrl))}" target="_blank" rel="noopener noreferrer nofollow">Ver fonte</a>`:""}</span></div></div>
      <div class="pname history-q">Quanto custava em ${target.year}?</div>
      <div class="bigq" style="text-align:center">R$ ?</div>
      ${guessFormHtml("Chutar","BRL")}</div>`;
    bindGuess(g=>{
      guesses.push(g);
      const pts = scoreFor(g, target.priceCents);
      const ordered = [origin,target].sort((a,b)=>a.year-b.year);
      $("#screen").innerHTML = `<div class="card"><div class="cat">${esc(item.category||"História")}</div>
        <div class="pname">${esc(displayName(item.name))}</div>
        <div class="reveal" role="status" aria-live="polite" data-g="${g}" data-p="${target.priceCents}">${revealPhoto(item)}<div class="band">${bandFor(g,target.priceCents)} <span style="color:var(--lime)" aria-hidden="true">+${pts} pts</span><span class="sr-only">mais ${pts} pontos</span></div></div>
        <div class="history-reveal-grid">
          ${historyPriceBox("Em "+ordered[0].year, ordered[0])}
          ${historyPriceBox("Em "+ordered[1].year, ordered[1])}
        </div>
        <p class="source">Seu chute para ${target.year}: ${fmt(g,"BRL")}</p><p class="rv-diff">${diffText(g,target.priceCents)}</p>
        <button class="btn" id="next">${i+1>=picks.length?"Ver resultado":"Próximo produto"}</button></div>
        <div class="ad-slot" data-ad-slot="history-reveal">Publicidade</div>`;
      document.getElementById("next").onclick = ()=>playHistory(picks, i+1, guesses);
      initAds();
    }, {cur:"BRL", priceCents:target.priceCents, context:"history"});
  }

  /* ---------- Duelo relâmpago (pessoa real, sem bot) ---------- */
  let flashTimer = null, flashState = null;
  function stopFlashTimer(){ if(flashTimer){ clearInterval(flashTimer); flashTimer=null; } }
  /* Sair de verdade (trocar de modo/aba, fechar a página): cancela a
     linha na fila pra não parear com um fantasma. Só cancela se ainda
     estiver procurando — partida já pareada não é desfeita aqui. */
  function leaveFlash(){
    stopFlashTimer();
    const st = flashState;
    flashState = null;
    if(window.TQ_setCurrencyLocked) TQ_setCurrencyLocked(false);
    if(st && st.phase==="searching" && sbOn()){
      const key = flashKey();
      try{
        fetch(CFG.SUPABASE_URL + "/rest/v1/flash_queue?player_key=eq." +
          encodeURIComponent(key) + "&status=eq.waiting", {
          method:"PATCH", keepalive:true,
          headers:{ apikey:CFG.SUPABASE_ANON_KEY,
            Authorization:"Bearer " + CFG.SUPABASE_ANON_KEY,
            "Content-Type":"application/json" },
          body: JSON.stringify({status:"cancelled"})
        }).catch(()=>{});
      }catch(e){}
    }
  }
  window.TQ_stopFlash = leaveFlash;
  document.addEventListener("visibilitychange", ()=>{
    if(document.visibilityState==="hidden" && flashState && flashState.phase==="searching"){
      leaveFlash();
      if(mode==="flash") renderFlash("Busca cancelada porque você saiu da aba — assim ninguém pareia com uma fila vazia. Toca em procurar quando voltar.");
    }
  });
  window.addEventListener("pagehide", leaveFlash);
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
  function renderFlash(message){
    stopFlashTimer();
    if(!flashState || flashState.phase!=="searching") flashState = null;
    if(window.TQ_setCurrencyLocked) TQ_setCurrencyLocked(false);
    $("#screen").innerHTML = `<div class="card"><div class="mode-hero"><div class="mode-big">⚡</div>
      <h2>Duelo relâmpago</h2>
      <p class="muted">Um produto só, contra uma <strong style="color:#fff">pessoa aleatória de verdade</strong> (sem robô). Você entra na fila e, quando outra pessoa clicar também, vocês jogam em tempo real. Quem chegar mais perto ganha. Produto fácil ou médio — sem absurdo no relâmpago.</p></div>
      <label class="f" for="flash-name">Seu nome no relâmpago</label>
      <input type="text" id="flash-name" maxlength="24" placeholder="Ex.: ChuteCerto" style="font-size:20px" value="${esc(myName())}">
      <button class="btn" id="flash-go">⚡ Procurar adversário</button>
      <p class="muted small" id="flash-error" role="alert" style="color:#ff7a7a">${message?esc(message):""}</p></div>
      <div class="ad-slot" data-ad-slot="flash">Publicidade</div>`;
    initAds();
    document.getElementById("flash-go").onclick = startFlashSearch;
    // Voltou da fila (cancelar/erro): foco no botão, não no body —
    // e sem rolar a página junto (âncora da rodada, js/app.js).
    if(message){ const fg = document.getElementById("flash-go");
      try{ fg.focus({preventScroll:true}); }catch(e){ fg.focus(); } }
  }
  async function flashInsertQueue(name){
    const row = { player_key:flashKey(), player_name:name, currency, status:"waiting",
      player_icon: window.TQ_currentAvatarIcon ? TQ_currentAvatarIcon() : null,
      user_id: (window.TQ_AUTH && TQ_AUTH.loggedIn && TQ_AUTH.user) ? TQ_AUTH.user.id : null,
      expires_at: new Date(Date.now()+90000).toISOString() };
    // upsert pela chave do aparelho: voltar pra fila reaproveita a linha
    const r = await fetchTimeout(CFG.SUPABASE_URL + "/rest/v1/flash_queue?on_conflict=player_key", {
      method:"POST",
      headers:{ apikey:CFG.SUPABASE_ANON_KEY,
        Authorization:"Bearer "+(await authToken() || CFG.SUPABASE_ANON_KEY),
        "Content-Type":"application/json",
        Prefer:"resolution=merge-duplicates,return=representation" },
      body: JSON.stringify(row)
    });
    if(!r.ok){
      // Banco ainda sem player_icon (schema-perfil.sql): entra sem ícone.
      const slim = {...row}; delete slim.player_icon;
      const r2 = await fetchTimeout(CFG.SUPABASE_URL + "/rest/v1/flash_queue?on_conflict=player_key", {
        method:"POST",
        headers:{ apikey:CFG.SUPABASE_ANON_KEY,
          Authorization:"Bearer "+(await authToken() || CFG.SUPABASE_ANON_KEY),
          "Content-Type":"application/json",
          Prefer:"resolution=merge-duplicates,return=representation" },
        body: JSON.stringify(slim)
      });
      if(!r2.ok) throw new Error("fila "+r2.status);
    }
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
    const r = await fetchTimeout(CFG.SUPABASE_URL + "/rest/v1/" + path, {
      headers:{ apikey:CFG.SUPABASE_ANON_KEY,
        Authorization:"Bearer "+(await authToken() || CFG.SUPABASE_ANON_KEY) }
    });
    if(!r.ok) throw new Error("flash "+r.status);
    return r.json();
  }
  async function flashPatch(path, body){
    const r = await fetchTimeout(CFG.SUPABASE_URL + "/rest/v1/" + path, {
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
    // Relâmpago só facil+medio (sem absurdo). Se a moeda não tiver
    // nenhum facil/medio (catálogo todo dificil), cai no catálogo
    // inteiro em vez de travar a partida já pareada — último caso.
    const pool = M.commonPool ? M.commonPool(catalog) : catalog;
    const product = (M.pickRandomProducts
      ? M.pickRandomProducts(pool.length ? pool : catalog, 1)[0]
      : catalog[Math.floor(Math.random()*catalog.length)]);
    const match = { currency, product_slug:product.slug, price_cents:product.priceCents,
      player_a_key:flashKey(), player_b_key:partner.player_key,
      player_a_name:flashState.name, player_b_name:partner.player_name,
      player_a_icon: window.TQ_currentAvatarIcon ? TQ_currentAvatarIcon() : null,
      player_b_icon: partner.player_icon || null,
      player_a_user:(window.TQ_AUTH&&TQ_AUTH.loggedIn&&TQ_AUTH.user)?TQ_AUTH.user.id:null,
      player_b_user:partner.user_id||null, status:"playing" };
    const r = await fetchTimeout(CFG.SUPABASE_URL + "/rest/v1/flash_matches", {
      method:"POST",
      headers:{ apikey:CFG.SUPABASE_ANON_KEY,
        Authorization:"Bearer "+(await authToken() || CFG.SUPABASE_ANON_KEY),
        "Content-Type":"application/json", Prefer:"return=representation" },
      body: JSON.stringify(match)
    });
    if(!r.ok){
      const slim = {...match}; delete slim.player_a_icon; delete slim.player_b_icon;
      const r2 = await fetchTimeout(CFG.SUPABASE_URL + "/rest/v1/flash_matches", {
        method:"POST",
        headers:{ apikey:CFG.SUPABASE_ANON_KEY,
          Authorization:"Bearer "+(await authToken() || CFG.SUPABASE_ANON_KEY),
          "Content-Type":"application/json", Prefer:"return=representation" },
        body: JSON.stringify(slim)
      });
      if(!r2.ok) throw new Error("match "+r2.status);
      const rows2 = await r2.json();
      return rows2[0];
    }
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
    const name = cleanName(nameInput && nameInput.value) || cleanName(myName()) || "Jogador";
    const err = document.getElementById("flash-error");
    if(!sbOn()){
      flashStarting = false;
      if(goBtn){ goBtn.disabled = false; goBtn.textContent = "⚡ Procurar adversário"; }
      err.textContent = "O relâmpago precisa do servidor do jogo, que não está configurado neste endereço.";
      return;
    }
    newFlashKey();
    const st = { name, startedAt:Date.now(), matchId:null, role:null,
                 counted:false, phase:"searching", currency };
    flashState = st;
    if(window.TQ_setCurrencyLocked) TQ_setCurrencyLocked(true);
    try{ await flashInsertQueue(name); }
    catch(e){
      flashStarting = false;
      if(flashState===st) flashState = null;
      if(window.TQ_setCurrencyLocked) TQ_setCurrencyLocked(false);
      if(goBtn && document.body.contains(goBtn)){ goBtn.disabled = false; goBtn.textContent = "⚡ Procurar adversário"; }
      if(err && document.body.contains(err))
        err.textContent = navigator.onLine===false
          ? "Você está offline. Confere a conexão e tenta de novo."
          : "Não consegui entrar na fila agora. Confere a internet e tenta de novo.";
      return;
    }
    flashStarting = false;
    if(flashState!==st || mode!=="flash"){ leaveFlash(); return; }
    renderFlashSearching();
    flashTimer = setInterval(flashTick, 2000);
    flashTick();
  }
  function renderFlashSearching(message){
    // Re-render (60s sem ninguém) não derruba o foco de quem estava
    // no Cancelar; primeira entrada na fila leva o foco pra ele.
    const hadFocus = document.activeElement &&
      ["flash-go","flash-cancel","flash-again"].includes(document.activeElement.id);
    $("#screen").innerHTML = `<div class="card"><div class="flash-search">
      <div class="flash-radar" aria-hidden="true">⚡</div>
      <h2>Procurando adversário…</h2>
      <p class="muted" role="status">${message || "Assim que outra pessoa clicar no relâmpago, vocês caem na mesma partida. Pessoa de verdade, sem robô."}</p>
      <p class="muted small" id="flash-net" role="status"></p>
      <p class="muted small" id="flash-wait-time"></p>
      <button class="btn secondary" id="flash-cancel">Cancelar busca</button></div></div>`;
    const cancel = document.getElementById("flash-cancel");
    cancel.onclick = (e)=>{
      if(e.currentTarget.disabled) return;
      e.currentTarget.disabled = true;
      leaveFlash();
      renderFlash("Busca cancelada. Toca em procurar quando quiser tentar de novo.");
    };
    if(hadFocus) cancel.focus();
  }
  let flashTicking = false;
  async function flashTick(){
    if(!flashState || flashState.phase!=="searching" || flashTicking) return;
    flashTicking = true;
    try{ await flashTickInner(); } finally{ flashTicking = false; }
  }
  async function flashTickInner(){
    const st = flashState;
    if(!st) return;
    const waitEl = document.getElementById("flash-wait-time");
    const waited = Math.floor((Date.now()-st.startedAt)/1000);
    if(waitEl) waitEl.textContent = waited>=5 ? `Esperando há ${waited}s…` : "";
    if(waited >= 20 && !st.timeoutShown){
      st.timeoutShown = true;
      renderFlashSearching("Ainda não apareceu ninguém. O relâmpago só pareia com pessoa real, sem robô — continua esperando ou sai pra outro modo, sem perder nada.");
      const again = document.createElement("button");
      again.className = "btn"; again.textContent = "Continuar esperando";
      again.onclick = async ()=>{
        if(flashState!==st) return;
        st.startedAt = Date.now(); st.timeoutShown = false;
        try{ await flashInsertQueue(st.name); }catch(e){}
        if(flashState===st) renderFlashSearching();
      };
      const cancel = document.getElementById("flash-cancel");
      if(cancel) cancel.before(again);
      const duelBtn = document.createElement("button");
      duelBtn.className = "btn secondary"; duelBtn.textContent = "Chamar amigo no duelo com código ⚔️";
      duelBtn.onclick = ()=>{
        leaveFlash();
        setMode("duel",{push:true});
      };
      if(cancel) cancel.before(duelBtn);
      const freeBtn = document.createElement("button");
      freeBtn.className = "btn secondary"; freeBtn.textContent = "Jogar modo livre enquanto isso";
      freeBtn.onclick = ()=>{
        leaveFlash();
        setMode("free",{push:true});
      };
      if(cancel) cancel.before(freeBtn);
    }
    let rows;
    try{
      rows = await flashFetch(`flash_queue?currency=eq.${st.currency}&status=in.(waiting,matched)&order=created_at.asc&select=*`);
      const net = document.getElementById("flash-net");
      if(net && net.textContent) net.textContent = "";
    }catch(e){
      // Sem rede a fila não anda: avisa na tela em vez de só contar
      // o tempo como se estivesse tudo bem.
      const net = document.getElementById("flash-net");
      const msg = navigator.onLine===false
        ? "Você está offline — a busca pausa até a conexão voltar."
        : "Sem contato com o servidor agora — tentando de novo…";
      if(net && net.textContent !== msg) net.textContent = msg;
      return;
    }
    if(flashState!==st) return; // cancelou/trocou de modo durante a busca
    const now = Date.now();
    const decision = M.nextMatchAction(rows, flashKey(), now);
    if(decision.action === "expired"){
      try{ await flashInsertQueue(st.name); }catch(e){}
      return;
    }
    if(decision.action === "matched" && decision.matchId){
      stopFlashTimer();
      st.phase = "playing";
      await openFlashMatch(decision.matchId);
      return;
    }
    if(decision.action === "pair"){
      const partner = rows.find(r=>r.player_key===decision.partnerKey);
      if(!partner) return;
      stopFlashTimer();
      st.phase = "playing";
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
          if(flashState!==st) return;
          st.phase = "searching";
          flashTimer = setInterval(flashTick, 2000); return;
        }
        await flashPatch(`flash_queue?player_key=eq.${encodeURIComponent(flashKey())}`,
          {status:"matched", match_id:match.id});
        await openFlashMatch(match.id);
      }catch(e){
        if(flashState!==st) return;
        st.phase = "searching";
        flashTimer = setInterval(flashTick, 2000);
      }
    }
  }
  async function openFlashMatch(matchId){
    let rows;
    try{ rows = await flashFetch(`flash_matches?id=eq.${encodeURIComponent(matchId)}&select=*`); }
    catch(e){ renderFlash(navigator.onLine===false
      ? "Você está offline. Confere a conexão e procura de novo."
      : "A partida não abriu agora. Procura de novo em instantes."); return; }
    const match = rows && rows[0];
    if(!match){ renderFlash("Essa partida não existe mais. Procura outro adversário."); return; }
    const role = match.player_a_key===flashKey() ? "a" : "b";
    if(!CUR[match.currency]) match.currency = currency;
    flashState = { ...(flashState||{}), matchId, role, counted:false,
                   phase:"playing", currency:match.currency };
    if(window.TQ_setCurrencyLocked) TQ_setCurrencyLocked(true);
    const product = catalog.find(p=>p.slug===match.product_slug) ||
      {slug:match.product_slug, name:"Produto misterioso", category:"Relâmpago",
       store:"loja", collectedAt:"", priceCents:match.price_cents};
    const rivalName = cleanName(role==="a" ? match.player_b_name : match.player_a_name) || "Adversário";
    const myNameNow = cleanName(role==="a" ? match.player_a_name : match.player_b_name) || "Você";
    $("#screen").innerHTML = `<div class="card"><div class="muted small">⚡ Duelo relâmpago · 1 produto · quem chegar mais perto ganha</div>
      <div class="flash-vs"><div class="who">${window.TQ_avatarHtml?TQ_avatarHtml({name:myNameNow,icon:role==="a"?match.player_a_icon:match.player_b_icon,size:40}):""}<br>${esc(myNameNow)}<br><span class="muted small">você</span></div>
      <div class="vs">×</div><div class="who">${window.TQ_avatarHtml?TQ_avatarHtml({name:rivalName,icon:role==="a"?match.player_b_icon:match.player_a_icon,size:40}):""}<br>${esc(rivalName)}</div></div>
      ${productCard(product, match.currency)}${guessFormHtml("Chutar e torcer", match.currency)}</div>`;
    bindGuess(async g=>{
      const col = role==="a" ? "guess_a_cents" : "guess_b_cents";
      if(flashState) { flashState.myGuess = g; flashState.phase = "waitingGuess";
                        flashState.guessSentAt = Date.now(); }
      try{ await flashPatch(`flash_matches?id=eq.${encodeURIComponent(matchId)}`, {[col]:g}); }catch(e){}
      renderFlashWaitingGuess(match, product, role, g);
      stopFlashTimer();
      flashTimer = setInterval(()=>flashResultTick(matchId, product, role), 2000);
      flashResultTick(matchId, product, role);
    }, {cur:match.currency, priceCents:match.price_cents, context:"flash"});
  }
  function renderFlashWaitingGuess(match, product, role, myGuess){
    const rivalName = cleanName(role==="a" ? match.player_b_name : match.player_a_name) || "seu adversário";
    $("#screen").innerHTML = `<div class="card"><div class="flash-search">
      <div class="flash-radar">⚡</div><h2>Chute enviado!</h2>
      <p class="muted">Seu chute: <strong style="color:var(--lime)">${fmt(myGuess, match.currency)}</strong></p>
      <p class="muted" role="status" aria-live="polite">⏳ Aguardando ${esc(rivalName)} chutar… o resultado aparece aqui sozinho.</p>
      <p class="muted small" id="flash-guess-wait"></p></div></div>`;
  }
  let flashResultTicking = false;
  async function flashResultTick(matchId, product, role){
    if(flashResultTicking || !flashState || flashState.matchId!==matchId) return;
    flashResultTicking = true;
    try{ await flashResultTickInner(matchId, product, role); }
    finally{ flashResultTicking = false; }
  }
  async function flashResultTickInner(matchId, product, role){
    const st = flashState;
    let rows;
    try{ rows = await flashFetch(`flash_matches?id=eq.${encodeURIComponent(matchId)}&select=*`); }
    catch(e){ return; }
    if(flashState!==st) return;
    const match = rows && rows[0];
    if(!match) return;
    const myCol = role==="a" ? "guess_a_cents" : "guess_b_cents";
    const rivalCol = role==="a" ? "guess_b_cents" : "guess_a_cents";
    // Meu chute não chegou ao banco (rede caiu no envio): reenvia.
    if(match[myCol]==null && st.myGuess){
      try{ await flashPatch(`flash_matches?id=eq.${encodeURIComponent(matchId)}`,
        {[myCol]:st.myGuess}); }catch(e){}
      return;
    }
    if(match[rivalCol]==null){
      const waited = Math.floor((Date.now()-(st.guessSentAt||Date.now()))/1000);
      const waitEl = document.getElementById("flash-guess-wait");
      if(waitEl && waited>=10)
        waitEl.textContent = `Esperando há ${waited}s… se o adversário não chutar em 2 minutos, a partida fecha e você vence por W.O.`;
      if(waited < 120) return;
      // Rival sumiu: fecha a partida (flashWinner trata chute ausente).
      match[rivalCol] = null;
    }
    stopFlashTimer();
    st.phase = "done";
    if(window.TQ_setCurrencyLocked) TQ_setCurrencyLocked(false);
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
      s.matchesPlayed = (s.matchesPlayed||0)+1;
      if(winner===role) s.flashWins = (s.flashWins||0)+1;
      saveLocalStats(s);
      const pl = player(); pl.totalPoints=(pl.totalPoints||0)+scoreFor(role==="a"?match.guess_a_cents:match.guess_b_cents, match.price_cents); savePlayer(pl);
      syncStatsToAccount(); renderProfile();
    }
    const myGuess = role==="a" ? match.guess_a_cents : match.guess_b_cents;
    const rivalGuess = role==="a" ? match.guess_b_cents : match.guess_a_cents;
    const rivalWo = !(Number(rivalGuess)>0);
    const myNameNow = cleanName(role==="a" ? match.player_a_name : match.player_b_name) || "Você";
    const rivalName = cleanName(role==="a" ? match.player_b_name : match.player_a_name) || "Adversário";
    const title = winner==="tie" ? "Empate! 🤝" : winner===role ? "🏆 Você ganhou o relâmpago!" : `⚡ ${esc(rivalName)} ganhou dessa vez`;
    $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">${title}</h2>
      <div class="cat">${esc(product.category)}</div><div class="pname">${esc(product.name)}</div>
      <div class="reveal" role="status" aria-live="polite" data-g="${Number(myGuess)||0}" data-p="${Number(match.price_cents)||0}"><div class="price">${fmt(match.price_cents, match.currency)}</div>
      <div class="source-seal"><span class="seal-tag" aria-hidden="true">🏷️</span><span>Valor tirado de: <strong>${esc(product.store||"")}</strong>${product.collectedAt?` <span class="seal-date">· conferido em ${fmtDate(product.collectedAt)}</span>`:""}</span></div></div>
      <table class="rank"><tr><th scope="col">Jogador</th><th scope="col">Chute</th><th scope="col">Pontos</th></tr>
      <tr class="me"><td>${window.TQ_avatarHtml?TQ_avatarHtml({name:myNameNow,icon:role==="a"?match.player_a_icon:match.player_b_icon,size:26}):""}${esc(myNameNow)} <span class="you">você</span></td><td>${fmt(myGuess,match.currency)}</td><td>${scoreFor(myGuess,match.price_cents)}</td></tr>
      <tr><td>${window.TQ_avatarHtml?TQ_avatarHtml({name:rivalName,icon:role==="a"?match.player_b_icon:match.player_a_icon,size:26}):""}${esc(rivalName)}</td><td>${rivalWo?"não chutou (W.O.)":fmt(rivalGuess,match.currency)}</td><td>${scoreFor(rivalGuess,match.price_cents)}</td></tr></table>
      ${shareButtonsHtml("flash")}
      <button class="btn" id="flash-again">⚡ Buscar outro adversário</button>
      <button class="btn secondary" id="flash-back">Voltar</button></div>
      <div class="ad-slot" data-ad-slot="flash-result">Publicidade</div>`;
    initAds();
    bindShareButtons("flash", {modeLabel:"Duelo relâmpago ⚡",
      score:scoreFor(myGuess,match.price_cents), max:1000,
      subtitle:`${myNameNow} × ${rivalName}`,
      text:`Duelo relâmpago no Tá Quanto? ⚡ ${myNameNow} ${fmt(myGuess,match.currency)} × ${rivalWo?"W.O.":fmt(rivalGuess,match.currency)} ${rivalName} (preço: ${fmt(match.price_cents,match.currency)})`});
    document.getElementById("flash-again").onclick = (e)=>{
      if(e.currentTarget.disabled) return;
      e.currentTarget.disabled = true; e.currentTarget.textContent = "Entrando na fila…";
      newFlashKey();
      const st = { name:myNameNow, startedAt:Date.now(), matchId:null, role:null,
                   counted:false, phase:"searching", currency };
      flashState = st;
      if(window.TQ_setCurrencyLocked) TQ_setCurrencyLocked(true);
      flashInsertQueue(myNameNow).then(()=>{
        if(flashState!==st || mode!=="flash"){ leaveFlash(); return; }
        renderFlashSearching();
        stopFlashTimer();
        flashTimer = setInterval(flashTick, 2000); flashTick();
      }).catch(()=>{ if(flashState===st) flashState=null;
        renderFlash(navigator.onLine===false
          ? "Você está offline. Confere a conexão e tenta de novo."
          : "Não consegui entrar na fila agora. Confere a internet e tenta de novo."); });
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
