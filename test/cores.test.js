// SPDX-License-Identifier: AGPL-3.0-only
// Contraste (WCAG) das cores usadas com texto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CORES, MARCA } from '../src/app/cores.js';

function contraste(a, b) {
  const luz = (hex) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

test('texto branco nos blocos tem contraste 4,5:1 ou mais', () => {
  for (const [nome, cor] of Object.entries(CORES)) assert.ok(contraste(cor, '#FFFFFF') >= 4.5, `${nome} ${cor}: ${contraste(cor, '#FFFFFF').toFixed(2)}`);
});

test('cores da marca: título grande no verde, texto escuro no cinza e no coral', () => {
  assert.ok(contraste(MARCA.verde, '#FFFFFF') >= 3);
  assert.ok(contraste(MARCA.verdeEscuro, '#FFFFFF') >= 4.5);
  assert.ok(contraste(MARCA.cinza, MARCA.tinta) >= 4.5);
  assert.ok(contraste(MARCA.coral, MARCA.tinta) >= 4.5);
});

test('a folha de estilo usa as mesmas cores da marca', () => {
  const css = readFileSync(new URL('../src/app/style.css', import.meta.url), 'utf8');
  for (const [nome, variavel] of [['cinza', 'cinza'], ['verde', 'verde'], ['verdeEscuro', 'verde-escuro'], ['coral', 'coral'], ['tinta', 'tinta']]) {
    assert.ok(css.includes(`--${variavel}: ${MARCA[nome]};`), `--${variavel}`);
  }
});

test('texto pequeno sobre verde usa o verde escuro', () => {
  const css = readFileSync(new URL('../src/app/style.css', import.meta.url), 'utf8');
  assert.match(css, /button\.principal \{ background: var\(--verde-escuro\)/);
  assert.match(css, /blocklyFlyoutButtonBackground \{ fill: var\(--verde-escuro\)/);
});
