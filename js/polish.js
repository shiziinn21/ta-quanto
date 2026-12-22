"use strict";
/* Tá Quanto? — polish visual: feedback quente/frio, pontos contando e
   confete discreto. Só observa o DOM; não altera regras nem dados. */
(function(){
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const screen = document.getElementById("screen");
  if(!screen) return;

  function confetti(){
    if(reduced || document.querySelector(".tq-confetti")) return;
    const box = document.createElement("div");
    box.className = "tq-confetti";
    const colors = ["#b4ff39","#ffffff","#ffd23f","#7ac7ff"];
    for(let i=0;i<42;i++){
      const p = document.createElement("i");
      p.style.left = Math.random()*100 + "vw";
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = (Math.random()*0.35) + "s";
      p.style.transform = "rotate(" + Math.random()*180 + "deg)";
      box.appendChild(p);
    }
    document.body.appendChild(box);
    setTimeout(()=>box.remove(), 2300);
  }

  function countUp(span, target){
    if(reduced || !target){ span.textContent = "+" + target + " pts"; return; }
    const start = performance.now(), dur = 650;
    const tick = now=>{
      const t = Math.min(1, (now-start)/dur);
      const eased = 1 - Math.pow(1-t, 3);
      span.textContent = "+" + Math.round(target*eased) + " pts";
      if(t<1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function polishReveal(reveal){
    if(reveal.dataset.tqPolished) return;
    reveal.dataset.tqPolished = "1";
    const band = reveal.querySelector(".band");
    if(!band) return;
    const txt = band.textContent || "";
    if(/Cravou|Quentíssimo|Quente/.test(txt)) reveal.classList.add("hot");
    if(/Frio|Congelando/.test(txt)) reveal.classList.add("cold");
    const span = band.querySelector("span");
    const m = span && span.textContent.match(/\+(\d+)\s*pts/);
    if(span && m){
      const pts = parseInt(m[1], 10);
      countUp(span, pts);
      if(pts >= 900) confetti();
    }
  }

  function scan(){
    screen.querySelectorAll(".reveal").forEach(polishReveal);
    const h2 = screen.querySelector("h2");
    if(h2 && /ganhou o duelo/.test(h2.textContent) && !h2.dataset.tqConfetti){
      h2.dataset.tqConfetti = "1";
      confetti();
    }
  }

  /* Teclado: chip de setup re-renderiza a tela inteira e o foco caía
     no body (tab recomeçava do topo). Restaura no chip equivalente. */
  let pendingChip = null, pendingTimer = 0;
  document.addEventListener("click", e=>{
    const chip = e.target.closest && e.target.closest("#screen .chip");
    if(!chip){ pendingChip = null; return; }
    const key = ["diff","cat","size"].find(k=>chip.dataset[k] !== undefined);
    pendingChip = key ? `.chip[data-${key}="${CSS.escape(chip.dataset[key])}"]` : null;
    clearTimeout(pendingTimer);
    pendingTimer = setTimeout(()=>{ pendingChip = null; }, 1000);
  }, true);
  function restoreChipFocus(){
    if(!pendingChip || document.activeElement !== document.body) return;
    const el = screen.querySelector(pendingChip);
    if(el){ pendingChip = null; el.focus({preventScroll:true}); }
  }

  new MutationObserver(()=>{ scan(); restoreChipFocus(); })
    .observe(screen, {childList:true, subtree:true});
  scan();
})();
