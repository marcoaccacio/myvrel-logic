// SPDX-License-Identifier: AGPL-3.0-only
// Blocos (serialização do Blockly) -> JavaScript legível.
// Todo texto vindo do projeto passa por citar(); nomes viram identificadores limpos.
import { BLOCOS } from './blocks.js';

const RESERVADAS = new Set(('break case catch class const continue debugger default delete do else enum export extends false ' +
  'finally for function if import in instanceof new null return super switch this throw true try typeof var void while with ' +
  'yield let static implements interface package private protected public await async arguments eval undefined NaN Infinity ' +
  'Math String Number Array Object Boolean Date JSON Promise ' +
  // nomes usados pelo código gerado
  'Myvrel eu ator palco globais num maior menor igual juntar letra tamanho contem resto aleatorio seno cosseno tangente ' +
  'arcoSeno arcoCosseno arcoTangente recursivo resposta teclaPressionada mouseAbaixado mouseX mouseY cronometro zerarCronometro de variavelDe atual ' +
  'diasDesde2000 juntarLista apagarItem inserirItem substituirItem item posicaoNaLista listaContem andamento definirAndamento mudarAndamento').split(' '));
// i, j, k, i3, iMax...: variáveis dos laços gerados
const DE_LACO = /^[ijk]\d*(Max)?$/;

export function citar(s) {
  return JSON.stringify(String(s))
    .replace(/<(?=[/!]|script)/gi, '<\\')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

const ehIdentificador = (s) => /^[\p{ID_Start}_$][\p{ID_Continue}$]*$/u.test(s);

// por caractere, não por unidade UTF-16: slice() partiria letras de 4 bytes
export const primeiros = (s, n) => Array.from(s).slice(0, n).join('');

export function identificador(nome, usados) {
  let base = primeiros(String(nome).trim().replace(/\s+/g, '_').replace(/[^\p{ID_Continue}]/gu, '_'), 60) || 'x';
  if (!/^[\p{ID_Start}_]/u.test(base)) base = '_' + base;
  if (RESERVADAS.has(base) || DE_LACO.test(base)) base += '_';
  let id = base;
  for (let n = 2; usados.has(id); n++) id = base + (base.endsWith('_') ? '' : '_') + n;
  usados.add(id);
  return id;
}

const membro = (objeto, nome) => (ehIdentificador(nome) && nome !== '__proto__' ? `${objeto}.${nome}` : `${objeto}[${citar(nome)}]`);
const indentar = (texto) => texto.split('\n').map((l) => (l ? '  ' + l : l)).join('\n');
export const comoNumero = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const textoNumerico = (s) => typeof s === 'string' && s !== '' && String(Number(s)) === s && Number.isFinite(Number(s));

class Contexto {
  constructor(projeto, ator) {
    this.usados = new Set();
    this.vars = new Map();
    for (const v of projeto.variaveis) this.vars.set(v.id, { nome: v.nome, objeto: 'globais' });
    for (const v of ator?.variaveis || []) this.vars.set(v.id, { nome: v.nome, objeto: 'eu.vars' });
    this.procs = new Map(); // nome do bloco -> { id, params }
    this.params = new Map(); // id do parâmetro -> identificador
    this.profundidade = 0;
    this.imports = new Set();
  }
}

// Acesso aos campos e entradas de um bloco, usado pelas funções js() da tabela.
function acesso(ctx, bloco, def) {
  const entrada = (nome) => bloco.inputs?.[nome]?.block || bloco.inputs?.[nome]?.shadow;
  const cauda = ctx.cauda; // guardado: ler um corpo muda ctx.cauda antes do próximo
  const c = {
    q: citar,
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
      if (padrao?.t === 'bool') return ['false', 'bool', 20];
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
      const code = c.n(nome, 15);
      return code.startsWith('-') ? code.slice(1) : '-' + code;
    },
    b(nome, prec = 0) {
      const [code, , p] = c.expr(nome);
      return p < prec ? `(${code})` : code;
    },
    s(nome, sobe = 0, fim = '') {
      ctx.profundidade += sobe;
      const corpo = indentar(comandos(ctx, entrada(nome), cauda));
      ctx.profundidade -= sobe;
      return [corpo, fim].filter(Boolean).join('\n');
    },
    laco: () => ['i', 'j', 'k'][ctx.profundidade] || 'i' + ctx.profundidade,
    ref(nome, escrita = false) {
      const v = variavel(ctx, bloco, nome);
      if (v) return membro(v.objeto, v.nome);
      return escrita ? membro('globais', '') : '""';
    },
    nomeVar: (nome) => citar(variavel(ctx, bloco, nome)?.nome ?? ''),
  };
  return c;
}

const variavel = (ctx, bloco, campo) => ctx.vars.get(bloco.fields?.[campo]?.id);

function literal(v) {
  if (typeof v === 'number') return [String(comoNumero(v)), 'num', v < 0 ? 15 : 20];
  if (textoNumerico(v)) return [v, 'num', v[0] === '-' ? 15 : 20];
  return [citar(v), 'txt', 20];
}

function definicao(bloco) {
  const def = BLOCOS.get(bloco.type);
  if (!def) throw new Error('Bloco desconhecido: ' + bloco.type);
  return def;
}

function expressao(ctx, bloco) {
  if (bloco.type === 'numero') return literal(comoNumero(bloco.fields?.NUM));
  if (bloco.type === 'texto') return literal(String(bloco.fields?.TEXT ?? ''));
  if (bloco.type.startsWith('menu_')) return [citar(bloco.fields?.OP ?? ''), 'txt', 20];
  if (bloco.type === 'variables_get') {
    const id = bloco.fields?.VAR?.id;
    if (ctx.params.has(id)) return [ctx.params.get(id), 'any', 20];
    const v = ctx.vars.get(id);
    return [v ? membro(v.objeto, v.nome) : '""', 'any', 20];
  }
  const def = definicao(bloco);
  if (!['num', 'txt', 'bool'].includes(def.forma)) throw new Error('Bloco desconhecido como valor: ' + bloco.type);
  return def.js(acesso(ctx, bloco, def));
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
      const nomes = proc.params.map((x) => x.ident);
      const novos = args.length > 1 ? `[${nomes.join(', ')}] = [${args.join(', ')}];\n` : args.length ? `${nomes[0]} = ${args[0]};\n` : '';
      return novos + 'continue;';
    }
    return `await ${proc.id}(${['eu', ...args].join(', ')});`;
  }
  const def = definicao(bloco);
  if (def.forma !== 'cmd') throw new Error('Bloco desconhecido como comando: ' + bloco.type);
  ctx.cauda = bloco.type === 'ct_se' || bloco.type === 'ct_se_senao' ? cauda : null;
  return def.js(acesso(ctx, bloco, def));
}

// Segue a corrente "next" sem recursão: scripts longos não estouram a pilha.
function comandos(ctx, bloco, cauda = null) {
  const corrente = [];
  for (let b = bloco; b; b = b.next?.block) if (!b.disabledReasons?.length) corrente.push(b);
  return corrente.map((b, i) => comando(ctx, b, i === corrente.length - 1 ? cauda : null)).filter(Boolean).join('\n');
}

// A última ação (direta ou dentro de um "se") é uma chamada a si mesmo?
export function temCauda(procs, proc, bloco) {
  let ultimo = null;
  for (let b = bloco; b; b = b.next?.block) if (!b.disabledReasons?.length) ultimo = b;
  if (!ultimo) return false;
  if (ultimo.type === 'procedures_callnoreturn') return procs.get(ultimo.extraState?.name) === proc;
  if (ultimo.type !== 'ct_se' && ultimo.type !== 'ct_se_senao') return false;
  return ['DO', 'SENAO'].some((nome) => temCauda(procs, proc, ultimo.inputs?.[nome]?.block));
}

export function* todosOsBlocos(raiz) {
  const fila = [raiz];
  while (fila.length) {
    const b = fila.pop();
    yield b;
    for (const entrada of Object.values(b.inputs || {})) {
      const filho = entrada.block || entrada.shadow;
      if (filho) fila.push(filho);
    }
    if (b.next?.block) fila.push(b.next.block);
  }
}

export const topos = (alvo) => alvo.blocos?.blocks?.blocks || [];

function prepararProcedimentos(ctx, alvo, usadosNoAlvo) {
  const defs = topos(alvo).filter((b) => b.type === 'procedures_defnoreturn');
  for (const d of defs) {
    const nome = String(d.fields?.NAME ?? '');
    ctx.procs.set(nome, { nome, bloco: d, id: identificador(nome, usadosNoAlvo), params: [] });
  }
  for (const p of ctx.procs.values()) {
    // um parâmetro não pode ter o nome de um bloco próprio: ele o esconderia
    const usados = new Set([...ctx.procs.values()].map((x) => x.id));
    p.params = (p.bloco.extraState?.params || []).map((x) => ({ id: x.id, ident: identificador(x.name, usados) }));
  }
  marcarRecursivos(ctx.procs);
}

// Um procedimento é recursivo se alcança a si mesmo pelas chamadas.
export function marcarRecursivos(procs) {
  const chama = new Map([...procs.values()].map((p) => [p.nome,
    new Set([...todosOsBlocos(p.bloco)].filter((b) => b.type === 'procedures_callnoreturn').map((b) => b.extraState?.name))]));
  for (const p of procs.values()) {
    const visto = new Set();
    const fila = [...chama.get(p.nome)];
    while (fila.length) {
      const n = fila.pop();
      if (visto.has(n)) continue;
      visto.add(n);
      fila.push(...(chama.get(n) || []));
    }
    p.recursivo = visto.has(p.nome);
  }
}

function procedimento(ctx, p) {
  ctx.params = new Map(p.params.map((x) => [x.id, x.ident]));
  const inicio = p.bloco.inputs?.STACK?.block;
  const laco = temCauda(ctx.procs, p, inicio);
  const acoes = comandos(ctx, inicio, laco ? p : null);
  let corpo = [p.recursivo ? 'await eu.quadro();' : '', acoes, laco && !acoes.endsWith('continue;') ? 'return;' : ''].filter(Boolean).join('\n');
  ctx.params = new Map();
  if (laco) corpo = `while (true) {\n${indentar(corpo)}\n}`;
  const turbo = p.bloco.fields?.TURBO;
  if (turbo === true || turbo === 'TRUE') corpo = `await eu.semAtualizar(async () => {\n${indentar(corpo)}\n});`;
  const nomes = ['eu', ...p.params.map((x) => x.ident)].join(', ');
  if (!p.recursivo) return `async function ${p.id}(${nomes}) {\n${indentar(corpo)}\n}`;
  // recursivo() limita quantas chamadas ficam abertas, para a memória não acabar
  ctx.imports.add('recursivo');
  return `const ${p.id} = recursivo(async (${nomes}) => {\n${indentar(corpo)}\n});`;
}

function registro(ctx, variavelAlvo, chapeu, opcoes) {
  const def = definicao(chapeu);
  const [metodo, arg] = def.js(acesso(ctx, chapeu, def));
  const corpo = indentar(comandos(ctx, chapeu.next?.block));
  const args = [arg, `async (eu) => {\n${corpo}\n}`, opcoes.ids ? citar(chapeu.id) : undefined];
  return `${variavelAlvo}.${metodo}(${args.filter((a) => a !== undefined).join(', ')});`;
}

export const ehChapeu = (b) => BLOCOS.get(b.type)?.forma === 'chapeu';

function prepararAlvo(projeto, alvo, ehPalco, usados, imports) {
  const ctx = new Contexto(projeto, alvo);
  ctx.imports = imports;
  const ident = ehPalco ? 'palco' : identificador(alvo.nome, usados);
  prepararProcedimentos(ctx, alvo, new Set(usados));
  return { ctx, ident };
}

function cabecalho(imports) {
  const nomes = ['ator', 'palco', 'globais', ...[...imports].sort()];
  return `// Gerado pelo Myvrel Logic\nconst { ${nomes.join(', ')} } = Myvrel;`;
}

const comentario = (s) => String(s).replace(/[\r\n\u2028\u2029<]+/g, ' ');

export function gerarPrograma(projeto, opcoes = {}) {
  const imports = new Set();
  const usados = new Set();
  const partes = [];
  const alvos = [[projeto.palco, true], ...projeto.atores.map((a) => [a, false])];
  for (const [alvo, ehPalco] of alvos) {
    const chapeus = topos(alvo).filter((b) => ehChapeu(b) && !b.disabledReasons?.length);
    const { ctx, ident } = prepararAlvo(projeto, alvo, ehPalco, usados, imports);
    const linhas = [...ctx.procs.values()].map((p) => procedimento(ctx, p));
    linhas.push(...chapeus.map((ch) => registro(ctx, ident, ch, opcoes)));
    if (!linhas.length) continue;
    const titulo = ehPalco ? '// Palco' : `// ${comentario(alvo.nome)}`;
    const criar = ehPalco ? '' : `const ${ident} = ator(${citar(alvo.nome)});\n\n`;
    partes.push(`${titulo}\n{\n${indentar(criar + linhas.join('\n\n'))}\n}`);
  }
  return [cabecalho(imports), ...partes].join('\n\n') + '\n';
}

// Um clique num bloco roda só aquela pilha (ou mostra o valor de um repórter).
export function gerarPilha(projeto, nomeAtor, bloco) {
  const imports = new Set();
  const ehPalco = nomeAtor === null;
  const alvo = ehPalco ? projeto.palco : projeto.atores.find((a) => a.nome === nomeAtor);
  const { ctx, ident } = prepararAlvo(projeto, alvo, ehPalco, new Set(), imports);
  const def = BLOCOS.get(bloco.type);
  const reporter = bloco.type === 'variables_get' || ['num', 'txt', 'bool'].includes(def?.forma);
  const procs = [...ctx.procs.values()].map((p) => procedimento(ctx, p));
  let acao;
  if (reporter) acao = `return ${ident}.avaliar((eu) => ${expressao(ctx, bloco)[0]}, ${citar(bloco.id)});`;
  else {
    if (bloco.type === 'procedures_defnoreturn') return null;
    const inicio = def?.forma === 'chapeu' ? bloco.next?.block : bloco;
    acao = `${ident}.executar(async (eu) => {\n${indentar(comandos(ctx, inicio))}\n}, ${citar(bloco.id)});`;
  }
  const criar = ehPalco ? '' : `const ${ident} = ator(${citar(alvo.nome)});`;
  return [cabecalho(imports), criar, ...procs, acao].filter(Boolean).join('\n');
}
