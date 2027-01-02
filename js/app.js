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
/* URL vinda de catálogo/banco/link: só https ou caminho local img/.
   esc() não barra "javascript:" em href/src — isto barra. */
function safeUrl(u){
  const v = String(u ?? "").trim();
  if(/^img\/[\w.\/-]+$/i.test(v)) return v;
  try{ const url = new URL(v); return url.protocol==="https:" ? url.href : ""; }
  catch(e){ return ""; }
}
/* Nome de jogador: sem controle/bidi (quebra layout e finge outro nome),
   espaços colapsados, até 24 caracteres de verdade (code points). */
function cleanName(v){
  return [...String(v ?? "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,"")
    .replace(/\s+/g," ").trim()].slice(0,24).join("").trim();
}
/* Endereço público p/ compartilhar: o do config só vale se for https;
   senão o canônico. (Compartilhar não pode mandar pra domínio errado.) */
const CANONICAL_URL = "https://ta-quanto-inky.vercel.app";
function siteUrl(){
  const v = String(CFG.SITE_URL || "").trim().replace(/\/+$/,"");
  return /^https:\/\/[\w.-]+(?::\d+)?$/.test(v) && v===CANONICAL_URL ? v : CANONICAL_URL;
}
function fetchTimeout(url, opts={}, ms=12000){
  const ctrl = typeof AbortController!=="undefined" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(()=>ctrl.abort(), ms) : null;
  return fetch(url, {...opts, ...(ctrl?{signal:ctrl.signal}:{})})
    .finally(()=>{ if(timer) clearTimeout(timer); });
}
const offlineMsg = () => navigator.onLine===false
  ? "Você está offline. Confere a conexão e tenta de novo."
  : "Não consegui falar com o servidor agora. Confere a internet e tenta de novo.";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const store = {
  get(k, d){ try{ const v = localStorage.getItem("tq_"+k); return v===null?d:JSON.parse(v);}catch(e){return d;} },
  set(k, v){ try{ localStorage.setItem("tq_"+k, JSON.stringify(v)); }catch(e){} }
};
let currency = store.get("currency","BRL");
if(!CUR[currency]) currency = "BRL";
let catalog = [], categories = [], mode = "daily";
const catalogCache = {};

/* Formatação manual, igual à máscara de digitação: BRL/EUR/JPY com
   ponto de milhar e vírgula decimal (1.234,56), USD/GBP com vírgula de
   milhar e ponto decimal (1,234.56), JPY sem centavos. Intl pt-PT/ja-JP
   divergia da máscara (sem ponto / com vírgula), então não usamos. */
function fmt(cents, cur=currency){
  const c = CUR[cur] || CUR.BRL;
  const sep = MASK_SEP[cur] || MASK_SEP.BRL;
  const total = Math.round(Math.abs(Number(cents) || 0));
  const intPart = c.decimals===0 ? Math.floor(total/100) : Math.floor(total/100);
  const grouped = maskGroup(String(intPart), sep.group);
  const num = c.decimals===0 ? grouped
    : grouped + sep.dec + String(total%100).padStart(2,"0");
  const sign = Number(cents) < 0 ? "-" : "";
  return cur==="EUR" ? `${sign}${num} €` : `${sign}${c.symbol}${cur==="BRL"||cur==="USD"?" ":""}${num}`;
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
/* O número digitado é o valor em moeda: "60" = 60,00. Centavos só quando
   a pessoa digita o separador decimal. O milhar entra sozinho. */
function maskTyped(raw, cur=currency){
  const sep = MASK_SEP[cur] || MASK_SEP.BRL;
  const parts = String(raw||"").replace(/[^\d.,]/g,"").split(sep.group).join("").split(sep.dec);
  const hasDec = CUR[cur].decimals!==0 && parts.length>1;
  const frac = hasDec ? parts.slice(1).join("").slice(0,2) : "";
  let int = parts[0].replace(/^0+(?=\d)/,"").slice(0,9);
  if(!int && !hasDec) return {text:"", cents:0};
  int = int || "0";
  return { text: maskGroup(int, sep.group) + (hasDec ? sep.dec+frac : ""),
    cents: Number(int)*100 + Number((frac+"00").slice(0,2)) };
}
function scoreFor(guessCents, priceCents){
  guessCents = Number(guessCents); priceCents = Number(priceCents);
  if(!isFinite(guessCents) || !isFinite(priceCents) || guessCents<=0 || priceCents<=0) return 0;
  const ratio = Math.abs(Math.log(guessCents/priceCents));
  return Math.max(0, Math.round(1000*(1 - ratio/Math.log(4))));
}
function bandFor(guessCents, priceCents){
  if(!(Number(priceCents)>0) || !(Number(guessCents)>0)) return "Congelando 🧊";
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
/* Dia do jogo = dia em America/Sao_Paulo, para todo mundo: a rodada
   vira à meia-noite de São Paulo, não à meia-noite do aparelho. */
function todayStr(){
  if(window.TQ_MODOS && TQ_MODOS.spDateKey) return TQ_MODOS.spDateKey();
  try{
    const parts = {};
    new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"})
      .formatToParts(new Date()).forEach(x=>parts[x.type]=x.value);
    return `${parts.year}-${parts.month}-${parts.day}`;
  }catch(e){
    const d = new Date(Date.now()-3*3600*1000);
    return d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0")+"-"+String(d.getUTCDate()).padStart(2,"0");
  }
}
function yesterdayStr(){
  if(window.TQ_MODOS && TQ_MODOS.addDaysKey) return TQ_MODOS.addDaysKey(todayStr(),-1);
  const [y,m,d] = todayStr().split("-").map(Number);
  const t = new Date(Date.UTC(y,m-1,d)-864e5);
  return t.toISOString().slice(0,10);
}
function fmtDate(iso){ if(!iso) return ""; const [y,m,d]=String(iso).slice(0,10).split("-"); return d&&m&&y?`${d}/${m}/${y}`:iso; }

/* Selo de fonte estilo etiqueta: loja + data conferida, legível antes
   do chute (assinatura de confiança do jogo, não textinho cinza). */
function sourceSealHtml(p){
  return `<div class="source-seal"><span class="seal-tag" aria-hidden="true">🏷️</span><span>Valor tirado de: <strong>${esc(p.store)}</strong> <span class="seal-date">· conferido em ${fmtDate(p.collectedAt)}</span></span></div>`;
}
/* Próxima meia-noite de São Paulo (a rodada vira no fuso do jogo,
   não no do aparelho). Brasil sem horário de verão: UTC-3; a conta
   confirma pelo Intl e ajusta se o fuso um dia mudar. */
function nextDailyAt(nowMs){
  const now = nowMs==null ? Date.now() : nowMs;
  const key = (window.TQ_MODOS && TQ_MODOS.spDateKey)
    ? TQ_MODOS.spDateKey(new Date(now)) : todayStr();
  const nextKey = (window.TQ_MODOS && TQ_MODOS.addDaysKey)
    ? TQ_MODOS.addDaysKey(key,1) : key;
  const [y,m,d] = nextKey.split("-").map(Number);
  let t = Date.UTC(y,m-1,d,3,0,0);
  if(window.TQ_MODOS && TQ_MODOS.spDateKey){
    for(let i=0;i<4 && TQ_MODOS.spDateKey(new Date(t))!==nextKey;i++)
      t += TQ_MODOS.spDateKey(new Date(t)) < nextKey ? 3600000 : -3600000;
    while(t>now && TQ_MODOS.spDateKey(new Date(t-60000))===nextKey) t -= 60000;
  }
  return t;
}
function fmtCountdown(ms){
  const s = Math.max(0, Math.floor(ms/1000));
  const h = Math.floor(s/3600), m = Math.floor((s%3600)/60), sec = s%60;
  const pad = n=>String(n).padStart(2,"0");
  return `${pad(h)}:${pad(m)}:${pad(sec)}`;
}
let dailyCountdownTimer = null;
function startDailyCountdown(){
  const el = $("#next-countdown-time"); if(!el) return;
  clearInterval(dailyCountdownTimer);
  const tick = ()=>{
    if(!document.contains(el)){ clearInterval(dailyCountdownTimer); return; }
    const left = nextDailyAt() - Date.now();
    el.textContent = fmtCountdown(left);
    if(left<=0){ clearInterval(dailyCountdownTimer); renderDaily(); }
  };
  tick(); dailyCountdownTimer = setInterval(tick,1000);
}
/* Compartilhar sem spoiler: só quadradinhos de desempenho, pontos e
   foguinho — nenhum produto, preço ou chute (quem recebe ainda joga). */
function dailySquares(guesses, products){
  return guesses.map((g,j)=>{
    const pts = scoreFor(g, products[j].priceCents);
    return pts>=900 ? "🟩" : pts>=700 ? "🟨" : pts>=400 ? "🟧" : "🟥";
  }).join("");
}
function whatsappDailyUrl(saved, products){
  const p = player();
  const lines = ["Tá Quanto? — rodada de hoje 📅",
    dailySquares(saved.guesses, products),
    `${saved.score.toLocaleString("pt-BR")} / 5.000 pts${p.streak?` · 🔥 ${p.streak} ${p.streak===1?"dia":"dias"}`:""}`,
    "Consegue passar de mim? " + siteUrl()];
  return "https://wa.me/?text=" + encodeURIComponent(lines.join("\n"));
}

/* Um erro no texto de compartilhar nunca pode esconder o resultado. */
function safeWhats(saved, products){
  try{ return whatsappDailyUrl(saved, products); }
  catch(e){ console.error(e); return "https://wa.me/"; }
}

async function loadCatalog(cur){
  if(catalogCache[cur]) return catalogCache[cur];
  /* catálogo grande (±5.000 itens, ~2,5 MB) precisa de mais folga em 3G */
  const r = await fetchTimeout(`data/catalog-${cur}.json`, {}, 45000);
  if(!r.ok) throw new Error("catálogo "+cur+" não encontrado");
  const data = await r.json();
  if(!Array.isArray(data) || !data.length) throw new Error("catálogo "+cur+" vazio");
  catalogCache[cur] = data;
  return data;
}
/* Dificuldade (js/modos-core.js é a fonte da regra; aqui só o uso).
   facil/medio/dificil no catálogo, legado sem campo = medio.
   Dia 3 facil + 2 medio, duelo/relâmpago facil+medio, livre pelo
   seletor — absurdo (dificil) só onde o jogador pediu desafio. */
const tqCore = () => window.TQ_MODOS || null;
function difficultyOf(p){
  const core = tqCore();
  if(core && core.difficultyOf) return core.difficultyOf(p);
  const v = String((p && p.difficulty) || "").toLowerCase()
    .replace(/[áàâã]/g,"a").replace(/[éèê]/g,"e").replace(/[íìî]/g,"i");
  return ["facil","medio","dificil"].includes(v) ? v : "medio";
}
const DIFF_LABEL = {facil:"Fácil", medio:"Médio", dificil:"Difícil"};
/* Selinho discreto no card: Fácil/Médio/Difícil — "Absurdo" só no modo
   livre Absurdos (labelOverride). Não revela preço, só o nível. */
function difficultyBadgeHtml(p, labelOverride){
  const level = difficultyOf(p);
  const label = labelOverride || DIFF_LABEL[level];
  return `<span class="diff-badge diff-${level}${label==="Absurdo"?" diff-absurdo":""}" title="Dificuldade do produto">${esc(label)}</span>`;
}
function difficultyCountsLabel(products){
  const core = tqCore();
  const comp = core && core.compositionOf ? core.compositionOf(products)
    : products.reduce((c,p)=>{ c[difficultyOf(p)]++; return c; },
        {facil:0,medio:0,dificil:0});
  const parts = [];
  if(comp.facil) parts.push(`${comp.facil} ${comp.facil===1?"fácil":"fáceis"}`);
  if(comp.medio) parts.push(`${comp.medio} ${comp.medio===1?"médio":"médios"}`);
  if(comp.dificil) parts.push(`${comp.dificil} ${comp.dificil===1?"difícil":"difíceis"}`);
  return parts.join(" · ");
}
/* Rodada do dia: determinística no fuso de São Paulo, 3 facil + 2 medio
   (fallback mais próximo se faltar nível na moeda; ver modos-core). */
function dailyProducts(){
  const core = tqCore();
  if(core && core.dailyProducts)
    return core.dailyProducts(catalog, todayStr(), currency, 5).products;
  // Sem o core (não deveria acontecer): mesma composição, sorteio local.
  const r = rng(hashSeed(todayStr()+"|"+currency+"|dia"));
  const byLevel = lv => catalog.filter(p=>difficultyOf(p)===lv)
    .sort((a,b)=>a.slug<b.slug?-1:1);
  const shuffled = lv => { const a = byLevel(lv);
    for(let i=a.length-1;i>0;i--){ const j=Math.floor(r()*(i+1));
      [a[i],a[j]]=[a[j],a[i]]; } return a; };
  const facil = shuffled("facil"), medio = shuffled("medio"),
        dificil = shuffled("dificil");
  const picks = [...facil.slice(0,3), ...medio.slice(0,2)];
  for(const rest of [medio.slice(2), facil.slice(3), dificil])
    for(const p of rest){ if(picks.length>=5) break; picks.push(p); }
  return picks.slice(0,5);
}
function player(){
  const p = store.get("player",null);
  const base = {name:"",nickChangedAt:"",streak:0,bestStreak:0,lastDaily:"",totalPoints:0,freePoints:0,avatarIcon:null,playedDays:[]};
  if(!p || typeof p!=="object") return base;
  const num = v => isFinite(Number(v)) && Number(v)>0 ? Math.floor(Number(v)) : 0;
  return { name:cleanName(p.name),
    // Data (ISO) da última escolha/troca do nick LOCAL do visitante:
    // é o que faz a regra de 30 dias valer sem conta (localStorage).
    nickChangedAt:(typeof p.nickChangedAt==="string" && !isNaN(Date.parse(p.nickChangedAt)))
      ? p.nickChangedAt : "",
    streak:num(p.streak), bestStreak:num(p.bestStreak),
    lastDaily:/^\d{4}-\d{2}-\d{2}$/.test(p.lastDaily||"") ? p.lastDaily : "",
    totalPoints:num(p.totalPoints), freePoints:num(p.freePoints),
    avatarIcon:(window.TQ_MODOS && TQ_MODOS.normalizeAvatarIcon)
      ? TQ_MODOS.normalizeAvatarIcon(p.avatarIcon) : null,
    playedDays:Array.isArray(p.playedDays)
      ? p.playedDays.filter(k=>/^\d{4}-\d{2}-\d{2}$/.test(k)).slice(-400) : [] };
}
function savePlayer(p){ store.set("player",p); renderPills(); }
function renderPills(){
  const p = player();
  const d = (window.TQ_MODOS && TQ_MODOS.streakPanelData)
    ? TQ_MODOS.streakPanelData({todayKey:todayStr(), lastDaily:p.lastDaily,
        streak:p.streak, bestStreak:p.bestStreak, playedDays:p.playedDays})
    : {current:p.streak||0};
  const pill = $("#pill-streak");
  pill.innerHTML = `🔥 <strong>${d.current}</strong> ${d.current===1?"dia":"dias"}`;
  pill.setAttribute("aria-label",
    `Foguinho: ${d.current} ${d.current===1?"dia seguido":"dias seguidos"}. Abrir painel da sequência`);
  $("#pill-points").innerHTML = `<strong>${(p.totalPoints||0).toLocaleString("pt-BR")}</strong> pts`;
}
function dotsHtml(total, done){
  let h='<div class="dots">';
  for(let i=0;i<total;i++) h+=`<span class="${i<done?"done":i===done?"now":""}"></span>`;
  return h+"</div>";
}
function productCard(p, cur=currency, opts={}){
  const imgUrl = safeUrl(p.imageUrl);
  const img = imgUrl ? `<img class="pimg" src="${esc(imgUrl)}" alt="Foto de ${esc(displayName(p.name)||"produto")}" width="560" height="560" loading="eager" fetchpriority="high" decoding="async" referrerpolicy="no-referrer" onerror="if(!this.dataset.r){this.dataset.r=1;this.src=this.src.split('?')[0]+'?r=1'}">` : "";
  const badgeLabel = typeof opts==="string" ? opts : opts.difficultyLabel;
  return `<p class="tq-how">Veja o produto e chute o preço. Quanto mais perto, mais pontos.</p><div class="p-head">${img}<div class="p-info"><div class="cat-row"><span class="cat">${esc(p.category)}</span>${difficultyBadgeHtml(p, badgeLabel)}</div><div class="pname${[...displayName(p.name)].length>64?" pname-long":""}">${esc(displayName(p.name))}</div>
    ${p.priceNote?`<p class="source">Detalhe que muda o preço: <strong style="color:#fff">${esc(p.priceNote)}</strong></p>`:""}
    ${sourceSealHtml(p)}</div></div>
    <div class="bigq">${(CUR[cur]||CUR.BRL).symbol} ?</div>`;
}
function diffText(guessCents, priceCents){
  const d = Math.round(Math.abs(guessCents-priceCents)/priceCents*100);
  if(guessCents===priceCents) return "Na mosca: preço exato!";
  if(!d) return "Menos de <b>1%</b> de diferença";
  return `Você chutou <b>${d.toLocaleString("pt-BR")}% ${guessCents>priceCents?"acima":"abaixo"}</b> do preço`;
}
function revealPhoto(p){
  const u = safeUrl(p.imageUrl);
  return u ? `<img class="rv-img" src="${esc(u)}" alt="Foto de ${esc(displayName(p.name)||"produto")}" decoding="async" referrerpolicy="no-referrer" onerror="if(!this.dataset.r){this.dataset.r=1;this.src=this.src.split('?')[0]+'?r=1'}">` : "";
}
function revealHtml(p, guessCents, cur=currency){
  const pts = scoreFor(guessCents, p.priceCents);
  const src = safeUrl(p.sourceUrl);
  /* Foto e loja levam à página do produto, em outra aba (a partida fica). */
  const abre = src ? `href="${esc(src)}" target="_blank" rel="noopener noreferrer nofollow"` : "";
  const foto = revealPhoto(p);
  const quando = `conferido em ${fmtDate(p.collectedAt)}${p.priceNote?` · ${esc(p.priceNote)}`:""}`;
  return `<div class="reveal" role="status" aria-live="polite" data-g="${Number(guessCents)}" data-p="${Number(p.priceCents)}">${src && foto ? `<a class="rv-foto" ${abre} aria-label="Ver ${esc(displayName(p.name))} na loja (abre em nova aba)">${foto}<span class="rv-selo" aria-hidden="true">Ver na loja ↗</span></a>` : foto}<div class="band">${bandFor(guessCents,p.priceCents)} <span style="color:var(--lime)" aria-hidden="true">+${pts} pts</span><span class="sr-only">mais ${pts} pontos</span></div>
    <div class="rv-nums"><div><span class="rv-label">Seu chute</span><span class="rv-guess">${fmt(guessCents,cur)}</span></div>
    <div><span class="rv-label">Preço real</span><span class="price">${fmt(p.priceCents,cur)}</span></div></div>
    <p class="rv-diff">${diffText(guessCents,p.priceCents)}</p>
    <p class="source">${src ? `<a class="rv-loja" ${abre} aria-label="${esc(p.store)}: ver o produto na loja (abre em nova aba)"><u>${esc(p.store)} ↗</u> · ${quando}</a>` : `${esc(p.store)} · ${quando}`}</p></div>`;
}
/* Tira código de estoque do nome exibido (o modelo do produto fica). */
function displayName(n){
  return String(n||"")
    .replace(/\s*\([A-Z]{2}\d{4}\)/g,"")
    .replace(/\s*-\s*NT\d{6,}[A-Z]*/g,"")
    .replace(/\s*-\s*[A-Z]{2}\d{4}\b(?:\s*-\s*\p{L}+)*$/u,"")
    .replace(/\s*-\s*([A-Z]{3}\d{3})\s+\1\b/g,"")
    .replace(/\s+[A-Z][a-z]\d{2,3}\.[A-Z]\d{2,}(?:\.[A-Z0-9]+)?\b/g,"")
    .replace(/\s+-\s+\d{7,}\b/g,"")
    .trim();
}
function guessFormHtml(btnLabel, cur=currency){
  const dec = CUR[cur].decimals!==0;
  return `<div class="guess-box"><label class="f" for="guess">Seu chute em ${CUR[cur].symbol}</label>
    <input type="text" inputmode="${dec?"decimal":"numeric"}" id="guess" placeholder="0" autocomplete="off" enterkeyhint="go" aria-describedby="guess-hint">
    <p class="muted small" id="guess-hint" role="status" aria-live="polite"></p>
    <button class="btn" id="guess-btn">${btnLabel}</button>
    <button type="button" class="tq-done">✓ Pronto</button></div>`;
}
/* ---------- Saída do modo digitando (body.tq-typing) ----------
   Há aparelho em que fechar o teclado pelo "voltar" não avisa a
   página (sem resize, sem blur). Então a saída tem camadas: timer,
   toque fora, rolagem e o botão "✓ Pronto". Toda saída tira o foco. */
let tqKb = null; /* sessão: {since, base, min, timer} */
/* Regra de ouro: compacto só com o campo focado. Depois de sair, o
   mesmo campo só volta a compactar com um NOVO toque nele (_tqSaiu). */
let tqAlignUntil = 0; /* rolagem de alinhamento em curso */
function tqExitTyping(){
  const campo = document.getElementById("guess");
  if(campo && (tqKb || document.body.classList.contains("tq-typing")))
    campo._tqSaiu = true;
  if(tqKb){ clearInterval(tqKb.timer); tqKb = null; }
  document.body.classList.remove("tq-typing");
  document.documentElement.style.removeProperty("--tq-vvh");
  const el = document.getElementById("guess");
  if(el && document.activeElement === el) el.blur();
}
/* Teclado fechando: foi VISTO aberto nesta sessão e a altura já
   recuperou boa parte dele. Sai no primeiro aviso, sem esperar a
   altura voltar toda; a barra de endereços (≤100px) não chega lá. */
function tqKbClosed(){
  const vv = window.visualViewport;
  if(!tqKb || !vv) return false;
  tqKb.min = Math.min(tqKb.min, vv.height);
  const teclado = tqKb.base - tqKb.min;
  return teclado > 120 &&
    vv.height - tqKb.min > Math.max(100, teclado * 0.4);
}
function tqEnterTyping(base){
  const campo = document.getElementById("guess");
  if(!campo || campo._tqSaiu || document.activeElement !== campo) return;
  document.body.classList.add("tq-typing");
  if(tqKb) return;
  const vv = window.visualViewport;
  const h = vv ? vv.height : window.innerHeight;
  tqKb = {since: Date.now(), base: base || h, min: h};
  tqKb.timer = setInterval(()=>{
    const el = document.getElementById("guess");
    if(!el || !document.body.classList.contains("tq-typing"))
      return tqExitTyping();
    const a = document.activeElement;
    const semFoco = a !== el && !(a && a.id === "guess-btn");
    if(semFoco || tqKbClosed())
      tqExitTyping();
  }, 150);
}
/* Toque fora do campo/Chutar, ou arrastar a tela: sai sempre. O toque
   só age ao soltar, pra o alvo não fugir de baixo do dedo. */
(function(){
  if(typeof document.addEventListener !== "function") return;
  const typing = ()=> !!document.body &&
    document.body.classList.contains("tq-typing");
  let armed = null, startX = 0, startY = 0;
  document.addEventListener("pointerdown", e=>{
    const t = e.target;
    const dentro = t && t.closest &&
      t.closest('#guess, #guess-btn, label[for="guess"], .tq-done');
    armed = typing() && !dentro ? document.getElementById("guess") : null;
  }, true);
  const solta = ()=>{
    const el = armed; armed = null;
    if(el) setTimeout(()=>{
      if(document.getElementById("guess") === el) tqExitTyping();
    }, 50);
  };
  document.addEventListener("pointerup", solta, true);
  document.addEventListener("pointercancel", solta, true);
  document.addEventListener("touchstart", e=>{
    startX = e.touches[0].clientX; startY = e.touches[0].clientY;
  }, {passive:true, capture:true});
  document.addEventListener("touchmove", e=>{
    if(!typing()) return;
    if(Math.hypot(e.touches[0].clientX - startX,
                  e.touches[0].clientY - startY) > 24) tqExitTyping();
  }, {passive:true, capture:true});
  document.addEventListener("click", e=>{
    if(e.target.closest && e.target.closest(".tq-done")) tqExitTyping();
  });
})();
function bindGuess(onGuess, opts={}){
  const cur = typeof opts==="string" ? opts : (opts.cur || currency);
  const input = $("#guess");
  let sent = false;
  const go = ()=>{
    if(sent) return;
    const g = input.dataset.cents!==undefined ? Number(input.dataset.cents) : parseGuess(input.value);
    if(!g){
      const hint = $("#guess-hint");
      if(hint) hint.textContent = input.value
        ? "O chute precisa ser maior que zero."
        : "Digita um valor pra chutar. Ex.: 60 é sessenta.";
      input.setAttribute("aria-invalid","true");
      try{ input.focus({preventScroll:true}); }catch(e){ input.focus(); }
      return;
    }
    sent = true;
    tqExitTyping();
    const btn = $("#guess-btn"); if(btn) btn.disabled = true;
    input.disabled = true;
    if(opts && opts.priceCents && window.TQ_recordGuess)
      TQ_recordGuess(g, opts.priceCents, opts.context || mode);
    if(window.TQ_som) TQ_som.chute();
    /* Botão vira barra de progresso antes da revelação. */
    if(btn && opts.priceCents && !matchMedia("(prefers-reduced-motion: reduce)").matches){
      btn.classList.add("tq-busy");
      setTimeout(()=>{ if(input.isConnected) onGuess(g); }, 420);
    } else onGuess(g);
  };
  $("#guess-btn").onclick = go;
  /* Modo digitando no mobile: ao focar o chute (teclado abre), o CSS
     compacta a rodada (body.tq-typing) pra produto+infos+campo+botão
     caberem acima do teclado, sem rolar. Sai no blur com atraso (pra
     o toque no Chutar não perder o alvo) e ao enviar. */
  let typingTimer = null;
  /* Altura real acima do teclado: no iOS o dvh/svh NÃO encolhe com o
     teclado (só o visualViewport), então o CSS usa --tq-vvh como teto
     do card digitando. Sem visualViewport, cai no svh do CSS. */
  const syncVvVar = ()=>{
    const vv = window.visualViewport;
    if(vv) document.documentElement.style.setProperty(
      "--tq-vvh", Math.round(vv.height) + "px");
  };
  const clearTyping = ()=>{
    if(document.activeElement !== document.getElementById("guess"))
      tqExitTyping();
  };
  const alignGuessCard = ()=>{
    if(!window.matchMedia("(max-width:1023px)").matches) return;
    const card = input.closest(".card"); if(!card) return;
    requestAnimationFrame(()=>{
      syncVvVar();
      const vv = window.visualViewport;
      /* offsetTop: onde a área visível começa dentro do layout
         viewport (iOS rola o layout ao abrir o teclado). */
      const delta = card.getBoundingClientRect().top
        - (vv ? vv.offsetTop : 0) - 6;
      tqAlignUntil = Date.now() + 500;
      if(Math.abs(delta) > 1) tqScrollToInstant(window.scrollY + delta);
    });
  };
  const setTyping = on=>{
    clearTimeout(typingTimer);
    if(on){ syncVvVar(); tqEnterTyping();
      if(document.body.classList.contains("tq-typing")) alignGuessCard(); }
    else typingTimer = setTimeout(clearTyping, 100);
  };
  /* Compacta quando o campo GANHA FOCO por toque. Nunca no
     pointerdown: o layout mudava antes do toque terminar, o campo
     saía de baixo do dedo, ficava sem foco e a tela piscava.
     Foco programático (ex.: "Próximo produto") só compacta se o
     teclado abrir de verdade (resize, abaixo). */
  let userTouchedGuess = false;
  input.addEventListener("pointerdown",
    ()=>{ userTouchedGuess = true; input._tqSaiu = false; });
  input.addEventListener("focus", ()=>{
    if(userTouchedGuess) setTyping(true);
  });
  /* toque num campo que já estava focado não gera "focus" */
  input.addEventListener("click", ()=>{
    userTouchedGuess = true; setTyping(true);
  });
  const guessBtn = $("#guess-btn");
  input.addEventListener("blur", e=>{
    /* Tab/teclado pro Chutar: não descompacta embaixo do foco. */
    if(e.relatedTarget && e.relatedTarget === guessBtn) return;
    userTouchedGuess = false;
    setTyping(false);
  });
  if(window.visualViewport && !window.__tqVvBound){
    window.__tqVvBound = true;
    let vvTimer = null, vvFullH = window.visualViewport.height,
        vvFullW = window.visualViewport.width;
    window.visualViewport.addEventListener("resize", ()=>{
      const vv = window.visualViewport;
      if(Math.abs(vv.width - vvFullW) > 40){ vvFullW = vv.width;
        vvFullH = vv.height; } /* girou a tela: nova referência */
      else if(vv.height > vvFullH) vvFullH = vv.height;
      const el = document.getElementById("guess");
      if(!el || document.activeElement !== el) return;
      /* Teclado fechado pelo "voltar" do Android: o campo segue com
         foco, então desfaz o modo digitando aqui. */
      if(tqKbClosed()){ clearTimeout(vvTimer); tqExitTyping(); return; }
      /* Teclado abriu sem toque no campo (focus programático):
         a área visível encolheu — compacta do mesmo jeito. */
      if(vv.height < vvFullH * 0.82 && Date.now() > tqAlignUntil)
        tqEnterTyping(vvFullH); /* recusa se já saiu deste campo */
      if(!document.body.classList.contains("tq-typing")) return;
      document.documentElement.style.setProperty(
        "--tq-vvh", Math.round(vv.height) + "px");
      clearTimeout(vvTimer);
      vvTimer = setTimeout(()=>{
        const cur = document.getElementById("guess");
        const card = cur && cur.closest(".card");
        if(card && document.activeElement === cur){
          const delta = card.getBoundingClientRect().top
            - vv.offsetTop - 6;
          if(Math.abs(delta) > 1){ tqAlignUntil = Date.now() + 500;
            tqScrollToInstant(window.scrollY + delta); }
        }
      }, 60);
    });
  }
  if(guessBtn) guessBtn.addEventListener("pointerdown", e=>e.preventDefault());
  const done = $(".tq-done");
  if(done) done.addEventListener("pointerdown", e=>e.preventDefault());
  input.addEventListener("input", e=>{
    input.removeAttribute("aria-invalid");
    const hint = $("#guess-hint"); if(hint) hint.textContent = "";
    const sep = MASK_SEP[cur] || MASK_SEP.BRL;
    let raw = String(input.value||"");
    /* "." digitado numa moeda de vírgula (ou o inverso) vira decimal. */
    if(e && e.data===sep.group) raw = raw.slice(0,-1) + sep.dec;
    else if(e && /paste|drop/i.test(e.inputType||""))
      raw = raw.trim().replace(new RegExp("\\"+sep.group+"(\\d{1,2})$"), sep.dec+"$1");
    const m = maskTyped(raw, cur);
    input.dataset.cents = String(m.cents);
    input.value = m.text;
    try{ input.setSelectionRange(input.value.length, input.value.length); }catch(e){}
  });
  input.addEventListener("keydown", e=>{ if(e.key==="Enter") go(); });
  /* preventScroll: o foco automático não pode puxar a tela e esconder
     a foto (o enquadramento é o card inteiro, não só o campo). */
  try{ input.focus({preventScroll:true}); }catch(e){ input.focus(); }
  if(typeof syncTabs === "function") syncTabs();
}
/* ---------- Âncora da rodada (Shi, 22/12) ----------
   Reclamação: clicou em começar e a página "ia lá pra baixo";
   chutou e a página "pulava lá pra cima" — tinha que descer de
   novo pra ver o resultado. Causas: (1) o scroll-behavior:smooth
   global fazia TODA rolagem programada (inclusive a do navegador
   ao focar o campo) virar um deslize visível; (2) trocar o
   innerHTML de #screen não preserva a posição visual do card —
   o topo compacta durante o chute e expande na revelação (hero
   e abas voltam), e o navegador devolvia a tela pra onde queria
   quando o teclado fechava.
   Regra agora: a rodada é ÂNCORA. Guardamos o topo visual do
   card atual (atualizado a cada rolagem); a cada troca de tela
   dentro de #screen, o card novo é recolocado no MESMO topo —
   na hora, sem animação — do começo da rodada à revelação e ao
   próximo produto. No celular/tablet o topo é limitado à faixa
   do enquadramento (0–76px): o card nunca começa lá embaixo
   nem fora da tela. */
function tqScrollToInstant(y){
  const de = document.documentElement, prev = de.style.scrollBehavior;
  de.style.scrollBehavior = "auto";
  window.scrollTo({top: Math.max(0, y), behavior:"instant"});
  de.style.scrollBehavior = prev;
}
let tqLiveCardTop = null, tqAnchorExpectedY = null;
function tqTrackCardTop(){
  const card = document.querySelector("#screen .card");
  if(card) tqLiveCardTop = card.getBoundingClientRect().top;
}
function tqApplyAnchor(){
  const card = document.querySelector("#screen .card");
  if(!card || tqLiveCardTop === null) return;
  let target = tqLiveCardTop;
  if(window.matchMedia("(max-width:1023px)").matches)
    target = Math.max(0, Math.min(target, 76));
  const delta = card.getBoundingClientRect().top - target;
  if(Math.abs(delta) > 1){
    tqScrollToInstant(window.scrollY + delta);
    tqAnchorExpectedY = window.scrollY;
  }
  tqTrackCardTop();
}
(function initScreenAnchor(){
  const scr = document.getElementById("screen");
  if(!scr || !window.MutationObserver) return;
  tqTrackCardTop();
  let raf = 0, scrollRaf = 0;
  new MutationObserver(()=>{
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tqApplyAnchor);
    /* Teclado fechando / layout assentando pode mover o card
       depois do frame: reconfere uma vez, mas só se ninguém
       rolou a tela na mão nesse meio-tempo. */
    setTimeout(()=>{
      if(tqAnchorExpectedY !== null &&
         Math.abs(window.scrollY - tqAnchorExpectedY) <= 2)
        tqApplyAnchor();
    }, 320);
  }).observe(scr, {childList:true});
  window.addEventListener("scroll", ()=>{
    if(scrollRaf) return;
    scrollRaf = requestAnimationFrame(()=>{
      scrollRaf = 0; tqTrackCardTop();
    });
  }, {passive:true});
  window.addEventListener("resize", tqTrackCardTop);
})();

/* Toast discreto Lima 4: confirma copiar/compartilhar/conexão sem o
   alerta do navegador travando a tela. Não rouba foco; pausa com
   mouse/foco em cima; um de cada vez. */
let tqToastTimer = null;
function tqToast(msg){
  const old = document.querySelector(".tq-toast");
  if(old) old.remove();
  if(tqToastTimer) clearTimeout(tqToastTimer);
  const t = document.createElement("div");
  t.className = "tq-toast"; t.setAttribute("role","status");
  t.innerHTML = `<span></span><button type="button" class="tq-toast-close" aria-label="Fechar aviso">✕</button>`;
  t.querySelector("span").textContent = msg;
  const dismiss = ()=>{
    if(tqToastTimer) clearTimeout(tqToastTimer);
    const hadFocus = t.contains(document.activeElement);
    t.remove();
    if(hadFocus){
      const b = document.querySelector(".streak-close") ||
        (window.TQ_profileIsOpen && TQ_profileIsOpen()
          ? $("#profile-close") : $("#profile-btn"));
      if(b) b.focus();
    }
  };
  t.querySelector(".tq-toast-close").onclick = dismiss;
  const arm = ()=>{ if(tqToastTimer) clearTimeout(tqToastTimer);
    tqToastTimer = setTimeout(dismiss, 5000); };
  t.addEventListener("mouseenter", ()=>{ if(tqToastTimer) clearTimeout(tqToastTimer); });
  t.addEventListener("mouseleave", arm);
  t.addEventListener("focusin", ()=>{ if(tqToastTimer) clearTimeout(tqToastTimer); });
  t.addEventListener("focusout", arm);
  document.body.appendChild(t);
  arm();
}
window.TQ_toast = tqToast;

async function shareText(lines){
  const txt = lines.join("\n") + "\n" + siteUrl();
  if(navigator.share){
    try{ await navigator.share({text:txt}); return; }
    catch(e){ if(e && e.name==="AbortError") return; }
  }
  if(navigator.clipboard && navigator.clipboard.writeText){
    try{ await navigator.clipboard.writeText(txt); tqToast("Resultado copiado! Cola onde quiser."); return; }
    catch(e){/* cai pro prompt */}
  }
  prompt("Copie seu resultado:", txt);
}
async function copyText(txt, msg){
  if(navigator.clipboard && navigator.clipboard.writeText){
    try{ await navigator.clipboard.writeText(txt); if(msg) tqToast(msg); return true; }
    catch(e){/* cai pro prompt */}
  }
  prompt("Copie:", txt); return false;
}

/* ---------- Supabase (opcional) ---------- */
const sbOn = () => !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
async function sb(path, opts={}){
  const r = await fetchTimeout(CFG.SUPABASE_URL + "/rest/v1/" + path, {
    ...opts,
    headers:{ apikey:CFG.SUPABASE_ANON_KEY, Authorization:"Bearer "+CFG.SUPABASE_ANON_KEY,
      "Content-Type":"application/json", Prefer:"return=representation", ...(opts.headers||{}) }
  });
  if(!r.ok) throw new Error("Supabase "+r.status);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
/* Um jogador, uma linha: no ranking do dia (por moeda) cada nome
   aparece UMA vez com a sua pontuação. Linhas repetidas com o mesmo
   nome+pontos são a mesma pessoa gravada mais de uma vez (envio
   duplicado de visitante) — colapsa mantendo a primeira (a lista já
   vem ordenada por pontos). Função pura, sem depender de globais. */
function dedupeRankingRows(rows){
  const seen = new Set();
  return (Array.isArray(rows)?rows:[]).filter(r=>{
    if(!r) return false;
    const key = String(r.name ?? "") + "|" + Math.floor(Number(r.score));
    if(seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
function withTimeout(promise, ms=8000){
  let t;
  return Promise.race([promise, new Promise((_,no)=>{ t=setTimeout(()=>no(new Error("tempo esgotado")),ms); })])
    .finally(()=>clearTimeout(t));
}
let dailySubmitBusy = false;
async function submitDailyToRanking(score, dayKey=todayStr()){
  /* Idempotente: terminar a rodada grava UMA vez por dia/moeda.
     A marca vai pro aparelho ANTES do envio (clique repetido em
     "Ver resultado", recarregar na tela de resultado ou reentrar no
     fluxo não insere outra linha); se o envio falhar, a marca sai
     pra uma próxima tentativa poder gravar. */
  if(dailySubmitBusy) return;
  const sentKey = "daily_sent_"+currency+"_"+dayKey;
  if(store.get(sentKey,0)) { pushLocalRankingOnce(score, dayKey); return; }
  dailySubmitBusy = true;
  store.set(sentKey, score);
  try{
    const p = player();
    if(window.TQ_AUTH && TQ_AUTH.loggedIn){
      // Logado: pontuação fica na conta do Google (uma linha por dia/moeda).
      await withTimeout(TQ_AUTH.saveDaily(score, currency, dayKey));
    } else if(sbOn()){
      await sb("daily_results",{method:"POST",body:JSON.stringify({
        player_name:p.name||"Jogador anônimo", currency, play_date:dayKey, score })});
    }
  }catch(e){
    store.set(sentKey, 0); /* ranking é bônus; jogo não quebra */
  }finally{
    dailySubmitBusy = false;
  }
  pushLocalRankingOnce(score, dayKey);
}
function pushLocalRankingOnce(score, dayKey){
  const p = player();
  const local = store.get("ranking_"+currency,[]);
  if(!Array.isArray(local)) return;
  const mine = {name:p.name||"Você", score, date:dayKey};
  const kept = local.filter(r=>!(r && r.date===dayKey &&
    String(r.name||"")===mine.name && Math.floor(Number(r.score))===score));
  kept.push(mine);
  store.set("ranking_"+currency, kept.filter(r=>r&&isFinite(Number(r.score)))
    .sort((a,b)=>b.score-a.score).slice(0,50));
}
let rankingGeral = false;
let rankingSeq = 0;
let rankingShownGeral = null; // aba que está desenhada agora
async function renderRanking(){
  const seq = ++rankingSeq;
  const cur = currency, day = todayStr(), geral = rankingGeral;
  const el = $("#ranking");
  const hojeBtn = $("#rank-hoje"), geralBtn = $("#rank-geral");
  if(hojeBtn){ hojeBtn.classList.toggle("active", !rankingGeral); hojeBtn.setAttribute("aria-pressed", String(!rankingGeral)); }
  if(geralBtn){ geralBtn.classList.toggle("active", rankingGeral); geralBtn.setAttribute("aria-pressed", String(rankingGeral)); }
  if(el){
    el.setAttribute("aria-busy","true");
    // Trocou de aba: as linhas velhas não podem fingir ser a outra aba
    // enquanto busca. Atualização da mesma aba mantém a tabela.
    if(rankingShownGeral !== geral)
      el.innerHTML = '<p class="muted small" role="status">Carregando ranking…</p>';
  }
  let rows = null;
  // Títulos vêm do ranking geral: busca junto, não depois (a tabela
  // esperava duas idas ao servidor em fila).
  const geralPromise = (!geral && window.TQ_MODOS &&
      window.TQ_AUTH && TQ_AUTH.fetchRanking)
    ? withTimeout(TQ_AUTH.fetchRanking(cur, day, true)).catch(()=>null) : null;
  // Ranking por conta: nome lido do profiles (renomeou, mudou aqui).
  if(window.TQ_AUTH && TQ_AUTH.fetchRanking){
    try{ rows = await withTimeout(TQ_AUTH.fetchRanking(cur, day, geral)); }catch(e){}
  }
  let rankingError = false;
  if(!rows && sbOn() && !geral){
    try{
      const data = await sb(`daily_results?currency=eq.${cur}&play_date=eq.${day}&order=score.desc&limit=20&select=player_name,score`);
      rows = (data||[]).map(r=>({name:r.player_name, score:r.score}));
    }catch(e){ rankingError = true; }
  } else if(!rows && sbOn()) rankingError = true;
  if(seq!==rankingSeq) return; // troca de moeda/aba no meio: descarta
  rankingShownGeral = geral;
  if(el) el.removeAttribute("aria-busy");
  rows = dedupeRankingRows((Array.isArray(rows)?rows:[])
    .filter(r=>r && isFinite(Number(r.score)))
    .map(r=>({name:cleanName(r.name)||"Jogador", score:Math.max(0,Math.floor(Number(r.score))),
              avatar:safeUrl(r.avatar), icon:r.icon, me:!!r.me})));
  if(!rows.length){
    if(geral){
      el.innerHTML = '<p class="muted small">' + (rankingError
        ? "Não consegui carregar o ranking geral agora. Tenta de novo em instantes."
        : "Ranking geral é de quem entra com o Google — sua pontuação soma dia após dia na sua conta.") + '</p>';
      return;
    }
    const local = store.get("ranking_"+cur,[]);
    rows = dedupeRankingRows((Array.isArray(local)?local:[])
      .filter(r=>r && r.date===day && isFinite(Number(r.score)))
      .map(r=>({name:cleanName(r.name)||"Você", score:Math.floor(Number(r.score))})))
      .slice(0,20);
  }
  if(!rows.length){
    el.innerHTML = '<p class="muted small">' + (rankingError
      ? (navigator.onLine===false
          ? "Ranking indisponível offline — o jogo continua normal."
          : "Ranking indisponível agora — o jogo continua normal.")
      : "Ninguém no ranking de hoje ainda. Seja o primeiro!") + '</p>';
    return;
  }
  const localFallbackNote = rankingError && !geral
    ? '<p class="muted small" style="margin-top:8px">Sem contato com o servidor: mostrando seu resultado salvo neste aparelho.</p>'
    : "";
  const medal = i => ["🥇","🥈","🥉"][i] || (i+1);
  if(window.TQ_MODOS && (geral || geralPromise)){
    try{
      const geralRows = geral ? rows : await geralPromise;
      const byName = {};
      (geralRows||[]).forEach(r=>{ byName[cleanName(r.name)] = r.score; });
      rows.forEach(r=>{ const pts = geral ? r.score : byName[r.name];
        if(pts!=null) r.title = TQ_MODOS.levelFor(pts).title; });
    }catch(e){}
  }
  if(seq!==rankingSeq) return;
  el.innerHTML = `<table class="rank"><caption class="sr-only">Ranking ${geral?"geral":"de hoje"}</caption><tr><th scope="col">#</th><th scope="col">Jogador</th><th scope="col">Pontos</th></tr>` +
    rows.map((r,i)=>`<tr class="${r.me?"me":""}"><td>${i<3?`<span role="img" aria-label="${i+1}º lugar">${medal(i)}</span>`:medal(i)}</td><td>${window.TQ_avatarHtml?TQ_avatarHtml({name:r.name,avatarUrl:r.avatar,icon:r.me&&window.TQ_currentAvatarIcon?TQ_currentAvatarIcon():r.icon,size:26}):""}${esc(r.name)}${r.title?` <span class="rank-title">${esc(r.title)}</span>`:""}${r.me?' <span class="you">você</span>':""}</td><td>${r.score.toLocaleString("pt-BR")}</td></tr>`).join("") + "</table>" +
    localFallbackNote +
    (window.TQ_AUTH && TQ_AUTH.loggedIn ? "" : '<p class="muted small" style="margin-top:8px">Entre com o Google para sua pontuação ficar salva na sua conta.</p>');
}

/* ---------- Rodada diária ---------- */
function renderDaily(){
  const dayKey = todayStr();
  const key = "daily_"+currency+"_"+dayKey;
  let saved = store.get(key,null);
  if(saved && (!Array.isArray(saved.guesses) ||
      saved.guesses.some(g=>!isFinite(Number(g)) || Number(g)<=0) ||
      saved.guesses.length>5)) saved = null;
  if(saved) saved = {done:!!saved.done, guesses:saved.guesses.map(Number),
    score:isFinite(Number(saved.score)) ? Math.floor(Number(saved.score)) : 0};
  const products = dailyProducts();
  if(saved && saved.done){
    const guest = !(window.TQ_AUTH && TQ_AUTH.loggedIn);
    $("#screen").innerHTML = `<div class="card daily-done"><h2 style="margin-top:0">Rodada de hoje feita ✅</h2>
      <p class="muted">Você fez <strong style="color:var(--lime)">${saved.score.toLocaleString("pt-BR")} pts</strong> de 5.000.</p>
      <div class="next-countdown"><span aria-hidden="true">⏳</span><span class="cd-time" id="next-countdown-time" role="timer" aria-label="Tempo até a próxima rodada">--:--:--</span><span class="cd-label">pra próxima rodada do dia<br>volta amanhã e mantém o foguinho 🔥</span></div>
      <div class="next-steps">
      <a class="btn whats-share" id="share-whats" target="_blank" rel="noopener" href="${esc(safeWhats(saved, products))}">Desafiar no WhatsApp (sem spoiler)</a>
      <button class="btn secondary" id="share-daily">Compartilhar resultado</button>
      <button class="btn secondary" id="go-duel">Desafiar um amigo no duelo ⚔️</button>
      <button class="btn secondary" id="go-free">Jogar modo livre</button></div>
      ${guest?`<div class="login-save"><strong>Salva seu foguinho 🔥</strong>
        <p class="small">Entra com o Google que já tá logado no seu aparelho — sem cadastro, sem senha nova. Seu foguinho, nick único e pontuação ficam salvos na conta.</p>
        <button class="btn" id="daily-login"><span aria-hidden="true">G</span> Entrar com Google</button></div>`:""}
      </div>`;
    const shareDaily = async (btn, downloadOnly)=>{
      if(btn.disabled) return;
      const label = btn.textContent;
      btn.disabled = true; btn.setAttribute("aria-busy","true");
      btn.textContent = "Preparando…";
      try{
        if(window.TQ_shareResult) await TQ_shareResult({modeLabel:"Rodada do dia", score:saved.score, max:5000,
          downloadOnly:!!downloadOnly,
          text:`Fiz ${saved.score.toLocaleString("pt-BR")} pontos no Tá Quanto? de hoje (${CUR[currency].symbol})`});
        else await shareText([`Fiz ${saved.score.toLocaleString("pt-BR")} pontos no Tá Quanto? de hoje (${CUR[currency].symbol})`]);
      }finally{ btn.disabled = false; btn.removeAttribute("aria-busy");
        if(document.contains(btn)) btn.textContent = label; }
    };
    $("#share-daily").onclick = e=>shareDaily(e.currentTarget, false);
    const dl = document.createElement("button");
    dl.className = "btn secondary"; dl.textContent = "Baixar imagem do resultado";
    dl.onclick = e=>shareDaily(e.currentTarget, true);
    $("#share-daily").after(dl);
    $("#go-free").onclick = ()=>setMode("free");
    $("#go-duel").onclick = ()=>setMode("duel");
    const loginBtn = $("#daily-login");
    if(loginBtn) loginBtn.onclick = ()=>{ if(window.TQ_AUTH) TQ_AUTH.signIn(); };
    if(window.TQ_AUTH && TQ_AUTH.refreshBar) TQ_AUTH.refreshBar();
    startDailyCountdown();
    initAds(); return;
  }
  let i = saved ? saved.guesses.length : 0;
  const guesses = saved ? saved.guesses : [];
  let finished = false;
  const step = ()=>{
    if(i>=products.length){
      /* Fechar a rodada é uma vez só: clique repetido em
         "Ver resultado" não soma pontos de novo nem reenvia. */
      if(finished) return;
      finished = true;
      const score = guesses.reduce((s,g,j)=>s+scoreFor(g,products[j].priceCents),0);
      store.set(key,{done:true,guesses,score});
      if(window.TQ_recordMatch) TQ_recordMatch("daily", key);
      const p = player();
      const yStr = (window.TQ_MODOS && TQ_MODOS.addDaysKey)
        ? TQ_MODOS.addDaysKey(dayKey,-1) : yesterdayStr();
      const alreadyToday = p.lastDaily===dayKey;
      p.streak = alreadyToday ? Math.max(1,p.streak||0)
        : (p.lastDaily===yStr ? (p.streak||0)+1 : 1);
      p.bestStreak = Math.max(p.bestStreak||0,p.streak);
      p.lastDaily = dayKey;
      p.playedDays = [...new Set([...(p.playedDays||[]), dayKey])].slice(-400);
      p.totalPoints = (p.totalPoints||0)+score;
      savePlayer(p);
      submitDailyToRanking(score, dayKey).then(renderRanking);
      renderDaily(); return;
    }
    const p = products[i];
    $("#screen").innerHTML = `<div class="card"><div class="muted small">Produto ${i+1} de 5 · rodada de hoje · ${difficultyCountsLabel(products)}</div>
      ${dotsHtml(5,i)}${productCard(p)}${guessFormHtml("Chutar")}</div>`;
    bindGuess(g=>{
      guesses.push(g); i++;
      store.set(key,{done:false,guesses});
      $("#screen").innerHTML = `<div class="card"><div class="muted small">Produto ${i} de 5</div>${dotsHtml(5,i)}
        <div class="cat">${esc(p.category)}</div><div class="pname">${esc(displayName(p.name))}</div>${revealHtml(p,g)}
        <button class="btn" id="next">${i>=5?"Ver resultado":"Próximo produto"}</button></div>`;
      $("#next").onclick = step; initAds();
    }, {priceCents:p.priceCents, context:"daily"});
  };
  step();
}

/* ---------- Modo livre + categorias + dificuldade ----------
   Seletor de dificuldade (persistido): Fácil = só facil,
   Normal = facil+medio (padrão, sem absurdo), Difícil = medio+dificil,
   Absurdos = só dificil. Categoria+dificuldade sem itens NÃO troca em
   silêncio: avisa na tela e oferece o fallback pra pessoa clicar. */
const FREE_DIFF_OPTIONS = [
  {key:"facil",    label:"Fácil",    desc:"só produtos fáceis"},
  {key:"normal",   label:"Normal",   desc:"fáceis e médios, sem absurdo"},
  {key:"dificil",  label:"Difícil",  desc:"médios e difíceis"},
  {key:"absurdos", label:"Absurdos", desc:"só os difíceis/absurdos"}
];
let freeCats = new Set(), freeSeen = [], freeScore = 0, freeCount = 0, freeCatsOpen = false;
let freeDifficulty = (()=>{ const core = tqCore();
  const saved = store.get("free_difficulty","normal");
  return core && core.normalizeFreeDifficulty
    ? core.normalizeFreeDifficulty(saved)
    : (FREE_DIFF_OPTIONS.some(o=>o.key===saved) ? saved : "normal"); })();
function freeDiffOption(){
  return FREE_DIFF_OPTIONS.find(o=>o.key===freeDifficulty) || FREE_DIFF_OPTIONS[1];
}
function freePoolNow(cats=freeCats, diff=freeDifficulty){
  const core = tqCore();
  if(core && core.freePool) return core.freePool(catalog, diff, [...cats]);
  const levels = {facil:["facil"],normal:["facil","medio"],
    dificil:["medio","dificil"],absurdos:["dificil"]}[diff] || ["facil","medio"];
  return catalog.filter(p=>levels.includes(difficultyOf(p)) &&
    (cats.size===0 || cats.has(p.category)));
}
function renderFreeSetup(message){
  const opt = freeDiffOption();
  // Contagens já dentro da dificuldade escolhida: o número no chip é o
  // que realmente pode cair, então categoria vazia aparece como (0).
  const inDiff = freePoolNow(new Set());
  const counts = {};
  catalog.forEach(p=>{ if(!(p.category in counts)) counts[p.category]=0; });
  inDiff.forEach(p=>counts[p.category]++);
  categories = Object.keys(counts).sort();
  const pool = freePoolNow();
  const empty = !pool.length;
  // Fallbacks honestos (só com clique): Normal nas mesmas categorias
  // e/ou essa dificuldade em todas as categorias.
  const canNormal = empty && freeDifficulty!=="normal" &&
    freePoolNow(freeCats,"normal").length>0;
  const canAllCats = empty && freeCats.size>0 && inDiff.length>0;
  const notice = typeof message==="string" && message
    ? `<p class="setup-warn" role="alert">${esc(message)}</p>` : "";
  $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">Modo livre</h2>
    <p class="muted">Escolhe a dificuldade e as variedades que você quer jogar — pode marcar várias categorias.</p>
    ${notice}
    <div class="f" id="free-diff-label">Dificuldade</div>
    <div class="chips" role="group" aria-labelledby="free-diff-label">${FREE_DIFF_OPTIONS.map(o=>
      `<button class="chip ${o.key===freeDifficulty?"on":""}" data-diff="${o.key}" aria-pressed="${o.key===freeDifficulty}">${o.label}</button>`).join("")}</div>
    <p class="muted small">${opt.label}: ${opt.desc}.</p>
    <details class="cats" ${freeCatsOpen?"open":""}><summary id="free-cat-label">Categorias <span>${freeCats.size===0?"todas":freeCats.size===1?"1 marcada":freeCats.size+" marcadas"}</span></summary>
    <div class="chips" role="group" aria-labelledby="free-cat-label"><button class="chip ${freeCats.size===0?"on":""}" data-cat="__all" aria-pressed="${freeCats.size===0}">Todas (${inDiff.length})</button>
    ${categories.filter(c=>counts[c]>0||freeCats.has(c)).map(c=>`<button class="chip ${freeCats.has(c)?"on":""}" data-cat="${esc(c)}" aria-pressed="${freeCats.has(c)}">${esc(c)} (${counts[c]})</button>`).join("")}</div></details>
    ${empty
      ? `<p class="setup-warn" role="alert">Nenhum produto ${esc(opt.desc)} ${freeCats.size?"nas categorias marcadas":"nesta moeda"} — nessa combinação não tem o que sortear. Troca a dificuldade ou as categorias, ou usa um atalho:</p>
         ${canNormal?`<button class="btn secondary" id="free-fallback-normal">Jogar no Normal${freeCats.size?" nessas categorias":""}</button>`:""}
         ${canAllCats?`<button class="btn secondary" id="free-fallback-all">Ver todas as categorias em ${opt.label}</button>`:""}`
      : `<p class="muted small">${pool.length} ${pool.length===1?"produto":"produtos"} nessa combinação.</p>`}
    <div class="free-go"><button class="btn" id="free-start" ${empty?"disabled":""}>Começar</button></div></div>`;
  const det = $("#screen .cats"); if(det) det.ontoggle = ()=>{ freeCatsOpen = det.open; };
  document.querySelectorAll("[data-diff]").forEach(ch=>ch.onclick=()=>{
    freeDifficulty = ch.dataset.diff;
    store.set("free_difficulty", freeDifficulty);
    renderFreeSetup();
  });
  document.querySelectorAll("[data-cat]").forEach(ch=>ch.onclick=()=>{
    const c = ch.dataset.cat;
    if(c==="__all") freeCats.clear();
    else freeCats.has(c) ? freeCats.delete(c) : freeCats.add(c);
    renderFreeSetup();
  });
  const fbNormal = $("#free-fallback-normal");
  if(fbNormal) fbNormal.onclick = ()=>{
    freeDifficulty = "normal"; store.set("free_difficulty", freeDifficulty);
    renderFreeSetup();
  };
  const fbAll = $("#free-fallback-all");
  if(fbAll) fbAll.onclick = ()=>{ freeCats.clear(); renderFreeSetup(); };
  $("#free-start").onclick = ()=>{ freeSeen=[]; freeScore=0; freeCount=0; renderFreeNext(); };
}
function renderFreeNext(){
  const pool = freePoolNow();
  if(!pool.length){
    renderFreeSetup("Essa combinação de categoria + dificuldade ficou sem produtos. Escolhe outra pra continuar — nada foi trocado por você.");
    return;
  }
  let fresh = pool.filter(p=>!freeSeen.includes(p.slug));
  if(!fresh.length){ freeSeen=[]; fresh=pool; }
  const p = fresh[Math.floor(Math.random()*fresh.length)];
  freeSeen.push(p.slug);
  $("#screen").innerHTML = `<div class="card"><div class="muted small">Modo livre · ${freeDiffOption().label} · ${freeCount} produtos · ${freeScore.toLocaleString("pt-BR")} pts</div>
    ${productCard(p, currency, {difficultyLabel: freeDifficulty==="absurdos" ? "Absurdo" : undefined})}${guessFormHtml("Chutar")}</div>`;
  bindGuess(g=>{
    const pts = scoreFor(g,p.priceCents); freeScore+=pts; freeCount++;
    const pl = player(); pl.freePoints=(pl.freePoints||0)+pts; pl.totalPoints=(pl.totalPoints||0)+pts; savePlayer(pl);
    $("#screen").innerHTML = `<div class="card"><div class="cat">${esc(p.category)}</div><div class="pname">${esc(displayName(p.name))}</div>
      ${revealHtml(p,g)}<button class="btn" id="next">Próximo produto</button>
      <button class="btn secondary" id="change-cats">Trocar categorias/dificuldade</button></div>`;
    $("#next").onclick = renderFreeNext;
    $("#change-cats").onclick = ()=>renderFreeSetup();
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
function duelCode(){
  const a="ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s="";
  const buf = new Uint32Array(6);
  if(window.crypto && crypto.getRandomValues) crypto.getRandomValues(buf);
  else for(let i=0;i<6;i++) buf[i]=Math.floor(Math.random()*4294967296);
  for(let i=0;i<6;i++) s+=a[buf[i]%a.length];
  return s;
}
let duelCats = new Set(), duelSize = 5;
let duelPollTimer = null;
let duelPollGen = 0;
function stopDuelPoll(){
  duelPollGen++;
  if(duelPollTimer){ clearInterval(duelPollTimer); duelPollTimer = null; }
}
/* Trocar a moeda no meio de duelo/relâmpago destruía a partida (catálogo
   e máscara trocavam embaixo). Trava o seletor até sair da partida. */
function setCurrencyLocked(locked){
  const sel = $("#currency"); if(!sel) return;
  sel.disabled = !!locked;
  sel.title = locked ? "Termine ou saia da partida para trocar a moeda" : "";
}
window.TQ_setCurrencyLocked = setCurrencyLocked;
function duelLink(code){ return `${location.origin}${location.pathname}?duelo=${encodeURIComponent(code)}`; }
function duelRoleKey(code){ return "duel_role_"+code; }
function rememberDuelRole(code, role, name){ store.set(duelRoleKey(code), {role, name}); }
function myDuelRole(code){ return store.get(duelRoleKey(code), null); }

async function fetchDuelRow(code){
  const rows = await sb(`duels?code=eq.${encodeURIComponent(code)}&select=*`);
  return rows && rows[0] ? rows[0] : null;
}
function rowToDuel(r){
  const clean = sanitizeDuel({ currency:r.currency, creator:r.creator_name,
    creatorIcon:r.creator_icon, guestIcon:r.guest_icon,
    slugs:r.product_slugs, creatorGuesses:r.creator_guesses,
    guest:r.guest_name, guestGuesses:r.guest_guesses, status:r.status }, r.code);
  if(clean) delete clean._fromLink;
  return clean;
}
/* Grava no banco tolerando banco ainda sem a coluna status (migração
   supabase/schema-duelo-fix.sql): se o PostgREST recusar por coluna
   desconhecida, repete sem os campos novos e o fluxo segue pelo
   guest_name (entrada detectada do mesmo jeito, só sem o sinal de início). */
async function duelWrite(path, method, body){
  try{ return await sb(path, {method, body:JSON.stringify(body)}); }
  catch(e){
    const slim = {...body}; delete slim.status; delete slim.started_at; delete slim.guest_joined_at;
    delete slim.creator_icon; delete slim.guest_icon;
    if(Object.keys(slim).length === Object.keys(body).length) throw e;
    return sb(path, {method, body:JSON.stringify(slim)});
  }
}

function renderDuelSetup(){
  creatingDuel = false;
  stopDuelPoll(); setCurrencyLocked(false);
  // Contagens só de facil+medio: é o que pode cair no duelo (sem absurdo).
  const counts = {};
  catalog.forEach(p=>{ if(!(p.category in counts)) counts[p.category]=0;
    if(difficultyOf(p)!=="dificil") counts[p.category]++; });
  categories = Object.keys(counts).sort();
  $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">Duelo com amigo ⚔️</h2>
    <p class="muted">Você cria o duelo e recebe um <strong style="color:#fff">código</strong>. Manda o código (ou o link) pro seu amigo: <strong style="color:#fff">o jogo só começa quando ele entrar</strong>. Vocês jogam os mesmos produtos — quem chegar mais perto ganha a rodada e no final sai o campeão.</p>
    <label class="f" for="duel-my-name">Seu nome no duelo</label>
    <input type="text" id="duel-my-name" maxlength="24" placeholder="Ex.: ChuteCerto" style="font-size:20px" value="${esc(player().name||"")}">
    <p class="muted small">Esse nome aparece pra quem jogar o duelo com você. Evite seu nome completo.</p>
    <div class="f" id="duel-cat-label">Categorias do duelo</div>
    <p class="muted small">Só produtos fáceis e médios no duelo — absurdo fica pro modo livre. O número é quantos podem cair.</p>
    <div class="chips" role="group" aria-labelledby="duel-cat-label"><button class="chip ${duelCats.size===0?"on":""}" data-cat="__all" aria-pressed="${duelCats.size===0}">Todas</button>
    ${categories.filter(c=>counts[c]>0||duelCats.has(c)).map(c=>`<button class="chip ${duelCats.has(c)?"on":""}" data-cat="${esc(c)}" aria-pressed="${duelCats.has(c)}">${esc(c)} (${counts[c]})</button>`).join("")}</div>
    <div class="f" id="duel-size-label">Quantos produtos?</div>
    <div class="chips" role="group" aria-labelledby="duel-size-label">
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
    const code = $("#duel-join-code").value.replace(/[\s-]/g,"").trim().toUpperCase();
    const err = $("#duel-join-error");
    if(!code){ err.textContent = "Digita o código que te mandaram."; $("#duel-join-code").focus(); return; }
    if(!/^[A-Z0-9]{4,12}$/.test(code)){
      err.textContent = "Esse código não parece válido — são letras e números, sem espaço. Confere e tenta de novo.";
      $("#duel-join-code").focus(); return;
    }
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
  // Duelo só facil+medio, respeitando as categorias escolhidas.
  const core = tqCore();
  const pool = core && core.commonPool
    ? core.commonPool(catalog, [...duelCats])
    : catalog.filter(p=>difficultyOf(p)!=="dificil" &&
        (duelCats.size===0 || duelCats.has(p.category)));
  if(core && core.pickRandomProducts)
    return core.pickRandomProducts(pool, duelSize);
  return [...pool].sort(()=>Math.random()-0.5)
    .slice(0, Math.min(duelSize, pool.length));
}
let creatingDuel = false;
async function createDuel(){
  if(creatingDuel) return;
  creatingDuel = true;
  const products = pickDuelProducts();
  if(products.length<duelSize){ creatingDuel = false;
    const err0 = $("#duel-create-error");
    if(err0) err0.textContent = !products.length
      ? "Nenhum produto fácil/médio nessas categorias (duelo não tem absurdo). Marca outra categoria e tenta de novo."
      : `Só há ${products.length} produtos fáceis/médios nessas categorias, mas o duelo pede ${duelSize}. Marca mais categorias${duelSize===10?" ou escolhe 5 produtos":""} e tenta de novo.`;
    return; }
  const nameInput = $("#duel-my-name");
  const me = cleanName(nameInput && nameInput.value) || player().name || "Desafiante";
  const duel = { code:duelCode(), currency, creator:me,
    creatorIcon:window.TQ_currentAvatarIcon ? TQ_currentAvatarIcon() : null,
    guestIcon:null, slugs:products.map(p=>p.slug),
    creatorGuesses:[], guest:null, guestGuesses:null, status:"waiting" };
  const btn = $("#duel-create"), err = $("#duel-create-error");
  if(btn) btn.disabled = true;
  if(sbOn()){
    btn.textContent = "Criando sala…";
    try{
      await duelWrite("duels","POST",{ code:duel.code, currency:duel.currency, creator_name:duel.creator,
        creator_icon:duel.creatorIcon,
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
    history.pushState({duelo:duel.code},"",location.pathname+"?duelo="+duel.code);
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
  // Adversário entrou e a sala redesenha: quem estava num botão
  // (copiar/voltar) não perde o foco pro body.
  const focusId = document.activeElement && document.activeElement.id;
  stopDuelPoll(); setCurrencyLocked(true);
  if(!duel._waitSince) duel._waitSince = Date.now();
  const link = duel._fromLink || !sbOn()
    ? `${duelLink(duel.code)}&d=${b64e({...duel, _fromLink:undefined, _waitSince:undefined})}`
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
      <div class="duel-player in">${window.TQ_avatarHtml?TQ_avatarHtml({name:duel.creator,icon:role==="creator"&&window.TQ_currentAvatarIcon?TQ_currentAvatarIcon():duel.creatorIcon,size:34}):"<span>✅</span>"} ${esc(duel.creator)}${role==="creator"?' <span class="muted small">(você)</span>':""}</div>
      <div class="duel-player ${duel.guest?"in":"waiting"}">${duel.guest?(window.TQ_avatarHtml?TQ_avatarHtml({name:duel.guest,icon:role==="guest"&&window.TQ_currentAvatarIcon?TQ_currentAvatarIcon():duel.guestIcon,size:34}):"<span>✅</span>")+" "+esc(duel.guest)+(role==="guest"?' <span class="muted small">(você)</span>':""):"<span>⏳</span> aguardando adversário…"}</div>
    </div>
    <p class="duel-status" id="duel-status" role="status" aria-live="polite">${bothIn
      ? `🎉 ${esc(role==="creator"?duel.guest:duel.creator)} entrou! ${started?"O duelo já começou — bora!":"Quando quiser, toca em Começar."}`
      : "⏳ Aguardando seu adversário entrar… o jogo só começa com os dois na sala."}</p>
    <p class="muted small" id="duel-net" role="status" style="text-align:center"></p>
    <button class="btn" id="duel-start" ${bothIn?"":"disabled"}>${bothIn?"Começar duelo":"Aguardando adversário…"}</button>
    <button class="btn secondary" id="duel-leave">Voltar</button></div>`;
  initAds();
  if(focusId && ["duel-copy-code","duel-copy-link","duel-whats","duel-leave"].includes(focusId)){
    const again = document.getElementById(focusId);
    if(again) again.focus({preventScroll:true});
  }
  const copy = (txt,msg)=>copyText(txt,msg);
  $("#duel-copy-code").onclick = ()=>copy(duel.code, "Código copiado!");
  $("#duel-copy-link").onclick = ()=>copy(link, "Link copiado! Manda pro seu amigo.");
  $("#duel-leave").onclick = ()=>{ stopDuelPoll(); history.replaceState(null,"",location.pathname); setMode("duel"); };
  $("#duel-start").onclick = async (e)=>{
    if(!duel.creator || !duel.guest || e.currentTarget.disabled) return;
    e.currentTarget.disabled = true;
    stopDuelPoll();
    if(sbOn() && !duel._fromLink){
      duel.status = "playing";
      try{ await duelWrite(`duels?code=eq.${encodeURIComponent(duel.code)}`,"PATCH",{status:"playing", started_at:new Date().toISOString()}); }catch(e){}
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
  const gen = duelPollGen;
  let polling = false, slowWarned = false;
  duelPollTimer = setInterval(async ()=>{
    if(polling || gen!==duelPollGen) return;
    polling = true;
    let row;
    try{ row = await fetchDuelRow(duel.code); }
    catch(e){
      polling=false;
      // Polling falhando em silêncio parecia "adversário não veio":
      // avisa que é a conexão (só troca o texto quando muda).
      const net = $("#duel-net");
      const msg = navigator.onLine===false
        ? "Você está offline — a sala atualiza quando a conexão voltar."
        : "Sem contato com o servidor agora — tentando de novo…";
      if(net && net.textContent !== msg) net.textContent = msg;
      return;
    }
    polling = false;
    const netOk = $("#duel-net");
    if(netOk && netOk.textContent) netOk.textContent = "";
    if(gen!==duelPollGen || !row) return;
    if(!slowWarned && Date.now()-duel._waitSince > 180000){
      slowWarned = true;
      const st = $("#duel-status");
      if(st && !(duel.creator && duel.guest))
        st.textContent = "Tá demorando — seu adversário pode ter saído. Você pode continuar esperando aqui, mandar o código de novo ou voltar e criar outro duelo.";
      else if(st)
        st.textContent = "Tá demorando — o outro jogador pode ter saído. Você pode tocar em Começar mesmo assim ou voltar.";
    }
    const fresh = rowToDuel(row);
    if(!fresh) return;
    const guestArrived = !duel.guest && fresh.guest;
    const otherStarted = duel.status!=="playing" && fresh.status==="playing";
    duel.guest = fresh.guest; duel.guestIcon = fresh.guestIcon;
    duel.creatorIcon = fresh.creatorIcon || duel.creatorIcon; duel.status = fresh.status;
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
  stopDuelPoll(); setCurrencyLocked(true);
  const progKey = "duel_progress_"+duel.code+"_"+role;
  const savedProg = store.get(progKey, null);
  const guesses = (Array.isArray(savedProg) &&
      savedProg.length<products.length &&
      savedProg.every(g=>isFinite(Number(g)) && Number(g)>0))
    ? savedProg.map(Number) : [];
  let i = guesses.length;
  const step = ()=>{
    if(i>=products.length){ finishDuel(duel, role, products, guesses); return; }
    const p = products[i];
    $("#screen").innerHTML = `<div class="card"><div class="muted small">Duelo ${esc(duel.code)} · ${esc(duel.creator)} × ${esc(duel.guest||"…")} · produto ${i+1} de ${products.length}</div>
      ${dotsHtml(products.length,i)}${productCard(p, duel.currency)}${guessFormHtml("Chutar", duel.currency)}</div>`;
    bindGuess(g=>{
      guesses.push(g); i++;
      store.set(progKey, guesses);
      $("#screen").innerHTML = `<div class="card"><div class="cat">${esc(p.category)}</div><div class="pname">${esc(displayName(p.name))}</div>
        ${revealHtml(p,g,duel.currency)}<button class="btn" id="next">${i>=products.length?"Fechar duelo":"Próximo"}</button></div>`;
      $("#next").onclick = step;
    }, {cur:duel.currency, priceCents:p.priceCents, context:"duel"});
  };
  step();
}
async function finishDuel(duel, role, products, guesses){
  stopDuelPoll(); setCurrencyLocked(true);
  store.set("duel_progress_"+duel.code+"_"+role, null);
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
    try{ await duelWrite(`duels?code=eq.${encodeURIComponent(duel.code)}`,"PATCH",body); }catch(e){}
    // Confere se o adversário já terminou; senão espera na tela de placar.
    try{
      const row = await fetchDuelRow(duel.code);
      if(row){ const fresh = rowToDuel(row);
        if(fresh){
        duel.creatorGuesses = fresh.creatorGuesses.length?fresh.creatorGuesses:duel.creatorGuesses;
        duel.guestGuesses = fresh.guestGuesses; duel.guest = fresh.guest||duel.guest; } }
    }catch(e){}
    if(duel.creatorGuesses.length===products.length && duel.guestGuesses && duel.guestGuesses.length===products.length){
      try{ await duelWrite(`duels?code=eq.${encodeURIComponent(duel.code)}`,"PATCH",{status:"done"}); }catch(e){}
      renderDuelResult(duel, products); return;
    }
    const otherName = role==="creator" ? (duel.guest||"seu adversário") : duel.creator;
    $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">Você terminou! ⚔️</h2>
      <p class="muted">Você fez <strong style="color:var(--lime)">${myScore.toLocaleString("pt-BR")} pts</strong> nos ${products.length} produtos.</p>
      <div class="codebox">${esc(duel.code)}</div>
      <p class="duel-status" role="status" aria-live="polite">⏳ Aguardando ${esc(otherName)} terminar de jogar… o placar aparece aqui sozinho.</p>
      <button class="btn secondary" id="duel-leave">Voltar</button></div>`;
    initAds();
    $("#duel-leave").onclick = ()=>{ stopDuelPoll(); history.replaceState(null,"",location.pathname); setMode("duel"); };
    const gen = duelPollGen, waitSince = Date.now();
    let polling = false, slowWarned = false;
    duelPollTimer = setInterval(async ()=>{
      if(polling || gen!==duelPollGen) return;
      polling = true;
      let row; try{ row = await fetchDuelRow(duel.code); }catch(e){ polling=false; return; }
      polling = false;
      if(gen!==duelPollGen || !row) return;
      if(!slowWarned && Date.now()-waitSince > 180000){
        slowWarned = true;
        const st = document.querySelector(".duel-status");
        if(st) st.textContent = "Tá demorando — " + otherName + " pode ter saído. O placar fica salvo: reabre este link depois pra ver o resultado, ou volta pro jogo.";
      }
      const fresh = rowToDuel(row);
      if(fresh && fresh.creatorGuesses.length===products.length && fresh.guestGuesses && fresh.guestGuesses.length===products.length){
        stopDuelPoll();
        duel.creatorGuesses = fresh.creatorGuesses; duel.guestGuesses = fresh.guestGuesses; duel.guest = fresh.guest;
        renderDuelResult(duel, products);
      }
    }, 3000);
    return;
  }
  // Sem banco: criador manda o link com os chutes; desafiado vê o placar.
  if(role==="creator"){
    const link = `${duelLink(duel.code)}&d=${b64e({...duel, _fromLink:undefined, _waitSince:undefined})}`;
    $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">Sua parte foi! ⚔️</h2>
      <p class="muted">Você fez <strong style="color:var(--lime)">${myScore.toLocaleString("pt-BR")} pts</strong>. Manda o link pro seu amigo — ele joga os mesmos ${products.length} produtos e vocês veem quem ganhou.</p>
      <div class="codebox code-hero">${esc(duel.code)}</div>
      <a class="btn duel-whats" target="_blank" rel="noopener"
         href="https://wa.me/?text=${encodeURIComponent(`Te desafio no Tá Quanto? ⚔️ Código ${duel.code} — entra e tenta ganhar de mim: ${link}`)}">Mandar no WhatsApp</a>
      <button class="btn secondary" id="duel-copy">Copiar link</button></div>`;
    $("#duel-copy").onclick = ()=>copyText(link, "Link copiado!");
    initAds(); return;
  }
  renderDuelResult(duel, products);
}

/* Revanche + histórico contra o mesmo adversário (neste aparelho):
   placar de duelos entre os dois nomes, contado 1x por código. */
function duelHistoryKey(a,b){
  return [String(a||"").trim().toLowerCase(), String(b||"").trim().toLowerCase()]
    .sort().join(" × ");
}
function recordDuelHistory(duel, cPts, gPts){
  const doneKey = "duel_history_done_"+duel.code;
  if(store.get(doneKey,false)) return store.get("duel_history",{});
  const all = store.get("duel_history",{}) || {};
  const k = duelHistoryKey(duel.creator, duel.guest);
  const h = all[k] || {names:[duel.creator,duel.guest], wins:{}, draws:0, games:0};
  h.games++;
  if(cPts===gPts) h.draws++;
  else { const w = cPts>gPts ? duel.creator : duel.guest;
    h.wins[w] = (h.wins[w]||0)+1; }
  all[k]=h; store.set("duel_history",all); store.set(doneKey,true);
  return all;
}
let rematching = false;
async function startRematch(duel, products){
  if(rematching) return; rematching = true;
  const mine = myDuelRole(duel.code);
  const me = cleanName(mine && mine.name) ||
    cleanName(mine && mine.role==="guest" ? duel.guest : duel.creator) ||
    player().name || "Desafiante";
  duelSize = products.length; duelCats.clear();
  const next = pickDuelProducts();
  const btn = $("#duel-rematch");
  if(next.length<duelSize){ rematching=false;
    if(btn) btn.textContent = "Não achei produtos pra revanche — tenta de novo";
    return; }
  const nd = { code:duelCode(), currency:duel.currency, creator:me,
    creatorIcon:window.TQ_currentAvatarIcon ? TQ_currentAvatarIcon() : null,
    guestIcon:null, slugs:next.map(p=>p.slug), creatorGuesses:[],
    guest:null, guestGuesses:null, status:"waiting" };
  if(btn){ btn.disabled=true; btn.textContent="Criando revanche…"; }
  try{
    if(sbOn() && !duel._fromLink){
      await duelWrite("duels","POST",{ code:nd.code, currency:nd.currency,
        creator_name:nd.creator, creator_icon:nd.creatorIcon,
        product_slugs:nd.slugs, creator_guesses:[], status:"waiting" });
      const saved = await fetchDuelRow(nd.code);
      if(!saved) throw new Error("revanche não confirmada");
    } else if(duel._fromLink || !sbOn()){
      nd._fromLink = true;
    }
  }catch(e){ rematching=false;
    if(btn){ btn.disabled=false; btn.textContent="Revanche — tenta de novo"; }
    return; }
  rememberDuelRole(nd.code,"creator",me);
  history.pushState({duelo:nd.code},"",location.pathname+"?duelo="+nd.code);
  rematching=false;
  renderDuelWaiting(nd,"creator",next);
}
function renderDuelResult(duel, products){
  stopDuelPoll(); setCurrencyLocked(false);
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
  const mineRole = myDuelRole(duel.code);
  const myName = mineRole && mineRole.role==="guest" ? duel.guest : duel.creator;
  const oppName = myName===duel.creator ? duel.guest : duel.creator;
  const hist = recordDuelHistory(duel, cPts, gPts)[duelHistoryKey(duel.creator, duel.guest)];
  const histHtml = hist && hist.games>1
    ? `<p class="duel-history">Histórico contra ${esc(oppName)}: <strong>você ${(hist.wins[myName]||0)} × ${(hist.wins[oppName]||0)}</strong>${hist.draws?` · ${hist.draws} empate${hist.draws===1?"":"s"}`:""} em ${hist.games} duelos</p>` : "";
  $("#screen").innerHTML = `<div class="card"><h2 style="margin-top:0">${champ==="Empate"?"Empate! 🤝":`🏆 ${esc(champ)} ganhou o duelo!`}</h2>
    <p class="muted">${window.TQ_avatarHtml?TQ_avatarHtml({name:duel.creator,icon:duel.creatorIcon,size:28}):""}${esc(duel.creator)} <strong style="color:#fff">${cPts.toLocaleString("pt-BR")} pts</strong> (${cWins} rodadas) ×
    <strong style="color:#fff">${gPts.toLocaleString("pt-BR")} pts</strong> (${gWins} rodadas) ${window.TQ_avatarHtml?TQ_avatarHtml({name:duel.guest,icon:duel.guestIcon,size:28}):""}${esc(duel.guest)}</p>
    <table class="rank"><tr><th scope="col">Produto</th><th scope="col">${window.TQ_avatarHtml?TQ_avatarHtml({name:duel.creator,icon:duel.creatorIcon,size:22}):""}${esc(duel.creator)}</th><th scope="col">${window.TQ_avatarHtml?TQ_avatarHtml({name:duel.guest,icon:duel.guestIcon,size:22}):""}${esc(duel.guest)}</th></tr>${rows}</table>
    ${histHtml}
    <button class="btn" id="duel-rematch">🔁 Revanche contra ${esc(oppName)}</button>
    <button class="btn secondary" id="duel-new">Criar outro duelo</button>
    <button class="btn secondary" id="duel-share-result">Compartilhar resultado</button></div>`;
  $("#duel-rematch").onclick = ()=>startRematch(duel, products);
  $("#duel-new").onclick = ()=>{ history.replaceState(null,"",location.pathname); setMode("duel"); };
  $("#duel-share-result").onclick = ()=>{
    const text = `Duelo no Tá Quanto? ⚔️ ${duel.creator} ${cPts} × ${gPts} ${duel.guest} — ${champ==="Empate"?"empate!":champ+" ganhou!"}`;
    if(window.TQ_shareResult) TQ_shareResult({modeLabel:"Duelo ⚔️", score:Math.max(cPts,gPts), max:products.length*1000,
      subtitle:`${duel.creator} ${cPts.toLocaleString("pt-BR")} × ${gPts.toLocaleString("pt-BR")} ${duel.guest}`, text});
    else shareText([text]);
  };
  if(window.TQ_recordDuelResult) TQ_recordDuelResult(duel, cPts, gPts);
  initAds();
}
/* Duelo vindo dentro do link (?d=): valida forma e tipos antes de usar.
   Link adulterado não pode quebrar a tela nem injetar nome/moeda falsos. */
function sanitizeDuel(raw, code){
  if(!raw || typeof raw!=="object") return null;
  const slugs = Array.isArray(raw.slugs)
    ? raw.slugs.filter(x=>typeof x==="string" && /^[\w-]{1,120}$/.test(x)).slice(0,10) : [];
  if(!slugs.length) return null;
  const guesses = v => Array.isArray(v)
    ? v.filter(g=>isFinite(Number(g)) && Number(g)>0).map(Number).slice(0,slugs.length) : null;
  return {
    code, currency: CUR[raw.currency] ? raw.currency : "BRL",
    creator: cleanName(raw.creator) || "Desafiante",
    creatorIcon: (window.TQ_MODOS && TQ_MODOS.normalizeAvatarIcon)
      ? TQ_MODOS.normalizeAvatarIcon(raw.creatorIcon) : null,
    guestIcon: (window.TQ_MODOS && TQ_MODOS.normalizeAvatarIcon)
      ? TQ_MODOS.normalizeAvatarIcon(raw.guestIcon) : null,
    slugs, creatorGuesses: guesses(raw.creatorGuesses) || [],
    guest: raw.guest ? (cleanName(raw.guest) || null) : null,
    guestGuesses: guesses(raw.guestGuesses),
    status: typeof raw.status==="string" ? raw.status : null,
    _fromLink: true
  };
}
async function openDuelFromUrl(){
  const q = new URLSearchParams(location.search);
  const rawCode = q.get("duelo"); if(!rawCode) return false;
  const code = rawCode.replace(/[\s-]/g,"").trim().toUpperCase();
  mode = "duel"; syncTabs();
  if(!/^[A-Z0-9]{4,12}$/.test(code)){
    $("#screen").innerHTML = `<div class="card" role="alert"><h2 style="margin-top:0">Código inválido</h2>
      <p class="muted">Esse link de duelo não parece válido. Confere o código ou pede o link de novo pra quem te desafiou.</p>
      <button class="btn" onclick="location.href=location.pathname">Voltar pro jogo</button></div>`;
    return true;
  }
  let duel = null;
  if(q.get("d")){ try{ duel = sanitizeDuel(b64d(q.get("d")), code); }catch(e){} }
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
  if(!CUR[duel.currency]) duel.currency = "BRL";
  if(duel.currency !== currency){ currency = duel.currency; store.set("currency",currency); $("#currency").value = currency; }
  try{ catalog = await loadCatalog(currency); }
  catch(e){
    $("#screen").innerHTML = `<div class="card" role="alert"><h2 style="margin-top:0">Não consegui abrir o duelo</h2>
      <p class="muted">${offlineMsg()}</p>
      <button class="btn" onclick="location.reload()">Tentar de novo</button></div>`;
    return true;
  }
  const bySlug = Object.fromEntries(catalog.map(p=>[p.slug,p]));
  const products = duel.slugs.map(s=>bySlug[s]).filter(Boolean);
  if(!products.length){
    $("#screen").innerHTML = `<div class="card" role="alert"><h2 style="margin-top:0">Duelo indisponível</h2>
      <p class="muted">Os produtos desse duelo não estão mais no catálogo. Pede um código novo pra quem te desafiou.</p>
      <button class="btn" onclick="location.href=location.pathname">Voltar pro jogo</button></div>`;
    return true;
  }
  const creatorDone = duel.creatorGuesses && duel.creatorGuesses.length>=products.length;
  const guestDone = duel.guestGuesses && duel.guestGuesses.length>=products.length;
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
    duel.guest = cleanName($("#guest-name").value) || "Desafiado";
    duel.guestIcon = window.TQ_currentAvatarIcon ? TQ_currentAvatarIcon() : null;
    if(sbOn() && !duel._fromLink){
      btn.disabled = true; btn.textContent = "Entrando na sala…";
      try{
        // Claim atômico: só entra se guest_name ainda estiver vazio.
        // Dois convidados ao mesmo tempo: o segundo recebe lista vazia.
        const row = await fetchDuelRow(code);
        if(row && row.guest_name && cleanName(row.guest_name)!==duel.guest){
          $("#guest-error").textContent = "Ops, outra pessoa entrou nesse duelo antes de você. Pede um código novo.";
          guestJoining = false;
          btn.disabled = false; btn.textContent = creatorDone ? "Aceitar e jogar" : "Entrar na sala do duelo";
          return;
        }
        if(!row || !row.guest_name){
          const claimed = await duelWrite(
            `duels?code=eq.${encodeURIComponent(code)}&guest_name=is.null`,"PATCH",
            { guest_name:duel.guest, guest_icon:duel.guestIcon,
              status:creatorDone?"playing":"ready",
              guest_joined_at:new Date().toISOString() });
          if(Array.isArray(claimed) && !claimed.length){
            $("#guest-error").textContent = "Ops, outra pessoa entrou nesse duelo antes de você. Pede um código novo.";
            guestJoining = false;
            btn.disabled = false; btn.textContent = creatorDone ? "Aceitar e jogar" : "Entrar na sala do duelo";
            return;
          }
        }
      }catch(e){
        $("#guest-error").textContent = "Não consegui entrar na sala agora. Confere a internet e tenta de novo.";
        guestJoining = false;
        btn.disabled = false; btn.textContent = creatorDone ? "Aceitar e jogar" : "Entrar na sala do duelo";
        return;
      }
    }
    if(creatorDone){
      rememberDuelRole(code, "guest", duel.guest);
      playDuel(duel, "guest", products); return;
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
  /* LGPD: sem aceite de cookies de publicidade (js/cookies.js),
     o AdSense nem carrega — os slots ficam escondidos. */
  if(window.TQ_CONSENT && !TQ_CONSENT.allowsAds()){
    document.body.classList.remove("ads-ready"); return;
  }
  if(!/^ca-pub-\d{10,}$/.test(String(CFG.ADSENSE_CLIENT||""))) return; // sem cliente válido, nada carrega
  const __t=(document.querySelector("#screen")||{}).innerText||""; const __ok=__t.length>40&&!["Carregando","Não consegui","não foi possível","Ninguém","Sem produtos","Sem resultado","Aguardando","Esperando","tente de novo","offline"].some(function(w){return __t.indexOf(w)>-1}); document.body.classList.toggle("ads-ready",__ok); if(!__ok) return; if(!document.querySelector('script[data-adsense]')){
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

/* Aceite de cookies dado depois do carregamento: tenta ligar os
   anúncios na hora (initAds revalida conteúdo renderizado). */
window.addEventListener("tq:consent", ()=>{ try{ initAds(); }catch(e){} });

/* ---------- Navegação / boot ---------- */
function syncTabs(){
  ["daily","weekly","free","duel","flash","history"].forEach(m=>{
    const el = $("#tab-"+m); if(el){ el.classList.toggle("active", m===mode);
      el.setAttribute("aria-pressed", m===mode ? "true" : "false"); }
  });
  /* Durante o chute as abas viram fileira rolável: a ativa (ex.:
     História, a última) não pode ficar fora da tela. */
  const active = $("#tab-"+mode);
  const nav = active && active.closest("nav.modes");
  if(active && nav && nav.scrollWidth > nav.clientWidth + 4){
    const delta = active.getBoundingClientRect().left
      - nav.getBoundingClientRect().left
      - (nav.clientWidth - active.offsetWidth) / 2;
    nav.scrollTo({left: Math.max(0, nav.scrollLeft + delta),
      behavior:"auto"});
  }
}
let navSeq = 0;
async function setMode(m, opts={}){
  const seq = ++navSeq;
  if(typeof stopDuelPoll==="function") stopDuelPoll();
  if(window.TQ_stopFlash) TQ_stopFlash();
  if(m!=="duel" && m!=="flash") setCurrencyLocked(false);
  mode = m; syncTabs(); document.body.classList.remove("ads-ready");
  if(opts.push){
    const url = location.pathname + (m==="daily" ? "" : "?modo="+m);
    history.pushState({modo:m}, "", url);
  }
  $("#screen").innerHTML = '<div class="card tq-skeleton"><p class="muted" role="status">Carregando produtos…</p><div class="sk sk-img" aria-hidden="true"></div><div class="sk sk-line" aria-hidden="true"></div><div class="sk sk-line short" aria-hidden="true"></div></div>';
  try{ catalog = await loadCatalog(currency); }
  catch(e){
    if(seq!==navSeq) return;
    $("#screen").innerHTML = `<div class="card" role="alert"><p>${navigator.onLine===false
      ? "Você está offline. Confere a conexão e tenta de novo."
      : "Não consegui carregar o catálogo. Confere a internet e tenta de novo."}</p><button class="btn" id="retry-load">Tentar de novo</button></div>`;
    const rb = $("#retry-load"); if(rb) rb.onclick = ()=>setMode(m); return; }
  if(seq!==navSeq) return; // clique rápido em outra aba/moeda: descarta
  const from = {BRL:"do Brasil",USD:"dos Estados Unidos",JPY:"do Japão",EUR:"de Portugal",GBP:"do Reino Unido"}[currency];
  $("#hero-sub").textContent = `${catalog.length} produtos reais ${from}, preços com loja e fonte. Chute perto e faça pontos.`;
  try{
    if(m==="daily") renderDaily();
    else if(m==="free") renderFreeSetup();
    else if(m==="duel") renderDuelSetup();
    else if(window.TQ_MODOS_UI) TQ_MODOS_UI.render(m);
    else renderDaily();
  }catch(e){
    console.error(e);
    $("#screen").innerHTML = `<div class="card" role="alert"><p>Essa tela não abriu. Tenta de novo.</p><button class="btn" id="retry-load">Tentar de novo</button></div>`;
    const rb = $("#retry-load"); if(rb) rb.onclick = ()=>setMode(m);
  }
  renderRanking();
}
async function boot(){
  $("#currency").value = currency;
  renderPills();
  $("#currency").onchange = e=>{
    if(!CUR[e.target.value]) e.target.value = "BRL";
    currency = e.target.value; store.set("currency",currency);
    // Categorias são da moeda anterior: não vazam pra nova.
    freeCats.clear(); duelCats.clear(); freeSeen = []; freeScore = 0; freeCount = 0;
    history.replaceState(null,"",location.pathname + (mode==="daily"?"":"?modo="+mode));
    setMode(mode);
  };
  ["daily","weekly","free","duel","flash","history"].forEach(m=>{
    const el = $("#tab-"+m); if(el) el.onclick = ()=>{ if(m!==mode) setMode(m,{push:true}); };
  });
  window.addEventListener("popstate", async ()=>{
    const q = new URLSearchParams(location.search);
    if(q.get("duelo")){ const ok = await openDuelFromUrl().catch(()=>false);
      if(ok){ renderRanking(); return; } }
    const m = q.get("modo");
    setMode(["weekly","free","duel","flash","history"].includes(m) ? m : "daily");
  });
  const netBanner = $("#net-banner");
  let wasOffline = navigator.onLine===false;
  const syncNet = ()=>{
    if(!netBanner) return;
    const off = navigator.onLine===false;
    netBanner.hidden = !off;
    if(off) netBanner.textContent = "Você está offline — o jogo continua com o que já carregou, mas ranking, duelo e relâmpago precisam de internet.";
    if(wasOffline && !off){
      tqToast("Conexão voltou! ✅");
      renderRanking();
    }
    wasOffline = off;
  };
  window.addEventListener("offline", syncNet);
  window.addEventListener("online", syncNet);
  syncNet();
  // Nick/ícone moram no painel de perfil (botão no topo, js/perfil.js).
  const rh = $("#rank-hoje"), rg = $("#rank-geral");
  if(rh) rh.onclick = ()=>{ rankingGeral = false; renderRanking(); };
  if(rg) rg.onclick = ()=>{ rankingGeral = true; renderRanking(); };
  window.TQ_refreshRanking = renderRanking;
  initAds();
  const inDuel = await openDuelFromUrl().catch(()=>false);
  if(!inDuel){
    const m = new URLSearchParams(location.search).get("modo");
    setMode(["weekly","free","duel","flash","history"].includes(m) ? m : "daily");
  } else renderRanking();
}
document.addEventListener("DOMContentLoaded", boot);
