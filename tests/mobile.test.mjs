// Auditoria mobile do card de chute (css/mobile.css + bindGuess).
// Sem navegador headless: (1) invariantes do CSS/JS que garantem o
// enquadramento e (2) modelo de orçamento de altura com os textos
// REAIS mais longos do catálogo/história (nome, detalhe, fonte),
// nas larguras 320/360/375/390/412/430/480, alturas baixas,
// paisagem e teclado virtual (área útil estimada acima do teclado).
// O modelo é conservador (largura média de caractere + quebra
// gulosa por palavra); ele não substitui o teste no aparelho real.
// Rodar: node --test tests/mobile.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const mobile = read('css/mobile.css');
const app = read('js/app.js');
const index = read('index.html');
const catalog = ['BRL', 'USD', 'EUR', 'GBP', 'JPY'].flatMap(c => {
  const d = JSON.parse(read(`data/catalog-${c}.json`));
  return (Array.isArray(d) ? d : d.products || d.items)
    .map(p => ({ ...p, cur: c }));
});
const historia = (() => {
  const d = JSON.parse(read('data/historia-precos.json'));
  return Array.isArray(d) ? d : d.items;
})();

/* ---------- invariantes ---------- */

test('viewport: teclado não redimensiona o layout (interactive-widget)', () => {
  assert.match(index, /interactive-widget=resizes-visual/);
});

test('sem texto cortado: nenhum line-clamp/ellipsis no mobile', () => {
  assert.doesNotMatch(mobile, /line-clamp|text-overflow\s*:\s*ellipsis/);
  assert.match(mobile, /\.pname\{[^}]*overflow-wrap:anywhere/);
  assert.match(mobile, /\.source\{[^}]*overflow-wrap:anywhere/);
});

test('foto inteira: object-fit contain em retrato, digitando e paisagem', () => {
  const hits = mobile.match(/object-fit:contain/g) || [];
  assert.ok(hits.length >= 2, 'retrato + paisagem');
  assert.doesNotMatch(mobile, /object-fit:cover/);
});

test('card de chute tem teto de altura em svh e a foto é quem encolhe', () => {
  assert.match(mobile, /max-height:calc\(100svh - 110px\)/); // retrato
  assert.match(mobile, /max-height:calc\(100svh - 102px\)/); // paisagem
  assert.match(mobile, /\.p-head\{flex:0 1 auto;min-height:0/);
  assert.match(mobile, /\.p-head \.pimg\{align-self:center;\s*flex:1 1 auto/);
});

test('digitando: teto é a altura acima do teclado (--tq-vvh)', () => {
  assert.match(mobile, /max-height:calc\(var\(--tq-vvh,100svh\) - 12px\)/);
  assert.match(app, /setProperty\(\s*"--tq-vvh"/);
  assert.match(app, /visualViewport\.addEventListener\("resize"/);
  // campo + Chutar lado a lado digitando (botão não cai atrás do teclado)
  assert.match(mobile, /body\.tq-typing[^}]*\.guess-box\{display:grid/);
  assert.match(mobile, /grid-template-areas:"label label" "input btn" "hint hint"/);
});

test('teclado sem toque no campo também compacta (resize do teclado)', () => {
  assert.match(app, /tqEnterTyping\(vvFullH\)/);
  assert.match(app, /vv\.height < vvFullH \* 0\.82/);
  assert.match(app, /focus\(\{preventScroll:true\}\)/);
  assert.match(app, /e\.relatedTarget === guessBtn/);
});

test('paisagem baixa tem layout próprio até 1023px (celular deitado)', () => {
  assert.match(mobile,
    /@media\(orientation:landscape\) and \(max-height:500px\) and \(min-width:560px\) and \(max-width:1023px\)/);
  assert.match(mobile, /\.p-head\{float:left;width:52%/);
});

test('alvos de toque ≥44px no fluxo do chute e nas abas', () => {
  for (const re of [
    /nav\.modes button\{flex:0 0 auto;min-height:44px/, // abas no chute
    /\.guess-box input\[type=text\]\{font-size:28px;\s*min-height:48px/,
    /\.guess-box \.btn\{margin-top:8px;\s*padding:13px;min-height:50px/,
    /select\{min-height:48px;font-size:16px/, // sem zoom do iOS
    /\.btn\{min-height:48px\}/,
  ]) assert.match(mobile, re, String(re));
  // link da fonte da história: alvo ~45px via padding vertical inline
  assert.match(mobile, /\.history-then \.source a\{display:inline;\s*min-height:0;padding:15px 6px/);
});

test('hint reserva altura (erro não empurra o Chutar) e aba ativa visível', () => {
  assert.match(mobile, /#guess-hint\{min-height:17px/);
  assert.doesNotMatch(mobile, /#guess-hint:empty\{display:none\}/);
  assert.match(app, /nav\.scrollWidth > nav\.clientWidth \+ 4/);
});

test('sem rolagem horizontal da página; safe-area no wrap', () => {
  assert.match(read('css/polish.css'), /html,body\{overflow-x:clip\}/);
  assert.match(mobile, /env\(safe-area-inset-left\)/);
  assert.match(mobile, /\.ad-slot\{max-width:100%;overflow:hidden\}/);
  assert.match(mobile, /\.rank-title\{white-space:normal\}/);
});

/* ---------- modelo de orçamento de altura ---------- */

// Largura estimada do texto: caractere comum = factor*font,
// CJK/emoji = 1em. Quebra gulosa por palavra (overflow-wrap:anywhere
// permite partir palavra maior que a linha).
const charW = (ch, font, factor) =>
  (/[\u1100-\u11ff\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1faff}\u2600-\u27bf]/u
    .test(ch) ? font : font * factor);
const textW = (t, font, factor) =>
  [...t].reduce((n, ch) => n + charW(ch, font, factor), 0);
function lines(text, width, font, factor = 0.5) {
  if (!text) return 0;
  let n = 1, cur = 0;
  for (const word of String(text).split(/\s+/)) {
    const w = textW(word, font, factor);
    const space = cur ? font * factor : 0;
    if (cur && cur + space + w > width) { n++; cur = 0; }
    if (w > width) { // palavra gigante: parte em qualquer lugar
      const extra = Math.ceil((w - (width - cur)) / width);
      n += Math.max(0, extra); cur = (cur + w) % width || width;
    } else cur += (cur ? font * factor : 0) + w;
  }
  return n;
}
const lh = (font, mult) => font * mult;

// Pior info (categoria+nome+detalhe+fonte) entre produtos reais.
const worstCache = new Map();
function worstInfo(width, opts) {
  const key = [width, opts.nameF, opts.nameFLong, opts.srcF,
    opts.pool.length].join('|');
  if (worstCache.has(key)) return worstCache.get(key);
  const { nameF, nameLh, srcF, srcLh, catH, pool,
          nameFLong = nameF } = opts;
  let worst = 0, who = null;
  for (const p of pool) {
    const f = [...p.name].length > 64 ? nameFLong : nameF;
    const h = catH + 7
      + lines(p.name, width, f, 0.52) * lh(f, f === nameF ? nameLh : 1.12)
      + (p.priceNote
        ? lines('Detalhe que muda o preço: ' + p.priceNote, width, srcF)
          * lh(srcF, srcLh) : 0)
      + lines(`Valor tirado de: ${p.store} · conferido em 22/12/2026`,
          width, srcF) * lh(srcF, srcLh);
    if (h > worst) { worst = h; who = p; }
  }
  const out = { h: worst, who };
  worstCache.set(key, out);
  return out;
}
const facilMedio = catalog.filter(p =>
  ['facil', 'medio'].includes(p.difficulty));
const META = {
  daily: 'Produto 5 de 5 · rodada de hoje · 3 fáceis · 2 médios',
  free: 'Modo livre · Absurdos · 12 produtos · 12.345 pts',
  weekly: '🏆 Semana 2026-W52 · Eletrodoméstico · produto 5 de 5 · treino',
  duel: 'Duelo K7P2QX · ' + 'A'.repeat(24) + ' × ' + 'B'.repeat(24)
    + ' · produto 5 de 5',
  flash: '⚡ Duelo relâmpago · 1 produto · quem chegar mais perto ganha',
  history: '🕰️ História do preço · produto 5 de 5',
};
const guessFixed = (labelF = 12.5) =>
  6 + lh(labelF, 1.2) + 2 + 48 + 4 + 17 + 8 + 50; // rótulo+campo+hint+botão

function portraitCard(w, h, mode) {
  const wrapPad = w <= 360 ? 12 : 14;
  const cardPadH = w <= 360 ? 12 : 14;
  const contentW = w - 2 * wrapPad - 2 * cardPadH;
  const low = h <= 700, veryLow = h <= 660;
  const nameF = veryLow ? 16 : low ? 17 : 18;
  const nameFLong = veryLow ? 13.5 : low ? 14 : 15;
  const srcF = veryLow ? 11 : low ? 12 : 12.5;
  const srcLh = veryLow ? 1.3 : 1.35;
  const meta = lines(META[mode], contentW, low ? 12 : 12.5)
    * lh(low ? 12 : 12.5, 1.3);
  const dots = low ? 0 : 3 + 6 + 6;
  const bigq = veryLow ? 0 : low ? 4 + 26 : 6 + 32;
  const photoFloor = veryLow ? 32 : low ? 48 : 64;
  let extra = 0, info;
  if (mode === 'history') {
    let worst = 0;
    for (const it of historia) {
      const src = it.prices.map(p => p.source || '')
        .sort((a, b) => b.length - a.length)[0];
      const nf = [...it.name].length > 64 ? nameFLong : nameF;
      const hInfo = 13 + 7
        + lines(it.name, contentW, nf, 0.52)
          * lh(nf, nf === nameF ? 1.18 : 1.12)
        + lines(it.note || '', contentW, srcF) * lh(srcF, srcLh);
      const thenSrcF = low ? 11.5 : 12;
      const then = (low ? 6 : 8) + 6 + lh(veryLow ? 22 : low ? 24 : 28, 1.1)
        + lines('Fonte: ' + src + ' Ver fonte',
            contentW - 20, thenSrcF) * lh(thenSrcF, 1.35);
      const q = 4 + lh(veryLow ? 16 : low ? 17 : 18, 1.2);
      worst = Math.max(worst, hInfo + then + q);
    }
    info = worst;
  } else {
    const pool = mode === 'free' || mode === 'weekly' ? catalog : facilMedio;
    info = worstInfo(contentW, {
      nameF, nameFLong, nameLh: 1.18, srcF, srcLh, catH: 19, pool,
    }).h;
    if (mode === 'flash') {
      const whoW = (contentW - 16 - 16) / 2 - 8;
      const avatar = veryLow ? 20 : low ? 24 : 32;
      const f = veryLow ? 12 : low ? 12.5 : 14;
      const txtLines = lines('A'.repeat(24) + ' você',
        whoW - avatar - 6, f);
      extra = (veryLow ? 4 : low ? 12 : 16)
        + Math.max(avatar, txtLines * lh(f, 1.2))
        + (veryLow ? 8 : low ? 12 : 16);
    }
  }
  const card = (veryLow ? 16 : low ? 20 : 24) + meta + dots + 6 /* margem foto */
    + photoFloor + info + extra + bigq + guessFixed();
  return { card, avail: h - 110 };
}

test('retrato: card inteiro cabe num enquadramento (pior produto real)', t => {
  let minSlack = Infinity, where = '';
  const viewports = [
    [320, 568], [320, 640], [360, 640], [360, 740], [375, 667],
    [375, 812], [390, 844], [412, 915], [430, 932], [480, 800],
    [480, 640],
  ];
  for (const [w, h] of viewports)
    for (const mode of Object.keys(META)) {
      const { card, avail } = portraitCard(w, h, mode);
      if (avail - card < minSlack) { minSlack = avail - card;
        where = `${mode} ${w}x${h}`; }
      assert.ok(card <= avail,
        `${mode} ${w}x${h}: card ${card.toFixed(0)} > disponível ${avail}`);
    }
  t.diagnostic(`folga mínima retrato: ${minSlack.toFixed(0)}px (${where})`);
});

function typingCard(w, avail, mode) {
  const wrapPad = w <= 360 ? 12 : 14;
  const contentW = w - 2 * wrapPad - 24; // card padding 12+12
  const photo = Math.min(64, Math.max(48, avail * 0.17));
  const infoW = contentW - photo - 8;
  const guess = 6 + lh(12, 1.2) + 2 + 48 + 3 + 16; // grade campo+botão
  let body;
  if (mode === 'history') {
    let worst = 0;
    for (const it of historia) {
      const src = it.prices.map(p => p.source || '')
        .sort((a, b) => b.length - a.length)[0];
      const info = 13 + 5
        + lines(it.name, infoW, 14.5, 0.52) * lh(14.5, 1.15)
        + lines(it.note || '', infoW, 10.5) * lh(10.5, 1.3);
      const then = 6 + 4 + 4 + lh(19, 1.1)
        + lines('Fonte: ' + src + ' Ver fonte',
            contentW - 20, 10) * lh(10, 1.35);
      worst = Math.max(worst,
        Math.max(photo, info) + then + 4 + lh(14.5, 1.2));
    }
    body = worst;
  } else {
    const pool = mode === 'free' || mode === 'weekly' ? catalog : facilMedio;
    const info = worstInfo(infoW, {
      nameF: 15, nameFLong: 13, nameLh: 1.15, srcF: 11, srcLh: 1.3,
      catH: 19, pool,
    }).h - 2; // margens do nome digitando são 2+3
    body = Math.max(photo, info);
  }
  return { card: 20 + body + guess, avail: avail - 12 };
}

test('digitando (teclado aberto): foto+campo+Chutar acima do teclado', t => {
  let minSlack = Infinity, where = '';
  // Área útil estimada acima do teclado numérico (~42% da altura).
  const viewports = [
    [320, 568], [360, 640], [375, 667], [390, 844], [412, 915],
    [430, 932], [480, 800],
  ];
  for (const [w, h] of viewports)
    for (const mode of Object.keys(META)) {
      const { card, avail } = typingCard(w, Math.round(h * 0.58), mode);
      if (avail - card < minSlack) { minSlack = avail - card;
        where = `${mode} ${w}x${h}`; }
      assert.ok(card <= avail,
        `${mode} ${w}x${h} digitando: card ${card.toFixed(0)} > ${avail}`);
    }
  t.diagnostic(`folga mínima digitando: ${minSlack.toFixed(0)}px (${where})`);
});

function landscapeCard(w, h, mode, typing = false) {
  const contentW = w - 28 - 32;
  const leftW = typing ? contentW * 0.50 : contentW * 0.52;
  const rightW = contentW - leftW - (typing ? 14 : 16);
  const avail = typing ? Math.round(h * 0.55) : h;
  const meta = !typing && h > 360
    ? lines(META[mode], contentW, 12) * lh(12, 1.3) + 6 : 0;
  const photo = typing
    ? Math.min(100, Math.max(40, avail - 140))
    : Math.min(190, Math.max(36, h - 288));
  let info;
  if (mode === 'history') {
    info = Math.max(...historia.map(it => (typing ? 0 : 13) + 5
      + lines(it.name, leftW, typing ? 14 : 15, 0.52)
        * lh(typing ? 14 : 15, 1.12)
      + (typing ? 0
        : lines(it.note || '', leftW, 11) * lh(11, 1.25))));
  } else {
    const pool = mode === 'free' || mode === 'weekly' ? catalog : facilMedio;
    info = worstInfo(leftW, {
      nameF: typing ? 14 : 15, nameFLong: typing ? 12 : 13,
      nameLh: 1.12, srcF: 11, srcLh: 1.25, catH: 19, pool,
    }).h - 2;
    if (typing) { // detalhe/fonte somem só digitando deitado
      info = Math.max(...pool.map(p => {
        const f = [...p.name].length > 64 ? 12 : 14;
        return 5 + lines(p.name, leftW, f, 0.52) * lh(f, 1.12);
      }));
    }
  }
  const left = photo + 6 + info;
  const guess = 6 + lh(12.5, 1.2) + 2
    + (mode === 'flash' && !typing ? 55 : 48) + 3 + 16;
  let right = guess;
  if (mode === 'flash' && !typing) {
    const whoW = (rightW - 16 - 16) / 2 - 8;
    right += 8 + Math.max(24,
      lines('A'.repeat(24) + ' você', whoW - 30, 12.5) * lh(12.5, 1.2)) + 12;
  }
  if (mode === 'history') {
    const then = typing
      ? 5 + 5 + lh(20, 1.1)
      : Math.max(...historia.map(it => {
          const src = it.prices.map(p => p.source || '')
            .sort((a, b) => b.length - a.length)[0];
          return 6 + 6 + lh(24, 1.1)
            + lines('Fonte: ' + src + ' Ver fonte',
                rightW - 20, 11.5) * lh(11.5, 1.3);
        }));
    right += then + 4 + lh(typing ? 15 : 16, 1.2);
  }
  const card = (typing || h <= 360 ? 20 : 24) + meta
    + Math.max(left, right);
  return { card, avail: typing ? avail - 12 : h - 102 };
}

test('paisagem baixa: duas colunas cabem, inclusive digitando', t => {
  let minSlack = Infinity, where = '';
  const viewports = [
    [568, 320], [667, 375], [740, 360], [844, 390], [915, 412],
    [932, 430],
  ];
  for (const [w, h] of viewports)
    for (const mode of Object.keys(META))
      for (const typing of [false, true]) {
        const { card, avail } = landscapeCard(w, h, mode, typing);
        if (avail - card < minSlack) { minSlack = avail - card;
          where = `${mode} ${w}x${h}${typing ? ' digitando' : ''}`; }
        assert.ok(card <= avail,
          `${mode} ${w}x${h}${typing ? ' digitando' : ''}: ` +
          `card ${card.toFixed(0)} > disponível ${avail}`);
      }
  t.diagnostic(`folga mínima paisagem: ${minSlack.toFixed(0)}px (${where})`);
});

test('celular em pé: nenhum layout escolhido por faixa de altura', () => {
  for (const f of ['css/mobile.css', 'css/acabamento.css']) {
    const medias = read(f).match(/@media[^{]*/g) || [];
    for (const m of medias.filter(m => /height/.test(m)))
      assert.ok(/min-width:(560|700|1024)px/.test(m), `${f}: ${m}`);
  }
});

test('modo digitando: saída em camadas (timer, toque fora, arrasto, botão)', () => {
  const app = read('js/app.js');
  assert.match(app, /setInterval\([\s\S]*?tqKbClosed\(\)[\s\S]*?\}, 150\)/);
  assert.match(app, /addEventListener\("pointercancel", solta/);
  assert.match(app, /addEventListener\("touchmove"/);
  assert.match(app, /class="tq-done"/);
  assert.match(app, /el\.blur\(\)/);
});

test('modo digitando: só entra com foco, e não reentra depois de sair', () => {
  const app = read('js/app.js');
  assert.match(app, /campo\._tqSaiu \|\| document\.activeElement !== campo\) return/);
  assert.match(app, /\(\)=>\{ userTouchedGuess = true; input\._tqSaiu = false; \}/);
  assert.doesNotMatch(app, /userActivation\.isActive\)\)\s*setTyping/);
});
