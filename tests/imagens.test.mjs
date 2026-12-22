import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = ["catalog-BRL.json","catalog-EUR.json","catalog-GBP.json","catalog-JPY.json","catalog-USD.json","historia-precos.json"];

test("toda foto de produto existe localmente e não é arquivo vazio", () => {
  let total = 0;
  for (const f of files) {
    const items = JSON.parse(readFileSync(join(root, "data", f), "utf8"));
    for (const it of items) {
      total++;
      assert.ok(it.imageUrl, `${f} ${it.slug || it.id} sem imageUrl`);
      assert.ok(!it.imageUrl.startsWith("http"), `${it.slug} foto remota`);
      const p = join(root, it.imageUrl);
      assert.ok(existsSync(p), `${it.slug} arquivo faltando ${it.imageUrl}`);
      assert.ok(statSync(p).size > 800, `${it.slug} arquivo suspeito de vazio`);
      const head = readFileSync(p).subarray(0, 12).toString("latin1");
      assert.ok(head.startsWith("RIFF") && head.includes("WEBP"), `${it.slug} não é WebP`);
    }
  }
  assert.equal(total, 803);
});

test("CSS da foto não colapsa nem espreme no mobile", () => {
  const mobile = readFileSync(join(root, "css/mobile.css"), "utf8");
  assert.ok(!mobile.includes("width:auto;\n    max-width:100%;height:min(30dvh"), "width:auto com altura fixa colapsa");
  assert.ok(/\.p-head \.pimg\{width:\d+px;height:\d+px;flex:0 0 \d+px/.test(mobile) || mobile.includes("width:min(100%,260px)"), "largura explícita no card de chute");
  assert.ok(!/\.p-head \.pimg[^{]*\{transition:width/.test(mobile), "sem transição de largura na foto");
  const style = readFileSync(join(root, "css/style.css"), "utf8");
  assert.ok(style.includes("object-fit:contain"), "object-fit contain");
});

test("render da foto tenta de novo em erro, não some", () => {
  for (const f of ["js/app.js", "js/modos.js"]) {
    const s = readFileSync(join(root, f), "utf8");
    assert.ok(!s.includes('onerror="this.remove()"'), `${f} não remove a foto em erro`);
    assert.ok(s.includes("dataset.r"), `${f} tem retry de foto`);
  }
});
