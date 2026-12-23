import { test, expect, modelo, pastaNova, Editor } from '../apoio.js';
import fs from 'node:fs';
import path from 'node:path';

const arquivo = (nome, t) => { const f = path.join(pastaNova(), nome); fs.writeFileSync(f, t); return f; };
const abreArquivo = async (editor, f) => { const espera = editor.page.waitForEvent('filechooser'); await editor.menu(/^Open a file/); await (await espera).setFiles(f); };

test('entrar, voltar pelo caminho, pelo Esc e pelo navegador', async ({ editor }) => {
  await editor.abre(modelo('tres-niveis')); await editor.entra('Banco digital'); await editor.entra('Contas');
  expect(await editor.nivel()).toBe('Overview > Banco digital > Contas');
  await editor.page.keyboard.press('Escape'); await expect.poll(() => editor.nivel()).toBe('Overview > Banco digital');
  await editor.botao('Overview').click(); await expect.poll(() => editor.nivel()).toBe('Overview');
  await editor.page.goBack(); await expect.poll(() => editor.nivel()).not.toBe('Overview');
});

test('trocar de estilo não muda o código', async ({ editor }) => {
  const t = modelo('ida-e-volta'); await editor.abre(t); await editor.botao('C4').click(); await expect(editor.sv).toContainText('[Software System]');
  await editor.botao('Sketch').click(); await expect(editor.sv).not.toContainText('[Software System]'); expect(await editor.texto()).toBe(t);
});

test('zoom, ajustar e mover a tela', async ({ editor }) => {
  await editor.abre(modelo('loja')); const zoom = editor.page.getByRole('button', { name: 'Fit to screen' }), v = () => editor.sv.getAttribute('viewBox'), z0 = await zoom.innerText(), v0 = await v();
  await editor.botao('Zoom in').click(); expect(await zoom.innerText()).not.toBe(z0); await zoom.click(); expect(await zoom.innerText()).toBe(z0);
  const b = await editor.sv.boundingBox(); await editor.page.mouse.move(b.x + b.width - 40, b.y + 100); await editor.page.mouse.down(); await editor.page.mouse.move(b.x + b.width - 140, b.y + 180, { steps: 4 }); await editor.page.mouse.up(); expect(await v()).not.toBe(v0);
});

test('baixar e abrir de volta dá o mesmo texto, com o nome do arquivo', async ({ editor }) => {
  const t = modelo('agente'); await editor.abre(); await abreArquivo(editor, arquivo('meu-agente.arc', '\ufeff' + t.replace(/\n/g, '\r\n')));
  await expect(editor.aviso).toContainText('Opened “meu-agente.arc”'); expect(await editor.texto()).toBe(t);
  const espera = editor.page.waitForEvent('download'); await editor.page.keyboard.press('Control+s'); const d = await espera;
  expect(d.suggestedFilename()).toBe('meu-agente.arc'); expect(fs.readFileSync(await d.path(), 'utf8')).toBe(t);
});

test('abrir pergunta antes de substituir, e desfazer traz de volta', async ({ editor }) => {
  const t = modelo('ciclo'), f = arquivo('outro.arc', 'a = web "A"\n'); await editor.abre(t); const pergunta = editor.page.getByRole('dialog');
  await abreArquivo(editor, f); await expect(pergunta).toContainText('Replace the current model?'); await pergunta.getByRole('button', { name: 'Cancel' }).click(); expect(await editor.texto()).toBe(t);
  await abreArquivo(editor, f); await pergunta.getByRole('button', { name: 'Replace' }).click(); await expect.poll(() => editor.texto()).toBe('a = web "A"\n');
  await editor.desfaz(); expect(await editor.texto()).toBe(t);
});

test('arquivo que não é texto é recusado', async ({ editor }) => {
  await editor.abre(modelo('ciclo')); await abreArquivo(editor, arquivo('foto.arc', Buffer.from([0, 1, 2, 0]))); await expect(editor.aviso).toHaveText('Could not read “foto.arc” as a model.'); expect(await editor.texto()).toBe(modelo('ciclo'));
});

test('o texto e o estilo ficam guardados ao recarregar', async ({ editor }) => {
  await editor.abre(modelo('ciclo'), { estilo: 'c4' }); await editor.page.reload(); expect(await editor.texto()).toBe(modelo('ciclo')); await expect(editor.botao('C4')).toHaveAttribute('aria-pressed', 'true');
});

test('modelo vazio não quebra nada', async ({ editor }) => {
  for (const t of ['', '\n\n', 'title "Só o título"\n', '// só um comentário']) { await editor.abre(t); await expect(editor.estado).toHaveText('Pick a box from the toolbar to start.'); }
  await editor.botao('Zoom in').click(); await editor.botao('C4').click(); await editor.menu('Copy to Excalidraw');
});

test('celular: cabe na tela, e dá para criar e editar', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }), editor = new Editor(page);
  await editor.abre(modelo('ciclo')); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await editor.caixa('Banco').tap({ position: { x: 8, y: 8 } }); await editor.painel.getByLabel('Title').fill('Base'); expect(await editor.linhas(/^d =/)).toEqual(['d = database "Base"']);
  await page.close();
});

test('a interface está em inglês', async ({ editor }) => {
  await editor.abre('s = system "S" {\n a = web "A"\n}\nb = web "B"\ns -> b\n'); const pega = () => editor.page.evaluate(() => [...document.querySelectorAll('header, #bar, #pn, #lg, #zz, #st, #ty, #sv')].map(e => e.textContent + [...e.querySelectorAll('[title],[aria-label],[placeholder]')].map(q => [q.title, q.ariaLabel, q.placeholder].join(' ')).join(' ')).join(' '));
  let t = await pega(); await editor.escolhe('S'); t += await pega(); await editor.entra('S'); t += await pega(); await editor.botao('More types').click(); t += await pega();
  expect(t).not.toMatch(/[ãõáéíóúâêôç]/i); expect(t).not.toMatch(/\b(caixa|seta|abrir|excluir|ligar|nível|texto|cores)\b/i);
});
