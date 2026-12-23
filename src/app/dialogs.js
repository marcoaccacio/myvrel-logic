// SPDX-License-Identifier: AGPL-3.0-only
import { el, botaoIcone } from './dom.js';
import { ui as t } from './i18n/pt-BR.js';

// Janela modal. Resolve com o "valor" do botão clicado, ou null se fechada.
export function abrirJanela(titulo, conteudo, acoes = [], { larga = false, classe = '', aoCriar } = {}) {
  return new Promise((ok) => {
    let resultado = null;
    const d = el('dialog', { className: ['janela', larga && 'larga', classe].filter(Boolean).join(' ') });
    const fechar = (valor = null) => {
      resultado = valor;
      d.close();
    };
    const form = el('form', { method: 'dialog' },
      el('header', {}, el('h2', {}, titulo), botaoIcone('fechar', t.fechar, () => fechar())),
      el('div', { className: 'corpo' }, conteudo),
      acoes.length ? el('footer', {}, acoes.map((a) => el('button', {
        type: a.principal ? 'submit' : 'button',
        className: a.principal ? 'principal' : '',
        'data-grupo': a.grupo,
        hidden: a.oculto,
        onclick: a.principal ? undefined : () => (a.fazer ? a.fazer() : fechar(a.valor ?? null)),
      }, a.texto))) : null);
    form.onsubmit = (e) => {
      e.preventDefault();
      const p = acoes.find((a) => a.principal);
      if (p?.fazer) p.fazer();
      else fechar(p?.valor ?? null);
    };
    d.append(form);
    d.onclose = () => {
      d.remove();
      ok(resultado);
    };
    document.body.append(d);
    d.showModal();
    d.querySelector('input:not([type=radio])')?.select();
    aoCriar?.(fechar);
  });
}

export async function perguntar(titulo, valor = '') {
  const entrada = el('input', { value: valor, maxLength: 100, 'aria-label': titulo });
  const ok = await abrirJanela(titulo, entrada, [{ texto: t.cancelar }, { texto: t.ok, valor: true, principal: true }]);
  return ok ? entrada.value : null;
}

export const confirmar = async (mensagem) =>
  !!(await abrirJanela(mensagem, null, [{ texto: t.cancelar }, { texto: t.ok, valor: true, principal: true }]));

export const avisar = (mensagem) => abrirJanela(mensagem, null, [{ texto: t.ok, principal: true }]);
// avisa e devolve true se não cabe mais um item
export function cheio(lista, max) {
  if (lista.length < max) return false;
  avisar(t.limite);
  return true;
}
