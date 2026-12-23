// SPDX-License-Identifier: AGPL-3.0-only
// Testes no navegador sobre a pasta dist/. Uso: node build.mjs && node test/e2e.cjs [filtro]
// Precisa do Playwright com Chromium instalado na máquina (npx playwright install chromium).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..');
const DIST = path.join(RAIZ, 'dist');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'myvrel-e2e-'));
const casos = [];
const caso = (nome, fn, opcoes) => casos.push({ nome, fn, opcoes });
let m; // módulos do núcleo (ESM)

/* ---------- montagem de projetos ---------- */
function demo({ robo = [], bola, variaveis = [], nomeRobo } = {}) {
  const { b, ws } = m.apoio;
  const p = m.projeto.novoProjeto('Teste');
  p.variaveis.push(...variaveis);
  if (nomeRobo) p.atores[0].nome = nomeRobo;
  robo.forEach((pilha, i) => Object.assign(pilha, { x: 40, y: 40 + i * 170 }));
  p.atores[0].blocos = ws(...robo);
  if (bola) {
    const a = m.projeto.novoAtor('Bola', m.biblioteca.ATORES[1].fantasias());
    a.x = 120;
    bola.forEach((pilha, i) => Object.assign(pilha, { x: 40, y: 40 + i * 170 }));
    a.blocos = ws(...bola);
    p.atores.push(a);
  }
  return p;
}
const andarSempre = () => m.apoio.pilha(m.apoio.b('ev_bandeira'), m.apoio.b('ct_sempre', { inputs: { DO: m.apoio.e(m.apoio.b('mov_girar_dir', { inputs: { GRAUS: m.apoio.n(5) } })) } }));
const mover = (passos = 10) => m.apoio.b('mov_mover', { inputs: { PASSOS: m.apoio.n(passos) } });

/* ---------- ações ---------- */
const palco = (p) => p.frames().find((f) => f.url().endsWith('player.html'));
const noPalco = (p, fn, arg) => palco(p).evaluate(fn, arg);
const esperarPalco = (p, fn, arg) => palco(p).waitForFunction(fn, arg, { timeout: 4000 });
const bloco = (p, id) => p.locator(`#blocos g[data-id="${id}"] > path.blocklyPath`).first();
async function clicarBloco(p, id) {
  const r = await bloco(p, id).boundingBox();
  await p.mouse.click(r.x + 6, r.y + Math.min(r.height / 2, 18));
}
const botao = (p, rotulo) => p.locator(`button[aria-label="${rotulo}"]`);
const bandeira = (p) => p.frameLocator('iframe').locator('button[aria-label="Iniciar"]').click();
const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));
const campo = (p, rotulo) => p.locator(`#dados input[aria-label="${rotulo}"]`);

async function abrirApp(p, url = m.url) {
  await p.goto(url);
  await p.waitForSelector('body.pronto', { timeout: 15000 });
  await p.waitForFunction(() => document.querySelector('iframe'));
  await pausa(300);
}
async function escolher(p, acao, arquivo) {
  const [seletor] = await Promise.all([p.waitForEvent('filechooser'), acao()]);
  await seletor.setFiles(arquivo);
}
async function importar(p, projeto) {
  const bytes = await m.projeto.serializar(projeto);
  await escolher(p, () => botao(p, 'Abrir arquivo .myvrellogic').click(), { name: 't.myvrellogic', mimeType: 'application/octet-stream', buffer: Buffer.from(bytes) });
  await p.waitForFunction((n) => document.querySelector('.nome-projeto').value === n, projeto.nome);
  await pausa(400);
}
async function baixarDe(p, acao) {
  const [d] = await Promise.all([p.waitForEvent('download'), acao()]);
  const destino = path.join(TMP, Math.random().toString(36).slice(2) + '-' + d.suggestedFilename());
  await d.saveAs(destino);
  return destino;
}
const guardados = (p) => p.evaluate(() => new Promise((ok) => {
  const r = indexedDB.open('myvrel-logic');
  r.onsuccess = () => {
    const t = r.result.transaction(['indice', 'dados']);
    const indice = t.objectStore('indice').getAll();
    const dados = t.objectStore('dados').getAll();
    t.oncomplete = () => ok(indice.result.map((i) => ({ ...i, projeto: dados.result.find((d) => d.id === i.id)?.projeto })));
  };
}));
async function codigoNaTela(p) {
  await botao(p, 'Ver e exportar código').click();
  const texto = await p.locator('dialog pre').textContent();
  await p.keyboard.press('Escape');
  await p.locator('dialog').waitFor({ state: 'detached' });
  return texto;
}

/* ---------- uso básico ---------- */
caso('arrastar um bloco da paleta, clicar nele e o ator se move', async (p) => {
  await abrirApp(p);
  await p.locator('.blocklyToolboxCategory', { hasText: 'Movimento' }).click();
  const origem = p.locator('.blocklyFlyout g.blocklyDraggable > path.blocklyPath').first();
  await origem.waitFor();
  const r = await origem.boundingBox();
  await p.mouse.move(r.x + 8, r.y + r.height / 2);
  await p.mouse.down();
  await p.mouse.move(r.x + 420, r.y + 120, { steps: 12 });
  await p.mouse.up();
  await pausa(300);
  const novo = p.locator('#blocos svg.blocklySvg g.blocklyDraggable > path.blocklyPath').first();
  const n = await novo.boundingBox();
  await p.mouse.click(n.x + 6, n.y + n.height / 2);
  await p.waitForFunction(() => document.querySelector('#dados input[aria-label="x"]').value === '10', null, { timeout: 4000 });
});

caso('bloco avulso instantâneo repinta o palco, atualiza os dados e não trava o recarregamento', async (p) => {
  await abrirApp(p);
  const um = mover(30);
  await importar(p, demo({ robo: [um] }));
  const foto = () => noPalco(p, () => document.querySelector('canvas').toDataURL());
  const antes = await foto();
  await clicarBloco(p, um.id);
  await p.waitForFunction(() => document.querySelector('#dados input[aria-label="x"]').value === '30', null, { timeout: 4000 });
  assert.notEqual(await foto(), antes, 'o palco não foi repintado');
  await botao(p, 'Adicionar ator').click();
  await p.getByRole('button', { name: 'Bola', exact: true }).click();
  await esperarPalco(p, () => !!Myvrel.ator('Bola'));
});

caso('bandeira roda o script e parar interrompe', async (p) => {
  await abrirApp(p);
  await importar(p, demo({ robo: [andarSempre()] }));
  await bandeira(p);
  await esperarPalco(p, () => Myvrel.ator('Robô').direcao !== 90);
  await p.frameLocator('iframe').locator('button[aria-label="Parar"]').click();
  const d = await noPalco(p, () => Myvrel.ator('Robô').direcao);
  await pausa(300);
  assert.equal(await noPalco(p, () => Myvrel.ator('Robô').direcao), d);
});

caso('teclas funcionam depois de clicar no ator na lista', async (p) => {
  await abrirApp(p);
  const { b, pilha } = m.apoio;
  await importar(p, demo({ robo: [pilha(b('ev_tecla', { fields: { TECLA: 'cima' } }), mover(25))] }));
  await p.locator('.ator .cartao', { hasText: 'Robô' }).click();
  await p.keyboard.press('ArrowUp');
  await esperarPalco(p, () => Myvrel.ator('Robô').x === 25);
});

caso('mudar x nos dados mantém o foco para digitar o y', async (p) => {
  await abrirApp(p);
  await campo(p, 'x').fill('40');
  await campo(p, 'x').press('Tab');
  await p.keyboard.type('55');
  await p.keyboard.press('Tab');
  await esperarPalco(p, () => Myvrel.ator('Robô').x === 40 && Myvrel.ator('Robô').y === 55);
});

caso('balão e camadas continuam depois de mexer no projeto', async (p) => {
  await abrirApp(p);
  const { b, t } = m.apoio;
  const diga = b('apa_dizer', { inputs: { TEXTO: t('oi') } });
  await importar(p, demo({ robo: [diga] }));
  await clicarBloco(p, diga.id);
  await esperarPalco(p, () => Myvrel.ator('Robô').fala?.texto === 'oi');
  await p.locator('.nome-projeto').fill('Outro nome');
  await p.locator('.nome-projeto').press('Tab');
  await pausa(700);
  assert.equal(await noPalco(p, () => Myvrel.ator('Robô').fala?.texto), 'oi');
});

caso('apagar um ator enquanto o projeto roda tira ele do palco', async (p) => {
  await abrirApp(p);
  await importar(p, demo({ robo: [andarSempre()], bola: [] }));
  await bandeira(p);
  await esperarPalco(p, () => Myvrel.ativo());
  await p.locator('.ator .cartao', { hasText: 'Bola' }).click();
  await botao(p, 'Apagar').click();
  await p.locator('dialog button', { hasText: 'OK' }).click();
  await esperarPalco(p, () => !Myvrel.ator('Bola'));
});

/* ---------- salvar ---------- */
caso('arquivo com blocos que não se encaixam é recusado e não vai para o navegador', async (p) => {
  const { b, e, pilha, ws } = m.apoio;
  await abrirApp(p);
  const quebrados = {
    'entrada que não existe': b('mov_mover', { inputs: { NADA: e(b('mov_mover')) } }),
    'bloco depois de sempre': pilha(b('ct_sempre'), b('mov_mover')),
    'número onde vai sim/não': b('ct_se', { inputs: { COND: e(b('op_soma')) } }),
  };
  for (const [nome, ruim] of Object.entries(quebrados)) {
    // no segundo ator: o primeiro abre normal, o erro só apareceria depois
    const projeto = demo({ bola: [pilha(b('ev_bandeira'), ruim)] });
    projeto.nome = 'Quebrado';
    const bytes = await m.projeto.serializar(projeto);
    await escolher(p, () => botao(p, 'Abrir arquivo .myvrellogic').click(), { name: 'q.myvrellogic', mimeType: 'application/octet-stream', buffer: Buffer.from(bytes) });
    await p.locator('dialog', { hasText: 'Não deu para abrir' }).waitFor();
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('.nome-projeto').inputValue(), 'Meu projeto', nome);
    assert.equal((await guardados(p)).length, 1, nome + ': foi guardado');
  }
  // um já guardado assim (versão antiga, por exemplo) não impede o app de abrir
  const antigo = demo({ robo: [pilha(b('ev_bandeira'), quebrados['entrada que não existe'])] });
  await p.evaluate((projeto) => new Promise((ok) => {
    const abrir = indexedDB.open('myvrel-logic', 1);
    abrir.onsuccess = () => {
      const t = abrir.result.transaction(['indice', 'dados'], 'readwrite');
      t.objectStore('indice').put({ id: 'velho', nome: projeto.nome, atualizado: Date.now() + 1000 });
      t.objectStore('dados').put({ id: 'velho', projeto });
      t.oncomplete = () => { localStorage.setItem('myvrel-ultimo', 'velho'); ok(); };
    };
  }), antigo);
  await p.reload();
  await p.locator('dialog', { hasText: 'Não deu para abrir' }).waitFor();
  await p.keyboard.press('Escape');
  await p.waitForSelector('body.pronto');
  assert.equal(await p.locator('.nome-projeto').inputValue(), 'Meu projeto');
  assert.ok((await guardados(p)).some((x) => x.nome === 'Teste'), 'o projeto antigo não é apagado');
});

caso('salva sozinho mesmo com um laço rodando', async (p) => {
  await abrirApp(p);
  await importar(p, demo({ robo: [andarSempre()] }));
  await bandeira(p);
  await esperarPalco(p, () => Myvrel.ativo());
  await p.locator('.nome-projeto').fill('Salvo rodando');
  await p.locator('.nome-projeto').press('Tab');
  await pausa(1500);
  assert.ok((await guardados(p)).some((x) => x.nome === 'Salvo rodando'));
});

caso('só abrir o projeto não o regrava', async (p) => {
  await abrirApp(p);
  await pausa(1200);
  const antes = (await guardados(p))[0].atualizado;
  await abrirApp(p);
  await pausa(1500);
  const depois = await guardados(p);
  assert.equal(depois.length, 1);
  assert.equal(depois[0].atualizado, antes);
});

caso('duas abas no mesmo projeto não sobrescrevem uma à outra', async (p, contexto) => {
  await abrirApp(p);
  const outra = await contexto.newPage();
  await abrirApp(outra);
  for (const [aba, nome] of [[outra, 'Da aba B'], [p, 'Da aba A']]) {
    await aba.locator('.nome-projeto').fill(nome);
    await aba.locator('.nome-projeto').press('Tab');
    await pausa(1200);
  }
  const nomes = (await guardados(p)).map((x) => x.nome).sort();
  assert.deepEqual(nomes, ['Da aba A (2)', 'Da aba B']);
});

caso('recarregar a página traz blocos, atores e variáveis de volta', async (p) => {
  await abrirApp(p);
  const um = mover(30);
  await importar(p, demo({ robo: [um], bola: [], variaveis: [{ id: 'v1', nome: 'pontos', tipo: 'var', valor: 3, visivel: true }] }));
  await abrirApp(p);
  await bloco(p, um.id).waitFor();
  assert.equal(await p.locator('.ator').count(), 2);
  assert.equal(await noPalco(p, () => Myvrel.globais.pontos), 3);
});

/* ---------- variáveis ---------- */
const comVariavel = () => {
  const { b, e, pilha } = m.apoio;
  const def = b('var_def', { fields: { VAR: { id: 'v1' } }, inputs: { VALOR: e(b('se_de', { fields: { PROP: 'var:pontos', OBJ: '_palco_' } })) } });
  return { def, projeto: demo({ robo: [pilha(b('ev_bandeira'), def)], variaveis: [{ id: 'v1', nome: 'pontos', tipo: 'var', valor: 3, visivel: true }] }) };
};
const menuDaVariavel = async (p, id, item) => {
  await p.locator(`#blocos g[data-id="${id}"] .blocklyVariableField`).first().click();
  await p.locator('.blocklyMenuItem', { hasText: item }).click();
};

caso('criar variável pelo botão', async (p) => {
  await abrirApp(p);
  await p.locator('.blocklyToolboxCategory', { hasText: 'Variáveis' }).click();
  await p.locator('.blocklyFlyoutButton', { hasText: 'Criar variável' }).click();
  await p.locator('dialog input[aria-label="Nome"]').fill('vidas');
  await p.locator('dialog button', { hasText: 'OK' }).click();
  await esperarPalco(p, () => 'vidas' in Myvrel.globais);
});

caso('renomear variável atualiza também o bloco "de"', async (p) => {
  await abrirApp(p);
  const { def, projeto } = comVariavel();
  await importar(p, projeto);
  await menuDaVariavel(p, def.id, 'Renomear');
  await p.locator('dialog input').fill('placar');
  await p.locator('dialog button', { hasText: 'OK' }).click();
  await pausa(600);
  const codigo = await codigoNaTela(p);
  assert.match(codigo, /globais\.placar = variavelDe\("placar", "_palco_"\)/);
});

caso('desfazer a exclusão de uma variável traz ela de volta', async (p) => {
  await abrirApp(p);
  const { def, projeto } = comVariavel();
  await importar(p, projeto);
  await menuDaVariavel(p, def.id, 'Deletar');
  await pausa(600);
  if (await p.locator('dialog').count()) await p.locator('dialog button', { hasText: 'OK' }).click();
  await pausa(900);
  // o projeto importado é o "Teste"; a ordem no banco é pelo id
  const variaveis = async () => (await guardados(p)).find((x) => x.nome === 'Teste').projeto.variaveis.map((v) => v.nome);
  assert.deepEqual(await variaveis(), []);
  await p.locator('#blocos .blocklyMainBackground').click({ position: { x: 300, y: 400 } });
  await p.keyboard.press('Control+z');
  await pausa(900);
  assert.deepEqual(await variaveis(), ['pontos']);
  assert.match(await codigoNaTela(p), /globais\.pontos = /);
});

caso('bloco próprio não vem com comentário automático', async (p) => {
  await abrirApp(p);
  await p.locator('.blocklyToolboxCategory', { hasText: 'Meus blocos' }).click();
  await p.locator('.blocklyFlyoutButton', { hasText: 'Criar bloco' }).click();
  await p.locator('dialog button', { hasText: 'OK' }).click();
  await pausa(400);
  assert.equal(await p.locator('#blocos .blocklyCommentIcon, #blocos .blockly-icon-comment').count(), 0);
});

/* ---------- arquivos e exportação ---------- */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4nGP4z8DwH4QZYAwAR8oH+WdZbrcAAAAASUVORK5CYII=', 'base64');

caso('enviar imagem como ator, imagem como cenário e um som', async (p) => {
  await abrirApp(p);
  await botao(p, 'Adicionar ator').click();
  await escolher(p, () => p.locator('dialog button', { hasText: 'Enviar' }).click(), { name: 'gato.png', mimeType: 'image/png', buffer: PNG });
  await esperarPalco(p, () => !!Myvrel.ator('gato'));
  await p.locator('.cartao.palco').click();
  await p.getByRole('tab', { name: 'Cenários' }).click();
  await botao(p, 'Cenários').click();
  await escolher(p, () => p.locator('dialog button', { hasText: 'Enviar' }).click(), { name: 'mar.png', mimeType: 'image/png', buffer: PNG });
  await esperarPalco(p, () => Myvrel.palco.nomeFantasia === 'mar');
  await p.getByRole('tab', { name: 'Sons' }).click();
  await botao(p, 'Sons').click();
  const wav = m.biblioteca.SONS[0].criar().dados.split(',')[1];
  await escolher(p, () => p.locator('dialog button', { hasText: 'Enviar' }).click(), { name: 'toc.wav', mimeType: 'audio/wav', buffer: Buffer.from(wav, 'base64') });
  await p.waitForFunction(() => [...document.querySelectorAll('.midias input')].some((i) => i.value === 'toc'));
});

caso('arquivo inválido mostra erro e mantém o projeto atual', async (p) => {
  await abrirApp(p);
  await escolher(p, () => botao(p, 'Abrir arquivo .myvrellogic').click(), { name: 'x.myvrellogic', mimeType: 'application/octet-stream', buffer: Buffer.from('lixo') });
  await p.locator('dialog').waitFor();
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('.nome-projeto').inputValue(), 'Meu projeto');
  assert.equal((await guardados(p)).length, 1);
});

caso('baixar .myvrellogic e abrir em outro navegador traz tudo', async (p, contexto, novo) => {
  await abrirApp(p);
  const um = mover(30);
  await importar(p, demo({ robo: [um], bola: [], variaveis: [{ id: 'v1', nome: 'pontos', tipo: 'var', valor: 3, visivel: true }] }));
  const arquivo = await baixarDe(p, () => botao(p, 'Baixar arquivo .myvrellogic').click());
  const q = await novo();
  await abrirApp(q);
  await escolher(q, () => botao(q, 'Abrir arquivo .myvrellogic').click(), arquivo);
  await bloco(q, um.id).waitFor();
  assert.equal(await q.locator('.ator').count(), 2);
  assert.equal(await noPalco(q, () => Myvrel.globais.pontos), 3);
});

async function rodarExportado(q, arquivo) {
  const erros = [];
  q.on('pageerror', (e) => erros.push(e.message));
  q.on('console', (c) => c.type() === 'error' && erros.push(c.text()));
  await q.goto(pathToFileURL(arquivo).href);
  await q.locator('button[aria-label="Iniciar"]').click();
  await q.waitForFunction(() => Myvrel.ator('Robô').x === 100, null, { timeout: 5000 });
  assert.deepEqual(erros, []);
}
const andarDez = () => {
  const { b, n, e, pilha } = m.apoio;
  return pilha(b('ev_bandeira'), b('ct_repetir', { inputs: { N: n(10), DO: e(mover(10)) } }));
};

caso('exportar HTML e rodar o arquivo sozinho', async (p, contexto, novo) => {
  await abrirApp(p);
  await importar(p, demo({ robo: [andarDez()] }));
  await botao(p, 'Ver e exportar código').click();
  const arquivo = await baixarDe(p, () => p.locator('dialog button', { hasText: 'Baixar HTML' }).click());
  assert.match(fs.readFileSync(arquivo, 'utf8'), /exceção para projetos exportados/);
  await rodarExportado(await novo(), arquivo);
});

caso('exportar JavaScript (zip), descompactar e rodar', async (p, contexto, novo) => {
  await abrirApp(p);
  await importar(p, demo({ robo: [andarDez()] }));
  await botao(p, 'Ver e exportar código').click();
  const zip = await baixarDe(p, () => p.locator('dialog button', { hasText: 'Baixar JavaScript' }).click());
  const pasta = fs.mkdtempSync(path.join(TMP, 'zip-'));
  execFileSync('python3', ['-I', '-m', 'zipfile', '-e', zip, pasta]);
  assert.deepEqual(fs.readdirSync(pasta).sort(), ['index.html', 'motor.js', 'projeto.js', 'recursos.js']);
  await rodarExportado(await novo(), path.join(pasta, 'index.html'));
});

// Python com pygame para rodar a exportação (MYVREL_PYTHON aponta outro, p. ex. um venv).
const PYTHON = process.env.MYVREL_PYTHON || 'python3';
const temPygame = () => { try { execFileSync(PYTHON, ['-c', 'import pygame'], { stdio: 'ignore' }); return true; } catch { return false; } };
const NA_TELA = `
import os, sys, pygame
sys.path.insert(0, sys.argv[1])
import myvrel
myvrel.rodar = lambda: None
import projeto
tela = myvrel.Tela(myvrel.motor, escala=1)
relogio = [0]
myvrel.motor.agora = lambda: relogio[0]
erros = []
myvrel.motor.ao_erro = lambda e: erros.append(repr(e))
def quadros(n):
    for _ in range(n):
        relogio[0] += 33
        tela.quadro()
quadros(2)
pygame.event.post(pygame.event.Event(pygame.MOUSEBUTTONDOWN, button=1, pos=tela.bandeira.center))
quadros(60)
pygame.image.save(tela.janela, sys.argv[2])
a = myvrel.motor.ator('Robô')
print(a.x, a.y, erros, a.fala and a.fala['texto'], sorted(os.listdir(os.path.join(sys.argv[1], 'recursos'))))
`;

caso('exportar Python (zip), descompactar e rodar na janela do pygame', async (p, contexto, novo) => {
  await abrirApp(p);
  const { b, n, t, e, pilha, menu } = m.apoio;
  await importar(p, demo({ robo: [pilha(b('ev_bandeira'), b('som_tocar', { inputs: { SOM: menu('som', 'pop') } }), b('can_abaixar'),
    b('ct_repetir', { inputs: { N: n(10), DO: e(mover(10)) } }), b('apa_dizer', { inputs: { TEXTO: t('cheguei') } }))] }));
  await botao(p, 'Ver e exportar código').click();
  await p.locator('dialog [role="tab"]', { hasText: 'Python' }).click();
  assert.match(await p.locator('dialog pre').textContent(), /@\S+\.ao_clicar_bandeira\nasync def /);
  const zip = await baixarDe(p, () => p.locator('dialog button', { hasText: 'Baixar Python' }).click());
  const pasta = fs.mkdtempSync(path.join(TMP, 'py-'));
  execFileSync('python3', ['-I', '-m', 'zipfile', '-e', zip, pasta]);
  assert.deepEqual(fs.readdirSync(pasta).sort(), ['LEIA-ME.txt', 'myvrel.py', 'projeto.py', 'recursos', 'recursos.json']);
  const recursos = fs.readdirSync(path.join(pasta, 'recursos')).sort();
  assert.ok(recursos.some((f) => f.endsWith('.png')) && recursos.some((f) => f.endsWith('.wav')), 'faltam recursos: ' + recursos);
  for (const f of recursos) {
    const inicio = fs.readFileSync(path.join(pasta, 'recursos', f)).subarray(0, 4).toString('latin1');
    assert.equal(inicio, f.endsWith('.png') ? '\x89PNG' : 'RIFF', f);
  }
  if (!temPygame()) return console.log('     (sem pygame: a janela não foi testada)');
  const condutor = path.join(fs.mkdtempSync(path.join(TMP, 'cond-')), 'tela.py');
  fs.writeFileSync(condutor, NA_TELA);
  const saida = execFileSync(PYTHON, ['-B', condutor, pasta, path.join(TMP, 'pygame.png')], { encoding: 'utf8', timeout: 30000, env: { ...process.env, SDL_VIDEODRIVER: 'dummy', SDL_AUDIODRIVER: 'dummy', PYGAME_HIDE_SUPPORT_PROMPT: '1' } });
  assert.match(saida, /^100(\.0)? 0(\.0)? \[\] cheguei /);
});

/* ---------- editor de desenho ---------- */
const VERDE_HEX = 'Cor #058E65';
const CORAL_HEX = 'Cor #E36359';
const usar = (p, rotulo) => p.locator(`dialog button[aria-label="${rotulo}"]`).click();
const pronto = async (p) => {
  await p.locator('dialog footer button', { hasText: 'Pronto' }).click();
  await p.locator('dialog').waitFor({ state: 'detached' });
};
// ponto do desenho em unidades do palco a partir do centro (y para baixo)
async function noPapel(p, x, y) {
  const c = p.locator('dialog .papel canvas').last();
  const r = await c.boundingBox();
  const largura = await c.evaluate((e) => e.width / 2);
  const k = r.width / largura;
  return [r.x + r.width / 2 + x * k, r.y + r.height / 2 + y * k];
}
async function arrastar(p, de, ate) {
  await p.mouse.move(...(await noPapel(p, ...de)));
  await p.mouse.down();
  await p.mouse.move(...(await noPapel(p, ...ate)), { steps: 6 });
  await p.mouse.up();
}
const clicarPapel = async (p, x, y) => p.mouse.click(...(await noPapel(p, x, y)));
// cor de um ponto da imagem salva, em unidades da fantasia a partir do centro dela
const corDaFantasia = (p, f, x, y) => p.evaluate(async ({ f, x, y }) => {
  const img = new Image();
  img.src = f.dados;
  await img.decode();
  const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const k = img.width / f.w;
  return [...ctx.getImageData(Math.floor((f.cx + x) * k), Math.floor((f.cy + y) * k), 1, 1).data];
}, { f, x, y });
// o projeto de demo() como está gravado no navegador
const gravado = async (p) => (await guardados(p)).find((g) => g.projeto?.nome === 'Teste')?.projeto;
async function salvoCom(p, condicao) {
  for (let i = 0; i < 40; i++) {
    const projeto = await gravado(p);
    if (projeto && condicao(projeto)) return projeto;
    await pausa(150);
  }
  throw new Error('o projeto não foi gravado como esperado: ' + JSON.stringify(await gravado(p), (k, v) => (k === 'dados' ? v.slice(0, 30) : k === 'blocos' ? undefined : v)).slice(0, 900));
}
const perto = (a, b, folga = 2) => assert.ok(Math.abs(a - b) <= folga, `${a} devia ser perto de ${b}`);

caso('desenhar uma fantasia nova com retângulo e ela aparecer no palco', async (p) => {
  await abrirApp(p);
  await importar(p, demo());
  await p.getByRole('tab', { name: 'Fantasias' }).click();
  await botao(p, 'Desenhar').click();
  await usar(p, 'Retângulo');
  await usar(p, CORAL_HEX);
  await arrastar(p, [-60, -40], [40, 30]);
  await p.screenshot({ path: path.join(TMP, 'pintor.png') });
  await pronto(p);
  const projeto = await salvoCom(p, (x) => x.atores[0].fantasias.length === 3);
  const f = projeto.atores[0].fantasias[2];
  assert.match(f.dados, /^data:image\/png;base64,/);
  assert.equal(projeto.atores[0].fantasia, 2);
  perto(f.w, 100); perto(f.h, 70); perto(f.cx, 60); perto(f.cy, 40);
  assert.deepEqual(await corDaFantasia(p, f, -10, -5), [227, 99, 89, 255]);
  await esperarPalco(p, () => Myvrel.ator('Robô').numeroFantasia === 3);
});

caso('editar uma fantasia: balde pinta só a área, desfazer volta e sem mudança nada é regravado', async (p) => {
  await abrirApp(p);
  const projeto = demo();
  const original = projeto.atores[0].fantasias[0].dados;
  await importar(p, projeto);
  await p.getByRole('tab', { name: 'Fantasias' }).click();
  const editar = () => p.locator('.midias button[aria-label="Editar"]').first().click();
  await editar();
  await pronto(p);
  await editar();
  await usar(p, 'Pincel');
  await arrastar(p, [-100, -100], [-60, -100]);
  await usar(p, 'Desfazer');
  await pronto(p);
  await pausa(500);
  assert.equal((await gravado(p)).atores[0].fantasias[0].dados, original, 'regravou sem mudança');
  await editar();
  await usar(p, 'Balde de tinta');
  await usar(p, VERDE_HEX);
  await clicarPapel(p, 0, 33); // corpo cinza do robô, abaixo da luz
  await pronto(p);
  const depois = await salvoCom(p, (x) => x.atores[0].fantasias[0].dados !== original);
  const f = depois.atores[0].fantasias[0];
  assert.deepEqual(await corDaFantasia(p, f, 0, 33), [5, 142, 101, 255]);
  assert.equal((await corDaFantasia(p, f, -38, -45))[3], 0, 'pintou o fundo');
  perto(f.cx, 40 - 4, 4); // o centro continua no mesmo lugar do desenho
});

caso('desenho vazio não vira fantasia; selecionar move, virar espelha e texto escreve', async (p) => {
  await abrirApp(p);
  await importar(p, demo());
  await p.getByRole('tab', { name: 'Fantasias' }).click();
  await botao(p, 'Desenhar').click();
  await pronto(p);
  await pausa(400);
  assert.equal((await gravado(p)).atores[0].fantasias.length, 2);

  await botao(p, 'Desenhar').click();
  await usar(p, 'Retângulo');
  await arrastar(p, [-90, -20], [-50, 20]);
  await usar(p, 'Selecionar e mover');
  await arrastar(p, [-110, -40], [-30, 40]); // marca
  await arrastar(p, [-70, 0], [-70, 50]); // move 50 para baixo
  await usar(p, 'Virar para o lado'); // vira só a seleção, no lugar
  await usar(p, 'Selecionar e mover');
  await usar(p, 'Virar para o lado'); // agora a tela toda: passa para a direita
  await pronto(p);
  let projeto = await salvoCom(p, (x) => x.atores[0].fantasias.length === 3);
  let f = projeto.atores[0].fantasias[2];
  perto(f.w, 40); perto(f.h, 40); perto(f.cx, -50); perto(f.cy, -30);

  await botao(p, 'Desenhar').click();
  await usar(p, 'Texto');
  await clicarPapel(p, -30, 0);
  await p.keyboard.type('Oi!');
  await p.keyboard.press('Enter');
  assert.equal(await p.locator('dialog').count(), 1, 'Enter fechou o editor');
  await p.keyboard.press('Escape'); // fechar também guarda
  await p.locator('dialog').waitFor({ state: 'detached' });
  projeto = await salvoCom(p, (x) => x.atores[0].fantasias.length === 4);
  f = projeto.atores[0].fantasias[3];
  assert.ok(f.w > 10 && f.w < 80 && f.h > 5 && f.h < 30, JSON.stringify([f.w, f.h]));
});

caso('desenhar um cenário ocupa o palco inteiro', async (p) => {
  await abrirApp(p);
  await importar(p, demo());
  await p.locator('.cartao.palco').click();
  await p.getByRole('tab', { name: 'Cenários' }).click();
  await botao(p, 'Desenhar').click();
  await usar(p, 'Balde de tinta');
  await usar(p, CORAL_HEX);
  await clicarPapel(p, 0, 0);
  await pronto(p);
  const projeto = await salvoCom(p, (x) => x.palco.fantasias.length === 2);
  const f = projeto.palco.fantasias[1];
  assert.deepEqual([f.w, f.h, f.cx, f.cy], [480, 360, 240, 180]);
  assert.deepEqual(await corDaFantasia(p, f, -239, -179), [227, 99, 89, 255]);
});

caso('editor de desenho cabe no tablet em pé e funciona com toque', async (p) => {
  await abrirApp(p);
  await p.getByRole('tab', { name: 'Fantasias' }).click();
  await botao(p, 'Desenhar').click();
  await p.screenshot({ path: path.join(TMP, 'pintor-tablet.png') });
  const vp = p.viewportSize();
  for (const el of await p.locator('dialog button, dialog input, dialog .papel').all()) {
    const r = await el.boundingBox();
    assert.ok(r && r.x >= 0 && r.y >= 0 && r.x + r.width <= vp.width + 1 && r.y + r.height <= vp.height + 1, 'fora da tela: ' + (await el.evaluate((e) => e.outerHTML.slice(0, 80))));
  }
  const c = p.locator('dialog .papel canvas').last();
  const pintados = () => p.locator('dialog .papel canvas').first().evaluate((e) => e.getContext('2d').getImageData(0, 0, e.width, e.height).data.filter((v, i) => i % 4 === 3 && v).length);
  assert.equal(await pintados(), 0);
  const [x, y] = await noPapel(p, 0, 0);
  const cdp = await p.context().newCDPSession(p);
  const tocar = (type, pontos) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pontos });
  await tocar('touchStart', [{ x, y }]);
  for (let i = 1; i <= 5; i++) await tocar('touchMove', [{ x: x + i * 10, y: y + i * 6 }]);
  await tocar('touchEnd', []);
  assert.ok((await pintados()) > 300, 'o toque não desenhou: ' + (await c.evaluate((e) => e.width)));
}, { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true });

/* ---------- editor de som ---------- */
const amostrasDoSom = (dados) => {
  const b = Buffer.from(dados.slice(dados.indexOf(',') + 1), 'base64');
  assert.equal(b.subarray(0, 4).toString('latin1'), 'RIFF');
  return new Int16Array(b.buffer.slice(b.byteOffset + 44, b.byteOffset + b.length));
};
const segundos = async (p) => parseFloat(await p.locator('dialog .duracao').textContent());
const abrirSons = async (p, projeto) => {
  await abrirApp(p);
  await importar(p, projeto);
  await p.getByRole('tab', { name: 'Sons' }).click();
};
const clicar = (p, texto) => p.locator('dialog .som button', { hasText: new RegExp('^' + texto + '$') }).click();

caso('gravar um som pelo microfone e usar no projeto', async (p) => {
  await abrirSons(p, demo());
  await botao(p, 'Gravar som').click();
  await clicar(p, 'Gravar');
  await p.locator('dialog button', { hasText: 'Parar gravação' }).waitFor();
  await pausa(1200);
  await clicar(p, 'Parar gravação');
  await p.waitForFunction(() => parseFloat(document.querySelector('dialog .duracao').textContent) > 0.5);
  await p.screenshot({ path: path.join(TMP, 'som.png') });
  await pronto(p);
  const projeto = await salvoCom(p, (x) => x.atores[0].sons.length === 2);
  const s = projeto.atores[0].sons[1];
  assert.match(s.dados, /^data:audio\/wav;base64,/);
  const a = amostrasDoSom(s.dados);
  assert.ok(a.length > 11000 && a.length < 22050 * 4, 'duração estranha: ' + a.length);
  assert.ok(a.some((v) => Math.abs(v) > 1000), 'gravou silêncio');
}, { mic: true, permissions: ['microphone'] });

caso('fechar o editor gravando encerra o microfone e guarda o que foi gravado', async (p) => {
  await p.addInitScript(() => {
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.faixas = [];
    navigator.mediaDevices.getUserMedia = async (o) => {
      const fluxo = await original(o);
      window.faixas.push(...fluxo.getTracks());
      return fluxo;
    };
  });
  await abrirSons(p, demo());
  await botao(p, 'Gravar som').click();
  await clicar(p, 'Gravar');
  await p.locator('dialog button', { hasText: 'Parar gravação' }).waitFor();
  await pausa(700);
  await pronto(p);
  await salvoCom(p, (x) => x.atores[0].sons.length === 2);
  assert.deepEqual(await p.evaluate(() => window.faixas.map((f) => f.readyState)), ['ended']);
}, { mic: true, permissions: ['microphone'] });

caso('sem microfone: aviso claro e nenhum som novo', async (p) => {
  await p.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('negado', 'NotAllowedError')); });
  await abrirSons(p, demo());
  await botao(p, 'Gravar som').click();
  await clicar(p, 'Gravar');
  await p.locator('dialog h2', { hasText: 'microfone' }).waitFor();
  await p.locator('dialog footer button', { hasText: 'OK' }).click();
  await pronto(p);
  await pausa(400);
  assert.equal((await gravado(p)).atores[0].sons.length, 1);
});

caso('no limite de itens, avisa em vez de criar um projeto que não reabre', async (p) => {
  const projeto = demo();
  const { LIMITES } = m.projeto;
  const [base] = projeto.atores[0].fantasias;
  projeto.atores[0].fantasias = Array.from({ length: LIMITES.fantasias }, (_, i) => ({ ...base, nome: `f${i}` }));
  for (let i = 1; i < LIMITES.atores; i++) projeto.atores.push(m.projeto.novoAtor(`a${i}`, [{ ...base }]));
  await abrirApp(p);
  await importar(p, projeto);
  const recusa = async (acao) => {
    await acao();
    await p.locator('dialog', { hasText: 'Chegou ao limite' }).waitFor({ timeout: 4000 });
    await p.locator('dialog footer button').last().click();
    await p.locator('dialog').waitFor({ state: 'detached' });
  };
  await recusa(() => p.locator('.ator.selecionado button[aria-label="Duplicar"]').click());
  await recusa(() => botao(p, 'Adicionar ator').click());
  await p.getByRole('tab', { name: 'Fantasias' }).click();
  await recusa(() => p.locator('.midias button[aria-label="Duplicar"]').first().click());
  await recusa(() => botao(p, 'Desenhar').click());
  assert.equal(await p.locator('.ator .cartao').count(), LIMITES.atores);
  assert.equal(await p.locator('.midias li').count(), LIMITES.fantasias);
});

caso('editar um som comprido não corta o que passa de um minuto', async (p) => {
  const projeto = demo();
  const { paraWav } = await import('../src/core/wav.js');
  const longo = Float32Array.from({ length: 90 * 22050 }, (_, i) => Math.sin(i / 8) * 0.3);
  projeto.atores[0].sons = [{ nome: 'musica', dados: 'data:audio/wav;base64,' + Buffer.from(paraWav(longo, 22050)).toString('base64') }];
  await abrirSons(p, projeto);
  await p.locator('.midias button[aria-label="Editar"]').click();
  perto(await segundos(p), 90, 0.1);
  await clicar(p, 'Mais alto');
  perto(await segundos(p), 90, 0.1);
  await pronto(p);
  const depois = await salvoCom(p, (x) => x.atores[0].sons[0].dados !== projeto.atores[0].sons[0].dados);
  perto(amostrasDoSom(depois.atores[0].sons[0].dados).length / 22050, 90, 0.1);
});

caso('editar um som: cortar o trecho marcado, efeitos, desfazer e ouvir', async (p) => {
  const projeto = demo();
  const original = projeto.atores[0].sons[0].dados;
  await abrirSons(p, projeto);
  const editar = () => p.locator('.midias button[aria-label="Editar"]').click();
  await editar();
  const inteiro = await segundos(p);
  await clicar(p, 'Mais devagar');
  assert.ok((await segundos(p)) > inteiro * 1.2);
  await usar(p, 'Desfazer');
  await pronto(p);
  await pausa(500);
  assert.equal((await gravado(p)).atores[0].sons[0].dados, original, 'regravou sem mudança');

  await editar();
  const r = await p.locator('dialog .onda').boundingBox();
  await p.mouse.move(r.x + r.width / 2, r.y + 100);
  await p.mouse.down();
  await p.mouse.move(r.x + r.width + 50, r.y + 100, { steps: 5 });
  await p.mouse.up();
  await clicar(p, 'Cortar');
  perto(await segundos(p), inteiro / 2, 0.02);
  for (const efeito of ['Mais alto', 'Mais baixo', 'Mais rápido', 'Inverter', 'Aparecer', 'Sumir', 'Eco']) await clicar(p, efeito);
  await usar(p, 'Ouvir');
  await usar(p, 'Parar');
  await usar(p, 'Desfazer');
  await usar(p, 'Refazer');
  await pronto(p);
  const depois = await salvoCom(p, (x) => x.atores[0].sons[0].dados !== original);
  assert.ok(amostrasDoSom(depois.atores[0].sons[0].dados).length > 100);
  assert.equal(depois.atores[0].sons[0].nome, 'pop');
});

caso('toda a biblioteca aparece e decodifica no navegador', async (p) => {
  await abrirApp(p);
  const { ATORES, CENARIOS, SONS } = m.biblioteca;
  const imagens = [...ATORES.flatMap((a) => a.fantasias().map((f) => [a.nome + ' ' + f.nome, f.dados])), ...CENARIOS.map((c) => c()).map((f) => [f.nome, f.dados])];
  const ruins = await p.evaluate(async ({ imagens, sons }) => {
    const ruins = [];
    for (const [nome, dados] of imagens) {
      const img = new Image();
      img.src = dados;
      await img.decode().catch(() => ruins.push(nome));
    }
    for (const [nome, dados] of sons) {
      const bytes = Uint8Array.from(atob(dados.split(',')[1]), (c) => c.charCodeAt(0));
      await new OfflineAudioContext(1, 1, 22050).decodeAudioData(bytes.buffer).catch(() => ruins.push(nome));
    }
    return ruins;
  }, { imagens, sons: SONS.map((s) => [s.nome, s.criar().dados]) });
  assert.deepEqual(ruins, []);
  await botao(p, 'Adicionar ator').click();
  await p.locator('dialog .cartao').first().waitFor();
  await p.screenshot({ path: path.join(TMP, 'atores.png') });
  await p.locator('dialog .corpo').evaluate((e) => { e.scrollTop = e.scrollHeight; });
  await p.screenshot({ path: path.join(TMP, 'atores2.png') });
  await p.locator('dialog .cartao', { hasText: 'Gato' }).click();
  await esperarPalco(p, () => !!Myvrel.ator('Gato'));
  await p.locator('.cartao.palco').click();
  await p.getByRole('tab', { name: 'Cenários' }).click();
  await botao(p, 'Cenários').click();
  await p.locator('dialog .cartao', { hasText: 'labirinto' }).waitFor();
  await p.screenshot({ path: path.join(TMP, 'cenarios.png') });
  await p.locator('dialog .cartao', { hasText: 'labirinto' }).click();
  await esperarPalco(p, () => Myvrel.palco.nomeFantasia === 'labirinto');
  await pausa(300);
  await p.screenshot({ path: path.join(TMP, 'labirinto.png') });
}, { viewport: { width: 1366, height: 900 } });

caso('o próprio app funciona aberto direto do arquivo (file://)', async (p) => {
  const erros = [];
  p.on('console', (c) => c.type() === 'error' && erros.push(c.text()));
  await abrirApp(p, pathToFileURL(path.join(DIST, 'index.html')).href);
  const um = mover(30);
  await importar(p, demo({ robo: [um] }));
  await clicarBloco(p, um.id);
  await esperarPalco(p, () => Myvrel.ator('Robô').x === 30);
  assert.deepEqual(erros, []);
});

/* ---------- segurança ---------- */
caso('o palco aberto sozinho ignora mensagens', async (p) => {
  await p.goto(m.url + 'player.html');
  await p.evaluate(() => {
    const dados = { palco: { fantasias: [] }, atores: [], variaveis: [] };
    window.postMessage({ tipo: 'carregar', dados, codigo: 'window.invadiu = 1', rodar: true }, '*');
  });
  await pausa(400);
  assert.equal(await p.evaluate(() => window.invadiu), undefined);
  assert.equal(await p.evaluate(() => Myvrel.palco), undefined);
});

caso('o palco é isolado: não lê a página nem os projetos salvos', async (p) => {
  await abrirApp(p);
  const r = await noPalco(p, async () => {
    const tentar = (fn) => { try { fn(); return 'passou'; } catch { return 'bloqueado'; } };
    let rede = 'bloqueado';
    try { await fetch('https://example.com/'); rede = 'passou'; } catch {}
    return { origem: self.origin, pagina: tentar(() => parent.document.title), banco: tentar(() => indexedDB.open('myvrel-logic')), local: tentar(() => localStorage.length), rede };
  });
  assert.deepEqual(r, { origem: 'null', pagina: 'bloqueado', banco: 'bloqueado', local: 'bloqueado', rede: 'bloqueado' });
});

caso('nomes e textos maliciosos não viram código nem HTML', async (p, contexto, novo) => {
  await abrirApp(p);
  const { b, t, pilha } = m.apoio;
  const mau = '"</script><img src=x onerror=alert(1)>';
  const projeto = demo({
    nomeRobo: mau,
    robo: [pilha(b('ev_bandeira'), b('apa_dizer', { inputs: { TEXTO: t('${alert(2)}`);alert(3)//') } }))],
    variaveis: [{ id: 'v1', nome: '<b onmouseover=alert(4)>', tipo: 'var', valor: '<!--', visivel: true }],
  });
  projeto.nome = '<img src=x onerror=alert(5)>';
  let alertas = 0;
  const vigiar = (q) => q.on('dialog', (d) => { alertas++; d.dismiss(); });
  vigiar(p);
  await importar(p, projeto);
  await bandeira(p);
  await esperarPalco(p, () => Myvrel.camadas()[0].fala?.texto.startsWith('${alert'));
  await botao(p, 'Ver e exportar código').click();
  const arquivo = await baixarDe(p, () => p.locator('dialog button', { hasText: 'Baixar HTML' }).click());
  await p.keyboard.press('Escape');
  await botao(p, 'Meus projetos').click();
  await pausa(300);
  const q = await novo();
  vigiar(q);
  await q.goto(pathToFileURL(arquivo).href);
  await q.locator('button[aria-label="Iniciar"]').click();
  await pausa(600);
  assert.equal(alertas, 0);
  assert.equal(await q.locator('img, b').count(), 0);
  assert.equal(await p.locator('img[onerror], b[onmouseover]').count(), 0);
});

/* ---------- som ---------- */
caso('som toca ao clicar num bloco, sem ter clicado no palco', async (p) => {
  await abrirApp(p);
  const { b, menu } = m.apoio;
  const tocar = b('som_tocar', { inputs: { SOM: menu('som', 'pop') } });
  await importar(p, demo({ robo: [tocar] }));
  await clicarBloco(p, tocar.id);
  await esperarPalco(p, () => window.audios?.[0]?.state === 'running');
}, { audio: true });

/* ---------- caneta, música, bloco rápido ---------- */
// cor do palco no ponto (x, y), em coordenadas do Scratch
const corEm = (p, x, y) => noPalco(p, ([px, py]) => {
  const c = document.querySelector('canvas');
  const k = c.width / 480;
  return [...c.getContext('2d').getImageData(Math.round((240 + px) * k), Math.round((180 - py) * k), 1, 1).data].slice(0, 3).join();
}, [x, y]);

caso('a caneta risca o palco, é vista pelo sensor de cor e pode ser apagada', async (p) => {
  await abrirApp(p);
  const { b, n, e, pilha } = m.apoio;
  const riscar = pilha(b('ev_bandeira'),
    b('can_cor', { fields: { COR: '#ff0000' } }), b('can_def_tamanho', { inputs: { T: n(12) } }),
    b('mov_ir_xy', { inputs: { X: n(-150), Y: n(-100) } }), b('can_abaixar'),
    b('mov_ir_xy', { inputs: { X: n(150), Y: n(-100) } }), b('can_levantar'),
    b('mov_ir_xy', { inputs: { X: n(0), Y: n(-100) } }),
    b('ct_se', { inputs: { COND: e(b('se_tocando_cor', { fields: { COR: '#ff0000' } })), DO: e(b('apa_dizer', { inputs: { TEXTO: m.apoio.t('vermelho') } })) } }));
  const apagar = b('can_apagar');
  await importar(p, demo({ robo: [riscar, apagar] }));
  await bandeira(p);
  await esperarPalco(p, () => Myvrel.ator('Robô').fala?.texto === 'vermelho');
  await pausa(200);
  assert.equal(await corEm(p, -120, -100), '255,0,0');
  await clicarBloco(p, apagar.id);
  await pausa(300);
  assert.equal(await corEm(p, -120, -100), '255,255,255');
});

caso('nota, tambor e andamento tocam sem erro e o script continua', async (p) => {
  await abrirApp(p);
  const { b, n, pilha, menu } = m.apoio;
  const tocar = pilha(
    b('mus_def_andamento', { inputs: { BPM: n(240) } }),
    b('mus_instrumento', { inputs: { INSTRUMENTO: menu('instrumento', '6') } }),
    b('mus_nota', { inputs: { NOTA: n(72), BATIDAS: n(1) } }),
    b('mus_tambor', { inputs: { TAMBOR: menu('tambor', '2'), BATIDAS: n(1) } }),
    mover(25));
  await importar(p, demo({ robo: [tocar] }));
  await clicarBloco(p, tocar.id);
  await esperarPalco(p, () => Myvrel.ator('Robô').x === 25);
  await esperarPalco(p, () => window.audios?.[0]?.state === 'running');
}, { audio: true });

caso('marcar "rápido" num bloco próprio é salvo e roda num quadro só', async (p) => {
  await abrirApp(p);
  const { b, n, e, pilha } = m.apoio;
  const definicao = b('procedures_defnoreturn', { fields: { NAME: 'andar' }, inputs: { STACK: e(b('ct_repetir', { inputs: { N: n(60), DO: e(mover(1)) } })) } });
  const chamar = pilha(b('ev_bandeira'), b('procedures_callnoreturn', { extraState: { name: 'andar' } }));
  await importar(p, demo({ robo: [definicao, chamar] }));
  await p.locator(`#blocos g[data-id="${definicao.id}"] .blocklyFieldRect`).last().click();
  await pausa(900);
  assert.match(await codigoNaTela(p), /await eu\.semAtualizar\(async \(\) => \{/);
  const salvo = (await guardados(p)).find((x) => x.nome === 'Teste').projeto;
  assert.equal(salvo.atores[0].blocos.blocks.blocks[0].fields.TURBO, true);
  await bandeira(p);
  await p.waitForFunction(() => document.querySelector('#dados input[aria-label="x"]').value === '60', null, { timeout: 800 });
});

/* ---------- tablet ---------- */
for (const [largura, altura] of [[1024, 768], [768, 1024], [1366, 768], [1280, 600]]) {
  caso(`cabe na tela ${largura}x${altura} e a bandeira fica visível`, async (p) => {
    await abrirApp(p);
    const sobra = await p.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.querySelector('header').scrollWidth - innerWidth]);
    assert.ok(sobra[0] <= 0 && sobra[1] <= 0, 'rolagem horizontal: ' + sobra);
    const quadro = await p.locator('iframe').boundingBox();
    assert.ok(quadro.x >= 0 && quadro.x + quadro.width <= largura + 1 && quadro.y + 40 < altura);
    const tela = await noPalco(p, () => { const r = document.querySelector('canvas').getBoundingClientRect(); return [r.width, r.height, innerWidth, innerHeight]; });
    assert.ok(tela[0] > 200 && tela[1] + 40 <= tela[3] + 1, 'palco cortado: ' + tela);
    // a área de blocos aparece inteira, sem rolar a página, e é grande o bastante para usar
    const [area, rola] = await p.evaluate(() => { const r = document.querySelector('.oficina').getBoundingClientRect(); const main = document.querySelector('main'); return [[r.width, r.height, r.bottom], main.scrollHeight - main.clientHeight]; });
    assert.ok(area[0] >= 400 && area[1] >= 420 && area[2] <= altura + 1 && rola <= 0, 'área de blocos: ' + area + ' rolagem ' + rola);
    await p.screenshot({ path: path.join(TMP, `tela-${largura}x${altura}.png`) });
  }, { viewport: { width: largura, height: altura } });
}

caso('arrastar bloco e tocar na bandeira com o dedo', async (p, contexto) => {
  await abrirApp(p);
  const cdp = await contexto.newCDPSession(p);
  const toque = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await p.locator('.blocklyToolboxCategory', { hasText: 'Movimento' }).tap();
  const origem = p.locator('.blocklyFlyout g.blocklyDraggable > path.blocklyPath').first();
  await origem.waitFor();
  const r = await origem.boundingBox();
  const de = [r.x + 10, r.y + r.height / 2];
  await toque('touchStart', ...de);
  for (let i = 1; i <= 15; i++) await toque('touchMove', de[0] + i * 25, de[1] + i * 6);
  await toque('touchEnd');
  await pausa(400);
  const novo = p.locator('#blocos svg.blocklySvg g.blocklyDraggable > path.blocklyPath').first();
  const n = await novo.boundingBox();
  await p.touchscreen.tap(n.x + 8, n.y + n.height / 2);
  await esperarPalco(p, () => Myvrel.ator('Robô').x === 10);
}, { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true });

/* ---------- execução ---------- */
(async () => {
  m = {
    projeto: await import('../src/core/project.js'),
    biblioteca: await import('../src/core/biblioteca.js'),
    apoio: await import('./apoio.js'),
  };
  const { servidor } = await import('../serve.mjs');
  const s = servidor(DIST);
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  m.url = `http://127.0.0.1:${s.address().port}/`;
  const navegadores = {
    normal: await chromium.launch(),
    // política de som igual à de um navegador de verdade
    audio: await chromium.launch({ ignoreDefaultArgs: ['--autoplay-policy=no-user-gesture-required'], args: ['--autoplay-policy=document-user-activation-required'] }),
    // microfone de mentira (um bipe), sem perguntar nada
    mic: await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }),
  };
  const filtro = process.argv[2];
  let falhas = 0;
  let total = 0;
  for (const c of casos) {
    if (filtro && !c.nome.includes(filtro)) continue;
    total++;
    const { audio, mic, ...opcoes } = c.opcoes || {};
    const contextos = [];
    const erros = [];
    const novo = async () => {
      const ctx = await navegadores[audio ? 'audio' : mic ? 'mic' : 'normal'].newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true, ...opcoes });
      if (audio) {
        await ctx.addInitScript(() => {
          const Original = window.AudioContext;
          window.audios = [];
          window.AudioContext = class extends Original { constructor() { super(); window.audios.push(this); } };
        });
      }
      contextos.push(ctx);
      const pagina = await ctx.newPage();
      pagina.setDefaultTimeout(6000);
      return pagina;
    };
    try {
      const p = await novo();
      p.on('pageerror', (e) => erros.push(e.message));
      await c.fn(p, contextos[0], novo);
      assert.deepEqual(erros, [], 'erros na página');
      console.log('ok   ' + c.nome);
    } catch (e) {
      falhas++;
      console.log('FALHOU ' + c.nome + '\n     ' + String(e.message).split('\n').slice(0, 6).join('\n     ') + (erros.length ? '\n     erros: ' + erros.join(' | ') : ''));
    }
    for (const ctx of contextos) await ctx.close();
  }
  for (const b of Object.values(navegadores)) await b.close();
  s.close();
  console.log(`\n${total - falhas}/${total} passaram${falhas ? '' : ''}  (capturas em ${TMP})`);
  process.exit(falhas ? 1 : 0);
})();
