// SPDX-License-Identifier: AGPL-3.0-only
import * as esbuild from 'esbuild';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const comum = { bundle: true, minify: true, format: 'iife', target: ['es2022', 'safari16.4', 'firefox113', 'chrome100'], charset: 'utf8' };

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });

// 1. motor: vai dentro do palco do editor e de cada projeto exportado
const saida = await esbuild.build({
  ...comum, entryPoints: ['src/runtime/player.js'], write: false,
  banner: { js: '/*! Motor do Myvrel Logic | AGPL-3.0-only, com exceção para projetos exportados (EXCECAO-EXPORTACAO.md) | código-fonte: https://github.com/marcoaccacio/myvrel-logic */' },
});
const motor = saida.outputFiles[0].text.trim();
if (/<\/script|<!--/i.test(motor)) throw new Error('o motor não pode conter </script nem <!--');

// 2. editor
const motorPy = await readFile('src/python/myvrel.py', 'utf8'); // vai no ZIP "Baixar Python"
await esbuild.build({ ...comum, entryPoints: ['src/app/main.js'], outfile: 'dist/app.js', define: { __MOTOR__: JSON.stringify(motor), __MOTOR_PY__: JSON.stringify(motorPy) }, legalComments: 'eof', logLevel: 'warning' });

// 3. palco isolado: só roda os dois scripts abaixo (e o código do projeto)
const scripts = [motor, 'Myvrel.modoEditor()'];
const hashes = scripts.map((s) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`).join(' ');
await writeFile('dist/player.html', `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${hashes} 'unsafe-eval'; style-src 'unsafe-inline'; img-src data:; media-src data:; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Palco</title>
</head>
<body>
${scripts.map((s) => `<script>${s}</script>`).join('\n')}
</body>
</html>
`);

for (const f of ['index.html', 'style.css', 'icone.svg']) await cp(`src/app/${f}`, `dist/${f}`);
await cp('node_modules/blockly/media', 'dist/media', { recursive: true, filter: (f) => !f.endsWith('.mp3') });
await cp('LICENSE', 'dist/LICENSE.txt');
await cp('EXCECAO-EXPORTACAO.md', 'dist/EXCECAO-EXPORTACAO.md');
await cp('node_modules/blockly/LICENSE', 'dist/LICENSE-blockly.txt');
