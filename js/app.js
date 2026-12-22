"use strict";
/* Tá Quanto? — jogo standalone. Sem cadastro.
   Dados: data/catalog-<MOEDA>.json (preços reais com loja/fonte/data).
   Ranking/duelo: Supabase se configurado em js/config.js; senão localStorage
   e duelo viajando dentro do link (?duelo=...). */
const CFG = window.TQ_CONFIG || {};
const CUR = {
  BRL:{symbol:"R$", locale:"pt-BR", decimals:2, label:"Brasil"},
  USD:{symbol:"US$", locale:"en-US", decimals:2, label:"Estados Unidos"},
  JPY:{symbol:"¥", locale:"ja-JP", decimals:0, label:"Japão"},
  EUR:{symbol:"€", locale:"pt-PT", decimals:2, label:"Portugal"},
  GBP:{symbol:"£", locale:"en-GB", decimals:2, label:"Reino Unido"}
};
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const store = {
  get(k, d){ try{ const v = localStorage.getItem("tq_"+k); return v===null?d:JSON.parse(v);}catch(e){return d;} },
  set(k, v){ try{ localStorage.setItem("tq_"+k, JSON.stringify(v)); }catch(e){} }
};
let currency = store.get("currency","BRL");
if(!CUR[currency]) currency = "BRL";
let catalog = [], categories = [], mode = "daily";
const catalogCache = {};

function fmt(cents, cur=currency){
  const c = CUR[cur];
  const v = cents/100;
  return v.toLocaleString(c.locale,{style:"currency",currency:cur,minimumFractionDigits:c.decimals,maximumFractionDigits:c.decimals});
}
function parseGuess(str){
  if(!str) return null;
  let s = String(str).replace(/[^\d.,]/g,"");
  if(!s) return null;
  if(s.includes(",") && s.includes(".")) s = s.replace(/\./g,"").replace(",",".");
  else if(s.includes(",")) s = s.replace(",",".");
  else if((s.match(/\./g)||[]).length>1) s = s.replace(/\./g,"");
  const v = parseFloat(s);
  if(!isFinite(v) || v<=0) return null;
  return Math.round(v*100);
}
/* Máscara de valor estilo Pix/banco: só digitar números, cada dígito entra
   pela direita como centavos e a vírgula/milhar se preenchem sozinhos.
   BRL/EUR/JPY: 1.234,56 · USD/GBP: 1,234.56 · JPY sem centavos: 12.800. */
const MASK_SEP = {
  BRL:{group:".", dec:","}, EUR:{group:".", dec:","}, JPY:{group:".", dec:","},
  USD:{group:",", dec:"."}, GBP:{group:",", dec:"."}
};
function maskGroup(intPart, sep){
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}
function formatMaskDigits(digits, cur=currency){
  const sep = MASK_SEP[cur] || MASK_SEP.BRL;
  if(CUR[cur].decimals===0){
    const intPart = digits.replace(/^0+(?=\d)/,"") || "0";
    return maskGroup(intPart, sep.group);
  }
  const padded = digits.padStart(3,"0");
  const intPart = padded.slice(0,-2).replace(/^0+(?=\d)/,"") || "0";
  return maskGroup(intPart, sep.group) + sep.dec + padded.slice(-2);
}
function maskCentsFromDigits(digits, cur=currency){
  if(!digits) return 0;
  const n = parseInt(digits,10);
  if(!isFinite(n)) return 0;
  return CUR[cur].decimals===0 ? n*100 : n;
}
function applyGuessMask(input){
  const digits = String(input.value||"").replace(/\D/g,"").slice(0,12);
  input.dataset.cents = String(maskCentsFromDigits(digits));
  input.value = digits ? formatMaskDigits(digits) : "";
  try{ input.setSelectionRange(input.value.length, input.value.length); }catch(e){}
  return digits;
}
function scoreFor(guessCents, priceCents){
  if(!guessCents || !priceCents) return 0;
  const ratio = Math.abs(Math.log(guessCents/priceCents));
  return Math.max(0, Math.round(1000*(1 - ratio/Math.log(4))));
}
function bandFor(guessCents, priceCents){
  const d = Math.abs(guessCents-priceCents)/priceCents;
  if(d<=0.01) return "Cravou! 🎯";
  if(d<=0.05) return "Quentíssimo 🔥";
  if(d<=0.15) return "Quente";
  if(d<=0.35) return "Morno";
  if(d<=0.7) return "Frio";
  return "Congelando 🧊";
}
function hashSeed(str){ let h=2166136261; for(let i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h,16777619);} return h>>>0; }
function rng(seed){ let a=seed; return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function todayStr(){ const d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function fmtDate(iso){ if(!iso) return ""; const [y,m,d]=String(iso).slice(0,10).split("-"); return d&&m&&y?`${d}/${m}/${y}`:iso; }

async function loadCatalog(cur){
  if(catalogCache[cur]) return catalogCache[cur];
  const r = await fetch(`data/catalog-${cur}.json`);
  if(!r.ok) throw new Error("catálogo "+cur+" não encontrado");
  const data = await r.json();
  catalogCache[cur] = data;
  return data;
}
function dailyProducts(){
  const r = rng(hashSeed(todayStr()+"|"+currency));
  const sorted = [...catalog].sort((a,b)=>a.priceCents-b.priceCents);
  const picks = [], used = new Set();
  for(let tier=0; tier<5; tier++){
    const lo = Math.floor(sorted.length*tier/5), hi = Math.max(lo+1, Math.floor(sorted.length*(tier+1)/5));
    let idx = lo + Math.floor(r()*(hi-lo)), guard=0;
    while(used.has(sorted[idx].slug) && guard++<50) idx = lo + Math.floor(r()*(hi-lo));
    used.add(sorted[idx].slug); picks.push(sorted[idx]);
  }
  return picks;
}
function player(){ return store.get("player",{name:"",streak:0,bestStreak:0,lastDaily:"",totalPoints:0,freePoints:0}); }
function savePlayer(p){ store.set("player",p); renderPills(); }
function renderPills(){
  const p = player();
  $("#pill-streak").innerHTML = `🔥 <strong>${p.streak||0}</strong> dias`;
  $("#pill-points").innerHTML = `<strong>${(p.totalPoints||0).toLocaleString("pt-BR")}</strong> pts`;
}
function dotsHtml(total, done){
  let h='<div class="dots">';
  for(let i=0;i<total;i++) h+=`<span class="${i<done?"done":i===done?"now":""}"></span>`;
  return h+"</div>";
}
function productCard(p){
  const img = p.imageUrl ? `<img class="pimg" src="${esc(p.imageUrl)}" alt="${esc(p.name)}" width="800" height="600" loading="eager" fetchpriority="high" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : "";
  return `<div class="cat">${esc(p.category)}</div>${img}<div class="pname">${esc(p.name)}</div>
    <div class="source">Valor tirado de: <strong style="color:#fff">${esc(p.store)}</strong> · conferido em ${fmtDate(p.collectedAt)}</div>
    <div class="bigq">${CUR[currency].symbol} ?</div>`;
}
function revealHtml(p, guessCents){
  const pts = scoreFor(guessCents, p.priceCents);
  return `<div class="reveal" role="status" aria-live="polite"><div class="band">${bandFor(guessCents,p.priceCents)} <span style="color:var(--lime)" aria-hidden="true">+${pts} pts</span><span class="sr-only">mais ${pts} pontos</span></div>
    <div class="price">${fmt(p.priceCents)}</div>
    <p class="source">Seu chute: ${fmt(guessCents)} · ${esc(p.store)} · conferido em ${fmtDate(p.collectedAt)}${p.priceNote?` · ${esc(p.priceNote)}`:""}
    ${p.sourceUrl?` · <a href="${esc(p.sourceUrl)}" target="_blank" rel="noopener nofollow">Ver fonte</a>`:""}</p></div>`;
}
function guessFormHtml(btnLabel, cur=currency){
  const ph = CUR[cur].decimals===0 ? "0" : "0" + MASK_SEP[cur].dec + "00";
  return `<label class="f" for="guess">Seu chute em ${CUR[cur].symbol}</label>
    <input type="text" inputmode="numeric" id="guess" placeholder="${ph}" autocomplete="off" aria-describedby="guess-hint">
    <p class="muted small" id="guess-hint" role="status" aria-live="polite"></p>
    <button class="btn" id="guess-btn">${btnLabel}</button>`;
}
function bindGuess(onGuess, opts={}){
  const cur = typeof opts==="string" ? opts : (opts.cur || currency);
  const input = $("#guess");
  let sent = false;
  const go = ()=>{
    if(sent) return;
    const g = input.dataset.cents!==undefined ? Number(input.dataset.cents) : parseGuess(input.value);
    if(!g){
      const hint = $("#guess-hint");
      if(hint) hint.textContent = "Digita um valor pra chutar — só os números, a vírgula entra sozinha.";
      input.setAttribute("aria-invalid","true"); input.focus(); return;
    }
    sent = true;
    const btn = $("#guess-btn"); if(btn) btn.disabled = true;
    input.disabled = true;
    if(opts && opts.priceCents && window.TQ_recordGuess)
      TQ_recordGuess(g, opts.priceCents, opts.context || mode);
    onGuess(g);
  };
  $("#guess-btn").onclick = go;
  input.addEventListener("input", ()=>{
    input.removeAttribute("aria-invalid");
    const hint = $("#guess-hint"); if(hint) hint.textContent = "";
    const digits = String(input.value||"").replace(/\D/g,"").slice(0,12);
    input.dataset.cents = String(maskCentsFromDigits(digits, cur));
    input.value = digits ? formatMaskDigits(digits, cur) : "";
    try{ input.setSelectionRange(input.value.length, input.value.length); }catch(e){}
  });
  input.addEventListener("keydown", e=>{ if(e.key==="Enter") go(); });
  input.focus();
}
function shareText(lines){
  const txt = lines.join("\n") + "\n" + (CFG.SITE_URL || location.origin);
  if(navigator.share){ navigator.share({text:txt}).catch(()=>{}); }
  else if(navigator.clipboard){ navigator.clipboard.writeText(txt).then(()=>alert("Resultado copiado! Cola onde quiser.")); }
  else prompt("Copie seu resultado:", txt);
}

/* ---------- Supabase (opcional) ---------- */
const sbOn = () => !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
async function sb(path, opts={}){
  const r = await fetch(CFG.SUPABASE_URL + "/rest/v1/" + path, {
    ...opts,
    headers:{ apikey:CFG.SUPABASE_ANON_KEY, Authorization:"Bearer "+CFG.SUPABASE_ANON_KEY,
      "Content-Type":"application/json", Prefer:"return=representation", ...(opts.headers||{}) }
  });
  if(!r.ok) throw new Error("Supabase "+r.status);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
async function submitDailyToRanking(score){
  const p = player();
  if(window.TQ_AUTH && TQ_AUTH.loggedIn){
    // Logado: pontuação fica na conta do Google (uma linha por dia/moeda).
    try{ await TQ_AUTH.saveDaily(score, currency, todayStr()); }
    catch(e){/* ranking é bônus; jogo não quebra */}
  } else if(sbOn()){
    try{ await sb("daily_results",{method:"POST",body:JSON.stringify({
      player_name:p.name||"Jogador anônimo", currency, play_date:todayStr(), score })});
    }catch(e){/* ranking é bônus; jogo não quebra */}
  }
  const local = store.get("ranking_"+currency,[]);
  local.push({name:p.name||"Você", score, date:todayStr()});
  store.set("ranking_"+currency, local.sort((a,b)=>b.score-a.score).slice(0,50));
}
let rankingGeral = false;
async function renderRanking(){
  const el = $("#ranking");
  const hojeBtn = $("#rank-hoje"), geralBtn = $("#rank-geral");
  if(hojeBtn){ hojeBtn.classList.toggle("active", !rankingGeral); hojeBtn.setAttribute("aria-pressed", String(!rankingGeral)); }
  if(geralBtn){ geralBtn.classList.toggle("active", rankingGeral); geralBtn.setAttribute("aria-pressed", String(rankingGeral)); }
  let rows = null;
  // Ranking por conta: nome lido do profiles (renomeou, mudou aqui).
  if(window.TQ_AUTH && TQ_AUTH.fetchRanking){
    try{ rows = await TQ_AUTH.fetchRanking(currency, todayStr(), rankingGeral); }catch(e){}
  }
  if(!rows && sbOn() && !rankingGeral){
    try{
      const data = await sb(`daily_results?currency=eq.${currency}&play_date=eq.${todayStr()}&order=score.desc&limit=20&select=player_name,score`);
      rows = (data||[]).map(r=>({name:r.player_name, score:r.score}));
    }catch(e){}
  }
  if(!rows || !rows.length){
    if(rankingGeral){ el.innerHTML = '<p class="muted small">Ranking geral é de quem entra com o Google — sua pontuação soma dia após dia na sua conta.</p>'; return; }
    rows = store.get("ranking_"+currency,[]).filter(r=>r.date===todayStr()).slice(0,20);
  }
  if(!rows.length){ el.innerHTML = '<p class="muted small">Ninguém no ranking de hoje ainda. Seja o primeiro!</p>'; return; }
  const medal = i => ["🥇","🥈","🥉"][i] || (i+1);
  if(window.TQ_MODOS && window.TQ_AUTH && TQ_AUTH.fetchRanking){
    try{
      const geral = await TQ_AUTH.fetchRanking(currency, todayStr(), true);
      const byName = {};
      (geral||[]).forEach(r=>{ byName[r.name] = r.score; });
      rows.forEach(r=>{ const pts = rankingGeral ? r.score : byName[r.name];
        if(pts!=null) r.title = TQ_MODOS.levelFor(pts).title; });
    }catch(e){}
  }
  el.innerHTML = `<table class="rank"><tr><th>#</th><th>Jogador</th><th>Pontos</th></tr>` +
    rows.map((r,i)=>`<tr class="${r.me?"me":""}"><td>${medal(i)}</td><td>${r.avatar?`<img class="ravatar" src="${esc(r.avatar)}" alt="" width="24" height="24" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:""}${esc(r.name)}${r.title?` <span class="rank-title">${esc(r.title)}</span>`:""}${r.me?' <span class="you">você</span>':""}</td><td>${r.score.toLocaleString("pt-BR")}</td></tr>`).join("") + "</table>" +
    (window.TQ_AUTH && TQ_AUTH.loggedIn ? "" : '<p class="muted small" style="margin-top:8px">Entre com o Google para sua pontuação ficar salva na sua conta.</p>');
}

/* ---------- Rodada diária ---------- */
function renderDaily(){
  const key = "daily_"+currency+"_"+todayStr();
  const saved = store.get(key,null);
  const products = dailyProducts();
  if(saved && saved.done){
    $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">Rodada de hoje feita ✅</h2>
      <p class="muted">Você fez <strong style="color:var(--lime)">${saved.score.toLocaleString("pt-BR")} pts</strong> de 5.000. Volta amanhã pra nova rodada — ou joga o modo livre e desafia um amigo no duelo.</p>
      <button class="btn" id="share-daily">Compartilhar resultado</button>
      <button class="btn secondary" id="go-free">Jogar modo livre</button></div>
      <div class="ad-slot" data-ad-slot="result">Publicidade</div>`;
    $("#share-daily").onclick = ()=>{
      if(window.TQ_shareResult) TQ_shareResult({modeLabel:"Rodada do dia", score:saved.score, max:5000,
        text:`Fiz ${saved.score.toLocaleString("pt-BR")} pontos no Tá Quanto? de hoje (${CUR[currency].symbol})`});
      else shareText([`Fiz ${saved.score.toLocaleString("pt-BR")} pontos no Tá Quanto? de hoje (${CUR[currency].symbol})`]);
    };
    const dl = document.createElement("button");
    dl.className = "btn secondary"; dl.textContent = "Baixar imagem do resultado";
    dl.onclick = ()=>{ if(window.TQ_shareResult) TQ_shareResult({modeLabel:"Rodada do dia", score:saved.score, max:5000, downloadOnly:true}); else shareText([`Fiz ${saved.score.toLocaleString("pt-BR")} pontos no Tá Quanto? de hoje (${CUR[currency].symbol})`]); };
    $("#share-daily").after(dl);
    $("#go-free").onclick = ()=>setMode("free");
    initAds(); return;
  }
  let i = saved ? saved.guesses.length : 0;
  const guesses = saved ? saved.guesses : [];
  const step = ()=>{
    if(i>=products.length){
      const score = guesses.reduce((s,g,j)=>s+scoreFor(g,products[j].priceCents),0);
      store.set(key,{done:true,guesses,score});
      const p = player();
      const yesterday = new Date(Date.now()-864e5);
      const yStr = yesterday.getFullYear()+"-"+String(yesterday.getMonth()+1).padStart(2,"0")+"-"+String(yesterday.getDate()).padStart(2,"0");
      p.streak = (p.lastDaily===yStr || p.lastDaily===todayStr()) ? (p.lastDaily===todayStr()?p.streak:(p.streak||0)+1) : 1;
      p.bestStreak = Math.max(p.bestStreak||0,p.streak);
      p.lastDaily = todayStr(); p.totalPoints = (p.totalPoints||0)+score;
      savePlayer(p);
      submitDailyToRanking(score).then(renderRanking);
      renderDaily(); return;
    }
    const p = products[i];
    $("#screen").innerHTML = `<div class="card"><div class="muted small">Produto ${i+1} de 5 · rodada de hoje</div>
      ${dotsHtml(5,i)}${productCard(p)}${guessFormHtml("Chutar")}</div>`;
    bindGuess(g=>{
      guesses.push(g); i++;
      store.set(key,{done:false,guesses});
      $("#screen").innerHTML = `<div class="card"><div class="muted small">Produto ${i} de 5</div>${dotsHtml(5,i)}
        <div class="cat">${esc(p.category)}</div><div class="pname">${esc(p.name)}</div>${revealHtml(p,g)}
        <button class="btn" id="next">${i>=5?"Ver resultado":"Próximo produto"}</button></div>
        <div class="ad-slot" data-ad-slot="daily-reveal">Publicidade</div>`;
      $("#next").onclick = step; initAds();
    }, {priceCents:p.priceCents, context:"daily"});
  };
  step();
}

/* ---------- Modo livre + categorias ---------- */
let freeCats = new Set(), freeSeen = [], freeScore = 0, freeCount = 0;
function renderFreeSetup(){
  const counts = {};
  catalog.forEach(p=>counts[p.category]=(counts[p.category]||0)+1);
  categories = Object.keys(counts).sort();
  $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">Modo livre</h2>
    <p class="muted">Escolhe as variedades que você quer jogar — pode marcar várias.</p>
    <div class="chips"><button class="chip ${freeCats.size===0?"on":""}" data-cat="__all" aria-pressed="${freeCats.size===0}">Todas (${catalog.length})</button>
    ${categories.map(c=>`<button class="chip ${freeCats.has(c)?"on":""}" data-cat="${esc(c)}" aria-pressed="${freeCats.has(c)}">${esc(c)} (${counts[c]})</button>`).join("")}</div>
    <button class="btn" id="free-start">Começar</button></div>`;
  document.querySelectorAll(".chip").forEach(ch=>ch.onclick=()=>{
    const c = ch.dataset.cat;
    if(c==="__all") freeCats.clear();
    else freeCats.has(c) ? freeCats.delete(c) : freeCats.add(c);
    renderFreeSetup();
  });
  $("#free-start").onclick = ()=>{ freeSeen=[]; freeScore=0; freeCount=0; renderFreeNext(); };
}
function renderFreeNext(){
  let pool = catalog.filter(p=>freeCats.size===0 || freeCats.has(p.category));
  let fresh = pool.filter(p=>!freeSeen.includes(p.slug));
  if(!fresh.length){ freeSeen=[]; fresh=pool; }
  const p = fresh[Math.floor(Math.random()*fresh.length)];
  freeSeen.push(p.slug);
  $("#screen").innerHTML = `<div class="card"><div class="muted small">Modo livre · ${freeCount} produtos · ${freeScore.toLocaleString("pt-BR")} pts</div>
    ${productCard(p)}${guessFormHtml("Chutar")}</div>`;
  bindGuess(g=>{
    const pts = scoreFor(g,p.priceCents); freeScore+=pts; freeCount++;
    const pl = player(); pl.freePoints=(pl.freePoints||0)+pts; pl.totalPoints=(pl.totalPoints||0)+pts; savePlayer(pl);
    $("#screen").innerHTML = `<div class="card"><div class="cat">${esc(p.category)}</div><div class="pname">${esc(p.name)}</div>
      ${revealHtml(p,g)}<button class="btn" id="next">Próximo produto</button>
      <button class="btn secondary" id="change-cats">Trocar categorias</button></div>
      <div class="ad-slot" data-ad-slot="free-reveal">Publicidade</div>`;
    $("#next").onclick = renderFreeNext;
    $("#change-cats").onclick = renderFreeSetup;
    initAds();
  }, {priceCents:p.priceCents, context:"free"});
}

/* ---------- Duelo ----------
   Sala de espera: cria o duelo, o CÓDIGO aparece grandão na tela e o jogo
   só começa quando o adversário entrar (com Supabase, a entrada é detectada
   por polling na tabela duels; o "Começar" de um lado chama o outro).
   Com Supabase: duelo salvo no banco, código curto, link ?duelo=CODIGO.
   Sem Supabase: não dá pra detectar a entrada — o estado viaja no link e a
   tela avisa que é só mandar o link pro amigo jogar.
   Duelos antigos (criador já jogou, sem adversário) continuam aceitando
   o desafiado direto, como antes. */
const b64e = obj => btoa(unescape(encodeURIComponent(JSON.stringify(obj)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const b64d = s => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g,"+").replace(/_/g,"/")))));
function duelCode(){ const a="ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s=""; for(let i=0;i<6;i++) s+=a[Math.floor(Math.random()*a.length)]; return s; }
let duelCats = new Set(), duelSize = 5;
let duelPollTimer = null;
function stopDuelPoll(){ if(duelPollTimer){ clearInterval(duelPollTimer); duelPollTimer = null; } }
function duelLink(code){ return `${location.origin}${location.pathname}?duelo=${code}`; }
function duelRoleKey(code){ return "duel_role_"+code; }
function rememberDuelRole(code, role, name){ store.set(duelRoleKey(code), {role, name}); }
function myDuelRole(code){ return store.get(duelRoleKey(code), null); }

async function fetchDuelRow(code){
  const rows = await sb(`duels?code=eq.${encodeURIComponent(code)}&select=*`);
  return rows && rows[0] ? rows[0] : null;
}
function rowToDuel(r){
  return { code:r.code, currency:r.currency, creator:r.creator_name, slugs:r.product_slugs||[],
    creatorGuesses:r.creator_guesses||[], guest:r.guest_name||null, guestGuesses:r.guest_guesses||null,
    status:r.status||null };
}
/* Grava no banco tolerando banco ainda sem a coluna status (migração
   supabase/schema-duelo-fix.sql): se o PostgREST recusar por coluna
   desconhecida, repete sem os campos novos e o fluxo segue pelo
   guest_name (entrada detectada do mesmo jeito, só sem o sinal de início). */
async function duelWrite(path, method, body){
  try{ return await sb(path, {method, body:JSON.stringify(body)}); }
  catch(e){
    const slim = {...body}; delete slim.status; delete slim.started_at; delete slim.guest_joined_at;
    if(Object.keys(slim).length === Object.keys(body).length) throw e;
    return sb(path, {method, body:JSON.stringify(slim)});
  }
}

function renderDuelSetup(){
  creatingDuel = false;
  stopDuelPoll();
  const counts = {};
  catalog.forEach(p=>counts[p.category]=(counts[p.category]||0)+1);
  categories = Object.keys(counts).sort();
  $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">Duelo com amigo ⚔️</h2>
    <p class="muted">Você cria o duelo e recebe um <strong style="color:#fff">código</strong>. Manda o código (ou o link) pro seu amigo: <strong style="color:#fff">o jogo só começa quando ele entrar</strong>. Vocês jogam os mesmos produtos — quem chegar mais perto ganha a rodada e no final sai o campeão.</p>
    <label class="f" for="duel-my-name">Seu nome no duelo</label>
    <input type="text" id="duel-my-name" maxlength="24" placeholder="Ex.: Shi" style="font-size:20px" value="${esc(player().name||"")}">
    <label class="f">Categorias do duelo</label>
    <div class="chips"><button class="chip ${duelCats.size===0?"on":""}" data-cat="__all" aria-pressed="${duelCats.size===0}">Todas</button>
    ${categories.map(c=>`<button class="chip ${duelCats.has(c)?"on":""}" data-cat="${esc(c)}" aria-pressed="${duelCats.has(c)}">${esc(c)}</button>`).join("")}</div>
    <label class="f">Quantos produtos?</label>
    <div class="chips">
      <button class="chip ${duelSize===5?"on":""}" data-size="5" aria-pressed="${duelSize===5}">5 produtos</button>
      <button class="chip ${duelSize===10?"on":""}" data-size="10" aria-pressed="${duelSize===10}">10 produtos</button>
    </div>
    <button class="btn" id="duel-create">Criar duelo e ver o código</button>
    <p class="muted small" id="duel-create-error" role="alert" style="color:#ff7a7a"></p></div>
    <div class="card"><h2 style="margin-top:0">Entrar com código</h2>
    <p class="muted">Te mandaram um código? Cola aqui pra entrar na sala do duelo.</p>
    <label class="f" for="duel-join-code">Código do duelo</label>
    <input type="text" id="duel-join-code" maxlength="12" placeholder="Ex.: K7P2QX" autocomplete="off" style="font-size:28px;font-weight:900;letter-spacing:3px;text-transform:uppercase;text-align:center">
    <button class="btn secondary" id="duel-join">Entrar no duelo</button>
    <p class="muted small" id="duel-join-error" role="alert" style="color:#ff7a7a"></p></div>`;
  document.querySelectorAll("[data-cat]").forEach(ch=>ch.onclick=()=>{
    const c=ch.dataset.cat;
    if(c==="__all") duelCats.clear(); else duelCats.has(c)?duelCats.delete(c):duelCats.add(c);
    const name = $("#duel-my-name").value;
    renderDuelSetup(); $("#duel-my-name").value = name;
  });
  document.querySelectorAll("[data-size]").forEach(ch=>ch.onclick=()=>{
    duelSize=+ch.dataset.size;
    const name = $("#duel-my-name").value;
    renderDuelSetup(); $("#duel-my-name").value = name;
  });
  $("#duel-create").onclick = createDuel;
  let joining = false;
  const join = async ()=>{
    if(joining) return;
    const code = $("#duel-join-code").value.trim().toUpperCase();
    const err = $("#duel-join-error");
    if(!code){ err.textContent = "Digita o código que te mandaram."; $("#duel-join-code").focus(); return; }
    joining = true; $("#duel-join").disabled = true;
    if(sbOn()){
      err.textContent = "Procurando o duelo…";
      try{
        const row = await fetchDuelRow(code);
        if(!row){ err.textContent = `Não achei nenhum duelo com o código ${code}. Confere as letras e tenta de novo.`; joining=false; $("#duel-join").disabled=false; return; }
        const mine = myDuelRole(code);
        const full = row.guest_name && !(mine && mine.role==="guest") && !(mine && mine.role==="creator");
        const done = row.guest_guesses && row.guest_guesses.length;
        if(done){ err.textContent = "Esse duelo já terminou. Pede um código novo pra quem te desafiou."; joining=false; $("#duel-join").disabled=false; return; }
        if(full){ err.textContent = "Esse duelo já tem os dois jogadores. Pede um código novo."; joining=false; $("#duel-join").disabled=false; return; }
      }catch(e){ /* sem resposta do banco: tenta abrir mesmo assim */ }
    }
    location.search = "?duelo="+encodeURIComponent(code);
  };
  $("#duel-join").onclick = join;
  $("#duel-join-code").addEventListener("keydown", e=>{ if(e.key==="Enter") join(); });
}
function pickDuelProducts(){
  let pool = catalog.filter(p=>duelCats.size===0 || duelCats.has(p.category));
  pool = [...pool].sort(()=>Math.random()-0.5);
  return pool.slice(0, Math.min(duelSize, pool.length));
}
let creatingDuel = false;
async function createDuel(){
  if(creatingDuel) return;
  creatingDuel = true;
  const products = pickDuelProducts();
  const nameInput = $("#duel-my-name");
  const me = (nameInput && nameInput.value.trim()) || player().name || "Desafiante";
  const duel = { code:duelCode(), currency, creator:me, slugs:products.map(p=>p.slug),
    creatorGuesses:[], guest:null, guestGuesses:null, status:"waiting" };
  const btn = $("#duel-create"), err = $("#duel-create-error");
  if(btn) btn.disabled = true;
  if(sbOn()){
    btn.textContent = "Criando sala…";
    try{
      await duelWrite("duels","POST",{ code:duel.code, currency:duel.currency, creator_name:duel.creator,
        product_slugs:duel.slugs, creator_guesses:[], status:"waiting" });
      const saved = await fetchDuelRow(duel.code);
      if(!saved) throw new Error("duelo não confirmado no banco");
    }catch(e){
      creatingDuel = false;
      btn.disabled = false; btn.textContent = "Criar duelo e ver o código";
      err.textContent = "Não consegui criar a sala agora. Confere a internet e tenta de novo.";
      return;
    }
    rememberDuelRole(duel.code, "creator", me);
    history.replaceState(null,"",location.pathname+"?duelo="+duel.code);
    renderDuelWaiting(duel, "creator", products);
    return;
  }
  // Sem banco: não há como saber quando o adversário entra. Mostra o código
  // e o link com o duelo dentro; o criador joga e manda o link.
  rememberDuelRole(duel.code, "creator", me);
  renderDuelWaiting(duel, "creator", products);
}

/* Sala de espera: código é o herói. Começar só libera com os dois dentro. */
function renderDuelWaiting(duel, role, products){
  stopDuelPoll();
  const link = duel._fromLink || !sbOn()
    ? `${duelLink(duel.code)}&d=${b64e({...duel, _fromLink:undefined})}`
    : duelLink(duel.code);
  const meName = role==="creator" ? duel.creator : duel.guest;
  const bothIn = !!(duel.creator && duel.guest);
  const started = duel.status === "playing";
  $("#screen").innerHTML = `<div class="card duel-wait">
    <div class="muted small" style="text-align:center">⚔️ Duelo · ${products.length} produtos · ${CUR[duel.currency].symbol}</div>
    <p class="muted" style="text-align:center;margin-top:10px">${role==="creator"
      ? "Manda esse código pro seu amigo entrar:"
      : "Você entrou na sala! Código do duelo:"}</p>
    <div class="codebox code-hero">${esc(duel.code)}</div>
    <div class="duel-actions">
      <button class="btn secondary" id="duel-copy-code">Copiar código</button>
      <button class="btn secondary" id="duel-copy-link">Copiar link</button>
    </div>
    <a class="btn duel-whats" id="duel-whats" target="_blank" rel="noopener"
       href="https://wa.me/?text=${encodeURIComponent(`Te desafio no Tá Quanto? ⚔️ Entra no meu duelo com o código ${duel.code} ou pelo link: ${link}`)}">Mandar no WhatsApp</a>
    <div class="duel-players">
      <div class="duel-player in"><span>✅</span> ${esc(duel.creator)}${role==="creator"?' <span class="muted small">(você)</span>':""}</div>
      <div class="duel-player ${duel.guest?"in":"waiting"}"><span>${duel.guest?"✅":"⏳"}</span> ${duel.guest?esc(duel.guest)+(role==="guest"?' <span class="muted small">(você)</span>':""):"aguardando adversário…"}</div>
    </div>
    <p class="duel-status" id="duel-status" role="status" aria-live="polite">${bothIn
      ? `🎉 ${esc(role==="creator"?duel.guest:duel.creator)} entrou! ${started?"O duelo já começou — bora!":"Quando quiser, toca em Começar."}`
      : "⏳ Aguardando seu adversário entrar… o jogo só começa com os dois na sala."}</p>
    <button class="btn" id="duel-start" ${bothIn?"":"disabled"}>${bothIn?"Começar duelo":"Aguardando adversário…"}</button>
    <button class="btn secondary" id="duel-leave">Voltar</button></div>
    <div class="ad-slot" data-ad-slot="duel-waiting">Publicidade</div>`;
  initAds();
  const copy = (txt,msg)=>{ if(navigator.clipboard) navigator.clipboard.writeText(txt).then(()=>alert(msg)); else prompt("Copie:",txt); };
  $("#duel-copy-code").onclick = ()=>copy(duel.code, "Código copiado!");
  $("#duel-copy-link").onclick = ()=>copy(link, "Link copiado! Manda pro seu amigo.");
  $("#duel-leave").onclick = ()=>{ stopDuelPoll(); history.replaceState(null,"",location.pathname); setMode("duel"); };
  $("#duel-start").onclick = async (e)=>{
    if(!duel.creator || !duel.guest || e.currentTarget.disabled) return;
    e.currentTarget.disabled = true;
    stopDuelPoll();
    if(sbOn() && !duel._fromLink){
      duel.status = "playing";
      try{ await duelWrite(`duels?code=eq.${duel.code}`,"PATCH",{status:"playing", started_at:new Date().toISOString()}); }catch(e){}
    }
    playDuel(duel, role, products);
  };
  if(!sbOn() || duel._fromLink){
    // Sem banco não dá pra detectar a entrada: libera jogar e avisar na tela.
    const st = $("#duel-status"), start = $("#duel-start");
    st.textContent = "É só mandar o código ou o link pro seu amigo. Você pode jogar agora — ele joga os mesmos produtos quando abrir o link.";
    start.disabled = false; start.textContent = "Jogar e mandar o link";
    return;
  }
  // Polling leve: detecta o adversário entrando e o outro lado começando.
  duelPollTimer = setInterval(async ()=>{
    let row;
    try{ row = await fetchDuelRow(duel.code); }catch(e){ return; }
    if(!row) return;
    const fresh = rowToDuel(row);
    const guestArrived = !duel.guest && fresh.guest;
    const otherStarted = duel.status!=="playing" && fresh.status==="playing";
    duel.guest = fresh.guest; duel.status = fresh.status;
    duel.creatorGuesses = fresh.creatorGuesses; duel.guestGuesses = fresh.guestGuesses;
    if(otherStarted && duel.creator && duel.guest){
      stopDuelPoll();
      playDuel(duel, role, products);
      return;
    }
    if(guestArrived) renderDuelWaiting(duel, role, products);
  }, 2500);
}

function playDuel(duel, role, products){
  stopDuelPoll();
  let i = 0; const guesses = [];
  const step = ()=>{
    if(i>=products.length){ finishDuel(duel, role, products, guesses); return; }
    const p = products[i];
    $("#screen").innerHTML = `<div class="card"><div class="muted small">Duelo ${esc(duel.code)} · ${esc(duel.creator)} × ${esc(duel.guest||"…")} · produto ${i+1} de ${products.length}</div>
      ${dotsHtml(products.length,i)}${productCard(p)}${guessFormHtml("Chutar")}</div>`;
    bindGuess(g=>{
      guesses.push(g); i++;
      $("#screen").innerHTML = `<div class="card"><div class="cat">${esc(p.category)}</div><div class="pname">${esc(p.name)}</div>
        ${revealHtml(p,g)}<button class="btn" id="next">${i>=products.length?"Fechar duelo":"Próximo"}</button></div>`;
      $("#next").onclick = step;
    }, {priceCents:p.priceCents, context:"duel"});
  };
  step();
}
async function finishDuel(duel, role, products, guesses){
  stopDuelPoll();
  if(role==="creator") duel.creatorGuesses = guesses; else duel.guestGuesses = guesses;
  const myScore = guesses.reduce((s,g,j)=>s+scoreFor(g,products[j].priceCents),0);
  if(sbOn() && !duel._fromLink){
    const body = role==="creator"
      ? { creator_guesses:guesses }
      : { guest_name:duel.guest, guest_guesses:guesses };
    const otherDone = role==="creator"
      ? (duel.guestGuesses && duel.guestGuesses.length===products.length)
      : (duel.creatorGuesses && duel.creatorGuesses.length===products.length);
    if(otherDone) body.status = "done";
    try{ await duelWrite(`duels?code=eq.${duel.code}`,"PATCH",body); }catch(e){}
    // Confere se o adversário já terminou; senão espera na tela de placar.
    try{
      const row = await fetchDuelRow(duel.code);
      if(row){ const fresh = rowToDuel(row);
        duel.creatorGuesses = fresh.creatorGuesses.length?fresh.creatorGuesses:duel.creatorGuesses;
        duel.guestGuesses = fresh.guestGuesses; duel.guest = fresh.guest||duel.guest; }
    }catch(e){}
    if(duel.creatorGuesses.length===products.length && duel.guestGuesses && duel.guestGuesses.length===products.length){
      try{ await duelWrite(`duels?code=eq.${duel.code}`,"PATCH",{status:"done"}); }catch(e){}
      renderDuelResult(duel, products); return;
    }
    const otherName = role==="creator" ? (duel.guest||"seu adversário") : duel.creator;
    $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">Você terminou! ⚔️</h2>
      <p class="muted">Você fez <strong style="color:var(--lime)">${myScore.toLocaleString("pt-BR")} pts</strong> nos ${products.length} produtos.</p>
      <div class="codebox">${esc(duel.code)}</div>
      <p class="duel-status" role="status" aria-live="polite">⏳ Aguardando ${esc(otherName)} terminar de jogar… o placar aparece aqui sozinho.</p>
      <button class="btn secondary" id="duel-leave">Voltar</button></div>
      <div class="ad-slot" data-ad-slot="duel-result">Publicidade</div>`;
    initAds();
    $("#duel-leave").onclick = ()=>{ stopDuelPoll(); history.replaceState(null,"",location.pathname); setMode("duel"); };
    duelPollTimer = setInterval(async ()=>{
      let row; try{ row = await fetchDuelRow(duel.code); }catch(e){ return; }
      if(!row) return;
      const fresh = rowToDuel(row);
      if(fresh.creatorGuesses.length===products.length && fresh.guestGuesses && fresh.guestGuesses.length===products.length){
        stopDuelPoll();
        duel.creatorGuesses = fresh.creatorGuesses; duel.guestGuesses = fresh.guestGuesses; duel.guest = fresh.guest;
        renderDuelResult(duel, products);
      }
    }, 3000);
    return;
  }
  // Sem banco: criador manda o link com os chutes; desafiado vê o placar.
  if(role==="creator"){
    const link = `${duelLink(duel.code)}&d=${b64e({...duel, _fromLink:undefined})}`;
    $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">Sua parte foi! ⚔️</h2>
      <p class="muted">Você fez <strong style="color:var(--lime)">${myScore.toLocaleString("pt-BR")} pts</strong>. Manda o link pro seu amigo — ele joga os mesmos ${products.length} produtos e vocês veem quem ganhou.</p>
      <div class="codebox code-hero">${esc(duel.code)}</div>
      <a class="btn duel-whats" target="_blank" rel="noopener"
         href="https://wa.me/?text=${encodeURIComponent(`Te desafio no Tá Quanto? ⚔️ Código ${duel.code} — entra e tenta ganhar de mim: ${link}`)}">Mandar no WhatsApp</a>
      <button class="btn secondary" id="duel-copy">Copiar link</button></div>
      <div class="ad-slot" data-ad-slot="duel-result">Publicidade</div>`;
    $("#duel-copy").onclick = ()=>{ if(navigator.clipboard) navigator.clipboard.writeText(link).then(()=>alert("Link copiado!")); };
    initAds(); return;
  }
  renderDuelResult(duel, products);
}
function renderDuelResult(duel, products){
  stopDuelPoll();
  let cPts=0,gPts=0,cWins=0,gWins=0;
  const rows = products.map((p,j)=>{
    const cg=duel.creatorGuesses[j], gg=duel.guestGuesses[j];
    const cs=scoreFor(cg,p.priceCents), gs=scoreFor(gg,p.priceCents);
    cPts+=cs; gPts+=gs;
    const winner = Math.abs(cg-p.priceCents) < Math.abs(gg-p.priceCents) ? "creator"
      : Math.abs(gg-p.priceCents) < Math.abs(cg-p.priceCents) ? "guest" : "tie";
    if(winner==="creator") cWins++; else if(winner==="guest") gWins++;
    return `<tr><td>${esc(p.name.slice(0,42))}<br><span class="muted small">${fmt(p.priceCents,duel.currency)}</span></td>
      <td>${fmt(cg,duel.currency)}<br><span class="muted small">${cs} pts ${winner==="creator"?"🏆":""}</span></td>
      <td>${fmt(gg,duel.currency)}<br><span class="muted small">${gs} pts ${winner==="guest"?"🏆":""}</span></td></tr>`;
  }).join("");
  const champ = cPts>gPts ? duel.creator : gPts>cPts ? duel.guest : "Empate";
  $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">${champ==="Empate"?"Empate! 🤝":`🏆 ${esc(champ)} ganhou o duelo!`}</h2>
    <p class="muted">${esc(duel.creator)} <strong style="color:#fff">${cPts.toLocaleString("pt-BR")} pts</strong> (${cWins} rodadas) ×
    <strong style="color:#fff">${gPts.toLocaleString("pt-BR")} pts</strong> (${gWins} rodadas) ${esc(duel.guest)}</p>
    <table class="rank"><tr><th>Produto</th><th>${esc(duel.creator)}</th><th>${esc(duel.guest)}</th></tr>${rows}</table>
    <button class="btn" id="duel-rematch">Criar outro duelo</button>
    <button class="btn secondary" id="duel-share-result">Compartilhar resultado</button></div>
    <div class="ad-slot" data-ad-slot="duel-result">Publicidade</div>`;
  $("#duel-rematch").onclick = ()=>{ history.replaceState(null,"",location.pathname); setMode("duel"); };
  $("#duel-share-result").onclick = ()=>{
    const text = `Duelo no Tá Quanto? ⚔️ ${duel.creator} ${cPts} × ${gPts} ${duel.guest} — ${champ==="Empate"?"empate!":champ+" ganhou!"}`;
    if(window.TQ_shareResult) TQ_shareResult({modeLabel:"Duelo ⚔️", score:Math.max(cPts,gPts), max:products.length*1000,
      subtitle:`${duel.creator} ${cPts.toLocaleString("pt-BR")} × ${gPts.toLocaleString("pt-BR")} ${duel.guest}`, text});
    else shareText([text]);
  };
  if(window.TQ_recordDuelResult) TQ_recordDuelResult(duel, cPts, gPts);
  initAds();
}
async function openDuelFromUrl(){
  const q = new URLSearchParams(location.search);
  const rawCode = q.get("duelo"); if(!rawCode) return false;
  const code = rawCode.trim().toUpperCase();
  mode = "duel"; syncTabs();
  let duel = null;
  if(q.get("d")){ try{ duel = b64d(q.get("d")); duel._fromLink = true; }catch(e){} }
  if(!duel && sbOn()){
    try{
      const row = await fetchDuelRow(code);
      if(row) duel = rowToDuel(row);
    }catch(e){}
  }
  if(!duel){
    $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">Duelo não encontrado</h2>
      <p class="muted">Não achei nenhum duelo com o código <strong style="color:#fff">${esc(code)}</strong>. Confere as letras ou peça o link completo pra quem te desafiou.</p>
      <button class="btn" onclick="location.href=location.pathname">Voltar pro jogo</button></div>`;
    return true;
  }
  duel.code = code;
  if(duel.currency !== currency){ currency = duel.currency; store.set("currency",currency); $("#currency").value = currency; }
  catalog = await loadCatalog(currency);
  const bySlug = Object.fromEntries(catalog.map(p=>[p.slug,p]));
  const products = duel.slugs.map(s=>bySlug[s]).filter(Boolean);
  const creatorDone = duel.creatorGuesses && duel.creatorGuesses.length===products.length;
  const guestDone = duel.guestGuesses && duel.guestGuesses.length===products.length;
  if(creatorDone && guestDone){ renderDuelResult(duel, products); return true; }
  const mine = myDuelRole(code);
  // Quem criou reabrindo o link volta pra sala de espera (ou pro placar).
  if(mine && mine.role==="creator" && !duel._fromLink){
    if(creatorDone){ finishDuelWait(duel, "creator", products); return true; }
    renderDuelWaiting(duel, "creator", products); return true;
  }
  if(mine && mine.role==="guest" && duel.guest && !duel._fromLink){
    if(guestDone){ finishDuelWait(duel, "guest", products); return true; }
    renderDuelWaiting(duel, "guest", products); return true;
  }
  if(duel.guest && !duel._fromLink){
    $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">Duelo já está cheio</h2>
      <p class="muted">O duelo <strong style="color:#fff">${esc(code)}</strong> já tem os dois jogadores (${esc(duel.creator)} × ${esc(duel.guest)}). Pede um código novo pra jogar.</p>
      <button class="btn" onclick="location.href=location.pathname">Voltar pro jogo</button></div>`;
    return true;
  }
  // Desafiado chegando: nome -> entra na sala -> espera o começar.
  $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">⚔️ ${esc(duel.creator)} te desafiou!</h2>
    <p class="muted">Código do duelo:</p>
    <div class="codebox code-hero">${esc(code)}</div>
    <p class="muted">${products.length} produtos, mesmos pra vocês dois. Quem chegar mais perto ganha a rodada.${creatorDone?" "+esc(duel.creator)+" já jogou — sua vez de tentar ganhar.":" Assim que você entrar, o duelo libera pra começar."}</p>
    <label class="f" for="guest-name">Seu nome</label>
    <input type="text" id="guest-name" maxlength="24" placeholder="Ex.: Maria" style="font-size:20px" value="${esc(player().name||"")}">
    <button class="btn" id="guest-start">${creatorDone?"Aceitar e jogar":"Entrar na sala do duelo"}</button>
    <p class="muted small" id="guest-error" role="alert" style="color:#ff7a7a"></p></div>`;
  let guestJoining = false;
  $("#guest-start").onclick = async ()=>{
    if(guestJoining) return;
    guestJoining = true;
    const btn = $("#guest-start"); btn.disabled = true;
    duel.guest = $("#guest-name").value.trim() || "Desafiado";
    if(creatorDone){ playDuel(duel, "guest", products); return; }
    if(sbOn() && !duel._fromLink){
      btn.disabled = true; btn.textContent = "Entrando na sala…";
      try{
        // Reconfere se ninguém entrou na frente.
        const row = await fetchDuelRow(code);
        if(row && row.guest_name && row.guest_name!==duel.guest){
          $("#guest-error").textContent = "Ops, outra pessoa entrou nesse duelo antes de você. Pede um código novo.";
          guestJoining = false;
          btn.disabled = false; btn.textContent = "Entrar na sala do duelo";
          return;
        }
        await duelWrite(`duels?code=eq.${code}`,"PATCH",
          { guest_name:duel.guest, status:"ready", guest_joined_at:new Date().toISOString() });
      }catch(e){
        $("#guest-error").textContent = "Não consegui entrar na sala agora. Confere a internet e tenta de novo.";
        guestJoining = false;
        btn.disabled = false; btn.textContent = "Entrar na sala do duelo";
        return;
      }
    }
    rememberDuelRole(code, "guest", duel.guest);
    renderDuelWaiting(duel, "guest", products);
  };
  return true;
}
/* Reabriu o link já tendo jogado: volta pra espera do placar. */
function finishDuelWait(duel, role, products){
  const guesses = role==="creator" ? duel.creatorGuesses : duel.guestGuesses;
  finishDuel(duel, role, products, guesses);
}

/* ---------- Anúncios ---------- */
function initAds(){
  if(!CFG.ADSENSE_CLIENT) return; // slots ficam marcados como "Publicidade"
  if(!document.querySelector('script[data-adsense]')){
    const s = document.createElement("script");
    s.async = true; s.dataset.adsense = "1";
    s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + CFG.ADSENSE_CLIENT;
    s.crossOrigin = "anonymous"; document.head.appendChild(s);
  }
  document.querySelectorAll(".ad-slot:not(.ads-filled)").forEach(slot=>{
    slot.classList.add("ads-filled"); slot.textContent = "";
    slot.innerHTML = `<ins class="adsbygoogle" style="display:block;width:100%" data-ad-client="${CFG.ADSENSE_CLIENT}" data-ad-format="auto" data-full-width-responsive="true"></ins>`;
    try{ (window.adsbygoogle = window.adsbygoogle || []).push({}); }catch(e){}
  });
}

/* ---------- Navegação / boot ---------- */
function syncTabs(){
  ["daily","weekly","free","duel","flash","history"].forEach(m=>{
    const el = $("#tab-"+m); if(el){ el.classList.toggle("active", m===mode);
      el.setAttribute("aria-pressed", m===mode ? "true" : "false"); }
  });
}
async function setMode(m){
  if(typeof stopDuelPoll==="function") stopDuelPoll();
  if(window.TQ_stopFlash) TQ_stopFlash();
  mode = m; syncTabs();
  $("#screen").innerHTML = '<div class="card"><p class="muted">Carregando produtos…</p></div>';
  try{ catalog = await loadCatalog(currency); }
  catch(e){ $("#screen").innerHTML = '<div class="card" role="alert"><p>Não consegui carregar o catálogo. Confere a internet e tenta de novo.</p><button class="btn" id="retry-load">Tentar de novo</button></div>';
    const rb = $("#retry-load"); if(rb) rb.onclick = ()=>setMode(m); return; }
  $("#hero-sub").textContent = `${catalog.length} produtos reais de ${CUR[currency].label}, preços com loja e fonte. Chute perto e faça pontos.`;
  if(m==="daily") renderDaily();
  else if(m==="free") renderFreeSetup();
  else if(m==="duel") renderDuelSetup();
  else if(window.TQ_MODOS_UI) TQ_MODOS_UI.render(m);
  else renderDaily();
  renderRanking();
}
async function boot(){
  $("#currency").value = currency;
  $("#player-name").value = player().name || "";
  renderPills();
  $("#currency").onchange = e=>{
    currency = e.target.value; store.set("currency",currency);
    history.replaceState(null,"",location.pathname);
    setMode(mode);
  };
  ["daily","weekly","free","duel","flash","history"].forEach(m=>{
    const el = $("#tab-"+m); if(el) el.onclick = ()=>setMode(m);
  });
  $("#save-name").onclick = async (e)=>{
    const btn = e.currentTarget, status = $("#save-name-status");
    if(btn.disabled) return;
    const name = $("#player-name").value.trim();
    btn.disabled = true;
    try{
      if(window.TQ_AUTH && TQ_AUTH.loggedIn){
        // Logado: o nome mora na conta — salvar muda o ranking inteiro.
        if(!name){ if(status) status.textContent = "Digita um nome antes de salvar."; return; }
        await TQ_AUTH.rename(name);
        if(status) status.textContent = `Nome salvo na sua conta: ${name} ✅`;
        return;
      }
      const p = player(); p.name = name; savePlayer(p);
      if(status) status.textContent = p.name ? `Nome salvo: ${p.name} ✅` : "Nome limpo.";
    }catch(err){
      if(status) status.textContent = "Não consegui salvar o nome agora. Tenta de novo em instantes.";
    }finally{ btn.disabled = false; }
  };
  const rh = $("#rank-hoje"), rg = $("#rank-geral");
  if(rh) rh.onclick = ()=>{ rankingGeral = false; renderRanking(); };
  if(rg) rg.onclick = ()=>{ rankingGeral = true; renderRanking(); };
  window.TQ_refreshRanking = renderRanking;
  initAds();
  const inDuel = await openDuelFromUrl().catch(()=>false);
  if(!inDuel) setMode("daily"); else renderRanking();
}
document.addEventListener("DOMContentLoaded", boot);
