"use strict";
/* Tá Quanto? — acabamentos: aba deslizante, navbar que recolhe, logo pro
   topo, shimmer nas fotos e menu que nasce do botão. Só apresentação. */
(function(){
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Aba deslizante com mola */
  const nav = document.querySelector("nav.modes");
  if(nav){
    const ind = document.createElement("i");
    ind.className = "mode-ind"; ind.setAttribute("aria-hidden","true");
    nav.prepend(ind); nav.classList.add("has-ind");
    let raf = 0;
    const move = ()=>{
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(()=>{
        const b = nav.querySelector("button.active");
        if(!b || !b.offsetWidth){ ind.style.opacity = "0"; return; }
        ind.style.opacity = "1";
        ind.style.width = b.offsetWidth + "px";
        ind.style.height = b.offsetHeight + "px";
        ind.style.transform = `translate(${b.offsetLeft}px,${b.offsetTop}px)`;
      });
    };
    new MutationObserver(move).observe(nav,{subtree:true,attributes:true,attributeFilter:["class"]});
    if(window.ResizeObserver){ const ro = new ResizeObserver(move);
      ro.observe(nav); nav.querySelectorAll("button").forEach(b=>ro.observe(b)); }
    move();
  }

  /* Navbar recolhe ao descer e volta ao subir */
  const head = document.querySelector("header.top");
  if(head){
    let last = scrollY;
    const sync = ()=>{
      const y = scrollY;
      head.classList.toggle("tq-stuck", y > 8);
      if(Math.abs(y-last) > 6 || y < 40){
        head.classList.toggle("tq-hide", y > last && y > 80);
        last = y;
      }
    };
    addEventListener("scroll", sync, {passive:true});
    sync();
  }

  /* Logo volta pro topo (e pra rodada do dia) sem recarregar */
  document.querySelectorAll("a.logo,a.footer-logo").forEach(a=>a.addEventListener("click", e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||typeof setMode!=="function") return;
    e.preventDefault();
    if(new URLSearchParams(location.search).get("modo")) setMode("daily",{push:true});
    scrollTo({top:0, behavior: reduced() ? "auto" : "smooth"});
  }));

  /* Shimmer enquanto a foto não chega */
  const screen = document.getElementById("screen");
  if(screen){
    const mark = ()=> screen.querySelectorAll("img.pimg,img.rv-img").forEach(img=>{
      if(img.dataset.sk) return; img.dataset.sk = "1";
      if(img.complete) return;
      img.classList.add("tq-loading");
      const done = ()=> img.classList.remove("tq-loading");
      img.addEventListener("load", done); img.addEventListener("error", done);
    });
    new MutationObserver(mark).observe(screen,{childList:true,subtree:true});
    mark();
  }

  /* Perfil e foguinho nascem do botão que os abriu */
  document.addEventListener("click", e=>{
    const btn = e.target.closest && e.target.closest("#profile-btn,#pill-streak");
    if(!btn) return;
    const r = btn.getBoundingClientRect();
    requestAnimationFrame(()=>{
      const box = document.querySelector("#profile-pop:not([hidden]) .profile-pop-card, #profile-overlay:not([hidden]) .profile-panel, #streak-overlay:not([hidden]) > *");
      if(!box || reduced() || !box.animate) return;
      const c = box.getBoundingClientRect();
      box.style.transformOrigin = `${r.left+r.width/2-c.left}px ${r.top+r.height/2-c.top}px`;
      box.animate([{transform:"scale(.25)",opacity:0},{transform:"scale(1)",opacity:1}],
        {duration:340, easing:"cubic-bezier(.3,1.35,.5,1)"});
    });
  }, true);
})();
