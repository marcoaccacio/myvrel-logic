# SPDX-License-Identifier: AGPL-3.0-only
# Exceção para projetos exportados: ver EXCECAO-EXPORTACAO.md
# Código-fonte: https://github.com/marcoaccacio/myvrel-logic
# Motor do Myvrel Logic em Python. Faz o mesmo que o motor em JavaScript:
# mesmos blocos, mesmas contas, um quadro a cada 1/30 de segundo.
# A primeira metade não depende de nada; o pygame só é usado para mostrar a tela.
import copy
import datetime
import itertools
import json
import math
import os
import random
import re
import sys
import time
import traceback
from array import array
from decimal import Decimal

LARGURA = 480
ALTURA = 360
MAX_CLONES = 300
ORCAMENTO_MS = 12
TURBO_MS = 500
MAX_ITENS = 200000  # por lista, como no Scratch
MAX_LETRAS = 100000  # por texto
LONGE = 1e6  # "andar infinito" (1 dividido por 0) vai só até a borda
TURBO_VOLTAS = 100000
GRAU = math.pi / 180
PASTA = os.path.dirname(os.path.abspath(__file__))
INF = float('inf')
NAN = float('nan')
# Blocos próprios que chamam a si mesmos. Antes do 3.12 cada chamada em aberto
# ocupa a pilha do sistema, e um limite alto fecharia o programa sem aviso.
sys.setrecursionlimit(20000 if sys.version_info >= (3, 12) else 3500)

# ---------- valores, como no Scratch ----------
_NUMERO = re.compile(r'[+-]?(Infinity|(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?)', re.ASCII)
_OUTRA_BASE = re.compile(r'0([xX][0-9a-fA-F]+|[oO][0-7]+|[bB][01]+)', re.ASCII)


def _converter(v):
    """O mesmo que Number(v) do JavaScript."""
    if isinstance(v, str):
        s = v.strip().strip('\ufeff').strip()
        if not s:
            return 0.0
        if _NUMERO.fullmatch(s):
            return float(s.replace('Infinity', 'inf'))
        if _OUTRA_BASE.fullmatch(s):
            v = int(s, 0)
        else:
            return NAN
    try:
        return float(v)
    except OverflowError:
        return INF if v > 0 else -INF
    except (TypeError, ValueError):
        return NAN


def num(v):
    x = 0.0 if isinstance(v, list) else _converter(v)
    return 0.0 if x != x else x


def texto(v):
    """O mesmo que String(v) do JavaScript: 5.0 vira "5" e True vira "true"."""
    if isinstance(v, str):
        return v
    if isinstance(v, bool):
        return 'true' if v else 'false'
    if isinstance(v, int):
        if abs(v) < 10 ** 15:
            return str(v)
        v = _converter(v)
    if isinstance(v, float):
        if v != v:
            return 'NaN'
        if v in (INF, -INF):
            return 'Infinity' if v > 0 else '-Infinity'
        if v.is_integer() and abs(v) < 1e15:
            return str(int(v))
        r = repr(v)
        if 'e' not in r:
            return r[:-2] if r.endswith('.0') else r
        if 1e-6 <= abs(v) < 1e21:
            return format(Decimal(r), 'f')
        base, expoente = r.split('e')
        return f'{base}e{expoente[0]}{int(expoente[1:])}'
    if isinstance(v, list):
        return ','.join(texto(x) for x in v)
    return str(v)


def _comparar(a, b):
    x = NAN if isinstance(a, str) and not a.strip() else _converter(a)
    y = NAN if isinstance(b, str) and not b.strip() else _converter(b)
    if x == x and y == y:
        s, u = x, y
    else:
        s, u = texto(a).lower(), texto(b).lower()
    return 0 if s == u else -1 if s < u else 1


def igual(a, b):
    return _comparar(a, b) == 0


def maior(a, b):
    return _comparar(a, b) > 0


def menor(a, b):
    return _comparar(a, b) < 0


def _arredondar(x):
    """Math.round: metade sempre sobe."""
    if x != x or abs(x) >= 2 ** 52:
        return x
    return float(math.floor(x + 0.5))


def _arred(x):
    return _arredondar(x * 1e10) / 1e10


def _quase_inteiro(x):
    r = _arredondar(x)
    return r if abs(x - r) < 1e-9 else x


def _limitar(x, minimo, maximo):
    return min(maximo, max(minimo, x))


def dividir(a, b):
    x, y = num(a), num(b)
    if y != 0:
        return x / y
    if x == 0:
        return NAN
    return math.copysign(INF, x) * math.copysign(1, y)


def juntar(a, b):
    return (texto(a) + texto(b))[:MAX_LETRAS]


def letra(i, t):
    t = texto(t)
    k = num(i)
    if not math.isfinite(k):
        return ''
    k = math.floor(k) - 1
    return t[k] if 0 <= k < len(t) else ''


def tamanho(t):
    return len(texto(t))


def contem(a, b):
    return texto(b).lower() in texto(a).lower()


def resto(a, b):
    x, y = num(a), num(b)
    if y == 0 or math.isinf(x):
        return NAN
    r = math.fmod(x, y)
    if r / y < 0:
        r += y
    return r


def arredondar(n):
    return _arredondar(num(n))


def modulo(n):
    return abs(num(n))


def piso(n):
    x = num(n)
    return float(math.floor(x)) if math.isfinite(x) else x


def teto(n):
    x = num(n)
    return float(math.ceil(x)) if math.isfinite(x) else x


def raiz(n):
    x = num(n)
    return math.sqrt(x) if x >= 0 else NAN


def _logaritmo(funcao, n):
    x = num(n)
    if x == 0:
        return -INF
    return funcao(x) if x > 0 else NAN


def ln(n):
    return _logaritmo(math.log, n)


def log(n):
    return _logaritmo(math.log10, n)


def exp(n):
    try:
        return math.exp(num(n))
    except OverflowError:
        return INF


def potencia10(n):
    try:
        return 10.0 ** num(n)
    except OverflowError:
        return INF


def _trigonometrica(funcao, g):
    x = num(g) * GRAU
    return _arred(funcao(x)) if math.isfinite(x) else NAN


def seno(g):
    return _trigonometrica(math.sin, g)


def cosseno(g):
    return _trigonometrica(math.cos, g)


def tangente(g):
    return _trigonometrica(math.tan, g)


def arco_seno(v):
    x = num(v)
    return math.asin(x) / GRAU if -1 <= x <= 1 else NAN


def arco_cosseno(v):
    x = num(v)
    return math.acos(x) / GRAU if -1 <= x <= 1 else NAN


def arco_tangente(v):
    return math.atan(num(v)) / GRAU


def aleatorio(a, b):
    x, y = num(a), num(b)
    minimo, maximo = (x, y) if x < y else (y, x)
    inteiros = x.is_integer() and y.is_integer() and '.' not in texto(a) and '.' not in texto(b)
    if inteiros:
        return minimo + math.floor(motor.aleatorio() * (maximo - minimo + 1))
    return minimo + motor.aleatorio() * (maximo - minimo)


def repeticoes(vezes):
    x = _arredondar(num(vezes))
    if x == INF:
        return itertools.count()
    return range(int(x)) if x > 0 else range(0)


# ---------- listas ----------
def _indice(lista, i, total=None):
    total = len(lista) if total is None else total
    if i in ('ultimo', 'último'):
        return total - 1
    if i in ('aleatorio', 'aleatório'):
        return math.floor(motor.aleatorio() * total) if total else -1
    n = num(i)
    if not math.isfinite(n):
        return -1
    n = math.floor(n)
    return n - 1 if 1 <= n <= total else -1


def juntar_lista(lista):
    partes = [texto(x) for x in lista]
    return ('' if all(len(x) == 1 for x in partes) else ' ').join(partes)


def item(lista, i):
    k = _indice(lista, i)
    return lista[k] if 0 <= k < len(lista) else ''


def apagar_item(lista, i):
    if i == 'tudo':
        lista.clear()
        return
    k = _indice(lista, i)
    if 0 <= k < len(lista):
        del lista[k]


def inserir_item(lista, i, valor):
    k = _indice(lista, i, len(lista) + 1)
    if k >= 0:
        lista.insert(k, valor)


def substituir_item(lista, i, valor):
    k = _indice(lista, i)
    if 0 <= k < len(lista):
        lista[k] = valor


def posicao_na_lista(lista, valor):
    for k, x in enumerate(lista):
        if _comparar(x, valor) == 0:
            return k + 1
    return 0


def lista_contem(lista, valor):
    return posicao_na_lista(lista, valor) > 0


# ---------- geometria ----------
def caixa(a):
    """Retângulo que o ator ocupa (origem no centro, y para cima)."""
    f = a.fantasias[a.fantasia] if 0 <= a.fantasia < len(a.fantasias) else {'w': 0, 'h': 0, 'cx': 0, 'cy': 0}
    s = a.tamanho / 100
    ang = (a.direcao - 90) * GRAU if a.rotacao == 'tudo' else 0
    espelho = -1 if a.rotacao == 'esquerda-direita' and a.direcao < 0 else 1
    c, sn = math.cos(ang), math.sin(ang)
    xs, ys = [], []
    for px, py in ((0, 0), (f['w'], 0), (0, f['h']), (f['w'], f['h'])):
        dx = (px - f['cx']) * s * espelho
        dy = (f['cy'] - py) * s
        xs.append(a.px + dx * c + dy * sn)
        ys.append(a.py - dx * sn + dy * c)
    return min(xs), max(xs), min(ys), max(ys)  # esquerda, direita, base, topo


def _cruzam(a, b):
    return a[0] <= b[1] and a[1] >= b[0] and a[2] <= b[3] and a[3] >= b[2]


# ---------- caneta ----------
def _hsv_para_rgb(cor, saturacao, brilho):
    h, s, v = cor / 100 * 6, saturacao / 100, brilho / 100
    f = h - math.floor(h)
    p, q, t = v * (1 - s), v * (1 - f * s), v * (1 - (1 - f) * s)
    opcoes = ((v, t, p), (q, v, p), (p, v, t), (p, q, v), (t, p, v), (v, p, q))
    return tuple(int(_arredondar(c * 255)) for c in opcoes[int(math.floor(h)) % 6])


def _hex_para_hsv(cor):
    r, g, b = (int(cor[i:i + 2], 16) / 255 for i in (1, 3, 5))
    maximo = max(r, g, b)
    d = maximo - min(r, g, b)
    h = 0
    if d:
        if maximo == r:
            h = ((g - b) / d) % 6
        elif maximo == g:
            h = (b - r) / d + 2
        else:
            h = (r - g) / d + 4
    return {'cor': h * 100 / 6, 'saturacao': d / maximo * 100 if maximo else 0, 'brilho': maximo * 100}


# ---------- desenho e som (trocados pelos do pygame na hora de mostrar) ----------
class DesenhoSimples:
    def tocando(self, a, b):
        return _cruzam(caixa(a), caixa(b))

    def tocando_ponto(self, a, x, y):
        c = caixa(a)
        return c[0] <= x <= c[1] and c[2] <= y <= c[3]

    def tocando_cor(self, a, cor, outros):
        return False

    def cor_tocando_cor(self, a, minha, outra, outros):
        return False

    def riscar(self, x0, y0, x1, y1, cor, espessura):
        pass

    def carimbar(self, a):
        pass

    def limpar_caneta(self):
        pass


class AudioMudo:
    def tocar(self, alvo, som):
        return None

    def parar_todos(self):
        pass

    def atualizar(self, alvo):
        pass

    def nota(self, alvo, midi, segundos, instrumento):
        pass

    def tambor(self, alvo, qual):
        pass


# ---------- execução ----------
class Parar(BaseException):
    """Encerra o script que está rodando."""


class _Ja:
    def __await__(self):
        return iter(())


class _Cede:
    def __await__(self):
        yield


_JA = _Ja()
_CEDE = _Cede()


class _Script:
    def __init__(self, metodo, arg, fn, nome):
        self.metodo, self.arg, self.fn, self.nome = metodo, arg, fn, nome
        self.cronometro_passou = False


class _Thread:
    def __init__(self, alvo, script):
        self.alvo, self.script = alvo, script
        self.coro = None
        self.morta = self.dormindo = False
        self.turbo = self.voltas = 0
        self.desde = 0


class _SemAtualizar:
    def __init__(self, motor):
        self.motor = motor

    def __enter__(self):
        self.thread = self.motor.atual
        self.thread.turbo += 1

    def __exit__(self, *erro):
        self.thread.turbo -= 1
        return False


def _efeitos():
    return {'cor': 0.0, 'brilho': 0.0, 'fantasma': 0.0}


def _efeitos_som():
    return {'tom': 0.0, 'lado': 0.0}


class Alvo:
    """Um ator, um clone ou o palco. Nos scripts ele é o "eu"."""

    def __init__(self, motor, dados, eh_palco):
        self.motor = motor
        self.eh_palco = eh_palco
        self.eh_clone = False
        self.nome = '_palco_' if eh_palco else dados['nome']
        self.px = dados.get('x', 0)
        self.py = dados.get('y', 0)
        self.direcao = dados.get('direcao', 90)
        self.tamanho = dados.get('tamanho', 100)
        self.visivel = dados.get('visivel', True)
        self.rotacao = dados.get('rotacao', 'tudo')
        self.arrastavel = dados.get('arrastavel', False)
        self.fantasia = dados.get('fantasia', 0)
        self.volume = dados.get('volume', 100)
        self.fantasias = dados.get('fantasias', [])
        self.sons = dados.get('sons', [])
        self.efeitos = _efeitos()
        self.efeitos_som = _efeitos_som()
        self.fala = None
        self.caneta = {'abaixada': False, 'cor': 66.66, 'saturacao': 100, 'brilho': 100, 'transparencia': 0, 'tamanho': 1}
        self.instrumento = 1
        self.vars = {v['nome']: copy.copy(v['valor']) for v in dados.get('variaveis', [])}

    x = property(lambda self: _quase_inteiro(self.px))
    y = property(lambda self: _quase_inteiro(self.py))
    numero_fantasia = property(lambda self: self.fantasia + 1)

    @property
    def nome_fantasia(self):
        return self.fantasias[self.fantasia]['nome'] if 0 <= self.fantasia < len(self.fantasias) else ''

    # eventos: usados como decoradores no seu programa
    def _registrar(self, metodo, arg, fn):
        self.motor.scripts.append(_Script(metodo, arg, fn, self.nome))
        return fn

    def ao_clicar_bandeira(self, fn):
        return self._registrar('bandeira', None, fn)

    def ao_clicar(self, fn):
        return self._registrar('clique', None, fn)

    def ao_comecar_como_clone(self, fn):
        return self._registrar('clone', None, fn)

    def ao_pressionar_tecla(self, tecla):
        return lambda fn: self._registrar('tecla', tecla, fn)

    def ao_mudar_cenario(self, nome):
        return lambda fn: self._registrar('cenario', nome, fn)

    def ao_passar_cronometro(self, segundos):
        return lambda fn: self._registrar('cronometro', segundos, fn)

    def ao_receber(self, mensagem):
        return lambda fn: self._registrar('mensagem', texto(mensagem).lower(), fn)

    # fluxo
    def quadro(self):
        return self.motor._quadro()

    def sem_atualizar(self):
        return _SemAtualizar(self.motor)

    async def esperar(self, segundos):
        fim = self.motor.agora() + num(segundos) * 1000
        self.motor.redesenhar = True
        while True:
            await self.motor._quadro(True)
            if not self.motor.agora() < fim:
                break

    async def esperar_ate(self, condicao):
        while not condicao():
            await self.motor._quadro(True)

    def parar_tudo(self):
        self.motor._parar()
        if self.motor.atual:
            raise Parar()

    def parar_outros(self):
        self.motor._matar(self, self.motor.atual)

    # movimento
    def ir_para(self, x, y, sem_risco=False):
        if self.eh_palco:
            return
        x0, y0 = self.px, self.py
        self.px, self.py = _limitar(num(x), -LONGE, LONGE), _limitar(num(y), -LONGE, LONGE)
        esq, dir_, base, topo = caixa(self)
        menor_lado = min(dir_ - esq, topo - base)
        margem = min(15, math.floor(menor_lado / 2)) if math.isfinite(menor_lado) else 15
        lx, ly = LARGURA / 2 - margem, ALTURA / 2 - margem
        if dir_ < -lx:
            self.px += -lx - dir_
        elif esq > lx:
            self.px += lx - esq
        if topo < -ly:
            self.py += -ly - topo
        elif base > ly:
            self.py += ly - base
        # posições infinitas não têm lugar na tela
        if not math.isfinite(self.px):
            self.px = x0
        if not math.isfinite(self.py):
            self.py = y0
        if self.caneta['abaixada'] and not sem_risco:
            self.motor.desenho.riscar(x0, y0, self.px, self.py, self.cor_da_tinta(), self.caneta['tamanho'])
        self.motor.redesenhar = True

    def arrastar_para(self, x, y):
        self.ir_para(x, y, True)

    def mover(self, passos):
        a = (90 - self.direcao) * GRAU
        quanto = _limitar(num(passos), -LONGE, LONGE)
        self.ir_para(self.px + quanto * _arred(math.cos(a)), self.py + quanto * _arred(math.sin(a)))

    def mudar_x(self, d):
        self.ir_para(self.px + num(d), self.py)

    def mudar_y(self, d):
        self.ir_para(self.px, self.py + num(d))

    def definir_x(self, x):
        self.ir_para(x, self.py)

    def definir_y(self, y):
        self.ir_para(self.px, y)

    def apontar(self, d):
        x = num(d)
        if not math.isfinite(x):
            return
        self.direcao = (x + 179) % 360 - 179
        self.motor.redesenhar = True

    def girar(self, d):
        self.apontar(self.direcao + num(d))

    def _posicao_de(self, alvo):
        if alvo == '_mouse_':
            return self.motor.mouse_x, self.motor.mouse_y
        if alvo == '_aleatorio_':
            x = aleatorio(-LARGURA // 2, LARGURA // 2)
            return x, aleatorio(-ALTURA // 2, ALTURA // 2)
        nome = texto(alvo)
        for o in self.motor.originais:
            if o.nome == nome:
                return o.px, o.py
        return None

    def ir_para_alvo(self, alvo):
        p = self._posicao_de(alvo)
        if p:
            self.ir_para(*p)

    async def deslizar(self, segundos, x, y):
        x0, y0, x1, y1 = self.px, self.py, _limitar(num(x), -LONGE, LONGE), _limitar(num(y), -LONGE, LONGE)
        duracao = num(segundos) * 1000
        inicio = self.motor.agora()
        while duracao > 0:
            await self.motor._quadro(True)
            f = (self.motor.agora() - inicio) / duracao
            if f >= 1:
                break
            self.ir_para(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f)
        self.ir_para(x1, y1)

    async def deslizar_para(self, segundos, alvo):
        p = self._posicao_de(alvo)
        if p:
            await self.deslizar(segundos, *p)

    def apontar_para(self, alvo):
        if alvo == '_aleatorio_':
            self.apontar(aleatorio(-179, 180))
            return
        p = self._posicao_de(alvo)
        if p:
            self.apontar(90 - math.atan2(p[1] - self.py, p[0] - self.px) / GRAU)

    def quicar_na_borda(self):
        esq, dir_, base, topo = caixa(self)
        w, h = LARGURA / 2, ALTURA / 2
        if esq > -w and dir_ < w and base > -h and topo < h:
            return
        a = (90 - self.direcao) * GRAU
        dx, dy = _arred(math.cos(a)), _arred(math.sin(a))
        if esq <= -w:
            dx = max(0.2, abs(dx))
        elif dir_ >= w:
            dx = -max(0.2, abs(dx))
        if topo >= h:
            dy = -max(0.2, abs(dy))
        elif base <= -h:
            dy = max(0.2, abs(dy))
        self.apontar(_arred(90 - math.atan2(dy, dx) / GRAU))
        esq, dir_, base, topo = caixa(self)
        self.ir_para(self.px + max(0, -w - esq) - max(0, dir_ - w), self.py + max(0, -h - base) - max(0, topo - h))

    def estilo_rotacao(self, estilo):
        self.rotacao = estilo
        self.motor.redesenhar = True

    def arrastar(self, sim):
        self.arrastavel = bool(sim)

    # aparência
    def dizer(self, valor, tipo='fala'):
        if isinstance(valor, (int, float)) and not isinstance(valor, bool):
            x = _converter(valor)
            valor = texto(_arredondar(x * 100) / 100 if math.isfinite(x) else x)
        s = texto(valor)
        self.fala = None if s == '' else {'texto': s[:330], 'tipo': tipo}
        self.motor.redesenhar = True

    def pensar(self, valor):
        self.dizer(valor, 'pensamento')

    async def dizer_por(self, valor, segundos):
        self.dizer(valor)
        minha = self.fala
        await self.esperar(segundos)
        if self.fala is minha:
            self.dizer('')

    async def pensar_por(self, valor, segundos):
        self.pensar(valor)
        minha = self.fala
        await self.esperar(segundos)
        if self.fala is minha:
            self.dizer('')

    def mudar_fantasia(self, qual):
        total = len(self.fantasias)
        if not total:
            return []
        i = -1
        if isinstance(qual, str):
            i = next((k for k, f in enumerate(self.fantasias) if f['nome'] == qual), -1)
        if i < 0:
            if qual == '_proximo_':
                i = self.fantasia + 1
            elif qual == '_anterior_':
                i = self.fantasia - 1
            elif qual == '_aleatorio_':
                i = 0 if total < 2 else (self.fantasia + 1 + math.floor(self.motor.aleatorio() * (total - 1))) % total
            elif texto(qual).strip() and math.isfinite(_converter(qual)):
                i = int(_arredondar(_converter(qual))) - 1
            else:
                return []
        self.fantasia = i % total
        self.motor.redesenhar = True
        if not self.eh_palco:
            return []
        nome = self.nome_fantasia
        return self.motor._disparar('cenario', lambda x: x == nome)

    async def mudar_cenario_e_esperar(self, qual):
        await self.motor._terminar(self.mudar_fantasia(qual))

    def proxima_fantasia(self):
        self.mudar_fantasia('_proximo_')

    def definir_tamanho(self, p):
        if self.eh_palco:
            return
        self.tamanho = _limitar(num(p), 5, 1000)
        self.motor.redesenhar = True

    def mudar_tamanho(self, d):
        self.definir_tamanho(self.tamanho + num(d))

    def definir_efeito(self, nome, v):
        x = num(v)
        if nome == 'fantasma':
            x = _limitar(x, 0, 100)
        elif nome == 'brilho':
            x = _limitar(x, -100, 100)
        else:
            x = x % 200 if math.isfinite(x) else 0.0
        self.efeitos[nome] = x
        self.motor.redesenhar = True

    def mudar_efeito(self, nome, v):
        self.definir_efeito(nome, self.efeitos[nome] + num(v))

    def limpar_efeitos(self):
        self.efeitos = _efeitos()
        self.motor.redesenhar = True

    def aparecer(self):
        self.visivel = True
        self.motor.redesenhar = True

    def esconder(self):
        self.visivel = False
        self.motor.redesenhar = True

    def ir_para_camada(self, qual):
        camadas = self.motor.camadas
        if self not in camadas:
            return
        camadas.remove(self)
        camadas.insert(0 if qual == 'tras' else len(camadas), self)
        self.motor.redesenhar = True

    def mudar_camada(self, n):
        camadas = self.motor.camadas
        if self not in camadas:
            return
        i = camadas.index(self)
        camadas.remove(self)
        destino = _limitar(i + _arredondar(num(n)), 0, len(camadas))
        camadas.insert(int(destino), self)
        self.motor.redesenhar = True

    # som
    def _achar_som(self, qual):
        for s in self.sons:
            if s['nome'] == qual:
                return s
        n = _converter(qual)
        if not math.isfinite(n) or not self.sons:
            return None
        return self.sons[(int(_arredondar(n)) - 1) % len(self.sons)]

    def tocar_som(self, qual):
        som = self._achar_som(qual)
        return self.motor.audio.tocar(self, som) if som else None

    async def tocar_som_ate_o_fim(self, qual):
        tocando = self.tocar_som(qual)
        while tocando and not tocando.fim:
            await self.motor._quadro(True)

    def parar_sons(self):
        self.motor.audio.parar_todos()

    def definir_volume(self, v):
        self.volume = _limitar(num(v), 0, 100)
        self.motor.audio.atualizar(self)

    def mudar_volume(self, d):
        self.definir_volume(self.volume + num(d))

    def definir_efeito_som(self, nome, v):
        limite = 100 if nome == 'lado' else 360
        self.efeitos_som[nome] = _limitar(num(v), -limite, limite)
        self.motor.audio.atualizar(self)

    def mudar_efeito_som(self, nome, v):
        self.definir_efeito_som(nome, self.efeitos_som[nome] + num(v))

    def limpar_efeitos_som(self):
        self.efeitos_som = _efeitos_som()
        self.motor.audio.atualizar(self)

    # música
    def definir_instrumento(self, v):
        self.instrumento = _dar_volta(v, len(VOZES))

    async def tocar_nota(self, nota, batidas):
        segundos = self.motor._duracao(batidas)
        if segundos > 0:
            self.motor.audio.nota(self, _limitar(num(nota), 0, 130), segundos, self.instrumento)
        await self.esperar(segundos)

    async def tocar_tambor(self, qual, batidas):
        self.motor.audio.tambor(self, _dar_volta(qual, len(BATIDAS)))
        await self.esperar(self.motor._duracao(batidas))

    async def pausar(self, batidas):
        await self.esperar(self.motor._duracao(batidas))

    # caneta
    def cor_da_tinta(self):
        c = self.caneta
        alfa = int(_arredondar((1 - c['transparencia'] / 100) * 255))
        return _hsv_para_rgb(c['cor'], c['saturacao'], c['brilho']) + (alfa,)

    def abaixar_caneta(self):
        if self.eh_palco:
            return
        self.caneta['abaixada'] = True
        self.motor.desenho.riscar(self.px, self.py, self.px, self.py, self.cor_da_tinta(), self.caneta['tamanho'])
        self.motor.redesenhar = True

    def levantar_caneta(self):
        self.caneta['abaixada'] = False

    def cor_da_caneta(self, cor):
        if re.fullmatch(r'#[0-9a-fA-F]{6}', cor):
            self.caneta.update(_hex_para_hsv(cor), transparencia=0)

    def definir_caneta(self, prop, v):
        if prop not in ('cor', 'saturacao', 'brilho', 'transparencia'):
            return
        x = num(v)
        if prop != 'cor':
            self.caneta[prop] = _limitar(x, 0, 100)
        elif math.isfinite(x):
            self.caneta['cor'] = x if 0 <= x < 100 else x % 100

    def mudar_caneta(self, prop, v):
        self.definir_caneta(prop, self.caneta[prop] + num(v))

    def definir_tamanho_caneta(self, v):
        self.caneta['tamanho'] = _limitar(num(v), 1, 1200)

    def mudar_tamanho_caneta(self, d):
        self.definir_tamanho_caneta(self.caneta['tamanho'] + num(d))

    def carimbar(self):
        if not self.eh_palco:
            self.motor.desenho.carimbar(self)
            self.motor.redesenhar = True

    def apagar_caneta(self):
        self.motor.desenho.limpar_caneta()
        self.motor.redesenhar = True

    # mensagens e clones
    def transmitir(self, mensagem):
        m = texto(mensagem).lower()
        return self.motor._disparar('mensagem', lambda x: x == m)

    async def transmitir_e_esperar(self, mensagem):
        await self.motor._terminar(self.transmitir(mensagem))

    def clonar(self, qual):
        motor = self.motor
        if qual == '_eu_':
            origem = self
        else:
            origem = next((a for a in motor.originais if a.nome == texto(qual)), None)
        if not origem or origem.eh_palco or sum(a.eh_clone for a in motor.camadas) >= MAX_CLONES:
            return
        clone = copy.copy(origem)
        clone.eh_clone = True
        clone.efeitos = dict(origem.efeitos)
        clone.efeitos_som = dict(origem.efeitos_som)
        clone.caneta = dict(origem.caneta)
        clone.fala = None
        clone.vars = {k: copy.copy(v) for k, v in origem.vars.items()}
        lugar = motor.camadas.index(origem) if origem in motor.camadas else 0
        motor.camadas.insert(lugar, clone)
        motor.redesenhar = True
        motor._disparar('clone', None, True, [clone])

    def apagar_clone(self):
        if not self.eh_clone:
            return
        motor = self.motor
        if self in motor.camadas:
            motor.camadas.remove(self)
        motor._matar(self)
        motor.redesenhar = True
        if motor.atual and motor.atual.alvo is self:
            raise Parar()

    # sensores
    def tocando(self, qual):
        motor = self.motor
        if self.eh_palco or not self.visivel:
            return False
        if qual == '_mouse_':
            return motor.desenho.tocando_ponto(self, motor.mouse_x, motor.mouse_y)
        if qual == '_borda_':
            esq, dir_, base, topo = caixa(self)
            return esq <= -LARGURA / 2 or dir_ >= LARGURA / 2 or base <= -ALTURA / 2 or topo >= ALTURA / 2
        nome = texto(qual)
        return any(a is not self and a.visivel and a.nome == nome and motor.desenho.tocando(self, a) for a in motor.camadas)

    def _outros(self):
        return [self.motor.palco] + [a for a in self.motor.camadas if a is not self and a.visivel]

    def tocando_cor(self, cor):
        return self.visivel and self.motor.desenho.tocando_cor(self, cor, self._outros())

    def cor_tocando_cor(self, minha, outra):
        return self.visivel and self.motor.desenho.cor_tocando_cor(self, minha, outra, self._outros())

    def distancia_ate(self, qual):
        p = self._posicao_de(qual)
        return math.hypot(p[0] - self.px, p[1] - self.py) if p else 10000

    async def perguntar(self, pergunta):
        p = {'texto': texto(pergunta), 'alvo': self, 'respondida': False}
        self.motor.perguntas.append(p)
        self.motor.redesenhar = True
        while not p['respondida']:
            primeira = self.motor.perguntas and self.motor.perguntas[0] is p
            if primeira and not self.eh_palco and self.visivel and (self.fala or {}).get('texto') != p['texto']:
                self.dizer(p['texto'])
            await self.motor._quadro(True)
        if self.fala and self.fala['texto'] == p['texto']:
            self.dizer('')

    # variáveis
    def _chave(self, nome):
        return (self.nome if nome in self.vars else '') + '\n' + nome

    def mostrar_variavel(self, nome):
        self.motor.monitores[self._chave(nome)] = True
        self.motor.redesenhar = True

    def esconder_variavel(self, nome):
        self.motor.monitores.pop(self._chave(nome), None)
        self.motor.redesenhar = True


def _dar_volta(v, total):
    """Instrumentos e tambores são numerados a partir de 1 e dão a volta."""
    i = _arredondar(num(v))
    return (int(i) - 1) % total + 1 if math.isfinite(i) else 1


def _mostrar_erro(erro):
    traceback.print_exception(type(erro), erro, erro.__traceback__)


class Motor:
    def __init__(self):
        self.agora = lambda: time.monotonic() * 1000
        self.aleatorio = random.random
        self.ao_erro = _mostrar_erro
        self.desenho = DesenhoSimples()
        self.audio = AudioMudo()
        self.palco = None
        self.originais = []
        self.camadas = []
        self.scripts = []
        self.threads = []
        self.atual = None
        self.redesenhar = True
        self.inicio_cronometro = 0
        self.resposta = ''
        self.andamento = 60.0
        self.perguntas = []
        self.monitores = {}  # dicionário usado como conjunto em ordem
        self.teclas = set()
        self.mouse_x = self.mouse_y = 0
        self.mouse_abaixado = False
        self.globais = {}

    def carregar(self, dados):
        self.palco = Alvo(self, dados['palco'], True)
        self.originais = [Alvo(self, a, False) for a in dados['atores']]
        self.camadas = list(self.originais)
        self.scripts, self.threads, self.perguntas = [], [], []
        self.globais.clear()
        self.monitores = {}
        for v in dados.get('variaveis', []):
            self.globais[v['nome']] = copy.copy(v['valor'])
            if v.get('visivel'):
                self.monitores['\n' + v['nome']] = True
        for a in dados['atores']:
            for v in a.get('variaveis', []):
                if v.get('visivel'):
                    self.monitores[a['nome'] + '\n' + v['nome']] = True
        self.desenho.limpar_caneta()
        self.inicio_cronometro = self.agora()

    def ator(self, nome):
        for a in self.originais:
            if a.nome == nome:
                return a
        raise KeyError(nome)

    # threads
    def _quadro(self, dormir=False):
        t = self.atual
        if t is None or t.morta:
            raise Parar()
        if not dormir and t.turbo:
            t.voltas += 1
            if t.voltas < TURBO_VOLTAS and self.agora() - t.desde < TURBO_MS:
                return _JA
        t.dormindo = dormir
        return _CEDE

    def _iniciar_thread(self, alvo, script, reiniciar):
        # uma que acabou de morrer ainda está na lista: o lugar dela é reaproveitado
        i = next((k for k, t in enumerate(self.threads) if t.alvo is alvo and t.script is script), -1)
        if i >= 0 and not reiniciar and not self.threads[i].morta:
            return self.threads[i]
        nova = _Thread(alvo, script)
        if i >= 0:
            self.threads[i].morta = True
            # o reiniciado fica no mesmo lugar, como no Scratch: se já passou a vez, só roda na volta seguinte
            self.threads[i] = nova
        else:
            self.threads.append(nova)
        return nova

    def _avancar(self, t):
        self.atual = t
        t.voltas = 0
        t.desde = self.agora()
        try:
            if t.coro is None:
                t.coro = t.script.fn(t.alvo)
            t.coro.send(None)
        except (StopIteration, Parar):
            t.morta = True
        except Exception as erro:
            t.morta = True
            self.ao_erro(erro)
        finally:
            self.atual = None

    async def _terminar(self, novas):
        while any(not t.morta for t in novas):
            await self._quadro(all(t.morta or t.dormindo for t in novas))

    def _disparar(self, metodo, casa=None, reiniciar=True, alvos=None):
        novas = []
        for alvo in alvos if alvos is not None else [self.palco] + self.camadas:
            for s in self.scripts:
                if s.metodo == metodo and s.nome == alvo.nome and (casa is None or casa(s.arg)):
                    novas.append(self._iniciar_thread(alvo, s, reiniciar))
        return novas

    def _matar(self, alvo, menos=None):
        for t in self.threads:
            if t.alvo is alvo and t is not menos:
                t.morta = True

    def _parar(self):
        for t in self.threads:
            t.morta = True
        self.camadas = [a for a in self.camadas if not a.eh_clone]
        for a in [self.palco] + self.camadas:
            a.fala = None
            a.efeitos = _efeitos()
            a.efeitos_som = _efeitos_som()
        self.perguntas = []
        self.audio.parar_todos()
        self.redesenhar = True

    # controle
    def iniciar(self):
        """A bandeira verde."""
        self._parar()
        self.threads = []
        self.inicio_cronometro = self.agora()
        for s in self.scripts:
            s.cronometro_passou = False
        self._disparar('bandeira')

    def parar(self):
        self._parar()
        self.threads = []

    def passo(self):
        """Avança um quadro."""
        inicio = self.agora()
        passado = (inicio - self.inicio_cronometro) / 1000
        for s in self.scripts:
            if s.metodo != 'cronometro':
                continue
            passou = passado > s.arg
            if passou and not s.cronometro_passou:
                for alvo in [a for a in [self.palco] + self.camadas if a.nome == s.nome]:
                    self._iniciar_thread(alvo, s, False)
            s.cronometro_passou = passou
        for t in self.threads:
            t.dormindo = False
        self.redesenhar = False
        voltas = 0
        ativas = True
        while ativas:
            i = 0
            fim = len(self.threads) + MAX_CLONES
            while i < len(self.threads) and i < fim:  # a lista pode crescer durante o laço
                t = self.threads[i]
                if not t.morta and not t.dormindo:
                    self._avancar(t)
                i += 1
            self.threads = [t for t in self.threads if not t.morta]
            voltas += 1
            ativas = (not self.redesenhar and voltas < 5000 and self.agora() - inicio < ORCAMENTO_MS
                      and any(not t.dormindo for t in self.threads))
        # listas que crescem sem parar são cortadas a cada quadro, antes de encher a memória
        for variaveis in [self.globais] + [a.vars for a in [self.palco] + self.camadas]:
            for v in variaveis.values():
                if isinstance(v, list) and len(v) > MAX_ITENS:
                    del v[MAX_ITENS:]

    def tecla(self, nome, abaixada):
        nome = nome.lower()
        if not abaixada:
            self.teclas.discard(nome)
            return
        self.teclas.add(nome)
        self._disparar('tecla', lambda x: x == nome or x == 'qualquer', False)

    def mouse(self, x, y, abaixado=None):
        self.mouse_x = _limitar(x, -LARGURA / 2, LARGURA / 2)
        self.mouse_y = _limitar(y, -ALTURA / 2, ALTURA / 2)
        if abaixado is not None:
            self.mouse_abaixado = abaixado

    def clicar(self, alvo):
        self._disparar('clique', None, True, [alvo])

    def pergunta(self):
        return self.perguntas[0] if self.perguntas else None

    def responder(self, resposta):
        if self.perguntas:
            p = self.perguntas.pop(0)
            self.resposta = texto(resposta)
            p['respondida'] = True

    def ativo(self):
        return any(not t.morta for t in self.threads)

    def _duracao(self, batidas):
        return _limitar(num(batidas), 0, 100) * 60 / self.andamento

    def lista_de_monitores(self):
        for chave in self.monitores:
            dono, nome = chave.split('\n', 1)
            if dono == '':
                origem = self.globais
            elif dono == self.palco.nome:
                origem = self.palco.vars
            else:
                origem = next((a.vars for a in self.originais if a.nome == dono), None)
            if origem is not None and nome in origem:
                yield dono, nome, origem[nome]

    def estado(self):
        def copiar(d):
            return {k: list(v) if isinstance(v, list) else v for k, v in d.items()}
        return {
            'palco': {'fantasia': self.palco.fantasia, 'volume': self.palco.volume},
            'atores': [{'nome': a.nome, 'x': a.x, 'y': a.y, 'direcao': a.direcao, 'tamanho': a.tamanho,
                        'visivel': a.visivel, 'rotacao': a.rotacao, 'arrastavel': a.arrastavel,
                        'fantasia': a.fantasia, 'volume': a.volume, 'vars': copiar(a.vars)} for a in self.originais],
            'globais': copiar(self.globais),
            'monitores': list(self.monitores),
            'ordem': [a.nome for a in self.camadas if not a.eh_clone],
        }


motor = Motor()
globais = motor.globais


# ---------- funções usadas no seu programa ----------
def ator(nome):
    return motor.ator(nome)


def resposta():
    return motor.resposta


def tecla_pressionada(tecla):
    t = texto(tecla).lower()
    return bool(motor.teclas) if t == 'qualquer' else t in motor.teclas


def mouse_abaixado():
    return motor.mouse_abaixado


def mouse_x():
    return _arredondar(motor.mouse_x)


def mouse_y():
    return _arredondar(motor.mouse_y)


def cronometro():
    return (motor.agora() - motor.inicio_cronometro) / 1000


def zerar_cronometro():
    motor.inicio_cronometro = motor.agora()


def andamento():
    return motor.andamento


def definir_andamento(v):
    motor.andamento = _limitar(num(v), 20, 500)


def mudar_andamento(d):
    definir_andamento(motor.andamento + num(d))


def _objeto(nome):
    if nome == '_palco_':
        return motor.palco
    return next((a for a in motor.originais if a.nome == nome), None)


def de(prop, objeto):
    a = _objeto(objeto)
    campos = {'x': 'x', 'y': 'y', 'direcao': 'direcao', 'numero_fantasia': 'numero_fantasia',
              'nome_fantasia': 'nome_fantasia', 'numero_cenario': 'numero_fantasia',
              'nome_cenario': 'nome_fantasia', 'tamanho': 'tamanho', 'volume': 'volume'}
    return getattr(a, campos[prop]) if a and prop in campos else 0


def variavel_de(nome, objeto):
    a = _objeto(objeto)
    if not a:
        return 0
    return (globais if a.eh_palco else a.vars).get(nome, 0)


def atual(unidade):
    d = datetime.datetime.now()
    return {'ano': d.year, 'mes': d.month, 'dia': d.day, 'dia_semana': d.isoweekday() % 7 + 1,
            'hora': d.hour, 'minuto': d.minute, 'segundo': d.second}.get(unidade, 0)


def dias_desde_2000():
    return (time.time() - time.mktime((2000, 1, 1, 0, 0, 0, 0, 0, -1))) / 86400


# ---------- instrumentos e tambores (mesmas contas do JavaScript) ----------
TAXA = 22050
MAX_SEGUNDOS = 10
SOLTURA = 0.05
# (parciais: (múltiplo, força)), ataque, queda, sustentação
VOZES = [
    (((1, 1), (2, 0.5), (3, 0.25), (4, 0.12)), 0.005, 0.6, 0.25),
    (((1, 1), (2, 0.8), (3, 0.6), (4, 0.4)), 0.03, 0.1, 0.9),
    (((1, 1), (2, 0.6), (3, 0.5), (4, 0.3), (5, 0.2)), 0.002, 0.35, 0.08),
    (((0.5, 1), (1, 0.4)), 0.01, 0.4, 0.5),
    (((1, 1), (2, 0.1)), 0.08, 0.2, 0.85),
    (((1, 1), (2.76, 0.6), (5.4, 0.25)), 0.002, 0.9, 0),
    (((1, 1), (3, 0.5), (5, 0.3), (7, 0.15)), 0.03, 0.15, 0.8),
    (((1, 1), (2, 0.5), (3, 0.33), (4, 0.25), (5, 0.2)), 0.01, 0.2, 0.6),
]


def sintetizar_nota(instrumento, midi, segundos):
    parciais, ataque, queda, sustenta = VOZES[instrumento - 1]
    duracao = min(MAX_SEGUNDOS, max(0, segundos))
    total = math.floor((duracao + SOLTURA) * TAXA)
    freq = 440 * 2 ** ((midi - 69) / 12)
    escala = 0.7 / sum(forca for _, forca in parciais)
    saida = array('f', bytes(4 * total))
    for i in range(total):
        t = i / TAXA
        env = t / ataque if t < ataque else sustenta + (1 - sustenta) * math.exp(-3 * (t - ataque) / queda)
        if i > total - SOLTURA * TAXA:
            env *= (total - 1 - i) / (SOLTURA * TAXA)
        saida[i] = sum(forca * math.sin(2 * math.pi * freq * m * t) for m, forca in parciais) * env * escala
    return saida


def _seno(freq, t):
    return math.sin(2 * math.pi * freq * t)


def _caindo(f0, f1, duracao, t):
    return math.sin(2 * math.pi * (f0 * t + (f1 - f0) * t * t / (2 * duracao)))


def _sinal(x):
    return (x > 0) - (x < 0)


# (duração, onda(t, ruído, ruído anterior))
BATIDAS = [
    (0.18, lambda t, r, a: (0.7 * r + 0.3 * _seno(180, t)) * math.exp(-22 * t)),
    (0.3, lambda t, r, a: _caindo(150, 45, 0.3, t) * math.exp(-10 * t)),
    (0.06, lambda t, r, a: (r - a) / 2 * math.exp(-70 * t)),
    (0.35, lambda t, r, a: (r - a) / 2 * math.exp(-9 * t)),
    (0.9, lambda t, r, a: ((r - a) / 2 + 0.2 * _seno(3141, t) * _seno(5417, t)) * math.exp(-3.5 * t)),
    (0.16, lambda t, r, a: r * math.exp(-45 * (t % 0.01 if t < 0.03 else t - 0.03))),
    (0.35, lambda t, r, a: _caindo(220, 120, 0.35, t) * math.exp(-8 * t)),
    (0.25, lambda t, r, a: (_sinal(_seno(540, t)) + _sinal(_seno(800, t))) * 0.4 * math.exp(-14 * t)),
]


def sintetizar_tambor(qual):
    duracao, onda = BATIDAS[qual - 1]
    total = math.floor(duracao * TAXA)
    fim = math.floor(0.01 * TAXA)
    semente = 22222
    anterior = 0
    saida = array('f', bytes(4 * total))
    for i in range(total):
        semente = semente * 16807 % 2147483647
        r = semente / 2147483647 * 2 - 1
        x = onda(i / TAXA, r, anterior) * 0.8
        if i >= total - fim:
            x *= (total - 1 - i) / fim
        anterior = r
        saida[i] = x
    return saida


# ======================================================================
# Daqui para baixo: a janela, o desenho e o som, com pygame.
# ======================================================================
pygame = None
BARRA = 48
CINZA, VERDE, CORAL, TINTA = (211, 211, 211), (5, 142, 101), (227, 99, 89), (30, 36, 34)


def _importar_pygame():
    global pygame
    if pygame is None:
        os.environ.setdefault('PYGAME_HIDE_SUPPORT_PROMPT', '1')
        try:
            import pygame as modulo
        except ImportError:
            sys.exit('Falta o pygame. Instale com:  pip install pygame-ce')
        pygame = modulo


def _recortar(cache, limite=400):
    if len(cache) > limite:
        cache.clear()


MAX_PIXELS_GUARDADOS = 24_000_000  # uns 100 MB de imagens prontas


class Desenho:
    """Imagens, caneta e colisões por pixel."""

    def __init__(self):
        self.originais = {}
        self.prontas = {}
        self.pintadas = {}
        self.pixels_prontos = self.pixels_pintados = 0
        self.caneta = pygame.Surface((LARGURA * 2, ALTURA * 2), pygame.SRCALPHA)

    def original(self, f):
        arquivo = f['arquivo']
        if arquivo not in self.originais:
            try:
                img = pygame.image.load(os.path.join(PASTA, arquivo))
            except (pygame.error, FileNotFoundError):
                img = pygame.Surface((max(1, int(f['w'])), max(1, int(f['h']))), pygame.SRCALPHA)
            self.originais[arquivo] = img.convert_alpha() if pygame.display.get_surface() else img
        return self.originais[arquivo]

    def _com_efeitos(self, f, cor, brilho):
        if not cor and not brilho:
            return self.original(f)
        chave = (f['arquivo'], cor, brilho)
        if chave not in self.pintadas:
            img = self.original(f).copy()
            if cor:
                img = self._girar_cor(img, cor)
            if brilho:
                v = min(255, int(abs(brilho) / 100 * 255))
                modo = pygame.BLEND_RGB_ADD if brilho > 0 else pygame.BLEND_RGB_SUB
                img.fill((v, v, v), special_flags=modo)
            self.pixels_pintados = self._guardar(self.pintadas, chave, img, img, self.pixels_pintados)
        return self.pintadas[chave]

    def _guardar(self, cache, chave, valor, img, total):
        pixels = img.get_width() * img.get_height()
        if total + pixels > MAX_PIXELS_GUARDADOS:
            cache.clear()
            total = 0
        cache[chave] = valor
        return total + pixels

    def _girar_cor(self, img, cor):
        a = cor / 200 * 2 * math.pi
        c, s = math.cos(a), math.sin(a)
        m = (0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
             0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283,
             0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072)
        # cada cor diferente é calculada uma vez; o resto é troca direta
        def girar(pixel):
            r, g, b, alfa = pixel.to_bytes(4, sys.byteorder)
            nova = [min(255, max(0, int(m[k] * r + m[k + 1] * g + m[k + 2] * b + 0.5))) for k in (0, 3, 6)]
            return int.from_bytes(bytes(nova + [alfa]), sys.byteorder)

        pixels = array('I', pygame.image.tobytes(img, 'RGBA'))
        troca = {p: girar(p) for p in set(pixels)}
        nova = pygame.image.frombytes(array('I', map(troca.__getitem__, pixels)).tobytes(), img.get_size(), 'RGBA')
        return nova.convert_alpha() if pygame.display.get_surface() else nova

    def transformada(self, a, escala, efeitos=True):
        """Imagem pronta e a posição do canto dela em relação ao ponto do ator."""
        f = a.fantasias[a.fantasia]
        cor = int(_arredondar(a.efeitos['cor'])) if efeitos else 0
        brilho = int(_arredondar(a.efeitos['brilho'])) if efeitos else 0
        s = 1 if a.eh_palco else a.tamanho / 100
        angulo = a.direcao - 90 if a.rotacao == 'tudo' and not a.eh_palco else 0
        espelho = a.rotacao == 'esquerda-direita' and a.direcao < 0 and not a.eh_palco
        chave = (f['arquivo'], cor, brilho, round(s * escala, 4), round(angulo, 1), espelho)
        if chave not in self.prontas:
            img = self._com_efeitos(f, cor, brilho)
            largura = max(1, round(f['w'] * s * escala))
            altura = max(1, round(f['h'] * s * escala))
            img = pygame.transform.smoothscale(img, (min(largura, 4096), min(altura, 4096)))
            cx = f['cx']
            if espelho:
                img = pygame.transform.flip(img, True, False)
                cx = f['w'] - cx
            # do ponto do ator até o meio da imagem
            dx = (f['w'] / 2 - cx) * s * escala
            dy = (f['h'] / 2 - f['cy']) * s * escala
            if angulo:
                c, sn = math.cos(angulo * GRAU), math.sin(angulo * GRAU)
                dx, dy = dx * c - dy * sn, dx * sn + dy * c
                img = pygame.transform.rotozoom(img, -angulo, 1)
            pronta = (img, (dx - img.get_width() / 2, dy - img.get_height() / 2))
            self.pixels_prontos = self._guardar(self.prontas, chave, pronta, img, self.pixels_prontos)
        return self.prontas[chave]

    def desenhar(self, destino, a, escala, origem=(0, 0), efeitos=True):
        if not a.fantasias:
            return
        img, (ox, oy) = self.transformada(a, escala, efeitos)
        x = (240 + (0 if a.eh_palco else a.px)) * escala + ox - origem[0]
        y = (180 - (0 if a.eh_palco else a.py)) * escala + oy - origem[1]
        fantasma = a.efeitos['fantasma'] if efeitos else 0
        img.set_alpha(int(255 * (1 - fantasma / 100)))
        destino.blit(img, (round(x), round(y)))
        img.set_alpha(255)

    def _mascara(self, a, efeitos=False):
        img, (ox, oy) = self.transformada(a, 1, efeitos)
        return pygame.mask.from_surface(img, 0), round(240 + a.px + ox), round(180 - a.py + oy), img

    def tocando(self, a, b):
        if not a.fantasias or not b.fantasias:
            return False
        m1, x1, y1, _ = self._mascara(a)
        m2, x2, y2, _ = self._mascara(b)
        return m1.overlap(m2, (x2 - x1, y2 - y1)) is not None

    def tocando_ponto(self, a, px, py):
        if not a.fantasias:
            return False
        m, x, y, _ = self._mascara(a)
        i, j = math.floor(px + 240) - x, math.floor(180 - py) - y
        w, h = m.get_size()
        return 0 <= i < w and 0 <= j < h and bool(m.get_at((i, j)))

    def _cena(self, outros):
        cena = pygame.Surface((LARGURA, ALTURA))
        cena.fill((255, 255, 255))
        for o in outros:
            self.desenhar(cena, o, 1)
            if o.eh_palco:
                cena.blit(pygame.transform.smoothscale(self.caneta, (LARGURA, ALTURA)), (0, 0))
        return cena

    def _ver_cores(self, a, outros, outra, minha=None):
        if not a.fantasias:
            return False

        def parecida(p, c):
            return p[0] & 0xf8 == c[0] & 0xf8 and p[1] & 0xf8 == c[1] & 0xf8 and p[2] & 0xf0 == c[2] & 0xf0

        mascara, x, y, img = self._mascara(a, minha is not None)
        cena = self._cena(outros)
        c1 = pygame.Color(minha) if minha else None
        c2 = pygame.Color(outra)
        w, h = mascara.get_size()
        for j in range(max(0, -y), min(h, ALTURA - y)):
            for i in range(max(0, -x), min(w, LARGURA - x)):
                if mascara.get_at((i, j)) and (c1 is None or parecida(img.get_at((i, j)), c1)):
                    if parecida(cena.get_at((x + i, y + j)), c2):
                        return True
        return False

    def tocando_cor(self, a, cor, outros):
        return self._ver_cores(a, outros, cor)

    def cor_tocando_cor(self, a, minha, outra, outros):
        return self._ver_cores(a, outros, outra, minha)

    def riscar(self, x0, y0, x1, y1, cor, espessura):
        a = (480 + x0 * 2, 360 - y0 * 2)
        b = (480 + x1 * 2, 360 - y1 * 2)
        grosso = max(1, min(2400, round(espessura * 2)))
        alvo = self.caneta
        deslocar = (0, 0)
        if cor[3] < 255:
            # tinta transparente: desenha numa folha à parte e mistura
            alvo = pygame.Surface(self.caneta.get_size(), pygame.SRCALPHA)
        r = grosso / 2
        if a != b:
            pygame.draw.line(alvo, cor[:3], (a[0] + deslocar[0], a[1] + deslocar[1]), b, grosso)
        for ponta in (a, b):
            pygame.draw.circle(alvo, cor[:3], ponta, max(1, r))
        if alvo is not self.caneta:
            alvo.set_alpha(cor[3])
            self.caneta.blit(alvo, (0, 0))

    def carimbar(self, a):
        self.desenhar(self.caneta, a, 2)

    def limpar_caneta(self):
        self.caneta.fill((0, 0, 0, 0))


class _Tocando:
    def __init__(self, alvo, canal, som):
        self.alvo, self.canal, self.som = alvo, canal, som

    @property
    def fim(self):
        return self.canal.get_sound() is not self.som


class Audio:
    def __init__(self):
        pygame.mixer.init(frequency=TAXA, size=-16, channels=2, buffer=512)
        pygame.mixer.set_num_channels(32)
        self.taxa, _, self.canais = pygame.mixer.get_init()
        self.arquivos = {}
        self.calculados = {}
        self.ativos = []

    def _som(self, amostras, taxa):
        """Amostras de -1 a 1 viram um som no formato do aparelho."""
        passo = taxa / self.taxa
        total = int(len(amostras) / passo)
        dados = array('h', bytes(2 * total * self.canais))
        for i in range(total):
            v = int(max(-1, min(1, amostras[int(i * passo)])) * 32767)
            for c in range(self.canais):
                dados[i * self.canais + c] = v
        return pygame.mixer.Sound(buffer=dados.tobytes())

    def _arquivo(self, som, tom):
        chave = (som['arquivo'], round(tom))
        if chave not in self.calculados:
            if som['arquivo'] not in self.arquivos:
                try:
                    self.arquivos[som['arquivo']] = pygame.mixer.Sound(os.path.join(PASTA, som['arquivo']))
                except (pygame.error, FileNotFoundError):
                    return None
            original = self.arquivos[som['arquivo']]
            if not round(tom):
                return original
            # tom mais alto = o mesmo som tocado mais rápido
            bruto = array('h', original.get_raw())
            mono = [bruto[i] / 32768 for i in range(0, len(bruto), self.canais)]
            _recortar(self.calculados, 100)
            self.calculados[chave] = self._som(mono, self.taxa * 2 ** (round(tom) / 120))
        return self.calculados[chave]

    def _ajustar(self, t):
        v = t.alvo.volume / 100
        lado = t.alvo.efeitos_som['lado'] / 100
        t.canal.set_volume(v * min(1, 1 - lado), v * min(1, 1 + lado))

    def _comecar(self, alvo, som):
        canal = pygame.mixer.find_channel(True)
        canal.play(som)
        t = _Tocando(alvo, canal, som)
        self._ajustar(t)
        self.ativos = [x for x in self.ativos if not x.fim] + [t]
        return t

    def tocar(self, alvo, som):
        pronto = self._arquivo(som, alvo.efeitos_som['tom'])
        return self._comecar(alvo, pronto) if pronto else None

    def _calculado(self, alvo, chave, fazer):
        if chave not in self.calculados:
            _recortar(self.calculados, 100)
            self.calculados[chave] = self._som(fazer(), TAXA)
        return self._comecar(alvo, self.calculados[chave])

    def nota(self, alvo, midi, segundos, instrumento):
        return self._calculado(alvo, ('nota', instrumento, midi, segundos), lambda: sintetizar_nota(instrumento, midi, segundos))

    def tambor(self, alvo, qual):
        return self._calculado(alvo, ('tambor', qual), lambda: sintetizar_tambor(qual))

    def parar_todos(self):
        pygame.mixer.stop()
        self.ativos = []

    def atualizar(self, alvo):
        for t in self.ativos:
            if t.alvo is alvo and not t.fim:
                self._ajustar(t)


def _limpo(s):
    """Tira o que a fonte do pygame não aceita (caractere nulo ou pela metade)."""
    return s.replace('\0', '').encode('utf-8', 'replace').decode()


class Tela:
    """A janela: bandeira, parar, palco, balões, variáveis e perguntas."""

    def __init__(self, motor, escala=None):
        _importar_pygame()
        pygame.display.init()
        pygame.font.init()
        if escala is None:
            info = pygame.display.Info()
            escala = max(1, min(2, (info.current_h - 140) / ALTURA, (info.current_w - 40) / LARGURA))
        self.motor = motor
        self.k = escala
        self.janela = pygame.display.set_mode((round(LARGURA * escala), round(ALTURA * escala) + BARRA))
        self.palco = self.janela.subsurface((0, BARRA, round(LARGURA * escala), round(ALTURA * escala)))
        nome = 'Myvrel Logic'
        pygame.display.set_caption(nome)
        pygame.key.set_repeat(400, 50)
        self.fontes = {}
        self.digitado = ''
        self.toque = None
        self.aberta = True
        motor.desenho = Desenho()
        try:
            motor.audio = Audio()
        except pygame.error:
            print('Sem som: nenhum aparelho de áudio disponível.')
        self.bandeira = pygame.Rect(8, 6, 44, 36)
        self.botao_parar = pygame.Rect(60, 6, 44, 36)

    def fonte(self, tamanho_base):
        px = max(22, round(tamanho_base * self.k * 1.35))  # abaixo disso o pingo do "i" some
        if px not in self.fontes:
            self.fontes[px] = pygame.font.Font(None, px)
        return self.fontes[px]

    def ponto(self, pos):
        return pos[0] / self.k - 240, 180 - (pos[1] - BARRA) / self.k

    def nome_da_tecla(self, evento):
        especiais = {pygame.K_SPACE: 'espaco', pygame.K_UP: 'cima', pygame.K_DOWN: 'baixo',
                     pygame.K_LEFT: 'esquerda', pygame.K_RIGHT: 'direita', pygame.K_RETURN: 'enter'}
        if evento.key in especiais:
            return especiais[evento.key]
        nome = pygame.key.name(evento.key)
        return nome if re.fullmatch(r'[a-z0-9]', nome) else None

    def evento(self, e):
        m = self.motor
        if e.type == pygame.QUIT:
            self.aberta = False
        elif e.type == pygame.TEXTINPUT and m.pergunta():
            self.digitado = (self.digitado + e.text)[:200]
        elif e.type == pygame.KEYDOWN and m.pergunta():
            if e.key == pygame.K_RETURN:
                m.responder(self.digitado)
                self.digitado = ''
            elif e.key == pygame.K_BACKSPACE:
                self.digitado = self.digitado[:-1]
        elif e.type in (pygame.KEYDOWN, pygame.KEYUP):
            nome = self.nome_da_tecla(e)
            if nome:
                m.tecla(nome, e.type == pygame.KEYDOWN)
        elif e.type == pygame.MOUSEBUTTONDOWN and e.button == 1:
            if self.bandeira.collidepoint(e.pos):
                m.iniciar()
            elif self.botao_parar.collidepoint(e.pos):
                m.parar()
            elif e.pos[1] >= BARRA:
                self.apertar(self.ponto(e.pos))
        elif e.type == pygame.MOUSEMOTION:
            self.arrastar(self.ponto(e.pos))
        elif e.type == pygame.MOUSEBUTTONUP and e.button == 1:
            m.mouse(m.mouse_x, m.mouse_y, False)
            if self.toque and not self.toque['arrastou']:
                m.clicar(self.toque['alvo'])
            self.toque = None

    def apertar(self, p):
        m = self.motor
        m.mouse(p[0], p[1], True)
        alvo = next((a for a in reversed(m.camadas) if a.visivel and m.desenho.tocando_ponto(a, *p)), m.palco)
        self.toque = {'alvo': alvo, 'inicio': p, 'dx': 0 if alvo.eh_palco else alvo.x - p[0],
                      'dy': 0 if alvo.eh_palco else alvo.y - p[1], 'arrastou': False}

    def arrastar(self, p):
        self.motor.mouse(*p)
        t = self.toque
        if not t or t['alvo'].eh_palco or not t['alvo'].arrastavel:
            return
        if not t['arrastou'] and math.hypot(p[0] - t['inicio'][0], p[1] - t['inicio'][1]) < 4:
            return
        t['arrastou'] = True
        t['alvo'].arrastar_para(p[0] + t['dx'], p[1] + t['dy'])

    # ---------- pintura ----------
    def escrever(self, destino, conteudo, pos, tamanho_base=12, cor=TINTA):
        destino.blit(self.fonte(tamanho_base).render(_limpo(conteudo), True, cor), pos)

    def largura_de(self, conteudo, tamanho_base=12):
        return self.fonte(tamanho_base).size(_limpo(conteudo))[0]

    def linhas(self, conteudo, largura, tamanho_base):
        medir = lambda s: self.largura_de(s, tamanho_base)
        saida, atual_ = [], ''
        for palavra in conteudo.split():
            while medir(palavra) > largura and len(palavra) > 1:
                n = len(palavra) - 1
                while n > 1 and medir(palavra[:n]) > largura:
                    n -= 1
                if atual_:
                    saida.append(atual_)
                saida.append(palavra[:n])
                atual_, palavra = '', palavra[n:]
            teste = (atual_ + ' ' + palavra) if atual_ else palavra
            if medir(teste) > largura and atual_:
                saida.append(atual_)
                atual_ = palavra
            else:
                atual_ = teste
        if atual_:
            saida.append(atual_)
        return saida[:12]

    def caixa_de_texto(self, x, y, w, h, fundo, borda=None):
        k = self.k
        r = pygame.Rect(round(x * k), round(y * k), round(w * k), round(h * k))
        pygame.draw.rect(self.palco, fundo, r, border_radius=round(8 * k))
        if borda:
            pygame.draw.rect(self.palco, borda, r, width=max(1, round(1.5 * k)), border_radius=round(8 * k))

    def balao(self, a):
        k = self.k
        linhas = self.linhas(a.fala['texto'], 150 * k, 14)
        largura = max([30 * k] + [self.largura_de(s, 14) for s in linhas]) / k + 18
        altura = len(linhas) * 17 + 12
        f = a.fantasias[a.fantasia]
        x = min(478 - largura, max(2, 240 + a.px + f['w'] * a.tamanho / 400))
        y = max(2, 180 - a.py - f['h'] * a.tamanho / 200 - altura - 10)
        if a.fala['tipo'] == 'pensamento':
            self.caixa_de_texto(x + 6, y + altura + 2, 7, 7, (255, 255, 255), (154, 160, 160))
        self.caixa_de_texto(x, y, largura, altura, (255, 255, 255), (154, 160, 160))
        for i, s in enumerate(linhas):
            self.escrever(self.palco, s, ((x + 9) * k, (y + 8 + i * 17) * k), 14)

    def monitores(self):
        k = self.k
        x = y = 6
        coluna = 0
        for dono, nome, valor in self.motor.lista_de_monitores():
            rotulo = (dono + ': ' if dono else '') + nome
            rotulo = rotulo if len(rotulo) <= 24 else rotulo[:23] + '…'
            if isinstance(valor, list):
                itens = [f'{i + 1}. {texto(v)}'[:24] for i, v in enumerate(valor[:8])]
                if len(valor) > 8:
                    itens.append(f'… ({len(valor)})')
                largura = max([90, self.largura_de(rotulo) / k + 12] + [self.largura_de(s) / k + 14 for s in itens])
                altura = 22 + max(1, len(itens)) * 15
            else:
                if isinstance(valor, float) and math.isfinite(valor):
                    valor = _arredondar(valor * 1e6) / 1e6
                mostrado = texto(valor)[:24]
                lr = self.largura_de(rotulo) / k
                lv = max(24, self.largura_de(mostrado) / k + 10)
                itens, largura, altura = None, lr + lv + 16, 22
            if y + altura > 354:
                x, y, coluna = x + coluna + 6, 6, 0
            self.caixa_de_texto(x, y, largura, altura, CINZA, (169, 172, 171))
            self.escrever(self.palco, rotulo, ((x + 6) * k, (y + 5) * k))
            if itens is None:
                self.caixa_de_texto(x + lr + 11, y + 3, lv, 16, (4, 122, 87))
                self.escrever(self.palco, mostrado, ((x + lr + 16) * k, (y + 5) * k), cor=(255, 255, 255))
            else:
                for i, s in enumerate(itens):
                    self.escrever(self.palco, s, ((x + 7) * k, (y + 21 + i * 15) * k))
            y += altura + 4
            coluna = max(coluna, largura)

    def pintar(self):
        m = self.motor
        k = self.k
        self.janela.fill(CINZA)
        for botao in (self.bandeira, self.botao_parar):
            pygame.draw.rect(self.janela, (255, 255, 255), botao, border_radius=10)
        if m.ativo():
            pygame.draw.rect(self.janela, (207, 233, 223), self.bandeira, border_radius=10)
        x, y = self.bandeira.x + 14, self.bandeira.y + 8
        pygame.draw.line(self.janela, VERDE, (x, y), (x, y + 22), 3)
        pygame.draw.polygon(self.janela, VERDE, [(x, y), (x + 18, y + 3), (x + 18, y + 14), (x, y + 12)])
        cx, cy = self.botao_parar.center
        oito = [(cx + 11 * math.cos((i + 0.5) * math.pi / 4), cy + 11 * math.sin((i + 0.5) * math.pi / 4)) for i in range(8)]
        pygame.draw.polygon(self.janela, CORAL, oito)

        self.palco.fill((255, 255, 255))
        m.desenho.desenhar(self.palco, m.palco, k)
        self.palco.blit(pygame.transform.smoothscale(m.desenho.caneta, self.palco.get_size()), (0, 0))
        visiveis = [a for a in m.camadas if a.visivel]
        for a in visiveis:
            m.desenho.desenhar(self.palco, a, k)
        for a in visiveis:
            if a.fala and a.fantasias:
                self.balao(a)
        self.monitores()
        if m.pergunta():
            self.caixa_de_texto(8, 320, 464, 32, (255, 255, 255), VERDE)
            self.escrever(self.palco, self.digitado + '|', (18 * k, 329 * k), 16)

    def quadro(self):
        for e in pygame.event.get():
            self.evento(e)
        self.motor.passo()
        self.pintar()
        pygame.display.flip()

    def rodar(self):
        relogio = pygame.time.Clock()
        while self.aberta:
            self.quadro()
            relogio.tick(30)
        pygame.quit()


def _carregar_recursos():
    caminho = os.path.join(PASTA, 'recursos.json')
    if os.path.exists(caminho):
        with open(caminho, encoding='utf-8') as arquivo:
            motor.carregar(json.load(arquivo))


_carregar_recursos()
palco = motor.palco


def rodar():
    Tela(motor).rodar()
