"use strict";
/* Tá Quanto? — termômetro visual quente/frio.
   Só observa o DOM (como polish.js); não altera regras nem dados.

   API p/ modos futuros (Termômetro/Sobrevivência), a cada chute:
     const t = TQTermometro.criar(containerEl, {grande:true});
     t.mostrar(TQTermometro.nivelDeChute(chuteCents, precoCents));
   ou, com nível já calculado (0 = gelado, 1 = cravou):
     TQTermometro.mostrar(nivel, containerEl);
   O líquido sobe/esfria animado entre um chute e outro. */
(function(){
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Mesmas faixas do bandFor() do app.js (erro relativo d):
     Cravou ≤1% · Quentíssimo ≤5% · Quente ≤15% · Morno ≤35% ·
     Frio ≤70% · Congelando acima. Nível 0..1 interpolado em log(d)
     entre âncoras alinhadas a essas faixas. */
  const ANCORAS = [ // [erro relativo, nível]
    [0, 1], [0.01, 0.95], [0.05, 0.85], [0.15, 0.68],
    [0.35, 0.48], [0.7, 0.28], [1.5, 0.12], [3, 0]
  ];
  function nivelDeErro(d){
    if(!isFinite(d) || d < 0) return 0;
    for(let i = 1; i < ANCORAS.length; i++){
      const [d1, n1] = ANCORAS[i], [d0, n0] = ANCORAS[i-1];
      if(d <= d1){
        if(d0 === 0) return n0 + (n1 - n0) * (d / d1);
        const t = (Math.log(d) - Math.log(d0)) / (Math.log(d1) - Math.log(d0));
        return n0 + (n1 - n0) * t;
      }
    }
    return 0;
  }
  function nivelDeChute(guessCents, priceCents){
    if(!guessCents || !priceCents) return 0;
    return nivelDeErro(Math.abs(guessCents - priceCents) / priceCents);
  }
  /* Reveal atual só expõe pontos no DOM. scoreFor: pts = 1000*(1-|ln(chute/preço)|/ln4).
     Invertendo: |ln(chute/preço)| = ln4*(1-pts/1000); erro relativo aprox. = exp(esse)-1.
     Consistente com a régua do jogo, sem inventar outra. */
  function nivelDePontos(pts){
    const ratio = Math.log(4) * (1 - Math.max(0, Math.min(1000, pts)) / 1000);
    return nivelDeErro(Math.exp(ratio) - 1);
  }
  function faixaDe(nivel){
    if(nivel >= 0.945) return ["cravou", "Cravou!"];
    if(nivel >= 0.845) return ["quentissimo", "Quentíssimo"];
    if(nivel >= 0.675) return ["quente", "Quente"];
    if(nivel >= 0.475) return ["morno", "Morno"];
    if(nivel >= 0.275) return ["frio", "Frio"];
    return ["congelando", "Congelando"];
  }

  function criar(container, opts){
    opts = opts || {};
    let el = container.querySelector(":scope > .tq-termo");
    if(!el){
      el = document.createElement("div");
      el.className = "tq-termo" + (opts.grande ? " tq-termo-grande" : "");
      el.setAttribute("role", "img");
      el.innerHTML =
        '<span class="tq-termo-ico" aria-hidden="true">❄️</span>' +
        '<span class="tq-termo-tubo"><span class="tq-termo-liquido"></span></span>' +
        '<span class="tq-termo-ico" aria-hidden="true">🔥</span>' +
        '<span class="tq-termo-rotulo"></span>';
      container.appendChild(el);
    }
    const liquido = el.querySelector(".tq-termo-liquido");
    const rotulo = el.querySelector(".tq-termo-rotulo");
    return {
      el,
      mostrar(nivel){
        nivel = Math.max(0, Math.min(1, nivel || 0));
        const [faixa, texto] = faixaDe(nivel);
        el.dataset.faixa = faixa;
        rotulo.textContent = texto;
        el.setAttribute("aria-label", "Termômetro do chute: " + texto);
        const pct = Math.round(nivel * 100) + "%";
        if(reduced){ liquido.style.width = pct; return; }
        /* garante transição a partir do valor atual (sobe/esfria entre chutes) */
        requestAnimationFrame(()=>{ liquido.style.width = pct; });
      }
    };
  }

  /* Reveal dos modos atuais: reforço compacto logo abaixo da faixa,
     animação curta, sem atrasar o fluxo chute → próximo produto. */
  function enfeitarReveal(reveal){
    if(reveal.dataset.tqTermo) return;
    const band = reveal.querySelector(".band");
    if(!band) return;
    const m = band.textContent.match(/\+(\d+)\s*pts/);
    if(!m) return;
    reveal.dataset.tqTermo = "1";
    const holder = document.createElement("div");
    const termo = criar(holder);
    band.after(termo.el);
    termo.mostrar(nivelDePontos(parseInt(m[1], 10)));
  }

  const screen = document.getElementById("screen");
  if(screen){
    const scan = ()=> screen.querySelectorAll(".reveal").forEach(enfeitarReveal);
    new MutationObserver(scan).observe(screen, {childList:true, subtree:true});
    scan();
  }

  window.TQTermometro = {
    criar,
    mostrar(nivel, container){ return criar(container).mostrar(nivel); },
    nivelDeChute, nivelDePontos, nivelDeErro,
    rotulo(nivel){ return faixaDe(Math.max(0, Math.min(1, nivel || 0)))[1]; }
  };
})();
