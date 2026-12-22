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

test("nick permanente: front trava, painel vira só leitura com cadeado", () => {
  // auth: primeira escolha grava nick_locked=true; travado nem tenta.
  assert.match(auth, /profile\.nick_locked\) throw nickPermanentError\(\)/);
  assert.match(auth, /nick_locked:true, updated_at/);
  assert.match(auth, /err\.code = "nick-permanent"/);
  assert.match(auth, /select\("id,display_name,avatar_url,avatar_icon,is_owner,nick_locked"\)/);
  // Painel completo: quem travou vê nick + cadeado, sem campo/salvar.
  assert.match(modos, /const nickLocked = !!\(logged && TQ_AUTH\.profile && TQ_AUTH\.profile\.nick_locked\)/);
  assert.match(modos, /profile-nick-locked/);
  assert.match(modos, /Nick permanente: você escolheu esse nome/);
  assert.match(modos, /nickLocked \? nickLockedBlock : nickForm/);
  // Quem ainda não escolheu é avisado ANTES: salvar trava pra sempre.
  assert.match(modos, /o nick é único e PERMANENTE/);
  // Cardzinho mostra o cadeado junto do nick travado.
  assert.match(perfil, /popNickLocked\(\)/);
  assert.match(perfil, /aria-label="Nick permanente">🔒/);
  // Form de nick trata o erro permanente sem oferecer sugestões.
  assert.match(perfil, /err\.code === "nick-permanent"/);
  assert.match(perfil, /Seu nick é permanente e não pode ser trocado/);
});

test("nick permanente no banco: coluna, migração e trigger que barra troca", () => {
  assert.match(sql, /add column if not exists nick_locked boolean not null default false/);
  // Quem já tem nick fica travado; conta nova nasce destravada.
  assert.match(sql, /set nick_locked = true\s*\nwhere display_name is not null/);
  assert.match(sql, /create or replace function public\.tq_guard_nick_permanente\(\)/);
  assert.match(sql, /old\.nick_locked, false\)\s*\n\s*and new\.display_name is distinct from old\.display_name/);
  assert.match(sql, /raise exception 'nick permanente: esse nick nao pode ser trocado'/);
  assert.match(sql, /create trigger tq_profiles_nick_permanente\s*\n\s*before update on public\.profiles/);
  // Destravar pela API não pode: true -> false é revertido no trigger.
  assert.match(sql, /new\.nick_locked := true/);
  // Correção manual preservada: service_role/postgres passam.
  assert.match(sql, /tq_guard_nick_permanente\(\)[\s\S]*?service_role/);
});
