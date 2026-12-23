// SPDX-License-Identifier: AGPL-3.0-only
// Operações do editor de som. Amostras de -1 a 1; o trecho é [i, j).
// Nenhuma função muda o som recebido.

const limites = (a, i, j) => {
  const de = Math.min(a.length, Math.max(0, Math.round(i)));
  return [de, Math.min(a.length, Math.max(de, Math.round(j)))];
};
const cortarPico = (v) => Math.min(1, Math.max(-1, v));

function juntar(...partes) {
  const saida = new Float32Array(partes.reduce((n, p) => n + p.length, 0));
  let posicao = 0;
  for (const p of partes) {
    saida.set(p, posicao);
    posicao += p.length;
  }
  return saida;
}

export const apagar = (a, i, j) => {
  const [de, ate] = limites(a, i, j);
  return juntar(a.subarray(0, de), a.subarray(ate));
};

export const manter = (a, i, j) => a.slice(...limites(a, i, j));

function noTrecho(a, i, j, valor) {
  const [de, ate] = limites(a, i, j);
  const saida = a.slice();
  for (let k = de; k < ate; k++) saida[k] = valor(k, k - de, ate - de, de, ate);
  return saida;
}

export const ganho = (a, i, j, fator) => noTrecho(a, i, j, (k) => cortarPico(a[k] * fator));
export const silenciar = (a, i, j) => noTrecho(a, i, j, () => 0);
export const inverter = (a, i, j) => noTrecho(a, i, j, (k, p, n, de, ate) => a[ate - 1 - p]);
export const surgir = (a, i, j) => noTrecho(a, i, j, (k, p, n) => a[k] * (n > 1 ? p / (n - 1) : 0));
export const sumir = (a, i, j) => noTrecho(a, i, j, (k, p, n) => a[k] * (n > 1 ? (n - 1 - p) / (n - 1) : 0));

// fator 2 = duas vezes mais rápido (e mais agudo)
export function velocidade(a, i, j, fator) {
  const [de, ate] = limites(a, i, j);
  const trecho = a.subarray(de, ate);
  const n = trecho.length ? Math.max(1, Math.round(trecho.length / fator)) : 0;
  const novo = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const p = Math.min(trecho.length - 1, k * fator);
    const antes = Math.floor(p);
    const depois = Math.min(trecho.length - 1, antes + 1);
    novo[k] = trecho[antes] + (trecho[depois] - trecho[antes]) * (p - antes);
  }
  return juntar(a.subarray(0, de), novo, a.subarray(ate));
}

// três repetições, uma a cada 0,25 s, cada uma com a metade da força
export function eco(a, i, j, taxa) {
  const [de, ate] = limites(a, i, j);
  const atraso = Math.round(taxa * 0.25);
  const saida = new Float32Array(Math.max(a.length, ate + 3 * atraso));
  saida.set(a);
  for (let r = 1; r <= 3; r++) {
    for (let k = de; k < ate; k++) saida[k + r * atraso] = cortarPico(saida[k + r * atraso] + a[k] / 2 ** r);
  }
  return saida;
}

// n pares [mínimo, máximo] para desenhar a onda
export function picos(a, n) {
  return Array.from({ length: n }, (_, k) => {
    let minimo = 0, maximo = 0;
    for (let i = Math.floor((k * a.length) / n); i < Math.floor(((k + 1) * a.length) / n); i++) {
      if (a[i] < minimo) minimo = a[i];
      if (a[i] > maximo) maximo = a[i];
    }
    return [minimo, maximo];
  });
}
