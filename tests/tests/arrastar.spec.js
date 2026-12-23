import { test, expect, modelo, sorteio, limites } from '../apoio.js';

const AG = modelo('agente'), SIS = 'Agente sempre ativo';

test('arrastar escreve a posição, e Automatic desfaz', async ({ editor }) => {
  await editor.abre(AG); await editor.soDiagrama(); await editor.entra(SIS);
  const b = await editor.caixa('Timers').boundingBox();
  const aviso = await editor.arrasta(editor.caixa('Memória'), b.x + b.width / 2, b.y + b.height * 1.9, () => editor.aviso.innerText());
  expect(aviso).toMatch(/^Drop: /);
  expect((await editor.dicas()).some(l => l.startsWith('memory '))).toBe(true);
  await editor.desfaz(); expect(await editor.texto()).toBe(AG);
});

test('mexer pouco e Esc deixam tudo como estava', async ({ editor }) => {
  await editor.abre(AG); await editor.entra(SIS); const c = editor.caixa('Timers'), b = await c.boundingBox();
  await editor.arrasta(c, b.x + b.width / 2 + 9, b.y + b.height * 0.3 + 7); expect(await editor.texto()).toBe(AG);
  await editor.arrasta(c, b.x - 200, b.y - 100, () => editor.page.keyboard.press('Escape')); expect(await editor.texto()).toBe(AG);
});

for (const [lado, dx, dy] of [['baixo', 0, 1], ['cima', 0, -1], ['direita', 1, 0], ['esquerda', -1, 0]])
  test(`na borda de ${lado} a moldura cresce e abre uma linha ou coluna nova`, async ({ editor }) => {
    await editor.abre(AG); await editor.soDiagrama(); await editor.entra(SIS);
    const id = 'agent.inbox', c = editor.caixa('Caixa de eventos'), m = await editor.moldura(), b = await c.boundingBox();
    const x = dx ? m.x + (dx > 0 ? m.width : 0) : b.x + b.width / 2, y = dy ? m.y + (dy > 0 ? m.height : 0) : b.y + b.height * 0.3;
    const u0 = await editor.sv.locator(':scope > rect').first().evaluate(r => [+r.getAttribute('width'), +r.getAttribute('height')]);
    const [aviso, u1] = await editor.arrasta(c, x, y, async () => [await editor.aviso.innerText(), await editor.sv.locator(':scope > rect').first().evaluate(r => [+r.getAttribute('width'), +r.getAttribute('height')])]);
    expect(aviso).toContain(dy ? 'in a new row' : 'in a new column');
    expect(u1[dy ? 1 : 0]).toBeGreaterThan(u0[dy ? 1 : 0] + 20);
    const p = await editor.lugares(), e = dy ? 1 : 0, s = dx + dy, dentro = Object.keys(p).filter(k => k.startsWith('agent.') && k !== id);
    for (const k of dentro) expect((p[id][e] - p[k][e]) * s, `${id} depois de ${k}`).toBeGreaterThan(100);
  });

test('Auto-arrange volta ao automático, e desfazer traz de volta', async ({ editor }) => {
  await editor.abre(modelo('dicas')); await expect(editor.botao('Auto-arrange')).toBeDisabled(); await editor.entra('Loja');
  await editor.botao('Auto-arrange').click();
  expect(await editor.dicas()).toEqual([]); expect((await editor.linhas()).length).toBe((modelo('dicas').split('\n').filter(l => l.trim())).length - 5);
  await expect(editor.botao('Auto-arrange')).toBeDisabled();
  await editor.desfaz(); expect(await editor.texto()).toBe(modelo('dicas'));
});

test('posição pelo painel', async ({ editor }) => {
  await editor.abre(AG); await editor.entra(SIS); await editor.escolhe('Memória');
  await editor.painel.getByLabel(/^Position(?! reference)/).selectOption({ label: 'Below' });
  await editor.painel.getByLabel('Position reference').selectOption({ label: 'Worker' });
  const p = await editor.lugares(); expect(Math.abs(p['agent.memory'][0] - p['agent.worker'][0])).toBeLessThan(1); expect(p['agent.memory'][1]).toBeGreaterThan(p['agent.worker'][1] + 150);
  await editor.painel.getByLabel(/^Position(?! reference)/).selectOption({ label: 'Automatic' }); expect((await editor.dicas()).filter(l => l.startsWith('memory'))).toEqual([]);
});

// Solta caixas em lugares sorteados e confere duas coisas: ela para onde o contorno mostrou, e as outras mantêm a ordem
for (let semente = 0; semente < 8; semente++)
  test(`arrastes sorteados, semente ${semente}`, async ({ editor }) => {
    const R = sorteio(semente + 1), falhas = []; let n = 0;
    await editor.page.setViewportSize({ width: semente % 2 ? 1440 : 1100, height: 900 });
    await editor.abre(AG); if (semente % 2) await editor.soDiagrama(); await editor.entra(SIS);
    for (let k = 0; k < 12; k++) {
      const antes = await editor.lugares(), dentro = Object.keys(antes).filter(i => i.startsWith('agent.')), m = await editor.moldura(), qual = dentro[R(dentro.length)];
      const alvo = editor.sv.locator(`.n[data-id="${qual}"]`);
      const x = m.x + m.width * (0.05 + R(90) / 100), y = R(3) ? m.y + m.height * (0.05 + R(90) / 100) : m.y + m.height;
      const v = await editor.arrasta(alvo, x, y, () => editor.sv.evaluate(s => {
        const pega = s.querySelector('.pega'), r = [...s.querySelectorAll('#ov rect')].map(q => ['x', 'y'].map(a => +q.getAttribute(a)));
        return pega && r.length ? { id: pega.dataset.id, vaga: r[0], ref: r[1] && [r[1][0] + 7, r[1][1] + 7], nova: document.getElementById('tt').textContent.includes('in a new') } : null;
      }));
      if (!v || !antes[v.id]) continue;
      const depois = await editor.lugares(); n++;
      await expect(editor.estado).not.toHaveClass(/\be\b/);
      const o = dentro.filter(i => i !== v.id), perto = (a, b) => Math.abs(a - b) < 1, ref = v.ref && o.concat(Object.keys(antes)).find(i => perto(antes[i][0], v.ref[0]) && perto(antes[i][1], v.ref[1]));
      const inverte = (a, b, c, d) => [0, 1].some(e => Math.abs(a[e] - b[e]) > 40 && Math.abs(c[e] - d[e]) > 40 && (a[e] - b[e]) * (c[e] - d[e]) < 0);
      const trocas = o.flatMap((i, j) => o.slice(0, j).filter(q => inverte(antes[i], antes[q], depois[i], depois[q])).map(q => `${i} x ${q}`));
      if (!v.nova && ref && [0, 1].some(e => Math.abs(depois[v.id][e] - depois[ref][e] - v.vaga[e] + antes[ref][e]) > 8)) falhas.push(`${k}: ${v.id} longe do contorno`);
      if (trocas.length) falhas.push(`${k}: ${v.id} trocou ${trocas.join(', ')}`);
    }
    expect(n).toBeGreaterThan(4);
    test.info().annotations.push({ type: 'arrastes', description: `${n} arrastes, ${falhas.length} falhas` });
    expect(falhas.filter(f => f.includes('longe')), 'fora do contorno').toEqual([]);
    expect(falhas.length, falhas.join('\n')).toBeLessThanOrEqual(limites.trocasPorSemente);
  });
