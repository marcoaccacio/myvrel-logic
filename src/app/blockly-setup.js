// SPDX-License-Identifier: AGPL-3.0-only
// Desenha no Blockly os blocos descritos em core/blocks.js.
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as PtBr from 'blockly/msg/pt-br';
import { BLOCOS, CATEGORIAS, MENUS_FIXOS, TIPOS_DE_MENU } from '../core/blocks.js';
import { blocos as TEXTOS, menus as ROTULOS, categorias as NOMES_CATEGORIAS, ui as t } from './i18n/pt-BR.js';
import { CORES } from './cores.js';

export { Blockly, CORES };
Blockly.setLocale(PtBr);
// bloco próprio novo sem comentário automático
Blockly.Msg.PROCEDURES_DEFNORETURN_COMMENT = '';

// Bloco próprio ganha a opção de rodar sem atualizar a tela.
const iniciarDefinicao = Blockly.Blocks.procedures_defnoreturn.init;
Blockly.Blocks.procedures_defnoreturn.init = function () {
  iniciarDefinicao.call(this);
  const caixa = new Blockly.FieldCheckbox('FALSE');
  caixa.setTooltip(t.turboDica);
  this.inputList[0].appendField(caixa, 'TURBO').appendField(t.turbo);
};

const SEM_PROXIMO = new Set(['ct_sempre', 'ct_apagar_clone']);
const BANDEIRA = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#fff"><path d="M5 2a1 1 0 0 1 2 0v1c5-2 7 2 13 0v11c-6 2-8-2-13 0v8a1 1 0 0 1-2 0z"/></svg>');

// Fornecido pelo app: lista os itens dos menus que dependem do projeto.
let fonteDeMenus = () => [];
let pedirMensagem = async () => null;
export function ligarMenus(fonte, novaMensagem) {
  fonteDeMenus = fonte;
  pedirMensagem = novaMensagem;
}

function rotulo(menu, v) {
  if (menu === 'propriedade' && v.startsWith('var:')) return v.slice(4);
  // hasOwn: um ator chamado "constructor" não pode cair no protótipo
  const tabela = [ROTULOS[menu], ROTULOS.especiais].find((x) => x && Object.hasOwn(x, v));
  return tabela ? tabela[v] : v || '—';
}

function opcoesDo(menu, campo) {
  const valores = MENUS_FIXOS[menu] || fonteDeMenus(menu, campo);
  const lista = valores.map((v) => [rotulo(menu, v), v]);
  return lista.length ? lista : [['—', '']];
}

class CampoMenu extends Blockly.FieldDropdown {
  constructor(menu, valor) {
    super(function () { return opcoesDo(menu, this); });
    this.menu = menu;
    if (valor !== undefined) this.setValue(valor);
  }
  static fromJson(o) { return new CampoMenu(o.menu); }
  // Um nome que sumiu do projeto continua aparecendo, em vez de virar outro sozinho.
  getOptions(usarCache) {
    let lista = super.getOptions(usarCache);
    const v = this.getValue();
    if (v && !lista.some((o) => o[1] === v)) {
      lista = [...lista, [rotulo(this.menu, v), v]];
      this.generatedOptions = lista;
    }
    return lista;
  }
  doClassValidation_(novo) {
    if (novo === '_nova_') {
      pedirMensagem().then((nome) => { if (nome) this.setValue(nome); });
      return null;
    }
    return typeof novo === 'string' ? novo : null;
  }
  doValueUpdate_(novo) {
    this.generatedOptions = null;
    super.doValueUpdate_(novo);
  }
}

class CampoCor extends Blockly.Field {
  constructor(valor = '#000000') {
    super(valor);
    this.SERIALIZABLE = true;
    this.CURSOR = 'pointer';
  }
  static fromJson(o) { return new CampoCor(o.value); }
  initView() { this.createBorderRect_(); }
  render_() {
    this.size_ = new Blockly.utils.Size(34, 24);
    const r = this.borderRect_;
    if (!r) return;
    r.setAttribute('width', '34');
    r.setAttribute('height', '24');
    r.setAttribute('rx', '12');
    r.setAttribute('ry', '12');
    r.style.fill = this.getValue();
    r.style.fillOpacity = '1';
    r.style.stroke = '#fff';
    r.style.strokeWidth = '2';
  }
  applyColour() { this.render_(); }
  doClassValidation_(v) { return /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null; }
  showEditor_() {
    const input = document.createElement('input');
    input.type = 'color';
    input.value = this.getValue();
    const r = this.getSvgRoot().getBoundingClientRect();
    input.style.cssText = `position:fixed;left:${r.left}px;top:${r.bottom}px;width:1px;height:1px;opacity:0`;
    document.body.append(input);
    input.oninput = () => this.setValue(input.value);
    input.onchange = () => input.remove();
    input.onblur = () => input.remove();
    input.focus();
    input.click();
  }
}

Blockly.fieldRegistry.register('mv_menu', CampoMenu);
Blockly.fieldRegistry.register('mv_cor', CampoCor);

function argumento(nome, a) {
  switch (a.t) {
    case 'bool': return { type: 'input_value', name: nome, check: 'Boolean' };
    case 'blocos': return { type: 'input_statement', name: nome };
    case 'campo': return { type: 'mv_menu', name: nome, menu: a.menu };
    case 'camponum': return { type: 'field_number', name: nome, value: a.v };
    case 'cor': return { type: 'mv_cor', name: nome, value: a.v };
    case 'var': return { type: 'field_variable', name: nome, variableTypes: [''], defaultType: '' };
    case 'lista': return { type: 'field_variable', name: nome, variableTypes: ['lista'], defaultType: 'lista' };
    default: return { type: 'input_value', name: nome };
  }
}

function json(def) {
  const saida = { inputsInline: true, style: def.tipo.startsWith('lis_') ? 'listas' : def.categoria };
  TEXTOS[def.tipo].split('|').forEach((linha, i) => {
    const args = [];
    const msg = linha.replace(/⚑|\{(\w+)\}/g, (marca, nome) => {
      args.push(nome ? argumento(nome, def.args[nome]) : { type: 'field_image', src: BANDEIRA, width: 18, height: 18, alt: 'bandeira' });
      return '%' + args.length;
    });
    saida['message' + i] = msg;
    saida['args' + i] = args;
  });
  if (def.forma === 'chapeu') {
    saida.nextStatement = null;
    saida.style = def.categoria + '_chapeu';
  } else if (def.forma === 'cmd') {
    saida.previousStatement = null;
    if (!SEM_PROXIMO.has(def.tipo)) saida.nextStatement = null;
  } else saida.output = def.forma === 'bool' ? 'Boolean' : def.forma === 'num' ? 'Number' : ['String', 'Number'];
  return saida;
}

for (const def of BLOCOS.values()) {
  Blockly.Blocks[def.tipo] = { init() { this.jsonInit(json(def)); } };
}
const categoriaDoMenu = (menu) => [...BLOCOS.values()].find((d) => Object.values(d.args).some((a) => a.t === 'menu' && a.menu === menu))?.categoria;
for (const menu of TIPOS_DE_MENU) {
  const categoria = categoriaDoMenu(menu);
  Blockly.Blocks['menu_' + menu] = {
    init() {
      this.appendDummyInput().appendField(new CampoMenu(menu), 'OP');
      this.setOutput(true);
      this.setStyle(categoria);
    },
  };
}
Blockly.Blocks.numero = { init() { this.jsonInit({ message0: '%1', args0: [{ type: 'field_number', name: 'NUM', value: 0 }], output: 'Number', style: 'valor' }); } };
Blockly.Blocks.texto = { init() { this.jsonInit({ message0: '%1', args0: [{ type: 'field_input', name: 'TEXT', text: '' }], output: 'String', style: 'valor' }); } };

/* ---------- tema ---------- */
const estilo = (cor, extra) => ({ colourPrimary: cor, colourSecondary: clarear(cor, 0.35), colourTertiary: clarear(cor, -0.2), ...extra });
function clarear(hex, f) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return '#' + c.map((v) => Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)).toString(16).padStart(2, '0')).join('');
}

const blockStyles = { valor: estilo(CORES.operadores), listas: estilo(CORES.listas) };
const categoryStyles = {};
for (const c of CATEGORIAS) {
  blockStyles[c] = estilo(CORES[c]);
  blockStyles[c + '_chapeu'] = estilo(CORES[c], { hat: 'cap' });
  categoryStyles[c + '_categoria'] = { colour: CORES[c] };
}
blockStyles.variable_blocks = estilo(CORES.meusblocos);
blockStyles.procedure_blocks = estilo(CORES.meusblocos);

export const TEMA = Blockly.Theme.defineTheme('myvrel', {
  name: 'myvrel',
  base: Blockly.Themes.Zelos,
  blockStyles,
  categoryStyles,
  componentStyles: {
    workspaceBackgroundColour: '#F4F4F4',
    toolboxBackgroundColour: '#D3D3D3',
    toolboxForegroundColour: '#1E2422',
    flyoutBackgroundColour: '#E3E3E3',
    flyoutForegroundColour: '#1E2422',
    flyoutOpacity: 1,
    scrollbarColour: '#8f9492',
    insertionMarkerColour: '#1E2422',
    insertionMarkerOpacity: 0.25,
  },
  fontStyle: { family: 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif', weight: '600', size: 11 },
});

/* ---------- paleta ---------- */
function itemDaPaleta(def) {
  const item = { kind: 'block', type: def.tipo };
  const inputs = {};
  const fields = {};
  for (const [nome, a] of Object.entries(def.args)) {
    if (a.t === 'num') inputs[nome] = { shadow: { type: 'numero', fields: { NUM: a.v === '' ? 0 : a.v } } };
    else if (a.t === 'txt') inputs[nome] = { shadow: { type: 'texto', fields: { TEXT: a.v } } };
    else if (a.t === 'menu') inputs[nome] = { shadow: { type: 'menu_' + a.menu, ...(a.v !== undefined && { fields: { OP: a.v } }) } };
    else if (a.t === 'campo' && a.v !== undefined) fields[nome] = a.v;
  }
  if (Object.keys(inputs).length) item.inputs = inputs;
  if (Object.keys(fields).length) item.fields = fields;
  return item;
}

export const blocoDaPaleta = (tipo, extra = {}) => {
  const item = itemDaPaleta(BLOCOS.get(tipo));
  return { ...item, ...extra, fields: { ...item.fields, ...extra.fields } };
};

export function caixaDeFerramentas(ehPalco) {
  const contents = [];
  for (const c of CATEGORIAS) {
    const base = { kind: 'category', name: NOMES_CATEGORIAS[c], categorystyle: c + '_categoria', toolboxitemid: c };
    if (c === 'variaveis') contents.push({ ...base, custom: 'MV_VARIAVEIS' });
    else if (c === 'meusblocos') contents.push({ ...base, custom: 'MV_BLOCOS' });
    else {
      const itens = [...BLOCOS.values()].filter((d) => d.categoria === c && !(ehPalco && d.so === 'ator')).map(itemDaPaleta);
      if (itens.length) contents.push({ ...base, contents: itens });
    }
  }
  return { kind: 'categoryToolbox', contents };
}
