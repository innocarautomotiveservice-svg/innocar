/* INNOCAR: lector de cotizaciones en foto. Funciona en el mismo equipo, sin internet.
   1) limpia la foto (sombras, poco contraste, inclinación, modo oscuro, letra chica)
   2) la lee dos o tres veces, preparada de formas distintas
   3) comprueba: cantidad × precio = total de la línea, y suma = neto / total
   Un precio queda "seguro" solo si se pudo comprobar; el resto se marca para revisar. */
(function (G) {
  'use strict';
  function lienzo(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function gris(c) { var d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, g = new Uint8Array(c.width * c.height), i, j; for (i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8; return g; }

  /* fondo y tinta por zonas → texto negro parejo sobre blanco */
  function emparejar(g, W, H, lado, fuerza) {
    fuerza = fuerza || 330;
    var nx = Math.max(2, Math.round(W / lado)), ny = Math.max(2, Math.round(H / lado)), F = new Float32Array(nx * ny), T = new Float32Array(nx * ny), D = new Float32Array(nx * ny), i, j, x, y, k, h = new Uint32Array(256);
    for (j = 0; j < ny; j++)for (i = 0; i < nx; i++) {
      h.fill(0); var x0 = Math.max(0, Math.floor((i - .5) * W / nx)), x1 = Math.min(W, Math.ceil((i + 1.5) * W / nx)), y0 = Math.max(0, Math.floor((j - .5) * H / ny)), y1 = Math.min(H, Math.ceil((j + 1.5) * H / ny)), n = 0;
      for (y = y0; y < y1; y += 2)for (x = x0; x < x1; x += 2) { h[g[y * W + x]]++; n++; }
      var q = function (p) { var s = 0, v; for (v = 0; v < 256; v++) { s += h[v]; if (s >= n * p) return v; } return 255; }, med = q(.5), lo = q(.015), hi = q(.985); k = j * nx + i;
      F[k] = med; T[k] = med - lo; D[k] = hi - med;
    }
    /* contraste mínimo, para no inflar el ruido de zonas vacías */
    var orden = Array.prototype.slice.call(T).map(function (v, n) { return Math.max(v, D[n]); }).sort(function (a, b) { return a - b; }), piso = Math.max(14, grano(g, W, H) * 7, orden[Math.floor(orden.length * .8)] * .55), s = new Uint8Array(W * H);
    for (y = 0; y < H; y++) {
      var fy = Math.min(ny - 1.001, Math.max(0, (y + .5) * ny / H - .5)), a = Math.floor(fy), v = fy - a;
      for (x = 0; x < W; x++) {
        var fx = Math.min(nx - 1.001, Math.max(0, (x + .5) * nx / W - .5)), b = Math.floor(fx), u = fx - b, k0 = a * nx + b, p0 = (1 - u) * (1 - v), p1 = u * (1 - v), p2 = (1 - u) * v, p3 = u * v;
        var fo = F[k0] * p0 + F[k0 + 1] * p1 + F[k0 + nx] * p2 + F[k0 + nx + 1] * p3, ti = Math.max(piso, T[k0] * p0 + T[k0 + 1] * p1 + T[k0 + nx] * p2 + T[k0 + nx + 1] * p3), r = 255 + (fuerza - 235) * .63 - (fo - g[y * W + x]) * fuerza / ti; /* lo casi blanco pasa a blanco: borra el grano */
        s[y * W + x] = r < 0 ? 0 : r > 255 ? 255 : r;
      }
    }
    /* manchas grandes oscuras (mesa, borde de la hoja, sombra dura): no son letras */
    var I = new Float64Array((W + 1) * (H + 1)), R = Math.round(lado * .45), f; for (y = 0; y < H; y++)for (f = 0, x = 0; x < W; x++) { f += s[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + f; }
    var o = new Uint8Array(s); for (y = 0; y < H; y++)for (x = 0; x < W; x++) { if (s[y * W + x] === 255) continue; x0 = Math.max(0, x - R); x1 = Math.min(W, x + R); y0 = Math.max(0, y - R); y1 = Math.min(H, y + R); if (I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0] < 125 * (x1 - x0) * (y1 - y0)) o[y * W + x] = 255; }
    return o;
  }
  /* cuánto grano tiene la foto (diferencia típica entre píxeles vecinos) */
  function grano(g, W, H) { var h = new Uint32Array(256), n = 0, i, s = 0; for (i = W + 1; i < g.length - W - 1; i += 13) { h[Math.min(255, Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - W] - g[i + W]) >> 2)]++; n++; } for (i = 0; i < 256; i++) { s += h[i]; if (s > n * .6) return i; } return 0; }

  /* inclinación de la hoja: el ángulo en que los renglones quedan más marcados */
  function inclinacion(g, W, H) {
    var paso = Math.max(1, Math.round(Math.max(W, H) / 900)), P = [], x, y; for (y = 0; y < H; y += paso)for (x = 0; x < W; x += paso) { if (g[y * W + x] < 110) P.push(x / paso, y / paso); }
    if (P.length < 400) return 0; var salto = 2 * Math.max(1, Math.floor(P.length / 120000)), alto = Math.ceil(H / paso) + 400;
    var nota = function (a) { var t = Math.tan(a * Math.PI / 180), h = new Float32Array(alto), i, s = 0; for (i = 0; i < P.length; i += salto) { var q = Math.round(P[i + 1] - P[i] * t) + 200; if (q >= 0 && q < alto) h[q]++; } for (i = 1; i < alto; i++) s += (h[i] - h[i - 1]) * (h[i] - h[i - 1]); return s; };
    var m = 0, mv = nota(0) * 1.03, a; for (a = -9; a <= 9; a += .5) { var v = nota(a); if (v > mv) { mv = v; m = a; } } var c = m; for (a = c - .4; a <= c + .41; a += .1) { v = nota(a); if (v > mv) { mv = v; m = a; } } return Math.abs(m) < .15 ? 0 : m;
  }

  /* alto típico de las letras (mayúsculas y números), midiendo manchas de tinta sueltas */
  function altoLetra(s, W, H) {
    var v = new Uint8Array(W * H), pila = [], hs = [], i, k, x, y; for (i = 0; i < s.length; i++) { if (v[i] || s[i] > 120) continue; var x0 = W, x1 = 0, y0 = H, y1 = 0, n = 0; pila.push(i); v[i] = 1; while (pila.length) { k = pila.pop(); x = k % W; y = (k - x) / W; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x > 0 && !v[k - 1] && s[k - 1] <= 120) { v[k - 1] = 1; pila.push(k - 1); } if (x < W - 1 && !v[k + 1] && s[k + 1] <= 120) { v[k + 1] = 1; pila.push(k + 1); } if (y > 0 && !v[k - W] && s[k - W] <= 120) { v[k - W] = 1; pila.push(k - W); } if (y < H - 1 && !v[k + W] && s[k + W] <= 120) { v[k + W] = 1; pila.push(k + W); } }
      var h = y1 - y0 + 1, w = x1 - x0 + 1; if (h >= 5 && h < H / 12 && w < h * 12 && w > h * .25 && n > h * w * .15) hs.push(h); }
    if (hs.length < 25) return 0; hs.sort(function (a, b) { return a - b; }); return hs[Math.floor(hs.length * .7)];
  }
  function aLienzo(s, W, H) { var c = lienzo(W, H), x = c.getContext('2d'), I = x.createImageData(W, H), p = I.data, i, j; for (i = 0, j = 0; i < s.length; i++, j += 4) { p[j] = p[j + 1] = p[j + 2] = s[i]; p[j + 3] = 255; } x.putImageData(I, 0, 0); return c; }
  /* suavizado 3×3 (quita grano) o realce (letra borrosa) */
  function filtro(s, W, H, realce) {
    var o = new Uint8Array(s), x, y; for (y = 1; y < H - 1; y++)for (x = 1; x < W - 1; x++) { var k = y * W + x, m = (s[k] * 4 + (s[k - 1] + s[k + 1] + s[k - W] + s[k + W]) * 2 + s[k - W - 1] + s[k - W + 1] + s[k + W - 1] + s[k + W + 1]) / 16, v = realce ? s[k] + (s[k] - m) * realce : m; o[k] = v < 0 ? 0 : v > 255 ? 255 : v; } return o;
  }

  var MODOS = [{ suave: 0, fuerza: 235 }, { suave: 1, fuerza: 330 }, { suave: 2, fuerza: 280, realce: 1.2 }];
  /* devuelve una función que entrega la foto lista para leer, a la escala pedida */
  function preparar(im) {
    var W0 = im.naturalWidth || im.width, H0 = im.naturalHeight || im.height, k = Math.min(1, 2600 / Math.max(W0, H0)), b = lienzo(W0 * k, H0 * k), x = b.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, b.width, b.height);
    var g = gris(b), h = new Uint32Array(256), i, s = 0, med = 0; for (i = 0; i < g.length; i += 7) h[g[i]]++; for (i = 0; i < 256; i++) { s += h[i]; if (s >= g.length / 14) { med = i; break; } }
    var cl = 0, os = 0; for (i = 0; i < 256; i++) { if (i > med + 45) cl += h[i]; if (i < med - 45) os += h[i]; } var oscuro = med < 95 && cl > os * 1.5; if (oscuro) { x.globalCompositeOperation = 'difference'; x.fillStyle = '#fff'; x.fillRect(0, 0, b.width, b.height); x.globalCompositeOperation = 'source-over'; g = gris(b); }
    var lado = Math.max(40, Math.max(b.width, b.height) / 26), kc = Math.min(1, 1000 / Math.max(b.width, b.height)), ch = lienzo(b.width * kc, b.height * kc), zc = ch.getContext('2d', { willReadFrequently: true }); zc.imageSmoothingQuality = 'high'; zc.drawImage(b, 0, 0, ch.width, ch.height);
    var gc = filtro(gris(ch), ch.width, ch.height, 0), ang = inclinacion(emparejar(gc, ch.width, ch.height, Math.max(32, lado * kc)), ch.width, ch.height);
    if (ang) { var r = lienzo(b.width, b.height), y = r.getContext('2d', { willReadFrequently: true }); y.fillStyle = 'rgb(' + [oscuro ? 255 - med : med, oscuro ? 255 - med : med, oscuro ? 255 - med : med] + ')'; y.fillRect(0, 0, r.width, r.height); y.imageSmoothingQuality = 'high'; y.translate(b.width / 2, b.height / 2); y.rotate(-ang * Math.PI / 180); y.drawImage(b, -b.width / 2, -b.height / 2); b = r; }
    var f = function (esc, modo) { var c = lienzo(b.width * esc, b.height * esc), z = c.getContext('2d', { willReadFrequently: true }); z.imageSmoothingQuality = 'high'; z.drawImage(b, 0, 0, c.width, c.height); var a = gris(c); var o = MODOS[modo]; for (var q = 0; q < o.suave; q++) a = filtro(a, c.width, c.height, 0);  a = emparejar(a, c.width, c.height, lado * esc, o.fuerza); if (o.realce) a = filtro(a, c.width, c.height, o.realce); return aLienzo(a, c.width, c.height); };
    f.cruda = function (esc) { var c = lienzo(b.width * esc, b.height * esc), z = c.getContext('2d', { willReadFrequently: true }); z.imageSmoothingQuality = 'high'; z.drawImage(b, 0, 0, c.width, c.height); return c; };
    f.alto = altoLetra(emparejar(filtro(gris(b), b.width, b.height, 0), b.width, b.height, lado), b.width, b.height); f.w = b.width; f.h = b.height; f.base = b; f.ang = ang; f.oscuro = oscuro; return f;
  }

  /* === juntar las lecturas ===
     seg: 2 = comprobado con matemática · 1 = leído igual en todas las lecturas · 0 = revisar */
  function mas(l, f) { /* el valor más repetido, cuántas veces y cuántos valores distintos hay */
    var c = {}, m = null; l.forEach(function (x) { var k = f(x); c[k] = (c[k] || 0) + 1; if (m === null || c[k] > c[m]) m = k; }); return { v: m, n: m === null ? 0 : c[m], d: Object.keys(c).length }; }
  function tot(x) { return x.tot || x.pu * x.q; }
  /* ¿la suma de las líneas calza con el neto, el total o el total con IVA? */
  function calza(suma, P, tol) { return P.some(function (p) { var con = function (a, b, t) { return Math.abs(a - b) <= t; }; return [p.neto, p.neto2].some(function (v) { return v && con(v, suma, tol); }) || [p.total, p.total2].some(function (v) { return v && (con(v, suma, tol) || con(v, suma * 1.19, tol + 1)); }) || (p.iva && !p.neto && suma > 20000 && con(p.iva, suma * .19, tol)); }); }

  function fundir(lect) {
    var n = lect.length, dosMot = lect.some(function (l) { return l.motor === 2; }) && lect.some(function (l) { return l.motor === 1; }), G2 = [], alto = 30, hs = []; lect.forEach(function (l) { l.forEach(function (x) { if (x.h) hs.push(x.h); }); }); hs.sort(function (a, b) { return a - b; }); if (hs.length) alto = hs[hs.length >> 1];
    lect.forEach(function (l, p) { l.forEach(function (x) { x.p = p; x.m = l.motor || 1; var g = null, d = alto * .75; G2.forEach(function (c) { var e = Math.abs(c.y - x.y); if (e < d && !c.l.some(function (o) { return o.p === p; })) { d = e; g = c; } }); if (g) { g.l.push(x); g.y = g.l.reduce(function (s, o) { return s + o.y; }, 0) / g.l.length; } else G2.push({ y: x.y, l: [x] }); }); });
    G2.sort(function (a, b) { return a.y - b.y; });
    var pies = lect.map(function (l) { return l.pie || {}; }), conPeso = 0, todos = 0; lect.forEach(function (l) { l.forEach(function (x) { todos++; if (x.peso) conPeso++; }); }); var usaPeso = conPeso > todos * .5, dosCol = 0; lect.forEach(function (l) { l.forEach(function (x) { if (x.na > 1) dosCol++; }); }); dosCol = dosCol > todos * .5;
    G2.forEach(function (g) {
      var ar = g.l.filter(function (x) { return x.ari; }), V = ar.length ? ar : g.l, clave = function (x) { return x.q + '|' + x.pu + '|' + tot(x); }, m = mas(V, clave), e = V.filter(function (x) { return clave(x) === m.v; }).sort(function (a, b) { return (b.c || 0) - (a.c || 0); })[0];
      g.op = {}; g.l.forEach(function (x) { if (!g.op[clave(x)]) g.op[clave(x)] = x; if (x.dq) { var z = {}, k; for (k in x) z[k] = x[k]; z.q = x.xq; z.tot = 0; g.op[clave(z)] = z; } if (x.alt && usaPeso && !x.ari) { var u = {}, w; for (w in x) u[w] = x[w]; u.pu = x.alt; u.tot = 0; u.raro = 0; g.op[clave(u)] = u; } }); g.e = e; g.por = '';
      /* las demás líneas traen $ y esta no, y parte con 5 u 8: lo más probable es que ese número sea el signo $ */
      if (usaPeso && e.alt && e.q === 1 && !V.some(function (x) { return x.peso; })) { var ne = {}, kk; for (kk in e) ne[kk] = e[kk]; ne.pu = e.alt; ne.tot = e.tot ? e.alt : 0; ne.ari = 0; g.e = ne; g.op[clave(ne)] = ne; }
      var iguales = g.l.filter(function (x) { return x.pu === e.pu && x.q === e.q; }), conf = Math.max.apply(null, iguales.map(function (x) { return x.c == null ? 90 : x.c; }));
      g.manca = dosCol && !ar.length && e.na < 2; /* la tabla trae precio y total, y aquí se ve uno solo */
      if (ar.length) g.seg = mas(ar, clave).d === 1 && (!usaPeso || ar.some(function (x) { return x.peso; }) || e.q > 1) ? (e.q > 1 || ar.length > 1 ? 2 : g.l.length > 1 ? 0 : 1) : 0;
      else g.seg = !g.manca && !e.dq && !e.raro && iguales.length >= 2 && (dosMot ? mas(iguales, function (x) { return x.m; }).d === 2 && iguales.length >= g.l.length - (n > 2 ? 1 : 0) : iguales.length === g.l.length) && conf >= (dosMot ? 60 : 80) && (!usaPeso || iguales.some(function (x) { return x.peso; })) ? 1 : 0;
      if (!g.seg) g.por = e.dq ? '¿El precio es por unidad o por todo?' : g.manca ? 'Falta leer un número de esta línea' : e.raro === 2 ? 'Hay un número que no se lee bien' : e.raro ? 'La cantidad y el precio no calzan' : iguales.length < 2 || iguales.length < g.l.length ? 'Se leyó distinto en cada intento' : 'El número no se ve bien';
    });
    /* prueba de la suma: vale para todas las líneas a la vez, y elige entre lecturas dudosas */
    var haypie = pies.some(function (p) { return p.neto || p.total; }), suma = function (l) { return l.reduce(function (s, x) { return s + tot(x); }, 0); }, act = G2.map(function (g) { return g.e; }), ok = false, casi = false;
    if (haypie && G2.length) {
      casi = calza(suma(act), pies, Math.max(2, G2.length)); /* centavos redondeados: no avisa, pero tampoco lo da por comprobado */
      if (calza(suma(act), pies, 1)) ok = true;
      else {
        var dud = []; G2.forEach(function (g, i) { var o = Object.keys(g.op).map(function (k) { return g.op[k]; }); if (g.l.length < n) o.push(null); if (o.length > 1) dud.push({ i: i, o: o }); }); dud = dud.slice(0, 9);
        var sol = [], tr = 0; (function f(j, a) { if (sol.length > 1 || ++tr > 6000) return; if (j === dud.length) { var v = a.filter(Boolean); if (v.length && calza(suma(v), pies, 1)) sol.push(a.slice()); return; } dud[j].o.forEach(function (o) { var b = a.slice(); b[dud[j].i] = o; f(j + 1, b); }); })(0, act);
        if (sol.length === 1) { ok = true; act = sol[0]; }
      }
    }
    var out = []; G2.forEach(function (g, i) {
      var e = act[i]; if (!e) return; var x = {}, k; for (k in e) x[k] = e[k]; x.seg = ok && (e.na > 1 ? e.ari : !g.manca && !g.l.some(function (o) { return o.raro || o.na > 1; })) && e.raro !== 2 ? (e.ari || g.l.filter(function (o) { return tot(o) === tot(e); }).length > 1 ? 2 : 1) : !ok && !casi && haypie && g.seg < 2 ? 0 : g.seg; if (!ok && !casi && haypie && !x.seg && !g.por) g.por = 'La suma no calza con el total'; if (ok && !x.seg) g.por = 'El total calza, pero revisa la cantidad'; x.por = x.seg ? '' : g.por; x.y = g.y;
      /* nombre y código: lo que más se repite; si el código cambia de una lectura a otra, avisa */
      var co = g.l.filter(function (o) { return o.cod; }), mc = mas(co, function (o) { return o.cod; }); if (co.length) { x.cod = mc.v; x.dcod = mc.n < 2 || mc.d > 1; } var mn = mas(g.l, function (o) { return o.n; }); x.n = mn.n > 1 ? mn.v : g.l.slice().sort(function (a, b) { return b.m - a.m || (b.cn || 0) - (a.cn || 0); })[0].n; out.push(x);
    });
    /* visto en una sola lectura y sin comprobar: basura del fondo o línea muy borrosa */
    out.cuadra = ok; out.nuevo = true; out.haypie = haypie;
    var sr = Math.min.apply(null, lect.map(function (l) { return l.sinPrecio || 0; })); out.aviso = !ok && !casi && haypie ? 'La suma no calza con el total de la cotización: puede faltar un repuesto.' : !ok && (sr || lect.some(function (l) { return l.length !== out.length; })) ? 'Puede faltar algún repuesto: compara con la foto.' : '';
    /* un hueco del alto de una línea entre repuestos parejos: probablemente falta uno */
    if (!out.aviso && !ok && out.length > 3) { var hu = [], q; for (q = 1; q < out.length; q++) hu.push(out[q].y - out[q - 1].y); var me = hu.slice().sort(function (a, b) { return a - b; })[hu.length >> 1]; if (hu.some(function (v) { return v > me * 1.7; }) && hu.filter(function (v) { return Math.abs(v - me) < me * .2; }).length >= hu.length * .6) out.aviso = 'Puede faltar algún repuesto: compara con la foto.'; }
    out.prov = (lect.filter(function (l) { return l.prov; })[0] || {}).prov || ''; return out;
  }

  /* con dos lecturas basta si todo quedó comprobado */
  function listo(o) { return !!o.length && !o.aviso && o.every(function (x) { return x.seg && !x.dcod; }); }

  /* === segundo motor (vendor/ocr2). Si el equipo no puede cargarlo, se sigue solo con el primero === */
  var hilo = null, esp = {}, nid = 0, muerto = false;
  function motor2(c) {
    if (muerto || typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') return Promise.resolve(null);
    return new Promise(function (ok) {
      try {
        if (!hilo) { hilo = new Worker(new URL('vendor/ocr2/lector2.js', location.href).href); hilo.onmessage = function (e) { var f = esp[e.data.id]; delete esp[e.data.id]; if (e.data.error) { console.warn('lector 2:', e.data.error); matar(); } if (f) f(e.data.r); }; hilo.onerror = function () { matar(); }; }
        var id = ++nid, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data; esp[id] = ok; setTimeout(function () { if (esp[id]) { delete esp[id]; ok(null); } }, 120000); hilo.postMessage({ id: id, det: G.LECTOR.det, px: d.buffer, w: c.width, h: c.height }, [d.buffer]);
      } catch (e) { matar(); ok(null); }
    });
  }
  function matar() { muerto = true; setTimeout(function () { muerto = false; }, 60000); try { hilo && hilo.terminate(); } catch (e) {} hilo = null; for (var k in esp) { var f = esp[k]; delete esp[k]; f(null); } }

  function leer(im, ocr, parse) {
    var f = preparar(im), L = [], todo = G.LECTOR.todo, area = Math.sqrt(4.5e6 / (f.w * f.h));
    var anota = function (r, esc, mot) { if (!r || !r.lineas) return; r.lineas.forEach(function (l) { l.x /= esc; l.y /= esc; l.w /= esc; l.h /= esc; (l.p || []).forEach(function (w) { w.x /= esc; w.y /= esc; w.w /= esc; w.h /= esc; }); }); r.motor = mot; var l = parse(r); l.motor = mot; l.r = r; L.push(l); };
    var uno = function (cap, modo) { var e = Math.max(.25, Math.min(f.alto ? cap / f.alto : 1.4, area)); return new Promise(function (ok) { ocr(f(e, modo).toDataURL('image/jpeg', .92), ok); }).then(function (r) { anota(r, e, 1); }); };
    var dos = function (cap, modo) { var e = Math.max(.25, Math.min(f.alto ? cap / f.alto : 1, area)), c = modo < 0 ? f.cruda(e) : f(e, modo); return motor2(c).then(function (r) { anota(r, e, 2); }); };
    /* dos motores en paralelo; si algo no calza, una o dos lecturas más preparadas de otra forma */
    return Promise.all([dos(20, -1), uno(24, 0)]).then(function () { if (!todo && listo(fundir(L))) return; return (L.some(function (l) { return l.motor === 2; }) ? dos(26, 1) : uno(30, 1)).then(function () { if (!todo && (listo(fundir(L)) || L.some(function (l) { return l.motor === 2; }))) return; return uno(32, 2); }); })
      .then(function () { if (!L.length) return null; L.sort(function (a, b) { return b.motor - a.motor; }); var o = fundir(L); o.foto = f.base; o.lecturas = L; return o; });
  }
  /* === número de chasis (VIN): metal grabado, punteado, etiqueta, papel, con flash, a oscuras o girado === */
  var VT = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 }, VP = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
  /* el 9º carácter es un verificador calculado con los otros 16 (lo usan casi todas las marcas de América y China; Europa y Japón no siempre) */
  function vinChk(v) { var s = 0, i; for (i = 0; i < 17; i++) s += (VT[v[i]] || +v[i] || 0) * VP[i]; s %= 11; return (s === 10 ? 'X' : String(s)) === v[8]; }
  function vinForma(v) { var d = v.replace(/\D/g, '').length; return /^[A-HJ-NPR-Z0-9]{17}$/.test(v) && d >= 4 && d <= 15 && /[A-Z]/.test(v.slice(0, 3)) && /\d{3}$/.test(v) && !/(.)\1{5}/.test(v); }
  function vinLimpia(t) { return String(t).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\b(VIN|CHASIS|CHASSIS|NRO|NO|N|SERIE|NUMERO)\b\s*[°º.:\/#]*/g, ' ').replace(/[^A-Z0-9]/g, '').replace(/[OQ]/g, '0').replace(/I/g, '1'); }
  function vinDe(r) { /* candidatos de una lectura: cada renglón, y los trozos de un mismo renglón juntos */
    var L = (r && r.lineas) || [], T = [], C = {}; L.forEach(function (l) { T.push([l.t, l]); var f = L.filter(function (m) { return Math.abs((m.y + m.h / 2) - (l.y + l.h / 2)) < Math.min(l.h, m.h) * .6; }).sort(function (a, b) { return a.x - b.x; }); if (f.length > 1 && f[0] === l) T.push([f.map(function (m) { return m.t; }).join(' '), l]); });
    T.forEach(function (o) { var t = vinLimpia(o[0]), i, c = 100; if (t.length < 17 || t.length > 40) return; (o[1].p || []).forEach(function (w) { if (w.c != null) c = Math.min(c, w.c); }); for (i = 0; i + 17 <= t.length; i++) { var v = t.substr(i, 17); if (v.slice(11).replace(/\D/g, '').length < 3 || v.slice(13).replace(/\D/g, '').length < 2) continue; /* las 4 últimas son siempre números */ v = v.slice(0, 13) + v.slice(13).replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2').replace(/G/g, '6').replace(/D/g, '0').replace(/[LT]/g, '1').replace(/A/g, '4'); if (!vinForma(v)) continue; if (t.length > 19 && !vinChk(v) && i && i + 17 < t.length) continue; if (!C[v] || C[v].c < c) C[v] = { v: v, c: c, x: t.length === 17 ? 1 : 0, l: o[1] }; } });
    return Object.keys(C).map(function (k) { return C[k]; }).sort(function (a, b) { return (vinChk(b.v) ? 2 : 0) + b.x - (vinChk(a.v) ? 2 : 0) - a.x || b.c - a.c; }).slice(0, 3); }
  /* nivel 2 = verificador correcto y leído igual en dos preparaciones · 1 = leído igual dos veces, sin verificador · 0 = compáralo */
  function vinFunde(R) {
    var N = {}, m = null; R.forEach(function (l, i) { l.forEach(function (c, j) { var o = N[c.v] = N[c.v] || { v: c.v, n: 0, c: 0, ok: vinChk(c.v) }; o.n += j ? .3 : 1; o.c = Math.max(o.c, c.c); }); });
    var A = Object.keys(N).map(function (k) { return N[k]; }), pt = function (o) { return o.n * 2 + (o.ok ? 2.5 : 0) + o.c / 60; }; if (!A.length) return null; A.sort(function (a, b) { return pt(b) - pt(a); }); m = A[0];
    /* si ninguna lectura pasa el verificador, prueba mezclar las letras vistas en cada posición: si calza una sola mezcla, la propone (igual hay que mirarla) */
    if (!m.ok) { var pos = [], tot = 1, q; for (q = 0; q < 17; q++) { var ls = {}; A.forEach(function (o) { if (o.n >= 1 && difer(o.v, m.v) < 6) ls[o.v[q]] = 1; }); ls[m.v[q]] = 1; pos.push(Object.keys(ls)); tot *= pos[q].length; } if (tot > 1 && tot <= 64) { var S = ['']; pos.forEach(function (l) { var T = []; S.forEach(function (a) { l.forEach(function (b) { T.push(a + b); }); }); S = T; }); S = S.filter(vinChk); if (S.length === 1 && m.n < 2.9) { var cm = S[0], du0 = []; for (q = 0; q < 17; q++) if (pos[q].length > 1) du0.push(q); return { v: cm, ok: true, seg: 0, dud: du0, n: 1 }; } } }
    /* dónde difieren las lecturas: esas letras se muestran marcadas */
    var du = [], i; for (i = 0; i < 17; i++) if (A.some(function (o) { return o !== m && o.n >= 1 && o.v[i] !== m.v[i] && difer(o.v, m.v) < 5; })) du.push(i);
    var rival = A.some(function (o) { return o !== m && o.ok && o.n >= 1; }); return { v: m.v, ok: m.ok, seg: m.ok && m.n >= 1.9 && !rival ? 2 : m.n >= 1.9 && m.n >= (R.filter(function (l) { return l.length; }).length) - 1 && m.c > 60 && !A.some(function (o) { return o !== m && o.n >= m.n; }) ? 1 : 0, dud: du, n: m.n };
  }
  function difer(a, b) { var n = 0, i; for (i = 0; i < 17; i++) if (a[i] !== b[i]) n++; return n; }
  /* foto en 4 giros y 4 preparaciones: 0 tal cual con luz pareja, 1 relieve (marca hendida: brillo y sombra pasan a tinta), 2 emparejada, 3 invertida */
  function vinPrep(im, giro, modo, ang, zona, lado) {
    var W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, z = zona || [0, 0, W, H], k = Math.min(zona ? 4 : 2, (lado || 1500) / Math.max(z[2], z[3])), w = z[2] * k, h = z[3] * k, rot = giro % 180, c = lienzo(rot ? h : w, rot ? w : h), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.translate(c.width / 2, c.height / 2); x.rotate((giro + (ang || 0)) * Math.PI / 180); x.drawImage(im, z[0], z[1], z[2], z[3], -w / 2, -h / 2, w, h); x.setTransform(1, 0, 0, 1, 0, 0);
    var g = gris(c), CW = c.width, CH = c.height, i, v; if (modo === 2) return aLienzo(emparejar(filtro(g, CW, CH, 0), CW, CH, Math.max(40, CW / 22), 250), CW, CH);
    var ig = function (a) { var I = new Float64Array((CW + 1) * (CH + 1)), y, q, f; for (y = 0; y < CH; y++)for (f = 0, q = 0; q < CW; q++) { f += a[y * CW + q]; I[(y + 1) * (CW + 1) + q + 1] = I[y * (CW + 1) + q + 1] + f; } return I; }, med = function (I, R) { var o = new Float32Array(g.length), y, q; for (y = 0; y < CH; y++) { var y0 = Math.max(0, y - R), y1 = Math.min(CH, y + R + 1); for (q = 0; q < CW; q++) { var x0 = Math.max(0, q - R), x1 = Math.min(CW, q + R + 1); o[y * CW + q] = (I[y1 * (CW + 1) + x1] - I[y0 * (CW + 1) + x1] - I[y1 * (CW + 1) + x0] + I[y0 * (CW + 1) + x0]) / ((x1 - x0) * (y1 - y0)); } } return o; };
    var s = filtro(g, CW, CH, 0), R = Math.max(12, Math.round(CW / 32)), m = med(ig(s), R), d = new Float32Array(g.length); for (i = 0; i < d.length; i++) d[i] = Math.abs(s[i] - m[i]); var sd = med(ig(d), R * 2), o = new Uint8Array(g.length);
    for (i = 0; i < o.length; i++) { var e = (s[i] - m[i]) / (sd[i] + 2.5); v = modo === 1 || modo === 4 ? 235 - Math.max(0, Math.abs(e) - .5) * 75 : 135 + (modo === 3 ? -e : e) * 38; o[i] = v < 0 ? 0 : v > 255 ? 255 : v; } if (modo === 1 || modo === 4) o = filtro(o, CW, CH, 0); /* 4: une los puntos del grabado punteado */ if (modo === 4) for (v = 0; v < 4; v++) o = filtro(o, CW, CH, 0); return aLienzo(o, CW, CH);
  }
  function pedazo(c, z) { var k = Math.min(2, Math.max(1, 60 / z[3])), m = z[3] * .9, x = Math.max(0, z[0] - m), y = Math.max(0, z[1] - m * .6), w = Math.min(c.width - x, z[2] + m * 2), h = Math.min(c.height - y, z[3] + m * 1.2), o = lienzo(w * k, h * k), g = o.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, x, y, w, h, 0, 0, o.width, o.height); return o; }
  function leerVin(im, ocr) {
    var R = [], t0 = Date.now(), tope = 40000, buscar = [[0, 0], [0, 1], [180, 0], [90, 0], [270, 0], [0, 2], [180, 1], [90, 1], [270, 1], [0, 3]], zona = null, mejor = null, vistas = 0, dado = {}, giro = 0, res = null, uno = 0, trozo = null;
    var lee = function (c, m) { return m === 2 ? motor2(c) : new Promise(function (ok) { if (!ocr) return ok(null); ocr(c.toDataURL('image/jpeg', .92), ok); }); };
    /* mejor pista: un VIN completo, o el renglón que más se le parece (11 a 22 letras y números) */
    var pista = function (r) { var m = null, mp = 0; r.lineas.forEach(function (l) { var t = vinLimpia(l.t), d = t.replace(/\D/g, '').length, p = t.length < 11 || t.length > 24 || d < 4 || t.length - d < 3 ? 0 : 20 - Math.abs(17 - t.length); if (p > mp) { mp = p; m = l; } }); return m && { z: [m.x, m.y, m.w, m.h], p: mp }; };
    var fin = function () { res = vinFunde(R); if (res) res.trozo = trozo; return res; };
    /* 1) ubicar el número: distintos giros y preparaciones */
    var ubica = function () {
      if (!buscar.length || Date.now() - t0 > tope) { if (!mejor) return null; zona = mejor.z; giro = mejor.o[0]; if (mejor.v.length) R.push(mejor.v); trozo = pedazo(vinPrep(im, giro, 0, 0), zona).toDataURL('image/jpeg', .85); return mejor.o; } var o = buscar.shift(), c = vinPrep(im, o[0], o[1], 0);
      return lee(c, 2).then(function (r) {
        if (!r) { uno = 1; return lee(c, 1); } return r;
      }).then(function (r) {
        if (!r || !r.lineas) return ubica(); var v = vinDe(r), q = pista(r); var nota = v.length ? (vinChk(v[0].v) ? 100 : 0) + v[0].c : q && q.p >= 17 ? 10 + q.p : 0; if (nota > (mejor ? mejor.n : 0)) mejor = { n: nota, o: o, v: v, z: v.length ? [v[0].l.x, v[0].l.y, v[0].l.w, v[0].l.h] : q.z };
        /* al revés también "se lee" algo: si no convence, mira los otros giros antes de quedarse con este */
        var contra = (o[0] + 180) % 360; if (nota > 0 && nota <= 100 && !dado[contra]) { dado[contra] = 1; dado[o[0]] = 1; buscar = [[contra, o[1]]].concat(buscar.filter(function (q) { return !(q[0] === contra && q[1] === o[1]); })); return ubica(); }
        if (mejor && (mejor.n > 82 || ++vistas > 5 || !buscar.length)) { zona = mejor.z; o = mejor.o; if (mejor.v.length) R.push(mejor.v); }
        if (zona) { giro = o[0]; trozo = pedazo(vinPrep(im, giro, 0, 0), zona).toDataURL('image/jpeg', .85); return o; }
        if (o[0] === 0 && o[1] === 0) { var al = 0, tt = 0; r.lineas.forEach(function (l) { tt += l.w * l.h; if (l.h > l.w * 1.8) al += l.w * l.h; }); if (al > tt * .4) buscar.sort(function (a, b) { return (a[0] % 180 ? 0 : 1) - (b[0] % 180 ? 0 : 1); }); }
        return ubica();
      });
    };
    /* 2) releer solo ese pedazo, preparado de varias formas y con los dos motores */
    var releer = [[1, 2], [2, 2], [4, 2], [2, 1], [0, 2], [3, 2], [1, 1]], repasa = function () {
      fin(); if (res && (res.seg === 2 || (res.seg === 1 && res.n >= 3))) return res; if (!releer.length || Date.now() - t0 > tope) return res; var o = releer.shift(); if (uno && o[1] === 2) o = [o[0], 1];
      return lee(pedazo(vinPrep(im, giro, o[0], 0), zona), o[1]).then(function (r) { if (r && r.lineas) R.push(vinDe(r)); return repasa(); });
    };
    return Promise.resolve(ubica()).then(function (o) { if (!o) return null; releer = releer.filter(function (q) { return !(q[0] === o[1] && q[1] === 2) || !R.length; }); return repasa(); }).then(function () { if (zona && !res) { var c = null; return { v: '', seg: 0, dud: [], n: 0, trozo: trozo }; } return res; });
  }

  /* === cualquier texto y qué documento es === */
  function sinAc(t) { return String(t || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function patenteDe(t) { /* chilenas: BBBB12 (desde 2007), AB1234, motos BBB12 */ var T = sinAc(t).replace(/[^A-Z0-9 \n]/g, ' ').replace(/CHILE/g, ' '), m = T.match(/(?:^|[^A-Z0-9])([BCDFGHJKLPRSTVWXYZ]{2} ?[BCDFGHJKLPRSTVWXYZ]{2} ?\d{2})(?![A-Z0-9])/) || T.match(/(?:^|[^A-Z0-9])([A-Z]{2} ?\d{2} ?\d{2})(?![A-Z0-9])/); return m ? m[1].replace(/ /g, '') : ''; }
  /* lee todo el texto de una foto; si sale poco o malo, la gira o la prepara de otra forma y se queda con la mejor */
  function texto(im, ocr) {
    var P = [[0, 0], [180, 0], [90, 0], [270, 0], [0, 1], [0, 2]], M = null, t0 = Date.now();
    var nota = function (r) { var n = 0, s = 0; r.lineas.forEach(function (l) { (l.p || []).forEach(function (w) { var k = String(w.t).replace(/[^A-Za-z0-9ÁÉÍÓÚÑáéíóúñ]/g, '').length; n += k; s += k * Math.max(0, w.c - 45); }); }); return { s: s, m: n ? s / n + 45 : 0, n: n }; };
    var sigue = function () {
      if (!P.length || (M && M.n.m > 84 && M.n.n > 4) || Date.now() - t0 > 40000) return M; var o = P.shift(), c = vinPrep(im, o[0], o[1], 0, null, 1900);
      return motor2(c).then(function (r) { return r || (ocr ? new Promise(function (ok) { ocr(c.toDataURL('image/jpeg', .92), ok); }) : null); }).then(function (r) {
        if (r && r.lineas) { var q = nota(r); if (!M || q.s > M.n.s) M = { lineas: r.lineas, n: q, giro: o[0], modo: o[1] }; if (o[0] === 0 && o[1] === 0) { var a = 0, b = 0; r.lineas.forEach(function (l) { b += l.w * l.h; if (l.h > l.w * 1.8) a += l.w * l.h; }); if (a > b * .4) P.sort(function (x, y) { return (x[0] % 180 ? 0 : 1) - (y[0] % 180 ? 0 : 1); }); } } return sigue();
      });
    };
    return Promise.resolve(sigue()).then(function (m) { if (!m) return null; m.conf = m.n.m; m.txt = renglones(m.lineas); return m; });
  }
  /* junta los trozos de cada renglón, de izquierda a derecha, aunque la hoja esté un poco chueca */
  function renglones(L) {
    var F = []; L.slice().sort(function (a, b) { return a.x - b.x; }).forEach(function (l) { var c = l.y + l.h / 2, m = null, md = 1e9; F.forEach(function (f) { var u = f[f.length - 1], d = Math.abs(u.y + u.h / 2 - c); if (d < Math.min(u.h, l.h) * .55 && l.x > u.x + u.w * .8 && d < md) { md = d; m = f; } }); if (m) m.push(l); else F.push([l]); });
    return F.sort(function (a, b) { return a[0].y - b[0].y; }).map(function (f) { return f.map(function (l) { return l.t; }).join('  '); }).join('\n');
  }
  function girada(im, g) { var W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, c = lienzo(g % 180 ? H : W, g % 180 ? W : H), x = c.getContext('2d', { willReadFrequently: true }); x.translate(c.width / 2, c.height / 2); x.rotate(g * Math.PI / 180); x.drawImage(im, -W / 2, -H / 2); return c; }
  function clase(txt, precios) {
    var T = sinAc(txt), n = (T.match(/[A-Z]{3,}/g) || []).length, h = function (r) { return r.test(T); }, pal = T.replace(/[^A-Z0-9]/g, '').length, vins = [], P = { factura: 0, cotizacion: 0, auto: 0, vin: 0, patente: 0 };
    txt.split('\n').forEach(function (l) { vinDe({ lineas: [{ t: l, x: 0, y: 0, w: 1, h: 1 }] }).forEach(function (c) { if (vinChk(c.v) || /VIN|CHAS+IS/.test(sinAc(l)) || c.x) vins.push(c.v); }); });
    if (h(/FACTURA|FACTUR[A-Z]|ACTURA ELEC/)) P.factura += 4; if (h(/BOLETA/)) P.factura += 4; if (h(/ELECTRONICA/)) P.factura += 1; if (h(/\bS\.?\s?I\.?\s?I\b|TIMBRE|RES\.? *(EX)?\.? *(N|\d)|ACUSE/)) P.factura += 2; if (h(/GIRO|SE[NÑ]OR(ES)?|FOLIO/)) P.factura += 1; if (h(/\bNETO\b/) && h(/I\.?V\.?A/)) P.factura += 1;
    if (h(/COTIZA|PRESUPUESTO|PROFORMA|NOTA DE VENTA/)) P.cotizacion += 5; if (h(/VALIDEZ|VIGENCIA|SUJETO A STOCK|C\/U|EN LINEA|ULT\. ?VEZ|SKU/)) P.cotizacion += 2; if (precios) P.cotizacion += precios > 1 ? 2.5 : 2;
    if (h(/PADRON|REGISTRO CIVIL|INSCRIPCION|PERMISO DE CIRCULACION|REVISION TECNICA|VEHICULOS MOTORIZADOS|HOMOLOGA/)) P.auto += 5; ['PATENTE|PPU|PLACA', 'MOTOR', 'CHAS+IS|VIN', 'MARCA', 'MODELO', 'COLOR', 'COMBUSTIBLE'].forEach(function (k) { if (h(new RegExp('(^|[^A-Z])(' + k + ')([^A-Z]|$)'))) P.auto += .8; }); if (P.auto < 2.4) P.auto = 0;
    if (vins.length) { P.vin += n < 9 ? 6 : 1; P.auto += n < 9 ? 0 : 1.5; } var pa = patenteDe(txt); if (pa && pal < 16) P.patente = 5;
    var k = Object.keys(P).sort(function (a, b) { return P[b] - P[a]; })[0]; return { tipo: P[k] >= 2 ? k : 'texto', vin: vins[0] || '', patente: pa, puntos: P };
  }
  G.LECTOR = { vin: leerVin, texto: texto, renglones: renglones, girada: girada, vinFunde: vinFunde, vinDe: vinDe, vinChk: vinChk, vinPrep: vinPrep, clase: clase, patenteDe: patenteDe, motor2: motor2, det: 0.55, /* cuánto se achica la foto solo para buscar los renglones */ MODOS: MODOS, leer: leer, fundir: fundir, listo: listo, preparar: preparar };
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.LECTOR;
