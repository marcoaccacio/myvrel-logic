// SPDX-License-Identifier: AGPL-3.0-only
// Exceção para projetos exportados: ver EXCECAO-EXPORTACAO.md
// Desenho no canvas e colisões por pixel, na resolução do palco (480x360).
import { caixa } from './engine.js';

const grau = Math.PI / 180;

export function criarDesenho(aoCarregar) {
  const imagens = new Map();
  const tingidas = new Map();
  const tela = () => {
    const c = document.createElement('canvas');
    return { c, x: c.getContext('2d', { willReadFrequently: true }) };
  };
  const t1 = tela();
  const t2 = tela();
  // camada da caneta, com o dobro da resolução para os riscos ficarem nítidos
  let papel = null;
  function caneta() {
    if (!papel) {
      papel = tela();
      papel.c.width = 960;
      papel.c.height = 720;
      papel.x.scale(2, 2);
      papel.x.lineCap = 'round';
      papel.x.lineJoin = 'round';
    }
    return papel;
  }

  function imagem(dados) {
    let img = imagens.get(dados);
    if (!img) {
      img = new Image();
      img.onload = aoCarregar;
      img.src = dados;
      imagens.set(dados, img);
    }
    return img.complete && img.naturalWidth ? img : null;
  }

  // Efeitos de cor e brilho feitos pixel a pixel: ctx.filter não existe em todo navegador.
  function tingir(img, f, cor, brilho) {
    const chave = f.dados.length + ':' + f.nome + ':' + cor + ':' + brilho + ':' + f.dados.slice(-64);
    let c = tingidas.get(chave);
    if (c) return c;
    if (tingidas.size > 60) tingidas.clear();
    c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(f.w));
    c.height = Math.max(1, Math.round(f.h));
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height);
    const p = d.data;
    const a = (cor / 200) * 2 * Math.PI;
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    // matriz de rotação de matiz
    const m = [
      0.213 + cs * 0.787 - sn * 0.213, 0.715 - cs * 0.715 - sn * 0.715, 0.072 - cs * 0.072 + sn * 0.928,
      0.213 - cs * 0.213 + sn * 0.143, 0.715 + cs * 0.285 + sn * 0.14, 0.072 - cs * 0.072 - sn * 0.283,
      0.213 - cs * 0.213 - sn * 0.787, 0.715 - cs * 0.715 + sn * 0.715, 0.072 + cs * 0.928 + sn * 0.072,
    ];
    const soma = (brilho / 100) * 255;
    for (let i = 0; i < p.length; i += 4) {
      const r = p[i];
      const g = p[i + 1];
      const b = p[i + 2];
      p[i] = m[0] * r + m[1] * g + m[2] * b + soma;
      p[i + 1] = m[3] * r + m[4] * g + m[5] * b + soma;
      p[i + 2] = m[6] * r + m[7] * g + m[8] * b + soma;
    }
    x.putImageData(d, 0, 0);
    tingidas.set(chave, c);
    return c;
  }

  // ctx já deve estar em coordenadas de tela do palco (0..480, 0..360).
  function desenhar(ctx, a, comEfeitos = true) {
    const f = a.fantasias[a.fantasia];
    if (!f) return;
    let img = imagem(f.dados);
    if (!img) return;
    ctx.save();
    if (comEfeitos) {
      const cor = Math.round(a.efeitos.cor);
      const brilho = Math.round(a.efeitos.brilho);
      if (cor || brilho) img = tingir(img, f, cor, brilho);
      ctx.globalAlpha = 1 - a.efeitos.fantasma / 100;
    }
    ctx.translate(240 + (a.ehPalco ? 0 : a.x), 180 - (a.ehPalco ? 0 : a.y));
    if (a.rotacao === 'tudo' && !a.ehPalco) ctx.rotate((a.direcao - 90) * grau);
    else if (a.rotacao === 'esquerda-direita' && a.direcao < 0) ctx.scale(-1, 1);
    const s = a.ehPalco ? 1 : a.tamanho / 100;
    ctx.scale(s, s);
    ctx.drawImage(img, -f.cx, -f.cy, f.w, f.h);
    ctx.restore();
  }

  // Região (em pixels do palco) que cobre o ator, recortada às caixas dadas.
  function regiao(...caixas) {
    let [esq, dir, base, topo] = [-240, 240, -180, 180];
    for (const c of caixas) {
      esq = Math.max(esq, c.esq);
      dir = Math.min(dir, c.dir);
      base = Math.max(base, c.base);
      topo = Math.min(topo, c.topo);
    }
    const x = Math.floor(esq + 240);
    const y = Math.floor(180 - topo);
    const w = Math.ceil(dir + 240) - x;
    const h = Math.ceil(180 - base) - y;
    return w > 0 && h > 0 && dir > esq && topo > base ? { x, y, w, h } : null;
  }

  function preparar(t, r, fundo) {
    t.c.width = r.w;
    t.c.height = r.h;
    if (fundo) {
      t.x.fillStyle = fundo;
      t.x.fillRect(0, 0, r.w, r.h);
    }
    t.x.translate(-r.x, -r.y);
    return t.x;
  }
  const pixels = (t, r) => t.x.getImageData(0, 0, r.w, r.h).data;
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const parecida = (p, i, c) => (p[i] & 0xf8) === (c[0] & 0xf8) && (p[i + 1] & 0xf8) === (c[1] & 0xf8) && (p[i + 2] & 0xf0) === (c[2] & 0xf0);

  const desenharCaneta = (ctx) => { if (papel) ctx.drawImage(papel.c, 0, 0, 480, 360); };

  function cena(r, outros) {
    const x = preparar(t2, r, '#fff');
    for (const o of outros) {
      desenhar(x, o);
      if (o.ehPalco) desenharCaneta(x);
    }
    return pixels(t2, r);
  }

  return {
    desenhar,
    desenharCaneta,
    precarregar(dados) {
      for (const a of [dados.palco, ...dados.atores]) for (const f of a.fantasias) imagem(f.dados);
    },
    riscar(x0, y0, x1, y1, cor, tamanho) {
      const { x } = caneta();
      x.beginPath();
      x.strokeStyle = x.fillStyle = cor;
      if (x0 === x1 && y0 === y1) {
        x.arc(240 + x0, 180 - y0, tamanho / 2, 0, 2 * Math.PI);
        x.fill();
      } else {
        x.lineWidth = tamanho;
        x.moveTo(240 + x0, 180 - y0);
        x.lineTo(240 + x1, 180 - y1);
        x.stroke();
      }
    },
    carimbar(a) { desenhar(caneta().x, a); },
    limparCaneta() { if (papel) papel.x.clearRect(0, 0, 480, 360); },
    tocando(a, b) {
      const r = regiao(caixa(a), caixa(b));
      if (!r) return false;
      const x = preparar(t1, r);
      desenhar(x, a, false);
      x.globalCompositeOperation = 'source-in';
      desenhar(x, b, false);
      const p = pixels(t1, r);
      for (let i = 3; i < p.length; i += 4) if (p[i] > 0) return true;
      return false;
    },
    tocandoPonto(a, px, py) {
      const c = caixa(a);
      if (px < c.esq || px > c.dir || py < c.base || py > c.topo) return false;
      const r = { x: Math.floor(px + 240), y: Math.floor(180 - py), w: 1, h: 1 };
      desenhar(preparar(t1, r), a, false);
      return pixels(t1, r)[3] > 0;
    },
    tocandoCor(a, cor, outros) {
      const r = regiao(caixa(a));
      if (!r) return false;
      desenhar(preparar(t1, r), a, false);
      const meu = pixels(t1, r);
      const fundo = cena(r, outros);
      const alvo = rgb(cor);
      for (let i = 0; i < meu.length; i += 4) if (meu[i + 3] > 0 && parecida(fundo, i, alvo)) return true;
      return false;
    },
    corTocandoCor(a, minha, outra, outros) {
      const r = regiao(caixa(a));
      if (!r) return false;
      desenhar(preparar(t1, r), a);
      const meu = pixels(t1, r);
      const fundo = cena(r, outros);
      const c1 = rgb(minha);
      const c2 = rgb(outra);
      for (let i = 0; i < meu.length; i += 4) if (meu[i + 3] > 0 && parecida(meu, i, c1) && parecida(fundo, i, c2)) return true;
      return false;
    },
  };
}
