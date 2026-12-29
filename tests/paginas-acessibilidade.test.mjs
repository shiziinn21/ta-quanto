import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = f => readFileSync(join(root, f), "utf8");
const INTERNAS = ["sobre.html", "contato.html", "privacidade.html", "termos.html"];
const TODAS = [...INTERNAS, "404.html", "index.html"];

test("páginas internas: estrutura, skip-link, rodapé e links válidos", () => {
  for (const f of INTERNAS) {
    const html = read(f);
    assert.match(html, /<html lang="pt-BR">/, f);
    assert.match(html, /name="viewport" content="width=device-width,initial-scale=1"/, f);
    assert.equal((html.match(/<h1[ >]/g) || []).length, 1, `${f} um h1`);
    assert.ok(html.includes('class="skip-link" href="#conteudo"'), `${f} skip-link`);
    assert.ok(html.includes('<main class="prose" id="conteudo" tabindex="-1">'), `${f} main alvo`);
    assert.ok(!/style="font-size:34px/.test(html), `${f} h1 sem inline`);
    // logo tá quanto? com ? verde (b) e e-mail oficial no rodapé
    assert.ok(html.includes('tá quanto<b>?</b>'), `${f} logo`);
    assert.ok(html.includes('href="mailto:taquanto.jogo@gmail.com"'), `${f} e-mail`);
    assert.ok(html.includes(`<a href="${f}" aria-current="page">`), `${f} aria-current`);
    for (const href of html.matchAll(/href="([^"#]+)"/g)) {
      const h = href[1];
      if (/^(https?:|mailto:)/.test(h)) continue;
      const alvo = h === "./" ? "index.html" : h.replace(/^\//, "");
      assert.ok(existsSync(join(root, alvo)), `${f} link quebrado ${h}`);
    }
  }
});

test("ordem de títulos sem pulo (h1 -> h3) em todas as páginas", () => {
  for (const f of TODAS) {
    const niveis = [...read(f).matchAll(/<h([1-6])[ >]/g)].map(m => Number(m[1]));
    assert.equal(niveis[0], 1, `${f} começa em h1`);
    for (let i = 1; i < niveis.length; i++)
      assert.ok(niveis[i] <= niveis[i - 1] + 1, `${f} pulo h${niveis[i - 1]}->h${niveis[i]}`);
  }
});

test("404: autossuficiente, foco visível, alvos >= 44px, links absolutos", () => {
  const html = read("404.html");
  assert.match(html, /name="robots" content="noindex,follow"/);
  assert.ok(!/<link rel="stylesheet"/.test(html), "404 sem CSS externo (rápida mesmo com rota quebrada)");
  assert.ok(html.includes('class="skip-link" href="#conteudo"'));
  assert.ok(html.includes('<main id="conteudo" tabindex="-1">'));
  assert.ok(html.includes("a:focus-visible{outline:3px solid var(--lime)"));
  assert.ok(html.includes("footer a{") && html.includes("min-height:44px"), "links do rodapé 44px");
  assert.ok(html.includes('href="mailto:taquanto.jogo@gmail.com"'));
  assert.ok(html.includes("prefers-reduced-motion:reduce"));
  for (const href of html.matchAll(/href="(\/[^"]*)"/g)) {
    const alvo = href[1] === "/" ? "index.html" : href[1].slice(1);
    assert.ok(existsSync(join(root, alvo)), `404 link quebrado ${href[1]}`);
  }
});

// Contraste WCAG AA calculado da paleta Lima 4 (texto normal >= 4.5)
function lum(hex) {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map(i => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contraste = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test("contraste AA da paleta (texto sobre preto/painel e lima)", () => {
  const pares = [
    ["#ffffff", "#000000"], ["#9a9a9a", "#000000"], ["#9a9a9a", "#111111"],
    ["#9a9a9a", "#1a1a1a"], ["#d8d8d8", "#000000"], ["#b4ff39", "#000000"],
    ["#b4ff39", "#111111"], ["#0d1a00", "#b4ff39"], ["#8a8a8a", "#000000"],
    ["#8f8f8f", "#000000"], // placeholder
    ["#ff9a9a", "#111111"], ["#ff7a7a", "#111111"], // avisos/erros
    ["#ffd23f", "#3a2b00"], // banner offline
    ["#ff7847", "#111111"], ["#7ac7ff", "#111111"], // termômetro
  ];
  for (const [fg, bg] of pares)
    assert.ok(contraste(fg, bg) >= 4.5, `${fg} sobre ${bg} = ${contraste(fg, bg).toFixed(2)}`);
});

test("foco visível, reduced-motion e alvos de toque no CSS global", () => {
  const polish = read("css/polish.css");
  assert.ok(polish.includes("a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible"));
  assert.ok(polish.includes("@media(prefers-reduced-motion:reduce)"));
  for (const sel of [".chip{min-height:44px}", ".rank-tabs button{min-height:44px}",
                     ".footer-col a{min-height:44px"])
    assert.ok(polish.includes(sel), sel);
  assert.ok(polish.includes(".prose a,.source a{text-decoration:underline"),
    "link em parágrafo não é só cor");
  const style = read("css/style.css");
  assert.ok(style.includes("color-scheme:dark"), "controles nativos escuros");
  assert.ok(style.includes("::placeholder{color:#8f8f8f;opacity:1}"));
});

test("CLS: reserva da barra de login, banner fixo, imagem com dimensões", () => {
  assert.ok(read("css/auth.css").includes("@media(min-width:700px){#auth-bar{min-height:74px}}"),
    "auth-bar reserva altura no desktop");
  assert.ok(read("css/polish.css").includes(".net-banner{position:fixed"),
    "banner offline não empurra a página");
  for (const f of ["js/app.js", "js/modos.js"]) {
    const s = read(f);
    for (const img of s.matchAll(/<img class="pimg"[^>]*>/g)) {
      assert.match(img[0], /width="\d+" height="\d+"/, `${f} pimg com dimensões`);
      assert.match(img[0], /alt="Foto de /, `${f} pimg com alt descritivo (nome do produto)`);
      assert.match(img[0], /decoding="async"/, f);
    }
  }
  assert.ok(read("css/style.css").includes("aspect-ratio:4/3"), "pimg reserva proporção");
  assert.ok(read("css/style.css").includes(".ad-slot{") &&
            read("css/style.css").includes("min-height:90px"), "slot de anúncio reserva altura");
});

test("labels: todo campo nomeado; grupos de chips com role=group", () => {
  for (const f of ["js/app.js", "js/modos.js", "index.html"]) {
    const s = read(f);
    assert.ok(!/<label class="f">/.test(s), `${f} sem label órfão`);
    for (const m of s.matchAll(/<label class="f" for="([^"]+)"/g))
      assert.ok(s.includes(`id="${m[1]}"`), `${f} label for=${m[1]} tem campo`);
  }
  const app = read("js/app.js");
  for (const id of ["free-diff-label", "free-cat-label", "duel-cat-label", "duel-size-label"])
    assert.ok(app.includes(`id="${id}"`) && app.includes(`aria-labelledby="${id}"`), id);
});

test("estados: loading anunciado e foco do chip restaurado após re-render", () => {
  assert.ok(read("index.html").includes('<p class="muted" role="status">Carregando produtos…</p>'));
  assert.ok(read("js/app.js").includes('<p class="muted" role="status">Carregando produtos…</p>'));
  const polish = read("js/polish.js");
  assert.ok(polish.includes("restoreChipFocus") && polish.includes("CSS.escape"),
    "foco volta ao chip equivalente");
  assert.ok(read("js/auth.js").includes('<span class="g" aria-hidden="true">G</span>'),
    "G do Google é decorativo");
});
