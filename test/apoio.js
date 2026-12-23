// Montagem curta de blocos no formato de serialização do Blockly.
let seq = 0;
export const b = (type, { inputs, fields, extraState } = {}) => ({ type, id: 'b' + ++seq, ...(fields && { fields }), ...(inputs && { inputs }), ...(extraState && { extraState }) });
export const n = (v) => ({ shadow: { type: 'numero', id: 's' + ++seq, fields: { NUM: v } } });
export const t = (v) => ({ shadow: { type: 'texto', id: 's' + ++seq, fields: { TEXT: v } } });
export const menu = (kind, v) => ({ shadow: { type: 'menu_' + kind, id: 's' + ++seq, fields: { OP: v } } });
export const e = (block) => ({ block });
export const pilha = (...blocks) => {
  for (let i = blocks.length - 2; i >= 0; i--) blocks[i].next = { block: blocks[i + 1] };
  return blocks[0];
};
export const ws = (...tops) => ({ blocks: { languageVersion: 0, blocks: tops } });

export function projeto({ blocos = ws(), palco = ws(), variaveis = [], locais = [], nome = 'Robô', atores } = {}) {
  const ator = { nome, x: 0, y: 0, direcao: 90, tamanho: 100, visivel: true, rotacao: 'tudo', arrastavel: false, fantasia: 0, volume: 100, variaveis: locais, fantasias: [{ nome: 'a', dados: '', w: 40, h: 40, cx: 20, cy: 20 }], sons: [], blocos };
  return {
    formato: 'myvrellogic', versao: 1, nome: 'Teste', mensagens: ['mensagem1'], variaveis,
    palco: { fantasia: 0, volume: 100, variaveis: [], fantasias: [{ nome: 'branco', dados: '', w: 480, h: 360, cx: 240, cy: 180 }, { nome: 'ceu', dados: '', w: 480, h: 360, cx: 240, cy: 180 }], sons: [], blocos: palco },
    atores: atores || [ator],
  };
}
