import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = f => readFileSync(join(root, f), "utf8");
const PAGINAS = ["index.html", "sobre.html", "contato.html", "privacidade.html", "termos.html"];

test("conformidade: privacidade completa (LGPD, direitos, exclusão, cookies)", () => {
  const p = read("privacidade.html");
  for (const trecho of [
    "taquanto.jogo@gmail.com",          // canal oficial / encarregado de fato
    "Meus dados — LGPD",                // como exercer direitos
    "exclusão da sua conta",            // direito de exclusão
    "em até 15 dias",                   // prazo de resposta
    "Não vendemos",                     // sem venda de dados
    "Google Analytics",                 // inventário declara ausência de GA
    "AdSense",                          // publicidade declarada
    "apagar-dados-locais",              // botão de apagar dados do aparelho
    "nick é público",                   // aviso de nick público
    "CNPJ",                             // transparência: empresa em formalização
  ]) assert.ok(p.includes(trecho), `privacidade.html sem: ${trecho}`);
});

test("conformidade: termos declaram gratuidade e ausência de reembolso", () => {
  const t = read("termos.html");
  for (const trecho of [
    "100% gratuito",
    "não existe compra feita aqui para ser reembolsada",
    "não valem dinheiro",               // pontos sem valor — sem aposta/prêmio
    "pertencem às respectivas lojas e fabricantes",
    "taquanto.jogo@gmail.com",
  ]) assert.ok(t.includes(trecho), `termos.html sem: ${trecho}`);
});

test("conformidade: consentimento de cookies existe e trava o AdSense", () => {
  assert.ok(existsSync(join(root, "js/cookies.js")), "js/cookies.js existe");
  assert.ok(existsSync(join(root, "css/cookies.css")), "css/cookies.css existe");
  const c = read("js/cookies.js");
  assert.ok(c.includes("tq_consent_v1"), "escolha persistida");
  assert.ok(c.includes("Aceitar publicidade") && c.includes("Só o necessário"), "aceite e recusa");
  assert.ok(c.includes("data-cookie-prefs"), "rodapé reabre preferências");
  const app = read("js/app.js");
  assert.ok(app.includes("TQ_CONSENT") && app.includes("allowsAds()"),
    "initAds respeita o consentimento");
  for (const f of PAGINAS) {
    const html = read(f);
    assert.ok(html.includes("js/cookies.js"), `${f} carrega cookies.js`);
    assert.ok(html.includes("data-cookie-prefs"), `${f} tem botão Cookies no rodapé`);
    assert.ok(html.includes('href="privacidade.html"'), `${f} linka privacidade`);
    assert.ok(html.includes('href="termos.html"'), `${f} linka termos`);
  }
});

test("conformidade: sem rastreadores além do declarado", () => {
  const tudo = PAGINAS.map(read).join("\n") +
    ["js/app.js", "js/auth.js", "js/modos.js", "js/perfil.js", "js/cookies.js"].map(read).join("\n");
  for (const proibido of ["googletagmanager.com", "gtag(", "fbq(", "hotjar", "clarity.ms"])
    assert.ok(!tudo.includes(proibido), `rastreador não declarado: ${proibido}`);
});

test("conformidade: contato é o canal LGPD", () => {
  const c = read("contato.html");
  assert.ok(c.includes("Meus dados — LGPD"), "assunto LGPD no contato");
  assert.ok(c.includes("exclusão da sua conta"), "exclusão citada no contato");
});

test("conformidade: avisos de finalidade junto à coleta", () => {
  const auth = read("js/auth.js");
  assert.ok(auth.includes('Política de Privacidade</a>'), "login avisa e linka a política");
  const modos = read("js/modos.js");
  assert.ok(modos.includes("aparece publicamente no ranking"), "nick avisa que é público");
  const app = read("js/app.js");
  assert.ok(app.includes("aparece pra quem jogar o duelo"), "nome do duelo avisa visibilidade");
});

test("conformidade: catálogo inteiro com fonte, loja, data e imagem", () => {
  for (const moeda of ["BRL", "USD", "JPY", "EUR", "GBP"]) {
    const itens = JSON.parse(read(`data/catalog-${moeda}.json`));
    assert.ok(itens.length > 0, moeda);
    for (const it of itens) {
      assert.ok(it.name && it.store && it.collectedAt, `${moeda}/${it.slug} identificação`);
      assert.match(it.sourceUrl || "", /^https?:\/\//, `${moeda}/${it.slug} fonte`);
      assert.ok(it.imageUrl, `${moeda}/${it.slug} imagem`);
    }
  }
  const hist = JSON.parse(read("data/historia-precos.json"));
  for (const it of hist)
    for (const pr of it.prices)
      assert.ok(pr.source && /^https?:\/\//.test(pr.sourceUrl || ""), `história ${it.id}/${pr.year} fonte`);
});
