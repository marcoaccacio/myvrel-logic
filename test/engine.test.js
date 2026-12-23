import test from 'node:test';
import assert from 'node:assert/strict';
import { gerarPrograma, gerarPilha } from '../src/core/codegen.js';
import { criarMotor } from '../src/runtime/engine.js';
import { b, n, t, e, pilha, ws, projeto, menu } from './apoio.js';

function rodar(p, extra = {}) {
  const relogio = { ms: 0 };
  const erros = [];
  const motor = criarMotor({ agora: () => relogio.ms, aoErro: (x) => erros.push(x), ...extra });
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

test('repita conta as voltas uma vez só, mesmo que a variável mude dentro', async () => {
  const s = rodar(projeto({ variaveis: [vari('vezes', 3), vari('v')], blocos: ws(bandeira(
    b('ct_repetir', { inputs: { N: V('vezes'), DO: e(pilha(mudar('vezes'), mudar('v'))) } }))) }));
  s.motor.iniciar();
  await s.quadros(20);
  assert.equal(s.motor.globais.v, 3);
  assert.deepEqual(s.motor.rodando(), []);
});

test('repita arredonda como o Scratch', async () => {
  const s = rodar(projeto({ variaveis: [vari('v')], blocos: ws(bandeira(repetir(2.4, mudar('v')), repetir(2.5, mudar('v', 10)))) }));
  s.motor.iniciar();
  await s.quadros(5);
  assert.equal(s.motor.globais.v, 32);
});

const definir = (nome, turbo, ...corpo) => b('procedures_defnoreturn', { fields: { NAME: nome, ...(turbo && { TURBO: true }) }, inputs: { STACK: e(pilha(...corpo)) } });
const chamar = (nome) => b('procedures_callnoreturn', { extraState: { name: nome } });

test('bloco próprio "sem atualizar a tela" roda o laço inteiro num quadro, inclusive os blocos que chama', async () => {
  const s = rodar(projeto({ variaveis: [vari('v')], blocos: ws(
    bandeira(chamar('rapido'), mudar('v', 1000)),
    definir('rapido', true, repetir(50, mover(1), chamar('lento'))),
    definir('lento', false, repetir(2, mudar('v'), mover(1))),
  ) }));
  s.motor.iniciar();
  await s.quadros(1);
  assert.equal(s.motor.globais.v, 1100);
  assert.deepEqual(s.erros, []);
});

test('"sem atualizar a tela" ainda espera quando há um bloco de espera', async () => {
  const s = rodar(projeto({ variaveis: [vari('v')], blocos: ws(
    bandeira(chamar('pausa')),
    definir('pausa', true, b('ct_esperar', { inputs: { SEGS: n(1) } }), mudar('v')),
  ) }));
  s.motor.iniciar();
  await s.quadros(5, 100);
  assert.equal(s.motor.globais.v, 0);
  await s.quadros(10, 100);
  assert.equal(s.motor.globais.v, 1);
});

test('laço infinito "sem atualizar a tela" não trava o palco e pode ser parado', async () => {
  const s = rodar(projeto({ variaveis: [vari('v')], blocos: ws(
    bandeira(chamar('trava')),
    definir('trava', true, sempre(mudar('v'), mover(1))),
  ) }));
  s.motor.iniciar();
  await s.quadros(2);
  assert.ok(s.motor.globais.v > 1000);
  s.motor.parar();
  const parado = s.motor.globais.v;
  await s.quadros(2);
  assert.equal(s.motor.globais.v, parado);
  assert.deepEqual(s.erros, []);
});

// Desenho que só anota o que o motor mandou riscar.
function papel() {
  const riscos = [];
  return {
    riscos,
    tocando: () => false, tocandoPonto: () => false, tocandoCor: () => false, corTocandoCor: () => false,
    riscar: (x0, y0, x1, y1, cor, tamanho) => riscos.push([x0, y0, x1, y1, cor, tamanho]),
    carimbar: (a) => riscos.push(['carimbo', a.nome]),
    limparCaneta: () => riscos.push(['limpar']),
  };
}

test('caneta: risca só enquanto está abaixada, na cor e tamanho escolhidos', async () => {
  const desenho = papel();
  const s = rodar(projeto({ blocos: ws(bandeira(mover(10),
    b('can_cor', { fields: { COR: '#ff0000' } }), b('can_def_tamanho', { inputs: { T: n(5) } }),
    b('can_abaixar'), mover(10), b('can_levantar'), mover(10))) }), { desenho });
  desenho.riscos.length = 0;
  s.motor.iniciar();
  await s.quadros(10);
  assert.deepEqual(desenho.riscos, [
    [10, 0, 10, 0, 'rgba(255,0,0,1)', 5],
    [10, 0, 20, 0, 'rgba(255,0,0,1)', 5],
  ]);
  assert.deepEqual(s.erros, []);
});

test('caneta: cor dá a volta, os outros valores têm limite', async () => {
  const s = rodar(projeto(), { desenho: papel() });
  const a = s.ator();
  assert.equal(a.corDaTinta(), 'rgba(0,0,255,1)'); // azul é o padrão, como no Scratch
  a.definirCaneta('cor', 0);
  assert.equal(a.corDaTinta(), 'rgba(255,0,0,1)');
  a.mudarCaneta('cor', 100);
  assert.equal(a.corDaTinta(), 'rgba(255,0,0,1)');
  a.definirCaneta('transparencia', 500);
  assert.equal(a.corDaTinta(), 'rgba(255,0,0,0)');
  a.definirCaneta('transparencia', 0);
  a.definirCaneta('brilho', -5);
  assert.equal(a.corDaTinta(), 'rgba(0,0,0,1)');
  a.definirTamanhoCaneta(-3);
  assert.equal(a.caneta.tamanho, 1);
  a.mudarTamanhoCaneta(1e9);
  assert.equal(a.caneta.tamanho, 1200);
});

test('caneta: carimbar, apagar tudo, clones herdam, arrastar não risca e projeto novo começa limpo', async () => {
  const desenho = papel();
  const p = projeto({ blocos: ws(bandeira(b('can_abaixar'), b('can_carimbar'), b('can_apagar'),
    b('ct_criar_clone', { inputs: { ALVO: menu('alvoClone', '_eu_') } }))) });
  const s = rodar(p, { desenho });
  assert.deepEqual(desenho.riscos, [['limpar']]);
  desenho.riscos.length = 0;
  s.motor.iniciar();
  await s.quadros(10);
  assert.deepEqual(desenho.riscos.map((r) => (typeof r[0] === 'string' ? r[0] : 'risco')), ['risco', 'carimbo', 'limpar']);
  assert.equal(s.motor.camadas().find((c) => c.ehClone).caneta.abaixada, true);
  desenho.riscos.length = 0;
  s.ator().arrastarPara(50, 50);
  assert.equal(s.ator().x, 50);
  assert.deepEqual(desenho.riscos, []);
  s.motor.parar();
  s.motor.carregar(p, { manter: true });
  assert.deepEqual(desenho.riscos, []);
});

test('música: a nota dura as batidas no andamento escolhido e vai para o áudio', async () => {
  const tocados = [];
  const audio = { tocar: () => null, pararTodos() {}, atualizar() {}, nota: (a, midi, segundos, inst) => tocados.push(['nota', midi, segundos, inst]), tambor: (a, qual) => tocados.push(['tambor', qual]) };
  const s = rodar(projeto({ variaveis: [vari('v')], blocos: ws(bandeira(
    b('mus_def_andamento', { inputs: { BPM: n(120) } }),
    b('mus_instrumento', { inputs: { INSTRUMENTO: menu('instrumento', '3') } }),
    b('mus_nota', { inputs: { NOTA: n(60), BATIDAS: n(2) } }),
    mudar('v'),
    b('mus_tambor', { inputs: { TAMBOR: menu('tambor', '10'), BATIDAS: n(0) } }),
    b('mus_pausa', { inputs: { BATIDAS: n(1) } }),
    mudar('v'),
  )) }), { audio });
  s.motor.iniciar();
  await s.quadros(9, 100);
  assert.equal(s.motor.globais.v, 0);
  await s.quadros(3, 100);
  assert.equal(s.motor.globais.v, 1);
  await s.quadros(10, 100);
  assert.equal(s.motor.globais.v, 2);
  // tambor 10 dá a volta: são 8
  assert.deepEqual(tocados, [['nota', 60, 1, 3], ['tambor', 2]]);
  assert.deepEqual(s.erros, []);
});

test('parâmetro com o mesmo nome de um bloco próprio não esconde o bloco', async () => {
  const p = [{ name: 'somar', id: 'p1' }];
  const s = rodar(projeto({ variaveis: [vari('v')], blocos: ws(
    bandeira(b('procedures_callnoreturn', { extraState: { name: 'usar', params: ['somar'] }, inputs: { ARG0: n(5) } })),
    b('procedures_defnoreturn', { fields: { NAME: 'usar' }, extraState: { params: p }, inputs: { STACK: e(chamar('somar')) } }),
    definir('somar', false, mudar('v')),
  ) }));
  s.motor.iniciar();
  await s.quadros(3);
  assert.equal(s.motor.globais.v, 1);
  assert.deepEqual(s.erros, []);
});

/* ---------- blocos que chamam a si mesmos ---------- */
const chama = (nome, ...args) => b('procedures_callnoreturn', { extraState: { name: nome }, inputs: Object.fromEntries(args.map((a, i) => ['ARG' + i, a])) });
const meuBloco = (nome, blocos, { params = [], turbo = 'TRUE' } = {}) => b('procedures_defnoreturn', {
  fields: { NAME: nome, TURBO: turbo }, extraState: { params: params.map((p) => ({ name: p, id: p })) }, inputs: { STACK: e(pilha(...blocos)) },
});

test('bloco que se chama sem parar e sem ser no fim para com erro, sem estourar a memória', async () => {
  const s = rodar(projeto({ variaveis: [vari('v')], blocos: ws(
    meuBloco('p', [chama('p'), mudar('v')]),
    bandeira(chama('p')),
  ) }));
  s.motor.iniciar();
  await s.quadros(10);
  assert.equal(s.erros.length, 1);
  assert.match(String(s.erros[0]), /vezes demais/);
  assert.deepEqual(s.motor.rodando(), []);
});

test('chamar a si mesmo como última ação vira laço: não tem limite', async () => {
  const conta = b('var_mudar', { fields: { VAR: { id: 'v' } }, inputs: { VALOR: n(1) } });
  const p = projeto({ variaveis: [vari('v')], blocos: ws(meuBloco('p', [conta, chama('p')], { turbo: 'FALSE' }), bandeira(chama('p'))) });
  assert.match(gerarPrograma(p), /while \(true\)/);
  const s = rodar(p);
  s.motor.iniciar();
  await s.quadros(6);
  assert.ok(s.motor.globais.v > 20000, 'parou em ' + s.motor.globais.v);
  const antes = s.motor.globais.v;
  await s.quadros(1);
  assert.ok(s.motor.globais.v > antes, 'o laço parou');
  assert.deepEqual(s.erros, []);
});

test('cada script tem o seu limite de chamadas', async () => {
  const descer = meuBloco('p', [
    b('ct_se', { inputs: { COND: e(b('op_maior', { inputs: { A: e(b('variables_get', { fields: { VAR: { id: 'n' } } })), B: n(0) } })), DO: e(pilha(
      chama('p', e(b('op_sub', { inputs: { A: e(b('variables_get', { fields: { VAR: { id: 'n' } } })), B: n(1) } }))),
      mudar('v'),
    )) } }),
  ], { params: ['n'] });
  const s = rodar(projeto({ variaveis: [vari('v')], blocos: ws(descer, bandeira(chama('p', n(15000))), bandeira(chama('p', n(15000)))) }));
  s.motor.iniciar();
  await s.quadros(3);
  assert.deepEqual(s.erros, []);
  assert.equal(s.motor.globais.v, 30000);
});

test('efeito de cor com infinito não vira "não é número"', async () => {
  const inf = e(b('op_div', { inputs: { A: n(1), B: n(0) } }));
  const s = rodar(projeto({ blocos: ws(bandeira(b('apa_mudar_efeito', { fields: { EFEITO: 'cor' }, inputs: { V: inf } }))) }));
  s.motor.iniciar();
  await s.quadros(2);
  assert.equal(s.ator().efeitos.cor, 0);
});

test('a lista na memória para em 200 mil itens, como no Scratch', async () => {
  const s = rodar(projeto({ variaveis: [{ id: 'l', nome: 'l', tipo: 'lista', valor: Array(199990).fill(1) }], blocos: ws(bandeira(
    b('ct_sempre', { inputs: { DO: e(b('lis_adicionar', { fields: { LISTA: { id: 'l' } }, inputs: { ITEM: n(1) } })) } }),
  )) }));
  s.motor.iniciar();
  await s.quadros(5);
  assert.equal(s.motor.globais.l.length, 200000);
});

const receber = (m, ...blocos) => pilha(b('ev_receber', { fields: { MSG: m } }), ...blocos);
// "quando receber X: transmita X" é um laço comum no Scratch: cada volta é um passo
// novo do laço do quadro, nunca um laço sem fim dentro do mesmo passo
for (const [nome, scripts, porQuadro = 2] of [
  ['uma mensagem que transmite a si mesma', (volta, envia) => [bandeira(envia('a')), receber('a', ...volta, envia('a'))]],
  ['que transmite a si mesma e espera', (volta, envia) => [bandeira(envia('a')), receber('a', ...volta, envia('a', true))]],
  ['duas mensagens que se chamam', (volta, envia) => [bandeira(envia('a')), receber('a', ...volta, envia('b')), receber('b', envia('a'))]],
  // os clones novos rodam no mesmo quadro, até o limite de clones
  ['um clone que cria o próximo e se apaga', (volta) => [
    bandeira(b('ct_criar_clone', { inputs: { ALVO: menu('alvoClone', '_eu_') } })),
    pilha(b('ct_como_clone'), ...volta, b('ct_criar_clone', { inputs: { ALVO: menu('alvoClone', '_eu_') } }), b('ct_apagar_clone')),
  ], 301],
]) {
  test(`não trava o quadro: ${nome}`, async () => {
    const k = () => e(b('variables_get', { fields: { VAR: { id: 'k' } } }));
    const volta = [
      b('mov_mover', { inputs: { PASSOS: n(1) } }), // pede para redesenhar
      b('var_mudar', { fields: { VAR: { id: 'k' } }, inputs: { VALOR: n(1) } }),
      // trava de segurança: sem a correção, o teste falha em vez de nunca terminar
      b('ct_se', { inputs: { COND: e(b('op_maior', { inputs: { A: k(), B: n(10000) } })), DO: e(b('ct_parar', { fields: { OP: 'tudo' } })) } }),
    ];
    const envia = (m, esperar) => b(esperar ? 'ev_transmitir_esperar' : 'ev_transmitir', { inputs: { MSG: menu('mensagem', m) } });
    const p = projeto({ variaveis: [vari('k')], blocos: ws(...scripts(volta, envia)) });
    p.mensagens = ['a', 'b'];
    const s = rodar(p);
    s.motor.iniciar();
    await s.quadros(10);
    assert.ok(s.motor.globais.k >= 4 && s.motor.globais.k <= 10 * porQuadro, `voltas em 10 quadros: ${s.motor.globais.k}`);
    assert.deepEqual(s.erros, []);
  });
}
