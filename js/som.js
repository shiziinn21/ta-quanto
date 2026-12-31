"use strict";
/* Tá Quanto? — identidade sonora, toda gerada com WebAudio (sem arquivos).
   Nada toca antes do primeiro toque/tecla (regra dos navegadores). O botão
   de som fica no topo e a escolha é salva neste aparelho. */
(function(){
  const KEY = "tq_som";
  let on = true; try{ on = localStorage.getItem(KEY) !== "0"; }catch(e){}
  let ctx = null, master = null, noise = null, combo = 0;
  const VOL = 0.16;

  function ensure(){
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC || !on) return null;
    if(!ctx){
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = VOL; master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate*0.3, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for(let i=0;i<d.length;i++) d[i] = Math.random()*2-1;
    }
    if(ctx.state !== "running") ctx.resume().catch(()=>{});
    return ctx;
  }
  ["pointerdown","keydown","touchend"].forEach(ev=>
    addEventListener(ev, ensure, {capture:true, passive:true}));

  /* nota: onda quadrada/triangular curta, o timbre "flat" da casa */
  function nota(freq, at, dur, {tipo="triangle", vol=0.6, ate=null}={}){
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = tipo; o.frequency.setValueAtTime(freq, t);
    if(ate) o.frequency.exponentialRampToValueAtTime(ate, t+dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t+0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
    o.connect(g).connect(master); o.start(t); o.stop(t+dur+0.03);
  }
  function chiado(at, dur, freq, vol){
    const t = ctx.currentTime + at;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = "bandpass"; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
    s.connect(f).connect(g).connect(master); s.start(t); s.stop(t+dur);
  }
  /* sobe o tom com o combo (e um pouco com o foguinho) */
  function tom(){
    let fogo = 0;
    try{ fogo = Math.min(4, Number(player().streak)||0); }catch(e){}
    return Math.pow(2, (Math.min(combo,6)*2 + fogo*0.5)/12);
  }

  function chute(){
    if(!ensure()) return;
    nota(330*tom(), 0, 0.07, {tipo:"square", vol:0.25});
    nota(495*tom(), 0.055, 0.09, {tipo:"square", vol:0.22});
  }
  /* tamborzinho que acelera + riser; dura o tempo da revelação */
  function suspense(){
    if(!ensure()) return;
    let at = 0, passo = 0.105;
    while(at < 0.66){ chiado(at, 0.07, 190, 0.35+at*0.5); at += passo; passo *= 0.82; if(passo<0.035) passo = 0.035; }
    nota(180*tom(), 0, 0.7, {tipo:"sine", vol:0.3, ate:620*tom()});
  }
  const faixas = {
    mosca(m){ [523,659,784,1047].forEach((f,i)=>nota(f*m, i*0.085, 0.16, {tipo:"square", vol:0.3}));
      nota(1047*m, 0.36, 0.45, {vol:0.55});
      /* moedas */
      for(let i=0;i<6;i++){ nota(1760+Math.random()*700, 0.4+i*0.065, 0.11, {vol:0.3}); chiado(0.4+i*0.065, 0.03, 6000, 0.25); } },
    otimo(m){ nota(988*m, 0, 0.08, {tipo:"square", vol:0.25}); nota(1319*m, 0.08, 0.28, {tipo:"square", vol:0.28}); chiado(0.08, 0.05, 5000, 0.2); },
    bom(m){ nota(523*m, 0, 0.11, {vol:0.55}); nota(784*m, 0.1, 0.2, {vol:0.55}); },
    morno(m){ nota(392*m, 0, 0.2, {vol:0.45}); },
    /* erro feio: "uón-uón" curto, de brincadeira; mais longe, mais grave */
    frio(){ nota(300, 0, 0.18, {tipo:"sawtooth", vol:0.14, ate:265}); nota(245, 0.2, 0.34, {tipo:"sawtooth", vol:0.14, ate:170}); },
    gelo(){ nota(262, 0, 0.16, {tipo:"sawtooth", vol:0.14, ate:233}); nota(208, 0.18, 0.16, {tipo:"sawtooth", vol:0.14, ate:185});
      nota(165, 0.36, 0.5, {tipo:"sawtooth", vol:0.14, ate:82}); nota(900, 0.88, 0.12, {tipo:"sine", vol:0.25, ate:1500}); }
  };
  /* mesmas faixas de erro do bandFor() */
  function faixa(g, p){
    const d = Math.abs(g-p)/p;
    return d<=0.01 ? "mosca" : d<=0.05 ? "otimo" : d<=0.15 ? "bom" : d<=0.35 ? "morno" : d<=0.7 ? "frio" : "gelo";
  }

  function revelar(el){
    if(el.dataset.tqSom) return; el.dataset.tqSom = "1";
    const g = Number(el.dataset.g), p = Number(el.dataset.p);
    if(!(g>0) || !(p>0)) return;
    const f = faixa(g,p);
    combo = (f==="mosca"||f==="otimo"||f==="bom") ? combo+1 : 0;
    const n = combo;
    const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if(!calmo) el.classList.add("tq-suspense");
    suspense();
    setTimeout(()=>{
      if(!el.isConnected) return;
      el.classList.remove("tq-suspense");
      if(!calmo) el.classList.add("tq-r-"+f);
      if(ensure()) faixas[f](tom());
      const band = el.querySelector(".band");
      if(band && n>=2){
        const c = document.createElement("p");
        c.className = "tq-combo"; c.textContent = `🔥 Combo ×${n}`;
        band.after(c);
      }
    }, 700);
  }

  const screen = document.getElementById("screen");
  if(screen){
    const scan = ()=> screen.querySelectorAll(".reveal[data-p]").forEach(revelar);
    new MutationObserver(scan).observe(screen, {childList:true, subtree:true});
    scan();
  }

  /* Botão de som no topo */
  const pills = document.querySelector("header.top .pills");
  if(pills){
    const b = document.createElement("button");
    b.type = "button"; b.className = "pill tq-som-btn"; b.id = "som-btn";
    const paint = ()=>{
      b.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/>${on?'<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>':'<path d="M17 9l5 6M22 9l-5 6"/>'}</svg>`;
      b.setAttribute("aria-pressed", String(on));
      b.setAttribute("aria-label", "Som do jogo");
      b.title = on ? "Som ligado" : "Som desligado";
    };
    b.onclick = ()=>{
      on = !on; try{ localStorage.setItem(KEY, on?"1":"0"); }catch(e){}
      if(master) master.gain.value = on ? VOL : 0;
      paint();
      if(on) chute();
    };
    paint();
    pills.insertBefore(b, pills.querySelector("#profile-btn"));
  }

  window.TQ_som = { chute, get ligado(){ return on; } };
})();
