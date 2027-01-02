/* Preço de cada mês: mostra um mês por vez. Sem JS, os 12 ficam visíveis. */
(function(){
  const abas = [...document.querySelectorAll(".pg-meses a")];
  const meses = [...document.querySelectorAll(".pg-mes")];
  if(!abas.length) return;
  document.body.classList.add("pg-um-mes");
  function mostrar(n, gravarHash){
    abas.forEach(a=>a.setAttribute("aria-current", a.dataset.m===String(n) ? "true" : "false"));
    meses.forEach(s=>s.classList.toggle("ativo", s.id==="mes-"+n));
    const a = abas[n-1], nav = a.parentNode;
    nav.scrollTo({left: a.offsetLeft - nav.offsetLeft - (nav.clientWidth - a.offsetWidth)/2});
    if(gravarHash) history.replaceState(null, "", "#mes-"+n);
  }
  abas.forEach(a=>a.addEventListener("click", e=>{ e.preventDefault(); mostrar(Number(a.dataset.m), true); }));
  const doHash = Number((location.hash.match(/^#mes-(\d+)$/)||[])[1]);
  const agora = Number(new Intl.DateTimeFormat("en-US",{month:"numeric", timeZone:"America/Sao_Paulo"}).format(new Date()));
  mostrar(doHash>=1 && doHash<=12 ? doHash : agora);
})();
