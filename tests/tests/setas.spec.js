import { test, expect, modelo, ESTILOS } from '../apoio.js';

const BASE = `shop = system "Loja" {
  api = service "API"
  db = database "Banco" {
    t = component "Tabela"
  }
  cache = cache "Cache"

  api -> db.t "Lê a" "SQL"  // principal
}
mail = external "E-mail"
bank = external "Pagamento"

shop.api -> mail "Avisa pelo" "SMTP"
shop.api -> bank "Cobra pelo"
`;

test('ligar com dois cliques e completar a frase', async ({ editor }) => {
  await editor.abre(BASE); await editor.entra('Loja');
  await editor.botao('Connect').click();
  await editor.caixa('API').click({ position: { x: 10, y: 10 } }); await editor.caixa('Cache').click({ position: { x: 10, y: 10 } });
  await editor.page.keyboard.type('Consulta o'); await editor.painel.getByLabel('Protocol').fill('RESP'); await editor.painel.getByLabel('Asynchronous message').check();
  expect(await editor.linhas(/-> cache/)).toEqual(['api --> cache "Consulta o" "RESP"']);
});

test('ligar arrastando de uma caixa para outra', async ({ editor }) => {
  await editor.abre(BASE); await editor.entra('Loja'); await editor.page.keyboard.press('l');
  const b = await editor.caixa('Cache').boundingBox(); await editor.arrasta(editor.caixa('Banco'), b.x + 20, b.y + 20);
  expect(await editor.linhas(/^db -> cache/)).toEqual(['db -> cache']);
});

test('inverter e excluir uma seta', async ({ editor }) => {
  await editor.abre(BASE); await editor.entra('Loja'); await editor.escolheSeta('shop.api', 'mail');
  await editor.painel.getByRole('button', { name: 'Reverse' }).click();
  expect(await editor.linhas(/SMTP/)).toEqual(['mail -> shop.api "Avisa pelo" "SMTP"']);
  await editor.painel.getByRole('button', { name: 'Delete' }).click();
  expect(await editor.linhas(/SMTP/)).toEqual([]);
});

for (const estilo of ESTILOS) {
  test(`trocar a ponta arrastando, em ${estilo}`, async ({ editor }) => {
    await editor.abre(BASE, { estilo }); await editor.soDiagrama(); await editor.entra('Loja'); await editor.escolheSeta('shop.api', 'shop.db');
    const b = await editor.caixa('Cache').boundingBox();
    expect(await editor.arrasta(editor.sv.locator('.pt[data-p=b]'), b.x + b.width / 2, b.y + b.height / 2, () => editor.aviso.innerText())).toBe('Drop: the arrow points to “Cache”');
    expect(await editor.linhas(/principal/)).toEqual(['api -> cache "Lê a" "SQL"  // principal']);
    await editor.desfaz(); expect(await editor.texto()).toBe(BASE);
  });
}

test('Esc cancela a troca de ponta', async ({ editor }) => {
  await editor.abre(BASE); await editor.soDiagrama(); await editor.entra('Loja'); await editor.escolheSeta('shop.api', 'shop.db');
  const b = await editor.caixa('Cache').boundingBox();
  await editor.arrasta(editor.sv.locator('.pt[data-p=b]'), b.x + 30, b.y + 30, () => editor.page.keyboard.press('Escape'));
  expect(await editor.texto()).toBe(BASE);
});

test('pontas que não podem: a mesma caixa e as duas de fora', async ({ editor }) => {
  await editor.abre(BASE); await editor.soDiagrama(); await editor.entra('Loja'); await editor.escolheSeta('shop.api', 'mail');
  let b = await editor.caixa('API').boundingBox();
  expect(await editor.arrasta(editor.sv.locator('.pt[data-p=b]'), b.x + b.width / 2, b.y + b.height / 2, () => editor.aviso.innerText())).toBe('An arrow needs two different boxes.');
  b = await editor.caixa('Pagamento').boundingBox();
  // a caixa pode estar atrás do painel: usa a lista, que não a oferece
  await expect(editor.painel.getByLabel('From').getByRole('option', { name: 'Pagamento' })).toHaveCount(0);
  expect(await editor.texto()).toBe(BASE);
});

test('trocar as pontas pelo painel, com a ponta em uma parte de dentro', async ({ editor }) => {
  await editor.abre(BASE); await editor.entra('Loja'); await editor.escolheSeta('shop.api', 'shop.db');
  await expect(editor.painel.getByLabel(/^To/).locator('option:checked')).toHaveText('Banco › Tabela');
  await editor.painel.getByLabel('From').selectOption({ label: 'Cache' });
  expect(await editor.linhas(/principal/)).toEqual(['cache -> db.t "Lê a" "SQL"  // principal']);
});

test('caixa ligada ao sistema inteiro: arrastar até quem a usa', async ({ editor }) => {
  const t = BASE + 'ai = ai "Modelo"\nshop -> ai "Pede sugestões ao" "HTTPS"\n';
  await editor.abre(t); await editor.entra('Loja');
  await expect(editor.sv.locator('.pend')).toHaveCount(1); await expect(editor.estado).toContainText('“Modelo” connects to “Loja” as a whole');
  const b = await editor.caixa('API').boundingBox();
  expect(await editor.arrasta(editor.caixa('Modelo'), b.x + b.width / 2, b.y + b.height / 2, () => editor.aviso.innerText())).toBe('Drop: connect “Modelo” to “API”');
  expect(await editor.linhas(/sugestões/)).toEqual(['shop.api -> ai "Pede sugestões ao" "HTTPS"']);
  await expect(editor.sv.locator('.pend')).toHaveCount(0);
  await editor.desfaz(); await editor.escolhe('Modelo');
  await editor.painel.getByLabel('Connected to').selectOption({ label: 'Cache' });
  expect(await editor.linhas(/sugestões/)).toEqual(['shop.cache -> ai "Pede sugestões ao" "HTTPS"']);
});

test('uma seta que reúne várias ligações deixa escolher qual editar', async ({ editor }) => {
  await editor.abre(modelo('tres-niveis')); await editor.escolheSeta('client', 'bank');
  await editor.botao('Close panel').click(); await editor.escreve((await editor.texto()) + 'client -> bank.accounts "Consulta o saldo em"\n');
  await editor.escolheSeta('client', 'bank');
  const q = editor.painel.getByLabel('This arrow groups 2 connections'); await q.selectOption({ index: 1 });
  await expect(editor.painel.getByLabel('Sentence')).toHaveValue('Consulta o saldo em');
});
