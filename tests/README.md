# Testes do Arc23

Testes de ponta a ponta, em um navegador de verdade. O Arc23 não conhece esta pasta e funciona igual sem ela. A dependência, o Playwright, fica só aqui.

**Regra:** nenhuma mudança entra sem a bateria passar, e todo defeito corrigido ganha um teste que falhava antes.

## Rodar

Deixe esta pasta ao lado da `arc23`:

```
npm install
npm run preparar     # baixa o navegador, só na primeira vez
npm test
```

- Um grupo só: `npm test -- arrastar`
- Vendo o navegador: `npm test -- setas --headed`
- Outra pasta da ferramenta: `ARC23=../outra npm test`

## O que é testado

| Arquivo | O que confere |
| --- | --- |
| `editar` | Criar, editar, excluir, desfazer, colar modelos certos e com erro |
| `setas` | Ligar, inverter, trocar a ponta, ligar a caixa apagada ao componente |
| `arrastar` | Mudar de lugar, moldura que cresce, e 96 arrastes sorteados: a caixa para onde o contorno mostrou |
| `dono` | Tirar e pôr caixas em sistemas, com a ordem das outras mantida |
| `pagina` | Níveis, estilos, zoom, abrir, baixar, guardar, celular e o idioma da tela |
| `excalidraw` | O conteúdo copiado. Colar no site continua sendo conferido à mão |
| `gas` | A cópia para o Apps Script, em um quadro com as mesmas travas. Não substitui conferir no Google |
| `imagens` | Os modelos nos dois estilos e nas duas direções, as imagens de referência e a linha de comando |

Os testes usam a tela, o texto do modelo e as imagens geradas, e não as funções internas da ferramenta.

## Quando o desenho muda de propósito

O teste das imagens de referência vai falhar. Rode `npm run referencia` e revise a diferença dos SVGs no commit. As imagens de referência não trazem a fonte do esboço.

## Limites

`limites.json` guarda quanto defeito é aceito hoje em modelos sorteados, como setas que se cruzam. Os números só podem diminuir: se uma mudança melhorar, abaixe o limite no mesmo commit.

## Um teste novo

- Um modelo novo em `modelos/` já entra em todos os testes de imagem.
- Para um roteiro de tela, veja os exemplos em `tests/` e as ações prontas em `apoio.js`.

## Pipelines

Em `ci/` há um arquivo para o GitHub e outro para o GitLab, separados dos que geram as imagens. Ainda não foram testados em um repositório de verdade.
