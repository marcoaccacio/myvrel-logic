import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { readFileSync } from 'node:fs';
import * as esbuild from 'esbuild';
import { exportarHTML, exportarZip, arquivosPython } from '../src/core/exporter.js';
import { novoProjeto } from '../src/core/project.js';
import { b, t, pilha, ws } from './apoio.js';

const MOTOR = 'window.Myvrel={carregar(){},ator(){return {aoClicarBandeira(){}}}}';
const malicioso = () => {
  const p = novoProjeto('</title></script><script>alert(1)</script>');
  p.atores[0].nome = '</script><img onerror=x>';
  p.atores[0].blocos = ws(pilha(b('ev_bandeira'), b('apa_dizer', { inputs: { TEXTO: t('</script><script>alert(2)</script>') } })));
  p.variaveis.push({ id: 'v', nome: '<!--<script>', tipo: 'var', valor: '</script>', visivel: true });
  return p;
};

function lerZip(bytes) {
  const buf = Buffer.from(bytes);
  const arquivos = {};
  let i = 0;
  while (buf.readUInt32LE(i) === 0x04034b50) {
    const crc = buf.readUInt32LE(i + 14);
    const tam = buf.readUInt32LE(i + 18);
    const nl = buf.readUInt16LE(i + 26);
    const nome = buf.toString('utf8', i + 30, i + 30 + nl);
    const dados = buf.subarray(i + 30 + nl, i + 30 + nl + tam);
    assert.equal(zlib.crc32(dados), crc, nome);
    arquivos[nome] = dados.toString('utf8');
    i += 30 + nl + tam;
  }
  return arquivos;
}

test('HTML exportado só tem os três scripts, mesmo com nomes maliciosos', () => {
  const html = exportarHTML(malicioso(), MOTOR);
  assert.equal(html.match(/<script/gi).length, 3);
  assert.equal(html.match(/<\/script/gi).length, 3);
  // fora dos scripts não pode sobrar nada vindo do projeto; dentro, nada que mude o estado do parser
  assert.doesNotMatch(html.replace(/<script>[\s\S]*?<\/script>/g, ''), /<img|<script/);
  assert.doesNotMatch(html, /<!--/);
  const [motor, recursos, codigo] = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.doesNotThrow(() => new Function(motor));
  assert.doesNotThrow(() => new Function('Myvrel', recursos));
  assert.doesNotThrow(() => new Function('Myvrel', codigo));
});

test('recursos exportados não levam os blocos', () => {
  const html = exportarHTML(malicioso(), MOTOR);
  assert.doesNotMatch(html, /languageVersion/);
});

test('ZIP traz página, motor, recursos e código separado', () => {
  const arquivos = lerZip(exportarZip(malicioso(), MOTOR));
  assert.deepEqual(Object.keys(arquivos).sort(), ['index.html', 'motor.js', 'projeto.js', 'recursos.js']);
  assert.equal(arquivos['motor.js'], MOTOR);
  assert.match(arquivos['projeto.js'], /^\/\/ Gerado pelo Myvrel Logic/);
  assert.match(arquivos['index.html'], /<script src="motor.js"><\/script>\s*<script src="recursos.js"><\/script>\s*<script src="projeto.js"><\/script>/);
});

// o que vai dentro de um projeto exportado precisa estar coberto pela exceção de licença
test('tudo que vai junto na exportação avisa da exceção de licença', async () => {
  const { metafile } = await esbuild.build({ entryPoints: ['src/runtime/player.js'], bundle: true, write: false, metafile: true, logLevel: 'silent' });
  const vaiJunto = [...Object.keys(metafile.inputs), 'src/python/myvrel.py', 'src/core/biblioteca.js'];
  const excecao = readFileSync('EXCECAO-EXPORTACAO.md', 'utf8');
  for (const arquivo of vaiJunto) {
    assert.match(readFileSync(arquivo, 'utf8').split('\n').slice(0, 4).join('\n'), /EXCECAO-EXPORTACAO\.md/, arquivo);
    assert.ok(excecao.includes(arquivo), `${arquivo} não está na lista da exceção`);
  }
  assert.match(arquivosPython(novoProjeto(), '')['LEIA-ME.txt'], /EXCECAO-EXPORTACAO\.md/);
});
