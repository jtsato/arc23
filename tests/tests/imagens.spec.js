import { test, expect } from 'playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { mede, gera, cli, caminhoModelo, modelo, pastaNova, sorteio, limites, MODELOS, ESTILOS, DIRECOES } from '../apoio.js';
import { referencias, normaliza, PASTA } from '../referencia.js';

for (const nome of MODELOS) for (const estilo of ESTILOS) for (const direcao of DIRECOES)
  test(`${nome}, ${estilo}, ${direcao}: tudo legível`, async ({ page }) => {
    for (const [arq, svg] of Object.entries(gera(caminhoModelo(nome), estilo, direcao))) {
      const { cruzamentos, ...defeitos } = await mede(page, svg), limite = limites.modelos[`${nome}/${arq}/${estilo}/${direcao}`] || {};
      for (const [k, v] of Object.entries(defeitos)) expect(v.length, `${arq}, ${k}: ${v.join('; ')}`).toBeLessThanOrEqual(limite[k] || 0);
    }
  });

for (const nome of MODELOS)
  test(`${nome}: igual à imagem de referência`, () => {
    for (const [f, svg] of Object.entries(referencias(nome))) {
      const ref = path.join(PASTA, f); expect(fs.existsSync(ref), `falta ${f}. Rode npm run referencia`).toBe(true);
      expect(normaliza(svg) === normaliza(fs.readFileSync(ref, 'utf8')), `${f} mudou. Se foi de propósito, rode npm run referencia e revise a diferença`).toBe(true);
    }
  });

test('modelos sorteados não pioram', async ({ page }) => {
  test.setTimeout(240_000);
  const soma = { cruzamentos: 0, textoSobreTexto: 0, textoSobreCaixa: 0, setaSobreCaixa: 0, caixaSobreCaixa: 0, foraDaImagem: 0 };
  for (let s = 0; s < 40; s++) {
    const R = sorteio(s + 100), n = 4 + R(8), L = Array.from({ length: n }, (_, i) => `n${i} = ${['service', 'database', 'queue', 'person', 'worker'][R(5)]} "Caixa ${i}"`);
    for (let i = 0; i < n * 1.3; i++) { const a = R(n), b = R(n); if (a !== b) { L.push(`n${a} -> n${b} "Lê e grava os dados no" "JSON/HTTPS"`); if (!R(4)) L.push(`n${b} --> n${a} "Entrega o resultado ao"`); } }
    const f = path.join(pastaNova(), 'm.arc'); fs.writeFileSync(f, L.join('\n'));
    for (const e of ESTILOS) for (const d of DIRECOES) for (const svg of Object.values(gera(f, e, d))) for (const [k, v] of Object.entries(await mede(page, svg))) soma[k] += v.length ?? v;
  }
  console.log('modelos sorteados:', JSON.stringify(soma));
  for (const k in soma) expect(soma[k], `${k} piorou`).toBeLessThanOrEqual(limites.sorteados[k]);
});

test('o editor e a linha de comando desenham igual', async ({ page }) => {
  const { Editor } = await import('../apoio.js'), ed = new Editor(page), t = modelo('dicas'); // com direction escrito, o tamanho da tela não muda nada
  await ed.abre(t); await ed.entra('Loja'); const tela = await ed.lugares(), svg = gera(caminhoModelo('dicas'), 'sketch')['shop.svg'];
  await page.evaluate(s => { document.body.innerHTML = s.slice(s.indexOf('<svg')); }, svg);
  const img = await page.locator('.n').evaluateAll(l => Object.fromEntries(l.map(n => { const r = n.querySelector('.hit'); return [n.dataset.id, [+r.getAttribute('x'), +r.getAttribute('y')]]; })));
  const rel = o => { const [x, y] = o['shop.api']; return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [Math.round(v[0] - x), Math.round(v[1] - y)]])); };
  expect(rel(tela)).toEqual(rel(img));
});

test.describe('linha de comando', () => {
  test('gera, confere e aponta o que está velho', () => {
    const d = pastaNova(), m = path.join(pastaNova(), 'm.arc'); fs.writeFileSync(m, modelo('tres-niveis')); expect(cli(m, d).status).toBe(0);
    expect(fs.readdirSync(d).sort()).toEqual(['bank-accounts.svg', 'bank-fraud.svg', 'bank.svg', 'overview.svg']); expect(cli(m, d, '--check').status).toBe(0);
    fs.writeFileSync(m, modelo('tres-niveis').replace('Antifraude', 'Fraude')); const r = cli(m, d, '--check'); expect(r.status).toBe(1); expect(r.stderr).toContain('Outdated images');
  });
  test('apaga só as imagens que ela mesma criou', () => {
    const d = pastaNova(); cli(caminhoModelo('tres-niveis'), d); fs.writeFileSync(path.join(d, 'minha.svg'), '<svg/>'); cli(caminhoModelo('ciclo'), d); expect(fs.readdirSync(d).sort()).toEqual(['minha.svg', 'overview.svg']);
  });
  test('erro diz o arquivo e a linha', () => {
    const m = path.join(pastaNova(), 'x.arc'); fs.writeFileSync(m, 'a = web "A"\nb = nada "B"\n'); const r = cli(m, pastaNova()); expect(r.status).toBe(1); expect(r.stderr).toMatch(/x\.arc:2: unknown type "nada"/);
  });
  test('opção errada e arquivo que não existe', () => { expect(cli('nao.arc', pastaNova()).status).toBe(1); expect(cli(caminhoModelo('ciclo'), pastaNova(), '--style', 'neon').status).toBe(1); });
});
