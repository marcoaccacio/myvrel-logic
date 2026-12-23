// SPDX-License-Identifier: AGPL-3.0-only
// Criação de elementos sem innerHTML: texto do usuário nunca vira marcação.
export function el(tag, props = {}, ...filhos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) n[k] = v;
    else if (k in n) n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...filhos.flat().filter((f) => f !== null && f !== undefined && f !== false));
  return n;
}

// Ícones: só estes textos fixos passam por innerHTML.
const CAMINHOS = {
  novo: '<path d="M12 5v14M5 12h14"/>',
  projetos: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  abrir: '<path d="M12 16V4m0 0L7 9m5-5 5 5M5 20h14"/>',
  salvar: '<path d="M12 4v12m0 0-5-5m5 5 5-5M5 20h14"/>',
  codigo: '<path d="m8 7-5 5 5 5m8-10 5 5-5 5"/>',
  telaCheia: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5m11-5v5h-5"/>',
  olho: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  olhoNao: '<path d="M3 3l18 18M10 5.2A10 10 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-3 3.7M6 6.6C3.600 8.300 2 12 2 12s4 7 10 7a10 10 0 0 0 4-.8"/>',
  apagar: '<path d="M4 7h16M10 7V4h4v3m-8 0 1 13h10l1-13M10 11v6m4-6v6"/>',
  duplicar: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4V5a1 1 0 0 1 1-1h10v1"/>',
  cima: '<path d="m6 14 6-6 6 6"/>',
  baixo: '<path d="m6 10 6 6 6-6"/>',
  tocar: '<path d="M7 4l13 8-13 8z" fill="currentColor"/>',
  fechar: '<path d="M6 6l12 12M18 6 6 18"/>',
};

export function icone(nome) {
  const s = el('span', { className: 'icone', 'aria-hidden': 'true' });
  s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${CAMINHOS[nome]}</svg>`;
  return s;
}

export const botaoIcone = (nome, rotulo, onclick, className = 'botao-icone') =>
  el('button', { type: 'button', className, title: rotulo, 'aria-label': rotulo, onclick }, icone(nome));

export function baixar(nome, conteudo, tipo) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  el('a', { href: url, download: nome }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export const nomeDeArquivo = (nome) => nome.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 60) || 'projeto';
