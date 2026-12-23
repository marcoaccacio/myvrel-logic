import test from 'node:test';
import assert from 'node:assert/strict';
import { gerarPrograma, identificador } from '../src/core/codegen.js';
import { b, n, t, e, pilha, ws, projeto, menu } from './apoio.js';

const corpo = (p) => gerarPrograma(p);
const bandeira = (...blocos) => projeto({ blocos: ws(pilha(b('ev_bandeira'), ...blocos)), variaveis: [{ id: 'v1', nome: 'pontos', tipo: 'var', valor: 0 }] });

test('gera código legível para repetir e mover', () => {
  const js = corpo(bandeira(b('ct_repetir', { inputs: { N: n(10), DO: e(b('mov_mover', { inputs: { PASSOS: n(10) } })) } })));
  assert.match(js, /const robo = ator\("Robô"\)|const Robô = ator\("Robô"\)/);
  assert.match(js, /aoClicarBandeira\(async \(eu\) => \{\n\s+for \(let i = 0; i < 10; i\+\+\) \{\n\s+eu\.mover\(10\);\n\s+await eu\.quadro\(\);/);
});

test('blocos soltos, sem evento, não geram código', () => {
  const js = corpo(projeto({ blocos: ws(b('mov_mover', { inputs: { PASSOS: n(10) } })) }));
  assert.doesNotMatch(js, /mover/);
});

test('texto do usuário não escapa do <script> nem vira código', () => {
  const js = corpo(bandeira(b('apa_dizer', { inputs: { TEXTO: t('</script><script>alert(1)</script><!-- "); x=1; //\u2028') } })));
  assert.doesNotMatch(js, /<\/script|<!--/i);
  assert.doesNotMatch(js, /\u2028/);
  assert.match(js, /eu\.dizer\("<\\\/script>/);
});

test('nome de ator malicioso não injeta código', () => {
  const nome = 'x");alert(1);//\n</script>';
  const js = corpo(projeto({ nome, blocos: ws(b('ev_bandeira')) }));
  assert.doesNotMatch(js, /<\/script/i);
  assert.doesNotThrow(() => new Function('Myvrel', js));
  assert.match(js, /ator\("x\\"\);alert\(1\);\/\/\\n<\\\/script>"\)/);
});

test('entrada numérica com variável recebe num(), literal não', () => {
  const v = b('var_valor', { fields: { VAR: { id: 'v1' } } });
  const js = corpo(bandeira(b('mov_mover', { inputs: { PASSOS: e(v) } })));
  assert.match(js, /eu\.mover\(num\(globais\.pontos\)\)/);
});

test('parênteses só quando a precedência pede', () => {
  const soma = b('op_soma', { inputs: { A: n(1), B: n(2) } });
  const mult = b('op_mult', { inputs: { A: e(soma), B: n(3) } });
  const sub = b('op_sub', { inputs: { A: n(10), B: e(b('op_sub', { inputs: { A: n(5), B: n(1) } })) } });
  const js = corpo(bandeira(b('mov_mover', { inputs: { PASSOS: e(mult) } }), b('mov_mover', { inputs: { PASSOS: e(sub) } })));
  assert.match(js, /eu\.mover\(\(1 \+ 2\) \* 3\)/);
  assert.match(js, /eu\.mover\(10 - \(5 - 1\)\)/);
});

test('comparação usa operador puro entre números e auxiliar nos outros casos', () => {
  const puro = b('op_maior', { inputs: { A: n(2), B: t('1') } });
  const aux = b('op_igual', { inputs: { A: e(b('var_valor', { fields: { VAR: { id: 'v1' } } })), B: t('abc') } });
  const js = corpo(bandeira(b('ct_se', { inputs: { COND: e(puro) } }), b('ct_se', { inputs: { COND: e(aux) } }), b('ct_se', {})));
  assert.match(js, /if \(2 > 1\)/);
  assert.match(js, /if \(igual\(globais\.pontos, "abc"\)\)/);
  assert.match(js, /if \(false\)/);
});

test('variáveis globais e do ator', () => {
  const p = projeto({
    variaveis: [{ id: 'g', nome: 'meus pontos', tipo: 'var', valor: 0 }],
    locais: [{ id: 'l', nome: 'vida', tipo: 'var', valor: 3 }],
    blocos: ws(pilha(b('ev_bandeira'),
      b('var_def', { fields: { VAR: { id: 'g' } }, inputs: { VALOR: t('0') } }),
      b('var_mudar', { fields: { VAR: { id: 'l' } }, inputs: { VALOR: n(-1) } }))),
  });
  const js = corpo(p);
  assert.match(js, /globais\["meus pontos"\] = 0;/);
  assert.match(js, /eu\.vars\.vida = num\(eu\.vars\.vida\) \+ -1;/);
});

test('blocos próprios viram funções; recursão cede um quadro', () => {
  const def = b('procedures_defnoreturn', { fields: { NAME: 'pular alto' }, extraState: { params: [{ name: 'altura', id: 'p' }] } });
  def.inputs = { STACK: e(pilha(
    b('mov_mudar_y', { inputs: { DY: e(b('variables_get', { fields: { VAR: { id: 'p' } } })) } }),
    b('procedures_callnoreturn', { extraState: { name: 'pular alto', params: ['altura'] }, inputs: { ARG0: n(1) } }),
  )) };
  const js = corpo(projeto({ blocos: ws(def, pilha(b('ev_bandeira'), b('procedures_callnoreturn', { extraState: { name: 'pular alto', params: ['altura'] }, inputs: { ARG0: n(50) } }))) }));
  // chamar a si mesmo no fim vira laço, sem "return" inalcançável
  assert.match(js, /const pular_alto = recursivo\(async \(eu, altura\) => \{\n\s+while \(true\) \{\n\s+await eu\.quadro\(\);\n\s+eu\.mudarY\(num\(altura\)\);\n\s+altura = 1;\n\s+continue;\n\s+\}/);
  assert.match(js, /await pular_alto\(eu, 50\);/);
});

test('parar este script vira return', () => {
  const js = corpo(bandeira(b('ct_parar', { fields: { OP: 'este' } })));
  assert.match(js, /return;/);
});

test('ator com nome de função do motor não esconde a função', () => {
  const p = projeto({ nome: 'num', blocos: ws(pilha(b('ev_bandeira'), b('mov_mover', { inputs: { PASSOS: e(b('var_valor', { fields: { VAR: { id: 'x' } } })) } }))), variaveis: [{ id: 'x', nome: 'x', tipo: 'var', valor: 1 }] });
  assert.doesNotMatch(corpo(p), /const num = ator/);
});

test('bloco desconhecido é recusado', () => {
  assert.throws(() => corpo(projeto({ blocos: ws(pilha(b('ev_bandeira'), b('eval'))) })), /desconhecido/);
  assert.throws(() => corpo(projeto({ blocos: ws(pilha(b('ev_bandeira'), b('__proto__'))) })), /desconhecido/);
});

test('menu pode receber um repórter no lugar', () => {
  const js = corpo(bandeira(b('apa_mudar_fantasia', { inputs: { FANTASIA: menu('fantasia', 'a') } }), b('apa_mudar_fantasia', { inputs: { FANTASIA: e(b('op_soma', { inputs: { A: n(1), B: n(1) } })) } })));
  assert.match(js, /eu\.mudarFantasia\("a"\)/);
  assert.match(js, /eu\.mudarFantasia\(1 \+ 1\)/);
});

test('identificadores aceitam acentos e evitam palavras reservadas', () => {
  const usados = new Set();
  assert.equal(identificador('Pontuação máxima', usados), 'Pontuação_máxima');
  assert.equal(identificador('2 patos', usados), '_2_patos');
  assert.equal(identificador('for', usados), 'for_');
  assert.equal(identificador('for', usados), 'for_2');
});

test('campo com nome do protótipo de Object não gera código quebrado', () => {
  for (const nome of ['constructor', 'toString', '__proto__']) {
    const conta = e(b('op_math', { fields: { OP: nome }, inputs: { N: n(1) } }));
    const p = projeto({ blocos: ws(pilha(b('ev_bandeira'), b('apa_dizer', { inputs: { TEXTO: conta } }), b('ct_parar', { fields: { OP: nome } }))) });
    const codigo = gerarPrograma(p);
    assert.doesNotMatch(codigo, /native code|\[object/);
    new Function('Myvrel', codigo);
  }
});

test('nome comprido com letras de 4 bytes não é cortado no meio', () => {
  for (const sobra of ['', 'a']) {
    const id = identificador(sobra + '𠀀'.repeat(50), new Set());
    assert.ok(id.isWellFormed(), 'sobrou meia letra');
    new Function(`var ${id};`);
  }
});
