import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const M = require("../js/modos-core.js");
const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const auth = read("js/auth.js");
const modos = read("js/modos.js");
const perfil = read("js/perfil.js");
const anuncios = read("js/anuncios.js");
const html = read("index.html");
const sql = read("supabase/schema-perfil.sql");

const DIA = 24 * 60 * 60 * 1000;
const T0 = Date.parse("2026-12-01T12:00:00.000Z");
const iso = ms => new Date(ms).toISOString();

test("nickChangeState: primeira escolha é livre e não conta como troca", () => {
  const s = M.nickChangeState({ nick_locked:false }, T0);
  assert.equal(s.hasNick, false);
  assert.equal(s.canChange, true);
  assert.equal(s.reason, "first-choice");
  assert.equal(M.NICK_CHANGE_CONFIG.cooldownDays, 30);
  assert.equal(M.NICK_CHANGE_CONFIG.adsNeeded, 2);
});

test("nickChangeState: dentro dos 30 dias, sem crédito, fica em espera", () => {
  const s = M.nickChangeState(
    { nick_locked:true, nick_changed_at: iso(T0), nick_change_credits:0 }, T0 + 10 * DIA);
  assert.equal(s.canChange, false);
  assert.equal(s.reason, "cooldown");
  assert.equal(s.daysLeft, 20);
  assert.equal(s.nextChangeAt, iso(T0 + 30 * DIA));
});

test("nickChangeState: passados 30 dias, a troca libera pelo tempo", () => {
  const s = M.nickChangeState(
    { nick_locked:true, nick_changed_at: iso(T0), nick_change_credits:0 }, T0 + 30 * DIA);
  assert.equal(s.canChange, true);
  assert.equal(s.reason, "cooldown-elapsed");
});

test("nickChangeState: crédito de anúncio libera na hora, mesmo no prazo", () => {
  const s = M.nickChangeState(
    { nick_locked:true, nick_changed_at: iso(T0), nick_change_credits:1, nick_ads_progress:0 },
    T0 + 1 * DIA);
  assert.equal(s.canChange, true);
  assert.equal(s.reason, "credit");
  assert.equal(s.credits, 1);
});

test("nickChangeState: progresso de anúncios é limitado a 0..adsNeeded", () => {
  const s = M.nickChangeState(
    { nick_locked:true, nick_changed_at: iso(T0), nick_ads_progress: 9 }, T0);
  assert.equal(s.adsProgress, 2);
  assert.equal(s.adsNeeded, 2);
  const semData = M.nickChangeState({ nick_locked:true, nick_changed_at:null }, T0);
  assert.equal(semData.canChange, true); // sem data registrada, não trava à toa
});

test("SQL: trigger permite 30 dias OU crédito, consome crédito e reinicia a contagem", () => {
  assert.match(sql, /old\.nick_change_credits, 0\) > 0/);
  assert.match(sql, /new\.nick_change_credits := old\.nick_change_credits - 1/);
  assert.match(sql, /old\.nick_changed_at <= now\(\) - interval '30 days'/);
  assert.match(sql, /new\.nick_changed_at := now\(\)/);
  assert.match(sql, /raise exception 'nick em espera: troca liberada a cada 30 dias ou com credito de anuncio premiado'/);
  // Colunas de controle não são graváveis pela API (trigger preserva).
  assert.match(sql, /new\.nick_ads_progress := coalesce\(old\.nick_ads_progress, 0\)/);
  // Migração: quem já tinha nick começa a contagem na rodada do SQL.
  assert.match(sql, /set nick_changed_at = now\(\)\s*\nwhere nick_locked and nick_changed_at is null/);
});

test("SQL: crédito só nasce de anúncio completo — RPC conta 2 exibições = 1 crédito", () => {
  assert.match(sql, /create or replace function public\.tq_register_rewarded_nick_ad\(\)/);
  assert.match(sql, /security definer/);
  assert.match(sql, /if prog >= 2 then/);
  assert.match(sql, /cred := cred \+ 1/);
  // Anti-robô: intervalo mínimo entre registros.
  assert.match(sql, /interval '20 seconds'/);
  // Só logado credita; visitante não executa a RPC.
  assert.match(sql, /revoke all on function public\.tq_register_rewarded_nick_ad\(\) from public, anon/);
  assert.match(sql, /grant execute on function public\.tq_register_rewarded_nick_ad\(\)\s*\n\s*to authenticated, service_role/);
});

test("anuncios.js: sem provedor, NADA credita — devolve coming-soon", async () => {
  // Ambiente de teste não tem window/TQ_REWARDED_PROVIDER: simula o
  // mínimo do navegador e prova que o gancho não chama o crédito.
  let credited = 0;
  global.window = { TQ_AUTH: { registerRewardedNickAd: async () => { credited++; } } };
  try{
    delete require.cache[require.resolve("../js/anuncios.js")];
    require("../js/anuncios.js");
    const R = global.window.TQ_REWARDED;
    assert.equal(R.available(), false);
    const r = await R.watchRewarded();
    assert.equal(r.status, "coming-soon");
    assert.equal(credited, 0, "sem provedor, nenhum crédito pode nascer");
  }finally{
    delete global.window;
  }
});

test("anuncios.js: crédito só dentro da confirmação de exibição completa", () => {
  // O registro no servidor acontece DEPOIS do onRewarded do provedor,
  // nunca em clique/abertura/tempo.
  const rewardedAt = anuncios.indexOf('onRewarded: ()=>done("rewarded")');
  const creditAt = anuncios.indexOf("TQ_AUTH.registerRewardedNickAd()");
  assert.ok(rewardedAt > -1 && creditAt > rewardedAt,
    "creditar vem depois da confirmação do provedor");
  assert.match(anuncios, /if\(outcome !== "rewarded"\) return \{ status:"incomplete" \}/);
  assert.match(anuncios, /NUNCA simula um anúncio/);
  assert.match(anuncios, /window\.TQ_REWARDED = \{ available, watchRewarded \}/);
  assert.match(html, /<script defer src="js\/anuncios\.js"><\/script>/);
});

test("front: botão de anúncio nasce DESABILITADO 'em breve' sem provedor", () => {
  assert.match(modos, /const rewardedReady = !!\(window\.TQ_REWARDED && TQ_REWARDED\.available\(\)\)/);
  assert.match(modos, /id="nick-ad-watch" disabled>Assistir anúncio pra liberar — em breve<\/button>/);
  assert.match(modos, /Progresso: \$\{nickState\.adsProgress\}\/\$\{nickState\.adsNeeded\} anúncios/);
  // Com provedor, o clique chama o gancho e só o "credited" re-renderiza.
  assert.match(modos, /await window\.TQ_REWARDED\.watchRewarded\(\)/);
  assert.match(modos, /r\.status === "credited"/);
  // Cardzinho resume a espera sem prometer anúncio que não existe.
  assert.match(perfil, /pop-change-nick/);
  assert.match(perfil, /ou com \$\{changeState\.adsNeeded\} anúncios premiados \(em breve\)/);
});

test("auth: rename respeita a espera, único continua valendo na troca", () => {
  assert.match(auth, /async function registerRewardedNickAd\(\)/);
  assert.match(auth, /client\.rpc\("tq_register_rewarded_nick_ad"\)/);
  assert.match(auth, /registerRewardedNickAd, setAvatarIcon/);
  // Único na troca: a checagem de disponibilidade roda também pra
  // quem já tem nick (não é só primeira escolha).
  const renameBody = auth.slice(auth.indexOf("async function rename"));
  assert.match(renameBody, /nickAvailable\(name\) === false/);
  assert.match(renameBody, /isNickTakenError\(error\)\) throw await nickTakenError\(name\)/);
  // Quem marca data e consome crédito é o banco, não o front.
  assert.match(renameBody, /quem marca a data e consome o crédito\s*\n\s*\/\/ é o trigger, nunca o front/);
});
