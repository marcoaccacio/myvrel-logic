// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import { paraWav } from '../src/core/wav.js';

test('WAV mono de 16 bits: cabeçalho e amostras cortadas em -1..1', () => {
  const b = paraWav(Float32Array.from([0, 1, -1, 2, -2, 0.5]), 22050);
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const ascii = (i) => String.fromCharCode(...b.subarray(i, i + 4));
  assert.equal(b.length, 44 + 12);
  assert.deepEqual([ascii(0), ascii(8), ascii(12), ascii(36)], ['RIFF', 'WAVE', 'fmt ', 'data']);
  assert.equal(v.getUint32(4, true), b.length - 8);
  assert.deepEqual([v.getUint32(16, true), v.getUint16(20, true), v.getUint16(22, true)], [16, 1, 1]);
  assert.deepEqual([v.getUint32(24, true), v.getUint32(28, true), v.getUint16(32, true), v.getUint16(34, true)], [22050, 44100, 2, 16]);
  assert.equal(v.getUint32(40, true), 12);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => v.getInt16(44 + i * 2, true)), [0, 32767, -32768, 32767, -32768, 16384]);
});
