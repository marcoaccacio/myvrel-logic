// SPDX-License-Identifier: AGPL-3.0-only
// Uma área do Blockly que mostra os blocos do ator selecionado.
import { Blockly, TEMA, caixaDeFerramentas, blocoDaPaleta, ligarMenus } from './blockly-setup.js';
import { removerBlocosDaVariavel, renomearReferencias, nomeUnico, novoId, ErroProjeto, LIMITES } from '../core/project.js';
import { ui as t } from './i18n/pt-BR.js';
import { perguntar, avisar, abrirJanela, cheio } from './dialogs.js';
import { el } from './dom.js';

const todosOsAlvos = (p) => [p.palco, ...p.atores];

// Nomes de variáveis, listas e parâmetros precisam ser únicos no projeto inteiro.
function nomesEmUso(projeto, menosId) {
  const nomes = new Set();
  for (const v of projeto.variaveis) if (v.id !== menosId) nomes.add(v.nome);
  for (const a of todosOsAlvos(projeto)) {
    for (const v of a.variaveis) if (v.id !== menosId) nomes.add(v.nome);
    const proprios = new Set([...projeto.variaveis, ...a.variaveis].map((v) => v.id));
    for (const v of a.blocos?.variables || []) if (v.id !== menosId && !proprios.has(v.id)) nomes.add(v.name);
  }
  return nomes;
}

// Põe no workspace os blocos de um ator, junto com as variáveis que ele enxerga.
function montar(projeto, alvo, ws) {
  const proprias = [...projeto.variaveis, ...alvo.variaveis].map((v) => ({ id: v.id, name: v.nome, type: v.tipo === 'lista' ? 'lista' : '' }));
  const ids = new Set(proprias.map((v) => v.id));
  const nomes = new Set(proprias.map((v) => v.type + '\n' + v.name));
  const json = JSON.parse(JSON.stringify(alvo.blocos || {}));
  const parametros = (json.variables || []).filter((v) => !ids.has(v.id) && !nomes.has((v.type || '') + '\n' + v.name));
  json.variables = [...proprias, ...parametros];
  Blockly.serialization.workspaces.load(json, ws, { recordUndo: false });
}

// Um arquivo pode passar na validação e ter blocos que não se encaixam. Monta
// todos numa área invisível antes de o projeto entrar na tela ou no navegador.
export function conferirBlocos(projeto) {
  Blockly.Events.disable();
  const ws = new Blockly.Workspace();
  try {
    for (const alvo of todosOsAlvos(projeto)) {
      ws.clear();
      ws.getVariableMap().clear();
      montar(projeto, alvo, ws);
    }
  } catch (e) {
    console.error(e);
    throw new ErroProjeto(t.blocosQuebrados);
  } finally {
    ws.dispose();
    Blockly.Events.enable();
  }
}

export function criarEditor(div, app) {
  let carregado = null; // alvo cujo workspace está na tela

  Blockly.dialog.setPrompt((msg, padrao, ok) => perguntar(msg, padrao).then(ok));
  Blockly.dialog.setAlert((msg, ok) => avisar(msg).then(() => ok?.()));
  Blockly.dialog.setConfirm((msg, ok) => app.confirmar(msg).then(ok));

  ligarMenus((menu, campo) => opcoes(menu, campo), async () => {
    const nome = (await perguntar(t.novaMensagem))?.trim().slice(0, 100);
    if (!nome || nome.startsWith('_')) return null;
    const p = app.projeto();
    if (!p.mensagens.includes(nome)) {
      if (cheio(p.mensagens, LIMITES.mensagens)) return null;
      p.mensagens.push(nome);
    }
    return nome;
  });

  const ws = Blockly.inject(div, {
    toolbox: caixaDeFerramentas(false),
    renderer: 'zelos',
    theme: TEMA,
    media: 'media/',
    sounds: false,
    trashcan: true,
    comments: true,
    grid: { spacing: 28, length: 3, colour: '#d9d9d9', snap: true },
    zoom: { controls: true, wheel: true, pinch: true, startScale: 0.7, maxScale: 2, minScale: 0.35 },
    move: { scrollbars: true, drag: true, wheel: true },
  });

  function opcoes(menu, campo) {
    const p = app.projeto();
    const alvo = app.alvo();
    const outros = p.atores.filter((a) => a !== alvo).map((a) => a.nome);
    const cenarios = p.palco.fantasias.map((f) => f.nome);
    switch (menu) {
      case 'alvoMover': return ['_aleatorio_', '_mouse_', ...outros];
      case 'alvoApontar': return ['_mouse_', '_aleatorio_', ...outros];
      case 'alvoTocar': return ['_mouse_', '_borda_', ...outros];
      case 'alvoDistancia': return ['_mouse_', ...outros];
      case 'alvoClone': return [...(alvo === p.palco ? [] : ['_eu_']), ...outros];
      case 'fantasia': return alvo.fantasias.map((f) => f.nome);
      case 'cenarioMudar': return [...cenarios, '_proximo_', '_anterior_', '_aleatorio_'];
      case 'cenario': return cenarios;
      case 'som': return alvo.sons.map((s) => s.nome);
      case 'mensagem': return [...p.mensagens, '_nova_'];
      case 'objeto': return ['_palco_', ...p.atores.map((a) => a.nome)];
      case 'propriedade': {
        const obj = campo?.getSourceBlock?.()?.getFieldValue('OBJ');
        const vars = (lista = []) => lista.filter((v) => v.tipo === 'var').map((v) => 'var:' + v.nome);
        if (obj === '_palco_') return ['numero_cenario', 'nome_cenario', 'volume', ...vars(p.variaveis)];
        return ['x', 'y', 'direcao', 'numero_fantasia', 'nome_fantasia', 'tamanho', 'volume', ...vars(p.atores.find((x) => x.nome === obj)?.variaveis)];
      }
      default: return [];
    }
  }

  /* ---------- variáveis e listas ---------- */
  const varsVisiveis = (tipo) => [...app.projeto().variaveis, ...app.alvo().variaveis].filter((v) => v.tipo === tipo);

  async function criarVariavel(tipo) {
    const p = app.projeto();
    const alvo = app.alvo();
    const entrada = el('input', { maxLength: 60, 'aria-label': t.novoNome, placeholder: t.novoNome });
    const radios = alvo === p.palco ? null : el('div', { className: 'escolha' },
      el('label', {}, el('input', { type: 'radio', name: 'dono', value: 'todos', checked: true }), t.paraTodos),
      el('label', {}, el('input', { type: 'radio', name: 'dono', value: 'este' }), t.soEste));
    const ok = await abrirJanela(tipo === 'lista' ? t.criarLista : t.criarVariavel, [entrada, radios], [{ texto: t.cancelar }, { texto: t.ok, valor: true, principal: true }]);
    const nome = entrada.value.trim();
    if (!ok || !nome || app.alvo() !== alvo) return;
    if (nomesEmUso(p).has(nome)) return avisar(t.nomeEmUso);
    const v = { id: novoId(), nome, tipo, valor: tipo === 'lista' ? [] : 0, visivel: true };
    const local = radios?.querySelector('input[value=este]').checked;
    const lista = (local ? alvo : p).variaveis;
    if (cheio(lista, LIMITES.variaveis)) return;
    lista.push(v);
    ws.getVariableMap().createVariable(nome, tipo === 'lista' ? 'lista' : '', v.id);
    ws.getToolbox().refreshSelection();
    app.mudou();
  }

  ws.registerButtonCallback('MV_CRIAR_VAR', () => criarVariavel('var'));
  ws.registerButtonCallback('MV_CRIAR_LISTA', () => criarVariavel('lista'));
  ws.registerButtonCallback('MV_CRIAR_BLOCO', async () => {
    const nome = (await perguntar(t.nomeDoBloco, t.fazAlgo))?.trim().slice(0, 60);
    if (!nome) return;
    const m = ws.getMetrics();
    const bloco = Blockly.serialization.blocks.append({ type: 'procedures_defnoreturn', fields: { NAME: nome } }, ws, { recordUndo: true });
    bloco.moveBy((m.viewLeft + 40) / ws.scale, (m.viewTop + 40) / ws.scale);
    ws.getToolbox().clearSelection();
  });

  ws.registerToolboxCategoryCallback('MV_VARIAVEIS', () => {
    const itens = [{ kind: 'button', text: t.criarVariavel, callbackKey: 'MV_CRIAR_VAR' }];
    const campo = (v) => ({ id: v.id, name: v.nome, type: v.tipo === 'lista' ? 'lista' : '' });
    const vars = varsVisiveis('var');
    for (const v of vars) itens.push({ kind: 'block', type: 'var_valor', fields: { VAR: campo(v) } });
    if (vars.length) {
      for (const tipo of ['var_def', 'var_mudar', 'var_mostrar', 'var_esconder']) itens.push(blocoDaPaleta(tipo, { fields: { VAR: campo(vars[0]) } }));
    }
    itens.push({ kind: 'button', text: t.criarLista, callbackKey: 'MV_CRIAR_LISTA' });
    const listas = varsVisiveis('lista');
    for (const v of listas) itens.push({ kind: 'block', type: 'lis_valor', fields: { LISTA: campo(v) } });
    if (listas.length) {
      for (const tipo of ['lis_adicionar', 'lis_apagar', 'lis_limpar', 'lis_inserir', 'lis_substituir', 'lis_item', 'lis_posicao', 'lis_tamanho', 'lis_contem', 'lis_mostrar', 'lis_esconder']) {
        itens.push(blocoDaPaleta(tipo, { fields: { LISTA: campo(listas[0]) } }));
      }
    }
    return itens;
  });

  ws.registerToolboxCategoryCallback('MV_BLOCOS', () => {
    const itens = [{ kind: 'button', text: t.criarBloco, callbackKey: 'MV_CRIAR_BLOCO' }];
    for (const [name, params] of Blockly.Procedures.allProcedures(ws)[0]) itens.push({ kind: 'block', type: 'procedures_callnoreturn', extraState: { name, params } });
    for (const def of ws.getBlocksByType('procedures_defnoreturn', true)) {
      for (const v of def.getVarModels()) itens.push({ kind: 'block', type: 'variables_get', fields: { VAR: { id: v.getId(), name: v.getName(), type: '' } } });
    }
    return itens;
  });

  /* ---------- carregar e guardar ---------- */
  function guardar() {
    if (!carregado) return;
    const estado = Blockly.serialization.workspaces.save(ws);
    const p = app.projeto();
    const doProjeto = new Set([...p.variaveis, ...carregado.variaveis].map((v) => v.id));
    // ficam só os parâmetros usados por blocos próprios; o resto vem do projeto
    const json = JSON.stringify(estado.blocks || {});
    estado.variables = (estado.variables || []).filter((v) => !doProjeto.has(v.id) && json.includes(JSON.stringify(v.id)));
    carregado.blocos = estado;
  }

  function mostrar() {
    const p = app.projeto();
    const alvo = app.alvo();
    Blockly.Events.disable();
    try {
      carregado = null;
      ws.clear();
      ws.getVariableMap().clear();
      ws.updateToolbox(caixaDeFerramentas(alvo === p.palco));
      montar(p, alvo, ws);
      ws.clearUndo();
      apagadas.clear();
      carregado = alvo;
    } finally {
      Blockly.Events.enable();
    }
    ws.getToolbox().clearSelection();
    ws.scrollCenter();
  }

  /* ---------- eventos ---------- */
  function renomearVariavel(id, novo) {
    const p = app.projeto();
    const v = [...p.variaveis, ...todosOsAlvos(p).flatMap((a) => a.variaveis)].find((x) => x.id === id);
    if (!v || v.nome === novo) return;
    const antigo = v.nome;
    const usados = nomesEmUso(p, id);
    const final = nomeUnico(novo.slice(0, 60), usados);
    v.nome = final;
    for (const b of ws.getBlocksByType('se_de')) if (b.getFieldValue('PROP') === 'var:' + antigo) b.setFieldValue('var:' + final, 'PROP');
    guardar();
    renomearReferencias(p, ['propriedade'], 'var:' + antigo, 'var:' + final);
    if (final !== novo) ws.getVariableMap().renameVariable(ws.getVariableMap().getVariableById(id), final);
  }

  // para o Ctrl+Z devolver a variável e os blocos dos outros atores que a usavam
  const apagadas = new Map();

  function apagarVariavel(id) {
    const p = app.projeto();
    const dono = [p, ...todosOsAlvos(p)].find((d) => d.variaveis.some((v) => v.id === id));
    if (!dono) return;
    const outros = todosOsAlvos(p).filter((a) => a !== carregado);
    apagadas.set(id, { dono, v: dono.variaveis.find((v) => v.id === id), blocos: outros.map((a) => [a, structuredClone(a.blocos)]) });
    dono.variaveis = dono.variaveis.filter((v) => v.id !== id);
    for (const a of outros) removerBlocosDaVariavel(a.blocos, id);
  }

  function recriarVariavel(id) {
    const x = apagadas.get(id);
    if (!x || x.dono.variaveis.some((v) => v.id === id)) return;
    x.dono.variaveis.push(x.v);
    for (const [a, blocos] of x.blocos) a.blocos = blocos;
  }

  ws.addChangeListener((ev) => {
    if (!carregado) return;
    if (ev.type === Blockly.Events.CLICK) {
      if (ev.targetType !== 'block') return;
      const raiz = ws.getBlockById(ev.blockId)?.getRootBlock();
      if (raiz) app.executarBloco(Blockly.serialization.blocks.save(raiz, { addCoordinates: false }), raiz.id);
      return;
    }
    if (ev.type === Blockly.Events.VAR_RENAME) renomearVariavel(ev.varId, ev.newName);
    else if (ev.type === Blockly.Events.VAR_DELETE) apagarVariavel(ev.varId);
    else if (ev.type === Blockly.Events.VAR_CREATE) recriarVariavel(ev.varId);
    if (ev.isUiEvent || ws.isDragging()) return;
    guardar();
    app.mudou();
  });

  return {
    mostrar,
    guardar,
    redimensionar: () => Blockly.svgResize(ws),
    centralizar: () => ws.scrollCenter(),
    atualizarPaleta: () => ws.getToolbox().refreshSelection(),
    destacar(ids) {
      const ativos = new Set(ids);
      for (const b of ws.getTopBlocks(false)) b.getSvgRoot()?.classList.toggle('rodando', ativos.has(b.id));
    },
    mostrarValor(id, valor) {
      const bloco = ws.getBlockById(id);
      if (!bloco) return;
      const r = bloco.getSvgRoot().getBoundingClientRect();
      document.querySelector('.balao-valor')?.remove();
      const balao = el('div', { className: 'balao-valor', role: 'status' }, valor.length > 300 ? valor.slice(0, 300) + '…' : valor);
      balao.style.left = r.left + r.width / 2 + 'px';
      balao.style.top = r.bottom + 6 + 'px';
      document.body.append(balao);
      const fechar = () => {
        balao.remove();
        removeEventListener('pointerdown', fechar, true);
      };
      addEventListener('pointerdown', fechar, true);
      setTimeout(fechar, 4000);
    },
  };
}
