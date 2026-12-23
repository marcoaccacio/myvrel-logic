// SPDX-License-Identifier: AGPL-3.0-only
// Desenhos e sons originais, gerados em código: nada de arquivo binário no repositório.

const svg = (w, h, corpo) => 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${corpo}</svg>`);
const desenho = (nome, w, h, corpo) => ({ nome, dados: svg(w, h, corpo), w, h, cx: w / 2, cy: h / 2 });

const E = '#058E65';
const C = '#E36359';
const K = '#1E2422';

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
];

const fundo = (nome, corpo) => desenho(nome, 480, 360, corpo);
const grade = Array.from({ length: 9 }, (_, i) => `<path d="M${i * 60} 0v360"/>`).join('') + Array.from({ length: 7 }, (_, i) => `<path d="M0 ${i * 60}h480"/>`).join('');
const estrelas = Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 137) % 480}" cy="${(i * 89) % 360}" r="${1 + (i % 3) / 2}"/>`).join('');

export const CENARIOS = [
  () => fundo('branco', '<rect width="480" height="360" fill="#fff"/>'),
  () => fundo('campo', '<rect width="480" height="360" fill="#BFE3F5"/><circle cx="400" cy="70" r="30" fill="#FFD447"/><path d="M0 270q120-60 240 0t240 0v90H0z" fill="#4FAE6B"/>'),
  () => fundo('espaço', `<rect width="480" height="360" fill="#141A2E"/><g fill="#fff">${estrelas}</g>`),
  () => fundo('grade', `<rect width="480" height="360" fill="#fff"/><g stroke="#D3D3D3" fill="none">${grade}</g><path d="M240 0v360M0 180h480" stroke="${E}" stroke-width="2"/>`),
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
  for (let i = 0; i < n; i++) {
    const t = i / taxa;
    const [freq, vol] = amostra(t / segundos);
    fase += (2 * Math.PI * freq) / taxa;
    b[44 + i] = 128 + Math.round(Math.sin(fase) * 100 * vol);
  }
  return 'data:audio/wav;base64,' + btoa(String.fromCharCode(...b));
}

export const SONS = [
  { nome: 'pop', criar: () => wav(0.12, (p) => [300 + 500 * p, 1 - p]) },
  { nome: 'bip', criar: () => wav(0.2, (p) => [880, p > 0.85 ? (1 - p) * 6 : 0.8]) },
  { nome: 'pulo', criar: () => wav(0.25, (p) => [220 + 660 * p, 1 - p]) },
  { nome: 'moeda', criar: () => wav(0.35, (p) => [p < 0.25 ? 988 : 1319, 1 - p * p]) },
].map((s) => ({ nome: s.nome, criar: () => ({ nome: s.nome, dados: s.criar() }) }));
