# Myvrel Logic

Programação com blocos, em português, no navegador. Sem servidor, sem conta e sem compartilhamento: os projetos ficam no próprio navegador ou em um arquivo `.myvrellogic`.

## O que já faz

- Palco, atores, fantasias, cenários e sons (da biblioteca original ou enviados do aparelho)
- Editor de desenho (pincel, borracha, balde, formas, texto, seleção, espelhar, desfazer)
- Editor de som com gravação pelo microfone (cortar, volume, velocidade, inverter, eco e outros)
- Blocos de movimento, aparência, som, música, eventos, controle, sensores, operadores, caneta, variáveis, listas, blocos próprios (com "rodar sem atualizar a tela") e clones
- Salvamento automático no navegador e arquivo `.myvrellogic` com o projeto inteiro
- Ver o código em JavaScript ou Python e exportar como HTML (um arquivo só), JavaScript (`.zip`) ou Python (`.zip`, roda com `pygame-ce`)
- Computador e tablet

## Rodar

Precisa do Node.js (testado com a versão 22).

```bash
npm ci
```

```bash
npm start
```

Abra `http://localhost:8080`. O `npm run build` gera a pasta `dist/`, que funciona em qualquer hospedagem estática e também abrindo o `index.html` direto do disco.

## Testar

```bash
npm test
```

Os testes da exportação para Python precisam do `python3`; os da janela também precisam do `pygame-ce` e são pulados sem ele. A variável `MYVREL_PYTHON` aponta outro Python (um venv, por exemplo).

Os testes no navegador usam o Playwright, que não faz parte das dependências:

```bash
npm i --no-save playwright && npx playwright install chromium
```

```bash
npm run e2e
```

## Organização

| Pasta | Conteúdo |
| --- | --- |
| `src/core` | tabela de blocos, gerador de código, formato do projeto, exportação |
| `src/runtime` | motor e palco (vão junto em cada projeto exportado) |
| `src/app` | editor |
| `src/python` | motor em Python, que vai no `.zip` exportado |
| `test` | testes |
| `docs` | decisões do projeto |

## Licença

[AGPL-3.0-only](LICENSE), com uma [exceção para projetos exportados](EXCECAO-EXPORTACAO.md): o que você cria e exporta pode ser distribuído sob a licença que quiser. Contribuições são aceitas sob a mesma licença e a mesma exceção.

Usa o [Blockly](https://github.com/google/blockly) (Apache-2.0).
