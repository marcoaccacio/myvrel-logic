// SPDX-License-Identifier: AGPL-3.0-only
// Exceção para projetos exportados: ver EXCECAO-EXPORTACAO.md
// Motor do Myvrel Logic. Sem DOM: desenho e som são injetados, o mesmo motor
// roda no palco do editor, nos projetos exportados e nos testes.
import { INSTRUMENTOS, TAMBORES } from './sintese.js';

const PARAR = Symbol('parar');
const LARGURA = 480;
const ALTURA = 360;
const MAX_CLONES = 300;
const ORCAMENTO_MS = 12; // tempo máximo de um quadro rodando laços sem desenhar
// "sem atualizar a tela" ainda cede depois disto, para nunca travar o palco
const TURBO_MS = 500;
const TURBO_VOLTAS = 100000;
const LIMITE_DE_CHAMADAS = 20000; // o mesmo do motor em Python
const MAX_ITENS = 200000; // por lista, como no Scratch
const MAX_LETRAS = 100000; // por texto: o mesmo que cabe no projeto salvo
const LONGE = 1e6; // "andar infinito" (1 dividido por 0) vai só até a borda

/* ---------- valores, como no Scratch ---------- */
function num(v) {
  const x = typeof v === 'number' ? v : Array.isArray(v) ? 0 : Number(v);
  return Number.isNaN(x) ? 0 : x;
}
function comparar(a, b) {
  const x = typeof a === 'string' && a.trim() === '' ? NaN : Number(a);
  const y = typeof b === 'string' && b.trim() === '' ? NaN : Number(b);
  if (!Number.isNaN(x) && !Number.isNaN(y)) return x === y ? 0 : x - y;
  const s = String(a).toLowerCase();
  const u = String(b).toLowerCase();
  return s === u ? 0 : s < u ? -1 : 1;
}
const grau = Math.PI / 180;
const arred = (x) => Math.round(x * 1e10) / 1e10;
const quaseInteiro = (x) => (Math.abs(x - Math.round(x)) < 1e-9 ? Math.round(x) : x);
const limitar = (x, min, max) => Math.min(max, Math.max(min, x));
// como o Python: um emoji é uma letra (e não duas metades de uma)
const letras = (s) => Array.from(String(s));
// listas que crescem sem parar são cortadas a cada quadro, antes de encher a memória
function aparar(vars) {
  for (const v of Object.values(vars)) if (Array.isArray(v) && v.length > MAX_ITENS) v.length = MAX_ITENS;
}
const normalizarDirecao = (d) => ((((d + 179) % 360) + 360) % 360) - 179;

/* ---------- caneta: cor, saturação e brilho de 0 a 100 ---------- */
const canetaNova = () => ({ abaixada: false, cor: 66.66, saturacao: 100, brilho: 100, transparencia: 0, tamanho: 1 });
function hsvParaRgb(cor, saturacao, brilho) {
  const h = (cor / 100) * 6;
  const s = saturacao / 100;
  const v = brilho / 100;
  const f = h - Math.floor(h);
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][Math.floor(h) % 6].map((c) => Math.round(c * 255));
}
function hexParaHsv(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { cor: (h * 100) / 6, saturacao: max ? (d / max) * 100 : 0, brilho: max * 100 };
}

/* ---------- geometria ---------- */
// Caixa do ator em coordenadas do palco (origem no centro, y para cima).
export function caixa(a) {
  const f = a.fantasias[a.fantasia] || { w: 0, h: 0, cx: 0, cy: 0 };
  const s = a.tamanho / 100;
  const ang = a.rotacao === 'tudo' ? (a.direcao - 90) * grau : 0;
  const espelho = a.rotacao === 'esquerda-direita' && a.direcao < 0 ? -1 : 1;
  const c = Math.cos(ang);
  const sn = Math.sin(ang);
  const xs = [];
  const ys = [];
  for (const [px, py] of [[0, 0], [f.w, 0], [0, f.h], [f.w, f.h]]) {
    const dx = (px - f.cx) * s * espelho;
    const dy = (f.cy - py) * s;
    xs.push(a.x + dx * c + dy * sn);
    ys.push(a.y - dx * sn + dy * c);
  }
  return { esq: Math.min(...xs), dir: Math.max(...xs), base: Math.min(...ys), topo: Math.max(...ys) };
}
const cruzam = (a, b) => a.esq <= b.dir && a.dir >= b.esq && a.base <= b.topo && a.topo >= b.base;

// Colisão só por caixas; o palco troca por uma que olha os pixels.
const desenhoSimples = {
  tocando: (a, b) => cruzam(caixa(a), caixa(b)),
  tocandoPonto(a, x, y) {
    const c = caixa(a);
    return x >= c.esq && x <= c.dir && y >= c.base && y <= c.topo;
  },
  tocandoCor: () => false,
  corTocandoCor: () => false,
  riscar() {},
  carimbar() {},
  limparCaneta() {},
};
const audioMudo = { tocar: () => null, pararTodos() {}, atualizar() {}, nota() {}, tambor() {} };

export function criarMotor({ agora = () => performance.now(), aleatorio = Math.random, desenho = desenhoSimples, audio = audioMudo, aoErro = (e) => console.error(e), aoMudar = () => {} } = {}) {
  let palco;
  let originais = [];
  let camadas = []; // ordem de desenho (sem o palco): o último fica na frente
  let scripts = [];
  let threads = [];
  let atual = null;
  let emPasso = false;
  let redesenhar = true;
  let inicioCronometro = 0;
  let resposta = '';
  let andamento = 60;
  let perguntas = [];
  let monitores = new Set();
  const teclas = new Set();
  const mouse = { x: 0, y: 0, abaixado: false };
  const globais = Object.create(null);

  const sorteio = (a, b) => {
    const x = num(a);
    const y = num(b);
    const [min, max] = x < y ? [x, y] : [y, x];
    const inteiros = Number.isInteger(x) && Number.isInteger(y) && !String(a).includes('.') && !String(b).includes('.');
    return inteiros ? min + Math.floor(aleatorio() * (max - min + 1)) : min + aleatorio() * (max - min);
  };

  /* ---------- threads ---------- */
  const jaPode = Promise.resolve();
  function quadro(dormir = false) {
    const t = atual;
    if (!t || t.morta) throw PARAR;
    // sem atualizar a tela: só cede se for esperar algo ou se demorar demais
    if (!dormir && t.turbo && ++t.voltas < TURBO_VOLTAS && agora() - t.desde < TURBO_MS) return jaPode;
    t.dormindo = dormir;
    return new Promise((ok) => {
      t.continuar = ok;
      t.cedeu();
    });
  }

  // blocos que chamam a si mesmos: sem limite, a memória acaba e a aba cai
  const recursivo = (fn) => async (eu, ...args) => {
    const t = atual;
    if (!t || t.morta) throw PARAR;
    if (t.fundo >= LIMITE_DE_CHAMADAS) throw new Error('um bloco chamou a si mesmo vezes demais');
    t.fundo++;
    try {
      return await fn(eu, ...args);
    } finally {
      t.fundo--;
    }
  };

  function iniciarThread(alvo, script, reiniciar) {
    // uma que acabou de morrer ainda está na lista: o lugar dela é reaproveitado
    const i = threads.findIndex((t) => t.alvo === alvo && t.script === script);
    if (i >= 0 && !reiniciar && !threads[i].morta) return threads[i];
    const nova = { alvo, script, morta: false, dormindo: false, continuar: null, cedeu: null, turbo: 0, voltas: 0, desde: 0, fundo: 0 };
    if (i >= 0) {
      threads[i].morta = true;
      // O reiniciado fica no mesmo lugar, como no Scratch: se já passou a vez,
      // só roda na volta seguinte. Senão "transmita a mim mesmo" nunca acabaria.
      threads[i] = nova;
    } else threads.push(nova);
    return nova;
  }

  async function avancar(t) {
    atual = t;
    t.voltas = 0;
    t.desde = agora();
    await new Promise((ok) => {
      t.cedeu = ok;
      if (t.continuar) {
        const r = t.continuar;
        t.continuar = null;
        r();
        return;
      }
      const fim = (erro) => {
        t.morta = true;
        if (erro && erro !== PARAR) aoErro(erro);
        t.cedeu();
      };
      try {
        Promise.resolve(t.script.fn(t.alvo)).then(() => fim(), fim);
      } catch (erro) {
        fim(erro);
      }
    });
    atual = null;
  }

  async function terminar(novas) {
    while (novas.some((t) => !t.morta)) await quadro(novas.every((t) => t.morta || t.dormindo));
  }

  const alvosDe = (nome) => (palco.nome === nome ? [palco] : camadas.filter((a) => a.nome === nome));
  const todos = () => [palco, ...camadas];

  function disparar(metodo, casa, reiniciar = true, alvos = todos()) {
    const novas = [];
    for (const alvo of alvos) {
      for (const s of scripts) {
        if (s.metodo === metodo && s.nome === alvo.nome && (!casa || casa(s.arg))) novas.push(iniciarThread(alvo, s, reiniciar));
      }
    }
    return novas;
  }

  function matarAlvo(alvo, menos = null) {
    for (const t of threads) if (t.alvo === alvo && t !== menos) t.morta = true;
  }

  function parar() {
    for (const t of threads) t.morta = true;
    camadas = camadas.filter((a) => !a.ehClone);
    for (const a of todos()) {
      a.fala = null;
      a.efeitos = { cor: 0, brilho: 0, fantasma: 0 };
      a.efeitosSom = { tom: 0, lado: 0 };
    }
    perguntas = [];
    audio.pararTodos();
    redesenhar = true;
  }

  /* ---------- alvos ---------- */
  class Alvo {
    constructor(dados, ehPalco) {
      this.ehPalco = ehPalco;
      this.ehClone = false;
      this.nome = ehPalco ? '_palco_' : dados.nome;
      this.px = dados.x || 0;
      this.py = dados.y || 0;
      this.direcao = dados.direcao ?? 90;
      this.tamanho = dados.tamanho ?? 100;
      this.visivel = dados.visivel ?? true;
      this.rotacao = dados.rotacao || 'tudo';
      this.arrastavel = !!dados.arrastavel;
      this.fantasia = dados.fantasia || 0;
      this.volume = dados.volume ?? 100;
      this.fantasias = dados.fantasias || [];
      this.sons = dados.sons || [];
      this.efeitos = { cor: 0, brilho: 0, fantasma: 0 };
      this.efeitosSom = { tom: 0, lado: 0 };
      this.fala = null;
      this.caneta = canetaNova();
      this.instrumento = 1;
      this.vars = Object.create(null);
      for (const v of dados.variaveis || []) this.vars[v.nome] = Array.isArray(v.valor) ? [...v.valor] : v.valor;
    }

    get x() { return quaseInteiro(this.px); }
    get y() { return quaseInteiro(this.py); }
    get numeroFantasia() { return this.fantasia + 1; }
    get nomeFantasia() { return this.fantasias[this.fantasia]?.nome || ''; }

    /* eventos */
    registrar(metodo, arg, fn, id) {
      scripts.push({ metodo, arg, fn, id, nome: this.nome });
    }
    aoClicarBandeira(fn, id) { this.registrar('bandeira', null, fn, id); }
    aoPressionarTecla(tecla, fn, id) { this.registrar('tecla', tecla, fn, id); }
    aoClicar(fn, id) { this.registrar('clique', null, fn, id); }
    aoMudarCenario(nome, fn, id) { this.registrar('cenario', nome, fn, id); }
    aoPassarCronometro(n, fn, id) { this.registrar('cronometro', n, fn, id); }
    aoReceber(msg, fn, id) { this.registrar('mensagem', String(msg).toLowerCase(), fn, id); }
    aoComecarComoClone(fn, id) { this.registrar('clone', null, fn, id); }

    /* rodar avulso (clique no bloco) */
    executar(fn, id) {
      const rodando = threads.filter((t) => !t.morta && t.alvo === this && t.script.id === id);
      if (rodando.length) rodando.forEach((t) => { t.morta = true; });
      else iniciarThread(this, { fn, id }, true);
    }
    avaliar(fn) { return fn(this); }

    /* fluxo */
    quadro() { return quadro(false); }
    async semAtualizar(fn) {
      const t = atual;
      t.turbo++;
      try {
        await fn();
      } finally {
        t.turbo--;
      }
    }
    async esperar(segundos) {
      const fim = agora() + num(segundos) * 1000;
      redesenhar = true;
      do await quadro(true); while (agora() < fim);
    }
    async esperarAte(cond) {
      while (!cond()) await quadro(true);
    }
    pararTudo() {
      parar();
      if (atual) throw PARAR;
    }
    pararOutros() { matarAlvo(this, atual); }

    /* movimento */
    irPara(x, y, semRisco = false) {
      if (this.ehPalco) return;
      const x0 = this.px;
      const y0 = this.py;
      this.px = limitar(num(x), -LONGE, LONGE);
      this.py = limitar(num(y), -LONGE, LONGE);
      const c = caixa(this);
      const margem = Math.min(15, Math.floor(Math.min(c.dir - c.esq, c.topo - c.base) / 2));
      const lx = LARGURA / 2 - margem;
      const ly = ALTURA / 2 - margem;
      if (c.dir < -lx) this.px += -lx - c.dir;
      else if (c.esq > lx) this.px += lx - c.esq;
      if (c.topo < -ly) this.py += -ly - c.topo;
      else if (c.base > ly) this.py += ly - c.base;
      if (this.caneta.abaixada && !semRisco) desenho.riscar(x0, y0, this.px, this.py, this.corDaTinta(), this.caneta.tamanho);
      redesenhar = true;
    }
    // arrastar com o dedo ou o mouse não risca
    arrastarPara(x, y) { this.irPara(x, y, true); }
    mover(passos) {
      const a = (90 - this.direcao) * grau;
      const quanto = limitar(num(passos), -LONGE, LONGE);
      this.irPara(this.px + quanto * arred(Math.cos(a)), this.py + quanto * arred(Math.sin(a)));
    }
    mudarX(d) { this.irPara(this.px + num(d), this.py); }
    mudarY(d) { this.irPara(this.px, this.py + num(d)); }
    definirX(x) { this.irPara(x, this.py); }
    definirY(y) { this.irPara(this.px, y); }
    apontar(d) {
      const x = num(d);
      if (!Number.isFinite(x)) return;
      this.direcao = normalizarDirecao(x);
      redesenhar = true;
    }
    girar(d) { this.apontar(this.direcao + num(d)); }
    posicaoDe(alvo) {
      if (alvo === '_mouse_') return { x: mouse.x, y: mouse.y };
      if (alvo === '_aleatorio_') return { x: sorteio(-LARGURA / 2, LARGURA / 2), y: sorteio(-ALTURA / 2, ALTURA / 2) };
      const a = originais.find((o) => o.nome === String(alvo));
      return a ? { x: a.px, y: a.py } : null;
    }
    irParaAlvo(alvo) {
      const p = this.posicaoDe(alvo);
      if (p) this.irPara(p.x, p.y);
    }
    async deslizar(segundos, x, y) {
      const de = { x: this.px, y: this.py };
      const para = { x: limitar(num(x), -LONGE, LONGE), y: limitar(num(y), -LONGE, LONGE) };
      const duracao = num(segundos) * 1000;
      const inicio = agora();
      while (duracao > 0) {
        await quadro(true);
        const f = (agora() - inicio) / duracao;
        if (f >= 1) break;
        this.irPara(de.x + (para.x - de.x) * f, de.y + (para.y - de.y) * f);
      }
      this.irPara(para.x, para.y);
    }
    async deslizarPara(segundos, alvo) {
      const p = this.posicaoDe(alvo);
      if (p) await this.deslizar(segundos, p.x, p.y);
    }
    apontarPara(alvo) {
      if (alvo === '_aleatorio_') return this.apontar(sorteio(-179, 180));
      const p = this.posicaoDe(alvo);
      if (p) this.apontar(90 - Math.atan2(p.y - this.py, p.x - this.px) / grau);
    }
    quicarNaBorda() {
      const c = caixa(this);
      const W = LARGURA / 2;
      const H = ALTURA / 2;
      if (c.esq > -W && c.dir < W && c.base > -H && c.topo < H) return;
      const a = (90 - this.direcao) * grau;
      let dx = arred(Math.cos(a));
      let dy = arred(Math.sin(a));
      if (c.esq <= -W) dx = Math.max(0.2, Math.abs(dx));
      else if (c.dir >= W) dx = -Math.max(0.2, Math.abs(dx));
      if (c.topo >= H) dy = -Math.max(0.2, Math.abs(dy));
      else if (c.base <= -H) dy = Math.max(0.2, Math.abs(dy));
      this.apontar(arred(90 - Math.atan2(dy, dx) / grau));
      const n = caixa(this);
      this.irPara(
        this.px + Math.max(0, -W - n.esq) - Math.max(0, n.dir - W),
        this.py + Math.max(0, -H - n.base) - Math.max(0, n.topo - H),
      );
    }
    estiloRotacao(estilo) { this.rotacao = estilo; redesenhar = true; }
    arrastar(sim) { this.arrastavel = !!sim; }

    /* aparência */
    dizer(texto, tipo = 'fala') {
      const s = typeof texto === 'number' ? String(Math.round(texto * 100) / 100) : String(texto);
      this.fala = s === '' ? null : { texto: letras(s.slice(0, 660)).slice(0, 330).join(''), tipo };
      redesenhar = true;
    }
    pensar(texto) { this.dizer(texto, 'pensamento'); }
    async dizerPor(texto, segundos) {
      this.dizer(texto);
      const minha = this.fala;
      await this.esperar(segundos);
      if (this.fala === minha) this.dizer('');
    }
    async pensarPor(texto, segundos) {
      this.pensar(texto);
      const minha = this.fala;
      await this.esperar(segundos);
      if (this.fala === minha) this.dizer('');
    }
    mudarFantasia(qual) {
      const total = this.fantasias.length;
      if (!total) return;
      let i = typeof qual === 'string' ? this.fantasias.findIndex((f) => f.nome === qual) : -1;
      if (i < 0) {
        if (qual === '_proximo_') i = this.fantasia + 1;
        else if (qual === '_anterior_') i = this.fantasia - 1;
        else if (qual === '_aleatorio_') i = total < 2 ? 0 : (this.fantasia + 1 + Math.floor(aleatorio() * (total - 1))) % total;
        else if (String(qual).trim() !== '' && Number.isFinite(Number(qual))) i = Math.round(Number(qual)) - 1;
        else return;
      }
      this.fantasia = ((i % total) + total) % total;
      redesenhar = true;
      return this.ehPalco ? disparar('cenario', (nome) => nome === this.nomeFantasia) : [];
    }
    async mudarCenarioEEsperar(qual) {
      await terminar(this.mudarFantasia(qual) || []);
    }
    proximaFantasia() { this.mudarFantasia('_proximo_'); }
    definirTamanho(p) {
      if (this.ehPalco) return;
      this.tamanho = limitar(num(p), 5, 1000);
      redesenhar = true;
    }
    mudarTamanho(d) { this.definirTamanho(this.tamanho + num(d)); }
    definirEfeito(nome, v) {
      let x = num(v);
      if (nome === 'fantasma') x = limitar(x, 0, 100);
      else if (nome === 'brilho') x = limitar(x, -100, 100);
      else x = Number.isFinite(x) ? ((x % 200) + 200) % 200 : 0;
      this.efeitos[nome] = x;
      redesenhar = true;
    }
    mudarEfeito(nome, v) { this.definirEfeito(nome, this.efeitos[nome] + num(v)); }
    limparEfeitos() { this.efeitos = { cor: 0, brilho: 0, fantasma: 0 }; redesenhar = true; }
    aparecer() { this.visivel = true; redesenhar = true; }
    esconder() { this.visivel = false; redesenhar = true; }
    irParaCamada(qual) {
      const i = camadas.indexOf(this);
      if (i < 0) return;
      camadas.splice(i, 1);
      if (qual === 'tras') camadas.unshift(this);
      else camadas.push(this);
      redesenhar = true;
    }
    mudarCamada(n) {
      const i = camadas.indexOf(this);
      if (i < 0) return;
      camadas.splice(i, 1);
      camadas.splice(limitar(i + Math.round(num(n)), 0, camadas.length), 0, this);
      redesenhar = true;
    }

    /* caneta */
    corDaTinta() {
      const c = this.caneta;
      return `rgba(${hsvParaRgb(c.cor, c.saturacao, c.brilho).join(',')},${1 - c.transparencia / 100})`;
    }
    abaixarCaneta() {
      if (this.ehPalco) return;
      this.caneta.abaixada = true;
      desenho.riscar(this.px, this.py, this.px, this.py, this.corDaTinta(), this.caneta.tamanho);
      redesenhar = true;
    }
    levantarCaneta() { this.caneta.abaixada = false; }
    corDaCaneta(hex) {
      if (/^#[0-9a-f]{6}$/i.test(hex)) Object.assign(this.caneta, hexParaHsv(hex), { transparencia: 0 });
    }
    definirCaneta(prop, v) {
      if (!['cor', 'saturacao', 'brilho', 'transparencia'].includes(prop)) return;
      const x = num(v);
      if (prop !== 'cor') this.caneta[prop] = limitar(x, 0, 100);
      else if (Number.isFinite(x)) this.caneta.cor = x >= 0 && x < 100 ? x : ((x % 100) + 100) % 100;
    }
    mudarCaneta(prop, v) { this.definirCaneta(prop, this.caneta[prop] + num(v)); }
    definirTamanhoCaneta(v) { this.caneta.tamanho = limitar(num(v), 1, 1200); }
    mudarTamanhoCaneta(d) { this.definirTamanhoCaneta(this.caneta.tamanho + num(d)); }
    carimbar() {
      if (this.ehPalco) return;
      desenho.carimbar(this);
      redesenhar = true;
    }
    apagarCaneta() {
      desenho.limparCaneta();
      redesenhar = true;
    }

    /* som */
    acharSom(qual) {
      const porNome = this.sons.find((s) => s.nome === qual);
      if (porNome) return porNome;
      const n = Math.round(Number(qual));
      const total = this.sons.length;
      return Number.isFinite(n) && total ? this.sons[(((n - 1) % total) + total) % total] : null;
    }
    tocarSom(qual) {
      const som = this.acharSom(qual);
      return som ? audio.tocar(this, som) : null;
    }
    async tocarSomAteOFim(qual) {
      const tocando = this.tocarSom(qual);
      while (tocando && !tocando.fim) await quadro(true);
    }
    pararSons() { audio.pararTodos(); }

    /* música */
    definirInstrumento(v) { this.instrumento = darVolta(v, INSTRUMENTOS); }
    async tocarNota(nota, batidas) {
      const segundos = duracaoDe(batidas);
      if (segundos > 0) audio.nota(this, limitar(num(nota), 0, 130), segundos, this.instrumento);
      await this.esperar(segundos);
    }
    async tocarTambor(qual, batidas) {
      audio.tambor(this, darVolta(qual, TAMBORES));
      await this.esperar(duracaoDe(batidas));
    }
    async pausar(batidas) { await this.esperar(duracaoDe(batidas)); }
    definirVolume(v) { this.volume = limitar(num(v), 0, 100); audio.atualizar(this); }
    mudarVolume(d) { this.definirVolume(this.volume + num(d)); }
    definirEfeitoSom(nome, v) {
      const lim = nome === 'lado' ? 100 : 360;
      this.efeitosSom[nome] = limitar(num(v), -lim, lim);
      audio.atualizar(this);
    }
    mudarEfeitoSom(nome, v) { this.definirEfeitoSom(nome, this.efeitosSom[nome] + num(v)); }
    limparEfeitosSom() { this.efeitosSom = { tom: 0, lado: 0 }; audio.atualizar(this); }

    /* mensagens e clones */
    transmitir(msg) {
      const m = String(msg).toLowerCase();
      return disparar('mensagem', (x) => x === m);
    }
    async transmitirEEsperar(msg) {
      await terminar(this.transmitir(msg));
    }
    clonar(qual) {
      const origem = qual === '_eu_' ? this : originais.find((a) => a.nome === String(qual));
      if (!origem || origem.ehPalco || camadas.filter((a) => a.ehClone).length >= MAX_CLONES) return;
      const copia = Object.assign(Object.create(Alvo.prototype), origem, {
        ehClone: true,
        efeitos: { ...origem.efeitos },
        efeitosSom: { ...origem.efeitosSom },
        caneta: { ...origem.caneta },
        fala: null,
        vars: Object.create(null),
      });
      for (const [k, v] of Object.entries(origem.vars)) copia.vars[k] = Array.isArray(v) ? [...v] : v;
      camadas.splice(Math.max(0, camadas.indexOf(origem)), 0, copia);
      redesenhar = true;
      disparar('clone', null, true, [copia]);
    }
    apagarClone() {
      if (!this.ehClone) return;
      camadas = camadas.filter((a) => a !== this);
      matarAlvo(this);
      redesenhar = true;
      if (atual?.alvo === this) throw PARAR;
    }

    /* sensores */
    tocando(qual) {
      if (this.ehPalco || !this.visivel) return false;
      if (qual === '_mouse_') return desenho.tocandoPonto(this, mouse.x, mouse.y);
      if (qual === '_borda_') {
        const c = caixa(this);
        return c.esq <= -LARGURA / 2 || c.dir >= LARGURA / 2 || c.base <= -ALTURA / 2 || c.topo >= ALTURA / 2;
      }
      return camadas.some((a) => a !== this && a.visivel && a.nome === String(qual) && desenho.tocando(this, a));
    }
    tocandoCor(cor) { return this.visivel && desenho.tocandoCor(this, cor, [palco, ...camadas.filter((a) => a !== this && a.visivel)]); }
    corTocandoCor(minha, outra) { return this.visivel && desenho.corTocandoCor(this, minha, outra, [palco, ...camadas.filter((a) => a !== this && a.visivel)]); }
    distanciaAte(qual) {
      const p = this.posicaoDe(qual);
      return p ? Math.hypot(p.x - this.px, p.y - this.py) : 10000;
    }
    async perguntar(texto) {
      const p = { texto: String(texto), alvo: this, respondida: false };
      perguntas.push(p);
      redesenhar = true;
      while (!p.respondida) {
        if (perguntas[0] === p && !this.ehPalco && this.visivel && this.fala?.texto !== p.texto) this.dizer(p.texto);
        await quadro(true);
      }
      if (this.fala?.texto === p.texto) this.dizer('');
    }

    /* variáveis */
    chaveDaVariavel(nome) { return nome in this.vars ? this.nome + '\n' + nome : '\n' + nome; }
    mostrarVariavel(nome) { monitores.add(this.chaveDaVariavel(nome)); redesenhar = true; }
    esconderVariavel(nome) { monitores.delete(this.chaveDaVariavel(nome)); redesenhar = true; }
  }

  // instrumentos e tambores são numerados a partir de 1 e dão a volta
  const darVolta = (v, total) => {
    const i = Math.round(num(v));
    return Number.isFinite(i) ? ((((i - 1) % total) + total) % total) + 1 : 1;
  };
  const duracaoDe = (batidas) => (limitar(num(batidas), 0, 100) * 60) / andamento;

  const objetoChamado = (nome) => (nome === '_palco_' ? palco : originais.find((o) => o.nome === nome));

  /* ---------- listas ---------- */
  function indice(lista, i, total = lista.length) {
    if (i === 'ultimo' || i === 'último') return total - 1;
    if (i === 'aleatorio' || i === 'aleatório') return total ? Math.floor(aleatorio() * total) : -1;
    const n = Math.floor(num(i));
    return n >= 1 && n <= total ? n - 1 : -1;
  }

  const api = {
    globais,
    recursivo,
    num,
    igual: (a, b) => comparar(a, b) === 0,
    maior: (a, b) => comparar(a, b) > 0,
    menor: (a, b) => comparar(a, b) < 0,
    juntar: (a, b) => (String(a) + String(b)).slice(0, MAX_LETRAS),
    letra: (i, t) => letras(t)[Math.floor(num(i)) - 1] ?? '',
    tamanho: (t) => letras(t).length,
    contem: (a, b) => String(a).toLowerCase().includes(String(b).toLowerCase()),
    resto(a, b) {
      const y = num(b);
      let r = num(a) % y;
      if (r / y < 0) r += y;
      return r;
    },
    aleatorio: sorteio,
    seno: (g) => arred(Math.sin(num(g) * grau)),
    cosseno: (g) => arred(Math.cos(num(g) * grau)),
    tangente: (g) => arred(Math.tan(num(g) * grau)),
    arcoSeno: (x) => Math.asin(num(x)) / grau,
    arcoCosseno: (x) => Math.acos(num(x)) / grau,
    arcoTangente: (x) => Math.atan(num(x)) / grau,
    resposta: () => resposta,
    teclaPressionada: (t) => (t === 'qualquer' ? teclas.size > 0 : teclas.has(String(t).toLowerCase())),
    mouseAbaixado: () => mouse.abaixado,
    mouseX: () => Math.round(mouse.x),
    mouseY: () => Math.round(mouse.y),
    cronometro: () => (agora() - inicioCronometro) / 1000,
    zerarCronometro() { inicioCronometro = agora(); },
    andamento: () => andamento,
    definirAndamento(v) { andamento = limitar(num(v), 20, 500); },
    mudarAndamento(d) { api.definirAndamento(andamento + num(d)); }, // sem "this": o programa a chama solta
    de(prop, objeto) {
      const a = objetoChamado(objeto);
      const props = { x: 'x', y: 'y', direcao: 'direcao', numero_fantasia: 'numeroFantasia', nome_fantasia: 'nomeFantasia', numero_cenario: 'numeroFantasia', nome_cenario: 'nomeFantasia', tamanho: 'tamanho', volume: 'volume' };
      return a && Object.hasOwn(props, prop) ? a[props[prop]] : 0;
    },
    variavelDe(nome, objeto) {
      const a = objetoChamado(objeto);
      return (a && (a.ehPalco ? globais : a.vars)[nome]) ?? 0;
    },
    atual(unidade) {
      const d = new Date();
      return { ano: d.getFullYear(), mes: d.getMonth() + 1, dia: d.getDate(), dia_semana: d.getDay() + 1, hora: d.getHours(), minuto: d.getMinutes(), segundo: d.getSeconds() }[unidade] ?? 0;
    },
    diasDesde2000: () => (Date.now() - new Date(2000, 0, 1).getTime()) / 86400000,
    juntarLista: (l) => (l.every((x) => letras(x).length === 1) ? l.join('') : l.join(' ')),
    item: (l, i) => l[indice(l, i)] ?? '',
    apagarItem(l, i) {
      if (i === 'tudo') l.length = 0;
      else {
        const k = indice(l, i);
        if (k >= 0) l.splice(k, 1);
      }
    },
    inserirItem(l, i, v) {
      const k = indice(l, i, l.length + 1);
      if (k >= 0) l.splice(k, 0, v);
    },
    substituirItem(l, i, v) {
      const k = indice(l, i);
      if (k >= 0) l[k] = v;
    },
    posicaoNaLista: (l, v) => l.findIndex((x) => comparar(x, v) === 0) + 1,
    listaContem: (l, v) => l.some((x) => comparar(x, v) === 0),

    get palco() { return palco; },
    ator: (nome) => originais.find((a) => a.nome === nome),

    /* ---------- controle pelo palco ---------- */
    // "manter" é o editor recarregando o mesmo projeto: o que só existe no
    // palco (camadas, balões, efeitos, resposta) continua como estava.
    carregar(dados, { manter = false } = {}) {
      const antes = manter && palco ? {
        ordem: camadas.filter((a) => !a.ehClone).map((a) => a.nome),
        alvos: new Map([palco, ...originais].map((a) => [a.nome, a])),
        perguntando: new Set(perguntas.map((p) => p.alvo.nome)),
      } : null;
      for (const t of threads) t.morta = true;
      threads = [];
      scripts = [];
      perguntas = [];
      if (!antes) {
        audio.pararTodos();
        desenho.limparCaneta();
        resposta = '';
        andamento = 60;
        inicioCronometro = agora();
      }
      palco = new Alvo(dados.palco, true);
      originais = dados.atores.map((a) => new Alvo(a, false));
      camadas = [...originais];
      for (const k of Object.keys(globais)) delete globais[k];
      monitores = new Set();
      for (const v of dados.variaveis || []) {
        globais[v.nome] = Array.isArray(v.valor) ? [...v.valor] : v.valor;
        if (v.visivel) monitores.add('\n' + v.nome);
      }
      for (const a of dados.atores) for (const v of a.variaveis || []) if (v.visivel) monitores.add(a.nome + '\n' + v.nome);
      if (antes) {
        for (const a of [palco, ...originais]) {
          const v = antes.alvos.get(a.nome);
          if (v) Object.assign(a, { efeitos: v.efeitos, efeitosSom: v.efeitosSom, caneta: v.caneta, instrumento: v.instrumento, fala: antes.perguntando.has(a.nome) ? null : v.fala });
        }
        const lugar = (a) => (antes.ordem.indexOf(a.nome) + 1 || Infinity);
        camadas.sort((a, b) => lugar(a) - lugar(b));
      }
      redesenhar = true;
    },
    iniciar() {
      parar();
      threads = [];
      inicioCronometro = agora();
      for (const s of scripts) s.cronometroPassou = false;
      disparar('bandeira');
    },
    parar() { parar(); threads = []; },
    async passo() {
      if (emPasso || !palco) return;
      emPasso = true;
      try {
        const inicio = agora();
        const t0 = (agora() - inicioCronometro) / 1000;
        for (const s of scripts) {
          if (s.metodo !== 'cronometro') continue;
          const passou = t0 > s.arg;
          if (passou && !s.cronometroPassou) for (const alvo of alvosDe(s.nome)) iniciarThread(alvo, s, false);
          s.cronometroPassou = passou;
        }
        for (const t of threads) t.dormindo = false;
        redesenhar = false;
        let voltas = 0;
        let ativas = true;
        let rodou = false;
        while (ativas) {
          // quem nasce nesta volta também roda nela, até um limite (um clone que
          // cria o próximo e se apaga não pode prender o quadro aqui)
          const fim = threads.length + MAX_CLONES;
          for (let i = 0; i < threads.length && i < fim; i++) {
            if (threads[i].morta || threads[i].dormindo) continue;
          rodou = true;
          await avancar(threads[i]);
          }
          threads = threads.filter((t) => !t.morta);
          ativas = !redesenhar && ++voltas < 5000 && agora() - inicio < ORCAMENTO_MS && threads.some((t) => !t.dormindo);
        }
        aparar(globais);
        for (const a of todos()) aparar(a.vars);
        if (rodou) aoMudar();
      } finally {
        emPasso = false;
      }
    },
    tecla(nome, abaixada) {
      const t = String(nome).toLowerCase();
      if (!abaixada) return void teclas.delete(t);
      teclas.add(t);
      disparar('tecla', (x) => x === t || x === 'qualquer', false);
    },
    soltarTeclas() { teclas.clear(); },
    mouse(x, y, abaixado = mouse.abaixado) {
      mouse.x = limitar(x, -LARGURA / 2, LARGURA / 2);
      mouse.y = limitar(y, -ALTURA / 2, ALTURA / 2);
      mouse.abaixado = abaixado;
    },
    clicar(alvo) { disparar('clique', null, true, [alvo]); },
    pergunta: () => (perguntas.length ? perguntas[0] : null),
    responder(texto) {
      const p = perguntas.shift();
      if (!p) return;
      resposta = String(texto);
      p.respondida = true;
    },
    camadas: () => camadas,
    monitores() {
      const lista = [];
      for (const chave of monitores) {
        const [dono, nome] = chave.split('\n');
        const origem = dono === '' ? globais : dono === palco.nome ? palco.vars : originais.find((a) => a.nome === dono)?.vars;
        if (origem && nome in origem) lista.push({ dono, nome, valor: origem[nome] });
      }
      return lista;
    },
    rodando: () => [...new Set(threads.filter((t) => !t.morta && t.script.id).map((t) => t.script.id))],
    ativo: () => threads.some((t) => !t.morta),
    // O que o editor precisa guardar de volta no projeto.
    estado() {
      const copiar = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? v.slice(0, 200000) : v]));
      return {
        palco: { fantasia: palco.fantasia, volume: palco.volume },
        atores: originais.map((a) => ({ nome: a.nome, x: a.x, y: a.y, direcao: a.direcao, tamanho: a.tamanho, visivel: a.visivel, rotacao: a.rotacao, arrastavel: a.arrastavel, fantasia: a.fantasia, volume: a.volume, vars: copiar(a.vars) })),
        globais: copiar(globais),
        monitores: [...monitores],
        ordem: camadas.filter((a) => !a.ehClone).map((a) => a.nome),
      };
    },
  };
  return api;
}
