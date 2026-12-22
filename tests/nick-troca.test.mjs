import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const M = require("../js/modos-core.js");
const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const auth = read("js/auth.js");
const app = read("js/app.js");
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

/* ---------- Nick LOCAL do visitante: a mesma regra, sem conta ----------
   Pedido do Shi (22/12/2026): como visitante ele trocava o nick do
   aparelho quantas vezes queria. Agora a regra de 30 dias vale local
   também, com a data persistida em player.nickChangedAt (localStorage).
   Anúncio premiado de visitante segue "em breve": crédito NUNCA nasce
   no aparelho (a RPC que credita é só de conta logada). */

test("localNickChangeState: sem nick, primeira escolha é livre", () => {
  const s = M.localNickChangeState({ name:"" }, T0);
  assert.equal(s.hasNick, false);
  assert.equal(s.canChange, true);
  assert.equal(s.reason, "first-choice");
  const semNome = M.localNickChangeState({}, T0);
  assert.equal(semNome.canChange, true);
});

test("localNickChangeState: nick escolhido há 10 dias fica em espera, com contagem", () => {
  const s = M.localNickChangeState(
    { name:"shi", nickChangedAt: iso(T0) }, T0 + 10 * DIA);
  assert.equal(s.hasNick, true);
  assert.equal(s.canChange, false);
  assert.equal(s.reason, "cooldown");
  assert.equal(s.daysLeft, 20);
  assert.equal(s.nextChangeAt, iso(T0 + 30 * DIA));
});

test("localNickChangeState: passados 30 dias, a troca local libera", () => {
  const s = M.localNickChangeState(
    { name:"shi", nickChangedAt: iso(T0) }, T0 + 30 * DIA);
  assert.equal(s.canChange, true);
  assert.equal(s.reason, "cooldown-elapsed");
});

test("localNickChangeState: nick antigo sem data (pré-regra) não trava à toa", () => {
  const s = M.localNickChangeState({ name:"shi", nickChangedAt:"" }, T0);
  assert.equal(s.hasNick, true);
  assert.equal(s.canChange, true);
  const invalida = M.localNickChangeState(
    { name:"shi", nickChangedAt:"não-é-data" }, T0);
  assert.equal(invalida.canChange, true);
});

test("localNickProfile: visitante NUNCA tem crédito nem progresso de anúncio", () => {
  // Mesmo que o objeto local venha sujo com campos da conta, o profile
  // local zera crédito/progresso: crédito falso no aparelho, jamais.
  const p = M.localNickProfile({ name:"shi", nickChangedAt: iso(T0),
    nick_change_credits: 5, nick_ads_progress: 2 });
  assert.equal(p.nick_change_credits, 0);
  assert.equal(p.nick_ads_progress, 0);
  const s = M.localNickChangeState({ name:"shi", nickChangedAt: iso(T0),
    nick_change_credits: 5 }, T0 + 1 * DIA);
  assert.equal(s.canChange, false);
  assert.equal(s.credits, 0);
});

test("localNickSaveDecision: primeira escolha carimba a data e começa a contagem", () => {
  const d = M.localNickSaveDecision({ name:"" }, "shi", T0);
  assert.equal(d.blocked, false);
  assert.equal(d.same, false);
  assert.equal(d.nickChangedAt, iso(T0));
});

test("localNickSaveDecision: troca dentro dos 30 dias é BLOQUEADA com dias restantes", () => {
  const d = M.localNickSaveDecision(
    { name:"shi", nickChangedAt: iso(T0) }, "outro", T0 + 10 * DIA);
  assert.equal(d.blocked, true);
  assert.equal(d.state.canChange, false);
  assert.equal(d.state.daysLeft, 20);
  // Data não anda enquanto está bloqueado.
  assert.equal(d.nickChangedAt, iso(T0));
});

test("localNickSaveDecision: salvar o MESMO nick não é troca nem mexe na data", () => {
  const d = M.localNickSaveDecision(
    { name:"Shi", nickChangedAt: iso(T0) }, " shi ", T0 + 5 * DIA);
  assert.equal(d.blocked, false);
  assert.equal(d.same, true);
  assert.equal(d.nickChangedAt, iso(T0));
});

test("localNickSaveDecision: troca liberada pelo tempo carimba a nova data", () => {
  const d = M.localNickSaveDecision(
    { name:"shi", nickChangedAt: iso(T0) }, "novo", T0 + 31 * DIA);
  assert.equal(d.blocked, false);
  assert.equal(d.nickChangedAt, iso(T0 + 31 * DIA));
  // E a troca seguinte já nasce bloqueada pela nova data.
  const depois = M.localNickChangeState(
    { name:"novo", nickChangedAt: d.nickChangedAt }, T0 + 32 * DIA);
  assert.equal(depois.canChange, false);
  assert.equal(depois.daysLeft, 29);
});

test("app: player() preserva nickChangedAt válido e descarta lixo", () => {
  // A data mora no player (localStorage tq_player): se player()
  // descartasse o campo, qualquer savePlayer apagaria a contagem.
  assert.match(app, /nickChangedAt:\(typeof p\.nickChangedAt==="string" && !isNaN\(Date\.parse\(p\.nickChangedAt\)\)\)/);
  assert.match(app, /nickChangedAt:""/);
});

test("front: visitante salva nick pela decisão local e o painel mostra a espera", () => {
  // perfil.js: o ramo de visitante consulta a decisão e bloqueia com
  // o mesmo erro nick-cooldown (com estado) do caminho logado.
  assert.match(perfil, /M\.localNickSaveDecision\(p, name\)/);
  assert.match(perfil, /err\.code = "nick-cooldown"; err\.state = decision\.state/);
  assert.match(perfil, /p\.nickChangedAt = decision\.nickChangedAt \|\| ""/);
  // A mensagem de espera mostra os dias que faltam quando há estado.
  assert.match(perfil, /err\.state\.daysLeft/);
  assert.match(perfil, /a sua libera em \$\{err\.state\.daysLeft\}/);
  // modos.js: painel usa o estado local e o cadeado vale pro visitante.
  assert.match(modos, /M\.localNickChangeState\(player\(\)\)/);
  assert.match(modos, /guestNickState && guestNickState\.hasNick/);
  // Anúncio premiado: pra visitante o botão nasce desabilitado
  // ("em breve") mesmo se um provedor existir — crédito é só logado.
  assert.match(modos, /const nickAdsReady = !!\(logged && rewardedReady\)/);
  assert.match(modos, /nickAdsReady\s*\n?\s*\? `<button type="button" class="btn secondary" id="nick-ad-watch">Assistir anúncio premiado<\/button>`/);
  // Cardzinho: cadeado e resumo da espera também pro nick local.
  assert.match(perfil, /M\.localNickChangeState\(player\(\)\)/);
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
