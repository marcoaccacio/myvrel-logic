// SPDX-License-Identifier: AGPL-3.0-only
// Projeto -> página HTML única, ZIP com o JavaScript separado do motor, ou ZIP em Python.
import { gerarPrograma } from './codegen.js';
import { gerarPython } from './python.js';

const escaparHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const jsonParaScript = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

// O que o motor precisa: tudo menos os blocos.
export function recursos(projeto) {
  const semBlocos = ({ blocos, ...resto }) => resto;
  return { nome: projeto.nome, variaveis: projeto.variaveis, palco: semBlocos(projeto.palco), atores: projeto.atores.map(semBlocos) };
}

const pagina = (titulo, scripts) => `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escaparHtml(titulo)}</title>
</head>
<body>
${scripts}
</body>
</html>
`;

const carregar = (projeto) => `Myvrel.carregar(${jsonParaScript(recursos(projeto))});`;

export function exportarHTML(projeto, motor) {
  return pagina(projeto.nome, [motor, carregar(projeto), gerarPrograma(projeto)].map((s) => `<script>${s}</script>`).join('\n'));
}

export function exportarZip(projeto, motor) {
  return zip({
    'index.html': pagina(projeto.nome, ['motor.js', 'recursos.js', 'projeto.js'].map((s) => `<script src="${s}"></script>`).join('\n')),
    'motor.js': motor,
    'recursos.js': carregar(projeto),
    'projeto.js': gerarPrograma(projeto),
  });
}

/* ---------- Python ---------- */
const COMO_RODAR = `Para rodar este projeto:

1. Instale o Python 3.9 ou mais novo (https://www.python.org).
2. No terminal, dentro desta pasta:
       python -m pip install pygame-ce
       python projeto.py
   (No Mac e no Linux, troque "python" por "python3".)
3. Clique na bandeira verde.

projeto.py  o seu programa
myvrel.py   o motor do Myvrel Logic
recursos/   imagens e sons

Seu projeto é seu: pode distribuí-lo sob a licença que quiser, com o motor junto.
Termos: EXCECAO-EXPORTACAO.md em https://github.com/marcoaccacio/myvrel-logic
`;

// midias: endereço "data:" do projeto -> bytes já convertidos (PNG ou WAV).
export function arquivosPython(projeto, motorPy, midias = new Map()) {
  const arquivos = {};
  const nomes = new Map();
  const guardar = (dados, prefixo, extensao) => {
    let nome = nomes.get(dados);
    if (!nome) {
      nome = `recursos/${prefixo}${nomes.size + 1}.${extensao}`;
      nomes.set(dados, nome);
      if (midias.has(dados)) arquivos[nome] = midias.get(dados);
    }
    return nome;
  };
  const alvo = ({ blocos, fantasias, sons, ...resto }) => ({
    ...resto,
    fantasias: fantasias.map(({ dados, ...f }) => ({ ...f, arquivo: guardar(dados, 'imagem', 'png') })),
    sons: sons.map(({ dados, ...s }) => ({ ...s, arquivo: guardar(dados, 'som', 'wav') })),
  });
  const descricao = { nome: projeto.nome, variaveis: projeto.variaveis, palco: alvo(projeto.palco), atores: projeto.atores.map(alvo) };
  return {
    'projeto.py': gerarPython(projeto),
    'myvrel.py': motorPy,
    'recursos.json': JSON.stringify(descricao),
    'LEIA-ME.txt': COMO_RODAR,
    ...arquivos,
  };
}

export const exportarPython = (projeto, motorPy, midias) => zip(arquivosPython(projeto, motorPy, midias));

/* ---------- ZIP sem compressão ---------- */
const TABELA = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc32(b) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = TABELA[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(arquivos) {
  const enc = new TextEncoder();
  const partes = [];
  const indice = [];
  let posicao = 0;
  const bloco = (tamanho, escrever) => {
    const b = new Uint8Array(tamanho);
    escrever(new DataView(b.buffer), b);
    return b;
  };
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const n = enc.encode(nome);
    const dados = typeof conteudo === 'string' ? enc.encode(conteudo) : conteudo;
    const crc = crc32(dados);
    // campos comuns aos dois cabeçalhos: versão, UTF-8, sem compressão, data fixa (1980-01-01)
    const comum = (v, p) => {
      v.setUint16(p, 20, true);
      v.setUint16(p + 2, 0x0800, true);
      v.setUint16(p + 8, 0x21, true);
      v.setUint32(p + 10, crc, true);
      v.setUint32(p + 14, dados.length, true);
      v.setUint32(p + 18, dados.length, true);
      v.setUint16(p + 22, n.length, true);
    };
    const local = bloco(30 + n.length, (v, b) => { v.setUint32(0, 0x04034b50, true); comum(v, 4); b.set(n, 30); });
    indice.push(bloco(46 + n.length, (v, b) => {
      v.setUint32(0, 0x02014b50, true);
      v.setUint16(4, 20, true);
      comum(v, 6);
      v.setUint32(42, posicao, true);
      b.set(n, 46);
    }));
    partes.push(local, dados);
    posicao += local.length + dados.length;
  }
  const tamanhoIndice = indice.reduce((s, b) => s + b.length, 0);
  const fim = bloco(22, (v) => {
    v.setUint32(0, 0x06054b50, true);
    v.setUint16(8, indice.length, true);
    v.setUint16(10, indice.length, true);
    v.setUint32(12, tamanhoIndice, true);
    v.setUint32(16, posicao, true);
  });
  const tudo = [...partes, ...indice, fim];
  const saida = new Uint8Array(tudo.reduce((s, b) => s + b.length, 0));
  let p = 0;
  for (const b of tudo) { saida.set(b, p); p += b.length; }
  return saida;
}
