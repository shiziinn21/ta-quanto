// Gera as páginas estáticas de conteúdo. Uso: node scripts/gerar-paginas.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { HISTORIA, ARTIGOS, MESES } from "./textos.mjs";

const raiz = new URL("../", import.meta.url);
const ler = f => readFileSync(new URL(f, raiz), "utf8");
const json = f => JSON.parse(ler(f));
const gravar = (f, s) => { mkdirSync(new URL(f.replace(/[^/]*$/, "") || ".", raiz), { recursive: true }); writeFileSync(new URL(f, raiz), s); };
const SITE = "https://ta-quanto-inky.vercel.app";
const HOJE = "2027-01-02";

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const brl = c => "R$\u00a0" + (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (n, d = 1) => n.toLocaleString("pt-BR", { maximumFractionDigits: d });
const MES = "jan fev mar abr mai jun jul ago set out nov dez".split(" ");
const mesAno = ym => { const [y, m] = ym.split("-"); return `${MES[m - 1]}/${y}`; };

const historia = json("data/historia-precos.json");
const IPCA = json("data/ipca-mensal.json");
const SM = json("data/salario-minimo.json");
const curiosidades = (() => { const w = {}; new Function("window", ler("js/curiosidades.js"))(w); return w.TQ_CURIOSIDADES; })();

const minimoEm = ym => SM.vigencias.filter(v => v.desde <= ym).at(-1).valor;
const indice = (() => { let f = 1; const o = {}; for (const [k, v] of Object.entries(IPCA.mensal)) { f *= 1 + v / 100; o[k] = f; } return o; })();
const indiceAno = y => [...Array(12)].reduce((s, _, i) => s + indice[`${y}-${String(i + 1).padStart(2, "0")}`], 0) / 12;

/* Mês de referência de cada ponto: tirado do texto da fonte quando ela diz. */
function referencia(item, p, cfg) {
  const m = p.source.match(/\((?:\d{2}\/)?(\d{2}|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\/(\d{4})\)/i);
  if (m) { const mm = /\d/.test(m[1]) ? Number(m[1]) : MES.indexOf(m[1].toLowerCase()) + 1; return `${m[2]}-${String(mm).padStart(2, "0")}`; }
  if (cfg.anual) return `${p.year}-12`;
  const fixos = {
    "gasolina-comum-litro": { 2001: "07", 2002: "12", 2010: "12", 2016: "08", 2018: "12", 2022: "12", 2026: "11" },
    "glp-botijao-13kg": { 2001: "07", 2005: "12", 2010: "12", 2015: "12", 2019: "12", 2022: "12", 2026: "11" },
  };
  if (fixos[item.id]) return `${p.year}-${fixos[item.id][p.year]}`;
  /* tarifa em vigor no ano: comparada em dezembro (ou no último IPCA) */
  const ultimo = Object.keys(IPCA.mensal).at(-1);
  return `${p.year}-12` > ultimo ? ultimo : `${p.year}-12`;
}

/* ---------- molde ---------- */
const LINKS = [["/", "Jogar"], ["/historia-do-preco/", "História do preço"], ["/preco-de-cada-mes/", "Preço de cada mês"], ["/curiosidades/", "Curiosidades"], ["/como-jogar/", "Como jogar"], ["/como-conferimos-os-precos/", "Como conferimos os preços"]];
export const rodape = (atual, relativo = false) => {
  /* páginas antigas usam link relativo; as novas, a partir da raiz */
  const u = h => !relativo ? h : h === "/" ? "./" : h.slice(1);
  return `<footer class="site-footer">
    <div class="footer-grid">
      <div>
        <a class="footer-logo" href="${u("/")}">tá quanto<b>?</b></a>
        <p class="footer-tag">O jogo de adivinhar o preço de produtos reais. Chute perto, faça pontos, desafie um amigo.</p>
      </div>
      <nav class="footer-col" aria-label="Páginas do site">
        <h2>O jogo</h2>
        ${[...LINKS, ["/sobre.html", "Sobre"], ["/contato.html", "Contato"], ["/privacidade.html", "Privacidade"], ["/termos.html", "Termos"]].map(([h, t]) => `<a href="${u(h)}"${h === atual ? ' aria-current="page"' : ""}>${t}</a>`).join("\n        ")}
        <button type="button" class="footer-cookie-btn" data-cookie-prefs>Cookies</button>
      </nav>
      <div class="footer-col">
        <h2>Patrocínios e parcerias</h2>
        <p>Quer apoiar o jogo ou propor uma parceria? Escreva pra gente.</p>
        <a href="mailto:taquanto.jogo@gmail.com">taquanto.jogo@gmail.com</a>
        <h2>Moedas / países</h2>
        <p class="footer-countries"><span aria-hidden="true">🇧🇷</span> Brasil · R$<br><span aria-hidden="true">🇺🇸</span> Estados Unidos · US$<br><span aria-hidden="true">🇯🇵</span> Japão · ¥<br><span aria-hidden="true">🇵🇹</span> Portugal · €<br><span aria-hidden="true">🇬🇧</span> Reino Unido · £</p>
      </div>
      <div class="footer-seal"><b>tá quanto<i>?</i></b>um jogo diário de chutar preços</div>
    </div>
    <div class="footer-bottom">
      <span>© 2026 Tá Quanto? · feito no Brasil <span aria-hidden="true">🇧🇷</span></span>
      <span>Preços coletados nas lojas indicadas, na data de cada produto — podem mudar depois da coleta.</span>
    </div>
  </footer>`;
};

const sitemap = [];
function pagina(caminho, { titulo, descricao, corpo, script = "" }) {
  sitemap.push(caminho);
  const t = esc(`${titulo} — Tá Quanto?`), d = esc(descricao), u = SITE + caminho;
  gravar(caminho.slice(1) + "index.html", `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${t}</title>
<meta name="description" content="${d}">
<link rel="canonical" href="${u}">
<meta name="theme-color" content="#000000">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Tá Quanto?">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:url" content="${u}">
<meta property="og:image" content="${SITE}/og-image.png">
<meta property="og:locale" content="pt_BR">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/css/style.css"><link rel="stylesheet" href="/css/polish.css"><link rel="stylesheet" href="/css/cookies.css"><link rel="stylesheet" href="/css/paginas.css">
</head>
<body><a class="skip-link" href="#conteudo">Pular para o conteúdo</a><div class="wrap">
<header class="top"><a class="logo" href="/">tá quanto<b>?</b></a><a class="pg-jogar" href="/">Jogar</a></header>
<main class="prose pg" id="conteudo" tabindex="-1">
${corpo}
</main>
${rodape(caminho)}
</div>
<script defer src="/js/cookies.js"></script>
${script}</body></html>
`);
}

/* ---------- História do preço ---------- */
function grafico(rows, nome) {
  const W = 340, H = 180, L = 10, R = 10, T = 28, B = 24;
  const t = r => Number(r.ref.slice(0, 4)) + (Number(r.ref.slice(5)) - 1) / 12;
  const t0 = t(rows[0]), t1 = t(rows.at(-1)), max = Math.max(...rows.map(r => r.c));
  const pts = rows.map(r => [L + (t(r) - t0) / (t1 - t0) * (W - L - R), T + (1 - r.c / max) * (H - T - B)]);
  const marcar = new Set([0, rows.length - 1, rows.findIndex(r => r.c === max)]);
  /* rótulo que bateria no anterior vai para baixo do ponto */
  const postos = [];
  const rotuloY = (x, y, caindo) => { let v = caindo ? y + 18 : y - 9; if (postos.some(([px, py]) => Math.abs(px - x) < 64 && Math.abs(py - v) < 14)) v = y + 18; postos.push([x, v]); return v.toFixed(1); };
  return `<figure class="pg-graf"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução do preço: ${esc(nome)}. Os valores estão na tabela abaixo.">
<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="#2a2a2a"/>
<polyline fill="none" stroke="#b4ff39" stroke-width="2.5" stroke-linejoin="round" points="${pts.map(p => p.map(n => n.toFixed(1)).join(",")).join(" ")}"/>
${pts.map(([x, y], i) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="#b4ff39"/>${marcar.has(i) ? `<text x="${x.toFixed(1)}" y="${rotuloY(x, y, i > 0 && pts[i - 1][1] < y)}" text-anchor="${x < 60 ? "start" : x > W - 60 ? "end" : "middle"}" fill="#fff" font-size="11" font-weight="700">${brl(rows[i].c)}</text>` : ""}`).join("")}
<text x="${L}" y="${H - 6}" fill="#9a9a9a" font-size="11">${rows[0].ref.slice(0, 4)}</text><text x="${W - R}" y="${H - 6}" fill="#9a9a9a" font-size="11" text-anchor="end">${rows.at(-1).ref.slice(0, 4)}</text>
</svg><figcaption>Linha ligando os anos pesquisados; entre um ponto e outro o preço pode ter variado.</figcaption></figure>`;
}

const indiceHistoria = [];
for (const [id, cfg] of Object.entries(HISTORIA)) {
  const item = historia.find(i => i.id === id);
  const rows = item.prices.map(p => {
    const ref = referencia(item, p, cfg);
    return { ano: p.year, c: p.priceCents, ref, sm: minimoEm(ref), src: p.source, url: p.sourceUrl };
  });
  const a = rows[0], z = rows.at(-1);
  const inflacao = cfg.anual ? indiceAno(z.ano) / indiceAno(a.ano) : indice[z.ref] / indice[a.ref];
  const preco = z.c / a.c, real = (preco / inflacao - 1) * 100;
  const quando = r => cfg.anual ? String(r.ano) : mesAno(r.ref);
  const [um, varios] = cfg.unidade;
  const caminho = `/historia-do-preco/${cfg.slug}/`;
  indiceHistoria.push({ caminho, item, cfg, a, z });
  pagina(caminho, {
    titulo: cfg.titulo,
    descricao: `${item.name}: de ${brl(a.c)} (${a.ano}) a ${brl(z.c)} (${z.ano}), com fontes, salário mínimo e inflação.`,
    corpo: `<p class="pg-trilha"><a href="/historia-do-preco/">História do preço</a></p>
<h1>${esc(cfg.titulo)}</h1>
<p class="pg-sub">${esc(item.name)}. ${esc(item.note)}</p>
${grafico(rows, item.name)}
${cfg.texto.map(p => `<p>${esc(p)}</p>`).join("\n")}
<h2>Preço ano a ano</h2>
<div class="pg-tab"><table><thead><tr><th>Quando</th><th>Preço</th><th>Salário mínimo</th><th>${esc(varios[0].toUpperCase() + varios.slice(1))} por mínimo</th></tr></thead><tbody>
${rows.map(r => `<tr><td>${quando(r)}</td><td><b>${brl(r.c)}</b></td><td>${brl(r.sm * 100)}</td><td>${num(r.sm * 100 / r.c)}</td></tr>`).join("\n")}
</tbody></table></div>
<h2>Fontes</h2>
<ul class="pg-fontes">${rows.map(r => `<li>${quando(r)}: <a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer nofollow">${esc(r.src)}</a></li>`).join("")}</ul>
<h2>Comparando com a inflação</h2>
<div class="pg-cartoes"><div><span>Preço do ${esc(um === "dúzia" ? "item" : um)}</span><b>${preco >= 1 ? "+" : ""}${num((preco - 1) * 100, 0)}%</b></div><div><span>IPCA no período</span><b>${num((inflacao - 1) * 100, 0)}%</b></div><div><span>Diferença real</span><b>${real >= 0 ? "+" : ""}${num(real, 0)}%</b></div></div>
<p>De ${quando(a)} a ${quando(z)}, o preço de ${brl(a.c)} corrigido só pela inflação seria de <strong>${brl(a.c * inflacao)}</strong>. O registrado foi ${brl(z.c)}.</p>
<p class="pg-nota">IPCA: IBGE, variação mensal acumulada (<a href="${IPCA.url}" rel="nofollow noopener" target="_blank">série 433 do Banco Central</a>)${cfg.anual ? ", comparando a média de cada ano" : ""}. Salário mínimo nacional (<a href="${SM.url}" rel="nofollow noopener" target="_blank">série 1619</a>) vigente no mês de referência, sem descontos.</p>
<p><a class="pg-btn" href="/?modo=history">Jogar História do preço</a></p>`,
  });
}
pagina("/historia-do-preco/", {
  titulo: "História do preço no Brasil", descricao: "Quanto custavam arroz, café, gasolina, ônibus e outros itens, com fontes, salário mínimo e inflação.",
  corpo: `<h1>História do preço</h1>
<p>Doze preços do dia a dia acompanhados ao longo dos anos. Cada página tem gráfico, tabela com fontes, comparação com o salário mínimo e com a inflação.</p>
<div class="pg-lista">${indiceHistoria.map(({ caminho, item, a, z }) => `<a href="${caminho}"><img src="/${esc(item.imageUrl)}" alt="" width="56" height="56" loading="lazy"><span><b>${esc(item.name)}</b><small>${a.ano}: ${brl(a.c)} → ${z.ano}: ${brl(z.c)}</small></span></a>`).join("")}</div>
<p><a class="pg-btn" href="/?modo=history">Jogar História do preço</a></p>`,
});

/* ---------- Curiosidades ---------- */
for (const art of ARTIGOS) {
  pagina(`/curiosidades/${art.slug}/`, {
    titulo: art.titulo, descricao: art.resumo,
    corpo: `<p class="pg-trilha"><a href="/curiosidades/">Curiosidades</a></p><h1>${esc(art.titulo)}</h1>
${art.intro.map(p => `<p>${esc(p)}</p>`).join("\n")}
${art.blocos.map(([h, ids]) => `<h2>${esc(h)}</h2>\n` + ids.map(i => { const c = curiosidades[i]; return `<h3>${esc(c.titulo)}</h3><p>${esc(c.texto)} <small>Fonte: ${c.url ? `<a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer nofollow">${esc(c.fonte)}</a>` : esc(c.fonte)}.</small></p>`; }).join("\n")).join("\n")}
<h2>Para fechar</h2><p>${esc(art.fim)}</p>
<p><a class="pg-btn" href="/">Testar seu olho para preço</a></p>`,
  });
}
pagina("/curiosidades/", {
  titulo: "Curiosidades sobre preços", descricao: "Artigos curtos sobre preço de comida, combustível, inflação e os truques da etiqueta.",
  corpo: `<h1>Curiosidades sobre preços</h1><p>As curiosidades do dia, reunidas por assunto e com um pouco de contexto.</p>
<div class="pg-lista">${ARTIGOS.map(a => `<a href="/curiosidades/${a.slug}/"><span><b>${esc(a.titulo)}</b><small>${esc(a.resumo)}</small></span></a>`).join("")}</div>`,
});

/* ---------- Preço de cada mês ---------- */
const lista = (itens, classe, titulo) => `<div class="${classe}"><h3>${titulo}</h3><ul>${itens.map(([n, m]) => `<li><b>${esc(n)}</b><span>${esc(m[0].toUpperCase() + m.slice(1))}</span></li>`).join("")}</ul></div>`;
pagina("/preco-de-cada-mes/", {
  titulo: "Preço de cada mês: o que sobe e o que desce", descricao: "Calendário de sazonalidade do varejo brasileiro: o que costuma ficar mais caro e mais barato em cada mês.",
  corpo: `<h1>Preço de cada mês</h1>
<p>Toque num mês para ver o que costuma subir e o que costuma descer. São <strong>padrões típicos de cada época do ano</strong> no varejo brasileiro, não preços medidos pelo jogo: cidade, loja e promoção podem mudar o quadro.</p>
<nav class="pg-meses" aria-label="Meses">${MESES.map(([m], i) => `<a href="#mes-${i + 1}" data-m="${i + 1}">${m.slice(0, 3)}</a>`).join("")}</nav>
${MESES.map(([m, sobe, desce], i) => `<section class="pg-mes" id="mes-${i + 1}"><h2>${m}</h2><div class="pg-duas">${lista(sobe, "sobe", "⬆ Sobe")}${lista(desce, "desce", "⬇ Desce")}</div></section>`).join("\n")}
<p>Antes de aproveitar uma "oferta da época", compare com o preço de algumas semanas antes. A sazonalidade mostra a tendência, mas quem confirma é a etiqueta.</p>
<p><a class="pg-btn" href="/">Jogar a rodada de hoje</a></p>`,
  script: `<script defer src="/js/meses.js"></script>\n`,
});

/* ---------- Como jogar + FAQ ---------- */
const FAQ = [
  ["Precisa de cadastro?", "Não. É abrir o site e chutar. Seu progresso fica guardado no próprio aparelho."],
  ["Quando muda a rodada do dia?", "À meia-noite de São Paulo (horário de Brasília). Todo mundo joga os mesmos 5 produtos."],
  ["Como a pontuação é calculada?", "Pela distância entre o seu chute e o preço real: quanto mais perto, mais pontos, até 1.000 por produto."],
  ["O preço vale para a minha cidade?", "Não necessariamente. É o preço da loja indicada, na data mostrada. Loja física, frete, cidade e promoção podem mudar o valor."],
  ["Como digito centavos?", "Use a vírgula em reais e euros. Digitar 60 quer dizer sessenta, não sessenta centavos."],
  ["Posso jogar sem internet?", "O que já carregou continua funcionando. Ranking, duelo e relâmpago precisam de conexão."],
  ["Achei um preço errado. E agora?", "Escreva para taquanto.jogo@gmail.com com o nome do produto e, se puder, o link de onde você viu o outro valor."],
  ["O jogo é de aposta?", "Não. Não há dinheiro, prêmio ou pagamento envolvido: é um jogo de adivinhar."],
];
const passos = a => `<ol class="pg-passos">${a.map(([h, p]) => `<li><b>${h}</b><p>${p}</p></li>`).join("")}</ol>`;
pagina("/como-jogar/", {
  titulo: "Como jogar e perguntas frequentes", descricao: "Como funciona o Tá Quanto?: rodada do dia, modos, pontuação e dúvidas comuns.",
  corpo: `<h1>Como jogar</h1>
<p>O Tá Quanto? mostra um produto de verdade e pergunta quanto ele custa. Você chuta, o preço aparece junto com a loja e a data, e os pontos dependem de quão perto você chegou.</p>
${passos([["Veja o produto", "Foto, nome, categoria e dificuldade. Leia os detalhes: tamanho, versão e quantidade mudam o preço."], ["Chute", "Digite o valor na moeda escolhida e toque em Chutar."], ["Compare", "Você vê o seu chute, o preço real e o link da loja."], ["Siga a rodada", "São 5 produtos por dia. No fim, dá para compartilhar o resultado."]])}
<h2>Os modos</h2>
<h3>Rodada do dia</h3><p>Cinco produtos iguais para todo mundo, misturando fáceis e médios.</p>
<h3>Desafio da semana</h3><p>Um tema fechado, com ranking próprio. Até metade dos itens pode ser difícil.</p>
<h3>Modo livre</h3><p>Você escolhe categorias e dificuldade, inclusive os itens "Absurdos", para quem quer os nichados.</p>
<h3>Duelo</h3><p>Você manda um código para um amigo e os dois chutam os mesmos produtos.</p>
<h3>Relâmpago</h3><p>Um produto só, contra uma pessoa de verdade que esteja procurando partida.</p>
<h3>História do preço</h3><p>Você vê quanto algo custava em um ano e chuta o valor em outro. As histórias completas estão em <a href="/historia-do-preco/">História do preço</a>.</p>
<h2>Dicas para chegar perto</h2><p>Comece por uma referência que você conhece e ajuste pelo tamanho. Compare o preço por quilo ou por litro. Em eletrônicos e perfumes, a marca pesa tanto quanto a especificação.</p>
<h2>Perguntas frequentes</h2>
${FAQ.map(([q, r]) => `<h3>${q}</h3><p>${r}</p>`).join("\n")}
<p><a class="pg-btn" href="/">Jogar</a></p>`,
});

/* ---------- Como conferimos ---------- */
const moedas = [["BRL", "Brasil"], ["USD", "Estados Unidos"], ["JPY", "Japão"], ["EUR", "Portugal"], ["GBP", "Reino Unido"]].map(([c, n]) => {
  const l = json(`data/catalog-${c}.json`), datas = l.map(p => p.collectedAt).sort();
  const dt = s => s.split("-").reverse().join("/");
  return { n, total: l.length, lojas: new Set(l.map(p => p.store)).size, de: dt(datas[0]), ate: dt(datas.at(-1)) };
});
pagina("/como-conferimos-os-precos/", {
  titulo: "Como conferimos os preços", descricao: "De onde vêm os preços do Tá Quanto?, o que significa a data de conferência, como tratamos promoção e como avisar um erro.",
  corpo: `<h1>Como conferimos os preços</h1>
<p>O jogo só faz sentido se o preço for de verdade. Estas são as regras.</p>
${passos([
    ["O preço vem de uma fonte identificada", "Cada produto do catálogo guarda o nome da loja ou da fonte e o link da página consultada. Não usamos preço estimado nem corrigido pela inflação no lugar do preço real."],
    ["Cada preço tem data", "A data de conferência aparece junto da loja. Ela diz quando aquele valor foi visto; não prometemos que ele continue igual hoje."],
    ["Especificação conta", "Tamanho, quantidade, versão e memória fazem parte do produto. Quando há um detalhe que muda o preço, ele aparece antes do chute."],
    ["Promoção é avisada", 'Quando o valor coletado era promocional, o produto leva a observação "preço promocional na loja", também antes do chute.'],
    ["Atualizar é trocar tudo junto", "Quando um preço é revisto, valor, loja, link e data mudam juntos. Se o produto some e não achamos fonte confiável, ele não recebe um preço inventado."],
  ])}
<h2>O catálogo hoje</h2>
<div class="pg-tab"><table><thead><tr><th>País</th><th>Produtos</th><th>Lojas e fontes</th><th>Conferidos entre</th></tr></thead><tbody>${moedas.map(m => `<tr><td>${m.n}</td><td>${num(m.total, 0)}</td><td>${num(m.lojas, 0)}</td><td>${m.de} e ${m.ate}</td></tr>`).join("")}</tbody></table></div>
<h2>E a História do preço?</h2>
<p>Os valores antigos vêm de levantamentos publicados, entre eles Procon-SP com DIEESE, ANCINE, SPTrans e a série de preços da ANP (consultada pelo site Brasil Medido, que a republica). Alguns itens usam catálogos, lojas ou sites especializados. Cada ponto mostra a sua fonte, e preços de épocas diferentes podem ter sido medidos de formas diferentes.</p>
<h2>Achou um erro?</h2>
${passos([["Anote o produto", "Nome como aparece no jogo e o país (moeda)."], ["Mande a prova", "Se puder, o link ou uma foto de onde viu o outro valor."], ["Escreva", '<a href="mailto:taquanto.jogo@gmail.com?subject=Pre%C3%A7o%20errado">taquanto.jogo@gmail.com</a>, com o assunto "Preço errado".']])}
<p class="pg-nota">O Tá Quanto? não vende nada e os links para lojas não são uma recomendação de compra.</p>`,
});

/* ---------- rodapé das páginas antigas + sitemap ---------- */
for (const f of ["index.html", "sobre.html", "contato.html", "privacidade.html", "termos.html", "404.html"]) {
  const s = ler(f), atual = f === "index.html" ? "" : "/" + f;
  if (s.includes('<footer class="site-footer">')) gravar(f, s.replace(/<footer class="site-footer">[\s\S]*?<\/footer>/, () => rodape(atual, true)));
}
const antigas = [["/", HOJE], ["/sobre.html", HOJE], ["/contato.html", HOJE], ["/privacidade.html", "2026-12-29"], ["/termos.html", "2026-12-29"]];
gravar("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...antigas, ...sitemap.sort().map(p => [p, HOJE])].map(([p, d]) => `  <url><loc>${SITE}${p}</loc><lastmod>${d}</lastmod></url>`).join("\n")}
</urlset>
`);
console.log(`${sitemap.length} páginas geradas`);
