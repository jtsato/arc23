# Especificação

O que o produto faz hoje. Os motivos estão em [ADRs.md](ADRs.md).

## Linguagem

Um elemento por linha, em um arquivo `.arc`.

| Linha | Exemplo |
| --- | --- |
| Título do diagrama | `title "Loja"` |
| Caixa | `api = cloudrun "API" "Recebe os pedidos" "Java"` |
| Caixa com algo dentro | `store = system "Loja" {` até `}` |
| Chamada direta | `api -> db "Lê e grava no" "JDBC"` |
| Mensagem assíncrona | `api --> events "Publica em"` |
| Sentido do nível | `direction horizontal` ou `direction vertical` |
| Dica de posição | `db below api` |
| Comentário | `// texto` |

- Nomes não levam acento nem espaço. Textos vão entre aspas.
- Descrição, tecnologia, frase e protocolo são opcionais.
- Para apontar para dentro de outra caixa, use o caminho: `store.api`.
- Um erro mostra o número da linha. O editor mantém o último desenho válido.
- As palavras em português, como `pessoa` e `abaixo-de`, também são aceitas. **Menu > Convert keywords to English** converte, sem mexer em títulos nem nomes.

### Tipos

**Genéricos:** `person`, `system`, `external`, `web`, `mobile`, `gateway`, `service`, `function`, `worker`, `auth`, `database`, `cache`, `files`, `queue`, `streaming`, `ai`.

**Para dentro de um serviço:** `component`, `api`, `rules`, `repository`, `publisher`, `integration`.

**GCP:** `loadbalancer`, `cdn`, `armor`, `apigee`, `identity`, `cloudrun`, `functions`, `gke`, `vm`, `dataflow`, `cloudsql`, `alloydb`, `spanner`, `firestore`, `bigtable`, `memorystore`, `storage`, `bigquery`, `pubsub`, `eventarc`, `tasks`, `scheduler`, `workflows`, `secrets`, `monitoring`, `build`, `registry`, `agentplatform`.

Um tipo da GCP já põe o nome do produto na tecnologia. O que você escreve no campo é somado a ele.

## Níveis

- A **Overview** mostra o que está no topo do modelo.
- Cada caixa com algo dentro tem o seu nível, com uma moldura em volta. Fora da moldura ficam as caixas que se ligam a algo de dentro.
- Uma seta para dentro de uma caixa aparece também nos níveis de cima, ligada à caixa que a contém. Setas entre as mesmas duas caixas, no mesmo sentido e do mesmo tipo, viram uma só.
- Uma caixa solta no topo, que não é pessoa, sistema nem externo, mostra também com quem ela conversa.
- Uma caixa ligada ao sistema inteiro, e a nada de dentro, aparece apagada no editor quando você abre o sistema. Ela não sai nas imagens.

## Posição

As caixas se arrumam sozinhas, em horizontal ou vertical, o que couber melhor. Dicas mudam o lugar de uma caixa em relação a outra:

| Dica | Efeito |
| --- | --- |
| `db below api` | Abaixo de `api`, alinhada com ela. Também `above`, `right-of` e `left-of` |
| `db below api, cache` | Alinhada com `api` e abaixo das duas |
| `db below cache own-column` | Abaixo de `cache`, sem sair da própria coluna. Para os lados, `own-row` |

- A dica vale para o nível em que está escrita. As outras caixas abrem espaço.
- As setas saem do lado que fica de frente para a outra caixa e desviam das que estão no caminho.
- Uma dica não tira uma caixa da moldura nem põe dentro dela.
- Dicas que se contradizem dão erro, com o número das linhas.

## Estilos

**C4:** fundo branco, setas retas, uma forma por tipo e uma cor por dono. O rótulo depende de onde a caixa está:

| Onde | Rótulo |
| --- | --- |
| Topo do modelo | `[Software System]` |
| Dentro de um sistema | `[Container: tecnologia]` |
| Dentro de um contêiner | `[Component: tecnologia]` |
| Pessoa, em qualquer lugar | `[Person]` |

**Esboço:** fundo escuro, letra à mão, setas curvas, um ícone por tipo e uma cor por papel. A caixa mostra até duas linhas abaixo do título. Se a descrição ocupar as duas, a tecnologia não aparece.

Os rótulos, títulos e legendas criados pela ferramenta são em inglês nos dois estilos. Os textos do modelo ficam como você escreveu.

## Editor

Tudo o que se faz no diagrama vira texto, e tudo pode ser desfeito.

- **Criar:** pela barra. Pessoas e sistemas externos vão sempre para a Overview.
- **Ligar:** com **Connect**, clicando nas duas caixas ou arrastando de uma para a outra.
- **Mudar de lugar:** arrastando. Um contorno mostra onde a caixa vai ficar, e o editor escreve a dica. As outras caixas mantêm a ordem. Quando uma dica só não basta para isso, ele escreve outras, no menor número possível. O espaço de onde a caixa saiu pode se fechar. O painel faz o mesmo em **Position**.
- **Linha ou coluna nova:** arrastando até a borda da moldura, que cresce nos quatro lados.
- **Mudar de dono:** arrastando para bem fora da moldura, ou de fora para dentro. A moldura fica laranja antes de soltar. O que a caixa tem dentro e as ligações vão junto, e as que ficam mantêm a ordem. Pessoas não entram em sistemas.
- **Ligar ao componente certo:** arrastando a caixa apagada até a de dentro que a usa, ou em **Connected to** no painel.
- **Trocar a ponta de uma seta:** arrastando um dos círculos, ou em **From** e **To** no painel. Dentro de um sistema, uma das pontas precisa ser de dentro.
- **Auto-arrange:** apaga as dicas do nível aberto.
- **Código:** **Hide code** deixa só o diagrama.
- **Guardar:** o texto e o estilo ficam no navegador. **Ctrl+S** baixa o modelo, com o nome do arquivo aberto.
- **Abrir:** um arquivo `.arc` do computador, com **Ctrl+O**. Se o modelo atual tiver mudanças não baixadas, o editor pergunta antes. Desfazer traz o anterior.

## Excalidraw

**Copy to Excalidraw** copia o nível aberto, com formas editáveis e setas presas às caixas. O texto que fica ao lado de uma seta vai solto e não acompanha se você mover as caixas.

## Google Apps Script

`node gas.js` gera em `gas/` uma cópia do editor em um arquivo só, com as cores do time. `node gas.js --check` falha se a cópia estiver desatualizada.

## Linha de comando

```
node cli.js <modelo> <pasta> [--style sketch|c4] [--direction auto|horizontal|vertical] [--check]
```

| Opção | O que faz |
| --- | --- |
| `--style` | Escolhe o visual. O padrão é `sketch`. Para ter os dois, gere em pastas diferentes |
| `--direction` | Fixa o sentido. O `direction` escrito no modelo vale mais |
| `--check` | Não grava nada. Falha se as imagens estiverem desatualizadas |

- Sai um SVG por nível: `overview.svg`, `store.svg`, `store-orders.svg`. Cada um traz título ou nome do nível, legenda e, no esboço, a fonte embutida.
- As imagens são paradas, sem links entre elas.
- Um erro no modelo ou nas cores termina com código 1, o que para a pipeline.
- Imagens de níveis que não existem mais são apagadas, mas só as que a ferramenta criou.

## Cores

`colors.js` aceita `blue`, `pink`, `green`, `orange`, `red`, `purple`, `cyan`, `yellow`, `gray` ou um código como `#0a7d5c`. Um código difícil de ler no fundo tem o tom ajustado.

- `sketch`: a cor de cada papel, que são `entry`, `compute`, `data`, `messaging`, `component`, `external` e `support`.
- `c4`: a cor das pessoas, do primeiro sistema detalhado e uma lista para os outros, em ordem.
- `roles`: muda o papel de um tipo no esboço.

## Limites conhecidos

- Ao soltar uma caixa em um lugar ocupado, as vizinhas são empurradas, e às vezes duas delas trocam de ordem.
- Em diagramas muito cheios, o texto de uma seta pode cobrir outro. Níveis com dezenas de caixas ainda não foram testados.
