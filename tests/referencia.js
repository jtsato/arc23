// Imagens de referência: rode `npm run referencia` quando o desenho mudar de propósito e revise a diferença no commit.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gera, caminhoModelo, MODELOS, ESTILOS } from './apoio.js';

export const PASTA = path.join(path.dirname(fileURLToPath(import.meta.url)), 'referencia');
// a fonte embutida sai, para os arquivos ficarem pequenos; e uma diferença de menos de meio ponto não conta
const semFonte = s => s.replace(/<style>@font-face[\s\S]*?<\/style>/, '');
export const normaliza = s => semFonte(s).replace(/-?\d+\.\d+/g, n => String(Math.round(+n * 2) / 2)).replace(/\r\n/g, '\n');
export const referencias = nome => Object.fromEntries(ESTILOS.flatMap(e => Object.entries(gera(caminhoModelo(nome), e)).map(([f, s]) => [path.join(nome, e, f), semFonte(s)])));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  fs.rmSync(PASTA, { recursive: true, force: true }); let n = 0;
  for (const m of MODELOS) for (const [f, s] of Object.entries(referencias(m))) { const p = path.join(PASTA, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); n++; }
  console.log(`${n} imagens de referência gravadas`);
}
