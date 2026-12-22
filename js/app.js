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
  const img = p.imageUrl ? `<img class="pimg" src="${esc(p.imageUrl)}" alt="${esc(p.name)}" loading="lazy">` : "";
  return `<div class="cat">${esc(p.category)}</div>${img}<div class="pname">${esc(p.name)}</div>
    <div class="source">Valor tirado de: <strong style="color:#fff">${esc(p.store)}</strong> · conferido em ${fmtDate(p.collectedAt)}</div>
    <div class="bigq">${CUR[currency].symbol} ?</div>`;
}
function revealHtml(p, guessCents){
  const pts = scoreFor(guessCents, p.priceCents);
  return `<div class="reveal"><div class="band">${bandFor(guessCents,p.priceCents)} <span style="color:var(--lime)">+${pts} pts</span></div>
    <div class="price">${fmt(p.priceCents)}</div>
    <p class="source">Seu chute: ${fmt(guessCents)} · ${esc(p.store)} · conferido em ${fmtDate(p.collectedAt)}${p.priceNote?` · ${esc(p.priceNote)}`:""}
    ${p.sourceUrl?` · <a href="${esc(p.sourceUrl)}" target="_blank" rel="noopener nofollow">Ver fonte</a>`:""}</p></div>`;
}
function guessFormHtml(btnLabel){
  return `<label class="f">Seu chute em ${CUR[currency].symbol}</label>
    <input type="text" inputmode="decimal" id="guess" placeholder="0" autocomplete="off">
    <button class="btn" id="guess-btn">${btnLabel}</button>`;
}
function bindGuess(onGuess){
  const go = ()=>{ const g = parseGuess($("#guess").value); if(!g){ $("#guess").focus(); return; } onGuess(g); };
  $("#guess-btn").onclick = go;
  $("#guess").addEventListener("keydown", e=>{ if(e.key==="Enter") go(); });
  $("#guess").focus();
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
  if(sbOn()){
    try{ await sb("daily_results",{method:"POST",body:JSON.stringify({
      player_name:p.name||"Jogador anônimo", currency, play_date:todayStr(), score })});
    }catch(e){/* ranking é bônus; jogo não quebra */}
  }
  const local = store.get("ranking_"+currency,[]);
  local.push({name:p.name||"Você", score, date:todayStr()});
  store.set("ranking_"+currency, local.sort((a,b)=>b.score-a.score).slice(0,50));
}
async function renderRanking(){
  const el = $("#ranking");
  let rows = [];
  if(sbOn()){
    try{
      const data = await sb(`daily_results?currency=eq.${currency}&play_date=eq.${todayStr()}&order=score.desc&limit=10&select=player_name,score`);
      rows = (data||[]).map(r=>({name:r.player_name, score:r.score}));
    }catch(e){}
  }
  if(!rows.length){
    rows = store.get("ranking_"+currency,[]).filter(r=>r.date===todayStr()).slice(0,10);
  }
  if(!rows.length){ el.innerHTML = '<p class="muted small">Ninguém no ranking de hoje ainda. Seja o primeiro!</p>'; return; }
  el.innerHTML = `<table class="rank"><tr><th>#</th><th>Jogador</th><th>Pontos</th></tr>` +
    rows.map((r,i)=>`<tr><td>${i+1}</td><td>${esc(r.name)}</td><td>${r.score.toLocaleString("pt-BR")}</td></tr>`).join("") + "</table>" +
    (sbOn()?"":'<p class="muted small" style="margin-top:8px">Ranking deste aparelho. Com o banco conectado, vira ranking de todo mundo.</p>');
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
    $("#share-daily").onclick = ()=>shareText([`Fiz ${saved.score.toLocaleString("pt-BR")} pontos no Tá Quanto? de hoje (${CUR[currency].symbol})`]);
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
    });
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
    <div class="chips"><button class="chip ${freeCats.size===0?"on":""}" data-cat="__all">Todas (${catalog.length})</button>
    ${categories.map(c=>`<button class="chip ${freeCats.has(c)?"on":""}" data-cat="${esc(c)}">${esc(c)} (${counts[c]})</button>`).join("")}</div>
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
  });
}

/* ---------- Duelo ----------
   Com Supabase: duelo salvo no banco, código curto, link ?duelo=CODIGO.
   Sem Supabase: o estado do duelo viaja codificado no próprio link,
   então funciona entre aparelhos diferentes sem servidor. */
const b64e = obj => btoa(unescape(encodeURIComponent(JSON.stringify(obj)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const b64d = s => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g,"+").replace(/_/g,"/")))));
function duelCode(){ const a="ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s=""; for(let i=0;i<6;i++) s+=a[Math.floor(Math.random()*a.length)]; return s; }
let duelCats = new Set(), duelSize = 5;

function renderDuelSetup(){
  const counts = {};
  catalog.forEach(p=>counts[p.category]=(counts[p.category]||0)+1);
  categories = Object.keys(counts).sort();
  $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">Duelo com amigo ⚔️</h2>
    <p class="muted">Você joga, manda o link, seu amigo joga os mesmos produtos. Quem chegar mais perto ganha a rodada; no final sai o campeão.</p>
    <label class="f">Categorias do duelo</label>
    <div class="chips"><button class="chip ${duelCats.size===0?"on":""}" data-cat="__all">Todas</button>
    ${categories.map(c=>`<button class="chip ${duelCats.has(c)?"on":""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("")}</div>
    <label class="f">Quantos produtos?</label>
    <div class="chips">
      <button class="chip ${duelSize===5?"on":""}" data-size="5">5 produtos</button>
      <button class="chip ${duelSize===10?"on":""}" data-size="10">10 produtos</button>
    </div>
    <label class="f">Código de um duelo que te mandaram</label>
    <input type="text" id="duel-join-code" placeholder="Ex.: K7P2QX" style="font-size:20px;text-transform:uppercase">
    <button class="btn secondary" id="duel-join">Entrar com código</button>
    <button class="btn" id="duel-create">Criar duelo e jogar</button></div>`;
  document.querySelectorAll("[data-cat]").forEach(ch=>ch.onclick=()=>{
    const c=ch.dataset.cat;
    if(c==="__all") duelCats.clear(); else duelCats.has(c)?duelCats.delete(c):duelCats.add(c);
    renderDuelSetup();
  });
  document.querySelectorAll("[data-size]").forEach(ch=>ch.onclick=()=>{ duelSize=+ch.dataset.size; renderDuelSetup(); });
  $("#duel-create").onclick = createDuel;
  $("#duel-join").onclick = ()=>{
    const code = $("#duel-join-code").value.trim().toUpperCase();
    if(code) location.search = "?duelo="+encodeURIComponent(code);
  };
}
function pickDuelProducts(){
  let pool = catalog.filter(p=>duelCats.size===0 || duelCats.has(p.category));
  pool = [...pool].sort(()=>Math.random()-0.5);
  return pool.slice(0, Math.min(duelSize, pool.length));
}
async function createDuel(){
  const products = pickDuelProducts();
  const me = player().name || "Desafiante";
  const duel = { code:duelCode(), currency, creator:me, slugs:products.map(p=>p.slug), creatorGuesses:[], guest:null, guestGuesses:null };
  playDuel(duel, "creator", products);
}
function playDuel(duel, role, products){
  let i = 0; const guesses = [];
  const step = ()=>{
    if(i>=products.length){ finishDuel(duel, role, products, guesses); return; }
    const p = products[i];
    $("#screen").innerHTML = `<div class="card"><div class="muted small">Duelo ${esc(duel.code)} · produto ${i+1} de ${products.length}</div>
      ${dotsHtml(products.length,i)}${productCard(p)}${guessFormHtml("Chutar")}</div>`;
    bindGuess(g=>{
      guesses.push(g); i++;
      $("#screen").innerHTML = `<div class="card"><div class="cat">${esc(p.category)}</div><div class="pname">${esc(p.name)}</div>
        ${revealHtml(p,g)}<button class="btn" id="next">${i>=products.length?"Fechar duelo":"Próximo"}</button></div>`;
      $("#next").onclick = step;
    });
  };
  step();
}
async function finishDuel(duel, role, products, guesses){
  if(role==="creator"){
    duel.creatorGuesses = guesses;
    let link;
    if(sbOn()){
      try{
        await sb("duels",{method:"POST",body:JSON.stringify({
          code:duel.code, currency:duel.currency, creator_name:duel.creator,
          product_slugs:duel.slugs, creator_guesses:guesses })});
        link = `${location.origin}${location.pathname}?duelo=${duel.code}`;
      }catch(e){ link = null; }
    }
    if(!link) link = `${location.origin}${location.pathname}?duelo=${duel.code}&d=${b64e(duel)}`;
    const myScore = guesses.reduce((s,g,j)=>s+scoreFor(g,products[j].priceCents),0);
    $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">Duelo criado ⚔️</h2>
      <p class="muted">Você fez <strong style="color:var(--lime)">${myScore.toLocaleString("pt-BR")} pts</strong>. Manda o link pro seu amigo — ele joga os mesmos ${products.length} produtos e vocês veem quem ganhou.</p>
      <div class="codebox">${esc(duel.code)}</div>
      <button class="btn" id="duel-share">Mandar link pro amigo</button>
      <button class="btn secondary" id="duel-copy">Copiar link</button></div>
      <div class="ad-slot" data-ad-slot="duel-result">Publicidade</div>`;
    $("#duel-share").onclick = ()=>shareText([`Te desafio no Tá Quanto? ⚔️ Código ${duel.code} — entra e tenta ganhar de mim:`, link]);
    $("#duel-copy").onclick = ()=>{ navigator.clipboard && navigator.clipboard.writeText(link).then(()=>alert("Link copiado!")); };
    initAds(); return;
  }
  // guest terminou: placar final
  duel.guestGuesses = guesses;
  if(sbOn() && !duel._fromLink){
    try{ await sb(`duels?code=eq.${duel.code}`,{method:"PATCH",body:JSON.stringify({
      guest_name:duel.guest, guest_guesses:guesses })}); }catch(e){}
  }
  renderDuelResult(duel, products);
}
function renderDuelResult(duel, products){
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
  $("#duel-share-result").onclick = ()=>shareText([`Duelo no Tá Quanto? ⚔️ ${duel.creator} ${cPts} × ${gPts} ${duel.guest} — ${champ==="Empate"?"empate!":champ+" ganhou!"}`]);
  initAds();
}
async function openDuelFromUrl(){
  const q = new URLSearchParams(location.search);
  const code = q.get("duelo"); if(!code) return false;
  mode = "duel"; syncTabs();
  let duel = null;
  if(q.get("d")){ try{ duel = b64d(q.get("d")); duel._fromLink = true; }catch(e){} }
  if(!duel && sbOn()){
    try{
      const rows = await sb(`duels?code=eq.${encodeURIComponent(code.toUpperCase())}&select=*`);
      if(rows && rows[0]){
        const r = rows[0];
        duel = { code:r.code, currency:r.currency, creator:r.creator_name, slugs:r.product_slugs,
          creatorGuesses:r.creator_guesses||[], guest:r.guest_name, guestGuesses:r.guest_guesses };
      }
    }catch(e){}
  }
  if(!duel){
    $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">Duelo não encontrado</h2>
      <p class="muted">Confira o código ou peça o link completo pra quem te desafiou.</p>
      <button class="btn" onclick="location.href=location.pathname">Voltar pro jogo</button></div>`;
    return true;
  }
  if(duel.currency !== currency){ currency = duel.currency; store.set("currency",currency); $("#currency").value = currency; }
  catalog = await loadCatalog(currency);
  const bySlug = Object.fromEntries(catalog.map(p=>[p.slug,p]));
  const products = duel.slugs.map(s=>bySlug[s]).filter(Boolean);
  if(duel.guestGuesses && duel.guestGuesses.length===products.length){ renderDuelResult(duel, products); return true; }
  $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">⚔️ ${esc(duel.creator)} te desafiou!</h2>
    <p class="muted">${products.length} produtos, mesmos pra vocês dois. Quem chegar mais perto ganha a rodada.</p>
    <label class="f">Seu nome</label>
    <input type="text" id="guest-name" maxlength="24" placeholder="Ex.: Maria" style="font-size:20px" value="${esc(player().name||"")}">
    <button class="btn" id="guest-start">Aceitar e jogar</button></div>`;
  $("#guest-start").onclick = ()=>{
    duel.guest = $("#guest-name").value.trim() || "Desafiado";
    playDuel(duel, "guest", products);
  };
  return true;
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
  ["daily","free","duel"].forEach(m=>$("#tab-"+m).classList.toggle("active", m===mode));
}
async function setMode(m){
  mode = m; syncTabs();
  $("#screen").innerHTML = '<div class="card"><p class="muted">Carregando produtos…</p></div>';
  try{ catalog = await loadCatalog(currency); }
  catch(e){ $("#screen").innerHTML = '<div class="card"><p>Não consegui carregar o catálogo. Tenta de novo em instantes.</p></div>'; return; }
  $("#hero-sub").textContent = `${catalog.length} produtos reais de ${CUR[currency].label}, preços com loja e fonte. Chute perto e faça pontos.`;
  if(m==="daily") renderDaily();
  else if(m==="free") renderFreeSetup();
  else renderDuelSetup();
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
  $("#tab-daily").onclick = ()=>setMode("daily");
  $("#tab-free").onclick = ()=>setMode("free");
  $("#tab-duel").onclick = ()=>setMode("duel");
  $("#save-name").onclick = ()=>{
    const p = player(); p.name = $("#player-name").value.trim(); savePlayer(p);
    alert(p.name ? `Nome salvo: ${p.name}` : "Nome limpo.");
  };
  initAds();
  const inDuel = await openDuelFromUrl().catch(()=>false);
  if(!inDuel) setMode("daily"); else renderRanking();
}
document.addEventListener("DOMContentLoaded", boot);
