/*
 * Tá Quanto? — lógica pura dos modos novos (js/modos-core.js)
 *
 * Sem DOM, sem fetch, sem Supabase: só funções determinísticas e testáveis.
 * No navegador expõe window.TQ_MODOS; em Node, module.exports.
 *
 * Quem usa (front, fora deste arquivo):
 * - Dificuldade: difficultyOf() / dailyProducts() / freePool() /
 *   commonPool() / pickRandomProducts() — item nichado/absurdo
 *   ("dificil" no catálogo) só aparece onde o jogador pediu desafio:
 *   rodada do dia 3 facil + 2 medio misturando áreas com produto
 *   famoso de cada uma, livre pelo seletor, duelo e
 *   relâmpago só facil+medio, semana com até metade dificil.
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

  /* ------------------------------------------------------------------ */
  /* Dificuldade dos produtos                                            */
  /* ------------------------------------------------------------------ */

  /*
   * Campo do catálogo: "difficulty": "facil" | "medio" | "dificil".
   * - facil   = produto comum, preço que todo mundo tem noção.
   * - medio   = conhecido, mas o preço varia / exige pensar.
   * - dificil = nichado/absurdo (luxo, colecionável, item de nicho):
   *             só entra onde o jogador pediu desafio — modo livre
   *             Difícil/Absurdos e, até metade, o Desafio da semana.
   * Produto sem difficulty (catálogo legado, ainda não classificado)
   * ou com valor desconhecido conta como "medio": nunca some dos modos
   * comuns nem vaza como absurdo.
   */
  var DIFFICULTIES = ['facil', 'medio', 'dificil'];
  var DIFFICULTY_LABELS = { facil: 'Fácil', medio: 'Médio', dificil: 'Difícil' };
  // Modos comuns (duelo, relâmpago, Normal do livre): sem absurdo.
  var COMMON_LEVELS = ['facil', 'medio'];
  // Seletor do modo livre -> níveis que entram no sorteio.
  var FREE_DIFFICULTY_LEVELS = {
    facil: ['facil'],
    normal: ['facil', 'medio'],
    dificil: ['medio', 'dificil'],
    absurdos: ['dificil']
  };

  function normalizeDifficulty(value) {
    var v = String(value == null ? '' : value).trim().toLowerCase();
    // Aceita com acento ("fácil"/"médio"/"difícil") sem depender de
    // String.normalize existir no navegador.
    v = v.replace(/[áàâã]/g, 'a').replace(/[éèê]/g, 'e')
         .replace(/[íìî]/g, 'i').replace(/[óòôõ]/g, 'o')
         .replace(/[úùû]/g, 'u').replace(/ç/g, 'c');
    return DIFFICULTIES.indexOf(v) >= 0 ? v : 'medio';
  }

  function difficultyOf(product) {
    return normalizeDifficulty(product && product.difficulty);
  }

  // Rótulo do selinho. "Absurdo" só quando o jogador escolheu Absurdos
  // no modo livre (opts.absurdo); nos outros modos dificil é "Difícil".
  function difficultyLabel(product, opts) {
    var level = difficultyOf(product);
    if (level === 'dificil' && opts && opts.absurdo) return 'Absurdo';
    return DIFFICULTY_LABELS[level];
  }

  function normalizeFreeDifficulty(key) {
    var k = String(key == null ? '' : key).trim().toLowerCase();
    if (k === 'absurdo') k = 'absurdos';
    return Object.prototype.hasOwnProperty.call(FREE_DIFFICULTY_LEVELS, k)
      ? k : 'normal';
  }

  function freeDifficultyLevels(key) {
    return FREE_DIFFICULTY_LEVELS[normalizeFreeDifficulty(key)].slice();
  }

  function compositionOf(products) {
    var comp = { facil: 0, medio: 0, dificil: 0 };
    (Array.isArray(products) ? products : []).forEach(function (p) {
      comp[difficultyOf(p)]++;
    });
    return comp;
  }

  // Catálogo limpo para sorteio: sem repetição de slug e só da moeda
  // pedida (produto sem currency entra em qualquer moeda — catálogo de
  // teste; com currency diferente, fica fora).
  function dedupePool(catalog, currency) {
    var seenSlug = {}, pool = [];
    (Array.isArray(catalog) ? catalog : []).forEach(function (p) {
      if (!p || typeof p !== 'object') return;
      if (currency && p.currency && p.currency !== currency) return;
      var key = String(p.slug || p.name || '');
      if (key && seenSlug[key]) return;
      if (key) seenSlug[key] = true;
      pool.push(p);
    });
    return pool;
  }

  // categories: array, Set ou vazio/null (= todas).
  function categoryFilter(categories) {
    if (!categories) return null;
    var list = null;
    if (Array.isArray(categories)) list = categories;
    else if (typeof categories.forEach === 'function') {
      list = [];
      categories.forEach(function (c) { list.push(c); });
    }
    if (!list || !list.length) return null;
    var set = {};
    list.forEach(function (c) { set[c] = true; });
    return set;
  }

  /*
   * poolByDifficulty(catalog, levels, categories?) -> produtos cuja
   * dificuldade está em levels (e, se categories vier, só dessas
   * categorias). Ordem do catálogo preservada; quem sorteia embaralha.
   */
  function poolByDifficulty(catalog, levels, categories) {
    var wanted = {};
    (Array.isArray(levels) && levels.length ? levels : COMMON_LEVELS)
      .forEach(function (lv) { wanted[normalizeDifficulty(lv)] = true; });
    var cats = categoryFilter(categories);
    return dedupePool(catalog, null).filter(function (p) {
      if (!wanted[difficultyOf(p)]) return false;
      if (cats && !cats[p.category]) return false;
      return true;
    });
  }

  // Pool do modo livre para o seletor (facil/normal/dificil/absurdos).
  // Vazio é vazio: quem chama mostra a mensagem e oferece o fallback —
  // aqui nada é trocado em silêncio.
  function freePool(catalog, difficultyKey, categories) {
    return poolByDifficulty(catalog, freeDifficultyLevels(difficultyKey), categories);
  }

  // Pool dos modos comuns (duelo por código e relâmpago): facil+medio,
  // respeitando as categorias escolhidas quando houver.
  function commonPool(catalog, categories) {
    return poolByDifficulty(catalog, COMMON_LEVELS, categories);
  }

  // pickRandomProducts(pool, count, random?) -> até count produtos sem
  // repetir. random injetável (testes); padrão Math.random.
  function pickRandomProducts(pool, count, random) {
    var rnd = typeof random === 'function' ? random : Math.random;
    var arr = (Array.isArray(pool) ? pool : []).slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      if (j < 0) j = 0; else if (j > i) j = i;
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    count = Math.max(0, Math.floor(Number(count) || 0));
    return arr.slice(0, Math.min(count, arr.length));
  }


  /* ------------------------------------------------------------------ */
  /* Áreas amplas e produtos icônicos (mix da rodada do dia)             */
  /* ------------------------------------------------------------------ */

  // Categoria do catálogo -> área ampla da rodada. Bebida e Mercado são
  // áreas separadas de propósito (guaraná não é "mais um item de
  // mercado"); Celular/Eletrônico/Games viram Tecnologia; Casa,
  // Eletrodoméstico e Ferramenta viram Casa. Categoria desconhecida é a
  // própria área (catálogo de teste/futuro continua misturando).
  var AREA_BY_CATEGORY = {
    'Mercado': 'Mercado',
    'Bebida': 'Bebida',
    'Celular': 'Tecnologia',
    'Eletrônico': 'Tecnologia',
    'Games': 'Tecnologia',
    'Casa': 'Casa',
    'Eletrodoméstico': 'Casa',
    'Ferramenta': 'Casa',
    'Beleza': 'Beleza',
    'Moda': 'Moda',
    'Esporte': 'Esporte',
    'Brinquedo': 'Brinquedo e bebê',
    'Bebê': 'Brinquedo e bebê',
    'Pet': 'Pet',
    'Papelaria': 'Papelaria',
    'Carros e motos': 'Veículos',
    'Mobilidade': 'Veículos',
    'Instrumento': 'Música',
    'Luxo': 'Luxo'
  };

  function areaOf(product) {
    var cat = product && product.category ? String(product.category) : '';
    return AREA_BY_CATEGORY[cat] || cat || 'Outros';
  }

  // Marcas/produtos que todo mundo reconhece pelo nome, nos 5 países.
  // Não é lista de "melhores": é o empurrão para a rodada do dia cair
  // em iPhone, Trakinas, guaraná, LEGO, Havaianas... em vez de item
  // genérico que ninguém conhece. Comparação sem acento/caixa.
  var ICONIC_TERMS = [
    // Tecnologia / games
    'iphone', 'galaxy', 'xiaomi', 'redmi', 'playstation', 'ps5',
    'nintendo switch', 'xbox', 'airpods', 'apple watch', 'kindle',
    'jbl', 'samsung', 'sony', 'bose', 'dualsense', 'pokemon',
    'god of war', 'horizon forbidden',
    // Mercado / bebida
    'coca-cola', 'coca cola', 'trakinas', 'nutella', 'oreo', 'doritos',
    'guarana', 'monster', 'red bull', 'brahma', 'skol', 'heinz',
    'barilla', 'danone', 'mimosa', 'gallo', 'sumol', 'pg tips',
    'weetabix', 'marmite', 'walkers', 'lucozade', 'innocent',
    'lacta', 'ninho', 'pilao', 'nescafe', 'nespresso', 'bis ',
    'nescau', 'sadia', 'pullman', 'cup noodle', 'pocky', 'jagarico',
    'kirin', 'suntory', 'kitkat', 'kit kat', 'lindt', 'cadbury',
    'folgers', 'jif ', 'tony', 'jack daniel', 'bombay sapphire',
    'tanqueray', 'almaden', 'dom bosco', 'campo largo',
    'カップヌードル', 'ポッキー', 'じゃがりこ', 'キリン', 'サントリー',
    'レッドブル', '午後の紅茶', '特茶', 'キットカット', 'ヌテラ',
    // Casa / beleza / bebê / pet
    'tramontina', 'mondial', 'electrolux', 'philips', 'bosch',
    'dewalt', 'omo', 'downy', 'ype', 'qboa', 'neve', 'andrex',
    'persil', 'fairy', 'tide', 'charmin', 'bounty', 'dawn', 'skip',
    'renova', 'duracell', 'dove', 'colgate', 'nivea', 'palmolive',
    'clear', 'eudora', 'natura kaiak', 'vichy', 'eucerin', 'gama italy',
    'head & shoulders', 'old spice', 'neutrogena', 'oral-b',
    'pampers', 'huggies', 'babysec', 'pedigree', 'whiskas',
    'royal canin', 'premier', 'granplus', 'muji', 'tsubaki', 'biore',
    '無印良品', 'ツバキ', 'ビオレ', 'アタック', 'クリニカ',
    // Moda / esporte / brinquedo / papelaria / veículos / música
    'havaianas', 'nike', 'adidas', 'mizuno', 'olympikus', 'topper',
    'asics', 'casio', 'g-shock', 'lego', 'hot wheels', 'grow',
    'monopoly', 'crayola', 'bic ', 'faber-castell', 'tilibra',
    'honda', 'yamaha', 'toyota corolla', 'fiat mobi', 'giannini',
    'fender', 'squier', 'casio cts', 'casiotone', 'ibanez', 'yamaha jr',
    'アディダス', 'ナイキ', 'レゴ', '三菱鉛筆'
  ];

  function plainText(value) {
    return String(value == null ? '' : value).toLowerCase()
      .replace(/[áàâã]/g, 'a').replace(/[éèê]/g, 'e')
      .replace(/[íìî]/g, 'i').replace(/[óòôõ]/g, 'o')
      .replace(/[úùû]/g, 'u').replace(/ç/g, 'c');
  }

  /* Catálogo grande: a resposta por produto é guardada, pra rodada do
     dia não renormalizar milhares de nomes a cada troca de aba. */
  var iconicCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function isIconic(product) {
    if (!product) return false;
    if (!iconicCache || typeof product !== 'object') return computeIconic(product);
    var hit = iconicCache.get(product);
    if (hit === undefined) { hit = computeIconic(product); iconicCache.set(product, hit); }
    return hit;
  }
  function computeIconic(product) {
    if (product.iconic === true) return true;
    var name = plainText(product.name) + ' ' + plainText(product.slug)
      .replace(/-/g, ' ');
    for (var i = 0; i < ICONIC_TERMS.length; i++) {
      if (name.indexOf(ICONIC_TERMS[i]) >= 0) return true;
    }
    return false;
  }

  // Ordem determinística de candidatos de um nível: sorteio do dia com
  // empurrão para icônico (soma no escore, não fila fixa — o famoso
  // aparece mais, mas a rodada continua variando dia a dia).
  function dailyCandidates(products, rng) {
    var arr = products.slice().sort(function (a, b) {
      var sa = String(a.slug || ''), sb = String(b.slug || '');
      return sa < sb ? -1 : sa > sb ? 1 : 0;
    });
    return arr.map(function (p) {
      return { product: p, score: rng() + (isIconic(p) ? 0.15 : 0) };
    }).sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      var sa = String(a.product.slug || ''), sb = String(b.product.slug || '');
      return sa < sb ? -1 : sa > sb ? 1 : 0;
    }).map(function (x) { return x.product; });
  }

  /*
   * dailyProducts(catalog, date, currency, count=5)
   *   -> { products, dateKey, composition, quota, fallback, areas }
   *
   * Rodada do dia: determinística (mesma para todo mundo, dia de
   * America/Sao_Paulo via spDateKey) e com composição 3 facil + 2 medio
   * nos 5 produtos — sem dificil/absurdo no dia a dia.
   *
   * Mix de áreas (pedido do Shi): um produto famoso de cada área —
   * tecnologia (celular/iPhone), mercado (Trakinas), bebida (guaraná),
   * beleza, casa, games... — em vez de 5 itens de mercado. Regras:
   * no máximo 2 da mesma área ampla (areaOf) e pelo menos 4 áreas
   * distintas nos 5, quando o catálogo da moeda permitir; dentro disso,
   * produto icônico (isIconic) tem preferência no sorteio do dia.
   *
   * Se faltar facil ou medio na moeda, completa com o nível mais
   * próximo (medio primeiro, depois facil); dificil só entra em último
   * caso, quando facil+medio juntos não fecham a rodada (moeda ainda
   * sem classificação suficiente) — aí fallback = true e a composição
   * real vem em composition, sem fingir que foi 3+2.
   * Sorteio por nível com seed própria (dia+moeda+nível): classificar
   * um produto medio novo não muda quais facil caíram no dia.
   * Ordem de apresentação: facil primeiro, medio depois (rampa).
   */
  function dailyProducts(catalog, date, currency, count) {
    if (count == null) count = 5;
    count = Math.max(0, Math.floor(Number(count) || 0));
    var dateKey = spDateKey(date == null ? new Date() : date);
    var pool = dedupePool(catalog, currency);
    var quotaFacil = count === 5 ? 3 : Math.ceil(count * 3 / 5);
    var quota = { facil: quotaFacil, medio: count - quotaFacil };

    var candidates = {};
    DIFFICULTIES.forEach(function (level) {
      var doNivel = pool.filter(function (p) { return difficultyOf(p) === level; });
      var rng = mulberry32(hashSeed(
        dateKey + '|' + (currency || '') + '|dia|' + level));
      candidates[level] = dailyCandidates(doNivel, rng);
    });

    var products = [], used = {}, areaCount = {};
    function keyOf(p) { return String(p.slug || p.name || ''); }
    function add(p) {
      products.push(p);
      used[keyOf(p)] = true;
      var a = areaOf(p);
      areaCount[a] = (areaCount[a] || 0) + 1;
    }
    // Escolhe até `want` do nível: posição na fila do dia + penalidade
    // por área repetida (área nova ganha de item um pouco mais bem
    // sorteado de área já presente; teto de 2 por área enquanto houver
    // alternativa no nível).
    function pick(level, want) {
      var list = candidates[level];
      while (want > 0 && products.length < count) {
        var best = null, bestScore = Infinity, bestAny = null, bestAnyScore = Infinity;
        for (var i = 0; i < list.length; i++) {
          var p = list[i];
          if (used[keyOf(p)]) continue;
          var score = i + (areaCount[areaOf(p)] || 0) * Math.max(4, list.length / 10);
          if (score < bestAnyScore) { bestAnyScore = score; bestAny = p; }
          if ((areaCount[areaOf(p)] || 0) >= 2) continue;
          if (score < bestScore) { bestScore = score; best = p; }
        }
        var chosen = best || bestAny;
        if (!chosen) break;
        add(chosen);
        want--;
      }
    }

    pick('facil', quota.facil);
    pick('medio', quota.medio);
    // Completar com o mais próximo: medio -> facil -> dificil (último caso).
    ['medio', 'facil', 'dificil'].forEach(function (level) {
      if (products.length < count) pick(level, count - products.length);
    });

    // Garante 4+ áreas distintas trocando duplicada por área nova do
    // mesmo nível, quando existir troca possível sem quebrar a cota.
    function distinctAreas(list) {
      var seen = {};
      list.forEach(function (p) { seen[areaOf(p)] = true; });
      return Object.keys(seen).length;
    }
    var targetAreas = Math.min(4, count);
    var guard = 0;
    while (distinctAreas(products) < targetAreas && guard++ < 10) {
      var swapped = false;
      for (var i = products.length - 1; i >= 0 && !swapped; i--) {
        if ((areaCount[areaOf(products[i])] || 0) < 2) continue;
        var level = difficultyOf(products[i]);
        var list = candidates[level];
        for (var j = 0; j < list.length; j++) {
          var cand = list[j];
          if (used[keyOf(cand)] || areaCount[areaOf(cand)]) continue;
          areaCount[areaOf(products[i])]--;
          delete used[keyOf(products[i])];
          products[i] = cand;
          used[keyOf(cand)] = true;
          areaCount[areaOf(cand)] = 1;
          swapped = true;
          break;
        }
      }
      if (!swapped) break;
    }

    var composition = compositionOf(products);
    var areas = [];
    products.forEach(function (p) {
      if (areas.indexOf(areaOf(p)) < 0) areas.push(areaOf(p));
    });
    return {
      products: products,
      dateKey: dateKey,
      composition: composition,
      quota: quota,
      areas: areas,
      fallback: composition.facil !== quota.facil ||
        composition.medio !== quota.medio || composition.dificil > 0
    };
  }

  /*
   * weeklyProducts(catalog, date, currency, count=10)
   *   -> { products, theme, weekKey, completedWithOthers,
   *        composition, dificilCap }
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
   * - Dificuldade: o Desafio puxa mais que o dia — até metade da rodada
   *   (floor(count/2); 5 de 10) pode ser dificil/absurdo, o resto é
   *   facil+medio. O tema vem primeiro: os dificil saem do tema até o
   *   teto e o restante fecha com facil+medio do tema; só se o tema não
   *   fechar a rodada é que entram outras categorias (dificil até o
   *   teto, depois facil+medio). Dificil acima do teto só em último
   *   caso, quando a moeda não tem facil+medio para metade da rodada.
   * - Se o tema tiver menos que count produtos aproveitáveis, completa
   *   com outros da mesma moeda e completedWithOthers = true.
   * - Se a moeda inteira tiver menos que count, devolve o que houver.
   */
  function weeklyProducts(catalog, date, currency, count) {
    if (count == null) count = 10;
    count = Math.max(0, Math.floor(Number(count) || 0));

    var pool = dedupePool(catalog, currency);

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
    var seedBase = info.weekKey + '|' + (currency || '') + '|' + (info.theme || '');

    var doTema = pool.filter(function (p) { return info.theme && p.category === info.theme; });
    var outros = pool.filter(function (p) { return !(info.theme && p.category === info.theme); });

    // Baldes por dificuldade, cada um embaralhado com seed própria:
    // tema-dificil, tema-comum (facil+medio), outros-dificil, outros-comum.
    function bucket(list, dificil, name) {
      var part = list.filter(function (p) {
        return (difficultyOf(p) === 'dificil') === dificil;
      });
      return shuffledBySlug(part, mulberry32(hashSeed(seedBase + '|' + name)));
    }
    var temaDificil = bucket(doTema, true, 'tema-dificil');
    var temaComum = bucket(doTema, false, 'tema-comum');
    var outrosDificil = bucket(outros, true, 'outros-dificil');
    var outrosComum = bucket(outros, false, 'outros-comum');

    var dificilCap = Math.floor(count / 2);
    var picks = [], used = {};
    function take(list, limit) {
      for (var i = 0; i < list.length && picks.length < count && limit > 0; i++) {
        var key = String(list[i].slug || list[i].name || '');
        if (key && used[key]) continue;
        if (key) used[key] = true;
        picks.push(list[i]);
        limit--;
      }
    }
    // 1) Tema primeiro: dificil do tema até metade da rodada...
    take(temaDificil, dificilCap);
    // 2) ...e o resto com facil+medio do tema.
    take(temaComum, count - picks.length);
    // 3) Tema não fechou: outras categorias, dificil ainda até o teto...
    take(outrosDificil, dificilCap - compositionOf(picks).dificil);
    // 4) ...depois facil+medio de outras categorias...
    take(outrosComum, count - picks.length);
    // 5) Último caso (moeda sem facil+medio para metade): dificil além
    //    do teto, para a rodada não vir curta.
    take(outrosDificil, count - picks.length);
    take(temaDificil, count - picks.length);

    var completedWithOthers = picks.some(function (p) {
      return !(info.theme && p.category === info.theme);
    });
    // Ordem de apresentação embaralhada (determinística): o dificil não
    // fica todo no começo nem todo no fim.
    var products = shuffledBySlug(picks,
      mulberry32(hashSeed(seedBase + '|ordem')));
    return {
      products: products,
      theme: info.theme,
      weekKey: info.weekKey,
      completedWithOthers: completedWithOthers,
      composition: compositionOf(products),
      dificilCap: dificilCap
    };
  }

  /* ------------------------------------------------------------------ */
  /* Níveis (pontos acumulados da conta)                                 */
  /* ------------------------------------------------------------------ */

  // Escada oficial de 8 níveis (estilo 8 Ball Pool, aprovada pelo Shi).
  // A rodada diária rende até 5.000/dia, então Lenda (120 mil) é conquista
  // de meses de jogo, não de uma semana.
  // Ícones dos títulos aprovados pelo Shi (21/12/2026) — constante única,
  // fácil de trocar a leva inteira sem mexer nos níveis.
  var TITLE_ICONS = ['🪙', '💸', '🔥', '🧮', '💰', '🤑', '🥇', '🐐'];
  var LEVELS = [
    { level: 1, title: 'Novato', minPoints: 0 },
    { level: 2, title: 'Amador', minPoints: 2500 },
    { level: 3, title: 'Promessa', minPoints: 7500 },
    { level: 4, title: 'Profissional', minPoints: 15000 },
    { level: 5, title: 'Mestre do Preço', minPoints: 30000 },
    { level: 6, title: 'Grão-Mestre', minPoints: 50000 },
    { level: 7, title: 'Campeão do Chute', minPoints: 80000 },
    { level: 8, title: 'Lenda do Chute', minPoints: 120000 }
  ].map(function (lv, i) { lv.icon = TITLE_ICONS[i]; return lv; });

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
  /* Ícones de perfil (estilo Netflix: bichinhos pré-definidos)          */
  /* ------------------------------------------------------------------ */

  // Coleção simples aprovada pelo Shi (22 + 4 do jogo + 3 objetos, 22/12/2026): vetor chapado,
  // sem cara de IA; garota com moeda na mão (sem saco de dinheiro).
  var PROFILE_ICONS = [
    { id: 'dc-pinguim-moeda', emoji: '🐧', label: 'Pinguim da Moeda', color: '#14406e', fav: true },
    { id: 'dc-raposa-confiante', emoji: '🦊', label: 'Raposa Confiante', color: '#a31621', fav: true },
    { id: 'dc-coelho-curioso', emoji: '🐰', label: 'Coelho Curioso', color: '#5a7d1e', fav: true },
    { id: 'dc-raposa-dormindo', emoji: '🦊', label: 'Raposinha Dormindo', color: '#5b2a86', fav: true },
    { id: 'dc-panda-dinheiro', emoji: '🐼', label: 'Panda do Dinheiro', color: '#0b5a4a', fav: true },
    { id: 'dc-dino-moeda', emoji: '🦕', label: 'Dino da Moeda', color: '#d96c1e', fav: true },
    { id: 'dc-fantasma-curioso', emoji: '👻', label: 'Fantasminha Curioso', color: '#5b2a86', fav: true },
    { id: 'dc-capivara-coroa', emoji: '👑', label: 'Capivara de Coroa', color: '#14406e', fav: true },
    { id: 'dc-guaxinim-moedas', emoji: '🦝', label: 'Guaxinim das Moedas', color: '#5a7d1e', fav: true },
    { id: 'dc-sapo-desconfiado', emoji: '🐸', label: 'Sapo Desconfiado', color: '#0b5a4a', fav: true },
    { id: 'dc-hamster-moeda', emoji: '🐹', label: 'Hamster da Moeda', color: '#a31621', fav: true },
    { id: 'dc-coruja-misteriosa', emoji: '🦉', label: 'Coruja Misteriosa', color: '#14406e', fav: true },
    { id: 'dc-gato-preto', emoji: '🐈‍⬛', label: 'Gato Preto', color: '#d96c1e', fav: true },
    { id: 'dc-morcego', emoji: '🦇', label: 'Morceguinho Sonolento', color: '#5a7d1e', fav: true },
    { id: 'dc-porquinho-cofrinho', emoji: '🐷', label: 'Porquinho Cofrinho', color: '#0b5a4a', fav: true },
    { id: 'dc-dragao-tesouro', emoji: '🐉', label: 'Dragãozinho do Tesouro', color: '#5b2a86', fav: true },
    { id: 'dc-garoto', emoji: '🧑', label: 'Garoto da Moeda', color: '#a31621', fav: true },
    { id: 'dc-ursinho-sonolento', emoji: '🐻', label: 'Ursinho Sonolento', color: '#14406e', fav: true },
    { id: 'dc-garota', emoji: '👩', label: 'Garota da Moeda', color: '#d96c1e', fav: true },
    { id: 'dc-coelho-orelha-caida', emoji: '🐰', label: 'Coelho Orelha Caída', color: '#0b5a4a', fav: true },
    { id: 'dc-monstrinho', emoji: '👾', label: 'Monstrinho', color: '#a31621', fav: true },
    { id: 'dc-raposa-sombria', emoji: '🦊', label: 'Raposa Sombria', color: '#14406e', fav: true },
    { id: 'dc-termometro-fofo', emoji: '🌡️', label: 'Termômetro Fofo', color: '#5a7d1e', fav: true },
    { id: 'dc-calculadora-sonolenta', emoji: '🧮', label: 'Calculadora Sonolenta', color: '#d96c1e', fav: true },
    { id: 'dc-calendario-foguinho', emoji: '📅', label: 'Calendário Foguinho', color: '#14406e', fav: true },
    { id: 'dc-fantasma-pergunta', emoji: '👻', label: 'Fantasminha ?', color: '#5b2a86', fav: true },
    { id: 'dc-coroa-torta', emoji: '👑', label: 'Coroa Torta', color: '#a31621', fav: true },
    { id: 'dc-etiqueta-preco', emoji: '🏷️', label: 'Etiqueta de Preço', color: '#5b2a86', fav: true },
    { id: 'dc-chave-dourada', emoji: '🔑', label: 'Chave Dourada', color: '#5a7d1e', fav: true }
  ];
  /*
   * Ícones especiais desbloqueáveis (ideia do Shi: brincar com
   * desbloqueio pra incentivar). Borda simples pra todos: só o ícone
   * redondo com o personagem e fundo simples, sem anel/moldura/disco.
   *
   * O desbloqueio é DERIVADO das estatísticas que o jogador já tem
   * (conta ou aparelho) — nenhuma tabela nova: quem já atingiu o
   * requisito já tem o ícone; quem regredir nas stats locais perde o
   * acesso até atingir de novo (a escolha salva continua no banco e
   * volta a valer). unlock: { metric, goal, title? } — metric é o
   * campo de stats (mesmos nomes de ACHIEVEMENTS + duelPlayed,
   * flashPlayed e rewardedAds); title, quando presente, é o título
   * da escada que aquele total de pontos representa.
   *
   * rewardedAds ainda não existe no jogo (anúncio premiado só com
   * formato oficial aprovado; nunca clique incentivado): o ícone
   * fica "em breve" (comingSoon) e a estrutura já aceita o futuro
   * "assistiu 3 anúncios premiados = desbloqueia" — basta a stat
   * rewardedAds passar a ser alimentada e tirar o comingSoon.
   */

  /* Raridade por progresso (missão do Shi 22/12/2026) — AJUSTE AQUI:
     um lugar só. Comum: desde o início. Raro/Épico: partidas válidas
     concluídas (matchesPlayed). Lendário: preços cravados exatos
     (exactGuesses). Cada ícone novo só declara rarity; meta/métrica
     saem daqui. Distribuição dos 7 da coleção (decisão do Shi
     22/12/2026, régua do prompt original dele): Panda = Raro;
     Dino e Fantasma = Épico; Pinguim, Garoto raro, Garota rara e
     Raposa = Lendário. (Os ids mantêm o prefixo de quando entraram;
     quem manda é o campo rarity, não o nome do id.) */
  var RARITY_CONFIG = {
    comum:    { label: 'Comum',    metric: null,           goal: 0 },
    raro:     { label: 'Raro',     metric: 'matchesPlayed', goal: 50 },
    epico:    { label: 'Épico',    metric: 'matchesPlayed', goal: 150 },
    lendario: { label: 'Lendário', metric: 'exactGuesses',  goal: 10 }
  };
  function rarityUnlock(rarity) {
    var r = RARITY_CONFIG[rarity];
    return r && r.metric ? { metric: r.metric, goal: r.goal, rarity: rarity } : null;
  }
  var SPECIAL_PROFILE_ICONS = [
    // Coleção rara por progresso (arte chapada simples, 22/12/2026)
    { id: 'raro-panda', emoji: '🐼', label: 'Panda da Bolsa', color: '#101410', tier: 'raro', rarity: 'raro' },
    { id: 'raro-dino', emoji: '🦕', label: 'Dino do Tesouro', color: '#1c0b33', tier: 'epico', rarity: 'epico' },
    { id: 'raro-fantasma', emoji: '👻', label: 'Fantasma da Moeda', color: '#0a1622', tier: 'epico', rarity: 'epico' },
    { id: 'epico-pinguim', emoji: '🐧', label: 'Pinguim dos Louros', color: '#0a1428', tier: 'lendario', rarity: 'lendario' },
    { id: 'epico-garoto', emoji: '🧑', label: 'Garoto da Moeda Rara', color: '#170d24', tier: 'lendario', rarity: 'lendario' },
    { id: 'epico-garota', emoji: '👩', label: 'Garota da Moeda Rara', color: '#240a38', tier: 'lendario', rarity: 'lendario' },
    { id: 'lendario-raposa', emoji: '🦊', label: 'Raposa de Olhos Dourados', color: '#2b060a', tier: 'lendario', rarity: 'lendario' },
    // Títulos da escada
    { id: 'cerebro-ouro', emoji: '🧠', label: 'Cérebro de Ouro',
      color: '#3a2a5c', tier: 'raro', img: 'img/icons/coruja-lupa.webp',
      unlock: { metric: 'totalPoints', goal: 50000, title: 'Grão-Mestre' } },
    { id: 'etiqueta-ouro', emoji: '🏷️', label: 'Etiqueta de Ouro',
      color: '#0a1428', tier: 'raro',
      unlock: { metric: 'totalPoints', goal: 30000, title: 'Mestre do Preço' } },
    { id: 'cabra-lendaria', emoji: '🐐', label: 'Cabra Dourada',
      color: '#101820', tier: 'lendario',
      unlock: { metric: 'totalPoints', goal: 120000, title: 'Lenda do Chute' } },
    { id: 'foguinho-coroa', emoji: '🔥', label: 'Foguinho Rei',
      color: '#200a0a', tier: 'raro',
      unlock: { metric: 'bestStreak', goal: 14 } },
    // Conquistas
    { id: 'vulcao', emoji: '🌋', label: 'Vulcão',
      color: '#5c1f08', tier: 'especial', fav: true,
      unlock: { metric: 'bestStreak', goal: 7 } },
    { id: 'sol-30-dias', emoji: '🌞', label: 'Sol de 30 Dias',
      color: '#6b4e08', tier: 'raro', fav: true,
      unlock: { metric: 'bestStreak', goal: 30 } },
    { id: 'medalha-semana', emoji: '🏅', label: 'Medalha da Semana',
      color: '#4a3a08', tier: 'especial', fav: true,
      unlock: { metric: 'weeklyWins', goal: 1 } },
    // Marcos
    { id: 'tempestade', emoji: '🌩️', label: 'Tempestade',
      color: '#2a2a5c', tier: 'especial', fav: true,
      unlock: { metric: 'flashPlayed', goal: 1 } },
    // Folha temática do jogo: especiais de preço/duelo/foguinho
    { id: 'termometro', emoji: '🌡️', label: 'Termômetro',
      color: '#5c2a2a', tier: 'especial',
      unlock: { metric: 'closeGuesses', goal: 10 } },
    { id: 'trofeu-preco', emoji: '🏆', label: 'Troféu do Preço',
      color: '#5c4208', tier: 'especial',
      unlock: { metric: 'duelWins', goal: 5 } },
    { id: 'alvo-cifrao', emoji: '🎯', label: 'Alvo do Cifrão',
      color: '#5c0830', tier: 'raro',
      unlock: { metric: 'closeGuesses', goal: 50 } },
    // Em breve: anúncio premiado (formato oficial, quando aprovado)
    { id: 'estrela-premiada', emoji: '🌟', label: 'Estrela Premiada',
      color: '#4a3a08', tier: 'raro', comingSoon: true, img: 'img/icons/fantasma-pergunta.webp',
      unlock: { metric: 'rewardedAds', goal: 3 } },
    // Exclusivo do criador/desenvolvedor do site (o Shi): o mais raro
    // do jogo. Ninguém desbloqueia por título, conquista ou anúncio —
    // só a conta marcada profiles.is_owner no banco pode usar
    // (trigger no schema-perfil.sql barra gravar sem ser dono).
    { id: 'criador', emoji: '👑', label: 'Founder',
      color: '#16210a', tier: 'criador', ownerOnly: true }
  ];
  var ALL_PROFILE_ICONS = PROFILE_ICONS.concat(SPECIAL_PROFILE_ICONS);
  // Arte de cada ícone (folhas do Shi, recortadas em img/icons/);
  // emoji continua como fallback se a imagem falhar.
  ALL_PROFILE_ICONS.forEach(function (i) { if (!i.img) i.img = 'img/icons/' + i.id + '.webp'; });
  // Ids da grade antiga de emoji -> arte mais próxima (escolha salva
  // antiga continua valendo, sem cair pra inicial).
  var LEGACY_ICON_ALIASES = {
    coruja: 'cerebro-ouro', robo: 'dc-coruja-misteriosa', alien: 'dc-gato-preto',
    polvo: 'dc-pinguim-moeda', leao: 'dc-hamster-moeda', tigre: 'dc-raposa-confiante',
    urso: 'dc-pinguim-moeda', koala: 'dc-pinguim-moeda', macaco: 'dc-pinguim-moeda',
    porco: 'dc-coelho-orelha-caida', unicornio: 'gato', dragao: 'dc-dino-moeda',
    tartaruga: 'medalha-semana', abelha: 'dc-hamster-moeda', cavalo: 'dc-hamster-moeda',
    peixe: 'dc-pinguim-moeda', borboleta: 'dc-coelho-curioso', flamingo: 'dc-pinguim-moeda',
    estrela: 'gato', raio: 'tempestade', foguete: 'dc-coruja-misteriosa',
    controle: 'dc-gato-preto', coroa: 'dc-coroa-torta', diamante: 'dc-pinguim-moeda',
    fogo: 'vulcao', fantasma: 'estrela-premiada', pirata: 'dc-pinguim-moeda',
    'etiqueta-pergunta': 'dc-etiqueta-preco', cofrinho: 'dc-pinguim-moeda',
    'carrinho-mercado': 'dc-pinguim-moeda', 'codigo-barras': 'dc-gato-preto',
    'lupa-preco': 'cerebro-ouro', 'nota-asas': 'dc-pinguim-moeda',
    cofre: 'dc-pinguim-moeda', 'balanca-preco': 'dc-coruja-misteriosa',
    cartao: 'dc-coelho-orelha-caida', 'diamante-pix': 'dc-pinguim-moeda',
    'cerebro-moeda': 'cerebro-ouro', 'olho-preco': 'cerebro-ouro',
    'bau-tesouro': 'dc-pinguim-moeda', 'caixa-registradora': 'dc-coruja-misteriosa',
    'chave-preco': 'dc-chave-dourada', carteira: 'dc-pinguim-moeda',
    'foguete-preco': 'dc-coruja-misteriosa', 'astronauta-etiqueta': 'dc-hamster-moeda', 'capivara-coroa': 'dc-capivara-coroa',
    // Removidos na curadoria final do Shi -> selecionado mais próximo
    pinguim: 'dc-pinguim-moeda', sapo: 'medalha-semana', raposa: 'dc-coruja-misteriosa',
    panda: 'dc-pinguim-moeda', demonio: 'dc-gato-preto', tubarao: 'dc-pinguim-moeda',
    dinossauro: 'dc-dino-moeda', 'pinguim-bravo': 'dc-pinguim-moeda',
    cogumelo: 'medalha-semana', 'lobo-lua': 'dc-gato-preto', caveira: 'dc-gato-preto',
    'raposa-fofa': 'dc-coruja-misteriosa', vaca: 'dc-coelho-orelha-caida',
    guaxinim: 'dc-pinguim-moeda', 'foca-laranja': 'dc-pinguim-moeda',
    'pinguim-bone': 'dc-pinguim-moeda', 'gato-chamas': 'vulcao',
    'panda-dormindo': 'dc-pinguim-moeda', 'panda-moeda': 'dc-pinguim-moeda',
    'sapo-coroa-moeda': 'medalha-semana', 'fantasma-pergunta': 'dc-fantasma-pergunta',
    'coruja-lupa': 'cerebro-ouro', 'lobo-dark': 'dc-gato-preto',
    'ourico-carteira': 'dc-pinguim-moeda', 'dino-termometro': 'termometro',
    'luva-ouro': 'trofeu-preco', 'disco-mil': 'alvo-cifrao',
    'alvo-perfeito': 'alvo-cifrao', 'primeiro-duelo': 'tempestade',
    'pato-oculos': 'dc-pinguim-moeda', 'coelho-fofo': 'dc-coelho-curioso', 'coelho-sacola': 'dc-coelho-orelha-caida', 'raposa-calculadora': 'dc-coruja-misteriosa', 'pinguim-carrinho': 'dc-pinguim-moeda', 'urso-cofrinho': 'dc-pinguim-moeda', 'demonio-moeda': 'dc-gato-preto', 'caveira-laco': 'dc-gato-preto', 'guaxinim-nota': 'dc-pinguim-moeda', 'pato-sacola': 'dc-coelho-orelha-caida', 'trofeu-campeao': 'trofeu-preco', 'centenario': 'alvo-cifrao', 'diamante-50k': 'dc-pinguim-moeda', 'raio-duelo': 'tempestade', 
    'gato-preto': 'dc-gato-preto', gato: 'dc-gato-preto', ninja: 'dc-gato-preto', astronauta: 'dc-coruja-misteriosa', garoto: 'dc-garoto', coelho: 'dc-coelho-curioso', 'pinguim-moeda': 'dc-pinguim-moeda', 'dino-moeda': 'dc-dino-moeda', corgi: 'dc-hamster-moeda', cachorro: 'dc-raposa-dormindo', 'gato-laranja': 'dc-raposa-confiante', 'gato-interrogacao': 'dc-gato-preto', 'gato-etiqueta': 'dc-gato-preto', 'shiba-feliz': 'dc-hamster-moeda', 'sacola-compras': 'dc-coelho-orelha-caida', calculadora: 'dc-calculadora-sonolenta', 'moeda-pergunta': 'dc-pinguim-moeda',
    // Fora da coleção simples final -> mais próximo
    'dc-axolote': 'dc-hamster-moeda', 'dc-polvo-moedas': 'dc-pinguim-moeda',
    'dc-tubarao-travesso': 'dc-gato-preto', 'dc-preguica-moedas': 'dc-ursinho-sonolento',
    'dc-corvo-moeda': 'dc-coruja-misteriosa'
  };
  var PROFILE_ICON_IDS = ALL_PROFILE_ICONS.map(function (i) { return i.id; });

  function profileIconById(id) {
    for (var i = 0; i < ALL_PROFILE_ICONS.length; i++) {
      if (ALL_PROFILE_ICONS[i].id === id) return ALL_PROFILE_ICONS[i];
    }
    return null;
  }

  // Como falar de cada métrica na tela ("faltam X ...").
  var UNLOCK_METRIC_TEXT = {
    totalPoints: { unit: 'pontos', verb: 'acumular' },
    bestStreak: { unit: 'dias seguidos de foguinho', verb: 'jogar' },
    duelWins: { unit: 'vitórias em duelo', verb: 'vencer' },
    flashWins: { unit: 'vitórias em duelo relâmpago', verb: 'vencer' },
    weeklyWins: { unit: 'semana em 1º no Desafio da Semana', verb: 'terminar' },
    totalGuesses: { unit: 'chutes', verb: 'chutar' },
    closeGuesses: { unit: 'chutes quentíssimos ou cravados', verb: 'acertar' },
    duelPlayed: { unit: 'duelo jogado', verb: 'jogar' },
    flashPlayed: { unit: 'duelo relâmpago jogado', verb: 'jogar' },
    rewardedAds: { unit: 'anúncios premiados assistidos', verb: 'assistir' },
    matchesPlayed: { unit: 'partidas concluídas', verb: 'concluir' },
    exactGuesses: { unit: 'preços cravados exatamente', verb: 'cravar' }
  };

  function fmtNum(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  /*
   * iconUnlockState(icon, stats) -> estado de desbloqueio de um ícone.
   * Ícone comum (sem unlock): sempre desbloqueado. Especial: compara a
   * stat com a meta. comingSoon nunca desbloqueia jogando (mesmo se a
   * stat um dia existir, só sai do "em breve" tirando a flag no código).
   * Exceção: opts.isOwner (conta do criador/desenvolvedor, marcada
   * profiles.is_owner no banco) libera TODOS os especiais — Founder,
   * raros, épicos, lendário e até o "em breve" — sem requisito.
   * -> { unlocked, comingSoon, current, goal, missing,
   *      requirement, missingText, progress0a1 }
   */
  function iconUnlockState(icon, stats, opts) {
    stats = stats || {};
    if (icon && icon.ownerOnly) {
      var isOwner = !!(opts && opts.isOwner);
      return {
        unlocked: isOwner, comingSoon: false, ownerOnly: true,
        current: isOwner ? 1 : 0, goal: 1, missing: isOwner ? 0 : 1,
        requirement: 'Founder — exclusivo do criador/desenvolvedor do Tá Quanto?',
        missingText: isOwner ? 'Desbloqueado! ✅'
          : 'Ícone exclusivo do criador do jogo — ninguém desbloqueia jogando.',
        progress0a1: isOwner ? 1 : 0
      };
    }
    var rarityU = icon && icon.rarity ? rarityUnlock(icon.rarity) : null;
    if (!icon || (!icon.unlock && !rarityU)) {
      return { unlocked: true, comingSoon: false, current: 0, goal: 0,
               missing: 0, requirement: '', missingText: '', progress0a1: 1 };
    }
    var u = icon.unlock || rarityU;
    var text = UNLOCK_METRIC_TEXT[u.metric] || { unit: '', verb: '' };
    var current = nonNegative(stats[u.metric]);
    var goal = u.goal;
    var missing = Math.max(0, goal - current);
    var requirement = u.rarity
      ? RARITY_CONFIG[u.rarity].label + ' — ' +
        (u.metric === 'exactGuesses'
          ? 'cravar exatamente o preço de ' + fmtNum(goal) + ' produtos'
          : 'concluir ' + fmtNum(goal) + ' partidas')
      : u.title
      ? 'Virar ' + u.title + ' (' + fmtNum(goal) + ' pontos acumulados)'
      : (u.metric === 'bestStreak'
          ? 'Jogar ' + fmtNum(goal) + ' dias seguidos (foguinho)'
          : text.verb.charAt(0).toUpperCase() + text.verb.slice(1) + ' ' +
            fmtNum(goal) + ' ' + text.unit);
    var missingText;
    if (icon.comingSoon) {
      missingText = 'Em breve — desbloqueia assistindo anúncios premiados.';
    } else if (missing <= 0) {
      missingText = 'Desbloqueado! ✅';
    } else if (u.title) {
      missingText = 'Faltam ' + fmtNum(missing) + ' pontos pra ' + u.title +
        ' (' + fmtNum(current) + ' / ' + fmtNum(goal) + ')';
    } else {
      missingText = 'Faltam ' + fmtNum(missing) + ' ' + text.unit +
        ' (' + fmtNum(current) + ' / ' + fmtNum(goal) + ')';
    }
    // Dono/desenvolvedor: tudo liberado, sem requisito — inclusive
    // raros por partida/cravada e o ícone "em breve" (anúncio premiado).
    if (opts && opts.isOwner) {
      return {
        unlocked: true, comingSoon: false, ownerUnlock: true,
        current: current, goal: goal, missing: 0,
        requirement: requirement,
        missingText: 'Desbloqueado! ✅ (conta do desenvolvedor)',
        progress0a1: 1
      };
    }
    return {
      unlocked: !icon.comingSoon && missing <= 0,
      comingSoon: !!icon.comingSoon,
      current: current, goal: goal, missing: missing,
      requirement: requirement, missingText: missingText,
      progress0a1: Math.min(1, goal > 0 ? current / goal : 1)
    };
  }

  // Todos os especiais com o estado para estas stats.
  function specialIconStates(stats, opts) {
    return SPECIAL_PROFILE_ICONS.map(function (icon) {
      return { icon: icon, state: iconUnlockState(icon, stats, opts) };
    });
  }

  // Ícones especiais desbloqueados que ainda não estavam em seenIds —
  // é o que dispara a comemoração (toast) uma vez por ícone.
  function newlyUnlockedIcons(stats, seenIds, opts) {
    var seen = {};
    (Array.isArray(seenIds) ? seenIds : []).forEach(function (id) { seen[id] = true; });
    return SPECIAL_PROFILE_ICONS.filter(function (icon) {
      return !seen[icon.id] && iconUnlockState(icon, stats, opts).unlocked;
    });
  }
  // normalizeAvatarIcon(v) -> id válido | 'google' | null.
  // Qualquer lixo vindo do banco/aparelho vira null (cai pra foto/inicial).
  function normalizeAvatarIcon(v) {
    if (v === 'google') return 'google';
    if (profileIconById(v)) return v;
    return LEGACY_ICON_ALIASES[v] || null;
  }

  /* ------------------------------------------------------------------ */
  /* Nickname único (conta logada)                                       */
  /* ------------------------------------------------------------------ */

  // Chave de comparação do nick: minúsculas, espaços colapsados.
  // É a mesma normalização do índice único no banco
  // (schema-perfil.sql): "Shi", " shi " e "SHI" são o mesmo nick.
  function nickKey(name) {
    return String(name == null ? '' : name)
      .replace(/\s+/g, ' ').trim().toLowerCase();
  }

  /* ------------------------------------------------------------------ */
  /* Troca de nick: 1x a cada 30 dias, ou crédito de anúncios premiados  */
  /* ------------------------------------------------------------------ */

  // Regra do Shi (22/12/2026): a primeira escolha do nick é livre e
  // começa a contagem. Depois, trocar só 1 vez a cada 30 dias — ou na
  // hora, com 1 crédito, e cada crédito = ADS_NEEDED anúncios
  // premiados assistidos INTEIROS (crédito só nasce da confirmação do
  // provedor de anúncio premiado; ver js/anuncios.js — clique não vale).
  // Espelho do trigger tq_guard_nick_change em schema-perfil.sql.
  var NICK_CHANGE_CONFIG = { cooldownDays: 30, adsNeeded: 2 };

  // nickChangeState(profile, nowMs) -> estado puro da troca.
  // profile: { nick_locked, nick_changed_at (ISO|null),
  //            nick_change_credits, nick_ads_progress }
  function nickChangeState(profile, nowMs) {
    var p = profile || {};
    var cfg = NICK_CHANGE_CONFIG;
    var credits = Math.max(0, Math.floor(Number(p.nick_change_credits) || 0));
    var adsProgress = Math.min(cfg.adsNeeded,
      Math.max(0, Math.floor(Number(p.nick_ads_progress) || 0)));
    var base = {
      hasNick: !!p.nick_locked,
      credits: credits,
      adsProgress: adsProgress,
      adsNeeded: cfg.adsNeeded,
      cooldownDays: cfg.cooldownDays,
      nextChangeAt: null,
      daysLeft: 0
    };
    if (!p.nick_locked) {
      // Ainda não escolheu: a primeira escolha é livre.
      return Object.assign(base, { canChange: true, reason: 'first-choice' });
    }
    var changedAt = p.nick_changed_at ? Date.parse(p.nick_changed_at) : NaN;
    var nextAt = isNaN(changedAt) ? 0
      : changedAt + cfg.cooldownDays * 24 * 60 * 60 * 1000;
    var now = typeof nowMs === 'number' ? nowMs : Date.now();
    base.nextChangeAt = nextAt ? new Date(nextAt).toISOString() : null;
    if (credits > 0) {
      return Object.assign(base, { canChange: true, reason: 'credit' });
    }
    if (!nextAt || now >= nextAt) {
      return Object.assign(base, { canChange: true, reason: 'cooldown-elapsed' });
    }
    base.daysLeft = Math.ceil((nextAt - now) / (24 * 60 * 60 * 1000));
    return Object.assign(base, { canChange: false, reason: 'cooldown' });
  }

  /* Nick LOCAL do visitante (sem conta): a MESMA regra da conta vale
     pro nome salvo neste aparelho — pedido do Shi (22/12/2026), que
     trocava o nick local quantas vezes queria. O "profile" local é
     montado do player (localStorage): nome escolhido = nick_locked, e
     a data da última escolha/troca fica em player.nickChangedAt.
     Crédito de anúncio NÃO existe pra visitante: a RPC que credita é
     só de conta logada e o formato premiado segue "em breve" — por
     isso credits/progresso nascem sempre 0 aqui, nunca crédito falso.
     Dono (is_owner) é conta logada e não passa por este caminho. */
  function localNickProfile(local) {
    var l = local || {};
    var name = String(l.name == null ? '' : l.name)
      .replace(/\s+/g, ' ').trim();
    var changedAt = l.nickChangedAt ? String(l.nickChangedAt) : null;
    if (changedAt && isNaN(Date.parse(changedAt))) changedAt = null;
    return {
      nick_locked: !!name,
      nick_changed_at: changedAt,
      nick_change_credits: 0,
      nick_ads_progress: 0
    };
  }

  // Estado da troca do nick local, pela mesma nickChangeState da conta.
  // Nome antigo sem data registrada (de antes da regra) não trava à
  // toa: a primeira troca depois da regra carimba a data e trava.
  function localNickChangeState(local, nowMs) {
    return nickChangeState(localNickProfile(local), nowMs);
  }

  // Decisão ao SALVAR o nick local: troca dentro do prazo é bloqueada;
  // salvar o MESMO nick não é troca (não mexe na data); toda escolha
  // ou troca de verdade carimba a data de agora (começa a contagem).
  // Devolve { blocked, same, state, nickChangedAt } — quem persiste é
  // o front (player + savePlayer no localStorage).
  function localNickSaveDecision(local, name, nowMs) {
    var profile = localNickProfile(local);
    var state = nickChangeState(profile, nowMs);
    var same = profile.nick_locked &&
      nickKey(local && local.name) === nickKey(name);
    if (same) {
      return { blocked: false, same: true, state: state,
               nickChangedAt: profile.nick_changed_at };
    }
    if (profile.nick_locked && !state.canChange) {
      return { blocked: true, same: false, state: state,
               nickChangedAt: profile.nick_changed_at };
    }
    var now = typeof nowMs === 'number' ? nowMs : Date.now();
    return { blocked: false, same: false, state: state,
             nickChangedAt: new Date(now).toISOString() };
  }

  // Sugestões quando o nick já existe: variações curtas do próprio
  // nick, sempre dentro do limite de 24 caracteres do banco.
  // nickSuggestions('Shi') -> ['Shi2', 'Shi3', 'Shi_oficial', ...]
  function nickSuggestions(name) {
    var base = String(name == null ? '' : name).replace(/\s+/g, ' ').trim();
    if (!base) base = 'Jogador';
    var suffixes = ['2', '3', '7', '_oficial', '_tq', '?', '21', '_real'];
    var out = [], seen = {};
    seen[nickKey(base)] = true;
    suffixes.forEach(function (suf) {
      var room = 24 - Array.from(suf).length;
      var cand = Array.from(base).slice(0, Math.max(1, room)).join('').trim() + suf;
      var k = nickKey(cand);
      if (!seen[k]) { seen[k] = true; out.push(cand); }
    });
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Foguinho (sequência de dias)                                        */
  /* ------------------------------------------------------------------ */

  // streakPanelData({todayKey, lastDaily, streak, bestStreak,
  //   playedDays, days}) -> dados puros do painel do foguinho.
  // Sequência "viva": só vale se a última rodada foi hoje ou ontem
  // (fuso de São Paulo, via chaves). Faltou um dia inteiro, zerou —
  // o painel mostra isso em vez do número velho guardado.
  function streakPanelData(input) {
    input = input || {};
    var todayKey = typeof input.todayKey === 'string' ? input.todayKey : spDateKey();
    var lastDaily = typeof input.lastDaily === 'string' ? input.lastDaily : '';
    var stored = Math.floor(nonNegative(input.streak));
    var best = Math.max(Math.floor(nonNegative(input.bestStreak)), stored);
    var playedToday = lastDaily === todayKey;
    var alive = playedToday || lastDaily === addDaysKey(todayKey, -1);
    var current = alive ? Math.max(stored, playedToday ? 1 : 0) : 0;
    best = Math.max(best, current);
    var played = {};
    (Array.isArray(input.playedDays) ? input.playedDays : []).forEach(function (k) {
      if (typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k)) played[k] = true;
    });
    if (lastDaily) played[lastDaily] = true;
    var totalDays = Math.min(42, Math.max(7, Math.floor(Number(input.days)) || 28));
    var calendar = [];
    for (var i = totalDays - 1; i >= 0; i--) {
      var key = addDaysKey(todayKey, -i);
      var p = toYmd(key);
      calendar.push({
        key: key,
        day: p.d,
        weekday: new Date(Date.UTC(p.y, p.mo, p.d)).getUTCDay(),
        played: !!played[key],
        today: key === todayKey
      });
    }
    var goal = best >= 30 ? null : (best >= 7 ? 30 : 7);
    return {
      todayKey: todayKey,
      playedToday: playedToday,
      alive: alive,
      broken: !alive && stored > 0,
      current: current,
      best: best,
      calendar: calendar,
      nextGoal: goal,
      nextGoalTitle: goal === 7 ? 'Semana perfeita' : goal === 30 ? 'Mês sem faltar' : null,
      daysToGoal: goal ? Math.max(0, goal - current) : 0
    };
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


  /* Próxima recompensa: a conquista/ícone/título travado mais perto
     de desbloquear (maior progresso; empate = menor falta relativa).
     Founder e "em breve" ficam fora: recompensa tem que ser jogável. */
  function nextReward(stats, opts) {
    stats = stats || {}; opts = opts || {};
    var candidates = [];
    achievementsFor(stats).forEach(function (a) {
      if (a.unlocked) return;
      candidates.push({ kind: 'conquista', title: a.title, icon: a.icon,
        current: a.current, goal: a.goal, missing: a.goal - a.current,
        progress0a1: a.progress0a1,
        missingText: 'Faltam ' + fmtNum(a.goal - a.current) + ' — ' + a.description });
    });
    specialIconStates(stats, opts).forEach(function (x) {
      if (x.state.unlocked || x.state.comingSoon || x.state.ownerOnly) return;
      candidates.push({ kind: 'ícone', title: x.icon.label, icon: x.icon.emoji,
        iconId: x.icon.id, current: x.state.current, goal: x.state.goal,
        missing: x.state.missing, progress0a1: x.state.progress0a1,
        missingText: x.state.missingText });
    });
    var lv = levelFor(stats.totalPoints);
    if (lv.nextTitle) candidates.push({ kind: 'título', title: lv.nextTitle,
      icon: (LEVELS[lv.level] || {}).icon || '🏅',
      current: nonNegative(stats.totalPoints), goal: lv.nextMinPoints,
      missing: lv.pointsToNext, progress0a1: lv.progress0a1,
      missingText: 'Faltam ' + fmtNum(lv.pointsToNext) + ' pontos acumulados' });
    candidates.sort(function (a, b) {
      if (b.progress0a1 !== a.progress0a1) return b.progress0a1 - a.progress0a1;
      return (a.missing / Math.max(1, a.goal)) - (b.missing / Math.max(1, b.goal));
    });
    return candidates[0] || null;
  }

  return {
    spDateKey: spDateKey,
    addDaysKey: addDaysKey,
    isoWeekKey: isoWeekKey,
    weekTheme: weekTheme,
    DIFFICULTIES: DIFFICULTIES,
    DIFFICULTY_LABELS: DIFFICULTY_LABELS,
    COMMON_LEVELS: COMMON_LEVELS,
    FREE_DIFFICULTY_LEVELS: FREE_DIFFICULTY_LEVELS,
    normalizeDifficulty: normalizeDifficulty,
    difficultyOf: difficultyOf,
    difficultyLabel: difficultyLabel,
    normalizeFreeDifficulty: normalizeFreeDifficulty,
    freeDifficultyLevels: freeDifficultyLevels,
    compositionOf: compositionOf,
    poolByDifficulty: poolByDifficulty,
    freePool: freePool,
    commonPool: commonPool,
    pickRandomProducts: pickRandomProducts,
    areaOf: areaOf,
    isIconic: isIconic,
    dailyProducts: dailyProducts,
    weeklyProducts: weeklyProducts,
    LEVELS: LEVELS,
    levelFor: levelFor,
    ACHIEVEMENTS: ACHIEVEMENTS,
    achievementsFor: achievementsFor,
    PROFILE_ICONS: PROFILE_ICONS,
    LEGACY_ICON_ALIASES: LEGACY_ICON_ALIASES,
    SPECIAL_PROFILE_ICONS: SPECIAL_PROFILE_ICONS,
    RARITY_CONFIG: RARITY_CONFIG,
    rarityUnlock: rarityUnlock,
    ALL_PROFILE_ICONS: ALL_PROFILE_ICONS,
    PROFILE_ICON_IDS: PROFILE_ICON_IDS,
    profileIconById: profileIconById,
    normalizeAvatarIcon: normalizeAvatarIcon,
    iconUnlockState: iconUnlockState,
    specialIconStates: specialIconStates,
    newlyUnlockedIcons: newlyUnlockedIcons,
    nickKey: nickKey,
    nickSuggestions: nickSuggestions,
    NICK_CHANGE_CONFIG: NICK_CHANGE_CONFIG,
    nickChangeState: nickChangeState,
    localNickProfile: localNickProfile,
    localNickChangeState: localNickChangeState,
    localNickSaveDecision: localNickSaveDecision,
    streakPanelData: streakPanelData,
    nextMatchAction: nextMatchAction,
    flashWinner: flashWinner,
    flashExpired: flashExpired,
    scoreFor: scoreFor,
    nextReward: nextReward
  };
});
