import test from 'node:test';
import assert from 'node:assert/strict';
import { gerarPrograma, gerarPilha } from '../src/core/codegen.js';
import { criarMotor } from '../src/runtime/engine.js';
import { b, n, t, e, pilha, ws, projeto, menu } from './apoio.js';

function rodar(p) {
  const relogio = { ms: 0 };
  const erros = [];
  const motor = criarMotor({ agora: () => relogio.ms, aoErro: (x) => erros.push(x) });
  motor.carregar(p);
  new Function('Myvrel', gerarPrograma(p))(motor);
  const quadros = async (quantos = 1, ms = 33) => {
    for (let i = 0; i < quantos; i++) { relogio.ms += ms; await motor.passo(); }
  };
  return { motor, quadros, erros, relogio, ator: (nome = 'Robô') => motor.ator(nome) };
}

const vari = (nome, valor = 0, id = nome) => ({ id, nome, tipo: Array.isArray(valor) ? 'lista' : 'var', valor });
const V = (id) => e(b('var_valor', { fields: { VAR: { id } } }));
const mudar = (id, v = 1) => b('var_mudar', { fields: { VAR: { id } }, inputs: { VALOR: n(v) } });
const bandeira = (...blocos) => pilha(b('ev_bandeira'), ...blocos);
const repetir = (vezes, ...blocos) => b('ct_repetir', { inputs: { N: n(vezes), DO: e(pilha(...blocos)) } });
const sempre = (...blocos) => b('ct_sempre', { inputs: { DO: e(pilha(...blocos)) } });
const mover = (p) => b('mov_mover', { inputs: { PASSOS: n(p) } });

test('a bandeira roda o script, um passo visível por quadro', async () => {
  const s = rodar(projeto({ blocos: ws(bandeira(repetir(10, mover(10)))) }));
  s.motor.iniciar();
  await s.quadros(3);
  assert.equal(s.ator().x, 30);
  await s.quadros(20);
  assert.equal(s.ator().x, 100);
  assert.deepEqual(s.motor.rodando(), []);
  assert.deepEqual(s.erros, []);
});

test('laço sem mudança visual termina no mesmo quadro, como no Scratch', async () => {
  const s = rodar(projeto({ variaveis: [vari('v')], blocos: ws(bandeira(repetir(100, mudar('v')))) }));
  s.motor.iniciar();
  await s.quadros(1);
  assert.equal(s.motor.globais.v, 100);
});

test('esperar segura o script pelo tempo pedido', async () => {
  const s = rodar(projeto({ variaveis: [vari('v')], blocos: ws(bandeira(b('ct_esperar', { inputs: { SEGS: n(1) } }), mudar('v'))) }));
  s.motor.iniciar();
  await s.quadros(5, 100);
  assert.equal(s.motor.globais.v, 0);
  await s.quadros(7, 100);
  assert.equal(s.motor.globais.v, 1);
});

test('transmita e espere só continua quando quem recebe termina', async () => {
  const s = rodar(projeto({
    variaveis: [vari('ordem', [])],
    blocos: ws(
      bandeira(b('ev_transmitir_esperar', { inputs: { MSG: menu('mensagem', 'mensagem1') } }), b('lis_adicionar', { fields: { LISTA: { id: 'ordem' } }, inputs: { ITEM: t('depois') } })),
      pilha(b('ev_receber', { fields: { MSG: 'mensagem1' } }), b('ct_esperar', { inputs: { SEGS: n(0.5) } }), b('lis_adicionar', { fields: { LISTA: { id: 'ordem' } }, inputs: { ITEM: t('antes') } })),
    ),
  }));
  s.motor.iniciar();
  await s.quadros(30);
  assert.deepEqual(s.motor.globais.ordem, ['antes', 'depois']);
});

test('pare tudo encerra laços infinitos e remove clones', async () => {
  const s = rodar(projeto({ variaveis: [vari('v')], blocos: ws(
    bandeira(b('ct_criar_clone', { inputs: { ALVO: menu('alvoClone', '_eu_') } }), sempre(mudar('v'), mover(1))),
    bandeira(b('ct_esperar', { inputs: { SEGS: n(0.1) } }), b('ct_parar', { fields: { OP: 'tudo' } })),
  ) }));
  s.motor.iniciar();
  await s.quadros(1);
  assert.equal(s.motor.camadas().length, 2);
  await s.quadros(10);
  assert.equal(s.motor.camadas().length, 1);
  assert.deepEqual(s.motor.rodando(), []);
  const parado = s.motor.globais.v;
  await s.quadros(5);
  assert.equal(s.motor.globais.v, parado);
});

test('cada clone tem suas variáveis e se apaga sozinho', async () => {
  const s = rodar(projeto({ variaveis: [vari('soma')], locais: [vari('id', 0, 'L')], blocos: ws(
    bandeira(repetir(3, mudar('L'), b('ct_criar_clone', { inputs: { ALVO: menu('alvoClone', '_eu_') } }))),
    pilha(b('ct_como_clone'), b('var_mudar', { fields: { VAR: { id: 'soma' } }, inputs: { VALOR: V('L') } }), b('ct_apagar_clone'), mudar('soma', 1000)),
  ) }));
  s.motor.iniciar();
  await s.quadros(10);
  assert.equal(s.motor.globais.soma, 6);
  assert.equal(s.motor.camadas().length, 1);
});

test('bloco próprio recursivo termina e recebe parâmetro', async () => {
  const def = b('procedures_defnoreturn', { fields: { NAME: 'contar' }, extraState: { params: [{ name: 'n', id: 'p' }] } });
  const par = () => b('variables_get', { fields: { VAR: { id: 'p' } } });
  const chamar = (arg) => b('procedures_callnoreturn', { extraState: { name: 'contar', params: ['n'] }, inputs: { ARG0: arg } });
  def.inputs = { STACK: e(b('ct_se', { inputs: { COND: e(b('op_maior', { inputs: { A: e(par()), B: t('0') } })), DO: e(pilha(mudar('v'), chamar(e(b('op_sub', { inputs: { A: e(par()), B: n(1) } }))))) } })) };
  const s = rodar(projeto({ variaveis: [vari('v')], blocos: ws(def, bandeira(chamar(n(5)))) }));
  s.motor.iniciar();
  await s.quadros(20);
  assert.equal(s.motor.globais.v, 5);
  assert.deepEqual(s.erros, []);
});

test('tecla repetida não reinicia script que já está rodando', async () => {
  const s = rodar(projeto({ variaveis: [vari('v')], blocos: ws(pilha(b('ev_tecla', { fields: { TECLA: 'espaco' } }), mudar('v'), b('ct_esperar', { inputs: { SEGS: n(1) } }))) }));
  s.motor.tecla('espaco', true);
  await s.quadros(2);
  s.motor.tecla('espaco', true);
  await s.quadros(2);
  assert.equal(s.motor.globais.v, 1);
});

test('operadores seguem o Scratch', () => {
  const m = criarMotor();
  assert.equal(m.igual('Abc', 'abc'), true);
  assert.equal(m.igual('', 0), false);
  assert.equal(m.maior('10', '9'), true);
  assert.equal(m.num('abc'), 0);
  assert.equal(m.resto(-1, 3), 2);
  assert.equal(m.letra(1, 'maçã'), 'm');
  assert.equal(m.contem('Maçã', 'ç'), true);
  assert.equal(m.seno(180), 0);
});

test('listas ignoram posições inválidas', () => {
  const m = criarMotor();
  const l = ['a', 'b'];
  m.apagarItem(l, 9); m.apagarItem(l, 0); m.substituirItem(l, 5, 'z'); m.inserirItem(l, 9, 'z');
  assert.deepEqual(l, ['a', 'b']);
  m.inserirItem(l, 3, 'c');
  m.apagarItem(l, 'ultimo');
  assert.deepEqual(l, ['a', 'b']);
  assert.equal(m.item(l, 7), '');
  assert.equal(m.posicaoNaLista(l, 'B'), 2);
  assert.equal(m.juntarLista(l), 'ab');
});

test('não some do palco e volta ao tocar na borda', async () => {
  const s = rodar(projeto({ blocos: ws(bandeira(mover(10000))) }));
  s.motor.iniciar();
  await s.quadros(2);
  assert.equal(s.ator().x, 245);
  s.ator().quicarNaBorda();
  assert.equal(s.ator().direcao, -90);
  assert.equal(s.ator().x, 220);
});

test('pergunte e espere recebe a resposta', async () => {
  const s = rodar(projeto({ variaveis: [vari('v', '')], blocos: ws(bandeira(b('se_perguntar', { inputs: { TEXTO: t('Nome?') } }), b('var_def', { fields: { VAR: { id: 'v' } }, inputs: { VALOR: e(b('se_resposta')) } }))) }));
  s.motor.iniciar();
  await s.quadros(3);
  assert.equal(s.motor.pergunta().texto, 'Nome?');
  s.motor.responder('Ana');
  await s.quadros(3);
  assert.equal(s.motor.globais.v, 'Ana');
  assert.equal(s.motor.pergunta(), null);
});

test('clicar num bloco roda a pilha, e clicar de novo para', async () => {
  const laco = sempre(mover(1));
  const p = projeto({ blocos: ws(laco) });
  const s = rodar(p);
  const rodarPilha = () => new Function('Myvrel', gerarPilha(p, 'Robô', laco))(s.motor);
  rodarPilha();
  await s.quadros(3);
  assert.equal(s.ator().x, 3);
  assert.deepEqual(s.motor.rodando(), [laco.id]);
  rodarPilha();
  await s.quadros(3);
  assert.equal(s.ator().x, 3);
});

test('erro num script não derruba os outros', async () => {
  const s = rodar(projeto({ variaveis: [vari('v')], blocos: ws(bandeira(sempre(mudar('v'), mover(1)))) }));
  s.motor.ator('Robô').aoClicarBandeira(async () => { throw new Error('quebrou'); });
  s.motor.iniciar();
  await s.quadros(3);
  assert.equal(s.erros.length, 1);
  assert.equal(s.motor.globais.v, 3);
});

const doisAtores = (blocosA = ws(), blocosB = ws()) => {
  const a = projeto({ nome: 'A', blocos: blocosA }).atores[0];
  const c = projeto({ nome: 'B', blocos: blocosB }).atores[0];
  return projeto({ atores: [a, c] });
};

test('recarregar mantendo o palco preserva camadas, balão, efeitos e resposta', async () => {
  const p = doisAtores(ws(bandeira(
    b('apa_dizer', { inputs: { TEXTO: t('oi') } }),
    b('apa_def_efeito', { fields: { EFEITO: 'fantasma' }, inputs: { V: n(40) } }),
    b('apa_camada', { fields: { CAMADA: 'frente' } }),
  )));
  const s = rodar(p);
  s.motor.iniciar();
  await s.quadros(3);
  const antes = () => s.motor.camadas().map((a) => a.nome);
  assert.deepEqual(antes(), ['B', 'A']);
  s.motor.carregar(p, { manter: true });
  assert.deepEqual(antes(), ['B', 'A']);
  assert.equal(s.ator('A').fala.texto, 'oi');
  assert.equal(s.ator('A').efeitos.fantasma, 40);
  s.motor.carregar(p);
  assert.deepEqual(antes(), ['A', 'B']);
  assert.equal(s.ator('A').fala, null);
});

test('o motor só avisa mudança quando algum script rodou', async () => {
  let avisos = 0;
  const motor = criarMotor({ aoMudar: () => avisos++ });
  motor.carregar(projeto());
  await motor.passo();
  assert.equal(avisos, 0);
  motor.ator('Robô').executar((eu) => eu.mover(10), 'x1');
  await motor.passo();
  assert.equal(avisos, 1);
  assert.equal(motor.ativo(), false);
});

test('soltar as teclas quando o palco perde o foco', () => {
  const motor = criarMotor();
  motor.carregar(projeto());
  motor.tecla('espaco', true);
  motor.soltarTeclas();
  assert.equal(motor.teclaPressionada('espaco'), false);
});

test('variável chamada "x" não se confunde com a posição x', async () => {
  const de = (prop) => e(b('se_de', { fields: { PROP: prop, OBJ: 'Robô' } }));
  const def = (id, valor) => b('var_def', { fields: { VAR: { id } }, inputs: { VALOR: valor } });
  const s = rodar(projeto({
    variaveis: [vari('r1'), vari('r2')],
    locais: [vari('x', 7, 'vx')],
    blocos: ws(bandeira(b('mov_ir_xy', { inputs: { X: n(30), Y: n(0) } }), def('r1', de('x')), def('r2', de('var:x')))),
  }));
  s.motor.iniciar();
  await s.quadros(3);
  assert.equal(s.motor.globais.r1, 30);
  assert.equal(s.motor.globais.r2, 7);
});

test('mude o cenário e espere só continua quando os scripts do cenário terminam', async () => {
  const s = rodar(projeto({
    variaveis: [vari('v'), vari('visto')],
    blocos: ws(
      bandeira(b('apa_mudar_cenario_esperar', { inputs: { CENARIO: menu('cenarioMudar', 'ceu') } }), b('var_def', { fields: { VAR: { id: 'visto' } }, inputs: { VALOR: V('v') } })),
      pilha(b('ev_cenario', { fields: { CENARIO: 'ceu' } }), b('ct_esperar', { inputs: { SEGS: n(0.2) } }), mudar('v', 5)),
    ),
  }));
  s.motor.iniciar();
  await s.quadros(3);
  assert.equal(s.motor.globais.visto, 0);
  await s.quadros(10);
  assert.equal(s.motor.globais.visto, 5);
  assert.deepEqual(s.erros, []);
});
