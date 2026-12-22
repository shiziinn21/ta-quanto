import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const M = require("../js/modos-core.js");
const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const perfil = read("js/perfil.js");
const perfilCss = read("css/perfil.css");
const modos = read("js/modos.js");
const auth = read("js/auth.js");
const sql = read("supabase/schema-perfil.sql");

test("cardzinho: bolinha abre popover compacto, não o painel grande", () => {
  // Botão do topo abre o cardzinho; painel completo só pelo "Ver tudo".
  assert.match(perfil, /addEventListener\("click", toggleProfilePop\)/);
  assert.doesNotMatch(perfil, /addEventListener\("click", openProfile\)/);
  assert.match(perfil, /pop\.id = "profile-pop"/);
  assert.match(perfil, /class="profile-pop-card" role="dialog"/);
  assert.match(perfil, /id="pop-see-all">Ver tudo<\/button>/);
  assert.match(perfil, /closeProfilePop\(\{noFocus:true\}\); openProfile\(\)/);
  // Essencial no card: nick, título/nível, foguinho e pontos.
  assert.match(perfil, /class="pop-nick"/);
  assert.match(perfil, /class="pop-title"/);
  assert.match(perfil, /id="pop-streak"/);
  assert.match(perfil, /<span>pontos<\/span>/);
  // Nada de conquistas/estatísticas detalhadas dentro do cardzinho.
  const popBlock = perfil.slice(perfil.indexOf("Cardzinho de perfil (popover)"),
                                perfil.indexOf("Nick editável dentro do painel"));
  assert.doesNotMatch(popBlock, /Medalhas|ach-grid|profile-stats/);
  // Fecha em Esc, clique no fundo e devolve o foco; fundo inert.
  assert.match(perfil, /if\(e\.target === pop\) closeProfilePop\(\)/);
  assert.match(perfil, /popLastFocus\.focus\(\)/);
  assert.match(perfilCss, /\.profile-pop\{position:fixed/);
  assert.match(perfilCss, /\.profile-pop\[hidden\]\{display:none\}/);
  assert.match(perfilCss, /body\.tq-pop-open\{overflow:hidden\}/);
});

test("lápis sobre o avatar abre a grade de ícones dentro do cardzinho", () => {
  assert.match(perfil, /class="pop-pencil" id="pop-edit-icon"/);
  assert.match(perfil, /aria-label="Trocar ícone de perfil"/);
  assert.match(perfil, /id="pop-view-picker" hidden/);
  assert.match(perfil, /id="pop-picker-back"/);
  assert.match(perfil, /function renderPopPicker\(\)/);
  assert.match(perfil, /body\.innerHTML = pickerHtml\(lastStats\)/);
  assert.match(perfil, /TQ_bindProfilePicker\(body, lastStats\)/);
  // Preview/salvar/cancelar dentro do card atualiza a grade dele também.
  assert.match(perfil, /function refreshPopPicker\(\)/);
  assert.match(perfilCss, /\.pop-pencil\{position:absolute/);
  // Grade reaproveitada: bloqueado continua com cadeado/requisito.
  assert.match(perfil, /icon-pick-special/);
  assert.match(perfil, /icon-lock/);
});

test("dono (is_owner): TODOS os especiais liberados, sem requisito", () => {
  const zero = {};
  const states = M.specialIconStates(zero, { isOwner: true });
  assert.ok(states.length >= 20);
  for (const s of states)
    assert.equal(s.state.unlocked, true, s.icon.id);
  // Inclusive o "em breve" (anúncio premiado) e os raros por meta.
  const byId = id => states.find(s => s.icon.id === id).state;
  assert.equal(byId("criador").unlocked, true);
  assert.equal(byId("estrela-premiada").unlocked, true);
  assert.equal(byId("estrela-premiada").comingSoon, false);
  assert.equal(byId("lendario-raposa").unlocked, true);
  assert.equal(byId("raro-panda").unlocked, true);
  // Sem ser dono, os mesmos continuam bloqueados com stats zeradas.
  const guest = M.specialIconStates(zero, { isOwner: false });
  for (const id of ["criador", "estrela-premiada", "lendario-raposa", "raro-panda"])
    assert.equal(guest.find(s => s.icon.id === id).state.unlocked, false, id);
  // Front passa isOwner pra grade e o SQL marca as duas contas do Shi.
  assert.match(perfil, /M\.specialIconStates\(lastStats, \{isOwner:isOwner\(\)\}\)/);
  assert.ok(sql.includes("'robsonjr0712@gmail.com'"), "email pessoal do Shi");
  assert.ok(sql.includes("'taquanto.jogo@gmail.com'"), "email da empresa");
  assert.match(sql, /set is_owner = true/);
});

test("nick escolhido: front aplica 30 dias/crédito, painel mostra estado da troca", () => {
  // auth: primeira escolha grava nick_locked=true; troca em espera
  // nem tenta (erro nick-cooldown com o estado junto).
  assert.match(auth, /if\(!firstChoice && !state\.canChange\) throw nickCooldownError\(state\)/);
  assert.match(auth, /nick_locked:true, updated_at/);
  assert.match(auth, /err\.code = "nick-cooldown"/);
  assert.match(auth, /select\("id,display_name,avatar_url,avatar_icon,is_owner,nick_locked,nick_changed_at,nick_change_credits,nick_ads_progress"\)/);
  // Painel completo: quem escolheu vê nick + cadeado e o estado da
  // troca (botão "Trocar nick" ou contagem de dias + anúncios).
  assert.match(modos, /const nickLocked = !!\(logged && TQ_AUTH\.profile && TQ_AUTH\.profile\.nick_locked\)/);
  assert.match(modos, /profile-nick-locked/);
  assert.match(modos, /Troca de nick disponível em/);
  assert.match(modos, /id="nick-change-start">Trocar nick<\/button>/);
  assert.match(modos, /nickLocked \? nickLockedBlock : nickForm/);
  // Quem ainda não escolheu é avisado ANTES da regra da troca.
  assert.match(modos, /trocar só 1x a cada 30 dias/);
  // Cardzinho mostra o cadeado junto do nick escolhido.
  assert.match(perfil, /popNickLocked\(\)/);
  assert.match(perfil, /aria-label="Nick único">🔒/);
  // Form de nick trata o erro de espera sem oferecer sugestões.
  assert.match(perfil, /err\.code === "nick-cooldown"/);
  assert.match(perfil, /Troca em espera: 1x a cada 30 dias/);
});

test("troca de nick no banco: colunas de controle e trigger da regra nova", () => {
  assert.match(sql, /add column if not exists nick_locked boolean not null default false/);
  assert.match(sql, /add column if not exists nick_changed_at timestamptz/);
  assert.match(sql, /add column if not exists nick_change_credits integer not null default 0/);
  assert.match(sql, /add column if not exists nick_ads_progress integer not null default 0/);
  // Quem já tem nick fica com ele escolhido; conta nova nasce livre.
  assert.match(sql, /set nick_locked = true\s*\nwhere display_name is not null/);
  // Trigger novo substitui o do "nick permanente".
  assert.match(sql, /create or replace function public\.tq_guard_nick_change\(\)/);
  assert.match(sql, /drop trigger if exists tq_profiles_nick_permanente on public\.profiles/);
  assert.match(sql, /create trigger tq_profiles_nick_change\s*\n\s*before update on public\.profiles/);
  // Destravar pela API não pode: true -> false é revertido no trigger.
  assert.match(sql, /new\.nick_locked := true/);
  // Correção manual preservada: service_role/postgres passam.
  assert.match(sql, /tq_guard_nick_change\(\)[\s\S]*?service_role/);
});
