import { test, expect, modelo } from '../apoio.js';

const BASE = `title "Teste"

shop = system "Loja" {
  api = service "API" "Recebe" "Java"  // porta de entrada
  db = database "Banco"

  api -> db "Lê o" "SQL"
}
user = person "Usuário"

user -> shop.api "Usa a"
`;

test('criar pela barra escreve no código e pede o nome', async ({ editor }) => {
  await editor.abre('');
  await editor.botao('Service').click();
  await editor.page.keyboard.type('Cálculo de frete');
  await editor.page.keyboard.press('Enter');
  expect(await editor.linhas()).toEqual(['calculoDeFrete = service "Cálculo de frete"']);
  await expect(editor.caixa('Cálculo de frete')).toBeVisible();
});

test('pessoa criada dentro de um sistema vai para a Overview', async ({ editor }) => {
  await editor.abre(BASE); await editor.entra('Loja');
  await editor.botao('Person').click();
  expect(await editor.nivel()).toBe('Overview');
  expect((await editor.linhas(/= person/)).length).toBe(2);
});

test('mais tipos encontra um serviço da GCP', async ({ editor }) => {
  await editor.abre(BASE); await editor.entra('Loja');
  await editor.botao('More types').click();
  await editor.page.getByRole('searchbox', { name: 'Search types' }).fill('spanner');
  await editor.page.keyboard.press('Enter');
  expect(await editor.linhas(/= spanner/)).toEqual(['spanner = spanner "Spanner"']);
});

test('editar no painel muda só a linha da caixa e guarda o comentário', async ({ editor }) => {
  await editor.abre(BASE); await editor.entra('Loja'); await editor.escolhe('API');
  await editor.painel.getByLabel('Title').fill('API de "pedidos"');
  await editor.painel.getByLabel('Description').fill('Recebe e confere');
  await editor.painel.getByLabel('Technology').fill('Go');
  expect(await editor.texto()).toBe(BASE.replace('"API" "Recebe" "Java"', `"API de 'pedidos'" "Recebe e confere" "Go"`));
});

test('mudar o tipo troca só o tipo', async ({ editor }) => {
  await editor.abre(BASE); await editor.entra('Loja'); await editor.escolhe('API');
  await editor.painel.getByLabel('Type').selectOption('cloudrun');
  expect(await editor.linhas(/^api =/)).toEqual(['api = cloudrun "API" "Recebe" "Java"  // porta de entrada']);
});

test('excluir uma caixa leva o que tem dentro, as setas e as dicas', async ({ editor }) => {
  await editor.abre(modelo('dicas')); await editor.entra('Loja'); await editor.escolhe('Banco');
  await editor.painel.getByRole('button', { name: 'Delete' }).click();
  expect(await editor.linhas(/\bdb\b/)).toEqual([]);
  await expect(editor.estado).not.toHaveClass(/\be\b/);
  await editor.botao('Overview').click(); await editor.escolhe('Loja');
  await editor.painel.getByRole('button', { name: 'Delete' }).click();
  expect(await editor.linhas(/shop|->/)).toEqual([]);
});

test('detalhar abre um nível novo dentro da caixa', async ({ editor }) => {
  await editor.abre(BASE); await editor.entra('Loja'); await editor.escolhe('API');
  await editor.painel.getByRole('button', { name: 'Detail its contents' }).click();
  expect(await editor.nivel()).toBe('Overview > Loja > API');
  expect(await editor.texto()).toContain('  api = service "API" "Recebe" "Java" { // porta de entrada\n    component = component "Component"\n  }');
});

test('desfazer e refazer voltam letra por letra', async ({ editor }) => {
  await editor.abre(BASE); const passos = [await editor.texto()];
  await editor.entra('Loja');
  const guarda = async () => passos.push(await editor.texto());
  await editor.botao('Queue').click(); await guarda();
  await editor.page.keyboard.press('Escape'); await editor.escolhe('Banco');
  await editor.painel.getByRole('button', { name: 'Delete' }).click(); await guarda();
  await editor.botao('Web').click(); await guarda();
  await editor.page.keyboard.press('Escape');
  expect(new Set(passos).size).toBe(4);
  for (let i = passos.length - 2; i >= 0; i--) { await editor.desfaz(); expect(await editor.texto()).toBe(passos[i]); }
  for (let i = 1; i < passos.length; i++) { await editor.page.keyboard.press('Control+Shift+Z'); expect(await editor.texto()).toBe(passos[i]); }
});

test('código com erro mostra a linha, mantém o desenho e protege o texto', async ({ editor }) => {
  await editor.abre(BASE); const ruim = BASE.replace('user = person', 'user = robo');
  await editor.escreve(ruim);
  await expect(editor.estado).toContainText('Line 9: unknown type "robo"');
  await expect(editor.caixa('Loja')).toBeVisible();
  await editor.botao('Service').click();
  await expect(editor.aviso).toContainText('Fix line 9');
  expect(await editor.texto()).toBe(ruim);
  await editor.escreve(BASE); await expect(editor.estado).toHaveText('Code and diagram change together.');
});

for (const [nome, muda] of [['do Windows', t => t.replace(/\n/g, '\r\n')], ['com espaços no fim', t => t.replace(/\n/g, '  \n')], ['com tabulação', t => t.replace(/^ {2}/gm, '\t')]])
  test(`colar um modelo ${nome} dá o mesmo diagrama`, async ({ editor }) => {
    await editor.abre(BASE); const certo = await editor.sv.innerHTML();
    await editor.escreve(''); await editor.escreve(muda(BASE));
    await expect(editor.estado).toHaveText('Code and diagram change together.');
    expect(await editor.sv.innerHTML()).toBe(certo);
  });

test('as palavras antigas em português funcionam e podem ser convertidas', async ({ editor }) => {
  await editor.abre('título "T"\nu = pessoa "pessoa = fila"\nf = fila "Fila"\nu -> f "Usa a"\nf abaixo-de u\n');
  await expect(editor.estado).toHaveText('Code and diagram change together.');
  await editor.menu('Convert keywords to English');
  expect(await editor.texto()).toBe('title "T"\nu = person "pessoa = fila"\nf = queue "Fila"\nu -> f "Usa a"\nf below u\n');
});

test('texto do modelo nunca vira código da página', async ({ editor }) => {
  await editor.abre('a = web "<img src=x onerror=document.title=1>" "<b>x</b>" "</text><script>document.title=2</script>"\nb = web "B"\na -> b "<i>y</i>"\n');
  await editor.sv.getByRole('button').first().click(); await editor.botao('C4').click();
  expect(await editor.page.title()).toBe('Arc23');
  await expect(editor.sv.locator('img, script, b, i')).toHaveCount(0);
});
