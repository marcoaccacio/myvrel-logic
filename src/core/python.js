// SPDX-License-Identifier: AGPL-3.0-only
// Blocos (serialização do Blockly) -> Python legível, para rodar com python/myvrel.py.
// Todo texto vindo do projeto passa por citarPy(); nomes viram identificadores limpos.
import { BLOCOS } from './blocks.js';
import { comoNumero, textoNumerico, topos, ehChapeu, marcarRecursivos } from './codegen.js';

// Funções do myvrel que o código gerado pode importar.
export const DO_MYVREL = ('num dividir potencia10 maior menor igual juntar letra tamanho contem resto aleatorio arredondar modulo piso teto ' +
  'raiz ln log exp seno cosseno tangente arco_seno arco_cosseno arco_tangente repeticoes resposta tecla_pressionada ' +
  'mouse_abaixado mouse_x mouse_y cronometro zerar_cronometro de variavel_de atual dias_desde_2000 juntar_lista item ' +
  'apagar_item inserir_item substituir_item posicao_na_lista lista_contem andamento definir_andamento mudar_andamento').split(' ');

const RESERVADAS = new Set([
  ...('False None True and as assert async await break class continue def del elif else except finally for from global if import in is ' +
    'lambda nonlocal not or pass raise return try while with yield match case type _').split(' '),
  // embutidos do Python que o programa gerado ou o motor podem usar
  ...('abs all any ascii bin bool bytes chr dict dir enumerate eval exec filter float format getattr globals hasattr hash help hex id ' +
    'input int isinstance iter len list locals map max min next object open ord pow print property range repr reversed round set ' +
    'setattr slice sorted str sum super tuple vars zip math').split(' '),
  'myvrel', 'ator', 'palco', 'globais', 'eu', ...DO_MYVREL,
]);

export function citarPy(s) {
  return JSON.stringify(String(s)).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

export function identificadorPy(nome, usados) {
  // o Python iguala letras "compatíveis" (NFKC): normaliza antes de comparar
  let base = String(nome).normalize('NFKC').trim().replace(/\s+/g, '_').replace(/[^\p{XID_Continue}]/gu, '_').slice(0, 60) || 'x';
  if (!/^[\p{XID_Start}_]/u.test(base) || base.startsWith('__')) base = 'x' + base;
  if (RESERVADAS.has(base)) base += '_';
  let id = base;
  for (let n = 2; usados.has(id); n++) id = base + (base.endsWith('_') ? '' : '_') + n;
  usados.add(id);
  return id;
}

/* ---------- expressões: [código, tipo, precedência] ---------- */
// ou 3, e 4, não 5, comparação 6, + - 11, * / 12, sinal 13, ** 14, átomo 20
const atomo = (code, tipo = 'any') => [code, tipo, 20];
const chamada = (nome, tipo, ...args) => (c) => atomo(`${c.usar(nome)}(${args.map((x) => (x[0] === '#' ? c.n(x.slice(1)) : c.a(x))).join(', ')})`, tipo);
const funcao = (nome, tipo = 'any') => (c) => atomo(`${c.usar(nome)}()`, tipo);
const propriedade = (dono, nome, tipo = 'num') => () => atomo(`${dono}.${nome}`, tipo);
const binario = (sinal, prec) => (c) => [`${c.n('A', prec)} ${sinal} ${c.n('B', prec + 1)}`, 'num', prec];
const comparar = (sinal, nome) => (c) => (c.numerico('A') && c.numerico('B')
  ? [`${c.n('A', 7)} ${sinal} ${c.n('B', 7)}`, 'bool', 6]
  : atomo(`${c.usar(nome)}(${c.a('A')}, ${c.a('B')})`, 'bool'));
const espera = (metodo, ...args) => (c) => `await eu.${metodo}(${args.map((x) => (x[0] === '#' ? c.n(x.slice(1)) : c.a(x))).join(', ')})`;
const faz = (metodo, ...args) => (c) => `eu.${metodo}(${args.map((x) => (x[0] === '#' ? c.n(x.slice(1)) : c.a(x))).join(', ')})`;
const fazOpcao = (metodo, campo, ...args) => (c) => `eu.${metodo}(${[c.q(c.f(campo)), ...args.map((x) => c.n(x))].join(', ')})`;
const MATEMATICA = {
  abs: 'modulo', piso: 'piso', teto: 'teto', raiz: 'raiz', sen: 'seno', cos: 'cosseno', tan: 'tangente',
  asen: 'arco_seno', acos: 'arco_cosseno', atan: 'arco_tangente', ln: 'ln', log: 'log', exp: 'exp', exp10: 'potencia10',
};

const variavelOuLista = (metodo) => (c) => `eu.${metodo}(${c.nomeVar('VAR')})`;
const lista = (metodo) => (c) => `eu.${metodo}(${c.nomeVar('LISTA')})`;

// Um emissor por bloco da tabela (o teste confere que não falta nenhum).
export const PYTHON = {
  mov_mover: faz('mover', '#PASSOS'),
  mov_girar_dir: faz('girar', '#GRAUS'),
  mov_girar_esq: (c) => `eu.girar(${c.neg('GRAUS')})`,
  mov_ir_para: faz('ir_para_alvo', 'ALVO'),
  mov_ir_xy: faz('ir_para', '#X', '#Y'),
  mov_deslizar_para: espera('deslizar_para', '#SEGS', 'ALVO'),
  mov_deslizar_xy: espera('deslizar', '#SEGS', '#X', '#Y'),
  mov_apontar: faz('apontar', '#DIR'),
  mov_apontar_para: faz('apontar_para', 'ALVO'),
  mov_mudar_x: faz('mudar_x', '#DX'),
  mov_def_x: faz('definir_x', '#X'),
  mov_mudar_y: faz('mudar_y', '#DY'),
  mov_def_y: faz('definir_y', '#Y'),
  mov_quicar: faz('quicar_na_borda'),
  mov_rotacao: fazOpcao('estilo_rotacao', 'ESTILO'),
  mov_x: propriedade('eu', 'x'),
  mov_y: propriedade('eu', 'y'),
  mov_dir: propriedade('eu', 'direcao'),

  apa_dizer_por: espera('dizer_por', 'TEXTO', '#SEGS'),
  apa_dizer: faz('dizer', 'TEXTO'),
  apa_pensar_por: espera('pensar_por', 'TEXTO', '#SEGS'),
  apa_pensar: faz('pensar', 'TEXTO'),
  apa_mudar_fantasia: faz('mudar_fantasia', 'FANTASIA'),
  apa_prox_fantasia: faz('proxima_fantasia'),
  apa_mudar_cenario: (c) => `palco.mudar_fantasia(${c.a('CENARIO')})`,
  apa_mudar_cenario_esperar: (c) => `await palco.mudar_cenario_e_esperar(${c.a('CENARIO')})`,
  apa_prox_cenario: () => 'palco.proxima_fantasia()',
  apa_mudar_tamanho: faz('mudar_tamanho', '#D'),
  apa_def_tamanho: faz('definir_tamanho', '#P'),
  apa_mudar_efeito: fazOpcao('mudar_efeito', 'EFEITO', 'V'),
  apa_def_efeito: fazOpcao('definir_efeito', 'EFEITO', 'V'),
  apa_limpar_efeitos: faz('limpar_efeitos'),
  apa_mostrar: faz('aparecer'),
  apa_esconder: faz('esconder'),
  apa_camada: (c) => `eu.ir_para_camada(${c.q(c.f('CAMADA'))})`,
  apa_camadas: (c) => `eu.mudar_camada(${c.f('DIRECAO') === 'tras' ? c.neg('N') : c.n('N')})`,
  apa_num_fantasia: (c) => atomo(c.f('QUAL') === 'nome' ? 'eu.nome_fantasia' : 'eu.numero_fantasia', c.f('QUAL') === 'nome' ? 'txt' : 'num'),
  apa_num_cenario: (c) => atomo(c.f('QUAL') === 'nome' ? 'palco.nome_fantasia' : 'palco.numero_fantasia', c.f('QUAL') === 'nome' ? 'txt' : 'num'),
  apa_tamanho: propriedade('eu', 'tamanho'),

  som_tocar_ate: espera('tocar_som_ate_o_fim', 'SOM'),
  som_tocar: faz('tocar_som', 'SOM'),
  som_parar: faz('parar_sons'),
  som_mudar_efeito: fazOpcao('mudar_efeito_som', 'EFEITO', 'V'),
  som_def_efeito: fazOpcao('definir_efeito_som', 'EFEITO', 'V'),
  som_limpar_efeitos: faz('limpar_efeitos_som'),
  som_mudar_volume: faz('mudar_volume', '#V'),
  som_def_volume: faz('definir_volume', '#V'),
  som_volume: propriedade('eu', 'volume'),

  mus_tambor: espera('tocar_tambor', 'TAMBOR', '#BATIDAS'),
  mus_pausa: espera('pausar', '#BATIDAS'),
  mus_nota: espera('tocar_nota', '#NOTA', '#BATIDAS'),
  mus_instrumento: faz('definir_instrumento', 'INSTRUMENTO'),
  mus_def_andamento: (c) => `${c.usar('definir_andamento')}(${c.n('BPM')})`,
  mus_mudar_andamento: (c) => `${c.usar('mudar_andamento')}(${c.n('BPM')})`,
  mus_andamento: funcao('andamento', 'num'),

  // chapéus: [método do decorador, argumento]
  ev_bandeira: () => ['ao_clicar_bandeira'],
  ev_tecla: (c) => ['ao_pressionar_tecla', c.q(c.f('TECLA'))],
  ev_clique: () => ['ao_clicar'],
  ev_cenario: (c) => ['ao_mudar_cenario', c.q(c.f('CENARIO'))],
  ev_cronometro: (c) => ['ao_passar_cronometro', String(c.numero(c.f('N')))],
  ev_receber: (c) => ['ao_receber', c.q(c.f('MSG'))],
  ct_como_clone: () => ['ao_comecar_como_clone'],

  ev_transmitir: faz('transmitir', 'MSG'),
  ev_transmitir_esperar: espera('transmitir_e_esperar', 'MSG'),

  ct_esperar: espera('esperar', '#SEGS'),
  ct_repetir: (c) => {
    const vezes = c.n('N');
    const quantas = /^\d+$/.test(vezes) ? `range(${vezes})` : `${c.usar('repeticoes')}(${vezes})`;
    return `for _ in ${quantas}:\n${c.s('DO', 'await eu.quadro()')}`;
  },
  ct_sempre: (c) => `while True:\n${c.s('DO', 'await eu.quadro()')}`,
  ct_se: (c) => `if ${c.b('COND')}:\n${c.s('DO')}`,
  ct_se_senao: (c) => `if ${c.b('COND')}:\n${c.s('DO')}\nelse:\n${c.s('SENAO')}`,
  ct_esperar_ate: (c) => `await eu.esperar_ate(lambda: ${c.b('COND')})`,
  ct_repetir_ate: (c) => `while not ${c.b('COND', 5)}:\n${c.s('DO', 'await eu.quadro()')}`,
  ct_parar: (c) => (c.f('OP') === 'tudo' ? 'eu.parar_tudo()' : c.f('OP') === 'outros' ? 'eu.parar_outros()' : 'return'),
  ct_criar_clone: faz('clonar', 'ALVO'),
  ct_apagar_clone: faz('apagar_clone'),

  se_tocando: (c) => atomo(`eu.tocando(${c.a('ALVO')})`, 'bool'),
  se_tocando_cor: (c) => atomo(`eu.tocando_cor(${c.q(c.f('COR'))})`, 'bool'),
  se_cor_tocando_cor: (c) => atomo(`eu.cor_tocando_cor(${c.q(c.f('C1'))}, ${c.q(c.f('C2'))})`, 'bool'),
  se_distancia: (c) => atomo(`eu.distancia_ate(${c.a('ALVO')})`, 'num'),
  se_perguntar: espera('perguntar', 'TEXTO'),
  se_resposta: funcao('resposta'),
  se_tecla: chamada('tecla_pressionada', 'bool', 'TECLA'),
  se_mouse_abaixado: funcao('mouse_abaixado', 'bool'),
  se_mouse_x: funcao('mouse_x', 'num'),
  se_mouse_y: funcao('mouse_y', 'num'),
  se_arrasto: (c) => `eu.arrastar(${c.f('MODO') === 'arrastavel' ? 'True' : 'False'})`,
  se_cronometro: funcao('cronometro', 'num'),
  se_zerar: (c) => `${c.usar('zerar_cronometro')}()`,
  se_de: (c) => {
    const prop = c.f('PROP');
    const [nomeDaFuncao, nome] = prop.startsWith('var:') ? ['variavel_de', prop.slice(4)] : ['de', prop];
    return atomo(`${c.usar(nomeDaFuncao)}(${c.q(nome)}, ${c.q(c.f('OBJ'))})`);
  },
  se_atual: (c) => atomo(`${c.usar('atual')}(${c.q(c.f('UNIDADE'))})`, 'num'),
  se_dias: funcao('dias_desde_2000', 'num'),

  op_soma: binario('+', 11),
  op_sub: binario('-', 11),
  op_mult: binario('*', 12),
  // dividir por zero não pode parar o programa
  op_div: (c) => {
    const divisor = c.n('B', 13);
    return Number(divisor) ? [`${c.n('A', 12)} / ${divisor}`, 'num', 12] : atomo(`${c.usar('dividir')}(${c.n('A')}, ${c.n('B')})`, 'num');
  },
  op_aleatorio: chamada('aleatorio', 'num', 'A', 'B'),
  op_maior: comparar('>', 'maior'),
  op_menor: comparar('<', 'menor'),
  op_igual: comparar('==', 'igual'),
  op_e: (c) => [`${c.b('A', 4)} and ${c.b('B', 5)}`, 'bool', 4],
  op_ou: (c) => [`${c.b('A', 3)} or ${c.b('B', 4)}`, 'bool', 3],
  op_nao: (c) => [`not ${c.b('A', 5)}`, 'bool', 5],
  op_juntar: chamada('juntar', 'txt', 'A', 'B'),
  op_letra: chamada('letra', 'txt', '#N', 'TEXTO'),
  op_tamanho: chamada('tamanho', 'num', 'TEXTO'),
  op_contem: chamada('contem', 'bool', 'A', 'B'),
  op_resto: chamada('resto', 'num', '#A', '#B'),
  op_arredondar: chamada('arredondar', 'num', '#N'),
  op_math: (c) => {
    const op = c.f('OP');
    return atomo(`${c.usar(Object.hasOwn(MATEMATICA, op) ? MATEMATICA[op] : 'seno')}(${c.n('N')})`, 'num');
  },

  var_valor: (c) => atomo(c.ref('VAR')),
  var_def: (c) => `${c.ref('VAR', true)} = ${c.a('VALOR')}`,
  var_mudar: (c) => `${c.ref('VAR', true)} = ${c.usar('num')}(${c.ref('VAR')}) + ${c.n('VALOR', 12)}`,
  var_mostrar: variavelOuLista('mostrar_variavel'),
  var_esconder: variavelOuLista('esconder_variavel'),
  lis_valor: (c) => atomo(`${c.usar('juntar_lista')}(${c.ref('LISTA')})`, 'txt'),
  lis_adicionar: (c) => `${c.ref('LISTA')}.append(${c.a('ITEM')})`,
  lis_apagar: (c) => `${c.usar('apagar_item')}(${c.ref('LISTA')}, ${c.a('INDICE')})`,
  lis_limpar: (c) => `${c.ref('LISTA')}.clear()`,
  lis_inserir: (c) => `${c.usar('inserir_item')}(${c.ref('LISTA')}, ${c.a('INDICE')}, ${c.a('ITEM')})`,
  lis_substituir: (c) => `${c.usar('substituir_item')}(${c.ref('LISTA')}, ${c.a('INDICE')}, ${c.a('ITEM')})`,
  lis_item: (c) => atomo(`${c.usar('item')}(${c.ref('LISTA')}, ${c.a('INDICE')})`),
  lis_posicao: (c) => atomo(`${c.usar('posicao_na_lista')}(${c.ref('LISTA')}, ${c.a('ITEM')})`, 'num'),
  lis_tamanho: (c) => atomo(`len(${c.ref('LISTA')})`, 'num'),
  lis_contem: (c) => atomo(`${c.usar('lista_contem')}(${c.ref('LISTA')}, ${c.a('ITEM')})`, 'bool'),
  lis_mostrar: lista('mostrar_variavel'),
  lis_esconder: lista('esconder_variavel'),

  can_apagar: faz('apagar_caneta'),
  can_carimbar: faz('carimbar'),
  can_abaixar: faz('abaixar_caneta'),
  can_levantar: faz('levantar_caneta'),
  can_cor: (c) => `eu.cor_da_caneta(${c.q(c.f('COR'))})`,
  can_mudar: fazOpcao('mudar_caneta', 'PROP', 'V'),
  can_def: fazOpcao('definir_caneta', 'PROP', 'V'),
  can_mudar_tamanho: faz('mudar_tamanho_caneta', '#T'),
  can_def_tamanho: faz('definir_tamanho_caneta', '#T'),
};

/* ---------- leitura dos blocos ---------- */
const indentar = (texto) => texto.split('\n').map((l) => (l ? '    ' + l : l)).join('\n');
const ativo = (b) => !b.disabledReasons?.length;
const variavel = (ctx, bloco, campo) => ctx.vars.get(bloco.fields?.[campo]?.id);

function acesso(ctx, bloco, def) {
  const entrada = (nome) => bloco.inputs?.[nome]?.block || bloco.inputs?.[nome]?.shadow;
  const cauda = ctx.cauda; // guardado: ler um corpo muda ctx.cauda antes do próximo
  const c = {
    q: citarPy,
    numero: comoNumero,
    f: (nome) => {
      const v = bloco.fields?.[nome];
      return v === undefined || v === null ? String(def.args[nome]?.v ?? '') : v;
    },
    usar: (nome) => (ctx.imports.add(nome), nome),
    expr(nome) {
      const filho = entrada(nome);
      if (filho) return expressao(ctx, filho);
      const padrao = def.args[nome];
      if (padrao?.t === 'bool') return ['False', 'bool', 20];
      return literal(padrao?.v ?? '');
    },
    a: (nome) => c.expr(nome)[0],
    numerico: (nome) => c.expr(nome)[1] === 'num',
    n(nome, prec = 0) {
      const [code, tipo, p] = c.expr(nome);
      if (tipo === 'num') return p < prec ? `(${code})` : code;
      return `${c.usar('num')}(${code})`;
    },
    neg(nome) {
      const code = c.n(nome, 14);
      return code.startsWith('-') ? code.slice(1) : '-' + code;
    },
    b(nome, prec = 0) {
      const [code, , p] = c.expr(nome);
      return p < prec ? `(${code})` : code;
    },
    // corpo de um laço ou "se", já indentado
    s(nome, fim = '') {
      const corpo = [comandos(ctx, entrada(nome), cauda), fim].filter(Boolean).join('\n');
      return indentar(corpo || 'pass');
    },
    ref(nome, escrita = false) {
      const v = variavel(ctx, bloco, nome);
      if (v) return `${v.objeto}[${citarPy(v.nome)}]`;
      if (bloco.fields?.LISTA) return '[]';
      return escrita ? 'globais[""]' : '""';
    },
    nomeVar: (nome) => citarPy(variavel(ctx, bloco, nome)?.nome ?? ''),
  };
  return c;
}

function literal(v) {
  if (typeof v === 'number') return [String(comoNumero(v)), 'num', v < 0 ? 13 : 20];
  if (textoNumerico(v)) return [v, 'num', v[0] === '-' ? 13 : 20];
  return [citarPy(v), 'txt', 20];
}

function emissor(bloco) {
  if (!Object.hasOwn(PYTHON, bloco.type)) throw new Error('Bloco desconhecido: ' + bloco.type);
  return PYTHON[bloco.type];
}

function expressao(ctx, bloco) {
  if (bloco.type === 'numero') return literal(comoNumero(bloco.fields?.NUM));
  if (bloco.type === 'texto') return literal(String(bloco.fields?.TEXT ?? ''));
  if (bloco.type.startsWith('menu_')) return [citarPy(bloco.fields?.OP ?? ''), 'txt', 20];
  if (bloco.type === 'variables_get') {
    const id = bloco.fields?.VAR?.id;
    if (ctx.params.has(id)) return [ctx.params.get(id), 'any', 20];
    const v = ctx.vars.get(id);
    return [v ? `${v.objeto}[${citarPy(v.nome)}]` : '""', 'any', 20];
  }
  const def = BLOCOS.get(bloco.type);
  if (!['num', 'txt', 'bool'].includes(def?.forma)) throw new Error('Bloco desconhecido como valor: ' + bloco.type);
  return emissor(bloco)(acesso(ctx, bloco, def));
}

// `cauda` é o bloco próprio cuja última ação é chamar a si mesmo: vira "continue".
function comando(ctx, bloco, cauda) {
  if (bloco.type === 'procedures_callnoreturn') {
    const proc = ctx.procs.get(bloco.extraState?.name);
    if (!proc) return '';
    const args = proc.params.map((_, i) => {
      const filho = bloco.inputs?.['ARG' + i];
      const b = filho?.block || filho?.shadow;
      return b ? expressao(ctx, b)[0] : '""';
    });
    if (proc === cauda) {
      const novos = args.length ? `${proc.params.map((x) => x.ident).join(', ')} = ${args.join(', ')}\n` : '';
      return novos + 'continue';
    }
    return `await ${proc.id}(${['eu', ...args].join(', ')})`;
  }
  const def = BLOCOS.get(bloco.type);
  if (def?.forma !== 'cmd') throw new Error('Bloco desconhecido como comando: ' + bloco.type);
  ctx.cauda = bloco.type === 'ct_se' || bloco.type === 'ct_se_senao' ? cauda : null;
  return emissor(bloco)(acesso(ctx, bloco, def));
}

function comandos(ctx, bloco, cauda = null) {
  const corrente = [];
  for (let b = bloco; b; b = b.next?.block) if (ativo(b)) corrente.push(b);
  return corrente.map((b, i) => comando(ctx, b, i === corrente.length - 1 ? cauda : null)).filter(Boolean).join('\n');
}

// A última ação (direta ou dentro de um "se") é uma chamada a si mesmo?
function temCauda(ctx, proc, bloco) {
  let ultimo = null;
  for (let b = bloco; b; b = b.next?.block) if (ativo(b)) ultimo = b;
  if (!ultimo) return false;
  if (ultimo.type === 'procedures_callnoreturn') return ctx.procs.get(ultimo.extraState?.name) === proc;
  if (ultimo.type !== 'ct_se' && ultimo.type !== 'ct_se_senao') return false;
  return ['DO', 'SENAO'].some((nome) => temCauda(ctx, proc, ultimo.inputs?.[nome]?.block));
}

function procedimento(ctx, p) {
  ctx.params = new Map(p.params.map((x) => [x.id, x.ident]));
  const inicio = p.bloco.inputs?.STACK?.block;
  const laco = temCauda(ctx, p, inicio);
  let corpo = [p.recursivo ? 'await eu.quadro()' : '', comandos(ctx, inicio, laco ? p : null), laco ? 'return' : ''].filter(Boolean).join('\n') || 'pass';
  ctx.params = new Map();
  if (laco) corpo = `while True:\n${indentar(corpo)}`;
  const turbo = p.bloco.fields?.TURBO;
  if (turbo === true || turbo === 'TRUE') corpo = `with eu.sem_atualizar():\n${indentar(corpo)}`;
  return `async def ${p.id}(${['eu', ...p.params.map((x) => x.ident)].join(', ')}):\n${indentar(corpo)}`;
}

const EVENTOS = { ev_bandeira: 'bandeira', ev_tecla: 'tecla', ev_clique: 'clique', ev_cenario: 'cenario', ev_cronometro: 'cronometro', ev_receber: 'mensagem', ct_como_clone: 'clone' };

const comentario = (s) => String(s).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ');

export function gerarPython(projeto) {
  const imports = new Set();
  const usados = new Set();
  const alvos = [[projeto.palco, true], ...projeto.atores.map((a) => [a, false])];
  const preparados = alvos.map(([alvo, ehPalco]) => {
    const ident = ehPalco ? 'palco' : identificadorPy(alvo.nome, usados);
    const vars = new Map();
    for (const v of projeto.variaveis) vars.set(v.id, { nome: v.nome, objeto: 'globais' });
    for (const v of alvo.variaveis) vars.set(v.id, { nome: v.nome, objeto: 'eu.vars' });
    return { alvo, ehPalco, ident, ctx: { vars, imports, procs: new Map(), params: new Map(), cauda: null } };
  });
  // os nomes dos blocos próprios são do arquivo todo: não podem se repetir
  for (const { alvo, ctx } of preparados) {
    for (const d of topos(alvo).filter((b) => b.type === 'procedures_defnoreturn')) {
      const nome = String(d.fields?.NAME ?? '');
      ctx.procs.set(nome, { nome, bloco: d, id: identificadorPy(nome, usados), params: [] });
    }
    marcarRecursivos(ctx.procs);
  }
  const doArquivo = new Set(usados);
  for (const { ctx } of preparados) {
    for (const p of ctx.procs.values()) {
      const locais = new Set(doArquivo);
      p.params = (p.bloco.extraState?.params || []).map((x) => ({ id: x.id, ident: identificadorPy(x.name, locais) }));
    }
  }

  const partes = [];
  for (const { alvo, ehPalco, ident, ctx } of preparados) {
    const funcoes = [...ctx.procs.values()].map((p) => procedimento(ctx, p));
    for (const chapeu of topos(alvo).filter((b) => ehChapeu(b) && ativo(b))) {
      const [metodo, arg] = emissor(chapeu)(acesso(ctx, chapeu, BLOCOS.get(chapeu.type)));
      const nome = identificadorPy(`${ident}_${EVENTOS[chapeu.type]}`, usados);
      const corpo = comandos(ctx, chapeu.next?.block) || 'pass';
      funcoes.push(`@${ident}.${metodo}${arg === undefined ? '' : `(${arg})`}\nasync def ${nome}(eu):\n${indentar(corpo)}`);
    }
    if (!funcoes.length) continue;
    const titulo = ehPalco ? '# Palco' : `# ${comentario(alvo.nome)}\n${ident} = ator(${citarPy(alvo.nome)})`;
    partes.push([titulo, ...funcoes].join('\n\n\n'));
  }
  const nomes = ['ator', 'palco', 'globais', ...[...imports].sort()];
  const cabecalho = `# Gerado pelo Myvrel Logic\n# Para rodar: pip install pygame-ce  e depois  python projeto.py\nimport myvrel\nfrom myvrel import ${nomes.join(', ')}`;
  return [cabecalho, ...partes, 'myvrel.rodar()'].join('\n\n\n') + '\n';
}
