// A cópia para o Apps Script, dentro de um quadro com as mesmas travas que o Google usa. Não substitui publicar e conferir lá.
import { test as base, expect } from 'playwright/test';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { FERRAMENTA, modelo } from '../apoio.js';

const test = base.extend({
  quadro: async ({ page }, use) => {
    const erros = []; page.on('pageerror', e => erros.push(e.message));
    const sobe = f => new Promise(r => { const s = http.createServer((_, q) => { q.setHeader('content-type', 'text/html; charset=utf-8'); q.end(f()); }).listen(0, '127.0.0.1', () => r(s)); });
    const dentro = await sobe(() => fs.readFileSync(path.join(FERRAMENTA, 'gas/index.html')));
    const fora = await sobe(() => `<body style="margin:0"><iframe name="app" src="http://localhost:${dentro.address().port}/" sandbox="allow-same-origin allow-forms allow-scripts allow-popups allow-downloads allow-modals" style="border:0;width:100vw;height:100vh"></iframe>`);
    await page.goto(`http://127.0.0.1:${fora.address().port}/`); const f = page.frame('app'); await f.waitForSelector('#sv .n'); await use(f);
    expect(erros).toEqual([]); dentro.close(); fora.close();
  },
});

test('abre com o exemplo inteiro, edita e guarda', async ({ quadro, page }) => {
  const c = quadro.getByRole('textbox', { name: 'Model code' }); expect(await c.inputValue()).toContain('   // exemplo fictício\n\n// Caixa:');
  await c.fill(modelo('ciclo')); await expect(quadro.getByRole('heading', { level: 1 })).toHaveText('Ciclo');
  await page.reload(); await expect.poll(async () => { const f = page.frame('app'); return f && f.locator('#src').inputValue().catch(() => ''); }).toBe(modelo('ciclo'));
});
test('copia e baixa', async ({ quadro, page }) => {
  await quadro.getByRole('textbox', { name: 'Model code' }).fill(modelo('ciclo')); await page.waitForTimeout(260);
  await quadro.getByRole('button', { name: 'Menu' }).click(); await quadro.getByRole('button', { name: 'Copy model code' }).click(); await expect(quadro.locator('#tt')).toHaveText('Code copied.');
  const d = page.waitForEvent('download'); await quadro.getByRole('button', { name: 'Menu' }).click(); await quadro.getByRole('button', { name: /^Download model/ }).click(); expect(fs.readFileSync(await (await d).path(), 'utf8')).toBe(modelo('ciclo'));
});
test('não usa // dentro de texto com crase, que o Google trata como comentário', () => {
  const h = fs.readFileSync(path.join(FERRAMENTA, 'gas/index.html'), 'utf8'); for (const m of h.matchAll(/<script>([\s\S]*?)<\/script>/g)) expect(m[1]).not.toContain('//');
});
