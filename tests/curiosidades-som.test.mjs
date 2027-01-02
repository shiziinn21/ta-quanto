import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const ctx = { window: {} };
vm.runInNewContext(read("js/curiosidades.js"), ctx);
const lista = ctx.window.TQ_CURIOSIDADES;
const historia = JSON.parse(read("data/historia-precos.json"));

test("curiosidades: pelo menos 30, completas e sem repetição", () => {
  assert.ok(lista.length >= 30);
  for (const c of lista) assert.ok(c.titulo && c.texto && c.fonte, c.titulo);
  assert.equal(new Set(lista.map(c => c.texto)).size, lista.length);
});
test("curiosidades: números batem com a História do preço", () => {
  for (const c of lista.filter(c => c.base)) {
    const item = historia.find(i => i.id === c.base.id);
    for (const ano of c.base.anos) {
      const v = item.prices.find(p => p.year === ano).priceCents / 100;
      const txt = v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
      assert.ok(c.texto.includes(txt), `${c.titulo}: falta ${txt}`);
    }
  }
});
test("som: gerado por código, sem arquivos de áudio", () => {
  const som = read("js/som.js");
  assert.doesNotMatch(som, /new Audio\(|\.mp3|\.wav|\.ogg|fetch\(/);
  assert.match(som, /AudioContext/);
});
