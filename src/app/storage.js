// SPDX-License-Identifier: AGPL-3.0-only
// Projetos no IndexedDB: um índice leve e os dados à parte.
import { novoId } from '../core/project.js';

let base;

function abrir() {
  base ||= new Promise((ok, erro) => {
    const p = indexedDB.open('myvrel-logic', 1);
    p.onupgradeneeded = () => {
      p.result.createObjectStore('indice', { keyPath: 'id' });
      p.result.createObjectStore('dados', { keyPath: 'id' });
    };
    p.onsuccess = () => ok(p.result);
    p.onerror = () => erro(p.error);
  });
  return base;
}

async function transacao(modo, fazer) {
  const db = await abrir();
  return new Promise((ok, erro) => {
    const tx = db.transaction(['indice', 'dados'], modo);
    let resultado;
    tx.oncomplete = () => ok(resultado);
    tx.onerror = tx.onabort = () => erro(tx.error);
    fazer(tx.objectStore('indice'), tx.objectStore('dados'), (v) => { resultado = v; });
  });
}

export const listar = () => transacao('readonly', (indice, _, devolver) => {
  indice.getAll().onsuccess = (e) => devolver(e.target.result.sort((a, b) => b.atualizado - a.atualizado));
});

export const ler = (id) => transacao('readonly', (_, dados, devolver) => {
  dados.get(id).onsuccess = (e) => devolver(e.target.result?.projeto);
});

// "esperado" é a data da última gravação que esta aba conhece. Se outra aba
// gravou depois, nada é sobrescrito: o projeto vira uma cópia.
export const gravar = (id, projeto, esperado) => transacao('readwrite', (indice, dados, devolver) => {
  indice.get(id).onsuccess = (e) => {
    const atual = e.target.result;
    const destino = atual && esperado !== atual.atualizado ? novoId() : id;
    const atualizado = Math.max(Date.now(), (atual?.atualizado || 0) + 1);
    indice.put({ id: destino, nome: projeto.nome, atualizado });
    dados.put({ id: destino, projeto });
    devolver({ id: destino, atualizado });
  };
});

export const apagar = (id) => transacao('readwrite', (indice, dados) => {
  indice.delete(id);
  dados.delete(id);
});
