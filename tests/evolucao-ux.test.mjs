import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { audit, reviewQueue, ageDays } from "../scripts/precos-revisao.mjs";

const require = createRequire(import.meta.url);
const M = require("../js/modos-core.js");
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");

test("home: rodada do dia em destaque SIMPLES (sem quadradão), outros modos juntos", () => {
  const html = read("index.html"), css = read("css/evolucao.css");
  assert.match(html, /id="tab-daily"[^>]*class="active mode-daily-hero"/);
  assert.match(html, /jogo de hoje · 5 produtos/);
  // Destaque = fileira inteira na altura dos outros botões (60px),
  // NÃO o bloco gigante de 92–104px que o Shi chamou de quadradão.
  assert.match(css, /mode-daily-hero\{grid-column:1\/-1;min-height:60px/);
  assert.doesNotMatch(css, /mode-daily-hero\{[^}]*min-height:(9[0-9]|1[0-9][0-9])px/);
  assert.match(css, /button:not\(\.mode-daily-hero\)\{min-height:58px\}/);
  for (const id of ["tab-weekly", "tab-free", "tab-duel", "tab-flash", "tab-history"])
    assert.ok(html.includes(`id="${id}"`), id); // nenhum modo removido
});

test("moeda/país: bandeirinha discreta no topo, fora do caminho", () => {
  const html = read("index.html");
  assert.ok(!html.includes("currency-box"), "caixa grande de moeda saiu da home");
  const top = html.slice(html.indexOf('<header class="top">'), html.indexOf("</header>"));
  assert.ok(top.includes('class="currency-flag"') && top.includes('id="currency"'));
  for (const v of ["BRL", "USD", "JPY", "EUR", "GBP"])
    assert.ok(top.includes(`value="${v}"`), v);
  assert.match(top, /🇧🇷 R\$/);
});

test("login só depois da 1ª rodada; visitante joga sem cadastro", () => {
  const auth = read("js/auth.js"), app = read("js/app.js");
  assert.match(auth, /hasCompletedDaily/);
  assert.match(auth, /if\(!user && !hasCompletedDaily\(\)\)\{ bar\.innerHTML = ""; return; \}/);
  assert.match(app, /Salva seu foguinho/);
  assert.match(app, /id="daily-login"/);
  assert.match(app, /sem cadastro, sem senha nova/);
});

test("fonte do preço: linha leve e legível antes do chute (sem barra)", () => {
  const app = read("js/app.js"), modos = read("js/modos.js"), css = read("css/evolucao.css");
  assert.match(app, /function sourceSealHtml/);
  assert.match(app, /Valor tirado de: <strong>\$\{esc\(p\.store\)\}<\/strong>/);
  assert.match(app, /\$\{sourceSealHtml\(p\)\}/); // dentro do productCard
  assert.ok(modos.includes("source-seal"), "história/relâmpago também usam a linha de fonte");
  // A informação fica; a BARRA (borda lima + fundo verde) saiu —
  // Shi: "essa barra quadradona tá muito feia".
  assert.match(css, /\.source-seal\{[^}]*background:transparent/);
  assert.doesNotMatch(css, /\.source-seal\{[^}]*border:1px solid/);
  assert.doesNotMatch(css, /\.source-seal\{[^}]*background:#16210a/);
});

test("fim de rodada: próximo passo + contagem pra próxima (fuso SP)", () => {
  const app = read("js/app.js");
  assert.match(app, /next-countdown-time/);
  assert.match(app, /pra próxima rodada do dia/);
  assert.match(app, /id="go-duel"/);
  assert.match(app, /id="go-free"/);
  assert.match(app, /function nextDailyAt/);
  assert.match(app, /spDateKey/); // meia-noite de São Paulo, não do aparelho
  // A chave do dia vira à meia-noite SP: 02:59Z ainda é ontem, 03:00Z é hoje.
  assert.equal(M.spDateKey(new Date("2026-12-22T02:59:00Z")), "2026-12-21");
  assert.equal(M.spDateKey(new Date("2026-12-22T03:00:00Z")), "2026-12-22");
});

test("WhatsApp sem spoiler: quadradinhos e pontos, sem produto/preço", () => {
  const app = read("js/app.js");
  assert.match(app, /Desafiar no WhatsApp \(sem spoiler\)/);
  assert.match(app, /function dailySquares/);
  assert.match(app, /https:\/\/wa\.me\/\?text=/);
  const fn = app.slice(app.indexOf("function whatsappDailyUrl"),
    app.indexOf("function whatsappDailyUrl") + 700);
  assert.ok(!/\.name|priceCents|fmt\(/.test(fn), "nada de produto/preço no texto");
});

test("próxima recompensa: a mais perto, sem Founder/em breve", () => {
  const perto = M.nextReward({ totalPoints: 2400, dailyRounds: 1, bestStreak: 6 });
  assert.equal(perto.title, "Amador");
  assert.equal(perto.missing, 100);
  const zero = M.nextReward({});
  assert.ok(zero && zero.title !== "Founder" && zero.title !== "Estrela Premiada");
  const modos = read("js/modos.js");
  assert.match(modos, /Próxima recompensa/);
  assert.match(modos, /next-reward/);
});

test("relâmpago vazio tem saída pra duelo e livre (sem robô)", () => {
  const modos = read("js/modos.js");
  assert.match(modos, /waited >= 20/);
  assert.match(modos, /Chamar amigo no duelo com código/);
  assert.match(modos, /Jogar modo livre enquanto isso/);
  assert.match(modos, /sem robô/);
});

test("revanche de duelo: novo duelo contra o mesmo adversário + histórico", () => {
  const app = read("js/app.js");
  assert.match(app, /🔁 Revanche contra/);
  assert.match(app, /async function startRematch/);
  assert.match(app, /renderDuelWaiting\(nd,"creator",next\)/);
  assert.match(app, /Histórico contra/);
  assert.match(app, /id="duel-new"/); // criar outro duelo continua existindo
});

test("rotina de preços: auditoria valida e enfileira, nunca inventa", () => {
  assert.equal(ageDays("2026-11-21", "2026-12-22"), 31);
  const r = audit({ today: "2026-12-22", olderThanDays: 30 });
  assert.equal(r.total, 770);
  assert.deepEqual(r.problems, []); // cadastro limpo (https, slug, foto…)
  assert.equal(r.queue.length, 2); // só os 2 de 21/11 vencidos
  assert.ok(r.queue.every((p) => p.ageDays >= 30));
  const fila = reviewQueue(
    [{ slug: "b", difficulty: "dificil", collectedAt: "2026-01-01" },
     { slug: "a", difficulty: "facil", collectedAt: "2026-01-01" },
     { slug: "c", difficulty: "facil", collectedAt: "2026-12-20" }],
    { today: "2026-12-22", olderThanDays: 30 });
  assert.deepEqual(fila.map((p) => p.slug), ["a", "b"]); // fácil primeiro
  const script = read("scripts/precos-revisao.mjs");
  assert.ok(!/writeFileSync/.test(script), "script nunca escreve nos catálogos");
  assert.ok(existsSync(new URL("../docs/atualizacao-precos.md", import.meta.url)));
  assert.match(read("docs/atualizacao-precos.md"), /nunca inventar/);
});
