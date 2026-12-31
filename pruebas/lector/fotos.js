/* Prueba el lector DE VERDAD (index.html + OCR) con fotos inventadas.
   Uso: node pruebas/lector/fotos.js <desde> <cuantas> [nivel 0-4|todos] [salida.jsonl] */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '../..'), desde = +process.argv[2] || 1, N = +process.argv[3] || 40, niv = process.argv[4] || 'todos', sal = process.argv[5], HILOS = +process.env.HILOS || 4;
const TIPO = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.gz': 'application/octet-stream', '.mjs': 'text/javascript', '.wasm': 'application/wasm' };
const srv = http.createServer((q, s) => { const f = path.join(RAIZ, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(RAIZ)) return s.writeHead(403).end(); fs.readFile(f, (e, d) => { if (e) return s.writeHead(404).end(); if (/index\.html$/.test(f)) d = d.toString().replace('idb(start);setTimeout(start,4000);', m => m + 'window.cotParse=cotParse;window.norm=norm;window.ocrLeer=ocrLeer;if(typeof cotLeerFoto==="function")window.cotLeerFoto=cotLeerFoto;'); s.writeHead(200, { 'content-type': TIPO[path.extname(f)] || 'application/octet-stream' }).end(d); }); });
(async () => {
  await new Promise(k => srv.listen(0, k)); const url = 'http://localhost:' + srv.address().port + '/index.html';
  const out = sal && fs.createWriteStream(sal, { flags: 'a' }), M = {}; let sig = desde, t0 = Date.now();
  const suma = (k, r) => { const m = M[k] = M[k] || { fotos: 0, perfectas: 0, lineas: 0, bien: 0, mal_avisado: 0, MAL_SIN_AVISO: 0, falta_avisada: 0, FALTA_SIN_AVISO: 0, sobra: 0, SOBRA_SIN_AVISO: 0, seguras: 0, comprobadas: 0, MAL_COMPROBADO: 0, rechazadas: 0, ms: 0 }; m.fotos++; for (const c in r) if (c in m) m[c] += +r[c]; };
  await Promise.all([...Array(HILOS)].map(async () => {
    const b = await chromium.launch(), p = await (await b.newContext({ serviceWorkers: 'block' })).newPage(); await p.goto(url); await p.addScriptTag({ path: path.join(__dirname, 'generador.js') }); await p.addScriptTag({ path: path.join(__dirname, 'evaluar.js') }); if (process.env.GRABA) await p.evaluate(() => { window.GRABA = 1; LECTOR.todo = 1; });
    while (sig < desde + N) { const s = sig++, lv = niv === 'todos' ? s % 5 : +niv; let r; try { r = await p.evaluate(([s, lv]) => EVAL(s, lv), [s, lv]); } catch (e) { console.error(s, String(e).slice(0, 300)); continue; } suma('nivel ' + lv, r); suma('TODO', r); suma('p:' + r.plant, r); if (out) out.write(JSON.stringify(r) + '\n'); }
    await b.close();
  }));
  for (const k in M) M[k].ms = Math.round(M[k].ms / M[k].fotos); console.table(Object.fromEntries(Object.entries(M).sort())); console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s'); srv.close(); if (out) out.end();
})();
