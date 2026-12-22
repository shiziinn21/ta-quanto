// Auditoria tablet/desktop/ultrawide (22/12): análise estática de CSS
// + simulação da matemática de layout nas larguras do escopo.
// Sem headless: as constantes são extraídas do próprio polish.css,
// então se alguém mudar um breakpoint/teto, a conta muda junto.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = (f) => readFileSync(new URL("../css/" + f, import.meta.url), "utf8");
const polish = css("polish.css");
const modos = css("modos.css");
const mobile = css("mobile.css");
const style = css("style.css");
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");

const marker = "Tablet / desktop / ultrawide (auditoria 22/12)";
// seção delimitada pela última regra dela (outras frentes anexam depois)
let audit = polish.slice(polish.indexOf(marker));
const auditEnd = audit.indexOf("body .streak-overlay{align-items:flex-start}");
assert.ok(auditEnd > -1, "fim da seção da auditoria");
audit = audit.slice(0, auditEnd + 60);
assert.ok(audit.length > 1000, "seção da auditoria existe no polish.css");

test("escopo: seção da auditoria só mexe em >=700px, mobile intacto", () => {
  // nenhuma media query da seção alcança <=699px (max-width de regra,
  // tipo teto do botão, não conta: só os prelúdios @media)
  for (const prelude of audit.match(/@media\([^)]*\)/g) || []) {
    const max = prelude.match(/max-width:(\d+)px/);
    assert.ok(!max || Number(max[1]) >= 1023, prelude);
    assert.match(prelude, /min-width:(700|1024|1280|1700|2300)px/);
  }
  assert.match(mobile, /@media\(max-width:699px\)/);
  // identidade Lima 4 intocada: nenhuma cor nova na seção
  assert.doesNotMatch(audit, /#[0-9a-f]{3,8}\b/i);
  assert.match(style, /--lime:#b4ff39/);
});

test("causa 1: tablet 700-1023 tem foto ao lado das infos (não 630px empilhada)", () => {
  assert.match(audit, /@media\(min-width:700px\) and \(max-width:1023px\)\{[^}]*\.p-head\{display:flex/);
  assert.match(audit, /\.p-head \.pimg\{flex:0 0 40%;width:40%;aspect-ratio:1\/1/);
  assert.match(audit, /\.p-info\{flex:1;min-width:0\}/);
});

test("causa 3: preço revelado volta a 56px no desktop (clamp tardio desfeito)", () => {
  const clampAt = polish.indexOf(".reveal .price{font-size:clamp");
  const fixAt = polish.indexOf(".reveal .price{font-size:56px}", clampAt);
  assert.ok(clampAt > -1 && fixAt > clampAt, "regra de 56px depois do clamp");
});

test("causa 4: abas do desktop vencem o modos.css (carrega depois do polish)", () => {
  assert.ok(index.indexOf("css/polish.css") < index.indexOf("css/modos.css"),
    "ordem de carga confirmada: polish antes de modos");
  assert.match(modos, /@media\(min-width:700px\)\{nav\.modes\{[^}]*\}nav\.modes button\{font-size:13px\}\}/);
  // seletor mais específico que o de modos.css, nos dois degraus
  assert.match(audit, /\.col-main nav\.modes button\{font-size:14px/);
  assert.match(audit, /\.col-main nav\.modes button\{font-size:15px/);
});

test("causa 5: só o ranking gruda; coluna lateral inteira não é sticky", () => {
  assert.match(audit, /\.col-side\{position:static;align-self:stretch\}/);
  assert.match(audit, /#ranking-card\{position:sticky;top:24px/);
  // paisagem baixa: ranking alcançável e hero compacto
  assert.match(audit, /@media\(min-width:1024px\) and \(max-height:640px\)\{[^}]*#ranking-card\{max-height:calc\(100dvh - 32px\);overflow-y:auto\}/);
  assert.match(audit, /@media\(min-width:1024px\) and \(max-height:820px\)/);
  // painel do foguinho: topo alcançável em tela baixa
  assert.match(audit, /body \.streak-overlay\{align-items:flex-start\}/);
});

test("hover só com mouse, active/hover nunca em desabilitado, disabled visível", () => {
  assert.match(polish, /@media\(hover:hover\) and \(pointer:fine\)\{[^}]*\.btn:not\(:disabled\):hover/);
  assert.doesNotMatch(polish, /nav\.modes button:hover/);
  assert.doesNotMatch(polish, /\.chip:hover/);
  assert.match(polish, /\.auth-btn:not\(:disabled\):active/);
  assert.match(audit, /input:disabled,\.auth-btn:disabled\{opacity:\.55;cursor:not-allowed\}/);
  // foco de teclado continua global
  assert.match(polish, /button:focus-visible[^}]*outline:3px solid var\(--lime\)/);
});

// --- Simulação de layout com as constantes reais do CSS ---
function num(re, src = polish) {
  const m = src.match(re);
  assert.ok(m, "constante não encontrada: " + re);
  return Number(m[1]);
}
const tiers = {
  tabletWrap: num(/@media\(min-width:700px\)\{\s*\.wrap\{max-width:(\d+)px;padding:28px (\d+)px/),
  tabletPad: num(/@media\(min-width:700px\)\{\s*\.wrap\{max-width:\d+px;padding:28px (\d+)px/),
  deskWrap: num(/@media\(min-width:1024px\)\{\s*\.wrap\{max-width:(\d+)px;padding:30px (\d+)px/),
  deskPad: num(/@media\(min-width:1024px\)\{\s*\.wrap\{max-width:\d+px;padding:30px (\d+)px/),
  sideNarrow: num(/grid-template-columns:(\d+)px minmax\(0,1fr\);gap:30px/),
  sideBase: num(/grid-template-columns:(\d+)px minmax\(0,1fr\);gap:36px/),
  sideWide: num(/grid-template-columns:(\d+)px minmax\(0,1fr\);gap:40px/),
  sideUltra: num(/grid-template-columns:(\d+)px minmax\(0,1fr\);gap:44px/),
  wrapWide: num(/@media\(min-width:1700px\)\{\s*\.wrap\{max-width:(\d+)px\}/),
  wrapUltra: num(/@media\(min-width:2300px\)\{\s*\.wrap\{max-width:(\d+)px;padding-inline:(\d+)px\}/),
  padUltra: num(/@media\(min-width:2300px\)\{\s*\.wrap\{max-width:\d+px;padding-inline:(\d+)px\}/),
};

function layout(vw) {
  if (vw < 700) return { mode: "mobile (outra frente)" };
  if (vw < 1024) {
    const inner = Math.min(tiers.tabletWrap, vw) - 2 * tiers.tabletPad;
    return { inner, main: inner, modeCol: (inner - 50) / 6, img: 0.4 * (inner - 40) };
  }
  const wrap = vw >= 2300 ? tiers.wrapUltra : vw >= 1700 ? tiers.wrapWide : tiers.deskWrap;
  const pad = vw >= 2300 ? tiers.padUltra : tiers.deskPad;
  const inner = Math.min(wrap, vw) - 2 * pad;
  const [side, gap] = vw >= 2300 ? [tiers.sideUltra, 44]
    : vw >= 1700 ? [tiers.sideWide, 40]
    : vw >= 1280 ? [tiers.sideBase, 36]
    : [tiers.sideNarrow, 30];
  const main = inner - side - gap;
  const cardPad = vw >= 2300 ? 32 : vw < 1280 ? 24 : 28;
  const cardInner = main - 2 * cardPad;
  const imgPct = vw < 1280 ? 0.40 : 0.44;
  const imgGap = vw < 1280 ? 24 : 28;
  const img = imgPct * cardInner;
  return {
    inner, main, modeCol: (main - 50) / 6, img,
    rightCol: cardInner - img - imgGap,
    margin: (vw - Math.min(wrap, vw)) / 2,
  };
}

test("matemática de layout: 768/820/1024/1280/1366/1440/1536/1920/2560/3440", () => {
  for (const vw of [768, 820, 1024, 1280, 1366, 1440, 1536, 1920, 2560, 3440]) {
    const l = layout(vw);
    // sem rolagem horizontal por construção: conteúdo <= viewport
    assert.ok(l.inner <= vw, `${vw}: inner ${l.inner}`);
    // abas de modo legíveis (antes: 79px em 1024)
    assert.ok(l.modeCol >= 90, `${vw}: aba ${l.modeCol.toFixed(0)}px`);
    if (vw >= 1024) {
      // coluna do jogo nunca menor que no tablet de forma absurda
      assert.ok(l.main >= 600, `${vw}: main ${l.main}`);
      // nome/chute ao lado da foto com largura útil (antes: 234px em 1024)
      assert.ok(l.rightCol >= 300, `${vw}: coluna do chute ${l.rightCol.toFixed(0)}px`);
      // foto proporcional, sem dominar o card
      assert.ok(l.img >= 200 && l.img <= 340, `${vw}: foto ${l.img.toFixed(0)}px`);
    }
  }
  // ultrawide: teto em degraus, conteúdo não estica nem some
  assert.equal(layout(1920).inner, tiers.wrapWide - 2 * tiers.deskPad);
  assert.equal(layout(2560).inner, tiers.wrapUltra - 2 * tiers.padUltra);
  assert.equal(layout(3440).inner, layout(2560).inner);
  // 1024 não regride em relação ao tablet (672 -> main >= 600, abas >= 90)
  assert.ok(layout(1024).main >= layout(820).main - 72);
});

test("zoom: larguras efetivas caem em degraus sãos, sem largura fixa mínima", () => {
  // 1280@150%=853 (tablet), 1920@200%=960 (tablet), 2560@200%=1280 (desktop)
  for (const eff of [853, 960, 1280, 700, 1024]) {
    const l = layout(eff);
    assert.ok(l.modeCol >= 90, `efetivo ${eff}: aba ${l.modeCol.toFixed(0)}px`);
  }
  // nenhum min-width fixo grande nas regras da seção (quebraria
  // zoom/rolagem); os min-width das próprias media queries não contam
  const rulesOnly = audit.replace(/@media\([^)]*\)/g, "");
  assert.doesNotMatch(rulesOnly, /min-width:\s*[4-9]\d\dpx/);
});
