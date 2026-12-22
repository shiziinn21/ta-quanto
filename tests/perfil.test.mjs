import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const M = require("../js/modos-core.js");

test("grade de ícones: 29 artes da coleção simples + 20 especiais, ids únicos, imagem em todos", () => {
  assert.equal(M.PROFILE_ICONS.length, 29);
  assert.equal(new Set(M.PROFILE_ICON_IDS).size, 49); // 29 comuns + 20 especiais
  for (const i of M.ALL_PROFILE_ICONS) {
    assert.match(i.id, /^[a-z0-9-]+$/);
    assert.ok(i.emoji && i.label && /^#[0-9a-f]{6}$/i.test(i.color), i.id);
    assert.match(i.img, /^img\/icons\/[a-z0-9-]+\.webp$/, i.id);
    assert.ok(existsSync(new URL("../" + i.img, import.meta.url)), i.img);
  }
  assert.equal(M.PROFILE_ICONS[0].id, "dc-pinguim-moeda");
  assert.equal(M.PROFILE_ICONS[21].id, "dc-raposa-sombria");
  // Franquia fora: nada de Minecraft na grade.
  for (const id of M.PROFILE_ICON_IDS)
    assert.doesNotMatch(id, /creeper|minecraft/);
});

test("normalizeAvatarIcon: válido, google, lixo vira null", () => {
  assert.equal(M.normalizeAvatarIcon("dc-gato-preto"), "dc-gato-preto");
  assert.equal(M.normalizeAvatarIcon("google"), "google");
  assert.equal(M.normalizeAvatarIcon("xbox"), null);
  // Id legado da grade de emoji mapeia pra arte mais próxima.
  assert.equal(M.normalizeAvatarIcon("coruja"), "cerebro-ouro");
  assert.equal(M.normalizeAvatarIcon("robo"), "dc-coruja-misteriosa");
  assert.equal(M.normalizeAvatarIcon("fantasma"), "estrela-premiada");
  assert.equal(M.normalizeAvatarIcon("etiqueta-ouro"), "etiqueta-ouro");
  assert.equal(M.normalizeAvatarIcon("cabra-lendaria"), "cabra-lendaria");
  assert.equal(M.normalizeAvatarIcon("foguinho-coroa"), "foguinho-coroa");
  assert.equal(M.normalizeAvatarIcon("pato-oculos"), "dc-pinguim-moeda");
  assert.equal(M.normalizeAvatarIcon(""), null);
  assert.equal(M.normalizeAvatarIcon(null), null);
  assert.equal(M.normalizeAvatarIcon(42), null);
});

test("foguinho vivo: jogou hoje", () => {
  const d = M.streakPanelData({ todayKey:"2026-12-21", lastDaily:"2026-12-21",
    streak:3, bestStreak:5, playedDays:["2026-12-19","2026-12-20","2026-12-21"] });
  assert.equal(d.current, 3);
  assert.equal(d.best, 5);
  assert.equal(d.playedToday, true);
  assert.equal(d.broken, false);
  assert.equal(d.nextGoal, 7);
  assert.equal(d.daysToGoal, 4);
  assert.equal(d.calendar.length, 28);
  assert.equal(d.calendar.at(-1).today, true);
  assert.equal(d.calendar.filter(c=>c.played).length, 3);
});

test("foguinho vivo: jogou ontem, hoje ainda não", () => {
  const d = M.streakPanelData({ todayKey:"2026-12-21", lastDaily:"2026-12-20",
    streak:6, bestStreak:6, playedDays:[] });
  assert.equal(d.current, 6);
  assert.equal(d.playedToday, false);
  assert.equal(d.alive, true);
  assert.equal(d.daysToGoal, 1);
});

test("foguinho apagado: faltou um dia inteiro, zera mas recorde fica", () => {
  const d = M.streakPanelData({ todayKey:"2026-12-21", lastDaily:"2026-12-19",
    streak:9, bestStreak:9, playedDays:["2026-12-19"] });
  assert.equal(d.current, 0);
  assert.equal(d.best, 9);
  assert.equal(d.broken, true);
  assert.equal(d.nextGoal, 30);
  assert.equal(d.nextGoalTitle, "Mês sem faltar");
});

test("foguinho: nunca jogou e topo das conquistas", () => {
  const zero = M.streakPanelData({ todayKey:"2026-12-21", lastDaily:"",
    streak:0, bestStreak:0, playedDays:["lixo","2026-13-99"] });
  assert.equal(zero.current, 0);
  assert.equal(zero.broken, false);
  assert.equal(zero.nextGoal, 7);
  const top = M.streakPanelData({ todayKey:"2026-12-21", lastDaily:"2026-12-21",
    streak:31, bestStreak:31, playedDays:[] });
  assert.equal(top.nextGoal, null);
  assert.equal(top.daysToGoal, 0);
});

test("calendário cruza virada de mês/ano", () => {
  const d = M.streakPanelData({ todayKey:"2027-01-02", lastDaily:"2027-01-02",
    streak:2, bestStreak:2, playedDays:["2027-01-01","2027-01-02"], days:7 });
  assert.deepEqual(d.calendar.map(c=>c.key), [
    "2026-12-27","2026-12-28","2026-12-29","2026-12-30",
    "2026-12-31","2027-01-01","2027-01-02"]);
});

test("UI: pill é botão, grade tem prévia e Salvar/Cancelar", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /<button type="button" class="pill" id="pill-streak"/);
  assert.match(html, /css\/perfil\.css/);
  assert.match(html, /js\/perfil\.js/);
  const perfil = readFileSync(new URL("../js/perfil.js", import.meta.url), "utf8");
  assert.match(perfil, /icon-preview/);
  assert.match(perfil, /id="icon-save"/);
  assert.match(perfil, /id="icon-cancel"/);
  assert.match(perfil, /role="dialog" aria-modal="true"/);
  assert.match(perfil, /Escape/);
  // A GRADE de ícones não promete anúncio premiado (o ícone "em breve"
  // se descreve sozinho em modos-core.js). Fora da grade, o cardzinho
  // do nick pode citar a liberação por anúncios — sempre "(em breve)",
  // coberto por tests/nick-troca.test.mjs.
  const pickerBlock = perfil.slice(perfil.indexOf("function pickerHtml"),
                                   perfil.indexOf("window.TQ_profilePickerHtml"));
  assert.doesNotMatch(pickerBlock, /anúncio premiado|rewarded/i);
});

test("SQL do perfil: coluna, check com os 27 ids (+legados) e views com avatar_icon", () => {
  const sql = readFileSync(new URL("../supabase/schema-perfil.sql", import.meta.url), "utf8");
  assert.match(sql, /add column if not exists avatar_icon/);
  for (const id of M.PROFILE_ICON_IDS) assert.ok(sql.includes(`'${id}'`), id);
  assert.match(sql, /'google'/);
  for (const v of ["ranking_daily","ranking_geral","ranking_weekly"])
    assert.ok(sql.includes(v), v);
  assert.match(sql, /p\.avatar_icon/);
});

test("nick único: chave ignora caixa/espaços e sugestões cabem em 24", () => {
  assert.equal(M.nickKey("Shi"), "shi");
  assert.equal(M.nickKey("  SHI  "), M.nickKey("shi"));
  assert.equal(M.nickKey("Shi  Ziin"), "shi ziin");
  const sug = M.nickSuggestions("Shi");
  assert.ok(sug.length >= 3);
  assert.ok(sug.includes("Shi2"));
  assert.ok(!sug.some(n => M.nickKey(n) === "shi"));
  assert.equal(new Set(sug.map(M.nickKey)).size, sug.length);
  for (const n of M.nickSuggestions("UmNickBemCompridoMesmo123"))
    assert.ok([...n].length <= 24, n);
});

test("reforma do perfil: botão no topo, painel sobreposto, nada lá embaixo", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /id="profile-btn"/);
  assert.match(html, /id="profile-btn-avatar"/);
  assert.match(html, /id="profile-btn-nick"/);
  assert.doesNotMatch(html, /profile-card|id="player-name"|id="save-name"/);
  const perfil = readFileSync(new URL("../js/perfil.js", import.meta.url), "utf8");
  assert.match(perfil, /profile-overlay/);
  assert.match(perfil, /TQ_openProfile/);
  assert.match(perfil, /TQ_bindNickForm/);
  assert.match(perfil, /Esse nick já existe, escolhe outro/);
  const modos = readFileSync(new URL("../js/modos.js", import.meta.url), "utf8");
  assert.match(modos, /id="nick-input"/);
  assert.match(modos, /id="profile-streak"/);
  assert.match(modos, /pontos acumulados/);
  assert.match(modos, /Medalhas/);
});

test("foguinho: pill escura e parada (sem branco, sem animação infinita)", () => {
  const perfilCss = readFileSync(new URL("../css/perfil.css", import.meta.url), "utf8");
  assert.match(perfilCss, /\.pill\{background:var\(--panel\)/);
  assert.match(perfilCss, /#pill-streak\{animation:none\}/);
  const polish = readFileSync(new URL("../css/polish.css", import.meta.url), "utf8");
  assert.doesNotMatch(polish, /#pill-streak\{[^}]*animation:tq-flame/);
});

test("nick único: checagem no front + índice único condicional no SQL", () => {
  const auth = readFileSync(new URL("../js/auth.js", import.meta.url), "utf8");
  assert.match(auth, /nickAvailable/);
  assert.match(auth, /nick-taken/);
  assert.match(auth, /23505/);
  const sql = readFileSync(new URL("../supabase/schema-perfil.sql", import.meta.url), "utf8");
  assert.match(sql, /create unique index if not exists tq_profiles_display_name_uidx/);
  assert.match(sql, /lower\(btrim\(display_name\)\)/);
  // Duplicados existentes: avisa e não quebra (índice só sem duplicado).
  assert.match(sql, /nicks duplicados já existem/);
  assert.match(sql, /handle_new_user/);
  assert.match(sql, /unique_violation/);
});
