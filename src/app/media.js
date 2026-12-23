// SPDX-License-Identifier: AGPL-3.0-only
// Arquivos escolhidos pela pessoa -> fantasias e sons embutidos no projeto.
import { ui as t } from './i18n/pt-BR.js';
import { paraWav } from '../core/wav.js';

const MAX_IMAGEM = 15 * 1024 * 1024;
const MAX_SVG = 2 * 1024 * 1024;
const MAX_SOM = 10 * 1024 * 1024;

export function escolherArquivo(accept) {
  return new Promise((ok) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept });
    input.onchange = () => ok(input.files[0] || null);
    input.oncancel = () => ok(null);
    input.click();
  });
}

export const comoDataUrl = (arquivo, tipo) => new Promise((ok, erro) => {
  const r = new FileReader();
  r.onload = () => ok(`data:${tipo};base64,${r.result.slice(r.result.indexOf(',') + 1)}`);
  r.onerror = () => erro(new Error(t.midiaInvalida));
  r.readAsDataURL(arquivo);
});

export const carregarImagem = (src) => new Promise((ok, erro) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => erro(new Error(t.midiaInvalida));
  img.src = src;
});

const nomeSemExtensao = (f) => f.name.replace(/\.[^.]*$/, '').slice(0, 60) || 'arquivo';

export async function fantasiaDeArquivo(arquivo, cenario) {
  const svg = arquivo.type === 'image/svg+xml';
  if (!/^image\/(png|jpeg|gif|webp|svg\+xml)$/.test(arquivo.type)) throw new Error(t.midiaInvalida);
  if (arquivo.size > (svg ? MAX_SVG : MAX_IMAGEM)) throw new Error(t.grandeDemais);
  let dados = await comoDataUrl(arquivo, arquivo.type);
  const img = await carregarImagem(dados);
  const largura = img.naturalWidth || 200;
  const altura = img.naturalHeight || 200;
  // w/h são em unidades do palco; um cenário preenche o palco, um ator cabe nele
  let escala = Math.min(480 / largura, 360 / altura);
  if (!cenario) escala = Math.min(1, escala);
  const w = Math.max(1, Math.round(largura * escala));
  const h = Math.max(1, Math.round(altura * escala));
  // imagens grandes são reduzidas para o dobro do tamanho no palco
  if (!svg && largura > w * 2) {
    const c = Object.assign(document.createElement('canvas'), { width: w * 2, height: h * 2 });
    c.getContext('2d').drawImage(img, 0, 0, w * 2, h * 2);
    dados = c.toDataURL(arquivo.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.9);
  }
  return { nome: nomeSemExtensao(arquivo), dados, w, h, cx: w / 2, cy: h / 2 };
}

const TIPOS_DE_SOM = { mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', webm: 'audio/webm' };

export async function somDeArquivo(arquivo) {
  const tipo = arquivo.type.startsWith('audio/') ? arquivo.type : TIPOS_DE_SOM[arquivo.name.split('.').pop().toLowerCase()];
  if (!tipo || !/^audio\/[a-z0-9.+-]{1,30}$/.test(tipo)) throw new Error(t.midiaInvalida);
  if (arquivo.size > MAX_SOM) throw new Error(t.grandeDemais);
  return { nome: nomeSemExtensao(arquivo), dados: await comoDataUrl(arquivo, tipo) };
}

export const TAXA = 22050;

// Qualquer áudio que o navegador entenda -> amostras mono a 22050 Hz.
export async function amostrasDe(buffer) {
  const audio = await new OfflineAudioContext(1, 1, TAXA).decodeAudioData(buffer);
  const mono = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const canal = audio.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += canal[i] / audio.numberOfChannels;
  }
  return mono;
}

export const bytesDe = (dataUrl) => Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));

// Converte as imagens e os sons do projeto para o que o pygame lê: PNG e WAV.
export async function midiasParaPython(projeto) {
  const midias = new Map();
  const imagens = new Map(); // dados -> maior tamanho em que aparece
  const sons = new Set();
  for (const alvo of [projeto.palco, ...projeto.atores]) {
    for (const f of alvo.fantasias) {
      const [w, h] = imagens.get(f.dados) || [0, 0];
      imagens.set(f.dados, [Math.max(w, f.w), Math.max(h, f.h)]);
    }
    for (const s of alvo.sons) sons.add(s.dados);
  }
  // um arquivo que o navegador não consegue ler fica de fora; o programa roda sem ele
  for (const [dados, [w, h]] of imagens) {
    try {
      const img = await carregarImagem(dados);
      // o dobro do tamanho no palco, sem passar do que o navegador aguenta
      const k = Math.min(2, 2048 / Math.max(w, h));
      const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) });
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      midias.set(dados, bytesDe(c.toDataURL('image/png')));
    } catch (e) {
      console.error(e);
    }
  }
  for (const dados of sons) {
    try {
      midias.set(dados, paraWav(await amostrasDe(bytesDe(dados).buffer), TAXA));
    } catch (e) {
      console.error(e);
    }
  }
  return midias;
}
