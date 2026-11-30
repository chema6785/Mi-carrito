// Verificación rápida antes de cada commit: node check.mjs
// Comprueba la sintaxis del JS de la app y que los JSON son válidos. No cambia nada ni necesita dependencias.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = dirname(fileURLToPath(import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'micarrito-check-'));
let fallos = 0;
const ok = m => console.log('✓ ' + m), mal = m => { fallos++; console.error('✗ ' + m); };

// node --check sobre un archivo; los errores salen con la línea del archivo comprobado
const nodeCheck = (file, nombre, desfase = 0) => {
  const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (r.status === 0) return ok(nombre);
  // pasa la línea del archivo temporal a la línea real del HTML
  const tx = (r.stderr || '').replace(new RegExp(file.replace(/[\\.]/g, '\\$&') + ':(\\d+)', 'g'), (_, n) => nombre + ':' + (+n + desfase));
  mal(nombre + '\n' + tx.trim());
};

// scripts en línea de un HTML (los <script src> se saltan: son vendored)
const scriptsHtml = rel => {
  const html = readFileSync(join(root, rel), 'utf8');
  const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi;
  let m, i = 0, n = 0;
  while ((m = re.exec(html))) {
    if (/\ssrc\s*=/.test(m[1] || '') || !m[2].trim()) continue;
    const inicio = m.index + m[0].indexOf('>') + 1;
    const desfase = html.slice(0, inicio).split('\n').length - 1; // línea 1 del script = línea real
    const f = join(tmp, rel.replace(/\W/g, '_') + '_' + i++ + '.cjs');
    writeFileSync(f, m[2]);
    nodeCheck(f, rel, desfase); n++;
  }
  if (!n) mal(rel + ': no se ha encontrado ningún <script> en línea');
};

const json = rel => {
  try { JSON.parse(readFileSync(join(root, rel), 'utf8')); ok(rel); }
  catch (e) { mal(rel + ': ' + e.message); }
};

try {
  scriptsHtml('www/index.html');
  scriptsHtml('www/login.html');
  nodeCheck(join(root, 'www/sw.js'), 'www/sw.js');
  json('capacitor.config.json');
  json('www/manifest.json');
} finally { rmSync(tmp, { recursive: true, force: true }); }

if (fallos) { console.error(`\n${fallos} fallo(s). No hagas commit hasta arreglarlo.`); process.exit(1); }
console.log('\nTodo correcto.');
