// SPDX-License-Identifier: AGPL-3.0-only
// Editor de desenho. Como no Scratch, não há "salvar": o que estiver na tela ao
// fechar é o que fica (há desfazer e refazer lá dentro).
import { el, botaoIcone } from './dom.js';
import { abrirJanela } from './dialogs.js';
import { carregarImagem } from './media.js';
import { ui as t, desenho as nomes } from './i18n/pt-BR.js';
import { preencher, caixaOpaca, telaDaFantasia, recorte } from '../core/pintura.js';

const CORES = ['#1E2422', '#FFFFFF', '#D3D3D3', '#E36359', '#F2B705', '#058E65', '#2F80ED', '#8E44AD', '#8D5524', '#F4A6C0'];
const FERRAMENTAS = ['pincel', 'borracha', 'balde', 'linha', 'retangulo', 'elipse', 'texto', 'gotas', 'selecionar'];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const novaTela = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
let escolha = { ferramenta: 'pincel', cor: CORES[0], tamanho: 6, cheio: true }; // lembrada entre aberturas

// Devolve a fantasia desenhada, ou null se nada mudou.
export async function editarDesenho({ fantasia, cenario, nome }) {
  const tela = telaDaFantasia(fantasia);
  const largura = tela.largura * 2;
  const altura = tela.altura * 2;
  const base = novaTela(largura, altura);
  const cima = novaTela(largura, altura); // prévias e a seleção flutuante
  const ctx = base.getContext('2d', { willReadFrequently: true });
  const previa = cima.getContext('2d');
  if (fantasia) {
    const img = await carregarImagem(fantasia.dados);
    ctx.drawImage(img, tela.x * 2, tela.y * 2, fantasia.w * 2, fantasia.h * 2);
  }

  /* ---------- histórico ---------- */
  const limite = Math.max(8, Math.floor(100e6 / (largura * altura * 4)));
  const passado = [];
  const futuro = [];
  let esqueceu = false;
  const foto = () => ctx.getImageData(0, 0, largura, altura);
  function marcar(antes = foto()) {
    passado.push(antes);
    if (passado.length > limite) {
      passado.shift();
      esqueceu = true;
    }
    futuro.length = 0;
  }
  function voltar(de, para) {
    soltar();
    if (!de.length) return;
    para.push(foto());
    ctx.putImageData(de.pop(), 0, 0);
  }

  /* ---------- seleção ---------- */
  let selecao = null; // { img, x, y }
  function mostrarSelecao() {
    previa.clearRect(0, 0, largura, altura);
    if (!selecao) return;
    previa.drawImage(selecao.img, selecao.x, selecao.y);
    previa.save();
    previa.setLineDash([10, 8]);
    previa.lineWidth = 2;
    previa.strokeStyle = '#2F80ED';
    previa.strokeRect(selecao.x, selecao.y, selecao.img.width, selecao.img.height);
    previa.restore();
  }
  function soltar() {
    if (selecao) ctx.drawImage(selecao.img, selecao.x, selecao.y);
    selecao = null;
    mostrarSelecao();
  }
  function levantar(x, y, w, h) {
    marcar();
    const img = novaTela(w, h);
    img.getContext('2d').drawImage(base, x, y, w, h, 0, 0, w, h);
    ctx.clearRect(x, y, w, h);
    selecao = { img, x, y };
    mostrarSelecao();
  }
  function apagarSelecao() {
    if (!selecao) return false;
    selecao = null;
    mostrarSelecao();
    return true;
  }

  /* ---------- ações ---------- */
  function virar(horizontal) {
    const origem = selecao ? selecao.img : base;
    const copia = novaTela(origem.width, origem.height);
    const c = copia.getContext('2d');
    c.translate(horizontal ? copia.width : 0, horizontal ? 0 : copia.height);
    c.scale(horizontal ? -1 : 1, horizontal ? 1 : -1);
    c.drawImage(origem, 0, 0);
    if (selecao) {
      selecao.img = copia;
      return mostrarSelecao();
    }
    marcar();
    ctx.clearRect(0, 0, largura, altura);
    ctx.drawImage(copia, 0, 0);
  }
  function limpar() {
    if (apagarSelecao()) return;
    marcar();
    ctx.clearRect(0, 0, largura, altura);
  }

  /* ---------- desenho com o dedo ou o mouse ---------- */
  function estilo(c) {
    c.lineCap = c.lineJoin = 'round';
    c.lineWidth = escolha.tamanho * 2;
    c.strokeStyle = c.fillStyle = escolha.cor;
  }
  function forma(c, a, b) {
    estilo(c);
    c.beginPath();
    if (escolha.ferramenta === 'linha') {
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      return c.stroke();
    }
    if (escolha.ferramenta === 'retangulo') c.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    else c.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2);
    if (escolha.cheio) c.fill();
    else c.stroke();
  }

  function escrever(ponto) {
    const campo = el('input', { className: 'pintor-texto', maxLength: 100, 'aria-label': t.texto });
    campo.style.left = `${(ponto.x / largura) * 100}%`;
    campo.style.top = `${(ponto.y / altura) * 100}%`;
    let pronto = false;
    const terminar = (vale) => {
      if (pronto) return;
      pronto = true;
      campo.remove();
      if (!vale || !campo.value.trim()) return;
      marcar();
      estilo(ctx);
      ctx.font = `700 ${Math.max(24, escolha.tamanho * 6)}px system-ui, sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillText(campo.value, ponto.x, ponto.y);
    };
    campo.onkeydown = (e) => {
      if (e.key !== 'Enter' && e.key !== 'Escape') return;
      e.preventDefault(); // não fecha a janela
      e.stopPropagation();
      terminar(e.key === 'Enter');
    };
    campo.onblur = () => terminar(true);
    papel.append(campo);
    campo.focus();
  }

  let gesto = null;
  const pontoDe = (e) => {
    const r = cima.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * largura) / r.width, y: ((e.clientY - r.top) * altura) / r.height };
  };
  cima.onpointerdown = (e) => {
    if (gesto || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    document.activeElement?.blur?.();
    const p = pontoDe(e);
    const f = escolha.ferramenta;
    if (f === 'texto') return escrever(p);
    if (f === 'balde') {
      const dados = foto();
      const antes = foto();
      if (preencher(dados.data, largura, altura, p.x, p.y, [...rgb(escolha.cor), 255])) {
        marcar(antes);
        ctx.putImageData(dados, 0, 0);
      }
      return;
    }
    if (f === 'gotas') {
      const [r, g, b, a] = ctx.getImageData(Math.floor(p.x), Math.floor(p.y), 1, 1).data;
      if (a) escolherCor('#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''));
      return;
    }
    cima.setPointerCapture(e.pointerId);
    gesto = { id: e.pointerId, inicio: p, ultimo: p };
    if (f === 'selecionar') {
      const s = selecao;
      if (s && p.x >= s.x && p.y >= s.y && p.x <= s.x + s.img.width && p.y <= s.y + s.img.height) gesto.mover = { x: p.x - s.x, y: p.y - s.y };
      else soltar();
    } else if (f === 'pincel' || f === 'borracha') {
      marcar();
      ctx.save();
      estilo(ctx);
      if (f === 'borracha') ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(p.x, p.y, escolha.tamanho, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };
  cima.onpointermove = (e) => {
    if (gesto?.id !== e.pointerId) return;
    const p = pontoDe(e);
    const f = escolha.ferramenta;
    if (f === 'pincel' || f === 'borracha') {
      ctx.save();
      estilo(ctx);
      if (f === 'borracha') ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.moveTo(gesto.ultimo.x, gesto.ultimo.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.restore();
    } else if (f === 'selecionar') {
      if (gesto.mover) {
        selecao.x = Math.round(p.x - gesto.mover.x);
        selecao.y = Math.round(p.y - gesto.mover.y);
        mostrarSelecao();
      } else {
        previa.clearRect(0, 0, largura, altura);
        previa.save();
        previa.setLineDash([10, 8]);
        previa.lineWidth = 2;
        previa.strokeStyle = '#2F80ED';
        previa.strokeRect(gesto.inicio.x, gesto.inicio.y, p.x - gesto.inicio.x, p.y - gesto.inicio.y);
        previa.restore();
      }
    } else {
      previa.clearRect(0, 0, largura, altura);
      forma(previa, gesto.inicio, p);
    }
    gesto.ultimo = p;
  };
  cima.onpointerup = cima.onpointercancel = (e) => {
    if (gesto?.id !== e.pointerId) return;
    const { inicio, ultimo, mover } = gesto;
    gesto = null;
    const f = escolha.ferramenta;
    if (f === 'selecionar' && !mover) {
      const x = Math.max(0, Math.round(Math.min(inicio.x, ultimo.x)));
      const y = Math.max(0, Math.round(Math.min(inicio.y, ultimo.y)));
      const w = Math.min(largura, Math.round(Math.max(inicio.x, ultimo.x))) - x;
      const h = Math.min(altura, Math.round(Math.max(inicio.y, ultimo.y))) - y;
      if (w > 3 && h > 3) levantar(x, y, w, h);
      else previa.clearRect(0, 0, largura, altura);
    } else if (['linha', 'retangulo', 'elipse'].includes(f)) {
      previa.clearRect(0, 0, largura, altura);
      if (inicio.x === ultimo.x && inicio.y === ultimo.y) return;
      marcar();
      forma(ctx, inicio, ultimo);
    }
  };

  /* ---------- janela ---------- */
  const ferramentas = FERRAMENTAS.map((f) => {
    const b = botaoIcone(f, nomes[f], () => {
      soltar();
      escolha.ferramenta = f;
      marcarFerramenta();
    });
    b.dataset.ferramenta = f;
    return b;
  });
  const marcarFerramenta = () => ferramentas.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ferramenta === escolha.ferramenta)));
  const amostras = CORES.map((c) => el('button', { type: 'button', className: 'amostra', title: c, 'aria-label': `${t.cor} ${c}`, onclick: () => escolherCor(c) }));
  amostras.forEach((a, i) => { a.style.background = CORES[i]; });
  const livre = el('input', { type: 'color', className: 'amostra', title: t.outraCor, 'aria-label': t.outraCor });
  livre.oninput = () => escolherCor(livre.value);
  function escolherCor(c) {
    escolha.cor = c.toUpperCase();
    livre.value = c.toLowerCase();
    amostras.forEach((a, i) => a.setAttribute('aria-pressed', String(CORES[i] === escolha.cor)));
  }
  const tamanho = el('input', { type: 'range', min: 1, max: 40, value: escolha.tamanho, 'aria-label': t.espessura });
  tamanho.oninput = () => { escolha.tamanho = Number(tamanho.value); };
  const cheio = el('input', { type: 'checkbox', checked: escolha.cheio });
  cheio.onchange = () => { escolha.cheio = cheio.checked; };

  const papel = el('div', { className: 'papel' + (cenario ? '' : ' com-centro') }, base, cima);
  const area = el('div', { className: 'area-papel' }, papel);
  const ajustar = () => {
    const k = Math.min(area.clientWidth / largura, area.clientHeight / altura);
    papel.style.width = `${Math.floor(largura * k)}px`;
    papel.style.height = `${Math.floor(altura * k)}px`;
  };
  const observador = new ResizeObserver(ajustar);

  const teclas = (e) => {
    if (e.target.matches('input.pintor-texto')) return;
    const tecla = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (tecla === 'z' || tecla === 'y')) {
      e.preventDefault();
      if (tecla === 'y' || e.shiftKey) voltar(futuro, passado);
      else voltar(passado, futuro);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && apagarSelecao()) e.preventDefault();
  };

  const corpo = el('div', { className: 'pintor' },
    el('div', { className: 'pintor-barra' },
      botaoIcone('desfazer', nomes.desfazer, () => voltar(passado, futuro)),
      botaoIcone('refazer', nomes.refazer, () => voltar(futuro, passado)),
      botaoIcone('virarH', nomes.virarH, () => virar(true)),
      botaoIcone('virarV', nomes.virarV, () => virar(false)),
      botaoIcone('apagar', nomes.limpar, limpar),
      el('span', { className: 'cores' }, amostras, livre),
      el('label', {}, el('span', {}, t.espessura), tamanho),
      el('label', {}, cheio, el('span', {}, t.preenchido))),
    el('div', { className: 'pintor-meio' }, el('div', { className: 'ferramentas' }, ferramentas), area));

  marcarFerramenta();
  escolherCor(escolha.cor);
  await abrirJanela(nome, corpo, [{ texto: t.pronto, principal: true }], {
    classe: 'editor',
    aoCriar: () => {
      observador.observe(area);
      area.closest('dialog').addEventListener('keydown', teclas);
    },
  });
  observador.disconnect();
  soltar();

  if (!passado.length && !esqueceu) return null;
  if (cenario) return { nome, dados: base.toDataURL('image/png'), w: tela.largura, h: tela.altura, cx: tela.largura / 2, cy: tela.altura / 2 };
  const caixa = caixaOpaca(foto().data, largura, altura);
  if (!caixa && !fantasia) return null; // desenho novo que continuou vazio
  const r = recorte(caixa, largura, altura);
  const fim = novaTela(r.w, r.h);
  fim.getContext('2d').drawImage(base, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
  return { nome, dados: fim.toDataURL('image/png'), ...r.fantasia };
}
