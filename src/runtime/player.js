// SPDX-License-Identifier: AGPL-3.0-only
// Exceção para projetos exportados: ver EXCECAO-EXPORTACAO.md
// Palco: liga o motor à tela. Vira "motor.js" nos projetos exportados.
import { criarMotor } from './engine.js';
import { criarDesenho } from './render.js';
import { criarAudio } from './audio.js';

const CSS = `
html,body{margin:0;height:100%;overflow:hidden;background:transparent;font-family:system-ui,sans-serif}
.mv{display:flex;flex-direction:column;height:100%;gap:6px}
.mv-barra{display:flex;gap:6px}
.mv button{display:grid;place-items:center;width:44px;height:36px;border:0;border-radius:10px;background:#fff;cursor:pointer}
.mv button:focus-visible,.mv input:focus-visible{outline:3px solid #1E2422;outline-offset:-3px}
.mv button.ativo{background:#cfe9df}
.mv-area{flex:1;min-height:0;display:flex;align-items:flex-start;justify-content:center}
.mv-quadro{position:relative;line-height:0}
.mv canvas{background:#fff;border-radius:10px;touch-action:none}
.mv-pergunta{position:absolute;left:8px;right:8px;bottom:8px;display:flex;gap:6px;line-height:normal}
.mv-pergunta[hidden]{display:none}
.mv input{flex:1;min-width:0;border:3px solid #058E65;border-radius:10px;padding:6px 10px;font:16px system-ui,sans-serif}
.mv-pergunta button{background:#058E65}
`;

const ICONE_BANDEIRA = '<svg width="22" height="22" viewBox="0 0 24 24" fill="#058E65"><path d="M5 2a1 1 0 0 1 2 0v1c5-2 7 2 13 0v11c-6 2-8-2-13 0v8a1 1 0 0 1-2 0z"/></svg>';
const ICONE_PARAR = '<svg width="20" height="20" viewBox="0 0 24 24" fill="#E36359"><path d="M8 2h8l6 6v8l-6 6H8l-6-6V8z"/></svg>';
const ICONE_OK = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3"><path d="m4 12 5 5L20 6"/></svg>';

const TECLAS = { ' ': 'espaco', ArrowUp: 'cima', ArrowDown: 'baixo', ArrowLeft: 'esquerda', ArrowRight: 'direita', Enter: 'enter' };
export const nomeDaTecla = (e) => TECLAS[e.key] || (/^[a-z0-9]$/i.test(e.key) ? e.key.toLowerCase() : null);

function iniciarPalco() {
  let sujo = true;
  let modoEditor = false;
  let mudou = false;
  let versao = 0; // qual carregamento do editor está no palco
  let ui;
  const audio = criarAudio();
  const desenho = criarDesenho(() => { sujo = true; });
  const motor = criarMotor({
    desenho,
    audio,
    aoErro(e) {
      console.error(e);
      if (modoEditor) enviar({ tipo: 'erro', mensagem: String(e?.message || e) });
    },
    aoMudar() { mudou = true; },
  });
  const enviar = (m) => window.parent.postMessage(m, '*');

  /* ---------- tela ---------- */
  function montar() {
    if (ui) return ui;
    const estilo = document.createElement('style');
    estilo.textContent = CSS;
    document.head.append(estilo);
    const raiz = document.createElement('div');
    raiz.className = 'mv';
    raiz.innerHTML = '<div class="mv-barra"></div><div class="mv-area"><div class="mv-quadro"><canvas></canvas><div class="mv-pergunta" hidden><input aria-label="Resposta" autocomplete="off"><button type="button" aria-label="Responder"></button></div></div></div>';
    const botao = (rotulo, icone, acao) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = rotulo;
      b.setAttribute('aria-label', rotulo);
      b.innerHTML = icone;
      b.onclick = acao;
      raiz.firstChild.append(b);
      return b;
    };
    const bandeira = botao('Iniciar', ICONE_BANDEIRA, () => {
      audio.ligar();
      // no editor, quem manda o código atualizado é a página de fora
      if (modoEditor) enviar({ tipo: 'bandeira' });
      else motor.iniciar();
    });
    botao('Parar', ICONE_PARAR, () => { motor.parar(); sujo = true; relatar(true); });
    document.body.append(raiz);
    const canvas = raiz.querySelector('canvas');
    // sem <form>: o iframe isolado bloqueia envio de formulário
    const form = raiz.querySelector('.mv-pergunta');
    const entrada = form.querySelector('input');
    const responder = () => {
      motor.responder(entrada.value);
      entrada.value = '';
    };
    form.querySelector('button').innerHTML = ICONE_OK;
    form.querySelector('button').onclick = responder;
    entrada.onkeydown = (e) => { if (e.key === 'Enter') responder(); };
    ui = { bandeira, canvas, ctx: canvas.getContext('2d'), form, area: raiz.querySelector('.mv-area') };
    new ResizeObserver(redimensionar).observe(ui.area);
    ligarEntradas();
    redimensionar();
    return ui;
  }

  function redimensionar() {
    const { width, height } = ui.area.getBoundingClientRect();
    const w = Math.max(48, Math.floor(Math.min(width, (height * 4) / 3)));
    const h = Math.floor((w * 3) / 4);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ui.canvas.style.width = w + 'px';
    ui.canvas.style.height = h + 'px';
    ui.canvas.width = Math.round(w * dpr);
    ui.canvas.height = Math.round(h * dpr);
    sujo = true;
  }

  /* ---------- entradas ---------- */
  function ligarEntradas() {
    const { canvas } = ui;
    const ponto = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * 480 - 240, y: 180 - ((e.clientY - r.top) / r.height) * 360 };
    };
    let toque = null;
    canvas.addEventListener('pointerdown', (e) => {
      audio.ligar();
      canvas.setPointerCapture(e.pointerId);
      const p = ponto(e);
      motor.mouse(p.x, p.y, true);
      const alvo = [...motor.camadas()].reverse().find((a) => a.visivel && desenho.tocandoPonto(a, p.x, p.y)) || motor.palco;
      toque = { alvo, inicio: p, dx: alvo.ehPalco ? 0 : alvo.x - p.x, dy: alvo.ehPalco ? 0 : alvo.y - p.y, arrastou: false };
      if (modoEditor && !alvo.ehPalco) enviar({ tipo: 'selecionar', ator: alvo.nome });
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = ponto(e);
      motor.mouse(p.x, p.y);
      if (!toque || toque.alvo.ehPalco || !(modoEditor || toque.alvo.arrastavel)) return;
      if (!toque.arrastou && Math.hypot(p.x - toque.inicio.x, p.y - toque.inicio.y) < 4) return;
      toque.arrastou = true;
      toque.alvo.arrastarPara(p.x + toque.dx, p.y + toque.dy);
      sujo = true;
      mudou = true;
    });
    const soltar = () => {
      motor.mouse(...posicaoDoMouse(), false);
      if (toque && !toque.arrastou) motor.clicar(toque.alvo);
      if (toque?.arrastou) relatar(true);
      toque = null;
    };
    canvas.addEventListener('pointerup', soltar);
    canvas.addEventListener('pointercancel', () => { motor.mouse(...posicaoDoMouse(), false); toque = null; });
    // sem foco não chega o "soltou a tecla"
    window.addEventListener('blur', () => motor.soltarTeclas());
    const tecla = (abaixada) => (e) => {
      if (e.target.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
      const nome = nomeDaTecla(e);
      if (!nome) return;
      if (!(e.target.tagName === 'BUTTON' && (nome === 'enter' || nome === 'espaco'))) e.preventDefault();
      else return;
      if (abaixada) audio.ligar();
      motor.tecla(nome, abaixada);
    };
    window.addEventListener('keydown', tecla(true));
    window.addEventListener('keyup', tecla(false));
  }
  const posicaoDoMouse = () => [motor.mouseX(), motor.mouseY()];

  /* ---------- quadro a quadro ---------- */
  function linhas(ctx, texto, largura) {
    const saida = [];
    let atual = '';
    for (const palavra of texto.split(/\s+/)) {
      let p = palavra;
      while (ctx.measureText(p).width > largura && p.length > 1) {
        let n = p.length - 1;
        while (n > 1 && ctx.measureText(p.slice(0, n)).width > largura) n--;
        if (atual) saida.push(atual);
        saida.push(p.slice(0, n));
        atual = '';
        p = p.slice(n);
      }
      const teste = atual ? atual + ' ' + p : p;
      if (ctx.measureText(teste).width > largura) {
        saida.push(atual);
        atual = p;
      } else atual = teste;
    }
    if (atual) saida.push(atual);
    return saida.slice(0, 12);
  }

  function retangulo(ctx, x, y, w, h, r, cor, borda) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
    ctx.fillStyle = cor;
    ctx.fill();
    if (borda) {
      ctx.strokeStyle = borda;
      ctx.stroke();
    }
  }

  function balao(ctx, a) {
    ctx.font = '14px system-ui, sans-serif';
    const l = linhas(ctx, a.fala.texto, 150);
    const w = Math.max(30, ...l.map((s) => ctx.measureText(s).width)) + 18;
    const h = l.length * 17 + 12;
    const f = a.fantasias[a.fantasia];
    const x = Math.min(478 - w, Math.max(2, 240 + a.x + (f.w * a.tamanho) / 400));
    const y = Math.max(2, 180 - a.y - (f.h * a.tamanho) / 200 - h - 10);
    ctx.lineWidth = 2;
    if (a.fala.tipo === 'pensamento') {
      retangulo(ctx, x + 6, y + h + 2, 7, 7, 4, '#fff', '#9aa0a0');
      retangulo(ctx, x + 2, y + h + 10, 4, 4, 2, '#fff', '#9aa0a0');
    } else {
      ctx.beginPath();
      ctx.moveTo(x + 8, y + h - 1);
      ctx.lineTo(x + 6, y + h + 10);
      ctx.lineTo(x + 20, y + h - 1);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.strokeStyle = '#9aa0a0';
      ctx.stroke();
    }
    retangulo(ctx, x, y, w, h, 10, '#fff', '#9aa0a0');
    ctx.fillStyle = '#1E2422';
    ctx.textBaseline = 'top';
    l.forEach((s, i) => ctx.fillText(s, x + 9, y + 8 + i * 17));
  }

  function monitores(ctx) {
    ctx.font = '12px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 1;
    let x = 6;
    let y = 6;
    let coluna = 0;
    for (const m of motor.monitores()) {
      const nome = (m.dono ? m.dono + ': ' : '') + m.nome;
      const itens = Array.isArray(m.valor) ? m.valor.slice(0, 8).map((v, i) => `${i + 1}. ${v}`) : null;
      if (itens && m.valor.length > 8) itens.push(`… (${m.valor.length})`);
      const corta = (s) => (s.length > 24 ? s.slice(0, 23) + '…' : s);
      const rotulo = corta(nome);
      const valor = itens ? '' : corta(String(typeof m.valor === 'number' ? Math.round(m.valor * 1e6) / 1e6 : m.valor));
      const wr = ctx.measureText(rotulo).width;
      const wv = itens ? 0 : Math.max(24, ctx.measureText(valor).width + 10);
      const w = itens ? Math.max(90, wr + 12, ...itens.map((s) => ctx.measureText(corta(s)).width + 14)) : wr + wv + 16;
      const h = itens ? 22 + Math.max(1, itens.length) * 15 : 22;
      if (y + h > 354) {
        y = 6;
        x += coluna + 6;
        coluna = 0;
      }
      retangulo(ctx, x, y, w, h, 6, '#D3D3D3', '#a9acab');
      ctx.fillStyle = '#1E2422';
      ctx.fillText(rotulo, x + 6, y + 11.5);
      if (itens) itens.forEach((s, i) => ctx.fillText(corta(s), x + 7, y + 28 + i * 15));
      else {
        retangulo(ctx, x + wr + 11, y + 3, wv, 16, 4, '#047A57');
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.fillText(valor, x + wr + 11 + wv / 2, y + 11.5);
        ctx.textAlign = 'left';
      }
      y += h + 4;
      coluna = Math.max(coluna, w);
    }
  }

  function pintar() {
    const { canvas, ctx } = ui;
    const k = canvas.width / 480;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 480, 360);
    desenho.desenhar(ctx, motor.palco);
    desenho.desenharCaneta(ctx);
    const visiveis = motor.camadas().filter((a) => a.visivel);
    for (const a of visiveis) desenho.desenhar(ctx, a);
    for (const a of visiveis) if (a.fala) balao(ctx, a);
    monitores(ctx);
  }

  let ultimoRelato = 0;
  let relatoPendente = false;
  function relatar(ja = false) {
    if (!modoEditor || !motor.palco) return;
    const agora = performance.now();
    if (!ja && agora - ultimoRelato < 100) {
      relatoPendente = true;
      return;
    }
    ultimoRelato = agora;
    relatoPendente = false;
    enviar({ tipo: 'estado', versao, estado: motor.estado(), rodando: motor.rodando(), ativo: motor.ativo() });
  }

  let estavaAtivo = false;
  async function tique() {
    if (!motor.palco || !ui) return;
    await motor.passo();
    const ativo = motor.ativo();
    const pergunta = motor.pergunta();
    if (ui.form.hidden === !!pergunta) {
      ui.form.hidden = !pergunta;
      if (pergunta) ui.form.querySelector('input').focus({ preventScroll: true });
    }
    ui.bandeira.classList.toggle('ativo', ativo);
    // "mudou" cobre o script que começa e termina no mesmo quadro
    if (ativo || sujo || estavaAtivo || mudou) {
      pintar();
      sujo = false;
    }
    if (ativo !== estavaAtivo) relatar(true);
    else if (relatoPendente || mudou) relatar();
    estavaAtivo = ativo;
    mudou = false;
  }
  setInterval(tique, 1000 / 30);

  const carregarNoMotor = motor.carregar;
  motor.carregar = (dados, opcoes) => {
    carregarNoMotor(dados, opcoes);
    desenho.precarregar(dados);
    if (dados.nome && !modoEditor) document.title = dados.nome;
    montar();
    sujo = true;
  };

  /* ---------- conversa com o editor ---------- */
  motor.modoEditor = () => {
    // Só dentro do iframe isolado (origem opaca): assim nenhum outro site
    // consegue usar esta página para rodar código com os dados do Myvrel.
    if (window.parent === window || self.origin !== 'null') return;
    modoEditor = true;
    const rodarCodigo = (codigo) => new Function('Myvrel', codigo)(motor);
    window.addEventListener('message', (e) => {
      if (e.source !== window.parent) return;
      const m = e.data || {};
      try {
        if (m.tipo === 'carregar') {
          versao = m.versao;
          motor.carregar(m.dados, { manter: !!m.manter });
          rodarCodigo(m.codigo);
          if (m.rodar) motor.iniciar();
          relatar(true);
        } else if (m.tipo === 'executar' && motor.palco) {
          relatoPendente = true; // o editor sempre fica sabendo como terminou
          rodarCodigo(m.codigo);
        }
        else if (m.tipo === 'valor' && motor.palco) {
          const v = rodarCodigo(m.codigo);
          enviar({ tipo: 'valor', id: m.id, valor: String(Array.isArray(v) ? v.join(' ') : v) });
        }
        else if (m.tipo === 'alterar' && motor.palco) alterar(m.ator, m.props || {});
        else if (m.tipo === 'parar') { motor.parar(); sujo = true; relatar(true); }
        else if (m.tipo === 'tecla') motor.tecla(m.nome, m.abaixada);
        else if (m.tipo === 'soltar') motor.soltarTeclas();
        else if (m.tipo === 'ligar-som') audio.ligar();
      } catch (erro) {
        enviar({ tipo: 'erro', mensagem: String(erro?.message || erro) });
      }
    });
    function alterar(nome, p) {
      const a = nome === '_palco_' ? motor.palco : motor.ator(nome);
      if (!a) return;
      if (p.fantasia !== undefined) a.mudarFantasia(p.fantasia + 1);
      if (p.x !== undefined) a.arrastarPara(p.x, a.y);
      if (p.y !== undefined) a.arrastarPara(a.x, p.y);
      if (p.direcao !== undefined) a.apontar(p.direcao);
      if (p.tamanho !== undefined) a.definirTamanho(p.tamanho);
      if (p.visivel !== undefined) a[p.visivel ? 'aparecer' : 'esconder']();
      if (p.rotacao !== undefined) a.estiloRotacao(p.rotacao);
      sujo = true;
      relatar(true);
    }
    enviar({ tipo: 'pronto' });
  };

  return motor;
}

window.Myvrel = iniciarPalco();
