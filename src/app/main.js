// SPDX-License-Identifier: AGPL-3.0-only
import { criarEditor, conferirBlocos } from './editor.js';
import { painelDeAtores, painelDeDados, painelDeMidia } from './panels.js';
import { el, icone, botaoIcone, baixar, nomeDeArquivo } from './dom.js';
import { abrirJanela, avisar, confirmar } from './dialogs.js';
import { escolherArquivo, midiasParaPython } from './media.js';
import * as armazem from './storage.js';
import { ui as t } from './i18n/pt-BR.js';
import { novoProjeto, validarProjeto, serializar, desserializar, aplicarEstado, nomeUnico, novoId, ErroProjeto, MAX_ARQUIVO } from '../core/project.js';
import { gerarPrograma, gerarPilha } from '../core/codegen.js';
import { recursos, exportarHTML, exportarZip, exportarPython } from '../core/exporter.js';
import { gerarPython } from '../core/python.js';
import { BLOCOS } from '../core/blocks.js';

/* global __MOTOR__, __MOTOR_PY__ */
const ULTIMO = 'myvrel-ultimo';

let projeto;
let id;
let gravadoEm; // data da última gravação conhecida por esta aba
let alvo;
let aba = 'blocos';

/* ---------- salvar sozinho ---------- */
let relogioSalvar = null;
let porSalvar = false;
let fila = Promise.resolve();
let avisouFalha = false;

function esquecerPendencia() {
  clearTimeout(relogioSalvar);
  relogioSalvar = null;
  porSalvar = false;
}

function salvar() {
  esquecerPendencia();
  fila = fila.then(async () => {
    if (!id) return;
    app.editor.guardar();
    const meu = projeto;
    const feito = await armazem.gravar(id, meu, gravadoEm);
    // trocaram de projeto enquanto gravava: o id na tela já é outro
    if (meu !== projeto) return;
    if (feito.id !== id) {
      // outra aba gravou este projeto: o trabalho daqui vira uma cópia
      projeto.nome = (projeto.nome + ' (2)').slice(0, 100);
      nomeDoProjeto.value = projeto.nome;
      await armazem.gravar(feito.id, projeto, feito.atualizado).then((r) => { feito.atualizado = r.atualizado; });
    }
    ({ id, atualizado: gravadoEm } = feito);
    localStorage.setItem(ULTIMO, id);
  }).catch(async (e) => {
    console.error(e);
    porSalvar = true;
    if (!avisouFalha) {
      avisouFalha = true;
      await avisar(t.semEspaco);
    }
  });
  return fila;
}
const agendarSalvar = () => {
  porSalvar = true;
  clearTimeout(relogioSalvar);
  relogioSalvar = setTimeout(salvar, 600);
};
const salvarAgora = () => (porSalvar ? salvar() : fila);

/* ---------- palco ---------- */
const palco = (() => {
  const quadro = el('iframe', { src: 'player.html', title: t.palco, allow: 'autoplay' });
  quadro.setAttribute('sandbox', 'allow-scripts');
  let pronto = false;
  let ativo = false;
  let pendente = true;
  let relogio = null;
  let versao = 0;
  let projetoNovo = true;
  let carregada = '';

  // o que existe no projeto: atores, fantasias, sons e variáveis
  const estrutura = () => JSON.stringify([projeto.variaveis.map((v) => v.nome), [projeto.palco, ...projeto.atores].map((a) => [a.nome, a.fantasias.map((f) => f.nome), a.sons.map((s) => s.nome), a.variaveis.map((v) => v.nome)])]);

  const enviar = (m) => { if (pronto) quadro.contentWindow.postMessage(m, '*'); };

  function carregar(rodar = false) {
    clearTimeout(relogio);
    relogio = null;
    if (!pronto) return;
    app.editor.guardar();
    let codigo;
    try {
      codigo = gerarPrograma(projeto, { ids: true });
    } catch (e) {
      console.error(e);
      return;
    }
    carregada = estrutura();
    enviar({ tipo: 'carregar', versao: ++versao, manter: !projetoNovo, dados: recursos(projeto), codigo, rodar });
    projetoNovo = false;
    pendente = false;
    ativo = rodar;
  }

  // Enquanto algo roda, a mudança de blocos espera. Já apagar ou criar coisas
  // não pode esperar: o palco é recarregado e a execução para.
  function agendar() {
    pendente = true;
    clearTimeout(relogio);
    relogio = setTimeout(() => { if (!ativo || estrutura() !== carregada) carregar(); }, 200);
  }

  const trata = {
    pronto() {
      pronto = true;
      carregar();
    },
    bandeira: () => carregar(true),
    estado(m) {
      if (m.versao !== versao) return; // de um carregamento antigo
      // parado e com mudança pendente, o editor está na frente do palco
      if ((!pendente || ativo) && aplicarEstado(projeto, m.estado)) porSalvar = true;
      ativo = !!m.ativo;
      app.editor.destacar(Array.isArray(m.rodando) ? m.rodando : []);
      painelDados.atualizar();
      // rodando, o que mudou é gravado quando parar (ou ao sair da página)
      if (!ativo && porSalvar && !relogioSalvar) agendarSalvar();
      if (!ativo && pendente) agendar();
    },
    selecionar(m) {
      const a = projeto.atores.find((x) => x.nome === m.ator);
      if (a && a !== alvo) app.selecionar(a);
    },
    valor: (m) => app.editor.mostrarValor(String(m.id), String(m.valor)),
    erro: (m) => console.error('Palco:', String(m.mensagem)),
  };
  addEventListener('message', (e) => {
    if (e.source !== quadro.contentWindow || !e.data || !Object.hasOwn(trata, e.data.tipo)) return;
    trata[e.data.tipo](e.data);
  });

  return {
    quadro,
    enviar,
    agendar,
    carregar,
    reiniciar() {
      projetoNovo = true;
      enviar({ tipo: 'parar' });
      carregar();
    },
    parar() {
      enviar({ tipo: 'parar' });
    },
    alterar(mudanca) {
      if (ativo) enviar({ tipo: 'alterar', ...mudanca });
    },
    executar(bloco, idBloco) {
      app.editor.guardar();
      if (pendente && !ativo) carregar();
      const def = BLOCOS.get(bloco.type);
      const reporter = bloco.type === 'variables_get' || ['num', 'txt', 'bool'].includes(def?.forma);
      let codigo;
      try {
        codigo = gerarPilha(projeto, alvo === projeto.palco ? null : alvo.nome, bloco);
      } catch (e) {
        console.error(e);
        return;
      }
      if (!codigo) return;
      enviar({ tipo: reporter ? 'valor' : 'executar', codigo, id: idBloco });
      if (!reporter) ativo = true;
    },
  };
})();

/* ---------- ponte entre as partes ---------- */
const app = {
  projeto: () => projeto,
  alvo: () => alvo,
  confirmar,
  editor: null,
  mudou() {
    agendarSalvar();
    palco.agendar();
    painelDados.atualizar();
  },
  executarBloco: (bloco, idBloco) => palco.executar(bloco, idBloco),
  selecionar(novo, guardar = true) {
    if (guardar) app.editor.guardar();
    alvo = novo;
    app.editor.mostrar();
    desenharPaineis();
  },
  recarregarBlocos: () => app.editor.mostrar(),
  desenharPaineis: () => desenharPaineis(),
  alterarAtor(ator, props) {
    Object.assign(ator, props);
    palco.alterar({ ator: ator.nome ?? '_palco_', props });
    app.mudou();
    // sem redesenhar os dados: o foco fica onde a pessoa está digitando
    desenharAtores();
    if (aba !== 'blocos') desenharMidia(aba);
  },
};

/* ---------- tela ---------- */
const nomeDoProjeto = el('input', { className: 'nome-projeto', maxLength: 100, 'aria-label': t.nomeProjeto });
nomeDoProjeto.onchange = () => {
  projeto.nome = nomeDoProjeto.value.trim() || 'Meu projeto';
  nomeDoProjeto.value = projeto.nome;
  app.mudou();
};

const areaBlocos = el('div', { id: 'blocos' });
const areaMidia = el('div', { id: 'midia', hidden: true });
const areaDados = el('div', { id: 'dados' });
const areaAtores = el('div', { id: 'lista' });

const abas = ['blocos', 'fantasias', 'sons'].map((nome) => el('button', { type: 'button', role: 'tab', onclick: () => abrirAba(nome) }, t[nome]));

const logo = el('span', { className: 'logo' });
logo.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M3 9a4 4 0 0 1 4-4h4l3 4h5l3-4h6a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4h-6l-3 4h-5l-3-4H7a4 4 0 0 1-4-4z" fill="#E36359"/></svg>';

const painelPalco = el('section', { className: 'lado' },
  el('div', { className: 'palco-quadro' },
    botaoIcone('telaCheia', t.telaCheia, () => {
      document.body.classList.toggle('cheia');
      app.editor.redimensionar();
    }, 'botao-icone cheia-botao'),
    palco.quadro),
  areaDados,
  areaAtores);

document.body.append(
  el('header', {},
    el('h1', {}, logo, 'Myvrel Logic'),
    nomeDoProjeto,
    el('nav', {},
      botaoIcone('novo', t.projetoNovo, criarNovo),
      botaoIcone('projetos', t.meusProjetos, mostrarProjetos),
      botaoIcone('abrir', t.abrirArquivo, abrirArquivo),
      botaoIcone('salvar', t.salvarArquivo, salvarArquivo),
      botaoIcone('codigo', t.codigo, mostrarCodigo))),
  el('main', {},
    el('section', { className: 'oficina' },
      el('div', { className: 'abas', role: 'tablist' }, abas),
      el('div', { className: 'conteudo' }, areaBlocos, areaMidia)),
    painelPalco));

const desenharAtores = painelDeAtores(app, areaAtores);
const painelDados = painelDeDados(app, areaDados);
const desenharMidia = painelDeMidia(app, areaMidia);

function desenharPaineis() {
  desenharAtores();
  painelDados.desenhar();
  abas[1].textContent = alvo === projeto.palco ? t.cenarios : t.fantasias;
  if (aba !== 'blocos') desenharMidia(aba);
}

function abrirAba(nome) {
  aba = nome;
  areaBlocos.style.visibility = nome === 'blocos' ? '' : 'hidden';
  areaMidia.hidden = nome === 'blocos';
  abas.forEach((b, i) => b.setAttribute('aria-selected', String(['blocos', 'fantasias', 'sons'][i] === nome)));
  if (nome === 'blocos') app.editor.atualizarPaleta();
  else desenharMidia(nome);
}

/* ---------- projetos ---------- */
function usar(novo, doId, atualizado) {
  esquecerPendencia();
  projeto = novo;
  id = doId;
  gravadoEm = atualizado;
  alvo = projeto.atores[0] || projeto.palco;
  nomeDoProjeto.value = projeto.nome;
  app.editor.mostrar();
  desenharPaineis();
  abrirAba('blocos');
  palco.reiniciar();
  localStorage.setItem(ULTIMO, id);
}

async function abrirDoNavegador(qual) {
  const dados = await armazem.ler(qual.id);
  try {
    const projetoSalvo = validarProjeto(dados);
    conferirBlocos(projetoSalvo);
    usar(projetoSalvo, qual.id, qual.atualizado);
    return true;
  } catch (e) {
    await avisar(t.arquivoInvalido + (e instanceof ErroProjeto ? e.message : ''));
    return false;
  }
}

async function comecar(novo) {
  usar(novo, novoId(), undefined);
  await salvar();
  navigator.storage?.persist?.().catch(() => {});
}

async function criarNovo() {
  await salvarAgora();
  const nomes = (await armazem.listar()).map((p) => p.nome);
  await comecar(novoProjeto(nomeUnico('Meu projeto', nomes)));
}

async function mostrarProjetos() {
  await salvarAgora();
  const lista = el('ul', { className: 'projetos' });
  let fechar;
  async function preencher() {
    const todos = await armazem.listar();
    lista.replaceChildren(...todos.map((p) => el('li', { className: p.id === id ? 'selecionado' : '' },
      el('button', { type: 'button', className: 'abrir', onclick: async () => {
        if (p.id !== id) {
          await salvarAgora();
          if (!(await abrirDoNavegador(p))) return;
        }
        fechar();
      } },
        el('strong', {}, p.nome), el('small', {}, new Date(p.atualizado).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }))),
      botaoIcone('duplicar', t.duplicar, async () => {
        const dados = await armazem.ler(p.id);
        const nome = nomeUnico(p.nome, todos.map((x) => x.nome));
        await armazem.gravar(novoId(), { ...dados, nome });
        preencher();
      }),
      botaoIcone('apagar', t.apagar, async () => {
        if (!(await confirmar(t.apagarConfirma(p.nome)))) return;
        const aberto = p.id === id;
        if (aberto) {
          // nada pode gravar de novo o projeto que está sendo apagado
          id = null;
          esquecerPendencia();
          palco.parar();
        }
        await fila;
        await armazem.apagar(p.id);
        if (!aberto) return preencher();
        const resto = (await armazem.listar())[0];
        if (!resto || !(await abrirDoNavegador(resto))) await comecar(novoProjeto());
        fechar();
      }))));
  }
  await preencher();
  await abrirJanela(t.meusProjetos, lista, [], { aoCriar: (f) => { fechar = f; } });
}

async function salvarArquivo() {
  app.editor.guardar();
  try {
    baixar(nomeDeArquivo(projeto.nome) + '.myvrellogic', await serializar(projeto), 'application/octet-stream');
  } catch (e) {
    if (!(e instanceof ErroProjeto)) throw e;
    await avisar(t.projetoGrande);
  }
}

async function abrirArquivo() {
  // no tablet o filtro por extensão própria pode deixar o arquivo cinza
  const arquivo = await escolherArquivo(matchMedia('(pointer: coarse)').matches ? '' : '.myvrellogic');
  if (!arquivo) return;
  try {
    if (arquivo.size > MAX_ARQUIVO) throw new ErroProjeto(t.grandeDemais);
    const novo = await desserializar(new Uint8Array(await arquivo.arrayBuffer()));
    // confere se os blocos montam de verdade antes de guardar
    conferirBlocos(novo);
    gerarPrograma(novo);
    await salvarAgora();
    await comecar(novo);
  } catch (e) {
    console.error(e);
    await avisar(t.arquivoInvalido + (e instanceof ErroProjeto ? e.message : ''));
  }
}

async function mostrarCodigo() {
  app.editor.guardar();
  const codigos = { js: gerarPrograma(projeto), python: gerarPython(projeto) };
  const texto = el('code', {}, codigos.js);
  const pre = el('pre', { tabIndex: 0 }, texto);
  const copiar = { texto: t.copiar };
  const botaoCopiar = () => document.querySelector('dialog footer button');
  const linguagens = [['js', 'JavaScript'], ['python', 'Python']].map(([id, nome]) => el('button', {
    type: 'button', role: 'tab', 'aria-selected': String(id === 'js'),
    onclick: (e) => {
      for (const b of linguagens) b.setAttribute('aria-selected', String(b === e.currentTarget));
      texto.textContent = codigos[id];
      pre.scrollTop = pre.scrollLeft = 0;
      botaoCopiar().textContent = t.copiar;
      for (const b of document.querySelectorAll('dialog footer [data-grupo]')) b.hidden = b.dataset.grupo !== id;
    },
  }, nome));
  copiar.fazer = async () => {
    try {
      await navigator.clipboard.writeText(texto.textContent);
    } catch {
      // sem HTTPS não há área de transferência: deixa o código selecionado
      return getSelection().selectAllChildren(pre);
    }
    botaoCopiar().textContent = t.copiado;
  };
  const nome = nomeDeArquivo(projeto.nome);
  const baixarPython = async () => {
    const midias = await midiasParaPython(projeto);
    baixar(nome + '-python.zip', exportarPython(projeto, __MOTOR_PY__, midias), 'application/zip');
  };
  await abrirJanela(t.codigo, [el('div', { className: 'abas', role: 'tablist' }, linguagens), pre], [
    copiar,
    { texto: t.baixarJs, grupo: 'js', fazer: () => baixar(nome + '-javascript.zip', exportarZip(projeto, __MOTOR__), 'application/zip') },
    { texto: t.baixarHtml, grupo: 'js', fazer: () => baixar(nome + '.html', exportarHTML(projeto, __MOTOR__), 'text/html') },
    { texto: t.baixarPython, grupo: 'python', oculto: true, fazer: baixarPython },
  ], { larga: true });
}

/* ---------- teclado e saída ---------- */
const TECLAS = { ' ': 'espaco', ArrowUp: 'cima', ArrowDown: 'baixo', ArrowLeft: 'esquerda', ArrowRight: 'direita', Enter: 'enter' };
for (const tipo of ['keydown', 'keyup']) {
  addEventListener(tipo, (e) => {
    const abaixada = tipo === 'keydown';
    const nome = TECLAS[e.key] || (/^[a-z0-9]$/i.test(e.key) ? e.key.toLowerCase() : null);
    if (!nome) return;
    if (abaixada) {
      const em = (s) => e.target.closest?.(s);
      if (e.ctrlKey || e.metaKey || e.altKey || em('input, textarea, select, dialog, .blocklyWidgetDiv, .blocklyDropDownDiv')) return;
      // num botão, Enter e espaço apertam o botão
      if ((nome === 'enter' || nome === 'espaco') && em('button')) return;
    }
    palco.enviar({ tipo: 'tecla', nome, abaixada });
  });
}
addEventListener('blur', () => palco.enviar({ tipo: 'soltar' }));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') salvarAgora(); });
addEventListener('pagehide', salvarAgora);

async function iniciar() {
  projeto = novoProjeto();
  alvo = projeto.atores[0];
  app.editor = criarEditor(areaBlocos, app);
  new ResizeObserver(() => app.editor.redimensionar()).observe(areaBlocos);
  // ao girar o tablet, os blocos voltam para o meio em vez de sumir atrás do menu
  matchMedia('(orientation: portrait)').addEventListener('change', () => requestAnimationFrame(app.editor.centralizar));
  let aberto = false;
  try {
    const todos = await armazem.listar();
    const ultimo = todos.find((p) => p.id === localStorage.getItem(ULTIMO)) || todos[0];
    if (ultimo) aberto = await abrirDoNavegador(ultimo);
  } catch (e) {
    console.error(e);
  }
  if (!aberto) await comecar(novoProjeto());
  document.body.classList.add('pronto');
}
iniciar();
