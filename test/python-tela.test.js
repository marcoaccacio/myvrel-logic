// SPDX-License-Identifier: AGPL-3.0-only
// A parte do motor Python que usa pygame: imagens, colisões, caneta, teclado,
// mouse, perguntas e som. Roda sem janela de verdade (SDL "dummy").
// Precisa de Python com pygame-ce; MYVREL_PYTHON aponta outro Python (um venv).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import zlib from 'node:zlib';
import { paraWav } from '../src/core/wav.js';
import { projeto, ws } from './apoio.js';
import { montarPasta, PYTHON } from './apoio-python.js';

let semPygame = false;
try {
  execFileSync(PYTHON, ['-c', 'import pygame'], { stdio: 'ignore' });
} catch {
  semPygame = 'pygame não encontrado (pip install pygame-ce, ou aponte MYVREL_PYTHON)';
}

function png(w, h, pixel) {
  const bruto = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) bruto.set(pixel(x, y), y * (w * 4 + 1) + 1 + x * 4);
  const bloco = (tipo, dados) => {
    const b = Buffer.alloc(12 + dados.length);
    b.writeUInt32BE(dados.length, 0);
    b.write(tipo, 4, 'latin1');
    dados.copy(b, 8);
    b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + dados.length)), 8 + dados.length);
    return b;
  };
  const cabeca = Buffer.alloc(13);
  cabeca.writeUInt32BE(w, 0);
  cabeca.writeUInt32BE(h, 4);
  cabeca.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', cabeca), bloco('IDAT', zlib.deflateSync(bruto)), bloco('IEND', Buffer.alloc(0))]);
}

const VERMELHO = [255, 0, 0, 255];
const AZUL = [0, 0, 255, 255];
const BRANCO = [255, 255, 255, 255];
const NADA = [0, 0, 0, 0];

function montar(condutor) {
  const midias = new Map([
    ['data:quadrado', png(80, 80, () => VERMELHO)],
    ['data:canto', png(80, 80, (x, y) => (x + y < 60 ? AZUL : NADA))], // só o canto de cima à esquerda
    ['data:branco', png(480, 360, () => BRANCO)],
    ['data:metade', png(960, 720, (x) => (x < 480 ? AZUL : BRANCO))],
    ['data:som', paraWav(Float32Array.from({ length: 4410 }, (_, i) => Math.sin(i / 8)), 22050)],
  ]);
  const p = projeto({ variaveis: [{ nome: 'pontos', valor: 3, visivel: true }, { nome: 'itens', valor: Array.from({ length: 30 }, (_, i) => 'x'.repeat(i)), visivel: true }] });
  const fantasia = (nome, dados) => ({ nome, dados, w: 40, h: 40, cx: 20, cy: 20 });
  const ator = p.atores[0];
  p.palco.fantasias = [
    { nome: 'branco', dados: 'data:branco', w: 480, h: 360, cx: 240, cy: 180 },
    { nome: 'metade', dados: 'data:metade', w: 480, h: 360, cx: 240, cy: 180 },
  ];
  ator.fantasias = [fantasia('quadrado', 'data:quadrado')];
  ator.sons = [{ nome: 'bip', dados: 'data:som' }];
  p.atores.push({ ...ator, nome: 'Canto', fantasias: [fantasia('canto', 'data:canto')], x: 100, y: 100, blocos: ws() });
  return montarPasta(p, condutor, midias);
}

const INICIO = `
import os, sys, time
sys.path.insert(0, sys.argv[1])
import pygame
import myvrel
m = myvrel.motor
tela = myvrel.Tela(m, escala=1)
relogio = [0]
m.agora = lambda: relogio[0]
erros = []
m.ao_erro = lambda e: erros.append(repr(e))
robo, canto = m.ator('Robô'), m.ator('Canto')

def quadros(n=1):
    for _ in range(n):
        relogio[0] += 33
        tela.quadro()

def janela(x, y):
    """Cor do pixel da janela nas coordenadas do palco."""
    return tuple(tela.janela.get_at((int(x + 240), int(180 - y) + myvrel.BARRA)))[:3]

def na_janela(x, y):
    return (int(x + 240), int(180 - y) + myvrel.BARRA)

def evento(tipo, **campos):
    pygame.event.post(pygame.event.Event(tipo, **campos))

def confere(nome, condicao, extra=''):
    print(('ok ' if condicao else 'FALHOU ') + nome + ' ' + str(extra))
`;

function conduzir(corpo) {
  const { pasta, condutor } = montar(INICIO + corpo + "\nconfere('sem erros', not erros, erros)\n");
  const saida = execFileSync(PYTHON, ['-B', condutor, pasta], {
    encoding: 'utf8', timeout: 60000,
    env: { ...process.env, SDL_VIDEODRIVER: 'dummy', SDL_AUDIODRIVER: 'dummy', PYGAME_HIDE_SUPPORT_PROMPT: '1' },
  });
  const falhas = saida.split('\n').filter((l) => l && !l.startsWith('ok '));
  assert.deepEqual(falhas, []);
}

test('imagens aparecem na janela, com camadas e efeitos', { skip: semPygame }, () => conduzir(`
quadros(2)
confere('ator desenhado', janela(0, 0) == (255, 0, 0), janela(0, 0))
confere('fundo branco', janela(-200, -100) == (255, 255, 255), janela(-200, -100))
confere('canto desenhado', janela(83, 117) == (0, 0, 255), janela(83, 117))
confere('parte transparente', janela(115, 85) == (255, 255, 255), janela(115, 85))
robo.definir_efeito('fantasma', 100); quadros()
confere('fantasma 100 some', janela(0, 0) == (255, 255, 255), janela(0, 0))
robo.limpar_efeitos(); robo.definir_efeito('cor', 100); quadros()
confere('efeito cor muda', janela(0, 0) not in ((255, 0, 0), (255, 255, 255)), janela(0, 0))
robo.limpar_efeitos(); robo.definir_efeito('brilho', 100); quadros()
confere('brilho 100 fica branco', janela(0, 0) == (255, 255, 255), janela(0, 0))
robo.limpar_efeitos()
robo.definir_tamanho(200); quadros()
confere('dobro do tamanho', janela(35, 0) == (255, 0, 0), janela(35, 0))
robo.definir_tamanho(100); robo.esconder(); quadros()
confere('escondido', janela(0, 0) == (255, 255, 255))
m.palco.mudar_fantasia('metade'); quadros()
confere('troca de cenário', janela(-100, 0) == (0, 0, 255) and janela(100, 0) == (255, 255, 255))
`));

test('colisões por pixel e por cor', { skip: semPygame }, () => conduzir(`
quadros()
robo.ir_para(118, 82)
confere('caixas se cruzam, pixels não', not robo.tocando('Canto'))
robo.ir_para(90, 110)
confere('pixels se cruzam', robo.tocando('Canto'))
confere('ponto do mouse', m.desenho.tocando_ponto(robo, 90, 110) and not m.desenho.tocando_ponto(robo, 0, 0))
confere('tocando cor do outro ator', robo.tocando_cor('#0000ff'))
confere('cor que não está lá', not robo.tocando_cor('#00ff00'))
robo.ir_para(-100, 0); m.palco.mudar_fantasia('metade')
confere('tocando cor do cenário', robo.tocando_cor('#0000ff'))
confere('cor tocando cor', robo.cor_tocando_cor('#ff0000', '#0000ff'))
confere('cor própria errada', not robo.cor_tocando_cor('#00ff00', '#0000ff'))
robo.ir_para(100, -50)
confere('longe da cor', not robo.tocando_cor('#0000ff'))
robo.definir_tamanho(1000); robo.ir_para(0, 0)
inicio = time.perf_counter()
for _ in range(10):
    robo.tocando_cor('#00ff00'); robo.tocando('Canto')
gasto = time.perf_counter() - inicio
confere('cor com ator enorme é rápida', gasto < 2, gasto)
`));

test('caneta e carimbo desenham na janela', { skip: semPygame }, () => conduzir(`
robo.esconder(); canto.esconder()
robo.ir_para(-100, -100); robo.abaixar_caneta(); robo.cor_da_caneta('#ff0000'); robo.definir_tamanho_caneta(10)
robo.ir_para(100, -100); quadros()
confere('risco', janela(0, -100) == (255, 0, 0), janela(0, -100))
robo.levantar_caneta(); robo.ir_para(0, 50); robo.carimbar(); robo.ir_para(-200, 0); quadros()
confere('carimbo', janela(0, 50) == (255, 0, 0), janela(0, 50))
confere('cor da caneta é tocável', (robo.ir_para(0, -100), robo.aparecer(), robo.tocando_cor('#ff0000'))[2])
robo.apagar_caneta(); robo.esconder(); quadros()
confere('apagou', janela(0, -100) == (255, 255, 255) and janela(0, 50) == (255, 255, 255))
robo.definir_caneta('transparencia', 50); robo.ir_para(-50, 0); robo.abaixar_caneta(); robo.ir_para(50, 0); quadros()
r, g, b = janela(0, 0)
confere('risco transparente', r == 255 and 100 < g < 160 and 100 < b < 160, (r, g, b))
robo.definir_tamanho_caneta(1200)
inicio = time.perf_counter()
for i in range(100):
    robo.ir_para(i % 7 * 30 - 90, 0)
confere('riscos grossos não travam', time.perf_counter() - inicio < 5, time.perf_counter() - inicio)
`));

test('bandeira, teclado, clique, arrasto e pergunta', { skip: semPygame }, () => conduzir(`
log = []
@robo.ao_clicar_bandeira
async def inicio(eu):
    await eu.perguntar('qual é o nome?')
    log.append(myvrel.resposta())
@robo.ao_pressionar_tecla('cima')
async def cima(eu):
    log.append('cima')
@robo.ao_pressionar_tecla('a')
async def letra(eu):
    log.append('a')
@robo.ao_clicar
async def clicado(eu):
    log.append('clique')
@m.palco.ao_clicar
async def no_palco(eu):
    log.append('palco')

quadros()
evento(pygame.MOUSEBUTTONDOWN, button=1, pos=tela.bandeira.center); quadros(3)
confere('perguntando', m.pergunta() is not None)
evento(pygame.TEXTINPUT, text='Anaz'); quadros()
evento(pygame.KEYDOWN, key=pygame.K_BACKSPACE, mod=0, unicode='', scancode=0); quadros()
evento(pygame.KEYDOWN, key=pygame.K_a, mod=0, unicode='a', scancode=0); quadros()
confere('digitar não dispara tecla', 'a' not in log, log)
evento(pygame.KEYDOWN, key=pygame.K_RETURN, mod=0, unicode='\\r', scancode=0); quadros(3)
confere('resposta', log == ['Ana'], log)
log.clear()
for tecla in (pygame.K_UP, pygame.K_a):
    evento(pygame.KEYDOWN, key=tecla, mod=0, unicode='', scancode=0); quadros(2)
    confere('tecla segurada', myvrel.tecla_pressionada('qualquer'))
    evento(pygame.KEYUP, key=tecla, mod=0, unicode='', scancode=0); quadros()
confere('teclas', log == ['cima', 'a'], log)
confere('tecla solta', not myvrel.tecla_pressionada('qualquer'))
log.clear()
evento(pygame.MOUSEBUTTONDOWN, button=1, pos=na_janela(0, 0)); quadros()
confere('mouse abaixado', myvrel.mouse_abaixado())
evento(pygame.MOUSEBUTTONUP, button=1, pos=na_janela(0, 0)); quadros(2)
confere('clique no ator', log == ['clique'], log)
log.clear()
evento(pygame.MOUSEBUTTONDOWN, button=1, pos=na_janela(-180, -120)); quadros()
evento(pygame.MOUSEBUTTONUP, button=1, pos=na_janela(-180, -120)); quadros(2)
confere('clique no palco', log == ['palco'], log)
robo.arrastar(True); log.clear()
evento(pygame.MOUSEBUTTONDOWN, button=1, pos=na_janela(5, 5)); quadros()
evento(pygame.MOUSEMOTION, pos=na_janela(-55, -35), rel=(0, 0), buttons=(1, 0, 0)); quadros()
evento(pygame.MOUSEBUTTONUP, button=1, pos=na_janela(-55, -35)); quadros(2)
confere('arrastou', (robo.x, robo.y) == (-60, -40), (robo.x, robo.y))
confere('arrastar não é clicar', log == [], log)
evento(pygame.MOUSEBUTTONDOWN, button=1, pos=tela.botao_parar.center); quadros()
confere('parar', not m.ativo())
evento(pygame.QUIT); quadros()
confere('fechar', not tela.aberta)
`));

test('sons, notas, tambores, balões e variáveis não derrubam a janela', { skip: semPygame }, () => conduzir(`
log = []
@robo.ao_clicar_bandeira
async def inicio(eu):
    eu.tocar_som('bip')
    eu.definir_efeito_som('tom', 120); eu.definir_efeito_som('lado', -100); eu.definir_volume(40)
    await eu.tocar_som_ate_o_fim('bip')
    for i in range(1, 9):
        eu.definir_instrumento(i)
        await eu.tocar_nota(60 + i, 0.05)
        await eu.tocar_tambor(i, 0.05)
    eu.parar_sons()
    eu.dizer('p' * 500)
    await eu.quadro()
    eu.dizer('a b\\x00c \\ud800 😀 ' * 30)
    await eu.quadro()
    eu.pensar(float('inf'))
    myvrel.globais['pontos'] = float('nan')
    myvrel.globais['itens'].append('\\x00' * 100)
    eu.definir_tamanho(float('inf')); eu.ir_para(float('inf'), float('nan'))
    eu.apontar(1e308)
    eu.definir_efeito('cor', 1e308)
    await eu.quadro()
    log.append('fim')

quadros()
evento(pygame.MOUSEBUTTONDOWN, button=1, pos=tela.bandeira.center)
for _ in range(300):
    quadros()
    if log:
        break
    time.sleep(0.005)
confere('script chegou ao fim', log == ['fim'], log)
confere('ainda na tela', robo.x == robo.x and abs(robo.x) < 1000, (robo.x, robo.y))
`));

test('efeito cor no cenário não trava e o cache tem teto', { skip: semPygame }, () => conduzir(`
m.palco.mudar_fantasia('metade'); quadros()
inicio = time.perf_counter()
for i in range(30):
    m.palco.mudar_efeito('cor', 1); quadros()
gasto = time.perf_counter() - inicio
confere('30 cores diferentes em menos de 4 s', gasto < 4, gasto)
confere('cor mudou', janela(-100, 0) != (0, 0, 255), janela(-100, 0))
m.palco.limpar_efeitos()
robo.definir_tamanho(900)
for i in range(120):
    robo.girar(3); quadros()
guardado = sum(img.get_width() * img.get_height() for img, _ in m.desenho.prontas.values())
confere('cache limitado', guardado <= 24_000_000, guardado)
`));
