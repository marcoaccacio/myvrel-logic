// SPDX-License-Identifier: AGPL-3.0-only
// Exceção para projetos exportados: ver EXCECAO-EXPORTACAO.md
// Sons de instrumentos e tambores calculados na hora: nenhum arquivo de áudio.
// O motor em Python faz exatamente as mesmas contas (python/myvrel.py).
export const TAXA = 22050;
const MAX_SEGUNDOS = 10;
const SOLTURA = 0.05;

// parciais: [múltiplo da frequência, força]; queda em segundos até a sustentação
const VOZES = [
  { parciais: [[1, 1], [2, 0.5], [3, 0.25], [4, 0.12]], ataque: 0.005, queda: 0.6, sustenta: 0.25 }, // piano
  { parciais: [[1, 1], [2, 0.8], [3, 0.6], [4, 0.4]], ataque: 0.03, queda: 0.1, sustenta: 0.9 }, // órgão
  { parciais: [[1, 1], [2, 0.6], [3, 0.5], [4, 0.3], [5, 0.2]], ataque: 0.002, queda: 0.35, sustenta: 0.08 }, // violão
  { parciais: [[0.5, 1], [1, 0.4]], ataque: 0.01, queda: 0.4, sustenta: 0.5 }, // baixo
  { parciais: [[1, 1], [2, 0.1]], ataque: 0.08, queda: 0.2, sustenta: 0.85 }, // flauta
  { parciais: [[1, 1], [2.76, 0.6], [5.4, 0.25]], ataque: 0.002, queda: 0.9, sustenta: 0 }, // sino
  { parciais: [[1, 1], [3, 0.5], [5, 0.3], [7, 0.15]], ataque: 0.03, queda: 0.15, sustenta: 0.8 }, // clarinete
  { parciais: [[1, 1], [2, 0.5], [3, 0.33], [4, 0.25], [5, 0.2]], ataque: 0.01, queda: 0.2, sustenta: 0.6 }, // sintetizador
];
export const INSTRUMENTOS = VOZES.length;

export function sintetizarNota(instrumento, midi, segundos) {
  const v = VOZES[instrumento - 1] || VOZES[0];
  const duracao = Math.min(MAX_SEGUNDOS, Math.max(0, segundos));
  const total = Math.floor((duracao + SOLTURA) * TAXA);
  const freq = 440 * 2 ** ((midi - 69) / 12);
  const escala = 0.7 / v.parciais.reduce((s, p) => s + p[1], 0);
  const saida = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const t = i / TAXA;
    let env = t < v.ataque ? t / v.ataque : v.sustenta + (1 - v.sustenta) * Math.exp((-3 * (t - v.ataque)) / v.queda);
    if (i > total - SOLTURA * TAXA) env *= (total - 1 - i) / (SOLTURA * TAXA);
    let soma = 0;
    for (const [multiplo, forca] of v.parciais) soma += forca * Math.sin(2 * Math.PI * freq * multiplo * t);
    saida[i] = soma * env * escala;
  }
  return saida;
}

// ruído repetível: o mesmo tambor soa sempre igual, aqui e no Python
function ruido() {
  let s = 22222;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s / 2147483647) * 2 - 1;
  };
}
const seno = (freq, t) => Math.sin(2 * Math.PI * freq * t);
// seno cuja frequência cai de f0 para f1
const caindo = (f0, f1, duracao, t) => Math.sin(2 * Math.PI * (f0 * t + ((f1 - f0) * t * t) / (2 * duracao)));

// [duração em segundos, onda(t, ruído, ruído anterior)]
const BATIDAS = [
  [0.18, (t, r) => (0.7 * r + 0.3 * seno(180, t)) * Math.exp(-22 * t)], // caixa
  [0.3, (t) => caindo(150, 45, 0.3, t) * Math.exp(-10 * t)], // bumbo
  [0.06, (t, r, a) => ((r - a) / 2) * Math.exp(-70 * t)], // chimbal fechado
  [0.35, (t, r, a) => ((r - a) / 2) * Math.exp(-9 * t)], // chimbal aberto
  [0.9, (t, r, a) => ((r - a) / 2 + 0.2 * seno(3141, t) * seno(5417, t)) * Math.exp(-3.5 * t)], // prato
  [0.16, (t, r) => r * Math.exp(-45 * (t < 0.03 ? t % 0.01 : t - 0.03))], // palmas
  [0.35, (t) => caindo(220, 120, 0.35, t) * Math.exp(-8 * t)], // tom
  [0.25, (t) => (Math.sign(seno(540, t)) + Math.sign(seno(800, t))) * 0.4 * Math.exp(-14 * t)], // agogô
];
export const TAMBORES = BATIDAS.length;

export function sintetizarTambor(qual) {
  const [duracao, onda] = BATIDAS[qual - 1] || BATIDAS[0];
  const total = Math.floor(duracao * TAXA);
  const r = ruido();
  const saida = new Float32Array(total);
  let anterior = 0;
  const fim = Math.floor(0.01 * TAXA);
  for (let i = 0; i < total; i++) {
    const atual = r();
    let x = onda(i / TAXA, atual, anterior) * 0.8;
    if (i >= total - fim) x *= (total - 1 - i) / fim;
    anterior = atual;
    saida[i] = x;
  }
  return saida;
}
