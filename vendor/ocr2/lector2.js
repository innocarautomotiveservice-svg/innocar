/* Hilo aparte: encuentra los renglones de texto (det.onnx) y los lee (rec.onnx). */
'use strict';
importScripts('ort.wasm.min.js');
ort.env.wasm.wasmPaths = new URL('./', self.location.href).href; ort.env.wasm.numThreads = self.crossOriginIsolated ? 2 : 1;
var L = "\u0000!\"#$%&'()*+,-./:;<=>?@[]_|0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz°º¿ÁÉÍÑÓ×ÚÜáéíñóúü–• ", DET, REC, listo = Promise.all(['det.onnx', 'rec.onnx'].map(function (u) { return fetch(new URL(u, self.location.href)).then(function (r) { if (!r.ok) throw Error(u + ' ' + r.status); return r.arrayBuffer(); }).then(function (b) { return ort.InferenceSession.create(new Uint8Array(b), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }); }); })).then(function (s) { DET = s[0]; REC = s[1]; });
listo.catch(function () {});

/* recorta y cambia de tamaño (promediando al achicar) → [-1, 1] en 3 canales */
function muestra(px, W, H, x0, y0, x1, y1, w, h, ancho) {
  var o = new Float32Array(3 * h * ancho), sx = (x1 - x0) / w, sy = (y1 - y0) / h, nx = Math.max(1, Math.round(sx)), ny = Math.max(1, Math.round(sy)), n = nx * ny, x, y, i, j, c, N = h * ancho;
  for (y = 0; y < h; y++)for (x = 0; x < w; x++) {
    var s0 = 0, s1 = 0, s2 = 0; for (j = 0; j < ny; j++) {
      var fy = y0 + (y + (j + .5) / ny) * sy - .5; fy = fy < 0 ? 0 : fy > H - 1 ? H - 1 : fy; var a = fy | 0, v = fy - a, b = a + 1 < H ? a + 1 : a; for (i = 0; i < nx; i++) {
        var fx = x0 + (x + (i + .5) / nx) * sx - .5; fx = fx < 0 ? 0 : fx > W - 1 ? W - 1 : fx; var p = fx | 0, u = fx - p, q = p + 1 < W ? p + 1 : p, k0 = (a * W + p) * 4, k1 = (a * W + q) * 4, k2 = (b * W + p) * 4, k3 = (b * W + q) * 4, w0 = (1 - u) * (1 - v), w1 = u * (1 - v), w2 = (1 - u) * v, w3 = u * v;
        s0 += px[k0] * w0 + px[k1] * w1 + px[k2] * w2 + px[k3] * w3; s1 += px[k0 + 1] * w0 + px[k1 + 1] * w1 + px[k2 + 1] * w2 + px[k3 + 1] * w3; s2 += px[k0 + 2] * w0 + px[k1 + 2] * w1 + px[k2 + 2] * w2 + px[k3 + 2] * w3;
      }
    }
    c = y * ancho + x; o[c] = s2 / n / 127.5 - 1; o[N + c] = s1 / n / 127.5 - 1; o[2 * N + c] = s0 / n / 127.5 - 1;
  } return o;
}
function manchas(P, w, h) { /* zonas con texto → cajas */
  var v = new Uint8Array(w * h), pila = [], C = [], i, k; for (i = 0; i < P.length; i++) { if (v[i] || P[i] <= .3) continue; var x0 = w, x1 = 0, y0 = h, y1 = 0, n = 0, s = 0; pila.push(i); v[i] = 1; while (pila.length) { k = pila.pop(); var x = k % w, y = (k - x) / w; n++; s += P[k]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x > 0 && !v[k - 1] && P[k - 1] > .3) { v[k - 1] = 1; pila.push(k - 1); } if (x < w - 1 && !v[k + 1] && P[k + 1] > .3) { v[k + 1] = 1; pila.push(k + 1); } if (y > 0 && !v[k - w] && P[k - w] > .3) { v[k - w] = 1; pila.push(k - w); } if (y < h - 1 && !v[k + w] && P[k + w] > .3) { v[k + w] = 1; pila.push(k + w); } }
    var bw = x1 - x0 + 1, bh = y1 - y0 + 1; if (bh < 3 || bw < 3 || s / n < .5) continue; var d = n * 1.6 / (2 * (bw + bh)); C.push([x0 - d, y0 - d, x1 + 1 + d, y1 + 1 + d]); } return C;
}
async function leer(px, W, H, kd) {
  await listo; var k = Math.min(kd || 1, 1920 / Math.max(W, H)); /* buscar los renglones no necesita tanta resolución como leerlos */ var w = Math.max(32, Math.round(W * k / 32) * 32), h = Math.max(32, Math.round(H * k / 32) * 32), r = await DET.run({ x: new ort.Tensor('float32', muestra(px, W, H, 0, 0, W, H, w, h, w), [1, 3, h, w]) }), P = r[DET.outputNames[0]].data;
  var C = manchas(P, w, h).map(function (c) { return [Math.max(0, c[0] * W / w), Math.max(0, c[1] * H / h), Math.min(W, c[2] * W / w), Math.min(H, c[3] * H / h)]; }).filter(function (c) { return c[2] - c[0] > 4 && c[3] - c[1] > 4; }).slice(0, 400), out = [];
  for (var i = 0; i < C.length; i++) {
    var c = C[i], cw = c[2] - c[0], ch = c[3] - c[1], an = Math.max(8, Math.min(2400, Math.ceil(48 * cw / ch))), tot = Math.max(160, Math.ceil(an / 8) * 8), y = await REC.run({ x: new ort.Tensor('float32', muestra(px, W, H, c[0], c[1], c[2], c[3], an, 48, tot), [1, 3, 48, tot]) }), S = y[REC.outputNames[0]], T = S.dims[1], K = S.dims[2], D = S.data, ant = 0, pal = [], act = null, esc = tot / T * cw / an, t, j;
    for (t = 0; t < T; t++) { var m = 0, mv = D[t * K]; for (j = 1; j < K; j++) if (D[t * K + j] > mv) { mv = D[t * K + j]; m = j; } if (m && m !== ant) { var l = L[m]; if (l === ' ') act = null; else { if (!act) { act = { t: '', x: c[0] + t * esc, y: c[1], h: ch, w: 0, c: 100 }; pal.push(act); } act.t += l; act.w = c[0] + (t + 1) * esc - act.x; act.c = Math.min(act.c, mv * 100); } } ant = m; }
    if (pal.length) out.push({ t: pal.map(function (q) { return q.t; }).join(' '), x: c[0], y: c[1], w: cw, h: ch, p: pal });
  }
  return { lineas: out, ancho: W, alto: H };
}
var cola = Promise.resolve();
self.onmessage = function (e) { var d = e.data; cola = cola.then(function () { return leer(new Uint8ClampedArray(d.px), d.w, d.h, d.det); }).then(function (r) { self.postMessage({ id: d.id, r: r }); }, function (x) { self.postMessage({ id: d.id, r: null, error: String(x) }); }); };
