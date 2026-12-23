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
- Licença AGPL-3.0 com exceção para projetos exportados (`EXCECAO-EXPORTACAO.md`), para o que a pessoa cria não ficar preso à AGPL. O texto não passou por revisão de advogado. Arquivo novo que vá junto na exportação entra na lista da exceção (um teste cobra).
- O código gerado usa `async`/`await`; o motor é cooperativo, a 30 quadros por segundo.
- O palco roda em um `iframe` isolado (`sandbox="allow-scripts"`, origem opaca), sem acesso à página, aos projetos salvos nem à rede.
- Arquivos `.myvrellogic` são validados campo a campo antes de abrir.
- O editor de desenho é só de pixels (não é vetorial): editar um desenho da biblioteca o transforma em PNG.
- Os editores não têm "salvar": o que está na tela ao fechar é o que fica. Há desfazer e refazer.
- Como no Scratch, uma lista vai até 200 mil itens. Um texto montado com "junte" vai até 100 mil letras.
- Um projeto vai até 300 atores, 200 fantasias e 200 sons por ator, 1000 variáveis, 500 mensagens e um arquivo de 100 MB. O editor avisa antes de passar disso, para nada ser salvo sem poder reabrir.
- Sons editados ou gravados viram WAV mono de 16 bits a 22050 Hz. A gravação para em um minuto; um som enviado que já era maior continua inteiro ao ser editado.

## Python

- `src/core/python.js` gera `projeto.py`; `src/python/myvrel.py` é o motor, reescrito em Python com as mesmas contas do JavaScript.
- `test/python.test.js` roda os mesmos blocos nos dois motores, com o mesmo relógio e os mesmos sorteios, e compara o resultado. Ao mudar um motor, mude o outro.
- Usa o `pygame-ce` porque o `pygame` original não tinha pacote pronto para o Python 3.14 quando foi escolhido (dezembro de 2026). Testado em Python 3.9, 3.13 e 3.14 no Linux.
- Repetição de cauda em bloco próprio vira `while`, porque o Python limita a recursão.
