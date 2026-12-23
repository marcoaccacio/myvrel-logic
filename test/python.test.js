// SPDX-License-Identifier: AGPL-3.0-only
// Exportação para Python. Os mesmos blocos rodam no motor JavaScript e no
// motor Python, com o mesmo relógio e os mesmos sorteios: o resultado tem de
// ser igual. Só precisa de python3 (o pygame entra apenas em python-tela.test.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { gerarPrograma } from '../src/core/codegen.js';
import { gerarPython, identificadorPy } from '../src/core/python.js';
import { BLOCOS, MENUS_FIXOS } from '../src/core/blocks.js';
import { criarMotor } from '../src/runtime/engine.js';
import { b, n, t, e, pilha, ws, projeto, menu } from './apoio.js';
import { montarPasta, semPython, PYTHON } from './apoio-python.js';

const QUADRO = 33;
const sorteador = () => {
  let s = 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
};

async function rodarJS(p, quadros) {
  const relogio = { ms: 0 };
  const erros = [];
  const motor = criarMotor({ agora: () => relogio.ms, aleatorio: sorteador(), aoErro: (x) => erros.push(String(x)) });
  motor.carregar(p);
  new Function('Myvrel', gerarPrograma(p))(motor);
  motor.iniciar();
  for (let i = 0; i < quadros; i++) {
    relogio.ms += QUADRO;
    await motor.passo();
  }
  return JSON.parse(JSON.stringify({ estado: motor.estado(), erros }));
}

const CONDUTOR = `
import json, math, sys
sys.path.insert(0, sys.argv[1])
import myvrel
m = myvrel.motor
relogio = [0]
m.agora = lambda: relogio[0]
semente = [1]
def aleatorio():
    semente[0] = (semente[0] * 16807) % 2147483647
    return semente[0] / 2147483647
m.aleatorio = aleatorio
erros = []
m.ao_erro = lambda e: erros.append(repr(e))
myvrel.rodar = lambda: None
import projeto
m.iniciar()
for _ in range(int(sys.argv[2])):
    relogio[0] += ${QUADRO}
    m.passo()
def limpo(v):
    if isinstance(v, float) and not math.isfinite(v):
        return None
    if isinstance(v, dict):
        return {k: limpo(x) for k, x in v.items()}
    if isinstance(v, list):
        return [limpo(x) for x in v]
    return v
print(json.dumps(limpo({'estado': m.estado(), 'erros': erros})))
`;

function rodarPython(p, quadros) {
  const { pasta, condutor } = montarPasta(p, CONDUTOR);
  return JSON.parse(execFileSync(PYTHON, ['-B', condutor, pasta, String(quadros)], { encoding: 'utf8', timeout: 30000 }));
}

// compara com folga para o último dígito das funções trigonométricas
function igual(a, b, caminho = 'estado') {
  if (typeof a === 'number' && typeof b === 'number') return assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a)), `${caminho}: JS ${a} · Python ${b}`);
  if (a && typeof a === 'object' && b && typeof b === 'object') {
    assert.deepEqual(Object.keys(b).sort(), Object.keys(a).sort(), caminho);
    for (const k of Object.keys(a)) igual(a[k], b[k], `${caminho}.${k}`);
    return;
  }
  assert.equal(b, a, caminho);
}

async function mesmoResultado(p, quadros = 40) {
  const js = await rodarJS(p, quadros);
  const py = rodarPython(p, quadros);
  assert.deepEqual(js.erros, []);
  assert.deepEqual(py.erros, []);
  igual(js.estado, py.estado);
  return js.estado;
}

const vari = (nome, valor = 0, id = nome) => ({ id, nome, tipo: Array.isArray(valor) ? 'lista' : 'var', valor });
const V = (id) => e(b('var_valor', { fields: { VAR: { id } } }));
const guardar = (valor, lista = 'log') => b('lis_adicionar', { fields: { LISTA: { id: lista } }, inputs: { ITEM: valor } });
const def = (id, valor) => b('var_def', { fields: { VAR: { id } }, inputs: { VALOR: valor } });
const mudar = (id, v) => b('var_mudar', { fields: { VAR: { id } }, inputs: { VALOR: v } });
const op = (tipo, inputs, fields) => e(b(tipo, { inputs, fields }));
const bandeira = (...blocos) => pilha(b('ev_bandeira'), ...blocos);
const repetir = (vezes, ...blocos) => b('ct_repetir', { inputs: { N: typeof vezes === 'number' ? n(vezes) : vezes, DO: e(pilha(...blocos)) } });

/* ---------- todos os blocos ---------- */
// Um projeto com cada bloco da tabela ao menos uma vez. Com `separados`, cada um
// fica no seu próprio script: em fila, quem espera esconderia os que vêm depois.
function comTodosOsBlocos({ separados = false } = {}) {
  const comandos = [];
  const chapeus = [];
  const argumento = (a) => {
    if (a.t === 'num') return n(a.v === '' ? 3 : a.v);
    if (a.t === 'txt') return t(a.v || 'x');
    if (a.t === 'menu') return menu(a.menu, a.v ?? { fantasia: 'a', cenarioMudar: 'ceu', som: 'pop', mensagem: 'mensagem1', tecla: 'espaco' }[a.menu] ?? '');
    return null;
  };
  for (const d of BLOCOS.values()) {
    const inputs = {};
    const fields = {};
    for (const [nome, a] of Object.entries(d.args)) {
      if (a.t === 'var') fields[nome] = { id: 'v' };
      else if (a.t === 'lista') fields[nome] = { id: 'log' };
      else if (a.t === 'campo') fields[nome] = a.v ?? MENUS_FIXOS[a.menu]?.[0] ?? { propriedade: 'x', objeto: '_palco_', cenario: 'ceu', mensagem: 'mensagem1' }[a.menu];
      else if (a.t === 'cor' || a.t === 'camponum') fields[nome] = a.v;
      else if (a.t === 'blocos') inputs[nome] = e(b('mov_mudar_x', { inputs: { DX: n(1) } }));
      else if (a.t !== 'bool') inputs[nome] = argumento(a);
    }
    const bloco = b(d.tipo, { inputs, fields });
    if (d.forma === 'chapeu') chapeus.push(bloco);
    else if (d.forma === 'cmd') comandos.push(bloco);
    else comandos.push(def('v', e(bloco)));
  }
  // os que param tudo ou prendem o script ficam sozinhos, para os outros rodarem
  const solto = new Set(['ct_parar', 'ct_apagar_clone', 'ct_sempre', 'ct_esperar_ate', 'ct_repetir_ate', 'se_perguntar']);
  return projeto({
    variaveis: [vari('v'), vari('log', [])],
    blocos: ws(
      ...(separados ? [] : [bandeira(...comandos.filter((c) => !solto.has(c.type)))]),
      ...comandos.filter((c) => (separados ? c.type !== 'ct_parar' : solto.has(c.type))).map((c) => bandeira(c)),
      ...chapeus,
    ),
  });
}

test('todo bloco vira Python que compila e roda sem erro', { skip: semPython }, () => {
  const r = rodarPython(comTodosOsBlocos(), 60);
  assert.deepEqual(r.erros, []);
});

test('todo bloco também roda sem erro no JavaScript', async () => {
  const r = await rodarJS(comTodosOsBlocos(), 60);
  assert.deepEqual(r.erros, []);
});

test('cada bloco, sozinho no seu script, roda no JavaScript sem erro', async () => {
  const r = await rodarJS(comTodosOsBlocos({ separados: true }), 60);
  assert.deepEqual(r.erros, []);
});

test('cada bloco, sozinho no seu script, roda no Python sem erro', { skip: semPython }, () => {
  assert.deepEqual(rodarPython(comTodosOsBlocos({ separados: true }), 60).erros, []);
});

test('o código Python é legível', () => {
  const py = gerarPython(projeto({ blocos: ws(bandeira(repetir(10, b('mov_mover', { inputs: { PASSOS: n(10) } })))) }));
  assert.match(py, /robo = ator\("Robô"\)|Robô = ator\("Robô"\)/);
  assert.match(py, /@\S+\.ao_clicar_bandeira\nasync def \S+\(eu\):\n {4}for _ in range\(10\):\n {8}eu\.mover\(10\)\n {8}await eu\.quadro\(\)/);
  assert.match(py, /myvrel\.rodar\(\)\n$/);
});

/* ---------- mesmo resultado nos dois motores ---------- */
test('contas, textos e comparações', { skip: semPython }, async () => {
  const contas = [
    op('op_soma', { A: n(0.1), B: n(0.2) }),
    op('op_sub', { A: n(5), B: n(7) }),
    op('op_mult', { A: n(1e11), B: n(1e11) }),
    op('op_div', { A: n(1), B: n(0) }),
    op('op_div', { A: n(0), B: n(0) }),
    op('op_div', { A: n(1), B: n(3) }),
    op('op_div', { A: n(1), B: n(1e7) }),
    op('op_resto', { A: n(-7), B: n(3) }),
    op('op_resto', { A: n(7), B: n(0) }),
    op('op_arredondar', { N: n(-2.5) }),
    op('op_arredondar', { N: n(2.5) }),
    ...MENUS_FIXOS.matematica.flatMap((f) => [0, -1, 45, 90, 1000].map((x) => op('op_math', { N: n(x) }, { OP: f }))),
    op('op_juntar', { A: t('a'), B: n(5) }),
    op('op_juntar', { A: op('op_igual', { A: t('Sim'), B: t('sim') }), B: t('!') }),
    op('op_letra', { N: n(2), TEXTO: t('maçã') }),
    op('op_letra', { N: n(99), TEXTO: t('a') }),
    op('op_tamanho', { TEXTO: n(1234.5) }),
    op('op_contem', { A: t('Banana'), B: t('NAN') }),
    op('op_maior', { A: t('10'), B: t('9') }),
    op('op_maior', { A: t('abc'), B: t('abd') }),
    op('op_menor', { A: t(' '), B: t('0') }),
    op('op_igual', { A: t('1.0'), B: t('1') }),
    op('op_igual', { A: t('0x10'), B: t('16') }),
    op('op_igual', { A: t('1_000'), B: t('1000') }),
    op('op_igual', { A: t('inf'), B: t('Infinity') }),
    op('op_soma', { A: t('  12  '), B: t('abc') }),
    op('op_soma', { A: t('1e3'), B: t('.5') }),
    op('op_soma', { A: op('op_igual', { A: n(1), B: n(1) }), B: n(1) }),
    op('op_e', { A: op('op_maior', { A: n(2), B: n(1) }), B: op('op_nao', { A: op('op_menor', { A: n(2), B: n(1) }) }) }),
    op('op_ou', {}),
    op('op_math', { N: op('op_soma', { A: n(1), B: n(2) }) }, { OP: 'exp10' }),
  ];
  const estado = await mesmoResultado(projeto({ variaveis: [vari('log', [])], blocos: ws(bandeira(...contas.map((c) => guardar(c)))) }));
  assert.equal(estado.globais.log.length, contas.length);
  // e os valores viram texto do mesmo jeito (0,1+0,2; 1e22; infinito; 1e-7)
  const textos = contas.map((_, i) => guardar(op('op_juntar', { A: op('lis_item', { INDICE: n(i + 1) }, { LISTA: { id: 'log' } }), B: t('') }), 'txt'));
  await mesmoResultado(projeto({ variaveis: [vari('log', []), vari('txt', [])], blocos: ws(bandeira(...contas.map((c) => guardar(c)), ...textos)) }));
});

test('listas', { skip: semPython }, async () => {
  const L = { LISTA: { id: 'l' } };
  const lis = (tipo, inputs = {}) => b(tipo, { fields: L, inputs });
  await mesmoResultado(projeto({ variaveis: [vari('l', []), vari('log', [])], blocos: ws(bandeira(
    lis('lis_adicionar', { ITEM: t('a') }), lis('lis_adicionar', { ITEM: n(2) }), lis('lis_adicionar', { ITEM: t('Casa') }),
    lis('lis_inserir', { ITEM: t('z'), INDICE: n(1) }), lis('lis_substituir', { INDICE: t('ultimo'), ITEM: t('fim') }),
    lis('lis_inserir', { ITEM: t('nao'), INDICE: n(99) }), lis('lis_apagar', { INDICE: n(2) }),
    guardar(e(lis('lis_valor'))), guardar(e(lis('lis_item', { INDICE: n(2) }))), guardar(e(lis('lis_item', { INDICE: t('aleatorio') }))),
    guardar(e(lis('lis_posicao', { ITEM: t('FIM') }))), guardar(e(lis('lis_tamanho'))), guardar(e(lis('lis_contem', { ITEM: t('2.0') }))),
    lis('lis_mostrar'), lis('lis_limpar'), guardar(e(lis('lis_tamanho'))),
    // só itens de um caractere são juntados sem espaço; 0,5 e 5.0 viram texto igual
    lis('lis_adicionar', { ITEM: t('a') }), lis('lis_adicionar', { ITEM: n(2) }), guardar(e(lis('lis_valor'))),
    lis('lis_adicionar', { ITEM: e(b('op_div', { inputs: { A: n(1), B: n(2) } })) }), guardar(e(lis('lis_valor'))),
  )) }));
});

test('controle: repetições, espera, mensagens, blocos próprios e recursão', { skip: semPython }, async () => {
  const param = { name: 'n', id: 'p' };
  const P = () => e(b('variables_get', { fields: { VAR: { id: 'p' } } }));
  const chama = (nome, arg) => b('procedures_callnoreturn', { extraState: { name: nome, params: ['n'] }, inputs: { ARG0: arg } });
  const definir = (nome, corpo, turbo) => b('procedures_defnoreturn', { fields: { NAME: nome, ...(turbo && { TURBO: true }) }, extraState: { params: [param] }, inputs: { STACK: e(corpo) } });
  const se = (cond, ...blocos) => b('ct_se', { inputs: { COND: cond, DO: e(pilha(...blocos)) } });
  const maior0 = () => op('op_maior', { A: P(), B: n(0) });
  await mesmoResultado(projeto({ variaveis: [vari('v'), vari('vezes', 3), vari('log', [])], blocos: ws(
    bandeira(
      repetir(V('vezes'), mudar('vezes', n(1)), mudar('v', n(1))), guardar(V('v')),
      repetir(2.4, mudar('v', n(10))), guardar(V('v')),
      b('ct_repetir_ate', { inputs: { COND: op('op_maior', { A: V('v'), B: n(50) }), DO: e(mudar('v', n(7))) } }), guardar(V('v')),
      b('ev_transmitir_esperar', { inputs: { MSG: menu('mensagem', 'mensagem1') } }), guardar(t('voltou')),
      chama('cauda', n(30)), guardar(t('fim da cauda')),
      chama('arvore', n(4)),
      chama('rapido', n(200)), guardar(V('v')),
      b('ct_parar', { fields: { OP: 'este' } }), guardar(t('nunca')),
    ),
    pilha(b('ev_receber', { fields: { MSG: 'MENSAGEM1' } }), b('ct_esperar', { inputs: { SEGS: n(0.2) } }), guardar(t('recebi'))),
    definir('cauda', se(maior0(), mudar('v', n(1)), chama('cauda', op('op_sub', { A: P(), B: n(1) })))),
    definir('arvore', se(maior0(), chama('arvore', op('op_sub', { A: P(), B: n(1) })), guardar(P()), chama('arvore', op('op_sub', { A: P(), B: n(1) })))),
    definir('rapido', se(maior0(), mudar('v', n(1)), chama('rapido', op('op_sub', { A: P(), B: n(1) }))), true),
  ) }), 160);
});

test('movimento, clones, camadas e aparência', { skip: semPython }, async () => {
  const xy = (tipo, inputs) => b(tipo, { inputs });
  await mesmoResultado(projeto({ variaveis: [vari('log', [])], locais: [vari('meu', 0)], blocos: ws(
    bandeira(
      b('mov_rotacao', { fields: { ESTILO: 'tudo' } }),
      repetir(12, xy('mov_mover', { PASSOS: n(37) }), xy('mov_girar_dir', { GRAUS: n(23) }), b('mov_quicar'), guardar(e(b('mov_x'))), guardar(e(b('mov_dir')))),
      xy('mov_deslizar_xy', { SEGS: n(0.3), X: n(-100), Y: n(80) }),
      b('mov_ir_para', { inputs: { ALVO: menu('alvoMover', '_aleatorio_') } }), guardar(e(b('mov_y'))),
      b('mov_apontar_para', { inputs: { ALVO: menu('alvoApontar', '_mouse_') } }),
      xy('mov_ir_xy', { X: n(1000), Y: n(-1000) }),
      xy('apa_def_tamanho', { P: n(250) }), xy('apa_mudar_tamanho', { D: n(-1000) }),
      b('apa_def_efeito', { fields: { EFEITO: 'cor' }, inputs: { V: n(250) } }),
      b('apa_mudar_cenario_esperar', { inputs: { CENARIO: menu('cenarioMudar', 'ceu') } }), guardar(e(b('apa_num_cenario', { fields: { QUAL: 'nome' } }))),
      b('ct_criar_clone', { inputs: { ALVO: menu('alvoClone', '_eu_') } }),
      b('ct_criar_clone', { inputs: { ALVO: menu('alvoClone', '_eu_') } }),
      b('ct_esperar', { inputs: { SEGS: n(0.3) } }),
      b('apa_camada', { fields: { CAMADA: 'tras' } }), xy('apa_camadas', { N: n(1) }),
      guardar(e(b('se_de', { fields: { PROP: 'var:meu', OBJ: 'Robô' } }))),
      guardar(e(b('se_distancia', { inputs: { ALVO: menu('alvoDistancia', '_mouse_') } }))),
      guardar(e(b('op_aleatorio', { inputs: { A: n(1), B: n(10) } }))), guardar(e(b('op_aleatorio', { inputs: { A: t('1.0'), B: n(2) } }))),
    ),
    pilha(b('ct_como_clone'), mudar('meu', n(1)), xy('mov_mudar_x', { DX: n(20) }), guardar(V('meu')), b('apa_esconder'), b('ct_apagar_clone')),
  ) }), 120);
});

test('caneta, música, cronômetro e monitores', { skip: semPython }, async () => {
  await mesmoResultado(projeto({ variaveis: [vari('v'), vari('log', [])], blocos: ws(
    bandeira(
      b('var_mostrar', { fields: { VAR: { id: 'v' } } }),
      b('mus_def_andamento', { inputs: { BPM: n(9999) } }), guardar(e(b('mus_andamento'))),
      b('mus_nota', { inputs: { NOTA: n(60), BATIDAS: n(2) } }), b('mus_tambor', { inputs: { TAMBOR: menu('tambor', '3'), BATIDAS: n(1) } }),
      guardar(e(b('se_cronometro'))), b('se_zerar'), guardar(e(b('se_cronometro'))),
      b('can_abaixar'), b('can_cor', { fields: { COR: '#058e65' } }), b('can_mudar', { fields: { PROP: 'cor' }, inputs: { V: n(150) } }), b('mov_mover', { inputs: { PASSOS: n(5) } }),
      b('apa_dizer_por', { inputs: { TEXTO: n(3.14159), SEGS: n(0.2) } }),
    ),
    pilha(b('ev_cronometro', { fields: { N: 0.1 } }), mudar('v', n(1))),
  ) }), 60);
});

test('nomes e textos maliciosos não viram código Python', { skip: semPython }, async () => {
  const mau = '"); import os; os._exit(7) #\n"""\'\'\'\\';
  const p = projeto({ nome: mau, variaveis: [vari(mau, 0, 'v'), vari('log', [])], blocos: ws(
    bandeira(def('v', t(mau)), guardar(V('v')), b('apa_dizer', { inputs: { TEXTO: t('\u2028\u0000\ud800{}%s') } })),
    b('procedures_defnoreturn', { fields: { NAME: 'import os\nos._exit(7)' }, extraState: { params: [{ name: '__import__', id: 'p' }] } }),
  ) });
  const estado = await mesmoResultado(p, 5);
  assert.equal(estado.globais.log[0], mau);
});

test('nomes que são palavras do Python não quebram o código', { skip: semPython }, async () => {
  for (const nome of ['def', 'None', 'True', 'print', 'range', 'len', 'abs', 'math', 'myvrel', 'lambda', 'match', '_', '__class__', 'ﬁm', '2x', 'item', 'num']) {
    const p = projeto({ nome, blocos: ws(
      bandeira(b('procedures_callnoreturn', { extraState: { name: nome, params: [nome] }, inputs: { ARG0: n(5) } })),
      b('procedures_defnoreturn', { fields: { NAME: nome }, extraState: { params: [{ name: nome, id: 'p' }] }, inputs: { STACK: e(b('mov_mover', { inputs: { PASSOS: e(b('variables_get', { fields: { VAR: { id: 'p' } } })) } })) } }),
    ) });
    const r = rodarPython(p, 5);
    assert.deepEqual(r.erros, [], nome);
    assert.equal(r.estado.atores[0].x, 5, nome);
  }
});

test('nomes com caracteres que o Python recusa viram identificadores que ele aceita', { skip: semPython }, () => {
  const nomes = ['a\u200cb', 'a\u200db', 'ア\u30fbイ', 'a' + '𠀀'.repeat(45), '𠀀'.repeat(50)];
  const usados = new Set();
  const ids = nomes.map((x) => identificadorPy(x, usados));
  assert.ok(ids.every((x) => x.isWellFormed()), 'sobrou meia letra');
  const resposta = execFileSync(PYTHON, ['-c', 'import json,sys; print(json.dumps([x for x in json.load(sys.stdin) if not x.isidentifier()]))'], { input: JSON.stringify(ids), encoding: 'utf8' });
  assert.deepEqual(JSON.parse(resposta), []);
});

test('recursão sem fim vira erro: o Python não fecha sozinho', { skip: semPython }, () => {
  const def = b('procedures_defnoreturn', { fields: { NAME: 'p', TURBO: true }, extraState: { params: [] }, inputs: { STACK: e(pilha(
    b('procedures_callnoreturn', { extraState: { name: 'p' } }),
    mudar('v', n(1)),
  )) } });
  const r = rodarPython(projeto({ variaveis: [vari('v')], blocos: ws(def, bandeira(b('procedures_callnoreturn', { extraState: { name: 'p' } }))) }), 5);
  assert.equal(r.erros.length, 1);
  assert.match(r.erros[0], /RecursionError/);
});

test('andar ou ir para o infinito (1 dividido por 0) para na borda, nos dois motores', async () => {
  const inf = (s) => op('op_div', { A: n(s), B: n(0) });
  const faz = (tipo, inputs) => b(tipo, { inputs });
  const p = projeto({ variaveis: [vari('log', [])], blocos: ws(bandeira(
    faz('mov_ir_xy', { X: n(0), Y: n(50) }),
    faz('mov_mover', { PASSOS: inf(1) }), guardar(e(b('mov_x'))), guardar(e(b('mov_y'))),
    faz('mov_def_x', { X: inf(-1) }), guardar(e(b('mov_x'))),
    faz('mov_mudar_y', { DY: inf(1) }), guardar(e(b('mov_y'))),
    faz('mov_deslizar_xy', { SEGS: n(0.2), X: inf(1), Y: inf(-1) }), guardar(e(b('mov_x'))), guardar(e(b('mov_y'))),
    b('apa_def_efeito', { fields: { EFEITO: 'cor' }, inputs: { V: inf(1) } }),
  )) });
  const { estado, erros } = await rodarJS(p, 20);
  assert.deepEqual(erros, []);
  // o ator de teste tem 40x40: na borda sobram 15 pontos dele à vista
  assert.deepEqual(estado.globais.log, [245, 50, -245, 185, 245, -185]);
  if (!semPython) await mesmoResultado(p, 20);
});

test('um emoji é uma letra só, no navegador e no Python', async () => {
  const p = projeto({ variaveis: [vari('l', []), vari('log', [])], blocos: ws(bandeira(
    guardar(op('op_tamanho', { TEXTO: t('a😀𠀀b') })),
    guardar(op('op_letra', { N: n(2), TEXTO: t('a😀𠀀b') })),
    guardar(op('op_letra', { N: n(3), TEXTO: t('a😀𠀀b') })),
    b('lis_adicionar', { fields: { LISTA: { id: 'l' } }, inputs: { ITEM: t('😀') } }),
    b('lis_adicionar', { fields: { LISTA: { id: 'l' } }, inputs: { ITEM: t('a') } }),
    guardar(e(b('lis_valor', { fields: { LISTA: { id: 'l' } } }))),
  )) });
  const { estado } = await rodarJS(p, 5);
  assert.deepEqual(estado.globais.log, [4, '😀', '𠀀', '😀a']);
  if (!semPython) await mesmoResultado(p, 5);
});

test('lista e texto que crescem sem parar têm limite, nos dois motores', async () => {
  const x = () => e(b('variables_get', { fields: { VAR: { id: 'x' } } }));
  const p = projeto({ variaveis: [vari('l', Array(199990).fill(1)), vari('x', 'ab'), vari('log', [])], blocos: ws(bandeira(
    repetir(25, b('var_def', { fields: { VAR: { id: 'x' } }, inputs: { VALOR: op('op_juntar', { A: x(), B: x() }) } })),
    guardar(op('op_tamanho', { TEXTO: x() })),
    repetir(50, b('lis_adicionar', { fields: { LISTA: { id: 'l' } }, inputs: { ITEM: n(1) } })),
  )) });
  const { estado } = await rodarJS(p, 40);
  assert.deepEqual(estado.globais.log, [100000]);
  assert.equal(estado.globais.l.length, 200000);
  if (!semPython) await mesmoResultado(p, 40);
});

test('mensagens que se chamam e clones em cadeia dão o mesmo ritmo nos dois motores', { skip: semPython }, async () => {
  const receber = (m, ...blocos) => pilha(b('ev_receber', { fields: { MSG: m } }), ...blocos);
  const envia = (m, esperar) => b(esperar ? 'ev_transmitir_esperar' : 'ev_transmitir', { inputs: { MSG: menu('mensagem', m) } });
  const k = () => e(b('variables_get', { fields: { VAR: { id: 'k' } } }));
  // trava em 10000 para o teste terminar mesmo se o ritmo estiver errado
  const volta = () => [b('mov_mover', { inputs: { PASSOS: n(1) } }), mudar('k', n(1)),
    b('ct_se', { inputs: { COND: op('op_maior', { A: k(), B: n(10000) }), DO: e(b('ct_parar', { fields: { OP: 'tudo' } })) } })];
  const clonar = () => b('ct_criar_clone', { inputs: { ALVO: menu('alvoClone', '_eu_') } });
  for (const scripts of [
    [bandeira(envia('a')), receber('a', ...volta(), envia('a'))],
    [bandeira(envia('a')), receber('a', ...volta(), envia('a', true))],
    [bandeira(envia('a')), receber('a', ...volta(), envia('b')), receber('b', envia('a'))],
    [bandeira(clonar()), pilha(b('ct_como_clone'), ...volta(), clonar(), b('ct_apagar_clone'))],
  ]) {
    const p = projeto({ variaveis: [vari('k', 0)], blocos: ws(...scripts) });
    p.mensagens = ['a', 'b'];
    await mesmoResultado(p, 10);
  }
});
