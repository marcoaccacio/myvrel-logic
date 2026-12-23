import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { validarProjeto, serializar, desserializar, novoProjeto, renomearReferencias, nomeUnico, ErroProjeto } from '../src/core/project.js';
import { b, t, e, pilha, ws, menu } from './apoio.js';

const comBlocos = (blocos) => { const p = novoProjeto(); p.atores[0].blocos = blocos; return p; };

test('o projeto novo é válido e salva e reabre igual', async () => {
  const p = novoProjeto('Meu jogo');
  p.variaveis.push({ id: 'v', nome: 'pontos', tipo: 'var', valor: 3, visivel: true });
  p.atores[0].blocos = ws(pilha(b('ev_bandeira'), b('apa_dizer', { inputs: { TEXTO: t('oi') } })));
  p.atores[0].blocos.blocks.blocks[0].x = 40;
  const bytes = await serializar(p);
  assert.deepEqual([...bytes.slice(0, 2)], [0x1f, 0x8b]);
  assert.deepEqual(await desserializar(bytes), validarProjeto(p));
  assert.deepEqual(validarProjeto(p), p);
});

test('recusa arquivo que não é projeto', async () => {
  await assert.rejects(desserializar(new TextEncoder().encode('oi')), ErroProjeto);
  await assert.rejects(desserializar(zlib.gzipSync('{"a":1}')), ErroProjeto);
  await assert.rejects(desserializar(zlib.gzipSync('{')), ErroProjeto);
});

test('recusa bomba de descompressão', async () => {
  const bomba = zlib.gzipSync(Buffer.alloc(2_000_000, 32));
  await assert.rejects(desserializar(bomba, { maxBytes: 1_000_000 }), /grande/);
});

test('recusa versão futura', () => {
  assert.throws(() => validarProjeto({ ...novoProjeto(), versao: 2 }), /vers/);
});

test('recusa mídia que não é imagem ou som embutido', () => {
  for (const dados of ['https://exemplo.invalid/x.png', 'javascript:alert(1)', 'data:text/html;base64,PGI+', 'data:image/png;base64,"><img>']) {
    const p = novoProjeto();
    p.atores[0].fantasias[0].dados = dados;
    assert.throws(() => validarProjeto(p), ErroProjeto, dados);
  }
});

test('recusa bloco desconhecido e chaves estranhas', () => {
  assert.throws(() => validarProjeto(comBlocos(ws(b('eval')))), ErroProjeto);
  assert.throws(() => validarProjeto(comBlocos(ws({ type: 'mov_mover', inputs: JSON.parse('{"__proto__": {}}') }))), ErroProjeto);
});

test('descarta campos que não conhece', () => {
  const p = JSON.parse(JSON.stringify(novoProjeto()));
  p.extra = 1;
  p.atores[0].__lixo = '<img>';
  const limpo = validarProjeto(p);
  assert.equal('extra' in limpo, false);
  assert.equal('__lixo' in limpo.atores[0], false);
});

test('nomes de ator repetidos ou reservados são recusados', () => {
  const p = novoProjeto();
  p.atores.push(structuredClone(p.atores[0]));
  assert.throws(() => validarProjeto(p), /repetid/);
  p.atores[1].nome = '_mouse_';
  assert.throws(() => validarProjeto(p), ErroProjeto);
});

test('script muito longo não estoura a pilha', () => {
  const blocos = Array.from({ length: 6000 }, () => b('mov_quicar'));
  assert.doesNotThrow(() => validarProjeto(comBlocos(ws(pilha(b('ev_bandeira'), ...blocos)))));
});

test('renomear um ator atualiza os menus que apontam para ele', () => {
  const p = comBlocos(ws(pilha(b('ev_bandeira'),
    b('ct_se', { inputs: { COND: e(b('se_tocando', { inputs: { ALVO: menu('alvoTocar', 'Bola') } })) } }),
    b('se_de', { fields: { PROP: 'x', OBJ: 'Bola' } }),
    b('apa_dizer', { inputs: { TEXTO: t('Bola') } }))));
  renomearReferencias(p, ['alvoMover', 'alvoApontar', 'alvoTocar', 'alvoDistancia', 'alvoClone', 'objeto'], 'Bola', 'Lua');
  const json = JSON.stringify(p.atores[0].blocos);
  assert.match(json, /"OP":"Lua"/);
  assert.match(json, /"OBJ":"Lua"/);
  assert.match(json, /"TEXT":"Bola"/);
});

test('nome único', () => {
  assert.equal(nomeUnico('Robô', ['Robô']), 'Robô 2');
  assert.equal(nomeUnico('Robô 2', ['Robô', 'Robô 2']), 'Robô 3');
});

import { aplicarEstado, removerBlocosDaVariavel } from '../src/core/project.js';

test('estado vindo do palco é filtrado antes de entrar no projeto', () => {
  const p = novoProjeto();
  p.variaveis.push({ id: 'v', nome: 'pontos', tipo: 'var', valor: 0, visivel: false });
  aplicarEstado(p, {
    palco: { fantasia: 99, volume: -5 },
    atores: [{ nome: 'Robô', x: 30, y: 'oi', direcao: Infinity, tamanho: 9999, visivel: false, fantasia: 1, vars: {} }, { nome: 'intruso', x: 1 }],
    globais: { pontos: { toString: 'x' }, outra: 2 },
    monitores: ['\npontos'],
  });
  assert.equal(p.atores.length, 1);
  assert.equal(p.atores[0].x, 30);
  assert.equal(p.atores[0].y, 0);
  assert.equal(p.atores[0].direcao, 90);
  assert.equal(p.atores[0].tamanho, 1000);
  assert.equal(p.atores[0].visivel, false);
  assert.equal(p.palco.fantasia, 0);
  assert.equal(p.palco.volume, 0);
  assert.deepEqual(p.variaveis.map((v) => [v.nome, v.valor, v.visivel]), [['pontos', 0, true]]);
  assert.doesNotThrow(() => validarProjeto(p));
  assert.doesNotThrow(() => aplicarEstado(p, null));
});

test('apagar variável remove os blocos que a usam e mantém o resto da pilha', () => {
  const usa = () => ({ id: 'z' });
  const blocos = ws(
    pilha(b('ev_bandeira'),
      b('var_def', { fields: { VAR: usa() }, inputs: { VALOR: t('1') } }),
      b('mov_mover', { inputs: { PASSOS: { shadow: { type: 'numero', fields: { NUM: 1 } }, block: b('var_valor', { fields: { VAR: usa() } }) } } })),
    b('var_valor', { fields: { VAR: usa() } }),
    b('lis_limpar', { fields: { LISTA: usa() } }),
  );
  removerBlocosDaVariavel(blocos, 'z');
  const json = JSON.stringify(blocos);
  assert.doesNotMatch(json, /"z"/);
  assert.equal(blocos.blocks.blocks.length, 1);
  assert.equal(blocos.blocks.blocks[0].next.block.type, 'mov_mover');
});

test('variável que o palco ainda não conhece continua visível', () => {
  const p = novoProjeto();
  p.variaveis.push({ id: 'n', nome: 'nova', tipo: 'var', valor: 0, visivel: true });
  aplicarEstado(p, { globais: {}, monitores: [] });
  assert.equal(p.variaveis[0].visivel, true);
});

test('aplicarEstado diz se algo mudou de verdade', () => {
  const p = novoProjeto();
  p.variaveis.push({ id: 'l', nome: 'l', tipo: 'lista', valor: ['a'], visivel: true });
  const a = p.atores[0];
  const estado = {
    palco: { fantasia: 0, volume: 100 },
    atores: [{ nome: a.nome, x: a.x, y: a.y, direcao: a.direcao, tamanho: a.tamanho, visivel: a.visivel, rotacao: a.rotacao, arrastavel: a.arrastavel, fantasia: a.fantasia, volume: a.volume, vars: {} }],
    globais: { l: ['a'] },
    monitores: ['\nl'],
  };
  assert.equal(aplicarEstado(p, estado), false);
  estado.globais.l = ['a', 'b'];
  assert.equal(aplicarEstado(p, estado), true);
  assert.equal(aplicarEstado(p, estado), false);
  estado.atores[0].x = 5;
  assert.equal(aplicarEstado(p, estado), true);
});

// o que dá para digitar ou colar no editor não pode impedir o projeto de reabrir
test('comentário e nome de bloco compridos reabrem; texto absurdo é cortado, não recusado', () => {
  const nome = 'n'.repeat(300);
  const p = validarProjeto(comBlocos(ws(
    { type: 'procedures_defnoreturn', fields: { NAME: nome }, icons: { comment: { text: 'c'.repeat(20000) } } },
    { type: 'procedures_callnoreturn', extraState: { name: nome } },
    pilha(b('ev_bandeira'), b('apa_dizer', { inputs: { TEXTO: t('x'.repeat(150000)) } })),
  )));
  const [def, chamada, roteiro] = p.atores[0].blocos.blocks.blocks;
  assert.equal(def.fields.NAME, nome);
  assert.equal(chamada.extraState.name, nome);
  assert.equal(def.icons.comment.text.length, 20000);
  assert.equal(roteiro.next.block.inputs.TEXTO.shadow.fields.TEXT.length, 100000);
});

test('não gera um arquivo grande demais para ser aberto depois', async () => {
  await assert.rejects(serializar(novoProjeto(), { max: 100 }), /grande/);
});
