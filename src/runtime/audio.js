// SPDX-License-Identifier: AGPL-3.0-only
// Exceção para projetos exportados: ver EXCECAO-EXPORTACAO.md
import { sintetizarNota, sintetizarTambor, TAXA } from './sintese.js';

export function criarAudio() {
  let ctx = null;
  const buffers = new Map();
  const ativos = new Set();

  const bytes = (dados) => Uint8Array.from(atob(dados.slice(dados.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer;

  function ligar() {
    if (!ctx && window.AudioContext) ctx = new AudioContext();
    if (ctx?.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function ajustar(t) {
    const a = t.alvo;
    t.ganho.gain.value = a.volume / 100;
    if (t.fonte) t.fonte.playbackRate.value = 2 ** (a.efeitosSom.tom / 120);
    if (t.lado) t.lado.pan.value = a.efeitosSom.lado / 100;
  }

  // toca um buffer (ou a promessa de um) com o volume e os efeitos do ator
  function comecar(alvo, buffer) {
    const t = { alvo, fim: false, fonte: null };
    ativos.add(t);
    const acabar = () => {
      t.fim = true;
      ativos.delete(t);
    };
    buffer.then((b) => {
      if (t.fim) return;
      t.fonte = ctx.createBufferSource();
      t.fonte.buffer = b;
      t.ganho = ctx.createGain();
      t.lado = ctx.createStereoPanner?.();
      let no = t.fonte.connect(t.ganho);
      if (t.lado) no = no.connect(t.lado);
      no.connect(ctx.destination);
      ajustar(t);
      t.fonte.onended = acabar;
      t.fonte.start();
      // sem gesto do usuário o áudio não anda; o script não pode ficar preso
      if (ctx.state !== 'running') setTimeout(acabar, b.duration * 1000);
    }).catch(acabar);
    return t;
  }

  // sons calculados (notas e tambores), guardados para não refazer a conta
  function calculado(alvo, chave, amostras) {
    if (!ligar()) return null;
    let buffer = buffers.get(chave);
    if (!buffer) {
      const dados = amostras();
      const b = ctx.createBuffer(1, dados.length, TAXA);
      b.getChannelData(0).set(dados);
      buffer = Promise.resolve(b);
      if (buffers.size > 300) buffers.clear();
      buffers.set(chave, buffer);
    }
    return comecar(alvo, buffer);
  }

  return {
    ligar,
    tocar(alvo, som) {
      if (!ligar()) return null;
      let buffer = buffers.get(som.dados);
      if (!buffer) {
        buffer = ctx.decodeAudioData(bytes(som.dados));
        buffers.set(som.dados, buffer);
      }
      return comecar(alvo, buffer);
    },
    nota(alvo, midi, segundos, instrumento) {
      return calculado(alvo, `nota ${instrumento} ${midi} ${segundos}`, () => sintetizarNota(instrumento, midi, segundos));
    },
    tambor(alvo, qual) {
      return calculado(alvo, `tambor ${qual}`, () => sintetizarTambor(qual));
    },
    pararTodos() {
      for (const t of ativos) {
        t.fim = true;
        t.fonte?.stop();
      }
      ativos.clear();
    },
    atualizar(alvo) {
      for (const t of ativos) if (t.alvo === alvo && t.ganho) ajustar(t);
    },
  };
}
