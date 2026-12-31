"use strict";
/* Tá Quanto? — foguinho clicável + ícones de perfil (bichinhos).
   Lógica pura (grade de ícones, calendário/sequência) em js/modos-core.js.
   Reusa globais do app.js: player, savePlayer, store, esc, todayStr,
   setMode; e window.TQ_AUTH (conta) quando logado.
   Escolha do ícone: profiles.avatar_icon na conta (id do bichinho ou
   'google' = prefere a foto do Google) e player.avatarIcon no aparelho
   para visitante. Sem escolha: foto do Google, senão inicial do nome. */
(function(){
  const M = window.TQ_MODOS;
  if(!M || !M.PROFILE_ICONS) return;
  const $ = s => document.querySelector(s);

  function localIcon(){
    try{ return M.normalizeAvatarIcon(player().avatarIcon); }catch(e){ return null; }
  }
  function accountIcon(){
    const p = window.TQ_AUTH && TQ_AUTH.profile;
    return p ? M.normalizeAvatarIcon(p.avatar_icon) : null;
  }
  /* Escolha vigente: conta manda quando logado; visitante usa o aparelho. */
  function currentIcon(){
    if(window.TQ_AUTH && TQ_AUTH.loggedIn){
      const a = accountIcon();
      if(a) return a;
    }
    return localIcon();
  }
  window.TQ_currentAvatarIcon = currentIcon;
  function isOwner(){
    return !!(window.TQ_AUTH && TQ_AUTH.profile && TQ_AUTH.profile.is_owner);
  }
  window.TQ_isOwner = isOwner;

  /* Avatar em qualquer lugar (perfil, ranking, duelo, relâmpago):
     bichinho escolhido > foto do Google > inicial do nome.
     icon 'google' = foto do Google de propósito.
     Placeholder de VISITANTE (sem ícone, sem foto, sem conta) não é
     letra: é a logo do site, o "?" lima no círculo (pedido do Shi). */
  function guestLogoHtml(cls, style, size){
    return `<span class="${cls} tq-avatar-logo" style="${style}" role="img" aria-label="Visitante"><svg viewBox="0 0 24 24" width="66%" height="66%" fill="currentColor" aria-hidden="true"><circle cx="12" cy="8" r="4.4"/><path d="M3.5 21c.6-4.6 4.1-7 8.5-7s7.9 2.4 8.5 7z"/></svg></span>`;
  }
  function avatarHtml(opts){
    opts = opts || {};
    const name = String(opts.name || "Jogador");
    const icon = M.normalizeAvatarIcon(opts.icon);
    const size = opts.size || 24;
    const cls = "tq-avatar" + (opts.className ? " " + opts.className : "");
    const style = `width:${size}px;height:${size}px;font-size:${Math.round(size*0.62)}px`;
    const pic = icon === "google" || !icon ? opts.avatarUrl : "";
    if(icon && icon !== "google"){
      const def = M.profileIconById(icon);
      const tier = def.tier ? ` tq-avatar-tier-${def.tier}` : "";
      // Arte das folhas do Shi por cima do emoji (fallback se falhar).
      return `<span class="${cls} tq-avatar-icon${tier}" style="${style};background:${def.color}" role="img" aria-label="Ícone de perfil: ${esc(def.label)}"><span aria-hidden="true">${def.emoji}</span><img class="tq-avatar-img" src="${esc(def.img)}" alt="" width="${size}" height="${size}" loading="lazy" decoding="async" onerror="this.remove()"></span>`;
    }
    if(pic) return `<img class="${cls} tq-avatar-photo" src="${esc(pic)}" alt="" width="${size}" height="${size}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.outerHTML='<span class=\\'${cls} tq-avatar-initial\\' style=\\'${style}\\'>${esc(name.slice(0,1).toUpperCase())}</span>'">`;
    if(opts.guest || name === "Jogador anônimo")
      return guestLogoHtml(cls, style, size);
    return `<span class="${cls} tq-avatar-initial" style="${style}" aria-hidden="true">${esc(name.slice(0,1).toUpperCase())}</span>`;
  }
  window.TQ_avatarHtml = avatarHtml;
  window.TQ_myAvatarHtml = function(size){
    const logged = window.TQ_AUTH && TQ_AUTH.loggedIn && TQ_AUTH.profile;
    return avatarHtml({
      name: logged ? TQ_AUTH.profile.display_name : (player().name || "Você"),
      avatarUrl: logged ? TQ_AUTH.profile.avatar_url : "",
      icon: currentIcon(), size: size || 24,
      guest: !logged && !currentIcon()
    });
  };

  /* ---------- Escolher ícone (grade estilo gamerpic) ----------
     Prévia grande do escolhido no topo, grade generosa de círculos
     coloridos e Salvar/Cancelar: tocar só pré-visualiza, salvar grava. */
  let pendingIcon = undefined; // undefined = sem edição em andamento
  let previewLockedId = null;  // especial bloqueado sendo espiado
  let lastStats = {};          // stats do último render do perfil

  function specialButtonHtml(icon, state, sel){
    const locked = !state.unlocked;
    const mystery = icon.ownerOnly && locked;
    return `<button type="button"
        class="icon-pick icon-pick-special ${sel===icon.id?"on":""} ${locked?"locked":""} ${previewLockedId===icon.id?"peeking":""}"
        data-avatar-icon="${icon.id}" data-icon-locked="${locked?"1":""}"
        aria-pressed="${sel===icon.id}"
        aria-label="Ícone especial ${mystery?"misterioso":esc(icon.label)}${locked?" — bloqueado. "+esc(state.requirement):" — desbloqueado"}"
        title="${mystery?"???":esc(icon.label)}${locked?" 🔒 "+esc(state.requirement):""}">
        ${mystery
          ? `<span class="tq-avatar tq-avatar-icon tq-avatar-tier-criador tq-avatar-mystery" style="width:52px;height:52px;font-size:32px;background:#111" aria-hidden="true">❔</span>`
          : avatarHtml({icon:icon.id, size:52})}
        ${icon.fav?`<span class="icon-fav" aria-hidden="true" title="Favorito">⭐</span>`:""}
        ${locked?`<span class="icon-lock" aria-hidden="true">${state.comingSoon?"⏳":"🔒"}</span>`:""}
        <span>${mystery?"???":esc(icon.label)}</span>
        <span class="icon-req">${icon.rarity?esc(M.RARITY_CONFIG[icon.rarity].label)+" · ":""}${state.comingSoon?"em breve":mystery?"exclusivo do criador":locked?esc(state.missingText):"desbloqueado ✅"}</span>
      </button>`;
  }

  function pickerHtml(stats){
    if(stats) lastStats = stats;
    const cur = currentIcon();
    const sel = pendingIcon === undefined ? cur : pendingIcon;
    const logged = window.TQ_AUTH && TQ_AUTH.loggedIn && TQ_AUTH.profile;
    const name = logged ? TQ_AUTH.profile.display_name : (player().name || "Você");
    const peek = previewLockedId ? M.profileIconById(previewLockedId) : null;
    const peekState = peek ? M.iconUnlockState(peek, lastStats, {isOwner:isOwner()}) : null;
    const previewIcon = peek ? peek.id : sel;
    const preview = peek && peek.ownerOnly
      ? `<span class="tq-avatar tq-avatar-icon tq-avatar-tier-criador tq-avatar-mystery" style="width:92px;height:92px;font-size:57px;background:#111" role="img" aria-label="Ícone misterioso exclusivo do criador">❔</span>`
      : avatarHtml({name,
          avatarUrl: logged ? TQ_AUTH.profile.avatar_url : "",
          icon: previewIcon, size: 92,
          guest: !logged && !previewIcon});
    const selLabel = peek
      ? `${peek.ownerOnly?"???":peek.label} 🔒 — ${peekState.requirement}. ${peekState.missingText}`
      : sel === "google" ? "Foto do Google"
      : sel ? M.profileIconById(sel).label
      : (logged ? "Inicial do nome" : "Logo do Tá Quanto?");
    const dirty = pendingIcon !== undefined && pendingIcon !== cur;
    const googleBtn = logged
      ? `<button type="button" class="icon-pick icon-pick-google ${sel==="google"?"on":""}"
           data-avatar-icon="google" aria-pressed="${sel==="google"}"
           aria-label="Usar foto do Google" title="Usar foto do Google">
           ${avatarHtml({name, avatarUrl:TQ_AUTH.profile.avatar_url, icon:"google", size:52})}
           <span>Foto do Google</span></button>`
      : "";
    const specials = M.specialIconStates(lastStats, {isOwner:isOwner()});
    const unlockedCount = specials.filter(s=>s.state.unlocked).length;
    return `<div class="icon-picker">
      <h3 style="margin:18px 0 4px">Seu ícone de perfil</h3>
      <p class="muted small">Escolhe um ícone — ele aparece no perfil, no ranking e nos duelos.${logged?" Fica salvo na sua conta.":" Fica salvo neste aparelho; entrando com o Google, salva na conta."}</p>
      <div class="icon-picker-bar">
      <div class="icon-preview" aria-live="polite">
        ${preview}
        <div><strong>${esc(name)}</strong><br>
        <span class="muted small">${esc(selLabel)}${dirty && !peek?" · toque em Salvar pra confirmar":""}</span>
        ${peek && !peek.ownerOnly ? `<span class="icon-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${peekState.goal}" aria-valuenow="${Math.min(peekState.current,peekState.goal)}" aria-label="Progresso: ${peekState.current} de ${peekState.goal}"><i style="width:${Math.round(peekState.progress0a1*100)}%"></i></span><span class="muted small">${peekState.current.toLocaleString("pt-BR")} / ${peekState.goal.toLocaleString("pt-BR")}</span>` : ""}
        </div>
      </div>
      <div class="icon-actions">
        <button type="button" class="btn" id="icon-save" ${dirty?"":"disabled"}>Salvar ícone</button>
        <button type="button" class="btn secondary" id="icon-cancel" ${dirty||peek?"":"disabled"}>Cancelar</button>
      </div>
      <p class="muted small" id="icon-pick-status" role="status" aria-live="polite"></p>
      </div>
      <div class="icon-grid" role="group" aria-label="Ícones de perfil">
        ${googleBtn}
        ${M.PROFILE_ICONS.map(i=>`
          <button type="button" class="icon-pick ${sel===i.id?"on":""}"
            data-avatar-icon="${i.id}" aria-pressed="${sel===i.id}"
            aria-label="Ícone ${esc(i.label)}" title="${esc(i.label)}">
            ${i.fav?`<span class="icon-fav" aria-hidden="true" title="Favorito">⭐</span>`:""}
            ${avatarHtml({icon:i.id, size:52})}
            <span>${esc(i.label)}</span></button>`).join("")}
      </div>
      <h3 style="margin:20px 0 4px">Ícones especiais 🔒</h3>
      <p class="muted small">Desbloqueia jogando: título, conquista e marco liberam ícone exclusivo. Você já tem ${unlockedCount} de ${specials.length}. Toca num bloqueado pra ver o que falta.</p>
      <div class="icon-grid" role="group" aria-label="Ícones especiais desbloqueáveis">
        ${specials.map(s=>specialButtonHtml(s.icon, s.state, sel)).join("")}
      </div>
    </div>`;
  }
  window.TQ_profilePickerHtml = pickerHtml;

  let choosing = false;
  async function chooseIcon(icon){
    icon = M.normalizeAvatarIcon(icon);
    if(!icon || choosing) return;
    // Bloqueado não seleciona (nem por chamada direta): especial só
    // com o requisito cumprido; criador só com is_owner na conta.
    const def = M.profileIconById(icon);
    if(def && (def.unlock || def.rarity || def.ownerOnly) &&
       !M.iconUnlockState(def, lastStats, {isOwner:isOwner()}).unlocked){
      previewLockedId = icon;
      if(window.TQ_renderProfile) TQ_renderProfile();
      return;
    }
    choosing = true;
    const stSaving = $("#icon-pick-status");
    if(stSaving) stSaving.textContent = "Salvando ícone…";
    const saveBtn = $("#icon-save");
    if(saveBtn){ saveBtn.disabled = true; saveBtn.setAttribute("aria-busy","true"); }
    // Aparelho primeiro (visitante e reserva), conta em seguida.
    try{ const p = player(); p.avatarIcon = icon; savePlayer(p); }catch(e){}
    let accountSaved = null;
    if(window.TQ_AUTH && TQ_AUTH.loggedIn && TQ_AUTH.setAvatarIcon){
      try{ accountSaved = await TQ_AUTH.setAvatarIcon(icon); }
      catch(e){ accountSaved = false; }
    }
    choosing = false;
    pendingIcon = undefined;
    previewLockedId = null;
    refreshProfileButton();
    if(window.TQ_renderProfile) await TQ_renderProfile();
    refreshPopPicker();
    if(window.TQ_refreshRanking) TQ_refreshRanking();
    const st = $("#icon-pick-status");
    if(st) st.textContent = accountSaved === false
      ? "Ícone salvo neste aparelho. Na conta ele entra assim que o servidor atualizar — tenta salvar de novo depois."
      : (icon === "google" ? "Pronto: usando sua foto do Google. ✅"
         : `Pronto: seu ícone agora é o ${M.profileIconById(icon).label}. ✅`);
  }
  window.TQ_chooseAvatarIcon = chooseIcon;
  window.TQ_bindProfilePicker = function(root, stats){
    if(stats) lastStats = stats;
    const scope = root || document;
    scope.querySelectorAll("[data-avatar-icon]").forEach(btn=>{
      btn.onclick = ()=>{
        const id = M.normalizeAvatarIcon(btn.dataset.avatarIcon);
        if(btn.dataset.iconLocked === "1"){
          // Bloqueado: só espia o requisito, não seleciona.
          previewLockedId = id;
        }else{
          previewLockedId = null;
          pendingIcon = id;
        }
        if(window.TQ_renderProfile) TQ_renderProfile();
        refreshPopPicker();
      };
    });
    const save = scope.querySelector("#icon-save");
    if(save) save.onclick = ()=>{ if(pendingIcon !== undefined) chooseIcon(pendingIcon); };
    const cancel = scope.querySelector("#icon-cancel");
    if(cancel) cancel.onclick = ()=>{
      pendingIcon = undefined;
      previewLockedId = null;
      if(window.TQ_renderProfile) TQ_renderProfile();
      refreshPopPicker();
    };
  };

  /* Logou com ícone já escolhido no aparelho e conta sem escolha:
     sobe a escolha pra conta (uma vez, sem sobrescrever a da conta). */
  let syncedFor = null;
  function syncLocalIconToAccount(){
    if(!(window.TQ_AUTH && TQ_AUTH.loggedIn && TQ_AUTH.user)) return;
    if(syncedFor === TQ_AUTH.user.id) return;
    syncedFor = TQ_AUTH.user.id;
    const local = localIcon();
    if(local && !accountIcon() && TQ_AUTH.setAvatarIcon)
      TQ_AUTH.setAvatarIcon(local).catch(()=>{});
    else if(accountIcon()){
      try{ const p = player();
        if(p.avatarIcon !== accountIcon()){ p.avatarIcon = accountIcon(); savePlayer(p); }
      }catch(e){}
    }
  }


  /* ---------- Botão de perfil no topo + painel sobreposto ----------
     Ícones NÃO ficam mais lá embaixo: o botão no topo (avatar + nick)
     abre uma aba sobreposta (drawer), não outra página. Dentro:
     avatar grande, nick editável, título/progresso, foguinho, pontos,
     medalhas e personalização (ícones + foto do Google) — o conteúdo
     é o #profile renderizado pelo modos.js (TQ_renderProfile). */
  function myNick(){
    if(window.TQ_AUTH && TQ_AUTH.loggedIn && TQ_AUTH.profile)
      return TQ_AUTH.profile.display_name || "Jogador";
    try{ return player().name || "Perfil"; }catch(e){ return "Perfil"; }
  }
  function refreshProfileButton(){
    const btn = $("#profile-btn"); if(!btn) return;
    const nick = myNick();
    const av = $("#profile-btn-avatar");
    if(av) av.innerHTML = avatarHtml({
      name: nick === "Perfil" ? "Você" : nick,
      avatarUrl: (window.TQ_AUTH && TQ_AUTH.profile)
        ? TQ_AUTH.profile.avatar_url : "",
      icon: currentIcon(), size: 32,
      guest: !(window.TQ_AUTH && TQ_AUTH.loggedIn) && !currentIcon()});
    const label = $("#profile-btn-nick");
    if(label) label.textContent = nick;
    btn.setAttribute("aria-label",
      `Abrir meu perfil${nick && nick !== "Perfil" ? " de " + nick : ""}`);
  }
  window.TQ_refreshProfileButton = refreshProfileButton;

  /* Modal de verdade: Tab circula dentro do painel do topo e o fundo
     fica inert (sem clique/foco atrás). Sem inert (navegador velho),
     a armadilha de Tab continua segurando o teclado. */
  function trapTab(e, container){
    if(e.key !== "Tab" || !container) return;
    const items = [...container.querySelectorAll(
      'button:not([disabled]),input:not([disabled]),select:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])')]
      .filter(el=>el.offsetParent !== null || el === document.activeElement);
    if(!items.length){ e.preventDefault(); return; }
    const first = items[0], last = items[items.length-1];
    if(e.shiftKey && (document.activeElement === first ||
        !container.contains(document.activeElement))){
      e.preventDefault(); last.focus();
    }else if(!e.shiftKey && (document.activeElement === last ||
        !container.contains(document.activeElement))){
      e.preventDefault(); first.focus();
    }
  }
  function setInert(el, on){
    if(el && "inert" in el) el.inert = !!on;
  }
  function setExpanded(sel, on){
    document.querySelectorAll(sel).forEach(b=>
      b.setAttribute("aria-expanded", on ? "true" : "false"));
  }

  let profileLastFocus = null;
  function ensureProfileOverlay(){
    let ov = $("#profile-overlay");
    if(ov) return ov;
    ov = document.createElement("div");
    ov.id = "profile-overlay";
    ov.className = "profile-overlay";
    ov.hidden = true;
    ov.innerHTML = `<div class="profile-panel" role="dialog" aria-modal="true"
        aria-labelledby="profile-title" id="profile-panel">
      <button type="button" class="profile-close" id="profile-close"
        aria-label="Fechar perfil">✕</button>
      <h2 id="profile-title">Meu perfil</h2>
      <div id="profile" aria-busy="true"><p class="muted small" role="status">Carregando seu perfil…</p></div>
    </div>`;
    document.body.appendChild(ov);
    ov.addEventListener("click", e=>{ if(e.target === ov) closeProfile(); });
    ov.querySelector("#profile-close").onclick = closeProfile;
    return ov;
  }
  function profileKeys(e){
    // Foguinho aberto por cima: Esc/Tab são dele primeiro.
    if($("#streak-overlay")) return;
    if(e.key === "Tab"){ trapTab(e, $("#profile-panel")); return; }
    if(e.key !== "Escape") return;
    e.preventDefault(); closeProfile();
  }
  function openProfile(){
    const ov = ensureProfileOverlay();
    if(!ov.hidden) return;
    profileLastFocus = document.activeElement;
    ov.hidden = false;
    document.body.classList.add("tq-profile-open");
    setInert(document.querySelector(".wrap"), true);
    setExpanded("#profile-btn", true);
    document.addEventListener("keydown", profileKeys, true);
    const panel = $("#profile-panel"); if(panel) panel.scrollTop = 0;
    refreshProfileButton();
    if(window.TQ_renderProfile) TQ_renderProfile();
    const close = $("#profile-close"); if(close) close.focus();
  }
  function closeProfile(opts){
    const ov = $("#profile-overlay");
    if(!ov || ov.hidden) return;
    ov.hidden = true;
    document.body.classList.remove("tq-profile-open");
    setInert(document.querySelector(".wrap"), false);
    setExpanded("#profile-btn", false);
    document.removeEventListener("keydown", profileKeys, true);
    pendingIcon = undefined; previewLockedId = null;
    refreshProfileButton();
    if(!(opts && opts.noFocus) &&
       profileLastFocus && document.contains(profileLastFocus))
      profileLastFocus.focus();
    profileLastFocus = null;
  }
  window.TQ_openProfile = openProfile;
  window.TQ_closeProfile = closeProfile;
  window.TQ_profileIsOpen = ()=>{
    const ov = $("#profile-overlay"); return !!(ov && !ov.hidden);
  };

  /* ---------- Cardzinho de perfil (popover) ----------
     Clicar na bolinha do avatar abre SÓ o essencial, num cardzinho
     perto do avatar: ícone atual (com lápis de edição por cima),
     nick, título, foguinho e pontos. Conquistas, estatísticas e o
     resto moram no painel completo, que abre pelo "Ver tudo".
     O lápis troca a vista do cardzinho pra grade de ícones. */
  let popLastFocus = null;
  function popNickLocked(){
    if(window.TQ_AUTH && TQ_AUTH.loggedIn && TQ_AUTH.profile)
      return !!TQ_AUTH.profile.nick_locked;
    // Visitante: nick local escolhido também mostra o cadeado.
    try{ const st = M.localNickChangeState
        ? M.localNickChangeState(player()) : null;
      return !!(st && st.hasNick); }catch(e){ return false; }
  }
  function ensureProfilePop(){
    let pop = $("#profile-pop");
    if(pop) return pop;
    pop = document.createElement("div");
    pop.id = "profile-pop";
    pop.className = "profile-pop";
    pop.hidden = true;
    pop.innerHTML = `<div class="profile-pop-card" role="dialog"
        aria-label="Meu perfil" id="profile-pop-card"></div>`;
    document.body.appendChild(pop);
    pop.addEventListener("click", e=>{ if(e.target === pop) closeProfilePop(); });
    return pop;
  }
  function popKeys(e){
    if($("#streak-overlay")) return;
    if(e.key === "Tab"){ trapTab(e, $("#profile-pop-card")); return; }
    if(e.key !== "Escape") return;
    e.preventDefault(); closeProfilePop();
  }
  function renderProfilePop(){
    const pop = ensureProfilePop();
    const card = pop.querySelector("#profile-pop-card");
    const logged = !!(window.TQ_AUTH && TQ_AUTH.loggedIn && TQ_AUTH.profile);
    const nick = myNick();
    let pts = 0, lv = { title:"Novato", icon:"🪙", level:1 };
    try{
      pts = (player() && player().totalPoints) || 0;
      lv = M.levelFor(pts);
    }catch(e){}
    const streak = streakData();
    const locked = popNickLocked();
    // Troca de nick no cardzinho: só o resumo — a troca em si (form,
    // anúncios) mora no painel completo ("Ver tudo"). Visitante vê o
    // resumo da regra local (mesma contagem de dias do aparelho).
    const changeState = (logged && window.TQ_AUTH && TQ_AUTH.nickChangeState)
      ? TQ_AUTH.nickChangeState()
      : (!logged && M.localNickChangeState ? M.localNickChangeState(player()) : null);
    card.innerHTML = `
      <div class="pop-view" id="pop-view-card">
        <button type="button" class="pop-close" id="pop-close"
          aria-label="Fechar perfil">✕</button>
        <div class="pop-avatar-wrap">
          ${avatarHtml({ name: nick === "Perfil" ? "Você" : nick,
              avatarUrl: logged ? TQ_AUTH.profile.avatar_url : "",
              icon: currentIcon(), size: 76,
              guest: !logged && !currentIcon() })}
          <button type="button" class="pop-pencil" id="pop-edit-icon"
            aria-label="Trocar ícone de perfil" title="Trocar ícone">✏️</button>
        </div>
        <div class="pop-nick">${esc(nick)}${locked
          ? ` <span class="nick-lock" title="Nick único — troca a cada 30 dias ou com anúncio premiado" aria-label="Nick único">🔒</span>` : ""}</div>
        <div class="pop-title">${esc(lv.icon || "🎯")} ${esc(lv.title)} · Nível ${lv.level}</div>
        <div class="pop-stats">
          <button type="button" class="pop-stat" id="pop-streak"
            aria-haspopup="dialog" aria-expanded="false"
            aria-label="Foguinho: ${streak.current} dias seguidos. Abrir painel da sequência">
            <strong>🔥 ${streak.current}</strong>
            <span>${streak.current === 1 ? "dia seguido" : "dias seguidos"}</span>
          </button>
          <div class="pop-stat" role="img"
            aria-label="${pts.toLocaleString("pt-BR")} pontos">
            <strong>${pts.toLocaleString("pt-BR")}</strong><span>pontos</span>
          </div>
        </div>
        ${logged && !locked
          ? `<p class="pop-hint">Você ainda não escolheu seu nick — ele é <strong>único</strong>, só seu.
               <button type="button" class="pop-link" id="pop-set-nick">Escolher nick</button></p>`
          : ""}
        ${locked && changeState
          ? (changeState.canChange
            ? `<p class="pop-hint">Troca de nick liberada.
                 <button type="button" class="pop-link" id="pop-change-nick">Trocar nick</button></p>`
            : `<p class="pop-hint">🔒 Troca de nick em ${changeState.daysLeft} ${changeState.daysLeft===1?"dia":"dias"} — ou com ${changeState.adsNeeded} anúncios premiados (em breve).</p>`)
          : ""}
        <button type="button" class="btn secondary pop-see-all" id="pop-see-all">Ver tudo</button>
        ${logged
          ? `<button type="button" class="pop-link pop-account" id="pop-signout">Sair da conta</button>`
          : `<button type="button" class="pop-link pop-account" id="pop-signin">Entrar com Google pra salvar nick, ícone e pontos</button>`}
      </div>
      <div class="pop-view" id="pop-view-picker" hidden>
        <div class="pop-picker-top">
          <button type="button" class="pop-back" id="pop-picker-back"
            aria-label="Voltar pro card de perfil">←</button>
          <strong>Trocar ícone</strong>
        </div>
        <div id="pop-picker-body"></div>
      </div>`;
    card.querySelector("#pop-close").onclick = closeProfilePop;
    card.querySelector("#pop-edit-icon").onclick = ()=>{
      card.querySelector("#pop-view-card").hidden = true;
      card.querySelector("#pop-view-picker").hidden = false;
      renderPopPicker();
      const back = card.querySelector("#pop-picker-back");
      if(back) back.focus();
    };
    card.querySelector("#pop-picker-back").onclick = ()=>renderProfilePop();
    const streakBtn = card.querySelector("#pop-streak");
    if(streakBtn) streakBtn.onclick = ()=>{
      closeProfilePop({noFocus:true}); openStreak(); };
    const seeAll = card.querySelector("#pop-see-all");
    if(seeAll) seeAll.onclick = ()=>{
      closeProfilePop({noFocus:true}); openProfile(); };
    const setNick = card.querySelector("#pop-set-nick");
    if(setNick) setNick.onclick = ()=>{
      closeProfilePop({noFocus:true}); openProfile();
      setTimeout(()=>{ const i = document.querySelector("#nick-input");
        if(i) i.focus(); }, 80); };
    const changeNick = card.querySelector("#pop-change-nick");
    if(changeNick) changeNick.onclick = ()=>{
      closeProfilePop({noFocus:true}); openProfile();
      setTimeout(()=>{ const b = document.querySelector("#nick-change-start");
        if(b) b.click();
        const i = document.querySelector("#nick-input");
        if(i) i.focus(); }, 80); };
    const signin = card.querySelector("#pop-signin");
    if(signin) signin.onclick = ()=>{
      if(window.TQ_AUTH && TQ_AUTH.signIn) TQ_AUTH.signIn(); };
    const signout = card.querySelector("#pop-signout");
    if(signout) signout.onclick = ()=>{
      closeProfilePop({noFocus:true});
      if(window.TQ_AUTH && TQ_AUTH.signOut) TQ_AUTH.signOut(); };
  }
  function renderPopPicker(){
    const body = $("#pop-picker-body");
    if(!body) return;
    body.innerHTML = pickerHtml(lastStats);
    window.TQ_bindProfilePicker(body, lastStats);
  }
  /* Grade aberta dentro do cardzinho acompanha preview/salvar/cancelar
     (o estado vive neste arquivo; o painel completo se atualiza junto
     pelo TQ_renderProfile que os handlers já chamam). */
  function refreshPopPicker(){
    const pop = $("#profile-pop");
    const view = $("#pop-view-picker");
    if(pop && !pop.hidden && view && !view.hidden) renderPopPicker();
  }
  function openProfilePop(){
    const pop = ensureProfilePop();
    if(!pop.hidden) return;
    if(window.TQ_profileIsOpen && TQ_profileIsOpen())
      closeProfile({noFocus:true});
    popLastFocus = document.activeElement;
    renderProfilePop();
    pop.hidden = false;
    document.body.classList.add("tq-pop-open");
    setInert(document.querySelector(".wrap"), true);
    setExpanded("#profile-btn", true);
    document.addEventListener("keydown", popKeys, true);
    // Stats frescos pra grade do lápis (o render do painel alimenta
    // lastStats, usado pelo picker do cardzinho e do painel).
    if(window.TQ_renderProfile) TQ_renderProfile();
    const close = pop.querySelector("#pop-close");
    if(close) close.focus();
  }
  function closeProfilePop(opts){
    const pop = $("#profile-pop");
    if(!pop || pop.hidden) return;
    pop.hidden = true;
    document.body.classList.remove("tq-pop-open");
    setInert(document.querySelector(".wrap"), false);
    setExpanded("#profile-btn", false);
    document.removeEventListener("keydown", popKeys, true);
    pendingIcon = undefined; previewLockedId = null;
    if(!(opts && opts.noFocus) &&
       popLastFocus && document.contains(popLastFocus))
      popLastFocus.focus();
    popLastFocus = null;
  }
  function toggleProfilePop(){
    const pop = $("#profile-pop");
    if(pop && !pop.hidden) closeProfilePop(); else openProfilePop();
  }
  window.TQ_openProfilePop = openProfilePop;
  window.TQ_closeProfilePop = closeProfilePop;
  window.TQ_profilePopIsOpen = ()=>{
    const p = $("#profile-pop"); return !!(p && !p.hidden);
  };

  /* Nick editável dentro do painel. Logado: nick único da conta
     (TQ_AUTH.rename checa disponibilidade e devolve sugestões).
     Visitante: o nick local segue a MESMA regra de troca da conta
     (1x a cada 30 dias, data em player.nickChangedAt no localStorage;
     anúncio premiado segue "em breve", sem crédito local) — só a
     unicidade é que vale pra conta. Duelo/convidado não passa aqui. */
  window.TQ_bindNickForm = function(root){
    const scope = root || document;
    const input = scope.querySelector("#nick-input");
    const save = scope.querySelector("#nick-save");
    const status = scope.querySelector("#nick-status");
    const sugg = scope.querySelector("#nick-suggestions");
    if(!input || !save) return;
    const logged = !!(window.TQ_AUTH && TQ_AUTH.loggedIn);
    const say = (msg, cls)=>{
      if(status){ status.textContent = msg || "";
        status.className = cls ? "small " + cls : "muted small"; }
    };
    const showSuggestions = list=>{
      if(!sugg) return;
      sugg.innerHTML = (list || []).map(n=>
        `<button type="button" data-nick-suggestion="${esc(n)}">${esc(n)}</button>`).join("");
      sugg.querySelectorAll("[data-nick-suggestion]").forEach(b=>{
        b.onclick = ()=>{ input.value = b.dataset.nickSuggestion;
          sugg.innerHTML = ""; say(""); input.focus(); };
      });
    };
    input.addEventListener("input", ()=>input.removeAttribute("aria-invalid"));
    const submit = async ()=>{
      if(save.disabled) return;
      // Mesma limpeza dos outros nomes: sem controle/bidi (finge outro
      // nick e quebra o layout) e 24 caracteres de verdade, sem cortar
      // emoji no meio. Visitante e conta salvam o mesmo formato.
      const name = [...String(input.value || "")
        .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,"")
        .replace(/\s+/g," ").trim()].slice(0,24).join("").trim();
      input.value = name;
      if(!name){ input.setAttribute("aria-invalid","true");
        say("Digita um nick antes de salvar.", "nick-erro"); input.focus(); return; }
      input.removeAttribute("aria-invalid");
      save.disabled = true; save.setAttribute("aria-busy","true");
      const saveLabel = save.textContent; save.textContent = "Salvando…";
      say("Salvando…");
      try{
        if(logged){
          await TQ_AUTH.rename(name);
          say(`Nick salvo: ${name} ✅ Só você usa esse nick.`, "nick-ok");
        }else{
          const p = player();
          // Regra local: primeira escolha livre; troca dentro dos
          // 30 dias é bloqueada (erro nick-cooldown com o estado,
          // tratado no catch abaixo igual ao da conta).
          const decision = M.localNickSaveDecision
            ? M.localNickSaveDecision(p, name) : null;
          if(decision && decision.blocked){
            const err = new Error("Troca de nick local em espera.");
            err.code = "nick-cooldown"; err.state = decision.state;
            throw err;
          }
          p.name = name;
          if(decision) p.nickChangedAt = decision.nickChangedAt || "";
          savePlayer(p);
          say(`Nome salvo neste aparelho: ${name} ✅ Entrando com o Google, o nick fica único e salvo na conta.`, "nick-ok");
        }
        showSuggestions([]);
        refreshProfileButton();
        if(window.TQ_renderProfile) await TQ_renderProfile();
        // O re-render troca o #nick-status: repete a confirmação no novo.
        const fresh = document.querySelector("#nick-status");
        if(fresh){ fresh.textContent = logged
            ? `Nick salvo: ${name} ✅ Só você usa esse nick.`
            : `Nome salvo neste aparelho: ${name} ✅`;
          fresh.className = "small nick-ok"; }
        if(window.TQ_refreshRanking) TQ_refreshRanking();
      }catch(err){
        if(err && (err.code === "nick-cooldown" || err.code === "nick-permanent")){
          say(err.code === "nick-cooldown"
            ? (err.state && err.state.daysLeft
              ? `Troca em espera: 1x a cada 30 dias — a sua libera em ${err.state.daysLeft} ${err.state.daysLeft===1?"dia":"dias"}. 🔒`
              : "Troca em espera: 1x a cada 30 dias — ou com crédito de anúncio premiado. 🔒")
            : "Seu nick ainda não pode ser trocado. 🔒", "nick-erro");
          showSuggestions([]);
          if(window.TQ_renderProfile) await TQ_renderProfile();
        }else if(err && err.code === "nick-taken"){
          input.setAttribute("aria-invalid","true");
          say("Esse nick já existe, escolhe outro. 👇", "nick-erro");
          showSuggestions(err.suggestions || []);
        }else{
          say("Não consegui salvar o nick agora. Tenta de novo em instantes.", "nick-erro");
        }
      }finally{ save.disabled = false; save.removeAttribute("aria-busy");
        if(document.contains(save)) save.textContent = saveLabel; }
    };
    save.onclick = submit;
    input.addEventListener("keydown", e=>{
      if(e.key === "Enter"){ e.preventDefault(); submit(); }
    });
  };

  /* ---------- Comemoração de desbloqueio ---------- */
  const SEEN_KEY = "tq_seen_unlocked_icons";
  function seenUnlocked(){
    try{ const v = JSON.parse(localStorage.getItem(SEEN_KEY) || "[]");
      return Array.isArray(v) ? v : []; }catch(e){ return []; }
  }
  let celebrating = false;
  function checkIconUnlocks(stats){
    if(stats) lastStats = stats;
    if(celebrating) return;
    const fresh = M.newlyUnlockedIcons(lastStats, seenUnlocked(), {isOwner:isOwner()});
    if(!fresh.length) return;
    celebrating = true;
    try{
      localStorage.setItem(SEEN_KEY,
        JSON.stringify([...new Set([...seenUnlocked(), ...fresh.map(i=>i.id)])]));
    }catch(e){}
    const reduced = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const toast = document.createElement("div");
    toast.className = "icon-unlock-toast";
    toast.setAttribute("role", "status");
    toast.innerHTML = `${avatarHtml({icon:fresh[0].id, size:52})}
      <div><strong>🎉 Ícone desbloqueado!</strong><br>
      <span>${fresh.map(i=>esc(i.label)).join(" · ")}</span><br>
      <button type="button" class="icon-unlock-equip">Usar agora</button></div>
      <button type="button" class="icon-unlock-close" aria-label="Fechar aviso">✕</button>`;
    document.body.appendChild(toast);
    if(!reduced){
      const box = document.createElement("div");
      box.className = "tq-confetti icon-confetti";
      box.setAttribute("aria-hidden", "true");
      const colors = ["#b4ff39","#ffd23f","#c084fc","#fff"];
      for(let i=0;i<36;i++){
        const s = document.createElement("i");
        s.style.left = (Math.random()*100) + "%";
        s.style.background = colors[i % colors.length];
        s.style.animationDelay = (Math.random()*0.35) + "s";
        box.appendChild(s);
      }
      document.body.appendChild(box);
      setTimeout(()=>box.remove(), 2400);
    }
    let timer = null;
    const dismiss = ()=>{
      if(timer) clearTimeout(timer);
      const hadFocus = toast.contains(document.activeElement);
      toast.remove(); celebrating = false;
      // Fechou sozinho com o foco dentro: devolve pro botão de perfil
      // em vez de largar o foco no body.
      if(hadFocus){
        const b = $(".streak-close") ||
          (window.TQ_profileIsOpen && TQ_profileIsOpen()
            ? $("#profile-close") : $("#profile-btn"));
        if(b) b.focus();
      }
    };
    toast.querySelector(".icon-unlock-close").onclick = dismiss;
    const equip = toast.querySelector(".icon-unlock-equip");
    if(equip) equip.onclick = ()=>{ dismiss(); chooseIcon(fresh[0].id); };
    // Pausa a contagem com mouse/foco no toast: dá tempo de ler/usar.
    const arm = ()=>{ if(timer) clearTimeout(timer);
      timer = setTimeout(dismiss, 7000); };
    toast.addEventListener("mouseenter", ()=>{ if(timer) clearTimeout(timer); });
    toast.addEventListener("mouseleave", arm);
    toast.addEventListener("focusin", ()=>{ if(timer) clearTimeout(timer); });
    toast.addEventListener("focusout", arm);
    arm();
  }
  window.TQ_checkIconUnlocks = checkIconUnlocks;

  /* ---------- Foguinho clicável ---------- */
  function playedDays(){
    const days = new Set();
    try{
      (player().playedDays || []).forEach(k=>days.add(k));
      for(let i=0;i<localStorage.length;i++){
        const k = localStorage.key(i);
        const m = k && k.match(/^tq_daily_[A-Z]{3}_(\d{4}-\d{2}-\d{2})$/);
        if(m){
          const v = JSON.parse(localStorage.getItem(k) || "null");
          if(v && v.done) days.add(m[1]);
        }
      }
    }catch(e){}
    return [...days];
  }
  function streakData(){
    const p = player();
    return M.streakPanelData({
      todayKey: todayStr(), lastDaily: p.lastDaily,
      streak: p.streak, bestStreak: p.bestStreak,
      playedDays: playedDays(), days: 28
    });
  }
  window.TQ_streakData = streakData;

  let lastFocus = null;
  function closeStreak(opts){
    const ov = $("#streak-overlay");
    if(!ov) return; // já fechado: não mexe no foco de ninguém
    ov.remove();
    document.body.classList.remove("tq-streak-open");
    setInert($("#profile-overlay"), false);
    if(!window.TQ_profileIsOpen || !TQ_profileIsOpen())
      setInert(document.querySelector(".wrap"), false);
    setExpanded("#pill-streak,#profile-streak", false);
    document.removeEventListener("keydown", streakKeys, true);
    if(!(opts && opts.noFocus) &&
       lastFocus && document.contains(lastFocus)) lastFocus.focus();
    lastFocus = null;
  }
  function streakKeys(e){
    if(e.key === "Tab"){ trapTab(e, $(".streak-panel")); return; }
    if(e.key === "Escape"){ e.preventDefault(); closeStreak(); }
  }
  function openStreak(){
    const trigger = document.activeElement;
    if($("#streak-overlay")) closeStreak({noFocus:true});
    const d = streakData();
    lastFocus = trigger;
    const weekday = ["D","S","T","Q","Q","S","S"];
    const blanks = d.calendar.length ? d.calendar[0].weekday : 0;
    const month = k => { const [,m,dd] = k.split("-"); return `${dd}/${m}`; };
    const headline = d.current > 0
      ? `${d.current} ${d.current===1?"dia":"dias"} seguidos`
      : "Nenhuma sequência agora";
    const status = d.playedToday
      ? "Rodada de hoje feita — foguinho garantido. Volta amanhã pra manter aceso! ✅"
      : d.current > 0
        ? "Você ainda não jogou hoje. Joga a rodada do dia pra não apagar o foguinho! ⏰"
        : d.broken
          ? "A sequência anterior apagou porque um dia ficou sem jogar. Bora acender de novo hoje?"
          : "Joga a rodada do dia hoje e acende seu foguinho. 🔥";
    const goal = d.nextGoal
      ? `<p class="streak-goal">Próxima conquista: <strong style="color:#fff">${esc(d.nextGoalTitle)}</strong>
           (${d.nextGoal} dias seguidos) — faltam <strong style="color:var(--lime)">${d.daysToGoal} ${d.daysToGoal===1?"dia":"dias"}</strong> de sequência.</p>`
      : `<p class="streak-goal">Você já tem as conquistas de sequência de 7 e 30 dias. Lenda do foguinho! 🏆</p>`;
    const ov = document.createElement("div");
    ov.id = "streak-overlay";
    ov.className = "streak-overlay";
    ov.innerHTML = `<div class="streak-panel" role="dialog" aria-modal="true" aria-labelledby="streak-title">
      <button type="button" class="streak-close" id="streak-close" aria-label="Fechar painel do foguinho">✕</button>
      <div class="streak-fire" aria-hidden="true">🔥</div>
      <h2 id="streak-title">${esc(headline)}</h2>
      <p class="muted">${esc(status)}</p>
      <div class="streak-stats">
        <div><strong>${d.current}</strong><span>sequência atual</span></div>
        <div><strong>${d.best}</strong><span>recorde</span></div>
        <div><strong>${d.playedToday?"✅":"⏳"}</strong><span>hoje</span></div>
      </div>
      <div class="streak-cal" role="img" aria-label="Calendário dos últimos 28 dias: ${d.calendar.filter(c=>c.played).length} dias jogados">
        ${weekday.map(w=>`<span class="streak-wd" aria-hidden="true">${w}</span>`).join("")}
        ${"<span></span>".repeat(blanks)}
        ${d.calendar.map(c=>`<span class="streak-day ${c.played?"played":""} ${c.today?"today":""}"
            title="${month(c.key)}${c.played?" — jogou ✅":c.today?" — hoje":" — não jogou"}">${c.played?"🔥":c.day}</span>`).join("")}
      </div>
      <p class="muted small">Últimos 28 dias · 🔥 = jogou a rodada do dia. A rodada nova entra à meia-noite de São Paulo.</p>
      ${goal}
      <p class="muted small">Se faltar um dia inteiro sem jogar, a sequência zera e começa de novo no dia seguinte. O recorde fica guardado.</p>
      ${d.playedToday
        ? `<button type="button" class="btn secondary" id="streak-ok">Fechar</button>`
        : `<button type="button" class="btn" id="streak-play">Jogar a rodada de hoje 🔥</button>`}
    </div>`;
    document.body.appendChild(ov);
    document.body.classList.add("tq-streak-open");
    setInert(document.querySelector(".wrap"), true);
    setInert($("#profile-overlay"), true);
    setExpanded("#pill-streak,#profile-streak", true);
    document.addEventListener("keydown", streakKeys, true);
    ov.addEventListener("click", e=>{ if(e.target === ov) closeStreak(); });
    $("#streak-close").onclick = closeStreak;
    const ok = $("#streak-ok"); if(ok) ok.onclick = closeStreak;
    const play = $("#streak-play");
    if(play) play.onclick = ()=>{
      closeStreak({noFocus:true});
      closeProfile({noFocus:true});
      if(typeof setMode === "function") setMode("daily", {push:true});
      const screen = $("#screen");
      if(screen){ screen.scrollIntoView({behavior:"smooth", block:"start"});
        screen.focus({preventScroll:true}); }
    };
    $("#streak-close").focus();
  }
  window.TQ_openStreak = openStreak;
  window.TQ_closeStreak = closeStreak;

  document.addEventListener("DOMContentLoaded", ()=>{
    const pill = $("#pill-streak");
    if(pill) pill.addEventListener("click", openStreak);
    ensureProfileOverlay();
    ensureProfilePop();
    // Preenche o painel (escondido) já na abertura da página: abrir
    // depois é instantâneo e o toast de ícone desbloqueado dispara.
    if(window.TQ_renderProfile) TQ_renderProfile();
    // Bolinha do avatar abre o CARDZINHO; o painel completo ("Ver
    // tudo") só abre de dentro dele.
    const btn = $("#profile-btn");
    if(btn) btn.addEventListener("click", toggleProfilePop);
    refreshProfileButton();
    syncLocalIconToAccount();
    if(window.TQ_AUTH && TQ_AUTH.onChange) TQ_AUTH.onChange(()=>{
      syncLocalIconToAccount();
      refreshProfileButton();
      // Painel aberto e conta mudou (entrou/saiu): re-renderiza dentro.
      if(window.TQ_profileIsOpen && TQ_profileIsOpen() &&
         window.TQ_renderProfile) TQ_renderProfile();
      // Cardzinho aberto acompanha a conta (nick travou, ícone, dono).
      if(window.TQ_profilePopIsOpen && TQ_profilePopIsOpen())
        renderProfilePop();
    });
  });
})();
