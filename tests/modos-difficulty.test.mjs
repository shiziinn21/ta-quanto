// Testes das regras de dificuldade (js/modos-core.js, lógica pura).
// Rodar: node --test tests/modos-difficulty.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const M = createRequire(import.meta.url)('../js/modos-core.js');

const mk = (n, difficulty, category = 'A', currency = 'BRL') =>
  Array.from({ length: n }, (_, i) => ({
    slug: `${category}-${difficulty || 'legado'}-${i}`,
    name: `${category} ${difficulty} ${i}`,
    category, currency, difficulty,
  }));

// Catálogo equilibrado: 4 categorias x (8 facil + 8 medio + 8 dificil).
const balanced = ['A', 'B', 'C', 'D'].flatMap(c => [
  ...mk(8, 'facil', c), ...mk(8, 'medio', c), ...mk(8, 'dificil', c),
]);
const slugs = ps => ps.map(p => p.slug);

test('difficultyOf: legado/desconhecido = medio, acento aceito', () => {
  assert.equal(M.difficultyOf({}), 'medio');
  assert.equal(M.difficultyOf({ difficulty: 'absurdo' }), 'medio');
  assert.equal(M.difficultyOf({ difficulty: 'FÁCIL' }), 'facil');
  assert.equal(M.difficultyOf({ difficulty: 'médio' }), 'medio');
  assert.equal(M.difficultyOf({ difficulty: 'difícil' }), 'dificil');
  assert.equal(M.difficultyLabel({ difficulty: 'dificil' }), 'Difícil');
  assert.equal(M.difficultyLabel({ difficulty: 'dificil' }, { absurdo: true }), 'Absurdo');
  assert.equal(M.difficultyLabel({ difficulty: 'facil' }, { absurdo: true }), 'Fácil');
});

test('rodada do dia: 3 facil + 2 medio, sem dificil, determinística', () => {
  const day = M.dailyProducts(balanced, '2026-12-22', 'BRL', 5);
  assert.equal(day.products.length, 5);
  assert.deepEqual(day.composition, { facil: 3, medio: 2, dificil: 0 });
  assert.equal(day.fallback, false);
  assert.equal(new Set(slugs(day.products)).size, 5);
  // Mesma rodada com o catálogo em outra ordem (outro aparelho).
  const again = M.dailyProducts([...balanced].reverse(), '2026-12-22', 'BRL', 5);
  assert.deepEqual(slugs(again.products), slugs(day.products));
  // Dia seguinte é outra rodada (seed muda).
  const next = M.dailyProducts(balanced, '2026-12-23', 'BRL', 5);
  assert.deepEqual(next.composition, { facil: 3, medio: 2, dificil: 0 });
});

test('rodada do dia: dia é o de America/Sao_Paulo, não o do aparelho', () => {
  // 2026-12-22T02:30Z ainda é 21/12 23:30 em São Paulo.
  const late = M.dailyProducts(balanced, new Date('2026-12-22T02:30:00Z'), 'BRL', 5);
  assert.equal(late.dateKey, '2026-12-21');
  assert.deepEqual(slugs(late.products),
    slugs(M.dailyProducts(balanced, '2026-12-21', 'BRL', 5).products));
  // 2026-12-22T03:30Z já virou 22/12 em São Paulo.
  const turned = M.dailyProducts(balanced, new Date('2026-12-22T03:30:00Z'), 'BRL', 5);
  assert.equal(turned.dateKey, '2026-12-22');
});

test('rodada do dia: moeda filtra o catálogo', () => {
  const mixed = [...balanced, ...mk(10, 'facil', 'A', 'USD'), ...mk(10, 'medio', 'A', 'USD')];
  const usd = M.dailyProducts(mixed, '2026-12-22', 'USD', 5);
  assert.deepEqual(usd.composition, { facil: 3, medio: 2, dificil: 0 });
  assert.ok(usd.products.every(p => p.currency === 'USD'));
});

test('rodada do dia: fallback pelo nível mais próximo, dificil só no fim', () => {
  // Falta facil: completa com medio, nunca com dificil havendo medio.
  const fewFacil = [...mk(1, 'facil'), ...mk(10, 'medio'), ...mk(10, 'dificil')];
  const a = M.dailyProducts(fewFacil, '2026-12-22', 'BRL', 5);
  assert.deepEqual(a.composition, { facil: 1, medio: 4, dificil: 0 });
  assert.equal(a.fallback, true);
  // Falta medio: completa com facil antes de pensar em dificil.
  const fewMedio = [...mk(10, 'facil'), ...mk(1, 'medio'), ...mk(10, 'dificil')];
  const b = M.dailyProducts(fewMedio, '2026-12-22', 'BRL', 5);
  assert.deepEqual(b.composition, { facil: 4, medio: 1, dificil: 0 });
  // Facil+medio não fecham 5: aí sim dificil entra (último caso).
  const scarce = [...mk(2, 'facil'), ...mk(1, 'medio'), ...mk(10, 'dificil')];
  const c = M.dailyProducts(scarce, '2026-12-22', 'BRL', 5);
  assert.deepEqual(c.composition, { facil: 2, medio: 1, dificil: 2 });
  // Legado sem difficulty = medio: rodada fecha sem dificil.
  const legacy = mk(20, undefined);
  const d = M.dailyProducts(legacy, '2026-12-22', 'BRL', 5);
  assert.deepEqual(d.composition, { facil: 0, medio: 5, dificil: 0 });
});

test('modo livre: seletor Fácil/Normal/Difícil/Absurdos', () => {
  assert.deepEqual(M.compositionOf(M.freePool(balanced, 'facil')),
    { facil: 32, medio: 0, dificil: 0 });
  assert.deepEqual(M.compositionOf(M.freePool(balanced, 'normal')),
    { facil: 32, medio: 32, dificil: 0 });
  assert.deepEqual(M.compositionOf(M.freePool(balanced, 'dificil')),
    { facil: 0, medio: 32, dificil: 32 });
  assert.deepEqual(M.compositionOf(M.freePool(balanced, 'absurdos')),
    { facil: 0, medio: 0, dificil: 32 });
  // Inválido/ausente cai no padrão Normal.
  assert.equal(M.normalizeFreeDifficulty('qualquer'), 'normal');
  assert.equal(M.normalizeFreeDifficulty(undefined), 'normal');
  assert.deepEqual(M.freeDifficultyLevels('x'), ['facil', 'medio']);
});

test('modo livre: categoria + dificuldade, vazio é vazio (sem troca silenciosa)', () => {
  const onlyDificilInA = [...mk(5, 'dificil', 'A'), ...mk(5, 'facil', 'B')];
  assert.equal(M.freePool(onlyDificilInA, 'facil', ['A']).length, 0);
  assert.equal(M.freePool(onlyDificilInA, 'absurdos', ['A']).length, 5);
  assert.equal(M.freePool(onlyDificilInA, 'normal', ['B']).length, 5);
  // Set de categorias (como o front guarda) também funciona.
  assert.equal(M.freePool(balanced, 'normal', new Set(['A', 'B'])).length, 32);
});

test('duelo e relâmpago: só facil+medio, categoria respeitada', () => {
  // RNG determinístico simples para o sorteio do teste.
  let seed = 42;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 50; i++) {
    const duel = M.pickRandomProducts(M.commonPool(balanced, ['A', 'C']), 10, rnd);
    assert.equal(duel.length, 10);
    assert.equal(new Set(slugs(duel)).size, 10);
    assert.ok(duel.every(p => M.difficultyOf(p) !== 'dificil'));
    assert.ok(duel.every(p => ['A', 'C'].includes(p.category)));
    const flash = M.pickRandomProducts(M.commonPool(balanced), 1, rnd);
    assert.notEqual(M.difficultyOf(flash[0]), 'dificil');
  }
  // Categoria só com dificil: pool vazio, sem vazar absurdo.
  assert.equal(M.commonPool(mk(5, 'dificil', 'A'), ['A']).length, 0);
});

test('desafio da semana: tema mantido, até metade dificil', () => {
  const wk = M.weeklyProducts(balanced, '2026-12-22', 'BRL', 10);
  assert.equal(wk.products.length, 10);
  assert.equal(wk.dificilCap, 5);
  assert.equal(wk.composition.dificil, 5);
  assert.equal(wk.composition.facil + wk.composition.medio, 5);
  assert.ok(wk.products.every(p => p.category === wk.theme));
  assert.equal(wk.completedWithOthers, false);
  // Determinístico com catálogo em outra ordem.
  const again = M.weeklyProducts([...balanced].reverse(), '2026-12-22', 'BRL', 10);
  assert.deepEqual(slugs(again.products), slugs(wk.products));
});

test('desafio da semana: sem dificil no tema, rodada é facil+medio do tema', () => {
  const noDificil = ['A', 'B', 'C', 'D'].flatMap(c =>
    [...mk(8, 'facil', c), ...mk(8, 'medio', c)]);
  const wk = M.weeklyProducts(noDificil, '2026-12-22', 'BRL', 10);
  assert.equal(wk.products.length, 10);
  assert.equal(wk.composition.dificil, 0);
  assert.ok(wk.products.every(p => p.category === wk.theme));
});

test('desafio da semana: teto de dificil só quebra sem facil+medio na moeda', () => {
  // Uma categoria só, quase tudo dificil: fecha os 10 passando do teto
  // (último caso documentado), em vez de entregar rodada curta.
  const scarce = [...mk(12, 'dificil', 'A'), ...mk(2, 'medio', 'A')];
  const wk = M.weeklyProducts(scarce, '2026-12-22', 'BRL', 10);
  assert.equal(wk.products.length, 10);
  assert.deepEqual(wk.composition, { facil: 0, medio: 2, dificil: 8 });
});

test('rodada do dia: mistura áreas, máx. 2 por área, famoso tem preferência', () => {
  // Mercado domina o catálogo, mas a rodada não pode virar só mercado.
  const cats = [
    ...mk(30, 'facil', 'Mercado'), ...mk(30, 'medio', 'Mercado'),
    ...mk(6, 'facil', 'Bebida'), ...mk(6, 'medio', 'Celular'),
    ...mk(6, 'facil', 'Beleza'), ...mk(6, 'medio', 'Games'),
    ...mk(6, 'facil', 'Casa'), ...mk(6, 'medio', 'Moda'),
  ];
  for (let d = 1; d <= 28; d++) {
    const day = M.dailyProducts(cats, `2026-12-${String(d).padStart(2, '0')}`, 'BRL', 5);
    assert.deepEqual(day.composition, { facil: 3, medio: 2, dificil: 0 });
    assert.ok(day.areas.length >= 4, `áreas: ${day.areas}`);
    const counts = {};
    day.products.forEach(p => { counts[M.areaOf(p)] = (counts[M.areaOf(p)] || 0) + 1; });
    assert.ok(Math.max(...Object.values(counts)) <= 2);
  }
  assert.equal(M.areaOf({ category: 'Celular' }), 'Tecnologia');
  assert.equal(M.areaOf({ category: 'Games' }), 'Tecnologia');
  assert.equal(M.areaOf({ category: 'Bebida' }), 'Bebida');
  assert.ok(M.isIconic({ name: 'iPhone 16 128GB', slug: 'iphone-16' }));
  assert.ok(M.isIconic({ name: 'Biscoito Recheado Trakinas 126g', slug: 'trakinas' }));
  assert.ok(!M.isIconic({ name: 'Produto genérico sem marca', slug: 'generico' }));
});
