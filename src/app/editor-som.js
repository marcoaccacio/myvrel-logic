// SPDX-License-Identifier: AGPL-3.0-only
// Editor de som: onda, trecho, efeitos e gravação pelo microfone.
// Como no editor de desenho, o que estiver aqui ao fechar é o que fica.
import { el, botaoIcone } from './dom.js';
import { abrirJanela, avisar } from './dialogs.js';
import { TAXA, amostrasDe, bytesDe, comoDataUrl } from './media.js';
import { ui as t, som as nomes } from './i18n/pt-BR.js';
import * as op from '../core/som.js';
import { paraWav } from '../core/wav.js';

const MINUTO = 60 * TAXA;
const MAX_HISTORICO = 50e6; // amostras guardadas para o desfazer (uns 200 MB)

const EFEITOS = [
  ['alto', (a, i, j) => op.ganho(a, i, j, 1.25)],
  ['baixo', (a, i, j) => op.ganho(a, i, j, 0.8)],
  ['rapido', (a, i, j) => op.velocidade(a, i, j, 1.25)],
  ['devagar', (a, i, j) => op.velocidade(a, i, j, 0.8)],
  ['inverter', op.inverter],
  ['surgir', op.surgir],
  ['sumir', op.sumir],
  ['mudo', op.silenciar],
  ['eco', (a, i, j) => op.eco(a, i, j, TAXA)],
];

// Devolve o som novo, ou null se nada mudou (ou não sobrou som nenhum).
export async function editarSom({ som, nome }) {
  let amostras = new Float32Array(0);
  if (som) {
    try {
      amostras = await amostrasDe(bytesDe(som.dados).buffer);
    } catch {
      await avisar(t.midiaInvalida);
      return null;
    }
  }
  const original = amostras;
  // gravar e esticar param em um minuto; um som que já era maior não é cortado
  const maximo = Math.max(MINUTO, original.length);
  const passado = [];
  const futuro = [];
  let trecho = null; // [início, fim] em amostras

  const onda = el('canvas', { className: 'onda', width: 1000, height: 220, 'aria-label': nomes.onda });
  const duracao = el('span', { className: 'duracao' });
  const ctx = onda.getContext('2d');

  function pintar() {
    ctx.clearRect(0, 0, 1000, 220);
    if (trecho) {
      ctx.fillStyle = 'rgba(227, 99, 89, .25)';
      const x = (trecho[0] / amostras.length) * 1000;
      ctx.fillRect(x, 0, (trecho[1] / amostras.length) * 1000 - x, 220);
    }
    ctx.fillStyle = '#058E65';
    op.picos(amostras, 500).forEach(([minimo, maximo], k) => ctx.fillRect(k * 2, 110 - maximo * 105, 1.5, Math.max(1, (maximo - minimo) * 105)));
    duracao.textContent = `${(amostras.length / TAXA).toFixed(2)} s`;
  }

  function mudar(novas) {
    passado.push(amostras);
    while (passado.length > 1 && (passado.length > 30 || passado.reduce((n, a) => n + a.length, 0) > MAX_HISTORICO)) passado.shift();
    futuro.length = 0;
    amostras = novas.length > maximo ? novas.slice(0, maximo) : novas;
    pintar();
  }
  function voltar(de, para) {
    if (!de.length) return;
    para.push(amostras);
    amostras = de.pop();
    trecho = null;
    pintar();
  }
  // o efeito vale para o trecho marcado, ou para o som todo
  function aplicar(efeito) {
    const [i, j] = trecho || [0, amostras.length];
    const antes = amostras.length;
    mudar(efeito(amostras, i, j));
    if (trecho) trecho = [i, Math.min(amostras.length, j + (efeito(new Float32Array(antes), i, j).length - antes))];
    pintar();
  }
  function cortar(funcao) {
    if (!trecho) return;
    const [i, j] = trecho;
    trecho = null;
    mudar(funcao(amostras, i, j));
  }

  /* ---------- ouvir ---------- */
  let audio = null;
  let tocando = null;
  function calar() {
    tocando?.stop();
    tocando = null;
  }
  function ouvir() {
    calar();
    const parte = trecho ? amostras.subarray(...trecho) : amostras;
    if (!parte.length) return;
    audio ||= new AudioContext();
    audio.resume();
    const buffer = audio.createBuffer(1, parte.length, TAXA);
    buffer.copyToChannel(parte, 0);
    tocando = audio.createBufferSource();
    tocando.buffer = buffer;
    tocando.connect(audio.destination);
    tocando.start();
  }

  /* ---------- gravar ---------- */
  let gravacao = null; // { parar(): Promise }
  let pedindo = false;
  let fechado = false;
  const gravar = el('button', { type: 'button', className: 'gravar' }, nomes.gravar);

  async function comecarGravacao() {
    if (pedindo) return;
    pedindo = true;
    calar();
    let fluxo;
    try {
      fluxo = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      pedindo = false;
      if (!fechado) await avisar(t.semMicrofone);
      return;
    }
    pedindo = false;
    const soltar = () => fluxo.getTracks().forEach((faixa) => faixa.stop());
    if (fechado) return soltar(); // a pessoa fechou enquanto o navegador perguntava
    const gravador = new MediaRecorder(fluxo);
    const pedacos = [];
    gravador.ondataavailable = (e) => pedacos.push(e.data);
    const terminou = new Promise((ok) => { gravador.onstop = ok; });
    const limite = setTimeout(() => gravacao?.parar(), (MINUTO / TAXA) * 1000);
    gravacao = {
      async parar() {
        gravacao = null;
        clearTimeout(limite);
        gravador.stop();
        await terminou;
        soltar();
        gravar.textContent = nomes.gravar;
        gravar.classList.remove('gravando');
        try {
          const novas = await amostrasDe(await new Blob(pedacos).arrayBuffer());
          trecho = null;
          mudar(novas);
        } catch (e) {
          console.error(e);
          await avisar(t.midiaInvalida);
        }
      },
    };
    gravador.start();
    gravar.textContent = nomes.pararGravacao;
    gravar.classList.add('gravando');
  }
  gravar.onclick = () => (gravacao ? gravacao.parar() : comecarGravacao());

  /* ---------- marcar um trecho ---------- */
  let inicio = null;
  const posicao = (e) => {
    const r = onda.getBoundingClientRect();
    return Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * amostras.length);
  };
  onda.onpointerdown = (e) => {
    onda.setPointerCapture(e.pointerId);
    inicio = posicao(e);
    trecho = null;
    pintar();
  };
  onda.onpointermove = (e) => {
    if (inicio === null) return;
    const p = posicao(e);
    trecho = Math.abs(p - inicio) > amostras.length / 100 ? [Math.min(p, inicio), Math.max(p, inicio)] : null;
    pintar();
  };
  onda.onpointerup = onda.onpointercancel = () => { inicio = null; };

  const botao = (texto, onclick) => el('button', { type: 'button', onclick }, texto);
  const corpo = el('div', { className: 'som' },
    el('div', { className: 'som-barra' },
      botaoIcone('tocar', t.tocar, ouvir), botaoIcone('quadrado', nomes.parar, calar), gravar,
      botaoIcone('desfazer', nomes.desfazer, () => voltar(passado, futuro)),
      botaoIcone('refazer', nomes.refazer, () => voltar(futuro, passado)),
      botao(nomes.cortar, () => cortar(op.apagar)), botao(nomes.manter, () => cortar(op.manter)),
      duracao),
    onda,
    el('div', { className: 'som-barra' }, EFEITOS.map(([id, efeito]) => botao(nomes[id], () => aplicar(efeito)))));

  pintar();
  await abrirJanela(nome, corpo, [{ texto: t.pronto, principal: true }], { classe: 'editor baixa' });
  fechado = true;
  if (gravacao) await gravacao.parar();
  calar();
  audio?.close();

  if (amostras === original || !amostras.length) return null;
  return { nome, dados: await comoDataUrl(new Blob([paraWav(amostras, TAXA)]), 'audio/wav') };
}
