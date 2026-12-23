# Decisões

## Produto

- Público: quem quer programar sem saber programar; foco em adolescentes.
- Web, sem servidor. Nada de publicar ou compartilhar projetos dentro do app.
- Computador e tablet (celular não é alvo).
- Português primeiro; textos isolados em `src/app/i18n` para outros idiomas.
- Exportar serve para aprender e para rodar fora: código legível, separado do motor.

## Etapas

1. Palco, atores, blocos, clones, arquivo `.myvrellogic`, exportar JavaScript e HTML.
2. Exportar Python.
3. Editor de desenho e de som (com gravação), caneta, música, biblioteca maior e "rodar sem atualizar a tela".

Fora do escopo: blocos de hardware (micro:bit, LEGO) e o que depende de servidor (tradução, variáveis na nuvem).

Do Scratch, também não há: volume do microfone, os efeitos olho de peixe, redemoinho, pixelar e mosaico (pedem WebGL) e o bloco de nome de usuário.

## Técnica

- Blockly para o editor; motor e palco próprios, sem dependências.
- Uma tabela (`src/core/blocks.js`) define cada bloco: aparência e código gerado.
- O código gerado usa `async`/`await`; o motor é cooperativo, a 30 quadros por segundo.
- O palco roda em um `iframe` isolado (`sandbox="allow-scripts"`, origem opaca), sem acesso à página, aos projetos salvos nem à rede.
- Arquivos `.myvrellogic` são validados campo a campo antes de abrir.
