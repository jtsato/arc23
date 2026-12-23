// Funções comuns. Os testes usam a tela e o texto, como uma pessoa, e nunca o código interno da ferramenta.
import { test as base, expect } from 'playwright/test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
// onde está a ferramenta; por padrão, a pasta ao lado desta
export const FERRAMENTA = path.resolve(aqui, process.env.ARC23 || '../arc23');
export const ESTILOS = ['sketch', 'c4'];
export const DIRECOES = ['horizontal', 'vertical'];
export const MODELOS = fs.readdirSync(path.join(aqui, 'modelos')).map(f => f.replace(/\.arc$/, '')).sort();
export const caminhoModelo = nome => path.join(aqui, 'modelos', nome + '.arc');
export const modelo = nome => fs.readFileSync(caminhoModelo(nome), 'utf8');
export const limites = JSON.parse(fs.readFileSync(path.join(aqui, 'limites.json'), 'utf8'));
export const pastaNova = () => fs.mkdtempSync(path.join(os.tmpdir(), 'arc23-'));

export const cli = (...args) => spawnSync(process.execPath, [path.join(FERRAMENTA, 'cli.js'), ...args], { encoding: 'utf8' });
export function gera(arquivo, estilo, direcao = 'auto') {
  const pasta = pastaNova(), r = cli(arquivo, pasta, '--style', estilo, '--direction', direcao);
  if (r.status) throw new Error(r.stderr);
  return Object.fromEntries(fs.readdirSync(pasta).sort().map(f => [f, fs.readFileSync(path.join(pasta, f), 'utf8')]));
}

// números sorteados sempre iguais, para uma falha poder ser repetida
export const sorteio = semente => { let s = semente * 7919 + 1; return n => { s = (s * 48271) % 2147483647; return s % n; }; };

export class Editor {
  constructor(page) { this.page = page; this.sv = page.locator('#sv'); this.codigo = page.locator('#src'); this.painel = page.getByRole('form', { name: 'Properties' }); this.aviso = page.locator('#tt'); this.estado = page.locator('#st'); }
  async abre(texto, { estilo = 'sketch', url } = {}) {
    await this.page.goto(url || pathToFileURL(path.join(FERRAMENTA, 'editor.html')).href);
    await this.botao(estilo === 'c4' ? 'C4' : 'Sketch').click();
    if (texto !== undefined) await this.escreve(texto);
    return this;
  }
  botao(nome) { return this.page.getByRole('button', { name: nome, exact: true }); }
  async escreve(t) { await this.codigo.fill(t); await this.page.waitForTimeout(260); }
  texto() { return this.codigo.inputValue(); }
  async linhas(filtro) { return (await this.texto()).split('\n').map(l => l.trim()).filter(l => (filtro ? filtro.test(l) : l)); }
  dicas() { return this.linhas(/^(direction\b|[\w.]+ (below|above|right-of|left-of) )/); }
  caixa(titulo) { return this.sv.getByRole('button', { name: titulo, exact: true }); }
  seta(de, para) { return this.sv.locator(`.g[data-a="${de}"][data-b="${para}"]`); }
  async titulos() { return this.sv.getByRole('button').evaluateAll(l => l.map(n => n.getAttribute('aria-label')).sort()); }
  async nivel() { return (await this.page.getByRole('navigation', { name: 'Levels' }).getByRole('button').allInnerTexts()).join(' > '); }
  // um ponto dentro de qualquer forma, longe dos cantos e do botão de abrir
  async ponto(titulo) { let b; await expect.poll(async () => (b = await this.caixa(titulo).boundingBox())).toBeTruthy(); return { position: { x: b.width * 0.2, y: b.height * 0.55 } }; }
  async entra(titulo) { await this.caixa(titulo).dblclick(await this.ponto(titulo)); await expect(this.page.getByRole('navigation', { name: 'Levels' }).getByRole('button').last()).toHaveText(titulo); }
  async escolhe(titulo) { await this.caixa(titulo).click(await this.ponto(titulo)); await expect(this.painel).toBeVisible(); }
  async escolheSeta(de, para) { const p = await this.seta(de, para).locator('.hp').evaluate(h => { const q = h.getPointAtLength(h.getTotalLength() * 0.12).matrixTransform(h.getScreenCTM()); return [q.x, q.y]; }); await this.page.mouse.click(...p); await expect(this.painel.getByRole('heading', { name: 'Connection' })).toBeVisible(); }
  // esconder o código muda o tamanho do diagrama, que se redesenha logo depois
  async soDiagrama() { await this.botao('Hide code').click(); await this.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 50))))); }
  desfaz() { return this.botao('Undo').click(); }
  async menu(item) { await this.botao('Menu').click(); await this.page.getByRole('button', { name: item }).click(); }
  // moldura do sistema aberto, na tela
  moldura() { return this.sv.locator(':scope > rect').first().boundingBox(); }
  // arrasta até um ponto da tela; `antes` roda com a caixa no ar
  async arrasta(alvo, x, y, antes, { solta = true } = {}) {
    const b = await alvo.boundingBox();
    await this.page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.3);
    await this.page.mouse.down();
    await this.page.mouse.move(x, y, { steps: 6 });
    const r = antes && await antes();
    if (solta) await this.page.mouse.up();
    return r;
  }
  // lugar de cada caixa do estilo Esboço, em unidades do desenho
  lugares() { return this.sv.locator('.n:not(.pend)').evaluateAll(l => Object.fromEntries(l.map(n => { const r = n.querySelector('.hit'); return [n.dataset.id, [+r.getAttribute('x'), +r.getAttribute('y')]]; }))); }
}

// todo teste de tela falha se a página der algum erro
export const test = base.extend({
  editor: async ({ page }, use) => {
    const erros = [];
    page.on('pageerror', e => erros.push(e.message));
    page.on('console', m => m.type() === 'error' && erros.push(m.text()));
    await use(new Editor(page));
    expect(erros, 'erros na página').toEqual([]);
  },
});
export { expect };

// mede um SVG gerado: textos de seta, caixas e linhas, como aparecem no navegador
export const mede = (page, svg) => page.evaluate(svg => {
  document.body.innerHTML = svg.slice(svg.indexOf('<svg'));
  const s = document.querySelector('svg'), bb = e => { const b = e.getBBox(); return [b.x, b.y, b.x + b.width, b.y + b.height]; };
  const caixas = [...s.querySelectorAll('.n')].map(n => ({ id: n.dataset.id, b: [...n.querySelectorAll('rect,path,ellipse')].filter(e => !e.closest('g:not(.n)')).map(bb).reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]) }));
  const setas = [...s.querySelectorAll('.g')].map(g => {
    const p = [...g.querySelectorAll('path')].sort((a, b) => b.getTotalLength() - a.getTotalLength())[0], L = p.getTotalLength(), t = g.querySelector('text');
    return { a: g.dataset.a, b: g.dataset.b, pts: Array.from({ length: 60 }, (_, i) => { const q = p.getPointAtLength(L * i / 59); return [q.x, q.y]; }), txt: t && t.textContent.trim() ? bb(t) : null };
  });
  const bate = (a, b, m) => a[0] + m < b[2] && a[2] - m > b[0] && a[1] + m < b[3] && a[3] - m > b[1];
  const r = { textoSobreTexto: [], textoSobreCaixa: [], setaSobreCaixa: [], caixaSobreCaixa: [], foraDaImagem: [], cruzamentos: 0 };
  const [vx, vy, vw, vh] = s.getAttribute('viewBox').split(' ').map(Number), nome = e => `${e.a} > ${e.b}`;
  setas.forEach((e, i) => {
    if (e.txt) {
      setas.slice(0, i).forEach(f => f.txt && bate(e.txt, f.txt, 3) && r.textoSobreTexto.push(`${nome(e)} e ${nome(f)}`));
      caixas.forEach(c => bate(e.txt, c.b, 3) && r.textoSobreCaixa.push(`${nome(e)} em ${c.id}`));
      if (e.txt[0] < vx - 1 || e.txt[1] < vy - 1 || e.txt[2] > vx + vw + 1 || e.txt[3] > vy + vh + 1) r.foraDaImagem.push(nome(e));
    }
    caixas.forEach(c => c.id !== e.a && c.id !== e.b && e.pts.some(([x, y]) => x > c.b[0] + 3 && x < c.b[2] - 3 && y > c.b[1] + 3 && y < c.b[3] - 3) && r.setaSobreCaixa.push(`${nome(e)} em ${c.id}`));
    const lado = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    setas.slice(0, i).forEach(f => { for (let m = 1; m < 60; m++) for (let n = 1; n < 60; n++) { const [a, b, c, d] = [e.pts[m - 1], e.pts[m], f.pts[n - 1], f.pts[n]]; if (lado(a, b, c) * lado(a, b, d) < 0 && lado(c, d, a) * lado(c, d, b) < 0) r.cruzamentos++; } });
  });
  caixas.forEach((c, i) => caixas.slice(0, i).forEach(d => bate(c.b, d.b, 2) && r.caixaSobreCaixa.push(`${c.id} e ${d.id}`)));
  return r;
}, svg);
