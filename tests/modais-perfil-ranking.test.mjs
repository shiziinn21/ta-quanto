import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const perfilJs = read("js/perfil.js");
const perfilCss = read("css/perfil.css");
const appJs = read("js/app.js");
const modosJs = read("js/modos.js");
const indexHtml = read("index.html");

/* Contraste WCAG a partir dos hex do CSS (AA texto normal = 4.5:1). */
function lum(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test("modais: Tab preso dentro, fundo inert, Esc/fora fecha, foco volta", () => {
  assert.match(perfilJs, /function trapTab\(e, container\)/);
  assert.match(perfilJs, /trapTab\(e, \$\("#profile-panel"\)\)/);
  assert.match(perfilJs, /trapTab\(e, \$\("\.streak-panel"\)\)/);
  assert.match(perfilJs, /setInert\(document\.querySelector\("\.wrap"\), true\)/);
  assert.match(perfilJs, /setInert\(\$\("#profile-overlay"\), true\)/);
  assert.match(perfilJs, /if\(e\.target === ov\) closeProfile\(\)/);
  assert.match(perfilJs, /if\(e\.target === ov\) closeStreak\(\)/);
  assert.match(perfilJs, /profileLastFocus\.focus\(\)/);
  assert.match(perfilJs, /lastFocus\.focus\(\)/);
  // aria-expanded acompanha abrir/fechar nos três gatilhos
  assert.match(indexHtml, /id="pill-streak"[^>]*aria-expanded="false"/);
  assert.match(indexHtml, /id="profile-btn"[^>]*aria-expanded="false"/);
  assert.match(modosJs, /id="profile-streak"[\s\S]*?aria-expanded="false"/);
  assert.match(perfilJs, /setExpanded\("#pill-streak,#profile-streak", true\)/);
});

test("foguinho: escuro e parado, rolagem interna sem vazar, sem corte em tela baixa", () => {
  assert.match(perfilCss, /button\.pill\{[^}]*animation:none/);
  assert.match(perfilCss, /\.pill\{background:var\(--panel\)/);
  assert.match(perfilCss, /body\.tq-streak-open\{overflow:hidden\}/);
  assert.match(perfilCss, /\.streak-overlay\{overscroll-behavior:contain\}/);
  assert.match(perfilCss, /\.profile-panel\{overscroll-behavior:contain\}/);
  // margin:auto no painel = centra quando cabe, rola inteiro quando não
  assert.match(perfilCss, /\.streak-panel\{margin:auto\}/);
  assert.match(perfilCss, /\.streak-overlay\{[^}]*overflow-y:auto/);
  // abrir já aberto não rouba o foco do gatilho novo
  assert.match(perfilJs, /const trigger = document\.activeElement;/);
  assert.match(perfilJs, /if\(!ov\) return; \/\/ já fechado/);
  // jogar a partir do perfil fecha o drawer junto
  assert.match(perfilJs, /closeStreak\(\{noFocus:true\}\);\s*\n\s*closeProfile\(\{noFocus:true\}\)/);
});

test("320px: prévia de ícone, toast e grade cabem sem rolagem horizontal", () => {
  assert.match(perfilCss, /\.icon-preview>div\{min-width:0;flex:1/);
  assert.match(perfilCss, /\.icon-progress\{width:min\(180px,100%\)\}/);
  assert.match(perfilCss, /\.icon-unlock-toast\{[^}]*max-width:calc\(100vw - 24px\)/);
  assert.match(perfilCss, /\.tq-toast\{[^}]*max-width:calc\(100vw - 24px\)/);
  // grade em 320: painel 320 - padding 36 - borda 2 = 282; 4 colunas
  // de 64 + 3 gaps de 8 = 280 <= 282
  assert.ok(4 * 64 + 3 * 8 <= 320 - 36 - 2);
  assert.match(perfilCss, /@media\(max-width:420px\)\{[\s\S]*?\.icon-grid\{grid-template-columns:repeat\(auto-fill,minmax\(64px,1fr\)\)\}/);
  // alvos >= 44px nos controles dos painéis/toasts
  for (const sel of [".profile-close", ".streak-close", ".icon-unlock-close",
                     ".tq-toast-close", "button.pill", ".profile-btn"])
    assert.match(perfilCss, new RegExp(sel.replace(".", "\\.") + "\\{[^}]*(44px)"), sel);
});

test("contraste AA: bloqueado, requisito e textos do painel", () => {
  const locked = perfilCss.match(/\.icon-pick\.locked\{color:(#[0-9a-f]{6})\}/i)[1];
  assert.ok(contrast(locked, "#1a1a1a") >= 4.5, `bloqueado ${locked}`);
  const req = perfilCss.match(/\.icon-req\{[^}]*color:(#[0-9a-f]{6})/i)[1];
  assert.ok(contrast(req, "#1a1a1a") >= 4.5, `requisito ${req}`);
  assert.ok(contrast("#9a9a9a", "#111111") >= 4.5); // muted no panel
  assert.ok(contrast("#ff9a9a", "#111111") >= 4.5); // erro do nick
  assert.ok(contrast("#ffd23f", "#3a2b00") >= 4.5); // banner offline
  // banner offline abaixo dos modais (não cobre o fechar)
  assert.match(perfilCss, /\.net-banner\{z-index:50\}/);
});

test("perfil: re-render preserva foco, nick digitado e não corre consigo mesmo", () => {
  assert.match(modosJs, /let profileRenderSeq = 0;/);
  assert.match(modosJs, /if\(seq !== profileRenderSeq\) return;/);
  assert.match(modosJs, /data-avatar-icon="\$\{focusIcon\}"/);
  assert.match(modosJs, /nickTyped/);
  assert.match(modosJs, /el\.setAttribute\("aria-busy","true"\)/);
  assert.match(perfilJs, /id="profile" aria-busy="true"/);
});

test("nick único: mensagens, aria-invalid e mesma limpeza do visitante", () => {
  assert.match(perfilJs, /Esse nick já existe, escolhe outro/);
  assert.match(perfilJs, /input\.setAttribute\("aria-invalid","true"\)/);
  assert.match(perfilJs, /\\u202a-\\u202e/); // bidi fora, igual ao cleanName
  assert.match(perfilJs, /aria-busy","true"\);\n\s*const saveLabel/);
  assert.match(modosJs, /aria-describedby="nick-status"/);
});

test("ranking Hoje/Geral: loading na troca, aria-busy, títulos em paralelo", () => {
  assert.match(appJs, /Carregando ranking…/);
  assert.match(appJs, /rankingShownGeral !== geral/);
  assert.match(appJs, /el\.setAttribute\("aria-busy","true"\)/);
  assert.match(appJs, /const geralPromise =/);
  assert.match(appJs, /<caption class="sr-only">Ranking/);
  assert.match(appJs, /mostrando seu resultado salvo neste aparelho/);
  assert.match(appJs, /Ranking indisponível offline/);
  // container sem live-region (não anuncia a tabela inteira a cada troca)
  assert.doesNotMatch(indexHtml, /id="ranking" aria-live/);
  assert.match(indexHtml, /role="group" aria-label="Período do ranking"/);
});

test("ranking da semana: erro/offline diferente de vazio, com loading", () => {
  assert.match(modosJs, /Carregando o desafio da semana…/);
  assert.match(modosJs, /ranking === null/);
  assert.match(modosJs, /Ranking da semana indisponível offline/);
  assert.match(modosJs, /ninguém pontuou ainda/);
});

test("toasts e compartilhar: sem alert, sem duplo clique, foco devolvido", () => {
  assert.match(appJs, /window\.TQ_toast = tqToast;/);
  assert.doesNotMatch(appJs, /[^/]alert\(/);
  assert.doesNotMatch(modosJs, /alert\(/);
  assert.match(modosJs, /if\(shareBusy\) return;/);
  assert.match(modosJs, /btn\.textContent = "Preparando…"/);
  assert.match(appJs, /btn\.textContent = "Preparando…"/);
  // toast de desbloqueio: timer limpo e pausa com foco/mouse
  assert.match(perfilJs, /toast\.addEventListener\("focusin"/);
  assert.match(perfilJs, /if\(timer\) clearTimeout\(timer\);/);
});

test("sala de espera e fila: foco preservado, rede avisada, contador sem live", () => {
  assert.match(appJs, /id="duel-net" role="status"/);
  assert.match(appJs, /a sala atualiza quando a conexão voltar/);
  assert.match(appJs, /\["duel-copy-code","duel-copy-link","duel-whats","duel-leave"\]/);
  assert.match(modosJs, /id="flash-net" role="status"/);
  assert.match(modosJs, /a busca pausa até a conexão voltar/);
  // contador de espera não é live region (não tagarela a cada 2s)
  assert.match(modosJs, /id="flash-wait-time"><\/p>/);
  assert.doesNotMatch(modosJs, /flash-wait-time" role="status"/);
  assert.match(modosJs, /Busca cancelada\. Toca em procurar/);
  assert.match(modosJs, /Essa partida não existe mais/);
});

test("offline: banner, volta da conexão avisa e atualiza o ranking", () => {
  assert.match(appJs, /Conexão voltou! ✅/);
  assert.match(appJs, /let wasOffline = navigator\.onLine===false;/);
  assert.match(indexHtml, /id="net-banner"[^>]*role="status"/);
});
