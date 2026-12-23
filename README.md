# Myvrel Logic

Programação com blocos, em português, no navegador. Sem servidor, sem conta e sem compartilhamento: os projetos ficam no próprio navegador ou em um arquivo `.myvrellogic`.

## O que já faz

- Palco, atores, fantasias, cenários e sons (da biblioteca ou enviados do aparelho)
- Blocos de movimento, aparência, som, eventos, controle, sensores, operadores, variáveis, listas, blocos próprios e clones
- Salvamento automático no navegador e arquivo `.myvrellogic` com o projeto inteiro
- Ver o código em JavaScript e exportar como HTML (um arquivo só) ou JavaScript (`.zip`)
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
| `test` | testes |
| `docs` | decisões do projeto |

## Licença

[AGPL-3.0-only](LICENSE). Usa o [Blockly](https://github.com/google/blockly) (Apache-2.0).
