// SPDX-License-Identifier: AGPL-3.0-only
// Lista de atores, dados do ator selecionado, fantasias e sons.
import { el, botaoIcone, icone } from './dom.js';
import { abrirJanela, avisar, confirmar, cheio } from './dialogs.js';
import { escolherArquivo, fantasiaDeArquivo, somDeArquivo } from './media.js';
import { editarDesenho } from './pintor.js';
import { editarSom } from './editor-som.js';
import { ui as t, menus } from './i18n/pt-BR.js';
import { ATORES, CENARIOS, SONS } from '../core/biblioteca.js';
import { novoAtor, nomeUnico, renomearReferencias, novoId, LIMITES } from '../core/project.js';

const miniatura = (f) => el('img', { src: f?.dados || '', alt: '', draggable: false });
const nomes = (lista) => lista.map((x) => x.nome);
const MENUS_DE_ATOR = ['alvoMover', 'alvoApontar', 'alvoTocar', 'alvoDistancia', 'alvoClone', 'objeto'];
const nomeValido = (n) => n.trim() && !n.startsWith('_') && !n.includes('\n');

/* ---------- biblioteca ---------- */
// Resolve com o item escolhido, { arquivo } ou null.
function escolherDaBiblioteca(titulo, itens, ver, accept) {
  let fechar;
  const grade = el('div', { className: 'grade' }, itens.map((item) =>
    el('button', { type: 'button', className: 'cartao', onclick: () => fechar(item) }, ver(item), el('span', {}, item.nome))));
  // o seletor de arquivos precisa abrir dentro do próprio clique
  const enviar = () => escolherArquivo(accept).then((arquivo) => fechar(arquivo ? { arquivo } : null));
  return abrirJanela(titulo, grade, [{ texto: t.enviar, fazer: enviar }], { larga: true, aoCriar: (f) => { fechar = f; } });
}

async function converter(arquivo, como) {
  try {
    return await como(arquivo);
  } catch (e) {
    await avisar(e.message);
    return null;
  }
}

/* ---------- atores ---------- */
export function painelDeAtores(app, raiz) {
  async function adicionar() {
    if (cheio(app.projeto().atores, LIMITES.atores)) return;
    const itens = ATORES.map((a) => ({ nome: a.nome, fantasias: a.fantasias() }));
    const escolha = await escolherDaBiblioteca(t.adicionarAtor, itens, (i) => miniatura(i.fantasias[0]), 'image/*');
    if (!escolha) return;
    let ator;
    if (escolha.arquivo) {
      const f = await converter(escolha.arquivo, (a) => fantasiaDeArquivo(a, false));
      if (!f) return;
      ator = novoAtor(f.nome, [f]);
    } else ator = novoAtor(escolha.nome, escolha.fantasias, [SONS[0].criar()]);
    const p = app.projeto();
    ator.nome = nomeUnico(nomeValido(ator.nome) ? ator.nome : 'Ator', nomes(p.atores));
    ator.x = Math.round(Math.random() * 200 - 100);
    ator.y = Math.round(Math.random() * 140 - 70);
    p.atores.push(ator);
    app.selecionar(ator);
    app.mudou();
  }

  function duplicar(ator) {
    const p = app.projeto();
    if (cheio(p.atores, LIMITES.atores)) return;
    app.editor.guardar();
    const copia = structuredClone(ator);
    copia.nome = nomeUnico(ator.nome, nomes(p.atores));
    copia.x += 20;
    copia.y -= 20;
    for (const v of copia.variaveis) {
      const novo = novoId();
      copia.blocos = JSON.parse(JSON.stringify(copia.blocos).replaceAll(JSON.stringify(v.id), JSON.stringify(novo)));
      v.id = novo;
    }
    p.atores.splice(p.atores.indexOf(ator) + 1, 0, copia);
    app.selecionar(copia);
    app.mudou();
  }

  async function remover(ator) {
    if (!(await confirmar(t.apagarConfirma(ator.nome)))) return;
    const p = app.projeto();
    const i = p.atores.indexOf(ator);
    if (i < 0) return;
    p.atores.splice(i, 1);
    if (app.alvo() === ator) app.selecionar(p.atores[Math.min(i, p.atores.length - 1)] || p.palco, false);
    else app.desenharPaineis();
    app.mudou();
  }

  return function desenhar() {
    const p = app.projeto();
    const cartoes = p.atores.map((a) => el('div', { className: 'ator' + (a === app.alvo() ? ' selecionado' : '') },
      el('button', { type: 'button', className: 'cartao', 'aria-pressed': String(a === app.alvo()), onclick: () => app.selecionar(a) },
        miniatura(a.fantasias[a.fantasia]), el('span', {}, a.nome)),
      a === app.alvo() ? el('div', { className: 'acoes' },
        botaoIcone('duplicar', t.duplicar, () => duplicar(a)),
        botaoIcone('apagar', t.apagar, () => remover(a))) : null));
    const mais = botaoIcone('novo', t.adicionarAtor, adicionar, 'mais');
    const palco = el('button', { type: 'button', className: 'cartao palco' + (app.alvo() === p.palco ? ' selecionado' : ''), onclick: () => app.selecionar(p.palco) },
      miniatura(p.palco.fantasias[p.palco.fantasia]), el('span', {}, t.palco));
    raiz.replaceChildren(el('div', { className: 'atores' }, cartoes, mais), palco);
  };
}

/* ---------- dados do ator ---------- */
export function painelDeDados(app, raiz) {
  let campos = null;
  let de = null;

  const numero = (rotulo, chave) => {
    const input = el('input', { type: 'number', step: 'any', 'aria-label': rotulo });
    input.onchange = () => {
      const v = Number(input.value);
      if (input.value === '' || !Number.isFinite(v)) return atualizar();
      const limites = chave === 'tamanho' ? [5, 1000] : chave === 'direcao' ? [-360, 360] : [-10000, 10000];
      app.alterarAtor(de, { [chave]: Math.min(limites[1], Math.max(limites[0], v)) });
    };
    return input;
  };

  function renomear(input) {
    const p = app.projeto();
    const novo = input.value.trim();
    if (novo === de.nome) return;
    if (!nomeValido(novo) || p.atores.some((a) => a !== de && a.nome === novo)) {
      input.value = de.nome;
      return void avisar(t.nomeEmUso);
    }
    app.editor.guardar();
    renomearReferencias(p, MENUS_DE_ATOR, de.nome, novo);
    de.nome = novo;
    app.selecionar(de, false);
    app.mudou();
  }

  function atualizar() {
    const a = app.alvo();
    if (!campos || a !== de) return;
    for (const [chave, input] of Object.entries(campos)) {
      if (document.activeElement === input) continue;
      if (chave === 'visivel') {
        input.replaceChildren(icone(a.visivel ? 'olho' : 'olhoNao'));
        input.setAttribute('aria-pressed', String(a.visivel));
      } else if (chave === 'nome' || chave === 'rotacao') input.value = a[chave];
      else input.value = Math.round(a[chave] * 100) / 100;
    }
  }

  function desenhar() {
    const a = app.alvo();
    de = a;
    if (a === app.projeto().palco) {
      campos = null;
      raiz.hidden = true;
      return;
    }
    raiz.hidden = false;
    const nome = el('input', { className: 'nome-ator', maxLength: 60, 'aria-label': t.nome });
    nome.onchange = () => renomear(nome);
    const visivel = el('button', { type: 'button', className: 'botao-icone', title: t.visivel, 'aria-label': t.visivel, onclick: () => app.alterarAtor(de, { visivel: !de.visivel }) });
    const rotacao = el('select', { 'aria-label': t.rotacao }, Object.entries(menus.rotacao).map(([v, r]) => el('option', { value: v }, r)));
    rotacao.onchange = () => app.alterarAtor(de, { rotacao: rotacao.value });
    campos = { nome, x: numero('x', 'x'), y: numero('y', 'y'), visivel, tamanho: numero(t.tamanho, 'tamanho'), direcao: numero(t.direcao, 'direcao'), rotacao };
    const com = (rotulo, input) => el('label', {}, el('span', {}, rotulo), input);
    raiz.replaceChildren(nome, com('x', campos.x), com('y', campos.y), visivel, com(t.tamanho, campos.tamanho), com(t.direcao, campos.direcao), rotacao);
    atualizar();
  }

  return { desenhar, atualizar };
}

/* ---------- fantasias / cenários e sons ---------- */
export function painelDeMidia(app, raiz) {
  const ehPalco = () => app.alvo() === app.projeto().palco;
  const menusDeFantasia = () => (ehPalco() ? ['cenario', 'cenarioMudar'] : ['fantasia']);
  const alvosDoMenu = () => (ehPalco() ? undefined : [app.alvo()]);

  function mudou() {
    app.mudou();
    app.desenharPaineis();
  }

  function renomear(lista, item, input, menusAfetados, alvos) {
    const novo = input.value.trim();
    if (!novo || novo === item.nome) return void (input.value = item.nome);
    const final = nomeUnico(novo, nomes(lista.filter((x) => x !== item)));
    app.editor.guardar();
    renomearReferencias(app.projeto(), menusAfetados, item.nome, final, alvos);
    item.nome = final;
    app.recarregarBlocos();
    mudou();
  }

  function adicionarItem(lista, item) {
    item.nome = nomeUnico(item.nome, nomes(lista));
    lista.push(item);
  }

  async function adicionarFantasia() {
    const alvo = app.alvo();
    if (cheio(alvo.fantasias, LIMITES.fantasias)) return;
    const palco = ehPalco();
    const itens = palco ? CENARIOS.map((c) => c()) : ATORES.flatMap((a) => a.fantasias().map((f) => ({ ...f, nome: a.fantasias().length > 1 ? `${a.nome} ${f.nome}` : a.nome })));
    let f = await escolherDaBiblioteca(palco ? t.cenarios : t.fantasias, itens, miniatura, 'image/*');
    if (f?.arquivo) f = await converter(f.arquivo, (a) => fantasiaDeArquivo(a, palco));
    if (!f) return;
    adicionarItem(alvo.fantasias, { ...f });
    alvo.fantasia = alvo.fantasias.length - 1;
    mudou();
  }

  async function adicionarSom() {
    const alvo = app.alvo();
    if (cheio(alvo.sons, LIMITES.sons)) return;
    const itens = SONS.map((s) => s.criar());
    let s = await escolherDaBiblioteca(t.sons, itens, () => icone('tocar'), 'audio/*');
    if (s?.arquivo) s = await converter(s.arquivo, somDeArquivo);
    if (!s) return;
    adicionarItem(alvo.sons, s);
    mudou();
  }

  // sem fantasia: desenho novo; com fantasia: muda a que está na posição i
  async function desenharFantasia(i) {
    const alvo = app.alvo();
    const palco = ehPalco();
    if (i === undefined && cheio(alvo.fantasias, LIMITES.fantasias)) return;
    const antiga = i === undefined ? null : alvo.fantasias[i];
    const nome = antiga?.nome || nomeUnico(palco ? t.cenario : t.fantasia, nomes(alvo.fantasias));
    const nova = await editarDesenho({ fantasia: antiga, cenario: palco, nome });
    if (!nova) return;
    if (antiga) Object.assign(antiga, nova);
    else {
      alvo.fantasias.push(nova);
      alvo.fantasia = alvo.fantasias.length - 1;
    }
    mudou();
  }

  function fantasias() {
    const alvo = app.alvo();
    const lista = alvo.fantasias;
    const itens = lista.map((f, i) => {
      const nome = el('input', { value: f.nome, maxLength: 60, 'aria-label': t.nome });
      nome.onchange = () => renomear(lista, f, nome, menusDeFantasia(), alvosDoMenu());
      const trocar = (j) => {
        const atual = lista[alvo.fantasia];
        [lista[i], lista[j]] = [lista[j], lista[i]];
        alvo.fantasia = lista.indexOf(atual);
        mudou();
      };
      return el('li', { className: i === alvo.fantasia ? 'selecionado' : '' },
        el('button', { type: 'button', className: 'previa', 'aria-label': f.nome, onclick: () => app.alterarAtor(alvo, { fantasia: i }) }, miniatura(f)),
        nome,
        botaoIcone('lapis', t.editar, () => desenharFantasia(i)),
        i > 0 ? botaoIcone('cima', t.subir, () => trocar(i - 1)) : null,
        i < lista.length - 1 ? botaoIcone('baixo', t.descer, () => trocar(i + 1)) : null,
        botaoIcone('duplicar', t.duplicar, () => { if (!cheio(lista, LIMITES.fantasias)) { adicionarItem(lista, { ...f }); mudou(); } }),
        botaoIcone('apagar', t.apagar, () => {
          if (lista.length === 1) return void avisar(t.ultimaFantasia);
          lista.splice(i, 1);
          if (alvo.fantasia >= i && alvo.fantasia > 0) alvo.fantasia--;
          mudou();
        }));
    });
    return [el('ul', { className: 'midias' }, itens), el('div', { className: 'novos' },
      botaoIcone('novo', ehPalco() ? t.cenarios : t.fantasias, adicionarFantasia, 'mais'),
      botaoIcone('pincel', t.desenhar, () => desenharFantasia(), 'mais'))];
  }

  // sem posição: som novo; com posição: muda o que está nela
  async function mexerNoSom(i) {
    const alvo = app.alvo();
    if (i === undefined && cheio(alvo.sons, LIMITES.sons)) return;
    const antigo = i === undefined ? null : alvo.sons[i];
    const nome = antigo?.nome || nomeUnico(t.som, nomes(alvo.sons));
    const novo = await editarSom({ som: antigo, nome });
    if (!novo) return;
    if (antigo) Object.assign(antigo, novo);
    else alvo.sons.push(novo);
    mudou();
  }

  function sons() {
    const alvo = app.alvo();
    const itens = alvo.sons.map((s, i) => {
      const nome = el('input', { value: s.nome, maxLength: 60, 'aria-label': t.nome });
      nome.onchange = () => renomear(alvo.sons, s, nome, ['som'], [alvo]);
      return el('li', {},
        botaoIcone('tocar', t.tocar, () => new Audio(s.dados).play().catch(() => avisar(t.midiaInvalida)), 'previa'),
        nome,
        botaoIcone('lapis', t.editar, () => mexerNoSom(i)),
        botaoIcone('apagar', t.apagar, () => { alvo.sons.splice(i, 1); mudou(); }));
    });
    return [el('ul', { className: 'midias' }, itens), el('div', { className: 'novos' },
      botaoIcone('novo', t.sons, adicionarSom, 'mais'),
      botaoIcone('microfone', t.gravarSom, () => mexerNoSom(), 'mais'))];
  }

  return function desenhar(aba) {
    raiz.replaceChildren(...(aba === 'fantasias' ? fantasias() : aba === 'sons' ? sons() : []));
  };
}
