// Mapa de www/index.html: dónde empieza y acaba cada parte, para leer solo el trozo que hace falta.
// Uso: node mapa.mjs            → mapa completo (CSS, ventanas del HTML y secciones del JS)
//      node mapa.mjs ticket     → solo lo que contenga «ticket» (sin distinguir mayúsculas ni acentos)
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const lineas = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'www/index.html'), 'utf8').split('\n');
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const filtro = process.argv[2] ? norm(process.argv.slice(2).join(' ')) : '';
const sale = [];
const marca = (n, tx) => sale.push([n, tx]);

lineas.forEach((l, i) => {
  const n = i + 1;
  if (/<style>/.test(l)) marca(n, 'CSS <style>');
  else if (/<body/.test(l)) marca(n, 'HTML <body>: pantalla principal');
  else if (/^<script>/.test(l)) marca(n, 'JS <script>');
  let m = l.match(/<(?:div|section|nav)\b[^>]*\bid="(s[A-Z]\w*|listening|lightbox|scanner)"/);
  if (m) { // ventana: id + su título h2 si lo tiene en las líneas siguientes
    const h2 = lineas.slice(i, i + 4).join(' ').match(/<h2[^>]*>([^<]*)</);
    marca(n, `  ventana #${m[1]}${h2 && h2[1] ? ' «' + h2[1] + '»' : ''}`);
  }
  for (m of l.matchAll(/\/\* ---- (.+?) ---- \*\//g)) marca(n, '  § ' + m[1]);
});

// cada entrada acaba donde empieza la siguiente
const total = lineas.length;
const filas = sale.map(([n, tx], k) => [n, (sale[k + 1]?.[0] ?? total + 1) - 1, tx])
  .filter(([, , tx]) => !filtro || norm(tx).includes(filtro));
for (const [a, b, tx] of filas) console.log(`${String(a).padStart(5)}-${String(b).padEnd(5)} ${tx}`);
if (!filas.length) console.log('Nada coincide. Prueba con: node mapa.mjs');
else if (!filtro) console.log(`\n${total} líneas. Las líneas del JS son muy largas: lee rangos cortos (limit 20-40).`);
