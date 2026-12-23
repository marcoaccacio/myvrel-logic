// SPDX-License-Identifier: AGPL-3.0-only
// Exceção para projetos exportados: ver EXCECAO-EXPORTACAO.md
// Desenhos e sons originais, gerados em código: nada de arquivo binário no repositório.

const svg = (w, h, corpo) => 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${corpo}</svg>`);
const desenho = (nome, w, h, corpo) => ({ nome, dados: svg(w, h, corpo), w, h, cx: w / 2, cy: h / 2 });

const E = '#058E65';
const C = '#E36359';
const K = '#1E2422';
const AMARELO = '#F2B705';
const AZUL = '#2F80ED';
const ROXO = '#8E44AD';
const MARROM = '#8D5524';
const LARANJA = '#F39C12';
const FOLHA = '#4FAE6B';
const CEU = '#BFE3F5';

const circulo = (cx, cy, r, cor) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${cor}"/>`;
const olho = (cx, cy, r) => circulo(cx, cy, r, '#fff') + circulo(cx, cy, r / 2, K);
const traco = (d, cor, largura) => `<path d="${d}" fill="none" stroke="${cor}" stroke-width="${largura}" stroke-linecap="round" stroke-linejoin="round"/>`;
const um = (nome, w, h, corpo) => ({ nome, fantasias: () => [desenho(nome.toLowerCase(), w, h, corpo)] });
const gato = (patas) => traco('M60 58q16-2 12-20', LARANJA, 7) + `<ellipse cx="40" cy="57" rx="22" ry="16" fill="${LARANJA}"/>` +
  `<path d="M18 30 16 6l16 12zM62 30l2-24-16 12z" fill="${LARANJA}"/>` + circulo(40, 31, 22, LARANJA) + olho(32, 28, 5) + olho(48, 28, 5) +
  `<path d="M37 37h6l-3 4z" fill="${C}"/>` + traco('M26 40 12 37M26 44l-13 2M54 40l14-3M54 44l13 2', K, 1.5) + traco(patas, '#D98200', 7);
const passaro = (asa) => `<path d="M14 34 2 24v22z" fill="#1F5FB8"/><ellipse cx="36" cy="34" rx="24" ry="17" fill="${AZUL}"/>` + circulo(56, 24, 14, AZUL) + olho(60, 21, 4) +
  `<path d="M68 24l11 4-11 4z" fill="${AMARELO}"/><path d="${asa}" fill="#9CC3F7"/>` + traco('M32 50v7M42 50v7', LARANJA, 3);
const borboleta = (a) => [[22, a, 18, C], [45, a * 0.75, 13, AMARELO]].map(([y, rx, ry, cor]) =>
  `<ellipse cx="${40 - rx}" cy="${y}" rx="${rx}" ry="${ry}" fill="${cor}"/><ellipse cx="${40 + rx}" cy="${y}" rx="${rx}" ry="${ry}" fill="${cor}"/>`).join('') +
  `<rect x="37" y="12" width="6" height="44" rx="3" fill="${K}"/>` + traco('M39 13 31 3M41 13l8-10', K, 2);
const pessoa = (bracos, pernas) => circulo(24, 18, 15, '#C98B52') + '<path d="M9 18a15 15 0 0 1 30 0q-8-2-15-9-5 7-15 9z" fill="#3B2412"/>' +
  circulo(19, 20, 2, K) + circulo(29, 20, 2, K) + traco('M19 26q5 4 10 0', K, 1.8) + `<rect x="13" y="35" width="22" height="30" rx="8" fill="${C}"/>` +
  traco(bracos, C, 6) + traco(pernas, '#2F4A7A', 8);
const moeda = (rx) => `<ellipse cx="24" cy="24" rx="${rx}" ry="22" fill="${AMARELO}" stroke="#9A6B00" stroke-width="3"/>` +
  `<ellipse cx="24" cy="24" rx="${rx * 0.6}" ry="14" fill="none" stroke="#9A6B00" stroke-width="2"/>` + traco('M24 14v20', '#9A6B00', 4);
const botaoDeTela = (cor, y) => `<rect x="2" y="${y}" width="116" height="38" rx="19" fill="${cor}"/><path d="M52 ${y + 9}l22 10-22 10z" fill="#fff"/>`;

const robo = (bracos) => `<path d="M40 8v10" stroke="${K}" stroke-width="4"/><circle cx="40" cy="8" r="5" fill="${C}"/>` +
  `<rect x="18" y="18" width="44" height="34" rx="10" fill="${E}"/><rect x="25" y="26" width="30" height="16" rx="8" fill="#fff"/>` +
  `<circle cx="33" cy="34" r="4" fill="${K}"/><circle cx="47" cy="34" r="4" fill="${K}"/>` +
  `<rect x="23" y="55" width="34" height="28" rx="7" fill="#D3D3D3" stroke="${K}" stroke-width="2"/><circle cx="40" cy="69" r="5" fill="${C}"/>` +
  `<path d="${bracos}" stroke="${E}" stroke-width="7" stroke-linecap="round" fill="none"/>` +
  `<path d="M32 84v10M48 84v10" stroke="${K}" stroke-width="7" stroke-linecap="round"/>`;

export const ATORES = [
  { nome: 'Robô', fantasias: () => [desenho('parado', 80, 100, robo('M19 60 9 76M61 60 71 76')), desenho('acenando', 80, 100, robo('M19 60 9 76M61 60 72 44'))] },
  { nome: 'Bola', fantasias: () => [desenho('bola', 48, 48, `<circle cx="24" cy="24" r="22" fill="${C}"/><circle cx="17" cy="16" r="6" fill="#fff" opacity=".6"/>`)] },
  { nome: 'Estrela', fantasias: () => [desenho('estrela', 64, 62, '<path d="M32 2l9 19 21 2-16 14 5 22-19-11-19 11 5-22L2 23l21-2z" fill="#F2B705" stroke="#9A6B00" stroke-width="2"/>')] },
  { nome: 'Peixe', fantasias: () => [desenho('peixe', 90, 54, `<path d="M62 27 88 6v42z" fill="${C}"/><ellipse cx="38" cy="27" rx="34" ry="22" fill="${E}"/><circle cx="20" cy="21" r="6" fill="#fff"/><circle cx="19" cy="21" r="3" fill="${K}"/>`)] },
  { nome: 'Foguete', fantasias: () => [desenho('foguete', 90, 44, `<path d="M4 8 24 22 4 36l8-14z" fill="#F2B705"/><path d="M20 8h34c18 0 30 8 34 14-4 6-16 14-34 14H20z" fill="#fff" stroke="${K}" stroke-width="2"/><circle cx="56" cy="22" r="8" fill="${E}"/><path d="M22 8 30 1h12l-4 7zM22 36l8 7h12l-4-7z" fill="${C}"/>`)] },
  { nome: 'Bloco', fantasias: () => [desenho('bloco', 96, 24, `<rect width="96" height="24" rx="4" fill="${K}"/>`)] },
  { nome: 'Gato', fantasias: () => [desenho('sentado', 80, 80, gato('M30 70v6M50 70v6')), desenho('andando', 80, 80, gato('M30 70l-7 6M50 70l7 6'))] },
  um('Cachorro', 80, 80, traco('M62 52q14-4 12-18', MARROM, 6) + '<rect x="22" y="46" width="44" height="22" rx="11" fill="#C98B52"/>' + traco('M26 64v12M38 64v12M50 64v12M62 64v12', '#C98B52', 7) +
    circulo(28, 32, 20, '#C98B52') + `<ellipse cx="9" cy="32" rx="7" ry="16" fill="${MARROM}"/><ellipse cx="47" cy="32" rx="7" ry="16" fill="${MARROM}"/>` + circulo(21, 28, 3, K) + circulo(35, 28, 3, K) +
    `<ellipse cx="28" cy="40" rx="10" ry="8" fill="#F5DEC3"/><ellipse cx="28" cy="37" rx="4" ry="3" fill="${K}"/>` + traco('M28 40v3q3 4 6 0', K, 1.5)),
  { nome: 'Pássaro', fantasias: () => [desenho('asa em cima', 80, 60, passaro('M24 32Q28 2 46 30z')), desenho('asa embaixo', 80, 60, passaro('M24 32q6 28 22 4z'))] },
  um('Sapo', 80, 64, `<ellipse cx="40" cy="42" rx="30" ry="20" fill="${FOLHA}"/>` + circulo(24, 18, 11, FOLHA) + circulo(56, 18, 11, FOLHA) + olho(24, 17, 6) + olho(56, 17, 6) +
    traco('M22 42q18 14 36 0', K, 2.5) + '<path d="M14 52 4 62h16zM66 52l10 10H60z" fill="#2E8B4A"/>'),
  { nome: 'Borboleta', fantasias: () => [desenho('aberta', 80, 60, borboleta(19)), desenho('fechada', 80, 60, borboleta(8))] },
  um('Abelha', 72, 56, `<g fill="#DDF0FA" stroke="${K}" stroke-width="1.5"><ellipse cx="28" cy="15" rx="11" ry="13"/><ellipse cx="44" cy="15" rx="11" ry="13"/></g>` + traco('M11 34H3', K, 3) +
    `<ellipse cx="36" cy="34" rx="26" ry="18" fill="${AMARELO}"/>` + traco('M27 20v28M39 19v30', K, 6) + circulo(52, 30, 4, K) + traco('M49 40q4 3 8-1', K, 2)),
  um('Tartaruga', 96, 56, traco('M22 40v10M36 40v10M54 40v10M68 40v10', '#7BC47F', 9) + '<path d="M14 40 3 45l14 1z" fill="#7BC47F"/>' + circulo(82, 32, 11, '#7BC47F') + circulo(85, 29, 2.5, K) +
    `<path d="M14 40a30 30 0 0 1 60 0z" fill="${E}"/>` + traco('M44 11v29M26 18l10 22M62 18 52 40', '#046344', 2) + '<rect x="12" y="37" width="64" height="7" rx="3" fill="#046344"/>'),
  um('Monstro', 80, 80, `<path d="M18 20 10 4l20 10zM62 20l8-16-20 10z" fill="${AMARELO}"/><path d="M8 76V40a32 30 0 0 1 64 0v36l-10-8-11 8-11-8-11 8-11-8z" fill="${ROXO}"/>` +
    circulo(40, 34, 13, '#fff') + circulo(40, 36, 6, K) + `<path d="M24 53q16 14 32 0z" fill="${K}"/><path d="M30 54l3 6 3-5zM44 55l3 5 3-6z" fill="#fff"/>`),
  um('Alienígena', 64, 88, traco('M32 14V5', FOLHA, 3) + circulo(32, 5, 4, C) + '<ellipse cx="32" cy="32" rx="28" ry="22" fill="#7BD389"/>' +
    `<g fill="${K}"><ellipse cx="20" cy="34" rx="8" ry="11" transform="rotate(-25 20 34)"/><ellipse cx="44" cy="34" rx="8" ry="11" transform="rotate(25 44 34)"/></g>` +
    circulo(22, 30, 2.5, '#fff') + circulo(42, 30, 2.5, '#fff') + traco('M23 60 11 72M41 60l12 12M27 74v10M37 74v10', '#7BD389', 5) + `<rect x="22" y="54" width="20" height="22" rx="8" fill="${AZUL}"/>`),
  um('Fantasma', 64, 80, `<path d="M6 76V32a26 26 0 0 1 52 0v44l-9-8-8 8-9-8-9 8-8-8z" fill="#fff" stroke="${K}" stroke-width="2"/><g fill="${K}"><ellipse cx="23" cy="32" rx="5" ry="7"/><ellipse cx="41" cy="32" rx="5" ry="7"/><ellipse cx="32" cy="48" rx="5" ry="6"/></g>`),
  { nome: 'Pessoa', fantasias: () => [desenho('parada', 48, 96, pessoa('M15 42 7 58M33 42l8 16', 'M19 64v27M29 64v27')), desenho('andando', 48, 96, pessoa('M15 42 5 52M33 42l6 18', 'M19 64 9 89M29 64l10 25'))] },
  um('Carro', 112, 56, `<path d="M6 40V30q0-6 8-6h12L40 8h34l16 16h10q8 0 8 8v8z" fill="${C}"/><path d="M42 12h14v12H32zM60 12h12l12 12H60z" fill="${CEU}"/><rect x="101" y="28" width="7" height="6" rx="2" fill="#FFD447"/>` +
    circulo(30, 42, 11, K) + circulo(84, 42, 11, K) + circulo(30, 42, 5, '#D3D3D3') + circulo(84, 42, 5, '#D3D3D3')),
  um('Disco voador', 104, 56, `<path d="M30 26a22 22 0 0 1 44 0z" fill="${CEU}" stroke="${K}" stroke-width="2"/><ellipse cx="52" cy="32" rx="48" ry="14" fill="#9AA0A6" stroke="${K}" stroke-width="2"/>` +
    [[22, 33], [42, 38], [62, 38], [82, 33]].map(([x, y]) => circulo(x, y, 4, '#FFD447')).join('') + traco('M36 45 25 54M68 45l11 9', K, 3)),
  um('Maçã', 56, 60, `<path d="M28 18C14 6 2 18 4 32c2 16 14 28 24 22 10 6 22-6 24-22 2-14-10-26-24-14z" fill="${C}"/>` + traco('M28 18q0-10 6-14', MARROM, 4) + `<path d="M34 10q10-8 16 0-8 8-16 0z" fill="${FOLHA}"/>`),
  um('Banana', 72, 48, '<path d="M8 8C10 38 46 54 69 30 50 38 24 32 17 7z" fill="#FFD447" stroke="#9A6B00" stroke-width="2" stroke-linejoin="round"/>' + traco('M12 8 11 3', MARROM, 5)),
  um('Coração', 64, 56, `<path d="M32 53C12 39 2 29 2 17a15 15 0 0 1 30-5 15 15 0 0 1 30 5c0 12-10 22-30 36z" fill="${C}"/><ellipse cx="16" cy="15" rx="5" ry="7" fill="#fff" opacity=".5"/>`),
  um('Nuvem', 112, 64, '<path d="M26 58a20 20 0 0 1-3-40 24 24 0 0 1 43-6 18 18 0 0 1 25 12 17 17 0 0 1-3 34z" fill="#fff" stroke="#9AA0A6" stroke-width="2"/>'),
  um('Árvore', 96, 112, `<rect x="40" y="62" width="16" height="48" rx="4" fill="${MARROM}"/>` + circulo(48, 34, 30, FOLHA) + circulo(26, 54, 22, FOLHA) + circulo(70, 54, 22, FOLHA) +
    circulo(34, 36, 5, C) + circulo(62, 28, 5, C) + circulo(68, 58, 5, C)),
  um('Casa', 112, 104, `<rect x="18" y="46" width="76" height="55" fill="#F5DEC3" stroke="${K}" stroke-width="2"/><path d="M6 50 56 8l50 42z" fill="${C}" stroke="${K}" stroke-width="2" stroke-linejoin="round"/>` +
    `<rect x="46" y="67" width="20" height="34" rx="3" fill="${MARROM}"/>` + circulo(61, 84, 2.5, '#FFD447') + `<g fill="${CEU}" stroke="${K}" stroke-width="2"><path d="M24 58h16v16H24zM72 58h16v16H72z"/></g>`),
  { nome: 'Moeda', fantasias: () => [desenho('de frente', 48, 48, moeda(22)), desenho('de lado', 48, 48, moeda(9))] },
  um('Chave', 72, 36, `<circle cx="18" cy="18" r="12" fill="none" stroke="${AMARELO}" stroke-width="8"/>` + traco('M31 18h37M54 19v11M66 19v9', AMARELO, 7)),
  um('Presente', 64, 68, `<rect x="6" y="28" width="52" height="38" rx="4" fill="${ROXO}"/><rect x="3" y="18" width="58" height="14" rx="4" fill="#A55BC2"/>` + traco('M32 20v44', AMARELO, 8) + `<path d="M32 18C20 2 8 8 16 18zm0 0c12-16 24-10 16 0z" fill="${AMARELO}"/>`),
  um('Balão', 48, 88, traco('M24 62q-8 8 0 14t0 10', K, 1.5) + `<ellipse cx="24" cy="30" rx="21" ry="28" fill="${AZUL}"/><path d="M24 56l-5 7h10z" fill="${AZUL}"/><ellipse cx="16" cy="18" rx="5" ry="8" fill="#fff" opacity=".5"/>`),
  um('Bola de futebol', 48, 48, `<circle cx="24" cy="24" r="22" fill="#fff" stroke="${K}" stroke-width="2"/><path d="M24 14l10 7-4 11H18l-4-11z" fill="${K}"/>` + traco('M24 14V3M34 21l11-4M30 32l7 10M18 32l-7 10M14 21 3 17', K, 2)),
  um('Seta', 72, 40, `<path d="M4 13h40V3l24 17-24 17V27H4z" fill="${E}" stroke="${K}" stroke-width="2" stroke-linejoin="round"/>`),
  { nome: 'Botão', fantasias: () => [desenho('solto', 120, 44, botaoDeTela('#046344', 4) + botaoDeTela(E, 1)), desenho('apertado', 120, 44, botaoDeTela('#046344', 4))] },
];

const fundo = (nome, corpo) => desenho(nome, 480, 360, corpo);
const tela = (cor) => `<path d="M0 0h480v360H0z" fill="${cor}"/>`;
const varios = (n, fazer) => Array.from({ length: Math.max(0, n) }, (_, i) => fazer(i)).join('');

// Labirinto sorteado sempre igual: entrada em cima à esquerda, saída embaixo à direita.
function labirinto(colunas, linhas) {
  const w = 480 / colunas, h = 360 / linhas;
  let semente = 7;
  const sortear = (n) => (semente = (semente * 16807) % 2147483647) % n;
  const abertas = new Set();
  const visitadas = new Set([0]);
  const caminho = [0];
  while (caminho.length) {
    const p = caminho[caminho.length - 1];
    const x = p % colunas, y = Math.floor(p / colunas);
    const livres = [x > 0 && p - 1, x < colunas - 1 && p + 1, y > 0 && p - colunas, y < linhas - 1 && p + colunas].filter((q) => q !== false && !visitadas.has(q));
    if (!livres.length) {
      caminho.pop();
      continue;
    }
    const q = livres[sortear(livres.length)];
    abertas.add(`${Math.min(p, q)}-${Math.max(p, q)}`);
    visitadas.add(q);
    caminho.push(q);
  }
  let d = `M0 ${h}V360H${480 - w}M${w} 0H480V${360 - h}`;
  for (let y = 0; y < linhas; y++) {
    for (let x = 0; x < colunas; x++) {
      const p = y * colunas + x;
      if (x < colunas - 1 && !abertas.has(`${p}-${p + 1}`)) d += `M${(x + 1) * w} ${y * h}v${h}`;
      if (y < linhas - 1 && !abertas.has(`${p}-${p + colunas}`)) d += `M${x * w} ${(y + 1) * h}h${w}`;
    }
  }
  return d;
}

const grade = Array.from({ length: 9 }, (_, i) => `<path d="M${i * 60} 0v360"/>`).join('') + Array.from({ length: 7 }, (_, i) => `<path d="M0 ${i * 60}h480"/>`).join('');
const estrelas = Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 137) % 480}" cy="${(i * 89) % 360}" r="${1 + (i % 3) / 2}"/>`).join('');

export const CENARIOS = [
  () => fundo('branco', '<rect width="480" height="360" fill="#fff"/>'),
  () => fundo('campo', '<rect width="480" height="360" fill="#BFE3F5"/><circle cx="400" cy="70" r="30" fill="#FFD447"/><path d="M0 270q120-60 240 0t240 0v90H0z" fill="#4FAE6B"/>'),
  () => fundo('espaço', `<rect width="480" height="360" fill="#141A2E"/><g fill="#fff">${estrelas}</g>`),
  () => fundo('grade', `<rect width="480" height="360" fill="#fff"/><g stroke="#D3D3D3" fill="none">${grade}</g><path d="M240 0v360M0 180h480" stroke="${E}" stroke-width="2"/>`),
  () => fundo('praia', tela(CEU) + circulo(80, 70, 32, '#FFD447') + `<path d="M0 180h480v180H0z" fill="${AZUL}"/><path d="M0 270q80-26 160 0t160 0 160 0v90H0z" fill="#F5DEC3"/>` +
    traco('M40 215h60M250 230h70M360 205h50', '#9CC3F7', 4)),
  () => fundo('fundo do mar', tela('#1B6CA8') + '<path d="M0 322q120-22 240 0t240 0v38H0z" fill="#E8C98E"/>' + traco('M50 332q-22-40 0-70t0-66M88 332q16-30 0-60M430 332q22-36 0-62t6-52', '#2E8B4A', 10) +
    `<g fill="none" stroke="${CEU}" stroke-width="2">${varios(14, (i) => `<circle cx="${(i * 97 + 40) % 460}" cy="${(i * 61 + 30) % 270}" r="${4 + (i % 4) * 2}"/>`)}</g>`),
  () => fundo('cidade', tela('#F7C9A9') + varios(7, (i) => {
    const x = i * 70, y = 90 + ((i * 53) % 110);
    return `<rect x="${x}" y="${y}" width="62" height="${300 - y}" fill="${i % 2 ? '#4A5568' : '#667085'}"/>` +
      varios(Math.floor((270 - y) / 30), (k) => `<path d="M${x + 10} ${y + 12 + k * 30}h14v16h-14zM${x + 38} ${y + 12 + k * 30}h14v16h-14z" fill="#FFD447"/>`);
  }) + '<path d="M0 300h480v60H0z" fill="#2B2F33"/>' + traco('M20 330h40M120 330h40M220 330h40M320 330h40M420 330h40', '#fff', 5)),
  () => fundo('floresta', tela(CEU) + varios(12, (i) => {
    const x = i * 44, y = 120 + ((i * 71) % 70);
    return `<path d="M${x} ${y}l40 110h-80z" fill="${i % 2 ? '#2E8B4A' : E}"/><path d="M${x - 6} ${y + 110}h12v40h-12z" fill="${MARROM}"/>`;
  }) + `<path d="M0 265q120-24 240 0t240 0v95H0z" fill="${FOLHA}"/>`),
  () => fundo('deserto', tela('#FBD38D') + circulo(380, 80, 36, '#FFF3B0') + '<path d="M0 250q120-70 250 0t230-20v130H0z" fill="#E8B466"/><path d="M0 300q140-40 280 0t200-10v70H0z" fill="#D69A4B"/>' +
    traco('M90 290v-80M90 250H68v-26M90 236h22v-24', '#2E8B4A', 14)),
  () => fundo('neve', tela('#A9BCD0') + '<path d="M0 250q120-80 250 0t230-30v140H0z" fill="#EDF4FA"/><path d="M0 310q140-44 280 0t200-10v60H0z" fill="#fff"/>' +
    `<g fill="#fff">${varios(50, (i) => circulo((i * 113) % 480, (i * 79) % 240, 2 + (i % 3), '#fff'))}</g>`),
  () => fundo('noite', tela('#1F2A52') + circulo(390, 70, 34, '#FFF3B0') + circulo(406, 62, 30, '#1F2A52') + `<g fill="#fff">${estrelas}</g>` + '<path d="M0 280q120-70 240 0t240 0v80H0z" fill="#12301F"/>'),
  () => fundo('quarto', tela('#F6E7D2') + `<path d="M0 260h480v100H0z" fill="#B9855A"/><path d="M50 50h110v100H50z" fill="${CEU}" stroke="#fff" stroke-width="8"/>` + traco('M105 50v100M50 100h110', '#fff', 5) +
    `<path d="M290 200h170v90H290z" fill="${AZUL}"/><path d="M290 180h60v30h-60z" fill="#fff"/>` + traco('M290 165v140M460 200v105', MARROM, 12) + `<ellipse cx="170" cy="312" rx="100" ry="28" fill="${C}"/>`),
  () => fundo('sala de aula', tela('#EFE6D8') + `<path d="M0 270h480v90H0z" fill="#B9855A"/><rect x="90" y="40" width="300" height="150" rx="6" fill="#1F5C45" stroke="${MARROM}" stroke-width="10"/>` +
    traco('M130 90h90M130 120h150', '#fff', 4) + varios(3, (i) => `<path d="M${50 + i * 150} 280h90v14h-90z" fill="${MARROM}"/>` + traco(`M${60 + i * 150} 294v50M${130 + i * 150} 294v50`, '#5B3716', 7))),
  () => fundo('futebol', tela(FOLHA) + varios(4, (i) => `<path d="M${i * 120} 0h60v360h-60z" fill="#47A063"/>`) +
    '<g fill="none" stroke="#fff" stroke-width="4"><path d="M20 20h440v320H20zM240 20v320M20 100h70v160H20M460 100h-70v160h70"/><circle cx="240" cy="180" r="50"/></g>'),
  () => fundo('teatro', tela('#2B1B2E') + '<path d="M0 270h480v90H0z" fill="#B9855A"/>' + traco('M60 275 20 360M180 275l-14 85M300 275l14 85M420 275l40 85', '#96683F', 2) +
    '<path d="M0 0h90q-10 170-40 280H0zM480 0h-90q10 170 40 280h50z" fill="#A4243B"/><path d="M0 0h480v40q-40 30-80 0t-80 0-80 0-80 0-80 0-80 0z" fill="#C0314A"/>'),
  () => fundo('labirinto', tela('#fff') + traco(labirinto(6, 5), K, 10)),
];

// WAV mono 8 bits, sintetizado.
function wav(segundos, amostra) {
  const taxa = 11025;
  const n = Math.floor(taxa * segundos);
  const b = new Uint8Array(44 + n);
  const v = new DataView(b.buffer);
  const txt = (p, s) => [...s].forEach((c, i) => { b[p + i] = c.charCodeAt(0); });
  txt(0, 'RIFF'); v.setUint32(4, 36 + n, true); txt(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, taxa, true); v.setUint32(28, taxa, true);
  v.setUint16(32, 1, true); v.setUint16(34, 8, true); txt(36, 'data'); v.setUint32(40, n, true);
  let fase = 0;
  let semente = 1;
  let grave = 0; // ruído sem os agudos
  for (let i = 0; i < n; i++) {
    const t = i / taxa;
    semente = (semente * 16807) % 2147483647;
    const ruido = (semente / 2147483647) * 2 - 1;
    grave += (ruido - grave) * 0.25;
    // a amostra é [frequência, volume] (um tom) ou o próprio valor, de -1 a 1
    let valor = amostra(t / segundos, t, ruido, grave);
    if (Array.isArray(valor)) {
      fase += (2 * Math.PI * valor[0]) / taxa;
      valor = Math.sin(fase) * valor[1];
    }
    b[44 + i] = 128 + Math.round(Math.max(-1, Math.min(1, valor)) * 100);
  }
  return 'data:audio/wav;base64,' + btoa(String.fromCharCode(...b));
}

export const SONS = [
  { nome: 'pop', criar: () => wav(0.12, (p) => [300 + 500 * p, 1 - p]) },
  { nome: 'bip', criar: () => wav(0.2, (p) => [880, p > 0.85 ? (1 - p) * 6 : 0.8]) },
  { nome: 'pulo', criar: () => wav(0.25, (p) => [220 + 660 * p, 1 - p]) },
  { nome: 'moeda', criar: () => wav(0.35, (p) => [p < 0.25 ? 988 : 1319, 1 - p * p]) },
  { nome: 'laser', criar: () => wav(0.3, (p) => [1500 - 1300 * p, 1 - 0.8 * p]) },
  { nome: 'explosão', criar: () => wav(0.9, (p, t, r, grave) => grave * 2.5 * (1 - p) ** 2) },
  { nome: 'erro', criar: () => wav(0.35, (p, t) => (p > 0.45 && p < 0.55 ? 0 : Math.sign(Math.sin(2 * Math.PI * 140 * t)) * 0.5)) },
  { nome: 'vitória', criar: () => wav(0.8, (p) => [[523, 659, 784, 1047][Math.min(3, Math.floor(p * 4))], p > 0.9 ? (1 - p) * 9 : 0.9]) },
  { nome: 'fim de jogo', criar: () => wav(1.1, (p) => [[392, 330, 262, 196][Math.min(3, Math.floor(p * 4))], p > 0.8 ? (1 - p) * 5 : 0.9]) },
  { nome: 'bolha', criar: () => wav(0.18, (p) => [200 + 900 * p * p, Math.sin(Math.PI * p)]) },
  { nome: 'campainha', criar: () => wav(1.2, (p) => [p < 0.4 ? 988 : 784, 1 - (p < 0.4 ? p : (p - 0.4) * 1.6)]) },
  { nome: 'apito', criar: () => wav(0.5, (p) => [2100 + 120 * Math.sin(p * 90), p > 0.9 ? (1 - p) * 8 : 0.8]) },
  { nome: 'buzina', criar: () => wav(0.45, (p, t) => (Math.sign(Math.sin(2 * Math.PI * 330 * t)) + Math.sign(Math.sin(2 * Math.PI * 415 * t))) * (p > 0.9 ? (1 - p) * 3 : 0.3)) },
  { nome: 'mola', criar: () => wav(0.5, (p) => [320 + 220 * Math.sin(p * 45) * (1 - p), 1 - p]) },
  { nome: 'magia', criar: () => wav(0.7, (p) => [800 + 900 * p + 220 * Math.sin(p * 70), Math.sin(Math.PI * p)]) },
  { nome: 'passo', criar: () => wav(0.09, (p, t, r, grave) => grave * 2 * (1 - p)) },
].map((s) => ({ nome: s.nome, criar: () => ({ nome: s.nome, dados: s.criar() }) }));
