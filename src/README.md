# Arc23

Diagramas de arquitetura em níveis, a partir de um arquivo de texto. Você desenha no navegador ou escreve o modelo, e a pipeline gera as imagens da documentação.

![Contêineres de uma loja no estilo C4](example/c4/store.svg)

- **Texto e diagrama juntos.** Arraste uma caixa e o texto muda. Mude o texto e o diagrama acompanha.
- **Níveis, como no [C4 model](https://c4model.com).** Contexto, contêineres e componentes saem do mesmo modelo.
- **Dois estilos.** C4 colorido ou esboço, sem mudar o modelo.
- **Feito para o Git.** O modelo é um arquivo `.arc`, fácil de revisar em um pull request.
- **Sem dependências.** Só o Node 18 ou mais novo para gerar as imagens. O editor é uma página.

## Começar

1. Abra `editor.html` no navegador. Ele já vem com um exemplo.
2. Em **Menu > Start a new one**, comece o seu.
3. **Ctrl+S** baixa o modelo como `architecture.arc`.
4. Gere as imagens:

```
node cli.js architecture.arc diagramas --style c4
```

Sai um SVG por nível: `overview.svg` e mais um para cada caixa que tem algo dentro.

## O modelo

```
title "Loja"

customer = person "Cliente" "Compra pelo site"

store = system "Loja" "Vende pela internet" {
  api = cloudrun "API" "Recebe os pedidos" "Java"
  db = cloudsql "Banco" "Pedidos e clientes"
  events = pubsub "Eventos"

  api -> db "Lê e grava pedidos no" "JDBC, porta 5432"
  api --> events "Publica as mudanças em" "gRPC, porta 443"
}

customer -> store.api "Faz pedidos usando a" "JSON/HTTPS"
```

- **Caixa:** `nome = tipo "Título" "Descrição" "Tecnologia"`. O que vai entre chaves fica dentro dela.
- **Seta:** `origem -> destino "Frase" "Protocolo"`. Use `-->` para mensagem assíncrona.

Escreva a frase para ser lida com as duas caixas: "API **lê e grava pedidos no** Banco". A linguagem completa e a lista de tipos estão na [especificação](SPEC.md).

## O editor

| Para | Faça |
| --- | --- |
| Abrir um arquivo | **Menu > Open a file**, ou `Ctrl+O` |
| Criar uma caixa | Clique em um tipo na barra. **More types** tem busca e os serviços da GCP |
| Ligar duas caixas | **Connect**, depois clique na origem e no destino |
| Editar | Clique na caixa ou na seta e use o painel |
| Entrar em um nível | Dois cliques na caixa, ou **Open** |
| Mudar uma caixa de lugar | Arraste. Na borda da moldura, abre uma linha ou coluna nova |
| Tirar uma caixa do sistema | Arraste para bem fora da moldura |
| Trocar a ponta de uma seta | Clique na seta e arraste um dos círculos |
| Recomeçar a arrumação | **Auto-arrange** |
| Levar para o Excalidraw | **Menu > Copy to Excalidraw** e cole lá |

Atalhos: `V` seleciona, `L` liga, `Delete` exclui, `Ctrl+Z` desfaz, `Esc` cancela ou volta um nível.

O texto fica guardado só no seu navegador. Baixe o modelo para não perder.

## As imagens no seu repositório

1. Copie esta pasta para a raiz do repositório, com o nome `arc23`.
2. Ponha o modelo em `docs/architecture.arc`.
3. Ligue a pipeline do GitHub ou do GitLab, conforme abaixo.
4. Use as imagens na documentação: `![Loja](docs/diagramas/store.svg)`.

Em pull request ou merge request, a pipeline confere o modelo e deixa as imagens para baixar. No branch principal, ela regera e grava em `docs/diagramas` o que mudou.

**GitHub:** copie `arc23/ci/github-actions.yml` para `.github/workflows/diagramas.yml`. Se o branch principal for protegido, a gravação é recusada. Nesse caso, use a alternativa abaixo.

**GitLab:** inclua no `.gitlab-ci.yml` da raiz:

```
include:
  - local: arc23/ci/gitlab-ci.yml
```

Se o seu arquivo define `stages`, ele precisa ter o estágio `test`. Para gravar as imagens, crie um token de acesso do projeto com escopo `write_repository` e papel que possa enviar ao branch principal. Guarde em **Settings > CI/CD > Variables** como `DIAGRAMAS_TOKEN`, mascarado e protegido. Sem ele, só a gravação não roda.

**Sem dar permissão de gravação:** gere as imagens antes do commit e deixe a pipeline só conferir:

```
node arc23/cli.js docs/architecture.arc docs/diagramas --style c4 --check
```

As duas pipelines ainda não foram testadas em um repositório de verdade.

## O editor no Google Apps Script

A pasta `gas/` é uma cópia do editor para publicar em um link do Google:

1. Em [script.google.com](https://script.google.com), crie um projeto.
2. Copie `Code.js` para o arquivo `Code.gs` e crie um arquivo HTML chamado `index` com o conteúdo de `index.html`.
3. Em **Configurações do projeto**, mostre o `appsscript.json` e copie o da pasta. Com o `clasp`, os três arquivos vão de uma vez.
4. Implante como app da Web. A configuração deixa abrir só quem é do mesmo domínio.

Não edite essa pasta. Depois de mudar o editor ou as cores, rode `node gas.js`. A cópia ainda não foi testada dentro do Google.

## Cores do time

Mude em `colors.js`. O editor, as imagens e a cópia para o Excalidraw usam o mesmo arquivo. Ao trocar esta pasta por uma versão nova, guarde o seu.

## Documentação

- [SPEC.md](SPEC.md): o que o produto faz, em detalhe
- [ADRs.md](ADRs.md): as decisões e os motivos
- [ROADMAP.md](ROADMAP.md): o que vem pela frente
- [CHANGELOG.md](CHANGELOG.md): o que mudou em cada versão

## Desenvolver

```
node --test teste.js
```

Esse teste não instala nada. Os testes de navegador ficam em outra pasta, `arc23-tests`, com as instruções lá. Rode os dois antes de aceitar uma mudança.

| Arquivo | O que é |
| --- | --- |
| `desenho.js` | Lê o modelo, posiciona e desenha. O editor e a linha de comando usam este mesmo arquivo |
| `editor.html` | O editor |
| `cli.js` | A linha de comando |
| `colors.js` | As cores do time |
| `gas.js` | Gera a pasta `gas/` |
| `ci/` | Pipelines para GitHub e GitLab |
| `example/` | Modelos de exemplo e as imagens geradas |

## Licença

[MIT](LICENSE). A fonte do estilo esboço, Comic Relief, tem licença própria, em `fonte-OFL.txt`.
