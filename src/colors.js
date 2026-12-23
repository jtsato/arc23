// Cores do time. A página, as imagens da pipeline e a cópia para o Excalidraw usam este arquivo.
//
// Nomes prontos: blue, pink, green, orange, red, purple, cyan, yellow, gray.
// Também aceita um código hexadecimal, como '#0a7d5c'. Se ele ficar difícil de ler no fundo, o tom é ajustado.

const COLORS = {
  // Estilo Esboço: a cor diz o papel da caixa
  sketch: {
    entry:     'blue',    // quem usa e por onde chega
    compute:   'pink',    // onde o código roda
    data:      'green',   // onde fica guardado
    messaging: 'orange',  // filas e eventos, e as setas assíncronas
    component: 'purple',  // componente genérico
    external:  'red',     // fora do sistema
    support:   'gray',    // IA, senhas, monitoramento, build
  },

  // Estilo C4: a cor diz de quem é a caixa
  c4: {
    person:    'green',
    system:    'blue',    // o primeiro sistema detalhado
    externals: ['red', 'orange', 'purple', 'cyan', 'pink'],  // um para cada outro, em ordem
  },

  // Para mudar o papel de um tipo no Esboço. Exemplo: auth: 'support'
  roles: {
  },
};

if (typeof module !== 'undefined') module.exports = COLORS;
