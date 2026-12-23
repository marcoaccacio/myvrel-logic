// SPDX-License-Identifier: AGPL-3.0-only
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

  return {
    ligar,
    tocar(alvo, som) {
      const t = { alvo, fim: false, fonte: null };
      if (!ligar()) return null;
      ativos.add(t);
      const acabar = () => {
        t.fim = true;
        ativos.delete(t);
      };
      let buffer = buffers.get(som.dados);
      if (!buffer) {
        buffer = ctx.decodeAudioData(bytes(som.dados));
        buffers.set(som.dados, buffer);
      }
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
