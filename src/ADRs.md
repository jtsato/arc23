# Decisões de arquitetura

Uma decisão por item: o contexto, o que ficou decidido e o que isso traz. Quando uma decisão mudar, escreva outra e marque a antiga como substituída.

## 1. O texto é a fonte do diagrama

**Contexto:** ferramentas visuais são fáceis de usar, mas difíceis de revisar no Git. Ferramentas de texto são o contrário.
**Decisão:** o modelo é um arquivo de texto. Tudo o que se faz no diagrama é escrito nele.
**Consequência:** o mesmo arquivo gera o editor, as imagens e a cópia para o Excalidraw. O que não cabe no texto não existe no diagrama.

## 2. Sem dependências

**Contexto:** ferramentas parecidas trazem muitas bibliotecas, e as falhas de segurança delas viram trabalho para quem usa.
**Decisão:** a ferramenta usa só o navegador e o Node, sem instalar nada.
**Consequência:** o posicionamento e o desenho são código próprio, que precisa ser mantido e testado aqui.

## 3. Um só código de desenho

**Contexto:** se o editor e a pipeline desenhassem cada um do seu jeito, a imagem publicada poderia ser diferente da que a pessoa viu.
**Decisão:** o editor e a linha de comando usam o mesmo `desenho.js`.
**Consequência:** toda mudança no desenho muda também as imagens já geradas.

## 4. Posição por relação, e não por coordenadas

**Contexto:** a arrumação automática nem sempre agrada, e coordenadas no texto são ilegíveis e quebram quando o diagrama cresce.
**Decisão:** a posição é escrita como relação, por exemplo `db below api`. Arrastar escreve essa relação.
**Consequência:** a caixa vai para a vaga mais próxima, e não para o ponto exato onde foi solta.

## 5. O rótulo do C4 depende de onde a caixa está

**Contexto:** um mesmo tipo pode ser contêiner em um lugar e componente em outro. Um rótulo fixo por tipo dava resultados errados.
**Decisão:** no topo é sistema, dentro de um sistema é contêiner, e dentro de um contêiner é componente.
**Consequência:** mover a caixa muda o rótulo sozinho.

## 6. No C4, a cor diz o dono. No esboço, diz o papel

**Contexto:** os dois estilos respondem a perguntas diferentes: de quem é, e para que serve.
**Decisão:** no C4, pessoas, o sistema detalhado e cada sistema de fora têm a sua cor. No esboço, a cor segue o papel, como dados ou mensagens.
**Consequência:** dentro de um sistema, no C4, todas as caixas têm a mesma cor.

## 7. As cores ficam em um arquivo do time

**Contexto:** escolher cor na página faria cada diagrama sair de um jeito.
**Decisão:** as cores ficam em `colors.js` e não podem ser trocadas no editor.
**Consequência:** mudar uma cor vale para todos os diagramas, depois de gerar as imagens de novo.

## 8. Tudo em inglês, menos o conteúdo

**Contexto:** a linguagem começou em português, e misturava idiomas com os nomes técnicos.
**Decisão:** linguagem, interface, mensagens, rótulos e legendas são em inglês. Títulos e frases ficam no idioma de quem escreve.
**Consequência:** as palavras antigas em português continuam aceitas.

## 9. Mudar de dono não muda o tipo

**Contexto:** ao tirar uma caixa de um sistema, ela poderia virar externa automaticamente.
**Decisão:** o tipo fica. Um banco que sai do sistema continua sendo banco.
**Consequência:** levar a caixa para fora e de volta não perde nada. Quem quiser marcar como externa troca o tipo no painel.

## 10. Mudar de dono só arrastando

**Contexto:** o painel tinha um campo para escolher o dono, que confundia mais do que ajudava.
**Decisão:** o campo saiu. Encostada na borda da moldura, a caixa muda de posição. Bem fora dela, sai do sistema.
**Consequência:** para ir direto a um nível distante, é preciso mover a linha no texto.

## 11. A caixa pendente aparece só no editor

**Contexto:** uma caixa ligada ao sistema inteiro sumia ao abrir o sistema, e só dava para ligá-la a um componente pelo texto.
**Decisão:** ela aparece apagada, à espera de ser ligada. Não sai nas imagens, porque é um lembrete para quem edita.
**Consequência:** o editor mostra algo que a imagem publicada não tem.

## 12. Setas simples no Excalidraw

**Contexto:** setas copiadas com muitos pontos se deformavam quando alguém movia uma caixa.
**Decisão:** a cópia usa os conectores do próprio Excalidraw, presos às caixas.
**Consequência:** a curva não é idêntica à do editor, mas a seta acompanha a caixa.

## 13. GCP primeiro, sem moldura de nuvem

**Contexto:** a moldura da nuvem precisava desviar de caixas que não rodam nela, como um serviço de autenticação próprio.
**Decisão:** ficam os tipos da GCP, sem moldura nem marca da nuvem. AWS e Azure ficam de fora por enquanto.
**Consequência:** onde a caixa roda aparece no texto da tecnologia, como em "Keycloak, Cloud Run".

## 14. As imagens são geradas e gravadas pela pipeline

**Contexto:** imagens feitas à mão ficam velhas.
**Decisão:** a pipeline gera os SVGs e grava no repositório. Há arquivos prontos para GitHub e GitLab, que ficam sempre no projeto.
**Consequência:** a gravação pede permissão ou token. Quem não puder dar usa `--check`.

## 15. Testes de navegador desacoplados

**Contexto:** testar o editor de verdade pede uma ferramenta como o Playwright, o que quebraria a decisão 2.
**Decisão:** esses testes ficam em uma pasta própria, `arc23-tests`, fora da ferramenta, com as dependências só ali. A ferramenta não conhece os testes.
**Consequência:** quem usa os diagramas continua sem instalar nada. Os testes usam a tela e o texto, e não funções internas.

## 16. Abrir arquivo só do computador

**Contexto:** ler o modelo direto do GitHub ou do GitLab pediria token e código para cada serviço.
**Decisão:** o editor abre um arquivo `.arc` da pasta local.
**Consequência:** quem edita clona o repositório e faz o commit do seu jeito.

## 17. Nome Arc23 e extensão `.arc`

**Contexto:** o nome provisório era `niveis`. C2 foi considerado, mas é o apelido do diagrama de contêineres no C4 e uma sigla de segurança para controle de máquinas invadidas.
**Decisão:** Arc23, que combina com a extensão `.arc`.
**Consequência:** o nome é parecido com o do arc42, um modelo de documentação de arquitetura, e pode sugerir uma ligação que não existe.

## 18. A cópia para o Apps Script é gerada

**Contexto:** o Apps Script pede a página em um arquivo só e trata `//` dentro de alguns textos como comentário, o que quebra o código.
**Decisão:** um comando monta a cópia a partir do editor e troca o que o Google quebraria. Ninguém edita a cópia.
**Consequência:** depois de mudar o editor ou as cores, é preciso rodar o comando. Um teste avisa quando a cópia ficou para trás.

## Ideias descartadas

- **Grupos com moldura escritos no modelo**, como no mapa de sistemas do C4.
- **Página navegável com todos os níveis**, gerada pela pipeline.
- **Campo separado para onde a caixa roda.** O campo de tecnologia já resolve.
- **Modo só com o código no editor.** Dificilmente alguém trabalharia sem ver o diagrama.
