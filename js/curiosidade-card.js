"use strict";
/* Card "Curiosidade do dia": uma linha, abre no toque. A lista fica em
   js/curiosidades.js. Sem servidor: o dia (São Paulo) escolhe o item. */
(function(){
  const lista = window.TQ_CURIOSIDADES, screen = document.getElementById("screen");
  if(!screen || !Array.isArray(lista) || !lista.length) return;
  const hoje = ()=> (typeof todayStr==="function") ? todayStr()
    : new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo"}).format(new Date());
  const box = document.createElement("details");
  box.className = "curio";
  screen.before(box);
  let dia = "";
  function pintar(){
    const k = hoje(); if(k===dia) return; dia = k;
    const n = Math.floor(Date.parse(k+"T00:00:00Z")/864e5);
    const c = lista[((n % lista.length)+lista.length) % lista.length];
    box.innerHTML = '<summary><span aria-hidden="true">💡</span><span><small>Curiosidade do dia</small><strong></strong></span></summary><p class="curio-txt"></p><p class="curio-src"></p>';
    box.querySelector("strong").textContent = c.titulo;
    box.querySelector(".curio-txt").textContent = c.texto;
    const src = box.querySelector(".curio-src");
    src.textContent = "Fonte: " + c.fonte + (c.base ? " · valores da época, sem correção pela inflação" : "");
    if(/^https:\/\//.test(c.url||"")){
      const a = document.createElement("a");
      a.href = c.url; a.target = "_blank"; a.rel = "noopener noreferrer nofollow"; a.textContent = "Ver fonte";
      src.append(" · ", a);
    }
  }
  pintar();
  document.addEventListener("visibilitychange", pintar);
  /* só na entrada (rodada do dia) */
  const tab = document.getElementById("tab-daily");
  const ver = ()=>{ box.hidden = !tab.classList.contains("active"); pintar(); };
  if(tab){ new MutationObserver(ver).observe(tab,{attributes:true,attributeFilter:["class"]}); ver(); }
})();
