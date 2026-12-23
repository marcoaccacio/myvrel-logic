// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import * as som from '../src/core/som.js';

const f = (...v) => Float32Array.from(v);
const lista = (a) => [...a].map((x) => Math.round(x * 1000) / 1000);
const base = () => f(0.1, 0.2, 0.3, 0.4, 0.5);

test('apagar e manter o trecho, sem mexer no original', () => {
  const a = base();
  assert.deepEqual(lista(som.apagar(a, 1, 3)), [0.1, 0.4, 0.5]);
  assert.deepEqual(lista(som.manter(a, 1, 3)), [0.2, 0.3]);
  assert.deepEqual(lista(a), [0.1, 0.2, 0.3, 0.4, 0.5]);
});

test('volume corta no limite; silenciar e inverter só no trecho', () => {
  assert.deepEqual(lista(som.ganho(base(), 1, 5, 3)), [0.1, 0.6, 0.9, 1, 1]);
  assert.deepEqual(lista(som.silenciar(base(), 0, 2)), [0, 0, 0.3, 0.4, 0.5]);
  assert.deepEqual(lista(som.inverter(base(), 1, 4)), [0.1, 0.4, 0.3, 0.2, 0.5]);
});

test('aparecer e sumir aos poucos', () => {
  const um = f(1, 1, 1, 1, 1);
  assert.deepEqual(lista(som.surgir(um, 0, 5)), [0, 0.25, 0.5, 0.75, 1]);
  assert.deepEqual(lista(som.sumir(um, 0, 5)), [1, 0.75, 0.5, 0.25, 0]);
});

test('mais rápido encurta e mais devagar estica o trecho', () => {
  const a = f(0, 0.2, 0.4, 0.6, 0.8, 1);
  assert.deepEqual(lista(som.velocidade(a, 0, 6, 2)), [0, 0.4, 0.8]);
  assert.deepEqual(lista(som.velocidade(a, 2, 4, 0.5)), [0, 0.2, 0.4, 0.5, 0.6, 0.6, 0.8, 1]);
  assert.equal(som.velocidade(a, 0, 1, 100).length, 6); // nunca some com o trecho todo
});

test('eco repete mais baixo e alonga o som', () => {
  const r = som.eco(f(1, 0, 0, 0), 0, 4, 8); // 8 amostras por segundo: atraso de 2
  assert.deepEqual(lista(r), [1, 0, 0.5, 0, 0.25, 0, 0.125, 0, 0, 0]);
});

test('operações em som vazio ou trecho torto não quebram', () => {
  for (const op of [som.apagar, som.manter, som.silenciar, som.inverter, som.surgir, som.sumir]) {
    assert.equal(op(f(), 0, 0).length, 0);
    assert.ok(op(base(), -5, 99).length <= 5);
  }
  assert.equal(som.velocidade(f(), 0, 0, 2).length, 0);
});

test('picos para desenhar a onda', () => {
  assert.deepEqual(som.picos(f(0, 1, -1, 0.5), 2), [[0, 1], [-1, 0.5]]);
  assert.deepEqual(som.picos(f(), 2), [[0, 0], [0, 0]]);
});
