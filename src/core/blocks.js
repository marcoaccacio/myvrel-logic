// SPDX-License-Identifier: AGPL-3.0-only
// Tabela única dos blocos: o editor desenha a partir dela e o gerador escreve o código.
// Textos ficam em app/i18n; aqui só há identificadores.

const N = (v) => ({ t: 'num', v });
const T = (v) => ({ t: 'txt', v });
const B = { t: 'bool' };
const S = { t: 'blocos' };
const M = (menu, v) => ({ t: 'menu', menu, v }); // aceita um repórter no lugar
const F = (menu, v) => ({ t: 'campo', menu, v }); // lista fixa dentro do bloco
const CN = (v) => ({ t: 'camponum', v });
const COR = (v) => ({ t: 'cor', v });
const VAR = { t: 'var' };
const LISTA = { t: 'lista' };

export const MENUS_FIXOS = {
  efeito: ['cor', 'brilho', 'fantasma'],
  efeitoSom: ['tom', 'lado'],
  rotacao: ['tudo', 'esquerda-direita', 'nenhum'],
  camada: ['frente', 'tras'],
  direcaoCamada: ['frente', 'tras'],
  numeroNome: ['numero', 'nome'],
  parar: ['tudo', 'este', 'outros'],
  caneta: ['cor', 'saturacao', 'brilho', 'transparencia'],
  instrumento: ['1', '2', '3', '4', '5', '6', '7', '8'],
  tambor: ['1', '2', '3', '4', '5', '6', '7', '8'],
  arrasto: ['arrastavel', 'fixo'],
  atual: ['ano', 'mes', 'dia', 'dia_semana', 'hora', 'minuto', 'segundo'],
  matematica: ['abs', 'piso', 'teto', 'raiz', 'sen', 'cos', 'tan', 'asen', 'acos', 'atan', 'ln', 'log', 'exp', 'exp10'],
  tecla: ['espaco', 'cima', 'baixo', 'esquerda', 'direita', 'enter', 'qualquer',
    ...'abcdefghijklmnopqrstuvwxyz0123456789'],
};

// Menus cujo conteúdo depende do projeto.
export const MENUS_DINAMICOS = ['alvoMover', 'alvoApontar', 'alvoTocar', 'alvoDistancia', 'alvoClone',
  'fantasia', 'cenarioMudar', 'cenario', 'som', 'mensagem', 'objeto', 'propriedade'];

export const CATEGORIAS = ['movimento', 'aparencia', 'som', 'musica', 'eventos', 'controle', 'sensores', 'operadores', 'caneta', 'variaveis', 'meusblocos'];

const lista = [];
function def(categoria, tipo, forma, args, js, so) {
  lista.push({ tipo, categoria, forma, args, js, so });
}

// Expressões devolvem [código, tipo, precedência].
const atomo = (code, tipo = 'any') => [code, tipo, 20];

/* movimento */
const mov = (...a) => def('movimento', ...a, 'ator');
mov('mov_mover', 'cmd', { PASSOS: N(10) }, (c) => `eu.mover(${c.n('PASSOS')});`);
mov('mov_girar_dir', 'cmd', { GRAUS: N(15) }, (c) => `eu.girar(${c.n('GRAUS')});`);
mov('mov_girar_esq', 'cmd', { GRAUS: N(15) }, (c) => `eu.girar(${c.neg('GRAUS')});`);
mov('mov_ir_para', 'cmd', { ALVO: M('alvoMover', '_aleatorio_') }, (c) => `eu.irParaAlvo(${c.a('ALVO')});`);
mov('mov_ir_xy', 'cmd', { X: N(0), Y: N(0) }, (c) => `eu.irPara(${c.n('X')}, ${c.n('Y')});`);
mov('mov_deslizar_para', 'cmd', { SEGS: N(1), ALVO: M('alvoMover', '_aleatorio_') }, (c) => `await eu.deslizarPara(${c.n('SEGS')}, ${c.a('ALVO')});`);
mov('mov_deslizar_xy', 'cmd', { SEGS: N(1), X: N(0), Y: N(0) }, (c) => `await eu.deslizar(${c.n('SEGS')}, ${c.n('X')}, ${c.n('Y')});`);
mov('mov_apontar', 'cmd', { DIR: N(90) }, (c) => `eu.apontar(${c.n('DIR')});`);
mov('mov_apontar_para', 'cmd', { ALVO: M('alvoApontar', '_mouse_') }, (c) => `eu.apontarPara(${c.a('ALVO')});`);
mov('mov_mudar_x', 'cmd', { DX: N(10) }, (c) => `eu.mudarX(${c.n('DX')});`);
mov('mov_def_x', 'cmd', { X: N(0) }, (c) => `eu.definirX(${c.n('X')});`);
mov('mov_mudar_y', 'cmd', { DY: N(10) }, (c) => `eu.mudarY(${c.n('DY')});`);
mov('mov_def_y', 'cmd', { Y: N(0) }, (c) => `eu.definirY(${c.n('Y')});`);
mov('mov_quicar', 'cmd', {}, () => 'eu.quicarNaBorda();');
mov('mov_rotacao', 'cmd', { ESTILO: F('rotacao', 'esquerda-direita') }, (c) => `eu.estiloRotacao(${c.q(c.f('ESTILO'))});`);
mov('mov_x', 'num', {}, () => atomo('eu.x', 'num'));
mov('mov_y', 'num', {}, () => atomo('eu.y', 'num'));
mov('mov_dir', 'num', {}, () => atomo('eu.direcao', 'num'));

/* aparência */
const apa = (...a) => def('aparencia', ...a);
apa('apa_dizer_por', 'cmd', { TEXTO: T('Olá!'), SEGS: N(2) }, (c) => `await eu.dizerPor(${c.a('TEXTO')}, ${c.n('SEGS')});`, 'ator');
apa('apa_dizer', 'cmd', { TEXTO: T('Olá!') }, (c) => `eu.dizer(${c.a('TEXTO')});`, 'ator');
apa('apa_pensar_por', 'cmd', { TEXTO: T('Hum...'), SEGS: N(2) }, (c) => `await eu.pensarPor(${c.a('TEXTO')}, ${c.n('SEGS')});`, 'ator');
apa('apa_pensar', 'cmd', { TEXTO: T('Hum...') }, (c) => `eu.pensar(${c.a('TEXTO')});`, 'ator');
apa('apa_mudar_fantasia', 'cmd', { FANTASIA: M('fantasia') }, (c) => `eu.mudarFantasia(${c.a('FANTASIA')});`, 'ator');
apa('apa_prox_fantasia', 'cmd', {}, () => 'eu.proximaFantasia();', 'ator');
apa('apa_mudar_cenario', 'cmd', { CENARIO: M('cenarioMudar') }, (c) => `palco.mudarFantasia(${c.a('CENARIO')});`);
apa('apa_mudar_cenario_esperar', 'cmd', { CENARIO: M('cenarioMudar') }, (c) => `await palco.mudarCenarioEEsperar(${c.a('CENARIO')});`);
apa('apa_prox_cenario', 'cmd', {}, () => 'palco.proximaFantasia();');
apa('apa_mudar_tamanho', 'cmd', { D: N(10) }, (c) => `eu.mudarTamanho(${c.n('D')});`, 'ator');
apa('apa_def_tamanho', 'cmd', { P: N(100) }, (c) => `eu.definirTamanho(${c.n('P')});`, 'ator');
apa('apa_mudar_efeito', 'cmd', { EFEITO: F('efeito', 'cor'), V: N(25) }, (c) => `eu.mudarEfeito(${c.q(c.f('EFEITO'))}, ${c.n('V')});`);
apa('apa_def_efeito', 'cmd', { EFEITO: F('efeito', 'cor'), V: N(0) }, (c) => `eu.definirEfeito(${c.q(c.f('EFEITO'))}, ${c.n('V')});`);
apa('apa_limpar_efeitos', 'cmd', {}, () => 'eu.limparEfeitos();');
apa('apa_mostrar', 'cmd', {}, () => 'eu.aparecer();', 'ator');
apa('apa_esconder', 'cmd', {}, () => 'eu.esconder();', 'ator');
apa('apa_camada', 'cmd', { CAMADA: F('camada', 'frente') }, (c) => `eu.irParaCamada(${c.q(c.f('CAMADA'))});`, 'ator');
apa('apa_camadas', 'cmd', { N: N(1), DIRECAO: F('direcaoCamada', 'frente') },
  (c) => `eu.mudarCamada(${c.f('DIRECAO') === 'tras' ? c.neg('N') : c.n('N')});`, 'ator');
apa('apa_num_fantasia', 'txt', { QUAL: F('numeroNome', 'numero') }, (c) => atomo(c.f('QUAL') === 'nome' ? 'eu.nomeFantasia' : 'eu.numeroFantasia', c.f('QUAL') === 'nome' ? 'txt' : 'num'), 'ator');
apa('apa_num_cenario', 'txt', { QUAL: F('numeroNome', 'numero') }, (c) => atomo(c.f('QUAL') === 'nome' ? 'palco.nomeFantasia' : 'palco.numeroFantasia', c.f('QUAL') === 'nome' ? 'txt' : 'num'));
apa('apa_tamanho', 'num', {}, () => atomo('eu.tamanho', 'num'), 'ator');

/* som */
const som = (...a) => def('som', ...a);
som('som_tocar_ate', 'cmd', { SOM: M('som') }, (c) => `await eu.tocarSomAteOFim(${c.a('SOM')});`);
som('som_tocar', 'cmd', { SOM: M('som') }, (c) => `eu.tocarSom(${c.a('SOM')});`);
som('som_parar', 'cmd', {}, () => 'eu.pararSons();');
som('som_mudar_efeito', 'cmd', { EFEITO: F('efeitoSom', 'tom'), V: N(10) }, (c) => `eu.mudarEfeitoSom(${c.q(c.f('EFEITO'))}, ${c.n('V')});`);
som('som_def_efeito', 'cmd', { EFEITO: F('efeitoSom', 'tom'), V: N(100) }, (c) => `eu.definirEfeitoSom(${c.q(c.f('EFEITO'))}, ${c.n('V')});`);
som('som_limpar_efeitos', 'cmd', {}, () => 'eu.limparEfeitosSom();');
som('som_mudar_volume', 'cmd', { V: N(-10) }, (c) => `eu.mudarVolume(${c.n('V')});`);
som('som_def_volume', 'cmd', { V: N(100) }, (c) => `eu.definirVolume(${c.n('V')});`);
som('som_volume', 'num', {}, () => atomo('eu.volume', 'num'));

/* música */
const mus = (...a) => def('musica', ...a);
mus('mus_tambor', 'cmd', { TAMBOR: M('tambor', '1'), BATIDAS: N(0.25) }, (c) => `await eu.tocarTambor(${c.a('TAMBOR')}, ${c.n('BATIDAS')});`);
mus('mus_pausa', 'cmd', { BATIDAS: N(0.25) }, (c) => `await eu.pausar(${c.n('BATIDAS')});`);
mus('mus_nota', 'cmd', { NOTA: N(60), BATIDAS: N(0.25) }, (c) => `await eu.tocarNota(${c.n('NOTA')}, ${c.n('BATIDAS')});`);
mus('mus_instrumento', 'cmd', { INSTRUMENTO: M('instrumento', '1') }, (c) => `eu.definirInstrumento(${c.a('INSTRUMENTO')});`);
mus('mus_def_andamento', 'cmd', { BPM: N(60) }, (c) => `${c.usar('definirAndamento')}(${c.n('BPM')});`);
mus('mus_mudar_andamento', 'cmd', { BPM: N(20) }, (c) => `${c.usar('mudarAndamento')}(${c.n('BPM')});`);
mus('mus_andamento', 'num', {}, (c) => atomo(c.usar('andamento') + '()', 'num'));

/* eventos: nos chapéus, js() devolve [método, argumento] */
const ev = (...a) => def('eventos', ...a);
ev('ev_bandeira', 'chapeu', {}, () => ['aoClicarBandeira']);
ev('ev_tecla', 'chapeu', { TECLA: F('tecla', 'espaco') }, (c) => ['aoPressionarTecla', c.q(c.f('TECLA'))]);
ev('ev_clique', 'chapeu', {}, () => ['aoClicar']);
ev('ev_cenario', 'chapeu', { CENARIO: F('cenario') }, (c) => ['aoMudarCenario', c.q(c.f('CENARIO'))]);
ev('ev_cronometro', 'chapeu', { N: CN(10) }, (c) => ['aoPassarCronometro', String(c.numero(c.f('N')))]);
ev('ev_receber', 'chapeu', { MSG: F('mensagem') }, (c) => ['aoReceber', c.q(c.f('MSG'))]);
ev('ev_transmitir', 'cmd', { MSG: M('mensagem') }, (c) => `eu.transmitir(${c.a('MSG')});`);
ev('ev_transmitir_esperar', 'cmd', { MSG: M('mensagem') }, (c) => `await eu.transmitirEEsperar(${c.a('MSG')});`);

/* controle */
const ct = (...a) => def('controle', ...a);
ct('ct_esperar', 'cmd', { SEGS: N(1) }, (c) => `await eu.esperar(${c.n('SEGS')});`);
ct('ct_repetir', 'cmd', { N: N(10), DO: S }, (c) => {
  const i = c.laco();
  const vezes = c.n('N');
  // como no Scratch: a quantidade é arredondada e calculada uma vez só
  const inicio = /^\d+$/.test(vezes) ? `${i} = 0; ${i} < ${vezes}` : `${i} = 0, ${i}Max = Math.round(${vezes}); ${i} < ${i}Max`;
  return `for (let ${inicio}; ${i}++) {\n${c.s('DO', 1, '  await eu.quadro();')}\n}`;
});
ct('ct_sempre', 'cmd', { DO: S }, (c) => `while (true) {\n${c.s('DO', 0, '  await eu.quadro();')}\n}`);
ct('ct_se', 'cmd', { COND: B, DO: S }, (c) => `if (${c.b('COND')}) {\n${c.s('DO')}\n}`);
ct('ct_se_senao', 'cmd', { COND: B, DO: S, SENAO: S }, (c) => `if (${c.b('COND')}) {\n${c.s('DO')}\n} else {\n${c.s('SENAO')}\n}`);
ct('ct_esperar_ate', 'cmd', { COND: B }, (c) => `await eu.esperarAte(() => ${c.b('COND')});`);
ct('ct_repetir_ate', 'cmd', { COND: B, DO: S }, (c) => `while (!${c.b('COND', 15)}) {\n${c.s('DO', 0, '  await eu.quadro();')}\n}`);
ct('ct_parar', 'cmd', { OP: F('parar', 'tudo') }, (c) => (c.f('OP') === 'tudo' ? 'eu.pararTudo();' : c.f('OP') === 'outros' ? 'eu.pararOutros();' : 'return;'));
ct('ct_como_clone', 'chapeu', {}, () => ['aoComecarComoClone'], 'ator');
ct('ct_criar_clone', 'cmd', { ALVO: M('alvoClone', '_eu_') }, (c) => `eu.clonar(${c.a('ALVO')});`);
ct('ct_apagar_clone', 'cmd', {}, () => 'eu.apagarClone();', 'ator');

/* sensores */
const se = (...a) => def('sensores', ...a);
se('se_tocando', 'bool', { ALVO: M('alvoTocar', '_mouse_') }, (c) => atomo(`eu.tocando(${c.a('ALVO')})`, 'bool'), 'ator');
se('se_tocando_cor', 'bool', { COR: COR('#e36359') }, (c) => atomo(`eu.tocandoCor(${c.q(c.f('COR'))})`, 'bool'), 'ator');
se('se_cor_tocando_cor', 'bool', { C1: COR('#058e65'), C2: COR('#e36359') }, (c) => atomo(`eu.corTocandoCor(${c.q(c.f('C1'))}, ${c.q(c.f('C2'))})`, 'bool'), 'ator');
se('se_distancia', 'num', { ALVO: M('alvoDistancia', '_mouse_') }, (c) => atomo(`eu.distanciaAte(${c.a('ALVO')})`, 'num'), 'ator');
se('se_perguntar', 'cmd', { TEXTO: T('Qual é o seu nome?') }, (c) => `await eu.perguntar(${c.a('TEXTO')});`);
se('se_resposta', 'txt', {}, (c) => atomo(c.usar('resposta') + '()'));
se('se_tecla', 'bool', { TECLA: M('tecla', 'espaco') }, (c) => atomo(`${c.usar('teclaPressionada')}(${c.a('TECLA')})`, 'bool'));
se('se_mouse_abaixado', 'bool', {}, (c) => atomo(c.usar('mouseAbaixado') + '()', 'bool'));
se('se_mouse_x', 'num', {}, (c) => atomo(c.usar('mouseX') + '()', 'num'));
se('se_mouse_y', 'num', {}, (c) => atomo(c.usar('mouseY') + '()', 'num'));
se('se_arrasto', 'cmd', { MODO: F('arrasto', 'arrastavel') }, (c) => `eu.arrastar(${c.f('MODO') === 'arrastavel'});`, 'ator');
se('se_cronometro', 'num', {}, (c) => atomo(c.usar('cronometro') + '()', 'num'));
se('se_zerar', 'cmd', {}, (c) => `${c.usar('zerarCronometro')}();`);
se('se_de', 'txt', { PROP: F('propriedade', 'x'), OBJ: F('objeto', '_palco_') }, (c) => {
  // "var:nome" é uma variável; assim uma variável "x" não se confunde com a posição x
  const prop = c.f('PROP');
  const [funcao, nome] = prop.startsWith('var:') ? ['variavelDe', prop.slice(4)] : ['de', prop];
  return atomo(`${c.usar(funcao)}(${c.q(nome)}, ${c.q(c.f('OBJ'))})`);
});
se('se_atual', 'num', { UNIDADE: F('atual', 'ano') }, (c) => atomo(`${c.usar('atual')}(${c.q(c.f('UNIDADE'))})`, 'num'));
se('se_dias', 'num', {}, (c) => atomo(c.usar('diasDesde2000') + '()', 'num'));

/* operadores */
const op = (...a) => def('operadores', ...a);
const bin = (sinal, prec) => (c) => [`${c.n('A', prec)} ${sinal} ${c.n('B', prec + 1)}`, 'num', prec];
op('op_soma', 'num', { A: N(''), B: N('') }, bin('+', 12));
op('op_sub', 'num', { A: N(''), B: N('') }, bin('-', 12));
op('op_mult', 'num', { A: N(''), B: N('') }, bin('*', 13));
op('op_div', 'num', { A: N(''), B: N('') }, bin('/', 13));
const fn = (nome, tipo, ...args) => (c) => atomo(`${c.usar(nome)}(${args.map((x) => (x[0] === '#' ? c.n(x.slice(1)) : c.a(x))).join(', ')})`, tipo);
op('op_aleatorio', 'num', { A: N(1), B: N(10) }, fn('aleatorio', 'num', 'A', 'B'));
const comparar = (sinal, nome) => (c) => (c.numerico('A') && c.numerico('B')
  ? [`${c.n('A', 10)} ${sinal} ${c.n('B', 11)}`, 'bool', 10]
  : atomo(`${c.usar(nome)}(${c.a('A')}, ${c.a('B')})`, 'bool'));
op('op_maior', 'bool', { A: T(''), B: T('50') }, comparar('>', 'maior'));
op('op_menor', 'bool', { A: T(''), B: T('50') }, comparar('<', 'menor'));
op('op_igual', 'bool', { A: T(''), B: T('50') }, comparar('===', 'igual'));
op('op_e', 'bool', { A: B, B }, (c) => [`${c.b('A', 5)} && ${c.b('B', 6)}`, 'bool', 5]);
op('op_ou', 'bool', { A: B, B }, (c) => [`${c.b('A', 4)} || ${c.b('B', 5)}`, 'bool', 4]);
op('op_nao', 'bool', { A: B }, (c) => [`!${c.b('A', 15)}`, 'bool', 15]);
op('op_juntar', 'txt', { A: T('maçã '), B: T('banana') }, fn('juntar', 'txt', 'A', 'B'));
op('op_letra', 'txt', { N: N(1), TEXTO: T('maçã') }, fn('letra', 'txt', '#N', 'TEXTO'));
op('op_tamanho', 'num', { TEXTO: T('maçã') }, fn('tamanho', 'num', 'TEXTO'));
op('op_contem', 'bool', { A: T('maçã'), B: T('a') }, fn('contem', 'bool', 'A', 'B'));
op('op_resto', 'num', { A: N(''), B: N('') }, fn('resto', 'num', '#A', '#B'));
op('op_arredondar', 'num', { N: N('') }, (c) => atomo(`Math.round(${c.n('N')})`, 'num'));
const MAT = { abs: 'Math.abs', piso: 'Math.floor', teto: 'Math.ceil', raiz: 'Math.sqrt', ln: 'Math.log', log: 'Math.log10', exp: 'Math.exp' };
op('op_math', 'num', { OP: F('matematica', 'abs'), N: N('') }, (c) => {
  const o = c.f('OP');
  if (o === 'exp10') return [`10 ** ${c.n('N', 15)}`, 'num', 14];
  const trig = { sen: 'seno', cos: 'cosseno', tan: 'tangente', asen: 'arcoSeno', acos: 'arcoCosseno', atan: 'arcoTangente' };
  const f = Object.hasOwn(MAT, o) ? MAT[o] : c.usar(Object.hasOwn(trig, o) ? trig[o] : 'seno');
  return atomo(`${f}(${c.n('N')})`, 'num');
});

/* caneta */
const can = (...a) => def('caneta', ...a);
can('can_apagar', 'cmd', {}, () => 'eu.apagarCaneta();');
can('can_carimbar', 'cmd', {}, () => 'eu.carimbar();', 'ator');
can('can_abaixar', 'cmd', {}, () => 'eu.abaixarCaneta();', 'ator');
can('can_levantar', 'cmd', {}, () => 'eu.levantarCaneta();', 'ator');
can('can_cor', 'cmd', { COR: COR('#e36359') }, (c) => `eu.corDaCaneta(${c.q(c.f('COR'))});`, 'ator');
can('can_mudar', 'cmd', { PROP: F('caneta', 'cor'), V: N(10) }, (c) => `eu.mudarCaneta(${c.q(c.f('PROP'))}, ${c.n('V')});`, 'ator');
can('can_def', 'cmd', { PROP: F('caneta', 'cor'), V: N(50) }, (c) => `eu.definirCaneta(${c.q(c.f('PROP'))}, ${c.n('V')});`, 'ator');
can('can_mudar_tamanho', 'cmd', { T: N(1) }, (c) => `eu.mudarTamanhoCaneta(${c.n('T')});`, 'ator');
can('can_def_tamanho', 'cmd', { T: N(1) }, (c) => `eu.definirTamanhoCaneta(${c.n('T')});`, 'ator');

/* variáveis e listas */
const va = (...a) => def('variaveis', ...a);
va('var_valor', 'txt', { VAR }, (c) => atomo(c.ref('VAR')));
va('var_def', 'cmd', { VAR, VALOR: T('0') }, (c) => `${c.ref('VAR', true)} = ${c.a('VALOR')};`);
va('var_mudar', 'cmd', { VAR, VALOR: N(1) }, (c) => `${c.ref('VAR', true)} = ${c.usar('num')}(${c.ref('VAR')}) + ${c.n('VALOR', 13)};`);
va('var_mostrar', 'cmd', { VAR }, (c) => `eu.mostrarVariavel(${c.nomeVar('VAR')});`);
va('var_esconder', 'cmd', { VAR }, (c) => `eu.esconderVariavel(${c.nomeVar('VAR')});`);
va('lis_valor', 'txt', { LISTA }, (c) => atomo(`${c.usar('juntarLista')}(${c.ref('LISTA')})`, 'txt'));
va('lis_adicionar', 'cmd', { ITEM: T('coisa'), LISTA }, (c) => `${c.ref('LISTA', true)}.push(${c.a('ITEM')});`);
va('lis_apagar', 'cmd', { INDICE: N(1), LISTA }, (c) => `${c.usar('apagarItem')}(${c.ref('LISTA', true)}, ${c.a('INDICE')});`);
va('lis_limpar', 'cmd', { LISTA }, (c) => `${c.ref('LISTA', true)}.length = 0;`);
va('lis_inserir', 'cmd', { ITEM: T('coisa'), INDICE: N(1), LISTA }, (c) => `${c.usar('inserirItem')}(${c.ref('LISTA', true)}, ${c.a('INDICE')}, ${c.a('ITEM')});`);
va('lis_substituir', 'cmd', { INDICE: N(1), LISTA, ITEM: T('coisa') }, (c) => `${c.usar('substituirItem')}(${c.ref('LISTA', true)}, ${c.a('INDICE')}, ${c.a('ITEM')});`);
va('lis_item', 'txt', { INDICE: N(1), LISTA }, (c) => atomo(`${c.usar('item')}(${c.ref('LISTA')}, ${c.a('INDICE')})`));
va('lis_posicao', 'num', { ITEM: T('coisa'), LISTA }, (c) => atomo(`${c.usar('posicaoNaLista')}(${c.ref('LISTA')}, ${c.a('ITEM')})`, 'num'));
va('lis_tamanho', 'num', { LISTA }, (c) => atomo(`${c.ref('LISTA')}.length`, 'num'));
va('lis_contem', 'bool', { LISTA, ITEM: T('coisa') }, (c) => atomo(`${c.usar('listaContem')}(${c.ref('LISTA')}, ${c.a('ITEM')})`, 'bool'));
va('lis_mostrar', 'cmd', { LISTA }, (c) => `eu.mostrarVariavel(${c.nomeVar('LISTA')});`);
va('lis_esconder', 'cmd', { LISTA }, (c) => `eu.esconderVariavel(${c.nomeVar('LISTA')});`);

export const BLOCOS = new Map(lista.map((d) => [d.tipo, d]));

export const TIPOS_DE_MENU = [...new Set(lista.flatMap((d) => Object.values(d.args).filter((a) => a.t === 'menu').map((a) => a.menu)))];

// Blocos do próprio Blockly que usamos (blocos próprios e parâmetros).
export const TIPOS_BLOCKLY = ['procedures_defnoreturn', 'procedures_callnoreturn', 'variables_get'];
