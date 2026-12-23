import test from 'node:test';
import assert from 'node:assert/strict';
import { sintetizarNota, sintetizarTambor, INSTRUMENTOS, TAMBORES, TAXA } from '../src/runtime/sintese.js';

const pico = (a) => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);

test('toda nota e todo tambor soam, sem estourar e terminando em silêncio', () => {
  const sons = [];
  for (let i = 1; i <= INSTRUMENTOS; i++) sons.push(sintetizarNota(i, 60, 0.5));
  for (let i = 1; i <= TAMBORES; i++) sons.push(sintetizarTambor(i));
  for (const s of sons) {
    assert.ok(s.length > TAXA / 50);
    assert.ok(pico(s) > 0.05 && pico(s) <= 1, `pico ${pico(s)}`);
    assert.ok(Math.abs(s[s.length - 1]) < 0.02);
  }
});

test('a duração segue o pedido e notas muito longas são limitadas', () => {
  assert.ok(Math.abs(sintetizarNota(1, 60, 1).length / TAXA - 1.05) < 0.01);
  assert.ok(sintetizarNota(1, 60, 1000).length <= 11 * TAXA);
});

test('o mesmo pedido gera sempre o mesmo som', () => {
  assert.deepEqual(sintetizarTambor(1), sintetizarTambor(1));
});
