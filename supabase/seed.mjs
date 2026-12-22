// Popula a tabela products do Supabase a partir de data/catalog-*.json
// Uso: SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SERVICE_KEY=... node supabase/seed.mjs
// (service key fica só na sua máquina — nunca vai para o site)
import { readFileSync, readdirSync } from "node:fs";

const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY;
if (!url || !key) { console.error("Defina SUPABASE_URL e SUPABASE_SERVICE_KEY"); process.exit(1); }

let rows = [];
for (const f of readdirSync(new URL("../data", import.meta.url))) {
  if (!/^catalog-[A-Z]{3}\.json$/.test(f)) continue;
  const items = JSON.parse(readFileSync(new URL("../data/" + f, import.meta.url)));
  rows.push(...items.map(p => ({
    slug: p.slug, name: p.name, category: p.category, currency: p.currency,
    store: p.store, source_url: p.sourceUrl, collected_at: p.collectedAt,
    price_cents: p.priceCents, price_note: p.priceNote, image_url: p.imageUrl || null
  })));
  console.log(f, items.length);
}
for (let i = 0; i < rows.length; i += 200) {
  const r = await fetch(url + "/rest/v1/products", {
    method: "POST",
    headers: { apikey: key, Authorization: "Bearer " + key,
      "Content-Type": "application/json", Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify(rows.slice(i, i + 200))
  });
  if (!r.ok) { console.error("Erro", r.status, await r.text()); process.exit(1); }
}
console.log("OK:", rows.length, "produtos enviados");
