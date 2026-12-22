import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");

/* Shi (22/12): clicou em começar e a página "ia lá pra baixo";
   chutou e a página "pulava lá pra cima" — tinha que descer de
   novo pra ver o resultado. A rodada virou ÂNCORA: trocar a tela
   dentro de #screen recoloca o card novo no mesmo topo visual,
   na hora, sem animação — começo, revelação e próximo produto. */

test("âncora: observador em #screen recoloca o card no mesmo topo", () => {
  const app = read("js/app.js");
  assert.match(app, /function tqApplyAnchor\(\)/);
  assert.match(app, /function tqTrackCardTop\(\)/);
  assert.match(app, /new MutationObserver\(/);
  assert.match(app, /\.observe\(scr, \{childList:true\}\)/);
  // Recoloca somando o delta ao scroll atual, sem scrollIntoView.
  assert.match(app, /tqScrollToInstant\(window\.scrollY \+ delta\)/);
  assert.doesNotMatch(app, /scrollIntoView/,
    "nada de scrollIntoView no fluxo da rodada (era ele que puxava a tela)");
});

test("âncora: rolagem programada é instantânea, nunca deslize suave", () => {
  const app = read("js/app.js");
  assert.match(app, /function tqScrollToInstant\(y\)/);
  assert.match(app, /behavior:"instant"/);
  // alignGuessCard e o handler do visualViewport usam o helper.
  assert.ok((app.match(/tqScrollToInstant\(window\.scrollY \+ delta\)/g) || []).length >= 3,
    "alinhamento do chute + teclado + âncora, todos instantâneos");
  const style = read("css/style.css");
  assert.match(style, /html\{scroll-behavior:auto\}/);
  assert.doesNotMatch(style, /scroll-behavior:smooth/,
    "smooth global fazia foco/troca de tela virar deslize visível");
});

test("âncora: no celular o card nunca começa lá embaixo (faixa 0–76px)", () => {
  const app = read("js/app.js");
  assert.match(app, /matchMedia\("\(max-width:1023px\)"\)/);
  assert.match(app, /target = Math\.max\(0, Math\.min\(target, 76\)\)/);
});

test("âncora: reconfere após o teclado fechar, sem brigar com rolagem manual", () => {
  const app = read("js/app.js");
  assert.match(app, /tqAnchorExpectedY/);
  assert.match(app, /Math\.abs\(window\.scrollY - tqAnchorExpectedY\) <= 2/);
});

test("visual leve: fileira de modos durante o chute vira pílula, não quadradinho", () => {
  const evo = read("css/evolucao.css"), rodada = read("css/rodada.css");
  assert.match(evo, /body:has\(#screen \.guess-box\) nav\.modes button\{border-radius:999px\}/);
  assert.match(rodada, /body:has\(#screen \.guess-box\) nav\.modes button\{[^}]*border-radius:999px/);
});

test("visual leve: caixas de fim de rodada sem borda lima pesada", () => {
  const evo = read("css/evolucao.css");
  assert.match(evo, /\.next-countdown\{[^}]*border:1px solid var\(--line\)/);
  assert.doesNotMatch(evo, /\.next-countdown\{[^}]*dashed/);
  assert.match(evo, /\.next-reward\{[^}]*border:1px solid var\(--line\)/);
  assert.doesNotMatch(evo, /\.next-reward\{[^}]*background:#101a05/);
});

test("visual leve: barra do seletor de ícone grudada, mas sem laje", () => {
  const perfil = read("css/perfil.css");
  // Continua sticky (Salvar visível sem rolar — função aprovada)…
  assert.match(perfil, /\.icon-picker-bar\{position:sticky;top:-1px/);
  // …mas transparente e sem borda embaixo.
  assert.match(perfil, /\.icon-picker-bar\{[^}]*background:transparent/);
  assert.match(perfil, /\.icon-picker-bar\{[^}]*border-bottom:0/);
});
