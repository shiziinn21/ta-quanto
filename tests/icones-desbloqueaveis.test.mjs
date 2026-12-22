import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const M = require("../js/modos-core.js");
const byId = id => M.profileIconById(id);
const state = (id, stats, opts) => M.iconUnlockState(byId(id), stats, opts);

test("especiais: 20, ids únicos, sem colidir com os 29 comuns", () => {
  assert.equal(M.PROFILE_ICONS.length, 29);
  assert.equal(M.SPECIAL_PROFILE_ICONS.length, 20);
  assert.equal(M.ALL_PROFILE_ICONS.length, 49);
  assert.equal(new Set(M.PROFILE_ICON_IDS).size, 49);
  for (const i of M.SPECIAL_PROFILE_ICONS) {
    assert.match(i.id, /^[a-z0-9-]+$/);
    assert.ok(i.emoji && i.label && i.color && i.tier && i.img, i.id);
    assert.ok(i.unlock || i.rarity || i.ownerOnly, i.id);
  }
});

test("título desbloqueia nos pontos certos", () => {
  assert.equal(state("cerebro-ouro", { totalPoints: 49999 }).unlocked, false);
  assert.equal(state("cerebro-ouro", { totalPoints: 50000 }).unlocked, true);
});

test("mantidos pelo Shi: etiqueta/cabra/foguinho rei desbloqueiam certo", () => {
  assert.equal(state("etiqueta-ouro", { totalPoints: 29999 }).unlocked, false);
  assert.equal(state("etiqueta-ouro", { totalPoints: 30000 }).unlocked, true);
  assert.equal(state("cabra-lendaria", { totalPoints: 119999 }).unlocked, false);
  assert.equal(state("cabra-lendaria", { totalPoints: 120000 }).unlocked, true);
  assert.equal(byId("foguinho-coroa").tier, "raro");
  assert.equal(state("foguinho-coroa", { bestStreak: 13 }).unlocked, false);
  assert.equal(state("foguinho-coroa", { bestStreak: 14 }).unlocked, true);
});

test("conquistas e marcos desbloqueiam pela stat certa", () => {
  assert.equal(state("vulcao", { bestStreak: 7 }).unlocked, true);
  assert.equal(state("vulcao", { bestStreak: 6 }).unlocked, false);
  assert.equal(state("sol-30-dias", { bestStreak: 30 }).unlocked, true);
  assert.equal(state("medalha-semana", { weeklyWins: 1 }).unlocked, true);
  assert.equal(state("tempestade", { flashPlayed: 1 }).unlocked, true);
  const falta = state("trofeu-preco", { duelWins: 3 });
  assert.match(falta.missingText, /Faltam 2 vitórias em duelo \(3 \/ 5\)/);
});

test("especiais temáticos de preço desbloqueiam pela stat certa", () => {
  assert.equal(state("termometro", { closeGuesses: 10 }).unlocked, true);
  assert.equal(state("termometro", { closeGuesses: 9 }).unlocked, false);
  assert.equal(state("trofeu-preco", { duelWins: 5 }).unlocked, true);
  assert.equal(state("alvo-cifrao", { closeGuesses: 50 }).unlocked, true);
  // Comuns temáticos sempre livres.
  for (const id of ["dc-gato-preto", "dc-pinguim-moeda", "dc-hamster-moeda"])
    assert.equal(state(id, {}).unlocked, true, id);
});

test("anúncio premiado: em breve, nunca desbloqueia ainda", () => {
  const s = state("estrela-premiada", { rewardedAds: 99 });
  assert.equal(s.unlocked, false);
  assert.equal(s.comingSoon, true);
  assert.match(s.missingText, /Em breve/);
  // Estrutura pronta: meta de 3 anúncios premiados.
  assert.equal(byId("estrela-premiada").unlock.goal, 3);
  assert.equal(byId("estrela-premiada").unlock.metric, "rewardedAds");
});

test("Founder: só is_owner, nunca por stat", () => {
  const criador = byId("criador");
  assert.equal(criador.label, "Founder");
  assert.equal(criador.tier, "criador");
  const rico = { totalPoints: 9999999, bestStreak: 999, duelWins: 999,
                 totalGuesses: 99999, rewardedAds: 999 };
  assert.equal(state("criador", rico).unlocked, false);
  assert.equal(state("criador", rico, { isOwner: false }).unlocked, false);
  assert.equal(state("criador", {}, { isOwner: true }).unlocked, true);
  assert.match(state("criador", rico).missingText, /exclusivo do criador/);
});

test("newlyUnlockedIcons: só o que acabou de liberar", () => {
  const stats = { bestStreak: 7, flashPlayed: 1 };
  assert.deepEqual(M.newlyUnlockedIcons(stats, []).map(i => i.id).sort(),
    ["tempestade", "vulcao"]);
  assert.deepEqual(M.newlyUnlockedIcons(stats, ["vulcao"]).map(i => i.id),
    ["tempestade"]);
  assert.deepEqual(M.newlyUnlockedIcons(stats, ["vulcao", "tempestade"]), []);
  // Criador só entra na comemoração pra conta dona.
  assert.ok(!M.newlyUnlockedIcons({}, []).some(i => i.id === "criador"));
  assert.ok(M.newlyUnlockedIcons({}, [], { isOwner: true })
    .some(i => i.id === "criador"));
});

test("grade: bloqueado espia requisito, não seleciona; toast de desbloqueio", () => {
  const perfil = readFileSync(new URL("../js/perfil.js", import.meta.url), "utf8");
  assert.match(perfil, /Ícones especiais/);
  assert.match(perfil, /data-icon-locked/);
  assert.match(perfil, /previewLockedId = id/);
  assert.match(perfil, /iconUnlockState\(def, lastStats, \{isOwner:isOwner\(\)\}\)/);
  assert.match(perfil, /TQ_checkIconUnlocks/);
  assert.match(perfil, /Ícone desbloqueado!/);
  assert.match(perfil, /tq_seen_unlocked_icons/);
  // Mistério do criador pros outros; nome exato só pra quem é dono.
  assert.match(perfil, /exclusivo do criador/);
  assert.match(perfil, /tq-avatar-mystery/);
  const css = readFileSync(new URL("../css/perfil.css", import.meta.url), "utf8");
  // Borda simples pra todos: sem anel/moldura/disco por raridade.
  assert.doesNotMatch(css, /tq-avatar-tier-(especial|raro|lendario|criador)\{[^}]*box-shadow/);
  assert.match(css, /icon-unlock-toast/);
});

test("SQL: check com todos os ids, is_owner, trigger e marcação comentada", () => {
  const sql = readFileSync(new URL("../supabase/schema-perfil.sql", import.meta.url), "utf8");
  for (const id of M.PROFILE_ICON_IDS) assert.ok(sql.includes(`'${id}'`), id);
  assert.match(sql, /drop constraint if exists tq_profiles_avatar_icon_check/);
  assert.match(sql, /add column if not exists is_owner boolean not null default false/);
  assert.match(sql, /tq_guard_owner_icon/);
  assert.match(sql, /new\.avatar_icon = 'criador'/);
  assert.match(sql, /Founder/);
  // Marcação do dono pronta, comentada, sem user_id inventado.
  assert.match(sql, /-- update public\.profiles p/);
  assert.match(sql, /EMAIL_DO_SHI_AQUI/);
  const auth = readFileSync(new URL("../js/auth.js", import.meta.url), "utf8");
  assert.match(auth, /avatar_icon,is_owner/);
  assert.match(auth, /valid === "criador" && !\(profile && profile\.is_owner\)/);
});

test("raridade por progresso: metas na constante, libera na meta certa", () => {
  assert.equal(M.RARITY_CONFIG.raro.goal, 50);
  assert.equal(M.RARITY_CONFIG.raro.metric, "matchesPlayed");
  assert.equal(M.RARITY_CONFIG.epico.goal, 150);
  assert.equal(M.RARITY_CONFIG.epico.metric, "matchesPlayed");
  assert.equal(M.RARITY_CONFIG.lendario.goal, 10);
  assert.equal(M.RARITY_CONFIG.lendario.metric, "exactGuesses");
  // Régua do Shi (22/12/2026): Panda = Raro, 50 partidas.
  assert.equal(byId("raro-panda").rarity, "raro");
  assert.equal(state("raro-panda",{matchesPlayed:49}).unlocked,false);
  assert.equal(state("raro-panda",{matchesPlayed:50}).unlocked,true);
  // Dino e Fantasma = Épico, 150 partidas (partida sozinha não basta
  // pra lendário, e cravada não adianta aqui).
  for (const id of ["raro-dino","raro-fantasma"]) {
    assert.equal(byId(id).rarity, "epico", id);
    assert.equal(state(id,{matchesPlayed:149,exactGuesses:99}).unlocked,false,id);
    assert.equal(state(id,{matchesPlayed:150}).unlocked,true,id);
  }
  // Pinguim, Garoto raro, Garota rara e Raposa = Lendário, 10 exatos
  // (partida não libera: só preço cravado).
  for (const id of ["epico-pinguim","epico-garoto","epico-garota","lendario-raposa"]) {
    assert.equal(byId(id).rarity, "lendario", id);
    assert.equal(state(id,{exactGuesses:9,matchesPlayed:9999}).unlocked,false,id);
    assert.equal(state(id,{exactGuesses:10}).unlocked,true,id);
  }
  const peek = state("epico-garota",{exactGuesses:5});
  assert.equal(peek.progress0a1, 0.5);
  assert.match(peek.requirement, /Lendário/);
  // Persistência: desbloqueio derivado das stats da conta — sair/entrar
  // relê as mesmas stats e continua liberado; newlyUnlocked não repete.
  const stats = { matchesPlayed:150, exactGuesses:10 };
  assert.ok(M.newlyUnlockedIcons(stats,[]).some(i=>i.id==="lendario-raposa"));
  assert.ok(!M.newlyUnlockedIcons(stats,["lendario-raposa"]).some(i=>i.id==="lendario-raposa"));
  assert.equal(state("epico-pinguim",stats).unlocked,true);
});

test("contagem: partidas/exatos gravados e sincronizados com a conta", () => {
  const modos = readFileSync(new URL("../js/modos.js", import.meta.url), "utf8");
  assert.match(modos, /guessCents === priceCents/);
  assert.match(modos, /matches_played/);
  assert.match(modos, /exact_guesses/);
  assert.match(modos, /TQ_recordMatch/);
  const sql = readFileSync(new URL("../supabase/schema-modos.sql", import.meta.url), "utf8");
  assert.match(sql, /add column if not exists matches_played/);
  assert.match(sql, /add column if not exists exact_guesses/);
  const perfil = readFileSync(new URL("../js/perfil.js", import.meta.url), "utf8");
  assert.match(perfil, /icon-progress/);
  assert.match(perfil, /Usar agora/);
});
