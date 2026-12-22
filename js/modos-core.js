/*
 * Tá Quanto? — lógica pura dos modos novos (js/modos-core.js)
 *
 * Sem DOM, sem fetch, sem Supabase: só funções determinísticas e testáveis.
 * No navegador expõe window.TQ_MODOS; em Node, module.exports.
 *
 * Quem usa (front, fora deste arquivo):
 * - Desafio da semana: weekTheme() / weeklyProducts() escolhem tema e os
 *   produtos da semana (mesmos em qualquer aparelho, sem servidor).
 * - Níveis e conquistas: LEVELS / levelFor() / ACHIEVEMENTS /
 *   achievementsFor() a partir dos pontos/estatísticas da conta
 *   (public.player_stats + somas do ranking, ver supabase/schema-modos.sql).
 * - Duelo relâmpago: nextMatchAction() decide o que fazer com as linhas de
 *   public.flash_queue vindas do polling; flashWinner()/flashExpired()
 *   fecham a partida.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.TQ_MODOS = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* Semana ISO (segunda a domingo)                                      */
  /* ------------------------------------------------------------------ */

  // Aceita Date, timestamp (ms) ou string 'YYYY-MM-DD'. O dia de
  // calendário é SEMPRE o de America/Sao_Paulo: a rodada do dia e o
  // desafio da semana viram à meia-noite de São Paulo para todo mundo,
  // esteja o jogador em Tóquio ou em Lisboa. String 'YYYY-MM-DD' já é
  // um dia de calendário (chave pronta) e passa direto. A conta da
  // semana em si é feita em UTC sobre esse dia, então horário de verão
  // não desloca a virada.
  var spFormatter = null;
  try {
    spFormatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric', month: '2-digit', day: '2-digit'
    });
  } catch (e) { spFormatter = null; }

  function toYmd(date) {
    if (typeof date === 'string') {
      var m = date.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (m) return { y: +m[1], mo: +m[2] - 1, d: +m[3] };
      date = new Date(date);
    }
    if (typeof date === 'number') date = new Date(date);
    if (!(date instanceof Date) || isNaN(date.getTime())) date = new Date();
    if (spFormatter) {
      var parts = {};
      spFormatter.formatToParts(date).forEach(function (part) {
        parts[part.type] = part.value;
      });
      if (parts.year && parts.month && parts.day) {
        return { y: +parts.year, mo: +parts.month - 1, d: +parts.day };
      }
    }
    // Sem Intl com fuso (navegador muito antigo): São Paulo é UTC-3 fixo
    // desde 2019 (sem horário de verão), então deslocar -3h aproxima bem.
    var sp = new Date(date.getTime() - 3 * 3600 * 1000);
    return { y: sp.getUTCFullYear(), mo: sp.getUTCMonth(), d: sp.getUTCDate() };
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  // spDateKey(date?) -> 'YYYY-MM-DD' do dia em America/Sao_Paulo.
  // É a chave da rodada diária (sorteio, localStorage e ranking).
  function spDateKey(date) {
    var p = toYmd(date == null ? new Date() : date);
    return p.y + '-' + pad2(p.mo + 1) + '-' + pad2(p.d);
  }

  // addDaysKey('YYYY-MM-DD', n) -> outra chave, aritmética de calendário
  // pura (UTC), imune a fuso: ontem/amanhã/semana passada da chave dada.
  function addDaysKey(key, days) {
    var p = toYmd(key);
    var d = new Date(Date.UTC(p.y, p.mo, p.d) + (Number(days) || 0) * 864e5);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' +
      pad2(d.getUTCDate());
  }

  // Quinta-feira da semana ISO do dia dado (a semana ISO é a do ano que
  // contém a sua quinta-feira — é isso que resolve a virada de ano:
  // 2025-12-29 já é 2026-W01, 2027-01-01 ainda é 2026-W53).
  function isoThursday(date) {
    var p = toYmd(date);
    var d = new Date(Date.UTC(p.y, p.mo, p.d));
    var dayNum = (d.getUTCDay() + 6) % 7; // segunda=0 ... domingo=6
    d.setUTCDate(d.getUTCDate() - dayNum + 3); // quinta da mesma semana
    return d;
  }

  function isoYearWeek(date) {
    var thu = isoThursday(date);
    var isoYear = thu.getUTCFullYear();
    // Primeira quinta-feira do ano ISO: 4 de janeiro sempre cai na semana 1.
    var jan4 = new Date(Date.UTC(isoYear, 0, 4));
    var jan4Day = (jan4.getUTCDay() + 6) % 7;
    var firstThu = new Date(Date.UTC(isoYear, 0, 4 - jan4Day + 3));
    var week = 1 + Math.round((thu - firstThu) / (7 * 24 * 3600 * 1000));
    return { isoYear: isoYear, week: week, thursday: thu };
  }

  // isoWeekKey(new Date(2026, 11, 21)) -> '2026-W52'
  function isoWeekKey(date) {
    var yw = isoYearWeek(date);
    return yw.isoYear + '-W' + (yw.week < 10 ? '0' : '') + yw.week;
  }

  /* ------------------------------------------------------------------ */
  /* Tema da semana                                                      */
  /* ------------------------------------------------------------------ */

  // Categorias únicas, ordenadas por código de caractere (não localeCompare,
  // que pode variar por aparelho/idioma e mudaria o tema entre jogadores).
  function sortedUnique(values) {
    var seen = {}, out = [];
    (values || []).forEach(function (v) {
      if (typeof v === 'string' && v && !seen[v]) { seen[v] = true; out.push(v); }
    });
    out.sort(function (a, b) { return a < b ? -1 : a > b ? 1 : 0; });
    return out;
  }

  /*
   * weekTheme(date, categories) -> { weekKey, theme, categories: [theme] }
   *
   * Rotação determinística: o índice é o número absoluto da semana (quintas
   * desde a época) módulo o total de categorias ordenadas. Usar o número
   * absoluto — e não só "semana + ano" — garante que semanas seguidas
   * avancem exatamente 1 passo também na virada de ano (52/53 -> 01), ou
   * seja, com >= 2 categorias o tema nunca repete duas semanas seguidas.
   * Mesma semana + mesmas categorias = mesmo tema em qualquer aparelho.
   * categories vazio -> theme null e categories [].
   */
  function weekTheme(date, categories) {
    var weekKey = isoWeekKey(date);
    var cats = sortedUnique(categories);
    if (!cats.length) return { weekKey: weekKey, theme: null, categories: [] };
    var thuMs = isoThursday(date).getTime();
    var weekSerial = Math.round(thuMs / (7 * 24 * 3600 * 1000));
    var idx = ((weekSerial % cats.length) + cats.length) % cats.length;
    return { weekKey: weekKey, theme: cats[idx], categories: [cats[idx]] };
  }

  /* ------------------------------------------------------------------ */
  /* Produtos da semana                                                  */
  /* ------------------------------------------------------------------ */

  // Hash de string (FNV-1a) + RNG mulberry32: pequeno, rápido e idêntico
  // em qualquer navegador/Node — é o que torna o sorteio reproduzível.
  function hashSeed(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Embaralha uma cópia ordenada por slug: a ordem em que o catálogo chegou
  // não pode mudar o sorteio entre aparelhos.
  function shuffledBySlug(products, rng) {
    var arr = products.slice().sort(function (a, b) {
      var sa = String(a.slug || ''), sb = String(b.slug || '');
      return sa < sb ? -1 : sa > sb ? 1 : 0;
    });
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  /*
   * weeklyProducts(catalog, date, currency, count=10)
   *   -> { products, theme, weekKey, completedWithOthers }
   *
   * - catalog: array de produtos { slug, category, currency, ... } (o mesmo
   *   formato dos data/catalog-*.json; pode vir só da moeda ou misturado).
   * - O tema sai das categorias presentes NAQUELA moeda (senão o tema podia
   *   não ter nenhum produto na moeda escolhida); por isso o tema pode
   *   diferir entre moedas na mesma semana. Produto sem currency entra em
   *   qualquer moeda (catálogo de teste); com currency diferente, fica fora.
   * - Categoria minúscula não vira tema: só entram na rotação categorias
   *   com pelo menos metade de count produtos na moeda (senão a "semana do
   *   Tênis" teria 1 tênis e 9 produtos aleatórios). Se isso deixar menos
   *   de 4 categorias elegíveis, o mínimo cai até haver 4 (ou todas, em
   *   catálogo pequeno) — moeda com catálogo menor continua tendo tema.
   * - Sorteio determinístico com seed semana+moeda+tema, sem repetir slug.
   * - Se o tema tiver menos que count produtos, completa com outros da
   *   mesma moeda (também determinístico) e completedWithOthers = true.
   * - Se a moeda inteira tiver menos que count, devolve o que houver.
   */
  function weeklyProducts(catalog, date, currency, count) {
    if (count == null) count = 10;
    count = Math.max(0, Math.floor(Number(count) || 0));

    var seenSlug = {}, pool = [];
    (Array.isArray(catalog) ? catalog : []).forEach(function (p) {
      if (!p || typeof p !== 'object') return;
      if (currency && p.currency && p.currency !== currency) return;
      var key = String(p.slug || p.name || '');
      if (key && seenSlug[key]) return;
      if (key) seenSlug[key] = true;
      pool.push(p);
    });

    // Categorias elegíveis para tema (ver comentário acima): pelo menos
    // metade de count produtos, relaxando até haver 4 elegíveis.
    var porCategoria = {};
    pool.forEach(function (p) {
      if (p.category) porCategoria[p.category] = (porCategoria[p.category] || 0) + 1;
    });
    var todasCategorias = Object.keys(porCategoria);
    var minimo = Math.max(1, Math.ceil(count / 2));
    var elegiveis = todasCategorias.filter(function (c) { return porCategoria[c] >= minimo; });
    while (elegiveis.length < Math.min(4, todasCategorias.length) && minimo > 1) {
      minimo--;
      elegiveis = todasCategorias.filter(function (c) { return porCategoria[c] >= minimo; });
    }

    var info = weekTheme(date, elegiveis);
    var rng = mulberry32(hashSeed(info.weekKey + '|' + (currency || '') + '|' + (info.theme || '')));

    var doTema = pool.filter(function (p) { return info.theme && p.category === info.theme; });
    var outros = pool.filter(function (p) { return !(info.theme && p.category === info.theme); });

    var products = shuffledBySlug(doTema, rng).slice(0, count);
    var completedWithOthers = false;
    if (products.length < count) {
      var extra = shuffledBySlug(outros, rng).slice(0, count - products.length);
      if (extra.length) completedWithOthers = true;
      products = products.concat(extra);
    }
    return {
      products: products,
      theme: info.theme,
      weekKey: info.weekKey,
      completedWithOthers: completedWithOthers
    };
  }

  /* ------------------------------------------------------------------ */
  /* Níveis (pontos acumulados da conta)                                 */
  /* ------------------------------------------------------------------ */

  // Escada oficial de 8 níveis (estilo 8 Ball Pool, aprovada pelo Shi).
  // A rodada diária rende até 5.000/dia, então Lenda (120 mil) é conquista
  // de meses de jogo, não de uma semana.
  var LEVELS = [
    { level: 1, title: 'Novato', minPoints: 0, icon: '🎱' },
    { level: 2, title: 'Amador', minPoints: 2500, icon: '🎲' },
    { level: 3, title: 'Promessa', minPoints: 7500, icon: '⭐' },
    { level: 4, title: 'Profissional', minPoints: 15000, icon: '🔥' },
    { level: 5, title: 'Mestre do Preço', minPoints: 30000, icon: '🎯' },
    { level: 6, title: 'Grão-Mestre', minPoints: 50000, icon: '♟️' },
    { level: 7, title: 'Campeão do Chute', minPoints: 80000, icon: '🏆' },
    { level: 8, title: 'Lenda do Chute', minPoints: 120000, icon: '👑' }
  ];

  function nonNegative(value) {
    var n = Number(value);
    return isFinite(n) && n > 0 ? n : 0;
  }

  // levelFor(points) -> { level, title, icon, minPoints, nextTitle,
  //   nextMinPoints, progress0a1, pointsToNext }
  // No topo: nextTitle/nextMinPoints = null, progress0a1 = 1, pointsToNext = 0.
  function levelFor(points) {
    var pts = nonNegative(points);
    var current = LEVELS[0];
    for (var i = 0; i < LEVELS.length; i++) {
      if (pts >= LEVELS[i].minPoints) current = LEVELS[i];
    }
    var next = LEVELS[current.level] || null; // level é 1-based: próximo índice = level
    if (!next) {
      return {
        level: current.level, title: current.title, icon: current.icon,
        minPoints: current.minPoints, nextTitle: null, nextMinPoints: null,
        progress0a1: 1, pointsToNext: 0
      };
    }
    var span = next.minPoints - current.minPoints;
    return {
      level: current.level, title: current.title, icon: current.icon,
      minPoints: current.minPoints, nextTitle: next.title,
      nextMinPoints: next.minPoints,
      progress0a1: Math.min(1, Math.max(0, (pts - current.minPoints) / span)),
      pointsToNext: next.minPoints - pts
    };
  }

  /* ------------------------------------------------------------------ */
  /* Conquistas                                                          */
  /* ------------------------------------------------------------------ */

  // metric nomeia o campo de stats que alimenta a conquista:
  // dailyRounds, bestStreak, closeGuesses (quentíssimo/cravou), totalGuesses,
  // duelWins (duelo normal por código), flashWins (relâmpago), weeklyWins,
  // totalPoints (pontos acumulados da conta).
  var ACHIEVEMENTS = [
    { id: 'primeira-rodada', icon: '🌱', title: 'Primeiro chute',
      description: 'Complete sua primeira rodada diária.', goal: 1, metric: 'dailyRounds' },
    { id: 'streak-7', icon: '🔥', title: 'Semana perfeita',
      description: 'Jogue 7 dias seguidos.', goal: 7, metric: 'bestStreak' },
    { id: 'streak-30', icon: '🏆', title: 'Mês sem faltar',
      description: 'Jogue 30 dias seguidos.', goal: 30, metric: 'bestStreak' },
    { id: 'colados-3', icon: '🎯', title: 'Quase cravou',
      description: 'Fique quentíssimo ou crave o preço 3 vezes.', goal: 3, metric: 'closeGuesses' },
    { id: 'colados-25', icon: '🧲', title: 'Mira calibrada',
      description: 'Fique quentíssimo ou crave o preço 25 vezes.', goal: 25, metric: 'closeGuesses' },
    { id: 'chutes-100', icon: '💯', title: 'Centenário',
      description: 'Chute o preço de 100 produtos.', goal: 100, metric: 'totalGuesses' },
    { id: 'chutes-1000', icon: '🚀', title: 'Mil chutes',
      description: 'Chute o preço de 1.000 produtos.', goal: 1000, metric: 'totalGuesses' },
    { id: 'duelo-1', icon: '⚔️', title: 'Primeiro duelo',
      description: 'Vença 1 duelo contra outro jogador.', goal: 1, metric: 'duelWins' },
    { id: 'duelo-10', icon: '🥊', title: 'Rei do duelo',
      description: 'Vença 10 duelos contra outros jogadores.', goal: 10, metric: 'duelWins' },
    { id: 'relampago-5', icon: '⚡', title: 'Relâmpago',
      description: 'Vença 5 duelos relâmpago.', goal: 5, metric: 'flashWins' },
    { id: 'campeao-semana', icon: '🏅', title: 'Campeão da semana',
      description: 'Termine uma semana em 1º no Desafio da Semana.', goal: 1, metric: 'weeklyWins' },
    { id: 'pontos-50000', icon: '💎', title: '50 mil pontos',
      description: 'Acumule 50.000 pontos na conta.', goal: 50000, metric: 'totalPoints' }
  ];

  // achievementsFor(stats) -> [{ id, icon, title, description, goal,
  //   current, unlocked, progress0a1 }] — campo faltando em stats conta 0.
  function achievementsFor(stats) {
    stats = stats || {};
    return ACHIEVEMENTS.map(function (a) {
      var current = nonNegative(stats[a.metric]);
      return {
        id: a.id, icon: a.icon, title: a.title, description: a.description,
        goal: a.goal, current: current, unlocked: current >= a.goal,
        progress0a1: Math.min(1, current / a.goal)
      };
    });
  }

  /* ------------------------------------------------------------------ */
  /* Duelo relâmpago: matchmaking puro                                   */
  /* ------------------------------------------------------------------ */

  // created_at/expires_at podem vir como ms, ISO string (Supabase) ou Date.
  function toMs(value) {
    if (value == null) return null;
    if (value instanceof Date) return value.getTime();
    if (typeof value === 'number') return isFinite(value) ? value : null;
    var t = Date.parse(value);
    return isNaN(t) ? null : t;
  }

  // Linha da fila expirada? Vale o expires_at; sem ele, created_at + 60s.
  function queueRowExpired(row, nowMs) {
    var exp = toMs(row.expires_at);
    if (exp != null) return exp <= nowMs;
    var created = toMs(row.created_at);
    if (created != null) return created + 60000 <= nowMs;
    return false;
  }

  /*
   * nextMatchAction(queueRows, myKey, nowMs)
   *   -> { action: 'wait' }
   *    | { action: 'pair', partnerKey }
   *    | { action: 'matched', matchId }
   *    | { action: 'expired' }
   *
   * Contrato: queueRows são as linhas de public.flash_queue (incluindo a
   * minha, já inserida pelo front antes de começar o polling), cada uma com
   * { player_key, status, match_id, created_at, expires_at, currency }.
   * A moeda é tratada AQUI dentro: só pareia com waiting da mesma moeda
   * que a minha linha (linha sem currency não bloqueia o pareamento).
   *
   * Quem pareia é quem chegou DEPOIS: só retorno 'pair' se o parceiro
   * waiting mais antigo entrou na fila antes de mim. Se eu sou o mais
   * antigo, retorno 'wait' e o próximo a chegar me pareia — assim os dois
   * lados não tentam criar a partida ao mesmo tempo (menos corrida; o
   * resíduo está documentado em supabase/schema-modos.sql).
   *
   * 'expired' = minha linha sumiu, foi cancelada/encerrada ou passou do
   * expires_at: o front sai da busca (ou entra de novo com player_key novo).
   * Parceiro expirado nunca é escolhido.
   */
  function nextMatchAction(queueRows, myKey, nowMs) {
    var now = toMs(nowMs);
    if (now == null) now = Date.now();
    var rows = Array.isArray(queueRows) ? queueRows : [];

    var mine = null;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i] && rows[i].player_key === myKey) { mine = rows[i]; break; }
    }
    if (!mine) return { action: 'expired' };
    if (mine.status === 'matched' && mine.match_id) {
      return { action: 'matched', matchId: mine.match_id };
    }
    if (mine.status !== 'waiting') return { action: 'expired' };
    if (queueRowExpired(mine, now)) return { action: 'expired' };

    var myCreated = toMs(mine.created_at);
    var candidates = rows.filter(function (r) {
      if (!r || r.player_key === myKey || r.status !== 'waiting') return false;
      if (mine.currency && r.currency && r.currency !== mine.currency) return false;
      if (queueRowExpired(r, now)) return false;
      return true;
    }).sort(function (a, b) {
      var ca = toMs(a.created_at), cb = toMs(b.created_at);
      if (ca !== cb) return (ca == null ? Infinity : ca) - (cb == null ? Infinity : cb);
      var ka = String(a.player_key), kb = String(b.player_key);
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });

    if (!candidates.length) return { action: 'wait' };
    var partner = candidates[0];
    var partnerCreated = toMs(partner.created_at);

    // Só o mais novo pareia; o mais antigo espera ser pareado.
    var partnerIsOlder =
      partnerCreated != null && myCreated != null
        ? partnerCreated < myCreated ||
          (partnerCreated === myCreated && String(partner.player_key) < String(myKey))
        : false;
    if (!partnerIsOlder) return { action: 'wait' };

    return { action: 'pair', partnerKey: partner.player_key };
  }

  // flashWinner(guessA, guessB, price) -> 'a' | 'b' | 'tie'
  // Quem chutou mais perto do preço vence; distância exatamente igual é
  // empate. Chute inválido/ausente perde para chute válido (timeout de um
  // lado só); os dois inválidos, ou preço inválido, é empate.
  function flashWinner(guessA, guessB, price) {
    var p = Number(price);
    if (!isFinite(p) || p <= 0) return 'tie';
    var a = Number(guessA), b = Number(guessB);
    var aOk = isFinite(a) && a > 0, bOk = isFinite(b) && b > 0;
    if (!aOk && !bOk) return 'tie';
    if (!aOk) return 'b';
    if (!bOk) return 'a';
    var da = Math.abs(a - p), db = Math.abs(b - p);
    if (da === db) return 'tie';
    return da < db ? 'a' : 'b';
  }

  // flashExpired(createdAtMs, nowMs, timeoutMs=60000) -> boolean
  // Aceita ms, ISO string ou Date nos dois primeiros argumentos.
  function flashExpired(createdAtMs, nowMs, timeoutMs) {
    var created = toMs(createdAtMs);
    var now = toMs(nowMs);
    if (created == null || now == null) return false;
    var timeout = timeoutMs == null ? 60000 : Number(timeoutMs);
    if (!isFinite(timeout) || timeout < 0) timeout = 60000;
    return now - created >= timeout;
  }

  /* ------------------------------------------------------------------ */
  /* Pontuação (mesma fórmula do js/app.js, para reuso e teste)          */
  /* ------------------------------------------------------------------ */

  // 1000 pontos cravando, caindo com o erro em escala log: chutar 4x ou
  // 1/4 do preço zera. Piso 0.
  function scoreFor(guessCents, priceCents) {
    guessCents = Number(guessCents); priceCents = Number(priceCents);
    if (!isFinite(guessCents) || !isFinite(priceCents) ||
        guessCents <= 0 || priceCents <= 0) return 0;
    var ratio = Math.abs(Math.log(guessCents / priceCents));
    return Math.max(0, Math.round(1000 * (1 - ratio / Math.log(4))));
  }

  return {
    spDateKey: spDateKey,
    addDaysKey: addDaysKey,
    isoWeekKey: isoWeekKey,
    weekTheme: weekTheme,
    weeklyProducts: weeklyProducts,
    LEVELS: LEVELS,
    levelFor: levelFor,
    ACHIEVEMENTS: ACHIEVEMENTS,
    achievementsFor: achievementsFor,
    nextMatchAction: nextMatchAction,
    flashWinner: flashWinner,
    flashExpired: flashExpired,
    scoreFor: scoreFor
  };
});
