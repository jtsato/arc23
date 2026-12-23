import { test, expect, modelo } from '../apoio.js';

const AG = modelo('agente'), SIS = 'Agente sempre ativo';
const fora = async (editor, titulo) => { const m = await editor.moldura(), c = editor.caixa(titulo), b = await c.boundingBox(); return editor.arrasta(c, b.x, m.y + m.height + b.height * 1.2, () => editor.aviso.innerText()); };

test('arrastar para fora tira do sistema, com as ligações e sem mudar o tipo', async ({ editor }) => {
  await editor.abre(AG); await editor.soDiagrama(); await editor.entra(SIS);
  expect(await fora(editor, 'Proxy de credenciais')).toBe(`Drop: “Proxy de credenciais” leaves “${SIS}”. 2 connections move with it`);
  expect((await editor.texto()).split('\n')).toContain('proxy = auth "Proxy de credenciais" "O agente nunca vê as senhas"');
  expect(await editor.linhas(/proxy ->|-> proxy/)).toEqual(['run.tools -> proxy "Chama outros sistemas pelo"', 'proxy -> services "Põe a credencial e chama os"']);
  await expect(editor.caixa('Outros sistemas'), 'quem só se ligava a ela continua aparecendo').toBeVisible();
  await editor.desfaz(); expect(await editor.texto()).toBe(AG);
});

for (const titulo of ['Receptor de eventos', 'Caixa de eventos', 'Worker', 'Execução do agente', 'Memória', 'Timers', 'Agendador', 'Caixa de saída', 'Entregador', 'Proxy de credenciais'])
  test(`tirar "${titulo}" não muda a ordem das outras`, async ({ editor }) => {
    await editor.page.setViewportSize({ width: 1900, height: 1000 });
    await editor.abre(AG); await editor.soDiagrama(); await editor.entra(SIS);
    const a = await editor.lugares(); await fora(editor, titulo); const d = await editor.lugares(), o = Object.keys(a).filter(i => i.startsWith('agent.') && d[i]);
    expect(o.length).toBe(9);
    const trocas = o.flatMap((i, j) => o.slice(0, j).filter(q => [0, 1].some(e => Math.abs(a[i][e] - a[q][e]) > 40 && Math.abs(d[i][e] - d[q][e]) > 40 && (a[i][e] - a[q][e]) * (d[i][e] - d[q][e]) < 0)).map(q => `${i} x ${q}`));
    expect(trocas).toEqual([]);
  });

test('levar o que tem dentro e trazer de volta', async ({ editor }) => {
  await editor.abre(AG); await editor.soDiagrama(); await editor.entra(SIS); await fora(editor, 'Execução do agente');
  expect((await editor.texto()).split('\n')).toContain('  loop = ai "Laço do agente" "Pensa, usa ferramentas e decide"');
  const m = await editor.moldura(); expect(await editor.arrasta(editor.caixa('Execução do agente'), m.x + m.width / 2, m.y + m.height / 2, () => editor.aviso.innerText())).toContain(`enters “${SIS}”`);
  expect((await editor.texto()).split('\n')).toContain('    loop = ai "Laço do agente" "Pensa, usa ferramentas e decide"');
  const semOrdem = t => t.split('\n').map(l => l.trim()).filter(l => l && !/^(direction|\w+ (below|above|right-of|left-of))/.test(l)).sort();
  expect(semOrdem(await editor.texto())).toEqual(semOrdem(AG));
});

test('nome repetido ganha um número, e cada seta continua na caixa certa', async ({ editor }) => {
  await editor.abre('a = system "Sistema A" {\n  db = database "Um"\n  x = service "X"\n  x -> db "Usa"\n}\ndb = database "Dois"\na.x -> db "Lê"\n'); await editor.soDiagrama(); await editor.entra('Sistema A');
  await fora(editor, 'Um');
  await expect(editor.aviso).toContainText('it became db2');
  expect(await editor.linhas(/"Um"|"Usa"|"Lê"/)).toEqual(['x -> db2 "Usa"', 'db2 = database "Um"', 'a.x -> db "Lê"']);
});

test('pessoas não entram em sistemas', async ({ editor }) => {
  await editor.abre(AG); await editor.soDiagrama(); await editor.entra(SIS); const m = await editor.moldura();
  expect(await editor.arrasta(editor.caixa('Usuário'), m.x + m.width / 2, m.y + m.height / 2, () => editor.aviso.innerText())).toBe('People always stay outside systems');
  expect(await editor.texto()).toBe(AG);
});

test('caixa sem ligação some do nível, e o aviso diz', async ({ editor }) => {
  await editor.abre('s = system "S" {\n  a = web "A"\n  b = web "B"\n}\n'); await editor.soDiagrama(); await editor.entra('S'); await fora(editor, 'B');
  await expect(editor.aviso).toContainText('It is not shown at this level'); expect(await editor.titulos()).toEqual(['A']);
});
