// Convite de login: roda o js/login-popup.js num DOM mínimo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const codigo = readFileSync(new URL("../js/login-popup.js", import.meta.url), "utf8");
const DIA = 24 * 3600 * 1000;

function montar({ guardado = {}, logado = false, ativo = false, fetch, signIn } = {}) {
  const loja = new Map(Object.entries(guardado));
  const abertos = [], relogios = [], esperas = [];
  let chamadas = 0;
  const elemento = () => {
    const filhos = {};
    return {
      disabled: false, textContent: "", classList: { add() {} },
      setAttribute() {}, addEventListener() {},
      querySelector(s) { return filhos[s] ||= elemento(); },
      remove() { abertos.splice(abertos.indexOf(this), 1); },
    };
  };
  const window = {
    TQ_CONFIG: { SUPABASE_URL: "https://x.invalid", SUPABASE_ANON_KEY: "k", GOOGLE_LOGIN_ATIVO: ativo },
    TQ_AUTH: { ready: Promise.resolve(), loggedIn: logado, onChange() {},
      signIn: async o => { chamadas++; return signIn ? signIn(o) : undefined; } },
  };
  vm.runInNewContext(codigo, {
    window, get TQ_AUTH() { return window.TQ_AUTH; }, AbortController, Date, navigator: { onLine: true },
    fetch: fetch || (async () => { throw new Error("fora do ar"); }),
    localStorage: { getItem: k => loja.get(k) ?? null, setItem: (k, v) => loja.set(k, v),
      get length() { return loja.size; }, key: i => [...loja.keys()][i] },
    document: { readyState: "complete", activeElement: null, createElement: elemento,
      body: { appendChild: e => abertos.push(e) },
      querySelector: s => s === "#screen" ? { querySelector: () => ({}) } : null },
    setInterval: fn => relogios.push({ fn, vivo: true }),
    clearInterval: id => { if (relogios[id - 1]) relogios[id - 1].vivo = false; },
    setTimeout: (fn, ms) => esperas.push({ fn, ms }), clearTimeout() {},
  });
  const passar = async () => {
    await new Promise(r => setImmediate(r));
    for (let i = 0; i < 5; i++) relogios.forEach(r => r.vivo && r.fn());
  };
  const clicar = async sel => { await abertos[0].querySelector(sel).onclick(); };
  return { abertos, loja, esperas, passar, clicar, chamadas: () => chamadas };
}

test("convite: aparece para visitante novo deslogado", async () => {
  const p = montar(); await p.passar();
  assert.equal(p.abertos.length, 1);
});

test("convite: não aparece para logado nem com sessão guardada", async () => {
  for (const op of [{ logado: true }, { guardado: { "sb-abc-auth-token": "{}" } }]) {
    const p = montar(op); await p.passar();
    assert.equal(p.abertos.length, 0);
  }
});

test("convite: Agora não e X somem por 30 dias", async () => {
  for (const sel of [".tq-convite-nao", ".tq-convite-x"]) {
    const p = montar(); await p.passar(); await p.clicar(sel);
    assert.equal(p.abertos.length, 0);
    const marca = Number(p.loja.get("tq_login_convite"));
    const antes = montar({ guardado: { tq_login_convite: String(marca - 29 * DIA) } }); await antes.passar();
    assert.equal(antes.abertos.length, 0);
    const depois = montar({ guardado: { tq_login_convite: String(marca - 31 * DIA) } }); await depois.passar();
    assert.equal(depois.abertos.length, 1);
  }
});

test("convite: login desligado, fora do ar ou com erro mostra a frase, fecha e não repete", async () => {
  const google = async () => ({ ok: true, json: async () => ({ external: { google: true } }) });
  const casos = [
    {},                                                   // chave desligada
    { ativo: true },                                      // backend pausado
    { ativo: true, fetch: google, signIn: () => false },  // o login recusou
    { ativo: true, fetch: google, signIn: () => { throw new Error("x"); } },
  ];
  for (const op of casos) {
    const p = montar(op); await p.passar(); await p.clicar(".tq-convite-google");
    assert.match(p.abertos[0].querySelector(".tq-convite-aviso").textContent, /^Login volta já/);
    p.esperas.filter(e => e.ms === 4500).forEach(e => e.fn());
    assert.equal(p.abertos.length, 0);
    assert.ok(p.loja.get("tq_login_convite"));
    if (!op.ativo) assert.equal(p.chamadas(), 0, "desligado não redireciona");
  }
});

test("convite: com o login no ar, usa o mesmo signIn do jogo", async () => {
  const p = montar({ ativo: true, fetch: async () => ({ ok: true, json: async () => ({ external: { google: true } }) }) });
  await p.passar(); await p.clicar(".tq-convite-google");
  assert.equal(p.chamadas(), 1);
  assert.equal(p.abertos[0].querySelector(".tq-convite-aviso").textContent, "");
});
