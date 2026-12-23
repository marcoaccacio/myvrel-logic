// SPDX-License-Identifier: AGPL-3.0-only
// Contas do editor de desenho, sem DOM. Os pixels são RGBA, como no canvas.

const ESCALA = 2; // pixels do editor por unidade do palco
const MEIA_MAXIMA = 600; // meio lado da maior tela, em unidades do palco

// Balde de tinta. A borda suavizada em volta recebe a tinta por baixo (sem halo).
export function preencher(dados, largura, altura, x, y, cor, tolerancia = 48) {
  x = Math.floor(x);
  y = Math.floor(y);
  if (x < 0 || y < 0 || x >= largura || y >= altura) return false;
  const inicio = (y * largura + x) * 4;
  const alvo = dados.slice(inicio, inicio + 4);
  if (alvo.every((v, k) => v === cor[k])) return false;

  const total = largura * altura;
  const cheio = new Uint8Array(total);
  const fila = new Int32Array(total);
  const parecido = (p) => {
    const i = p * 4;
    for (let k = 0; k < 4; k++) if (Math.abs(dados[i + k] - alvo[k]) > tolerancia) return false;
    return true;
  };
  const vizinhos = (p, fazer) => {
    const coluna = p % largura;
    if (coluna > 0) fazer(p - 1);
    if (coluna < largura - 1) fazer(p + 1);
    if (p >= largura) fazer(p - largura);
    if (p < total - largura) fazer(p + largura);
  };
  let fim = 0;
  const entrar = (p) => {
    if (!cheio[p] && parecido(p)) {
      cheio[p] = 1;
      fila[fim++] = p;
    }
  };
  entrar(y * largura + x);
  for (let i = 0; i < fim; i++) vizinhos(fila[i], entrar);

  const borda = new Set();
  for (let i = 0; i < fim; i++) vizinhos(fila[i], (p) => { if (!cheio[p] && dados[p * 4 + 3] < 255) borda.add(p); });
  for (let i = 0; i < fim; i++) dados.set(cor, fila[i] * 4);
  for (const p of borda) {
    const i = p * 4;
    const cima = dados[i + 3] / 255;
    const baixo = (cor[3] / 255) * (1 - cima);
    const alfa = cima + baixo;
    if (!alfa) continue;
    for (let k = 0; k < 3; k++) dados[i + k] = (dados[i + k] * cima + cor[k] * baixo) / alfa;
    dados[i + 3] = alfa * 255;
  }
  return true;
}

// Menor retângulo com algo desenhado, ou null se a tela está vazia.
export function caixaOpaca(dados, largura, altura) {
  let x0 = largura, y0 = altura, x1 = -1, y1 = -1;
  for (let y = 0; y < altura; y++) {
    for (let x = 0; x < largura; x++) {
      if (!dados[(y * largura + x) * 4 + 3]) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// Tela (em unidades do palco) para editar uma fantasia: o centro dela fica no
// meio, e (x, y) é onde a imagem começa.
export function telaDaFantasia(f) {
  if (!f) return { largura: 480, altura: 360, x: 240, y: 180 };
  const meia = (minimo, centro, lado) => Math.min(MEIA_MAXIMA, Math.max(minimo, Math.ceil(centro), Math.ceil(lado - centro)));
  const l = meia(240, f.cx, f.w);
  const a = meia(180, f.cy, f.h);
  return { largura: l * 2, altura: a * 2, x: l - f.cx, y: a - f.cy };
}

// Recorte (em pixels) do que foi desenhado e as medidas da fantasia resultante.
export function recorte(caixa, larguraTela, alturaTela) {
  const meioX = larguraTela / 2;
  const meioY = alturaTela / 2;
  const c = caixa || { x: meioX - 1, y: meioY - 1, w: 2, h: 2 };
  const par = (v, arredondar) => arredondar(v / ESCALA) * ESCALA;
  const x = caixa ? par(c.x, Math.floor) : c.x;
  const y = caixa ? par(c.y, Math.floor) : c.y;
  const w = caixa ? par(c.x + c.w, Math.ceil) - x : c.w;
  const h = caixa ? par(c.y + c.h, Math.ceil) - y : c.h;
  return { x, y, w, h, fantasia: { w: w / ESCALA, h: h / ESCALA, cx: (meioX - x) / ESCALA, cy: (meioY - y) / ESCALA } };
}
