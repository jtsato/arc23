import { test, expect, modelo, ESTILOS } from '../apoio.js';

for (const estilo of ESTILOS) for (const [nome, entra] of [['loja', 'Loja na GCP'], ['ida-e-volta', 'Loja'], ['dicas', 'Loja'], ['ciclo', null]])
  test(`cópia de ${nome} em ${estilo}`, async ({ editor }) => {
    await editor.abre(modelo(nome), { estilo }); if (entra) await editor.entra(entra); const setas = await editor.sv.locator('.g').count(), titulos = await editor.titulos();
    await editor.menu('Copy to Excalidraw'); await expect(editor.aviso).toHaveText('Level copied. Paste it into Excalidraw.');
    const c = JSON.parse(await editor.page.evaluate(() => navigator.clipboard.readText())); expect(c.type).toBe('excalidraw/clipboard');
    const E = new Map(c.elements.map(e => [e.id, e])); expect(E.size, 'ids repetidos').toBe(c.elements.length);
    const flechas = c.elements.filter(e => e.type === 'arrow'); expect(flechas.length).toBe(setas);
    for (const f of flechas) for (const p of ['startBinding', 'endBinding']) { const q = E.get(f[p].elementId); expect(q, 'seta presa a uma caixa que existe').toBeTruthy(); expect(q.boundElements.some(b => b.id === f.id)).toBe(true); }
    for (const e of c.elements) { for (const k of ['x', 'y', 'width', 'height']) expect(Number.isFinite(e[k]), `${e.type}.${k}`).toBe(true); if (e.containerId) expect(E.has(e.containerId)).toBe(true); }
    const textos = c.elements.filter(e => e.type === 'text').map(e => e.text).join('\n'); for (const t of titulos) expect(textos.replace(/\n/g, ' ')).toContain(t);
  });
