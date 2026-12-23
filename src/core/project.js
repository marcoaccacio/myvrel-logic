// SPDX-License-Identifier: AGPL-3.0-only
// Modelo do projeto e o arquivo .myvrellogic (JSON compactado com gzip).
// Tudo que entra de fora é reconstruído campo por campo.
import { BLOCOS, MENUS_DINAMICOS, TIPOS_DE_MENU, TIPOS_BLOCKLY } from './blocks.js';
import { ATORES, CENARIOS, SONS } from './biblioteca.js';

export const VERSAO = 1;
export const MAX_ARQUIVO = 100 * 1024 * 1024;
// quantos de cada um cabem num projeto; o editor para antes, senão o projeto não reabre
export const LIMITES = { atores: 300, fantasias: 200, sons: 200, variaveis: 1000, mensagens: 500 };
const MAX_TEXTO = 100000;

export class ErroProjeto extends Error {}
// getRandomValues existe mesmo fora de HTTPS (randomUUID não).
export const novoId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
const exigir = (cond, msg) => { if (!cond) throw new ErroProjeto(msg); };

const TIPOS = new Set([...BLOCOS.keys(), ...TIPOS_DE_MENU.map((m) => 'menu_' + m), 'numero', 'texto', ...TIPOS_BLOCKLY]);
const CHAVE = /^[A-Z][A-Z0-9_]{0,30}$/;
const IMAGEM = /^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/]*={0,2}$/;
const AUDIO = /^data:audio\/[a-z0-9.+-]{1,30};base64,[A-Za-z0-9+/]*={0,2}$/;

const objeto = (v, msg = 'arquivo inválido') => { exigir(v && typeof v === 'object' && !Array.isArray(v), msg); return v; };
const vetor = (v, max) => { exigir(Array.isArray(v) && v.length <= max, 'arquivo inválido'); return v; };
const texto = (v, max = 100) => { exigir(typeof v === 'string' && v.length <= max, 'texto inválido'); return v; };
// o que foi digitado ou colado num bloco é cortado, nunca motivo para recusar o projeto
const cortado = (v) => texto(typeof v === 'string' ? v.slice(0, MAX_TEXTO) : v, MAX_TEXTO);
const numero = (v, min = -1e9, max = 1e9, padrao) => {
  if (v === undefined && padrao !== undefined) return padrao;
  exigir(typeof v === 'number' && Number.isFinite(v), 'número inválido');
  return Math.min(max, Math.max(min, v));
};
const escalar = (v) => {
  if (typeof v === 'string') return cortado(v);
  if (typeof v === 'boolean') return v;
  return Number.isFinite(v) ? v : 0;
};

/* ---------- blocos ---------- */
function limparCampo(v) {
  if (v && typeof v === 'object') {
    const r = { id: texto(v.id, 200) };
    if (v.name !== undefined) r.name = cortado(v.name);
    if (v.type !== undefined) r.type = texto(v.type, 20);
    return r;
  }
  return escalar(v);
}

function limparExtra(tipo, extra) {
  objeto(extra);
  if (tipo === 'procedures_defnoreturn') {
    const r = {};
    if (extra.params) r.params = vetor(extra.params, 50).map((p) => ({ name: cortado(p.name), id: texto(p.id, 200) }));
    if (extra.hasStatements === false) r.hasStatements = false;
    return r;
  }
  if (tipo === 'procedures_callnoreturn') {
    return { name: cortado(extra.name), ...(extra.params && { params: vetor(extra.params, 50).map(cortado) }) };
  }
  return undefined;
}

function limparWorkspace(ws, conta) {
  if (ws === undefined || ws === null) return {};
  objeto(ws);
  const saida = {};
  if (ws.blocks) {
    // Pilha explícita: scripts longos aninham milhares de níveis em "next".
    const fila = [];
    const clonar = (origem, destino) => fila.push([origem, destino]);
    const topos = vetor(ws.blocks.blocks || [], 5000);
    saida.blocks = { languageVersion: 0, blocks: topos.map((b) => { const d = {}; clonar(b, d); return d; }) };
    while (fila.length) {
      const [o, d] = fila.pop();
      objeto(o);
      exigir(++conta.blocos <= 50000, 'projeto com blocos demais');
      exigir(typeof o.type === 'string' && TIPOS.has(o.type), 'bloco desconhecido: ' + String(o.type).slice(0, 40));
      d.type = o.type;
      if (o.id !== undefined) d.id = texto(o.id, 200);
      for (const k of ['x', 'y']) if (o[k] !== undefined) d[k] = numero(o[k]);
      for (const k of ['collapsed', 'inline', 'deletable', 'movable', 'editable', 'enabled']) if (typeof o[k] === 'boolean') d[k] = o[k];
      if (o.disabledReasons) d.disabledReasons = vetor(o.disabledReasons, 10).map((x) => texto(x));
      if (o.extraState !== undefined) {
        const extra = limparExtra(o.type, o.extraState);
        if (extra) d.extraState = extra;
      }
      if (o.fields) {
        d.fields = {};
        for (const [k, v] of Object.entries(objeto(o.fields))) {
          exigir(CHAVE.test(k), 'campo inválido');
          d.fields[k] = limparCampo(v);
        }
      }
      if (o.icons?.comment) {
        const c = o.icons.comment;
        d.icons = { comment: { text: cortado(c.text ?? ''), pinned: !!c.pinned, height: numero(c.height, 20, 2000, 80), width: numero(c.width, 20, 2000, 160) } };
      }
      if (o.inputs) {
        d.inputs = {};
        for (const [k, v] of Object.entries(objeto(o.inputs))) {
          exigir(CHAVE.test(k), 'entrada inválida');
          objeto(v);
          const entrada = {};
          for (const papel of ['block', 'shadow']) if (v[papel]) { entrada[papel] = {}; clonar(v[papel], entrada[papel]); }
          d.inputs[k] = entrada;
        }
      }
      if (o.next?.block) { d.next = { block: {} }; clonar(o.next.block, d.next.block); }
    }
  }
  if (ws.variables) {
    saida.variables = vetor(ws.variables, 2000).map((v) => ({ name: cortado(v.name), id: texto(v.id, 200), ...(v.type !== undefined && { type: texto(v.type, 20) }) }));
  }
  return saida;
}

/* ---------- projeto ---------- */
function limparVariaveis(lista = []) {
  return vetor(lista, LIMITES.variaveis).map((v) => {
    objeto(v);
    const tipo = v.tipo === 'lista' ? 'lista' : 'var';
    return {
      id: texto(v.id, 200), nome: texto(v.nome), tipo,
      valor: tipo === 'lista' ? vetor(v.valor, 200000).map(escalar) : escalar(v.valor),
      visivel: !!v.visivel,
    };
  });
}

function unicos(lista, oque) {
  exigir(new Set(lista.map((x) => x.nome)).size === lista.length, `${oque} com nome repetido`);
  return lista;
}

function limparFantasia(f) {
  objeto(f);
  exigir(typeof f.dados === 'string' && IMAGEM.test(f.dados), 'imagem inválida');
  const w = numero(f.w, 1, 4096);
  const h = numero(f.h, 1, 4096);
  return { nome: texto(f.nome), dados: f.dados, w, h, cx: numero(f.cx, -4096, 4096, w / 2), cy: numero(f.cy, -4096, 4096, h / 2) };
}

function limparSom(s) {
  objeto(s);
  exigir(typeof s.dados === 'string' && AUDIO.test(s.dados), 'som inválido');
  return { nome: texto(s.nome), dados: s.dados };
}

function limparAlvo(a, ehPalco, conta) {
  objeto(a);
  const fantasias = unicos(vetor(a.fantasias, LIMITES.fantasias).map(limparFantasia), 'fantasia');
  exigir(fantasias.length > 0, 'falta uma fantasia');
  const comum = {
    fantasia: Math.round(numero(a.fantasia, 0, fantasias.length - 1, 0)),
    volume: numero(a.volume, 0, 100, 100),
    fantasias,
    sons: unicos(vetor(a.sons || [], LIMITES.sons).map(limparSom), 'som'),
    variaveis: limparVariaveis(a.variaveis),
    blocos: limparWorkspace(a.blocos, conta),
  };
  if (ehPalco) return comum;
  const nome = texto(a.nome);
  exigir(nome.trim() && !nome.startsWith('_') && !nome.includes('\n'), 'nome de ator inválido');
  return {
    nome,
    x: numero(a.x, -10000, 10000, 0),
    y: numero(a.y, -10000, 10000, 0),
    direcao: numero(a.direcao, -360, 360, 90),
    tamanho: numero(a.tamanho, 5, 1000, 100),
    visivel: a.visivel !== false,
    rotacao: ['tudo', 'esquerda-direita', 'nenhum'].includes(a.rotacao) ? a.rotacao : 'tudo',
    arrastavel: !!a.arrastavel,
    ...comum,
  };
}

export function validarProjeto(p) {
  objeto(p);
  exigir(p.formato === 'myvrellogic', 'não é um projeto Myvrel Logic');
  exigir(p.versao === VERSAO, 'projeto de uma versão mais nova do Myvrel Logic');
  const conta = { blocos: 0 };
  return {
    formato: 'myvrellogic',
    versao: VERSAO,
    nome: texto(p.nome),
    mensagens: vetor(p.mensagens || [], LIMITES.mensagens).map((m) => texto(m)),
    variaveis: limparVariaveis(p.variaveis),
    palco: limparAlvo(p.palco, true, conta),
    atores: unicos(vetor(p.atores, LIMITES.atores).map((a) => limparAlvo(a, false, conta)), 'ator'),
  };
}

export function novoAtor(nome, fantasias, sons = []) {
  return { nome, x: 0, y: 0, direcao: 90, tamanho: 100, visivel: true, rotacao: 'tudo', arrastavel: false, fantasia: 0, volume: 100, fantasias, sons, variaveis: [], blocos: {} };
}

export function novoProjeto(nome = 'Meu projeto') {
  return {
    formato: 'myvrellogic',
    versao: VERSAO,
    nome,
    mensagens: ['mensagem1'],
    variaveis: [],
    palco: { fantasia: 0, volume: 100, fantasias: [CENARIOS[0]()], sons: [], variaveis: [], blocos: {} },
    atores: [novoAtor(ATORES[0].nome, ATORES[0].fantasias(), [SONS[0].criar()])],
  };
}

export function nomeUnico(nome, usados) {
  const set = new Set(usados);
  if (!set.has(nome)) return nome;
  const base = nome.replace(/ \d+$/, '');
  let n = 2;
  while (set.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

const CAMPOS_DE_MENU = new Map(); // "tipo.CAMPO" -> nome do menu
for (const [tipo, def] of BLOCOS) {
  for (const [campo, arg] of Object.entries(def.args)) {
    if (arg.t === 'campo' && MENUS_DINAMICOS.includes(arg.menu)) CAMPOS_DE_MENU.set(`${tipo}.${campo}`, arg.menu);
  }
}
for (const m of TIPOS_DE_MENU) CAMPOS_DE_MENU.set(`menu_${m}.OP`, m);

// Quando um ator, fantasia, som etc. muda de nome, os blocos acompanham.
export function renomearReferencias(projeto, menus, antigo, novo, alvos = [projeto.palco, ...projeto.atores]) {
  const fila = alvos.flatMap((a) => a.blocos?.blocks?.blocks || []);
  while (fila.length) {
    const b = fila.pop();
    for (const [campo, v] of Object.entries(b.fields || {})) {
      if (v === antigo && menus.includes(CAMPOS_DE_MENU.get(`${b.type}.${campo}`))) b.fields[campo] = novo;
    }
    for (const e of Object.values(b.inputs || {})) {
      if (e.block) fila.push(e.block);
      if (e.shadow) fila.push(e.shadow);
    }
    if (b.next?.block) fila.push(b.next.block);
  }
}

/* ---------- arquivo ---------- */
export async function serializar(projeto, { max = MAX_ARQUIVO } = {}) {
  const json = new Blob([JSON.stringify(projeto)]);
  const fluxo = json.stream().pipeThrough(new CompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(fluxo).arrayBuffer());
  // os mesmos limites de desserializar
  exigir(bytes.length <= max && json.size <= max * 2, 'arquivo grande demais');
  return bytes;
}

export async function desserializar(bytes, { maxBytes = MAX_ARQUIVO * 2 } = {}) {
  exigir(bytes.length <= MAX_ARQUIVO, 'arquivo grande demais');
  exigir(bytes[0] === 0x1f && bytes[1] === 0x8b, 'não é um arquivo .myvrellogic');
  const leitor = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const partes = [];
  let total = 0;
  for (;;) {
    let pedaco;
    try {
      pedaco = await leitor.read();
    } catch {
      throw new ErroProjeto('arquivo corrompido');
    }
    if (pedaco.done) break;
    total += pedaco.value.length;
    if (total > maxBytes) {
      await leitor.cancel();
      throw new ErroProjeto('arquivo grande demais');
    }
    partes.push(pedaco.value);
  }
  let dados;
  try {
    dados = JSON.parse(await new Blob(partes).text());
  } catch {
    throw new ErroProjeto('arquivo corrompido');
  }
  try {
    return validarProjeto(dados);
  } catch (e) {
    throw e instanceof ErroProjeto ? e : new ErroProjeto('arquivo inválido');
  }
}

/* ---------- estado que volta do palco ---------- */
// O palco roda código do usuário: nada que vem dele é aceito sem conferir.
// Copia para o projeto o que o palco mudou. Devolve true se algo mudou mesmo.
export function aplicarEstado(projeto, estado) {
  if (!estado || typeof estado !== 'object') return false;
  let mudou = false;
  const definir = (objeto, chave, valor) => {
    if (objeto[chave] === valor) return;
    objeto[chave] = valor;
    mudou = true;
  };
  const num = (v, min, max, atual) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : atual);
  const inteiro = (v, total, atual) => (Number.isInteger(v) && v >= 0 && v < total ? v : atual);
  const ok = (v) => (typeof v === 'string' && v.length <= 100000) || Number.isFinite(v) || typeof v === 'boolean';
  const variaveis = (lista, valores, dono) => {
    for (const v of lista) {
      if (!valores || !Object.hasOwn(valores, v.nome)) continue;
      const novo = valores[v.nome];
      if (v.tipo === 'lista') {
        const igual = Array.isArray(novo) && novo.length === v.valor.length && novo.every((x, i) => x === v.valor[i]);
        if (!igual && Array.isArray(novo) && novo.length <= 200000 && novo.every(ok)) definir(v, 'valor', [...novo]);
      } else if (ok(novo)) definir(v, 'valor', novo);
      if (Array.isArray(estado.monitores)) definir(v, 'visivel', estado.monitores.includes(`${dono}\n${v.nome}`));
    }
  };
  const palco = projeto.palco;
  definir(palco, 'fantasia', inteiro(estado.palco?.fantasia, palco.fantasias.length, palco.fantasia));
  definir(palco, 'volume', num(estado.palco?.volume, 0, 100, palco.volume));
  variaveis(projeto.variaveis, estado.globais, '');
  for (const e of Array.isArray(estado.atores) ? estado.atores : []) {
    const a = projeto.atores.find((x) => x.nome === e?.nome);
    if (!a) continue;
    definir(a, 'x', num(e.x, -10000, 10000, a.x));
    definir(a, 'y', num(e.y, -10000, 10000, a.y));
    definir(a, 'direcao', num(e.direcao, -360, 360, a.direcao));
    definir(a, 'tamanho', num(e.tamanho, 5, 1000, a.tamanho));
    definir(a, 'volume', num(e.volume, 0, 100, a.volume));
    if (typeof e.visivel === 'boolean') definir(a, 'visivel', e.visivel);
    if (typeof e.arrastavel === 'boolean') definir(a, 'arrastavel', e.arrastavel);
    if (['tudo', 'esquerda-direita', 'nenhum'].includes(e.rotacao)) definir(a, 'rotacao', e.rotacao);
    definir(a, 'fantasia', inteiro(e.fantasia, a.fantasias.length, a.fantasia));
    variaveis(a.variaveis, e.vars, a.nome);
  }
  return mudou;
}

// Como o Blockly: some o bloco que usa a variável, o resto da pilha continua.
export function removerBlocosDaVariavel(workspace, id) {
  const usa = (b) => b && (b.fields?.VAR?.id === id || b.fields?.LISTA?.id === id);
  const limpar = (b) => {
    while (usa(b)) b = b.next?.block;
    for (let atual = b; atual; atual = atual.next?.block) {
      for (const entrada of Object.values(atual.inputs || {})) {
        if (entrada.block) {
          entrada.block = limpar(entrada.block);
          if (!entrada.block) delete entrada.block;
        }
      }
      let prox = atual.next?.block;
      while (usa(prox)) prox = prox.next?.block;
      if (prox) atual.next = { block: prox };
      else delete atual.next;
    }
    return b;
  };
  if (workspace?.blocks?.blocks) {
    workspace.blocks.blocks = workspace.blocks.blocks.map((b) => {
      const novo = limpar(b);
      if (novo && novo !== b) Object.assign(novo, { x: b.x, y: b.y });
      return novo;
    }).filter(Boolean);
  }
}
