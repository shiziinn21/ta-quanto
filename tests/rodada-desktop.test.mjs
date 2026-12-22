/* Rodada no desktop/tablet (pacote 22/12, pedidos do Shi):
   1) o card da rodada (foto, nome, specs, fonte, R$?, campo, Chutar)
      cabe na altura visível em telas desktop BAIXAS (600–800px
      úteis) até ultrawide — modelo de orçamento de altura sobre as
      constantes reais do css/rodada.css, nos 6 modos;
   2) ranking "Hoje" sem duplicata de visitante (3.616 repetido);
   3) placeholder de nick neutro (nada de "Ex.: Shi");
   4) login automático Google One Tap implementado (ativação
      depende da credencial OAuth — 401 conhecido);
   5) avatar de visitante = logo "?" lima, não a letra "V";
   6) seletor de ícone com prévia + Salvar/Cancelar fixos.
   Sem navegador: modelo + invariantes estruturais, como os demais. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const rodada = read("css/rodada.css");
const index = read("index.html");
const app = read("js/app.js");
const modosJs = read("js/modos.js");
const auth = read("js/auth.js");
const perfil = read("js/perfil.js");
const perfilCss = read("css/perfil.css");
const perfilSql = read("supabase/schema-perfil.sql");
const authSql = read("supabase/schema-auth.sql");

function lines(str, width, font, avg = 0.52){
  return Math.max(1, Math.ceil((String(str).length * font * avg) / Math.max(60, width)));
}

/* ---------- 1) Estrutura do layout novo ---------- */
test("rodada.css entra depois do evolucao.css e guarda a paisagem do celular", () => {
  assert.ok(index.indexOf("css/rodada.css") > index.indexOf("css/evolucao.css"),
    "rodada.css precisa vencer os empates de especificidade");
  const guards = rodada.match(/min-height:501px/g) || [];
  assert.ok(guards.length >= 4, "toda media do rodada.css foge da paisagem <=500px do mobile.css");
});

test("durante o chute o topo compacta e a foto sai do float sem distorcer", () => {
  assert.match(rodada, /body:has\(#screen \.guess-box\) \.hero,?\s*\n?\s*body:has\(#screen \.guess-box\) #auth-bar\{display:none\}/);
  assert.match(rodada, /body:has\(#screen \.guess-box\) nav\.modes\{display:flex/);
  const pimg = rodada.match(/\.p-head \.pimg\{([^}]*)\}/)[1];
  assert.match(pimg, /float:none/);
  assert.match(pimg, /object-fit:contain/);
  assert.match(pimg, /aspect-ratio:1\/1/);
  assert.match(pimg, /max-height:calc\(100svh - \d+px\)/, "foto com teto de altura");
  assert.match(pimg, /width:clamp\(120px,36%,330px\)/, "foto limitada por largura também");
  assert.doesNotMatch(rodada, /\.card:has\(\.guess-box\)\{[^}]*max-height/,
    "card sem max-height: passar uns px rola a página, nunca corta o botão");
  assert.match(rodada, /\.guess-box input\[type=text\]\{\s*width:100%/);
  assert.match(rodada, /@media\(min-width:700px\) and \(min-height:501px\) and \(max-height:640px\)[\s\S]*?\.bigq\{display:none\}/,
    "tela bem baixa esconde o R$? gigante (o rótulo do campo fica)");
});

test("desktop >=1024px: preço mora na coluna direita, sem bloco embaixo", () => {
  const wide = rodada.slice(rodada.indexOf("Desktop largo"));
  assert.match(wide, /@media\(min-width:1024px\) and \(min-height:501px\)\{/);
  assert.match(wide, /\.card:has\(\.guess-box\)\{display:grid;\s*grid-template-columns:minmax\(0,36%\) minmax\(0,1fr\)/,
    "card vira grade: foto à esquerda, resto à direita");
  assert.match(wide, /\.p-head\{display:contents\}/,
    "p-head transparente pra foto e infos entrarem na grade do card");
  assert.match(wide, /\.p-head \.pimg\{grid-column:1;\s*grid-row:span 3;width:100%;max-width:330px\}/,
    "foto na coluna 1 atravessando as linhas da direita");
  assert.match(wide, /:has\(\.history-then\) \.p-head \.pimg\{\s*grid-row:span 5;width:100%\}/,
    "história: foto atravessa origem + pergunta + R$? + chute");
  for(const sel of [".p-info", ".history-then", ".history-q", ".bigq", ".guess-box"])
    assert.match(wide, new RegExp(sel.replace(".", "\\.") + ",?\\s*\\n?[^}]*grid-column:2"),
      `${sel} na coluna direita`);
  assert.match(wide, /\.guess-box\{grid-column:2\}/);
  assert.match(wide, />\.flash-vs\{grid-column:1\/-1\}/,
    "relâmpago: o versus continua na largura toda, acima das colunas");
  assert.doesNotMatch(wide, /object-fit:(cover|fill)/, "foto nunca distorce na grade");
});

/* ---------- 1b) Orçamento de altura desktop ---------- */
const tierOf = h => h > 820 ? "base" : h > 700 ? "A" : h > 640 ? "B" : "C";
function mainWidth(vw){
  if(vw < 1024) return Math.min(720, vw) - 48;
  const wrap = vw >= 2300 ? 1360 - 80 : vw >= 1700 ? 1280 - 64 : Math.min(1180, vw) - 64;
  const side = vw >= 2300 ? 440 + 44 : vw >= 1700 ? 420 + 40 : vw >= 1280 ? 400 + 36 : 330 + 30;
  return wrap - side;
}
function nameFont(vw, tier){
  if(tier === "A") return 26;
  if(tier === "B") return 24;
  if(tier === "C") return 22;
  return vw >= 1280 ? 32 : vw >= 1024 ? 29 : 28;
}
function cardModel(vw, vh, mode){
  const tier = tierOf(vh);
  const padV = { base: 40, A: 32, B: 28, C: 28 }[tier];
  const padH = { base: 44, A: 40, B: 36, C: 36 }[tier];
  const gap = tier === "B" || tier === "C" ? 18 : 22;
  const inner = mainWidth(vw) - padH;
  const chrome = tier === "B" || tier === "C" ? 124 : 134; // wrap + header + abas compactas
  const meta = lines("Produto 3 de 5 · Dificuldade média", inner, 13) * 18;
  const dots = tier === "base" ? 22 : 0; // tiers A/B/C escondem as bolinhas
  const K = { base: 470, A: 440, B: 430, C: 415 }[tier];
  const pct = mode === "historia"
    ? { base: 0.36, A: 0.30, B: 0.28, C: 0.28 }[tier]
    : { base: 0.36, A: 0.36, B: 0.32, C: 0.32 }[tier];
  const S = Math.min(Math.max(120, pct * inner), 330);
  let boxH = Math.min(S, vh - K);
  if(mode === "historia" && tier === "C") boxH = Math.min(S, vh - 440);
  const infoW = inner - S - gap;
  const nf = nameFont(vw, tier);
  const nameH = lines("Smart TV Crystal 4K Samsung 50 polegadas DU8000", infoW, nf, 0.55) * nf * 1.2 + 14;
  let infoH = 20 + nameH;
  if(mode === "historia"){
    const qf = { base: 22, A: 20, B: 18, C: 18 }[tier];
    infoH += qf * 1.2 + 6;
  } else {
    const srcF = tier === "B" || tier === "C" ? 12.5 : 14;
    infoH += lines("Preço do modelo 512GB — muda com o armazenamento.", infoW, srcF) * srcF * 1.45;
    const sealF = tier === "B" || tier === "C" ? 12.5 : 13.5;
    infoH += lines("Valor tirado de: Amazon.com.br · conferido em 21/11/2026", infoW, sealF) * sealF * 1.4 + 16;
  }
  const headH = Math.max(boxH, infoH);
  const bigq = { base: 70, A: 48, B: 48, C: 0 }[tier];
  const guess = { base: 173, A: 161, B: 155, C: 151 }[tier];
  let extra = 0;
  if(mode === "flash") extra = { base: 108, A: 88, B: 84, C: 84 }[tier];
  if(mode === "historia"){
    const price = { base: 35, A: 29, B: 28, C: 24 }[tier];
    const pad = { base: 20, A: 16, B: 16, C: 12 }[tier];
    const marg = { base: 20, A: 16, B: 16, C: 16 }[tier];
    const seal = lines("Valor tirado de: Amazon.com.br · conferido em 21/11/2026", inner - 24, 13.5) * 19 + 22;
    extra = pad + 17 + price + seal + marg;
  }
  if(vw >= 1024){
    /* Grade >=1024px: foto na coluna 1; infos + (origem) + R$? +
       chute empilham na coluna 2 — a altura é o MAIOR dos dois
       lados, não a soma. O versus do relâmpago é linha própria. */
    const right = infoH + extra + bigq + guess;
    const flashRow = mode === "flash" ? extra : 0;
    const rightCol = mode === "flash" ? infoH + bigq + guess : right;
    return { total: padV + meta + dots + flashRow + Math.max(boxH, rightCol),
      budget: vh - chrome, tier };
  }
  return { total: padV + meta + dots + headH + extra + bigq + guess, budget: vh - chrome, tier };
}

const VIEWPORTS = [
  [700, 900], [768, 1024], [800, 600], [820, 1180],
  [1024, 600], [1024, 640], [1024, 768], [1152, 864],
  [1280, 720], [1280, 800], [1366, 640], [1366, 700], [1366, 768],
  [1440, 900], [1536, 864], [1600, 900], [1920, 1080], [2560, 1440]
];
const MODES = ["diaria", "livre", "duelo", "semanal", "flash", "historia"];
for(const mode of MODES){
  test(`orçamento desktop: modo ${mode} cabe sem rolagem em todas as alturas`, () => {
    for(const [vw, vh] of VIEWPORTS){
      const { total, budget, tier } = cardModel(vw, vh, mode);
      assert.ok(total <= budget,
        `${mode} em ${vw}x${vh} (tier ${tier}): card ${Math.round(total)}px > orçamento ${budget}px`);
    }
  });
}

test("alturas desktop baixas (600–800 úteis) estão cobertas pelo modelo", () => {
  const low = VIEWPORTS.filter(([, h]) => h >= 600 && h <= 800);
  assert.ok(low.length >= 6, "a faixa que cortava no print do Shi precisa de cobertura");
});

/* ---------- 2) Ranking sem duplicata de visitante ---------- */
test("dedupeRankingRows colapsa nome+pontos repetidos e mantém o resto", () => {
  const src = app.match(/function dedupeRankingRows\(rows\)\{[\s\S]*?\n\}/);
  assert.ok(src, "função pura de dedupe existe no app.js");
  const fn = vm.runInNewContext(src[0] + "\n;dedupeRankingRows;", {});
  const rows = [
    { name: "Jogador anônimo", score: 3616 },
    { name: "Jogador anônimo", score: 3616 },
    { name: "Jogador anônimo", score: 3616 },
    { name: "Jogador anônimo", score: 2000 },
    { name: "Shiziinn", score: 3616 },
    { name: "Shiziinn", score: 3616 }
  ];
  /* JSON round-trip: objetos do vm têm outro protótipo */
  assert.deepEqual(JSON.parse(JSON.stringify(fn(rows))), [
    { name: "Jogador anônimo", score: 3616 },
    { name: "Jogador anônimo", score: 2000 },
    { name: "Shiziinn", score: 3616 }
  ]);
});

test("envio do resultado do dia é idempotente (clique repetido não insere)", () => {
  const s0 = app.indexOf("async function submitDailyToRanking");
  const submit = app.slice(s0, app.indexOf("\n}\n", s0));
  assert.match(submit, /dailySubmitBusy/, "trava de envio em andamento");
  assert.match(submit, /daily_sent_/, "marca persistente por moeda+dia");
  assert.ok(submit.indexOf("store.set(sentKey") > -1 &&
    submit.indexOf("store.set(sentKey") < submit.indexOf('sb("daily_results"'),
    "a marca é gravada ANTES do POST (recarregar não reenvia)");
  assert.match(submit, /store\.set\(sentKey, 0\)/, "falha no envio libera a marca pra tentar de novo");
  const dailyStart = app.indexOf("function renderDaily()");
  assert.ok(app.indexOf("let finished = false;", dailyStart) > dailyStart,
    "renderDaily declara a trava de fim");
  assert.ok(/if\(finished\) return;\s*finished = true;/.test(app.slice(dailyStart)),
    "o ramo de fim da rodada roda uma vez só por tela");
  assert.match(app, /dedupeRankingRows\(rows\)/, "render do ranking dedupa o servidor");
  assert.match(app, /function pushLocalRankingOnce\(/, "fallback local também é uma vez só");
  const weeklyStart = modosJs.indexOf("function playWeekly(");
  assert.ok(/if\(finished\) return;\s*finished = true;/.test(modosJs.slice(weeklyStart)),
    "semana idem");
});

test("banco: view do dia colapsa visitante e índice único impede a cópia", () => {
  for(const sql of [perfilSql, authSql]){
    assert.match(sql, /select distinct player_name, currency, play_date, score[\s\S]*?where user_id is null/,
      "ranking_daily mostra UMA linha por nome+pontos de visitante");
  }
  assert.match(perfilSql, /daily_results_guest_once_idx/);
  assert.match(perfilSql, /on public\.daily_results \(player_name, currency, play_date, score\)\s*where user_id is null/);
});

/* ---------- 3) Placeholder de nick neutro ---------- */
test("placeholder de nick não é mais o nick do Shi", () => {
  for(const src of [app, modosJs])
    assert.ok(!src.includes('placeholder="Ex.: Shi"'), "nada de Ex.: Shi");
  assert.ok(app.includes('placeholder="Ex.: ChuteCerto"'), "duelo com exemplo neutro");
  assert.equal((modosJs.match(/placeholder="Ex\.: ChuteCerto"/g) || []).length, 2,
    "perfil e relâmpago com exemplo neutro");
});

/* ---------- 4) One Tap ---------- */
test("login automático: One Tap + signInWithIdToken, silencioso e com saída", () => {
  assert.match(auth, /accounts\.google\.com\/gsi\/client/);
  assert.match(auth, /google\.accounts\.id\.initialize\(\{\s*client_id: GOOGLE_CLIENT_ID,\s*auto_select: true/);
  assert.match(auth, /signInWithIdToken\(\{\s*provider: "google", token: resp\.credential \}\)/);
  assert.match(auth, /923953788217-s886d7ac7r17lrs721523kjf875vtumo\.apps\.googleusercontent\.com/,
    "Client ID público do projeto ta-quanto no fallback");
  assert.match(auth, /if\(!user\) initOneTap\(\);/, "só tenta com a pessoa deslogada");
  assert.match(auth, /sessionStorage\.setItem\("tq_onetap_off","1"\)/,
    "quem clica em Sair não é logado de novo na sessão");
  assert.match(auth, /Entrar com Google/, "o botão manual continua existindo");
});

/* ---------- 5) Avatar de visitante = logo ---------- */
test("placeholder de visitante é o ? lima da logo, não a letra", () => {
  assert.match(perfil, /tq-avatar-logo/);
  assert.match(perfil, /opts\.guest \|\| name === "Jogador anônimo"/,
    "anônimo do ranking também ganha a logo");
  assert.match(perfil, /guest: !logged && !currentIcon\(\)/, "meu avatar: visitante sem ícone = logo");
  assert.match(perfilCss, /\.tq-avatar-logo\{background:var\(--bg\);border:2px solid var\(--lime\);color:var\(--lime\)/);
});

/* ---------- 6) Salvar do ícone sempre visível ---------- */
test("seletor de ícone: prévia + Salvar/Cancelar numa barra fixa no topo", () => {
  const picker = perfil.match(/function pickerHtml\(stats\)\{[\s\S]*?\n  \}/)[0];
  const bar = picker.indexOf("icon-picker-bar");
  const grid = picker.indexOf("icon-grid");
  const save = picker.indexOf('id="icon-save"');
  assert.ok(bar > -1 && save > bar && save < grid,
    "Salvar mora na barra, antes da grade (não no fim dela)");
  assert.equal((perfil.match(/id="icon-save"/g) || []).length, 1,
    "um Salvar só no arquivo inteiro (o do fim da grade saiu)");
  assert.match(perfilCss, /\.icon-picker-bar\{position:sticky;top:-1px/,
    "a barra gruda no topo da área que rola (painel e cardzinho)");
  assert.match(perfilCss, /\.profile-pop \.icon-picker-bar \.icon-preview\{flex-direction:row/,
    "no cardzinho a prévia da barra é compacta");
});
