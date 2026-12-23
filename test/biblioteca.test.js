// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import { ATORES, CENARIOS, SONS } from '../src/core/biblioteca.js';
import { novoProjeto, novoAtor, validarProjeto } from '../src/core/project.js';

const unicos = (nomes) => assert.equal(new Set(nomes).size, nomes.length, nomes.join());

test('a biblioteca tem variedade e nomes sem repetição', () => {
  const cenarios = CENARIOS.map((c) => c());
  assert.ok(ATORES.length >= 28, 'atores: ' + ATORES.length);
  assert.ok(cenarios.length >= 14, 'cenários: ' + cenarios.length);
  assert.ok(SONS.length >= 14, 'sons: ' + SONS.length);
  unicos(ATORES.map((a) => a.nome));
  unicos(cenarios.map((c) => c.nome));
  unicos(SONS.map((s) => s.nome));
  for (const a of ATORES) unicos(a.fantasias().map((f) => f.nome));
});

test('tudo da biblioteca cabe num projeto válido', () => {
  const p = novoProjeto();
  p.atores = ATORES.map((a) => novoAtor(a.nome, a.fantasias(), [SONS[0].criar()]));
  p.atores[0].sons = SONS.map((s) => s.criar());
  p.palco.fantasias = CENARIOS.map((c) => c());
  assert.doesNotThrow(() => validarProjeto(JSON.parse(JSON.stringify(p))));
  // nenhum ator maior que um terço do palco, cenários do tamanho dele
  for (const a of p.atores) for (const f of a.fantasias) assert.ok(f.w <= 160 && f.h <= 120, `${a.nome}: ${f.w}x${f.h}`);
  for (const f of p.palco.fantasias) assert.deepEqual([f.w, f.h], [480, 360], f.nome);
});

test('todo som toca: WAV curto e sem ser silêncio', () => {
  for (const s of SONS) {
    const b = Buffer.from(s.criar().dados.split(',')[1], 'base64');
    assert.equal(b.subarray(0, 4).toString(), 'RIFF', s.nome);
    const taxa = b.readUInt32LE(24);
    const amostras = b.subarray(44);
    const segundos = amostras.length / taxa;
    assert.ok(segundos > 0.05 && segundos <= 2, `${s.nome}: ${segundos}s`);
    assert.ok(amostras.some((v) => Math.abs(v - 128) > 30), s.nome + ' está mudo');
  }
});
