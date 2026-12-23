// SPDX-License-Identifier: AGPL-3.0-only
// Servidor local mínimo para desenvolvimento: node serve.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.gif': 'image/gif', '.cur': 'image/x-icon', '.txt': 'text/plain' };

export function servidor(raiz = 'dist') {
  return createServer(async (req, res) => {
    try {
      const caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const arquivo = join(raiz, normalize(caminho === '/' ? '/index.html' : caminho));
      const corpo = await readFile(arquivo);
      res.writeHead(200, { 'content-type': (TIPOS[extname(arquivo)] || 'application/octet-stream') + '; charset=utf-8', 'x-content-type-options': 'nosniff' });
      res.end(corpo);
    } catch {
      res.writeHead(404).end();
    }
  });
}

if (process.argv[1]?.endsWith('serve.mjs')) {
  const porta = Number(process.env.PORT) || 8080;
  servidor().listen(porta, '127.0.0.1', () => console.log(`http://localhost:${porta}`));
}
