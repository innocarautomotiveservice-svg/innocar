/* Prueba el lector de chasis con fotos inventadas. Uso: node fotos-vin.js <desde> <cuantas> [nuevo|viejo] [salida.jsonl]   SEG=segundos máximos */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '../..'), desde = +process.argv[2] || 1, N = +process.argv[3] || 25, cual = process.argv[4] || 'nuevo', sal = process.argv[5], HILOS = +process.env.HILOS || 4, SEG = +process.env.SEG || 55;
const TIPO = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css' };
const viejo = "window.VIEJO=function(im){return new Promise(function(ok){var K=[0,1,2,3,4],hay='',t0=Date.now();(function sig(){var k=K.shift();if(k==null||(k>1&&hay)||Date.now()-t0>40000)return ok(hay);ocrLeer(vinCorte(im,k),function(r){if(!r)return sig();var v=vinDe(r);if(v&&(vinChk(v)||v===hay))return ok(v);if(v&&!hay)hay=v;sig()})})()})};";
const srv = http.createServer((q, s) => { const f = path.join(RAIZ, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(RAIZ)) return s.writeHead(403).end(); fs.readFile(f, (e, d) => { if (e) return s.writeHead(404).end(); if (/index\.html$/.test(f)) d = d.toString().replace('function vinHoja(', viejo + 'window.ocrLeer=ocrLeer;function vinHoja('); s.writeHead(200, { 'content-type': TIPO[path.extname(f)] || 'application/octet-stream' }).end(d); }); });
(async () => {
  await new Promise(k => srv.listen(0, k)); const M = {}, t0 = Date.now(), out = sal && fs.createWriteStream(sal, { flags: 'a' }); let sig = desde;
  await Promise.all([...Array(HILOS)].map(async () => {
    const b = await chromium.launch(), p = await (await b.newContext({ serviceWorkers: 'block' })).newPage(); await p.goto('http://localhost:' + srv.address().port + '/index.html'); for (const f of ['generador.js', 'gen-vin.js']) await p.addScriptTag({ path: path.join(__dirname, f) });
    while (sig < desde + N && Date.now() - t0 < SEG * 1000) {
      const s = sig++, r = await p.evaluate(async ([s, cual]) => { const D = GENVIN.datos(s), im = new Image(); im.src = GENVIN.foto(D); await im.decode(); const t = performance.now(); let q; if (cual === 'viejo') { const v = await VIEJO(im); q = v ? { v, seg: 1 } : null; } else q = await LECTOR.vin(im, ocrLeer); if (q) { delete q.trozo; if (!q.v) q = null; } return { s, v: D.v, chk: D.chk, sup: D.sup, luz: D.luz, q, ms: Math.round(performance.now() - t) }; }, [s, cual]);
      const ok = r.q && r.q.v === r.v; if (out) out.write(JSON.stringify(r) + '\n');
      for (const k of ['TODO', 'sup:' + r.sup, 'luz:' + r.luz]) { const m = M[k] = M[k] || { fotos: 0, correctas: 0, comprobadas: 0, dudosa_bien: 0, dudosa_mal: 0, MAL_SIN_AVISO: 0, no_leyo: 0, ms: 0 }; m.fotos++; m.ms += r.ms; if (ok) m.correctas++; if (!r.q) m.no_leyo++; else { if (r.q.seg === 2 && ok) m.comprobadas++; if (r.q.seg === 0) m[ok ? 'dudosa_bien' : 'dudosa_mal']++; else if (!ok) m.MAL_SIN_AVISO++; } }
      if (!ok) console.log('#' + s, r.sup, r.luz, r.v, '->', r.q ? r.q.v + ' seg' + r.q.seg : 'nada');
    } await b.close();
  }));
  for (const k in M) M[k].ms = Math.round(M[k].ms / M[k].fotos); console.table(Object.fromEntries(Object.entries(M).sort())); srv.close(); if (out) out.end();
})();
