// SPDX-License-Identifier: AGPL-3.0-only
// Monta numa pasta temporária o mesmo que o app exporta para Python.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { arquivosPython } from '../src/core/exporter.js';

export const MOTOR_PY = fs.readFileSync(new URL('../src/python/myvrel.py', import.meta.url), 'utf8');
// MYVREL_PYTHON aponta outro Python (outra versão, ou um venv com pygame-ce).
export const PYTHON = process.env.MYVREL_PYTHON || 'python3';
export const semPython = spawnSync(PYTHON, ['-V']).status === 0 ? false : 'Python não encontrado';

export function montarPasta(projeto, condutor, midias = new Map()) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'myvrel-py-'));
  const pasta = path.join(base, 'jogo');
  for (const [nome, conteudo] of Object.entries(arquivosPython(projeto, MOTOR_PY, midias))) {
    fs.mkdirSync(path.dirname(path.join(pasta, nome)), { recursive: true });
    fs.writeFileSync(path.join(pasta, nome), conteudo);
  }
  // o condutor do teste fica fora da pasta do jogo
  const arquivo = path.join(base, 'condutor.py');
  fs.writeFileSync(arquivo, condutor);
  return { base, pasta, condutor: arquivo };
}
