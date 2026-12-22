// Popula a tabela products do Supabase a partir de data/catalog-*.json
// Uso (na máquina do dono, nunca no site):
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SERVICE_KEY=... \
//     node supabase/seed.mjs
// A service key (service_role) ignora RLS: fica só na máquina local,
// nunca vai para o repositório nem para js/config.js (lá vai a anon).
// SUPABASE_SERVICE_ROLE_KEY também é aceito como nome da variável.
//
// O que ele faz: valida o catálogo inteiro ANTES de enviar qualquer
// coisa (slug único, moeda do arquivo, preço positivo, campos que a
// tabela exige) e faz upsert por slug em lotes de 200. Rodar de novo é
// seguro: atualiza preço/nome/foto dos produtos existentes.
// O que ele NÃO faz: apagar produto que saiu do catálogo. Linha velha
// continua na tabela (o front lê o catálogo dos JSONs, não da tabela,
// então isso não afeta o jogo); limpeza é manual, se um dia importar.
// Pré-requisito: supabase/schema.sql já rodado no projeto.
import { readFileSync, readdirSync } from "node:fs";

const url = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const key = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Defina SUPABASE_URL e SUPABASE_SERVICE_KEY (service_role, só local)");
  process.exit(1);
}

const CURRENCIES = new Set(["BRL", "USD", "JPY", "EUR", "GBP"]);
const rows = [];
const seenSlugs = new Set();
const problems = [];

for (const f of readdirSync(new URL("../data", import.meta.url)).sort()) {
  const m = f.match(/^catalog-([A-Z]{3})\.json$/);
  if (!m) continue;
  const fileCurrency = m[1];
  if (!CURRENCIES.has(fileCurrency)) {
    problems.push(`${f}: moeda ${fileCurrency} fora do schema`);
    continue;
  }
  let items;
  try {
    items = JSON.parse(readFileSync(new URL("../data/" + f, import.meta.url), "utf8"));
  } catch (e) {
    problems.push(`${f}: JSON inválido (${e.message})`);
    continue;
  }
  if (!Array.isArray(items)) {
    problems.push(`${f}: esperado um array de produtos`);
    continue;
  }
  for (const [i, p] of items.entries()) {
    const where = `${f}[${i}]${p && p.slug ? " " + p.slug : ""}`;
    if (!p || typeof p !== "object") { problems.push(`${where}: item inválido`); continue; }
    if (!p.slug || typeof p.slug !== "string" || p.slug.length > 200)
      problems.push(`${where}: slug ausente ou longo demais`);
    else if (seenSlugs.has(p.slug))
      problems.push(`${where}: slug duplicado no catálogo`);
    else seenSlugs.add(p.slug);
    if (!p.name || typeof p.name !== "string" || p.name.length > 300)
      problems.push(`${where}: name ausente ou longo demais`);
    if (!p.category || typeof p.category !== "string" || p.category.length > 100)
      problems.push(`${where}: category ausente ou longa demais`);
    if (!p.store || typeof p.store !== "string" || p.store.length > 200)
      problems.push(`${where}: store ausente ou longa demais`);
    if (p.currency !== fileCurrency)
      problems.push(`${where}: currency ${p.currency} != moeda do arquivo ${fileCurrency}`);
    if (!Number.isInteger(p.priceCents) || p.priceCents <= 0)
      problems.push(`${where}: priceCents precisa ser inteiro positivo`);
    if (p.collectedAt != null && !/^\d{4}-\d{2}-\d{2}$/.test(p.collectedAt))
      problems.push(`${where}: collectedAt fora do formato AAAA-MM-DD`);
    rows.push({
      slug: p.slug,
      name: p.name,
      category: p.category,
      currency: p.currency,
      store: p.store,
      source_url: p.sourceUrl || null,
      collected_at: p.collectedAt || null,
      price_cents: p.priceCents,
      price_note: p.priceNote || null,
      image_url: p.imageUrl || null,
    });
  }
  console.log(f, items.length);
}

if (problems.length) {
  console.error(`\nCatálogo com ${problems.length} problema(s) — nada foi enviado:`);
  for (const p of problems.slice(0, 50)) console.error(" -", p);
  if (problems.length > 50) console.error(` … e mais ${problems.length - 50}`);
  process.exit(1);
}
if (!rows.length) {
  console.error("Nenhum produto encontrado em data/catalog-*.json — nada enviado.");
  process.exit(1);
}

for (let i = 0; i < rows.length; i += 200) {
  const batch = rows.slice(i, i + 200);
  let r;
  try {
    r = await fetch(url + "/rest/v1/products?on_conflict=slug", {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(batch),
    });
  } catch (e) {
    console.error(`Sem resposta do Supabase no lote ${i + 1}-${i + batch.length}:`, e.message);
    console.error("Confere SUPABASE_URL/rede e roda de novo (upsert, seguro repetir).");
    process.exit(1);
  }
  if (!r.ok) {
    console.error(`Erro no lote ${i + 1}-${i + batch.length}:`, r.status, await r.text());
    console.error("Lotes anteriores já foram enviados; corrigir e rodar de novo é seguro (upsert).");
    process.exit(1);
  }
  console.log(`lote ${i + 1}-${i + batch.length} ok`);
}
console.log("OK:", rows.length, "produtos enviados (upsert por slug; nada foi apagado)");
