// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import { preencher, caixaOpaca, telaDaFantasia, recorte } from '../src/core/pintura.js';

const VERMELHO = [255, 0, 0, 255];
const PRETO = [0, 0, 0, 255];
const tela = (w, h) => new Uint8ClampedArray(w * h * 4);
const pintar = (d, w, x, y, cor) => d.set(cor, (y * w + x) * 4);
const ler = (d, w, x, y) => [...d.subarray((y * w + x) * 4, (y * w + x) * 4 + 4)];

test('o balde enche só a área cercada', () => {
  const d = tela(10, 10);
  for (let i = 2; i <= 7; i++) for (const [x, y] of [[i, 2], [i, 7], [2, i], [7, i]]) pintar(d, 10, x, y, PRETO);
  assert.equal(preencher(d, 10, 10, 4, 4, VERMELHO), true);
  assert.deepEqual(ler(d, 10, 4, 4), VERMELHO);
  assert.deepEqual(ler(d, 10, 3, 6), VERMELHO);
  assert.deepEqual(ler(d, 10, 2, 2), PRETO);
  assert.deepEqual(ler(d, 10, 0, 0), [0, 0, 0, 0]);
  assert.deepEqual(ler(d, 10, 9, 5), [0, 0, 0, 0]);
});

test('o balde passa por baixo da borda suavizada, sem deixar halo', () => {
  const d = tela(5, 1);
  pintar(d, 5, 2, 0, [0, 0, 0, 128]); // borda meio transparente
  pintar(d, 5, 3, 0, PRETO);
  preencher(d, 5, 1, 0, 0, VERMELHO);
  assert.deepEqual(ler(d, 5, 1, 0), VERMELHO);
  const borda = ler(d, 5, 2, 0);
  assert.equal(borda[3], 255);
  assert.ok(borda[0] > 100 && borda[0] < 150 && borda[1] === 0, String(borda));
  assert.deepEqual(ler(d, 5, 3, 0), PRETO);
  assert.deepEqual(ler(d, 5, 4, 0), [0, 0, 0, 0]);
});

test('o balde não faz nada fora da tela ou na mesma cor', () => {
  const d = tela(4, 4);
  assert.equal(preencher(d, 4, 4, -1, 0, VERMELHO), false);
  assert.equal(preencher(d, 4, 4, 4, 4, VERMELHO), false);
  preencher(d, 4, 4, 0, 0, VERMELHO);
  assert.equal(preencher(d, 4, 4, 1, 1, VERMELHO), false);
});

test('o balde enche uma tela grande sem estourar a pilha', () => {
  const d = tela(960, 720);
  assert.equal(preencher(d, 960, 720, 0, 0, VERMELHO), true);
  assert.deepEqual(ler(d, 960, 959, 719), VERMELHO);
});

test('caixa do que foi desenhado', () => {
  const d = tela(10, 8);
  assert.equal(caixaOpaca(d, 10, 8), null);
  pintar(d, 10, 3, 2, PRETO);
  pintar(d, 10, 6, 5, [0, 0, 0, 1]);
  assert.deepEqual(caixaOpaca(d, 10, 8), { x: 3, y: 2, w: 4, h: 4 });
});

test('o meio da tela é o centro da fantasia, e o recorte devolve o mesmo lugar', () => {
  // fantasia 80x100 com o centro no meio: a tela é do tamanho do palco
  assert.deepEqual(telaDaFantasia({ w: 80, h: 100, cx: 40, cy: 50 }), { largura: 480, altura: 360, x: 200, y: 130 });
  // centro fora do meio: a tela cresce o bastante para caber
  assert.deepEqual(telaDaFantasia({ w: 600, h: 100, cx: 0, cy: 50 }), { largura: 1200, altura: 360, x: 600, y: 130 });
  assert.deepEqual(telaDaFantasia(null), { largura: 480, altura: 360, x: 240, y: 180 });
  // recorte em pixels (2 por unidade do palco)
  assert.deepEqual(recorte({ x: 401, y: 261, w: 158, h: 199 }, 960, 720), { x: 400, y: 260, w: 160, h: 200, fantasia: { w: 80, h: 100, cx: 40, cy: 50 } });
  assert.deepEqual(recorte(null, 960, 720), { x: 479, y: 359, w: 2, h: 2, fantasia: { w: 1, h: 1, cx: 0.5, cy: 0.5 } });
});
