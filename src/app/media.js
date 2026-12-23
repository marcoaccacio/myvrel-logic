// SPDX-License-Identifier: AGPL-3.0-only
// Arquivos escolhidos pela pessoa -> fantasias e sons embutidos no projeto.
import { ui as t } from './i18n/pt-BR.js';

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

const comoDataUrl = (arquivo, tipo) => new Promise((ok, erro) => {
  const r = new FileReader();
  r.onload = () => ok(`data:${tipo};base64,${r.result.slice(r.result.indexOf(',') + 1)}`);
  r.onerror = () => erro(new Error(t.midiaInvalida));
  r.readAsDataURL(arquivo);
});

const carregarImagem = (src) => new Promise((ok, erro) => {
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
