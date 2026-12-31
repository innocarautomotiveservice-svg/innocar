/* Un millón de cotizaciones inventadas pasando por el código real que interpreta y comprueba (sin dibujar la imagen:
   se simulan los errores del OCR). Uso: node millon.js [cuantas] [desde] */
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads'), HILOS = 4;
const CONF = { 0: 'OO8D6', 1: 'I7l', 2: 'Z7', 3: '88B', 4: 'A9', 5: 'S6S', 6: '8b5', 7: '12?', 8: '3B06', 9: '04g', $: '5S8§', '.': ', ', O: '0Q', S: '5', B: '8', I: '1l', a: 'eo', e: 'co', o: 'ec', l: '1I', i: 'l', t: 'f', r: 'n', n: 'r' };
function filas(D, G) {
  const P = n => D.peso + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'), r = D.r, F = [], put = (y, ...c) => F.push({ y, c }), pl = D.plant; let y = 100;
  if (pl === 'web' || pl === 'simple') { D.it.forEach(i => { i.q = 1; i.tot = i.pu; }); D.suma = D.it.reduce((s, i) => s + i.pu, 0); }
  if (/chat/.test(pl)) { put(40, [150, D.prov]); put(80, [150, 'en línea']); y = 200; put(y, [60, 'Hola, te cotizo:']); y += 60; D.it.forEach(i => { put(y, [60, i.n + (i.q > 1 ? ' x' + i.q : '') + ' $' + P(i.pu).replace(/\$\s?/, '') + (i.q > 1 ? ' c/u' : '')]); y += 60; }); return F; }
  if (pl === 'web') { put(60, [50, D.prov]); y = 180; D.it.forEach(i => { put(y, [240, i.n]); put(y + 45, [240, 'SKU: ' + i.cod]); put(y + 100, [240, '$' + P(i.pu).replace(/\$\s?/, '')]); y += 230; }); return F; }
  if (pl === 'boleta') { put(60, [200, D.prov]); y = 170; D.it.forEach(i => { put(y, [30, i.n.toUpperCase()]); put(y + 32, [60, i.q + ' x ' + P(i.pu)], [470, P(i.tot)]); y += 78; }); put(y + 20, [30, 'TOTAL'], [430, P(D.suma)]); return F; }
  put(80, [60, D.prov], [900, 'COTIZACION N° 4512']); put(118, [60, 'RUT: 76.123.456-7'], [900, 'Fecha: 14/11/2026']); y = 280;
  put(y, ...(pl === 'simple' ? [[60, 'Descripción'], [1100, 'Precio']] : [[60, 'Código'], [270, 'Descripción'], [760, 'Cant.'], [890, 'P. Unit.'], [1100, 'Total']])); y += 46; const u = r() < .3 ? ',00' : '';
  D.it.forEach(i => { put(y, ...(pl === 'tabla' ? [[60, i.cod], [270, i.n], [780, i.q + u], [890, P(i.pu)], [1090, P(i.tot)]] : pl === 'cantprimero' ? [[90, i.q + u], [160, i.n], [860, P(i.pu)], [1090, P(i.tot)]] : pl === 'descuento' ? [[60, i.cod], [240, i.n], [720, i.q + u], [810, P(i.pu)], [970, i.d + '%'], [1090, P(i.tot)]] : [[60, i.n], [1090, P(i.tot)]])); y += 46; });
  y += 30; const pie = pl === 'simple' && r() < .5 ? [] : D.conIva ? [['Neto', D.suma], ['IVA 19%', D.iva = Math.round(D.suma * .19)], ['Total', D.suma + D.iva]] : [['TOTAL', D.suma]]; pie.forEach(p => { put(y, [880, p[0]], [1070, P(p[1])]); y += 40; }); return F;
}
/* tres lecturas: dos del motor A y una del B. Dentro de un motor, un tercio de los errores se repite igual;
   entre motores se repite un décimo (la parte de la foto que está mala para cualquiera) */
function ensuciar(F, p, n, r) {
  const una = (t, q) => { let s = '', e = 0; for (const ch of t) { if (r() < q) { e++; const c = CONF[ch]; if (r() < .15) continue; s += c ? c[Math.floor(r() * c.length)] : ch; } else s += ch; } return [s, e]; };
  const pal = F.filter(() => r() > p * .1).map(f => ({ y: f.y, w: [].concat(...f.c.map(([x, t]) => { let px = x; return String(t).split(' ').map(w => { const o = { t: w, e: 0, x: px, w: w.length * 13 }; px += w.length * 13 + 10; return o; }); })) }));
  const capa = (B, q) => B.filter(() => r() > q * .4).map(f => ({ y: f.y, w: f.w.map(w => { const [s, e] = una(w.t, q); return { t: s, e: w.e + e, x: w.x, w: w.w }; }) })), foto = capa(pal, p * .1), A = capa(foto, p * .3), B = capa(foto, p * .3);
  return [B, A, A].slice(0, n).map((M, k) => ({ motor: k ? 1 : 2, lineas: M.filter(() => r() > p * .4).map(f => { const P = f.w.filter(() => r() > p * .15).map(w => { const [s, e] = una(w.t, p * .6), m = e + w.e; return { t: s, x: w.x, w: w.w, y: f.y + (r() - .5) * 6, h: 24, c: m ? (r() < .35 ? 80 + r() * 16 : 30 + r() * 50) : 84 + r() * 13 }; }).filter(w => w.t); return { t: P.map(w => w.t).join(' '), x: 0, y: f.y, w: 1200, h: 28, p: P }; }).filter(l => l.p.length) }));
}
if (isMainThread) {
  const N = +process.argv[2] || 100000, D0 = +process.argv[3] || 1e7, M = {}, t0 = Date.now(); let fin = 0, ej = []; const paso = Math.ceil(N / HILOS);
  for (let h = 0; h < HILOS; h++) new Worker(__filename, { workerData: [D0 + h * paso, D0 + Math.min(N, (h + 1) * paso)] }).on('error', e => { console.error(e); process.exit(1); }).on('message', ([m, e]) => {
    for (const k in m) { M[k] = M[k] || {}; for (const c in m[k]) M[k][c] = (M[k][c] || 0) + m[k][c]; } ej = ej.concat(e);
    if (++fin === HILOS) { console.table(Object.fromEntries(Object.entries(M).sort())); ej.slice(0, 40).forEach(x => console.log(x)); const T = M.TODO; console.log('\nLíneas dadas por seguras que estaban malas: ' + T.MAL_SIN_AVISO + ' de ' + T.seguras + ' (' + (100 * T.MAL_SIN_AVISO / T.seguras).toFixed(4) + '%) · comprobadas con matemática y malas: ' + T.MAL_COMPROBADO + ' de ' + T.comprobadas + ' (' + (100 * T.MAL_COMPROBADO / T.comprobadas).toFixed(4) + '%) · ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s'); }
  });
} else {
  const G = require('./generador.js'), K = require('./nucleo.js'); globalThis.norm = K.norm; const comparar = require('./evaluar.js'), M = {}, ej = [], [a, b] = workerData, NIV = [0, .003, .015, .05, .12];
  for (let s = a; s < b; s++) {
    const nv = s % 5, D = G.datos(s), F = filas(D, G), r = G.azar(s ^ 0x5bd1e995), L = ensuciar(F, NIV[nv], 3, r).map(q => { const l = K.cotParse(q); l.motor = q.motor; return l; }); let o = K.LECTOR.fundir(L.slice(0, 2)); if (!K.LECTOR.listo(o)) o = K.LECTOR.fundir(L);
    const R = comparar(D, o, nv); for (const k of ['TODO', 'nivel ' + nv, 'p:' + D.plant]) { const m = M[k] = M[k] || { cotiz: 0, perfectas: 0, lineas: 0, bien: 0, mal_avisado: 0, MAL_SIN_AVISO: 0, falta_avisada: 0, FALTA_SIN_AVISO: 0, sobra: 0, SOBRA_SIN_AVISO: 0, seguras: 0, comprobadas: 0, MAL_COMPROBADO: 0 }; m.cotiz++; for (const c in R) if (c in m && c !== 'cotiz') m[c] += +R[c]; }
    if (ej.length < 12) { const t = R.det.filter(d => /^MAL|SEG$/.test(d) || (nv < 1 && /FALTA|SOBRA|mal|dudosa/.test(d))); if (t.length) ej.push('#' + s + ' n' + nv + ' ' + D.plant + (o.cuadra ? ' [cuadra] ' : ' ') + t.join(' | ')); }
  }
  parentPort.postMessage([M, ej]);
}
