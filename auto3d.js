/* INNOCAR · Autos 3D para la recepción.
   La carrocería es una superficie matemática continua (curva en planta, perfil y sección),
   se convierte en malla y después se recorta en piezas reales: vidrios, focos, parrilla, puertas, pasos de rueda.
   Uso:  var A = Auto3D(THREE);  var auto = A.crear('sedan');  escena.add(auto);
   Unidades en metros. Frente = +Z, arriba = +Y, izquierda del conductor = +X. */
(function (raiz) {
'use strict';
raiz.Auto3D = function (THREE) {

/* ---------- matemática básica ---------- */
var abs = Math.abs, min = Math.min, max = Math.max, sqrt = Math.sqrt;
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function paso(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
function smax(a, b, k) { var h = max(k - abs(a - b), 0) / k; return max(a, b) + h * h * k * .25; }
function smin(a, b, k) { return -smax(-a, -b, k); }
// Curva suave por puntos [entrada, salida], sin rebotes (cúbica monótona), tabulada para que sea rápida
function curva(p, suav) {
  p = p.slice().sort(function (a, b) { return a[0] - b[0]; });
  var n = p.length, d = [], m = [], i;
  for (i = 0; i < n - 1; i++) d[i] = (p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
  function ev(x) {
    if (x <= p[0][0]) return p[0][1] + m[0] * (x - p[0][0]);
    if (x >= p[n - 1][0]) return p[n - 1][1] + m[n - 1] * (x - p[n - 1][0]);
    var i = 0; while (x > p[i + 1][0]) i++;
    var h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * p[i + 1][1] + (t3 - t2) * h * m[i + 1];
  }
  var a = p[0][0] - .6, b = p[n - 1][0] + .6, N = 700, T = new Float64Array(N + 2), s = N / (b - a);
  for (i = 0; i <= N + 1; i++) T[i] = ev(a + i / s);
  // suaviza la tabla para que los reflejos no se quiebren
  for (var q = 0; q < (suav || 14); q++) { var o = T.slice(); for (i = 1; i <= N; i++) T[i] = (o[i - 1] + 2 * o[i] + o[i + 1]) / 4; }
  return function (x) { var u = clamp((x - a) * s, 0, N), k = u | 0; u -= k; return T[k] * (1 - u) + T[k + 1] * u; };
}
// Polígono con esquinas redondeadas
function suave(p, n) {
  for (var k = 0; k < (n == null ? 3 : n); k++) {
    var o = []; for (var i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length]; var c = k ? .25 : .16;
      o.push([a[0] + (b[0] - a[0]) * c, a[1] + (b[1] - a[1]) * c], [b[0] + (a[0] - b[0]) * c, b[1] + (a[1] - b[1]) * c]); }
    p = o;
  }
  return p;
}
// Polígono con esquinas de radio fijo (puertas, capó, portalón)
function redondo(p, r) {
  var o = [], n = p.length; for (var i = 0; i < n; i++) { var a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), ka = min(r / la, .48), kc = min(r / lc, .48);
    for (var t = 0; t <= 1.001; t += .2) { var A = (1 - t) * (1 - t) * ka, C = t * t * kc; o.push([b[0] + (a[0] - b[0]) * A + (c[0] - b[0]) * C, b[1] + (a[1] - b[1]) * A + (c[1] - b[1]) * C]); } }
  return o;
}
// Distancia con signo a un polígono (negativa = adentro)
function dPoli(p, x, y) {
  var d = 1e9, s = 1, n = p.length;
  for (var i = 0, j = n - 1; i < n; j = i++) {
    var ex = p[j][0] - p[i][0], ey = p[j][1] - p[i][1], wx = x - p[i][0], wy = y - p[i][1];
    var t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1), bx = wx - ex * t, by = wy - ey * t;
    d = min(d, bx * bx + by * by);
    var c1 = y >= p[i][1], c2 = y < p[j][1], c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * sqrt(d);
}

/* ---------- los cinco autos ---------- */
var T = {
  hatchback: {
    W: .895, R: .335, an: .22, zF: 1.32, zR: -1.31, yb: .17,
    plan: [[-2.15, .80], [-1.5, .878], [-.6, .892], [.5, .892], [1.4, .878], [2.2, .80]],
    tapa: [[-2.2, 1.0], [-1.4, .995], [-.4, .965], [.5, .955], [.95, .965], [1.4, .905], [1.85, .815], [2.2, .70]],
    frente: [[.15, 2.03], [.27, 2.13], [.42, 2.18], [.56, 2.165], [.70, 2.11], [.84, 1.98]],
    cola: [[.18, -1.92], [.34, -2.02], [.5, -2.045], [.68, -2.03], [.88, -1.99], [1.05, -1.94]],
    curvF: .34, curvR: .23, techo: [[-2.1, 1.30], [-1.7, 1.365], [-1.1, 1.43], [-.5, 1.458], [0, 1.452], [.4, 1.40]],
    pb: [1.02, .935, .10, 1.43], lu: [-1.93, 1.0, -1.62, 1.40], hombro: .055, caida: .26,
    B: -.29, C: -2, dlo: [-1.42, 1.02, -1.10, 1.36], puertas: [.93, -.29, -1.13],
    faro: [[.47, .685], [.62, .735], [1.00, .80], [1.13, .79], [1.0, .715], [.80, .655], [.55, .635]],
    parrilla: [[-.42, .69], [.42, .69], [.44, .60], [.30, .43], [-.30, .43], [-.44, .60]], barras: 0,
    toma: [[-.62, .345], [.62, .345], [.54, .225], [-.54, .225]], antin: [[.62, .47], [.80, .50], [.80, .34], [.66, .34]],
    piloto: [[.42, .885], [.70, .93], [1.02, .945], [1.08, .87], [.86, .79], [.45, .815]],
    placaF: .385, placaR: .66, porton: [.60, .55, .995], aleron: 1, rin: 0, escape: 1
  },
  sedan: {
    W: .90, R: .335, an: .22, zF: 1.40, zR: -1.32, yb: .17,
    plan: [[-2.35, .78], [-1.6, .875], [-.6, .897], [.5, .897], [1.5, .88], [2.3, .80]],
    tapa: [[-2.4, .985], [-2.1, 1.005], [-1.6, 1.0], [-.5, .965], [.5, .95], [1.0, .955], [1.5, .89], [1.95, .80], [2.3, .69]],
    frente: [[.15, 2.12], [.27, 2.22], [.42, 2.27], [.56, 2.255], [.70, 2.20], [.84, 2.06]],
    cola: [[.18, -2.16], [.34, -2.26], [.5, -2.285], [.70, -2.265], [.9, -2.25], [1.03, -2.21]],
    curvF: .34, curvR: .25, techo: [[-2.0, 1.12], [-1.5, 1.28], [-1.1, 1.38], [-.6, 1.438], [-.1, 1.445], [.4, 1.39]],
    pb: [1.10, .925, .13, 1.42], lu: [-1.84, .985, -1.03, 1.40], hombro: .06, caida: .27,
    B: -.22, C: -1.03, dlo: [-1.42, 1.01, -1.03, 1.32], puertas: [1.0, -.22, -1.07],
    faro: [[.44, .665], [.62, .72], [1.02, .785], [1.18, .78], [1.02, .695], [.80, .64], [.52, .615]],
    parrilla: [[-.46, .67], [.46, .67], [.46, .59], [.34, .44], [-.34, .44], [-.46, .59]], barras: 4,
    toma: [[-.60, .345], [.60, .345], [.52, .225], [-.52, .225]], antin: [[.62, .46], [.82, .49], [.82, .34], [.66, .34]],
    piloto: [[.36, .87], [.66, .905], [1.02, .93], [1.12, .87], [.88, .77], [.42, .79]],
    placaF: .385, placaR: .70, porton: [.58, .62, .99], cajuela: -1.86, rin: 1, escape: 2
  },
  suv: {
    W: .935, R: .365, an: .24, zF: 1.38, zR: -1.34, yb: .235,
    plan: [[-2.3, .85], [-1.6, .918], [-.6, .932], [.5, .932], [1.4, .92], [2.3, .85]],
    tapa: [[-2.4, 1.13], [-1.5, 1.125], [-.4, 1.09], [.5, 1.08], [.95, 1.10], [1.5, 1.055], [1.95, .985], [2.3, .87]],
    frente: [[.22, 2.08], [.35, 2.19], [.52, 2.25], [.72, 2.245], [.90, 2.20], [1.03, 2.08]],
    cola: [[.24, -2.12], [.42, -2.24], [.58, -2.27], [.78, -2.25], [1.0, -2.21], [1.18, -2.15]],
    curvF: .30, curvR: .21, techo: [[-2.2, 1.56], [-1.8, 1.62], [-1.2, 1.675], [-.5, 1.70], [0, 1.695], [.4, 1.645]],
    pb: [1.00, 1.07, .22, 1.67], lu: [-2.11, 1.12, -1.86, 1.64], hombro: .055, caida: .235,
    B: -.27, C: -1.13, dlo: [-1.86, 1.16, -1.62, 1.60], puertas: [.92, -.27, -1.17],
    faro: [[.55, .885], [.72, .925], [1.02, .965], [1.13, .955], [1.02, .865], [.82, .82], [.58, .81]],
    parrilla: [[-.50, .92], [.50, .92], [.53, .76], [.40, .58], [-.40, .58], [-.53, .76]], barras: 5,
    toma: [[-.64, .46], [.64, .46], [.56, .335], [-.56, .335]], antin: [[.66, .64], [.85, .66], [.85, .50], [.70, .50]],
    piloto: [[.48, 1.03], [.74, 1.07], [1.02, 1.09], [1.08, 1.0], [.90, .89], [.52, .94]],
    placaF: .515, placaR: .80, porton: [.63, .66, 1.12], aleron: 1, plastico: .335, rieles: 1, rin: 2, defensa: 1, escape: 1
  },
  // Ford F-150 SuperCrew (14ª generación): 5,89 × 2,03 × 1,92 m, entre ejes 3,69
  f150: {
    W: 1.0, R: .415, an: .275, zF: 1.90, zR: -1.79, yb: .43,
    plan: [[-3.1, .955], [-2.0, .985], [-.8, .985], [.9, .985], [1.9, .985], [2.9, .95]],
    tapa: [[-3.2, 1.42], [-1.6, 1.42], [-.9, 1.40], [-.2, 1.355], [.7, 1.335], [1.3, 1.345], [1.9, 1.33], [2.5, 1.285], [2.9, 1.23]],
    frente: [[.42, 2.66], [.52, 2.77], [.62, 2.86], [.76, 2.86], [.84, 2.80], [1.0, 2.79], [1.2, 2.75], [1.30, 2.66]],
    cola: [[.45, -2.95], [.62, -3.0], [.9, -3.01], [1.3, -3.0], [1.45, -2.985]],
    curvF: .15, curvR: .025, kF: .07, kT: .085, kC: .075, kW: .10, dorso: .05, domo: .028, techo: [[-1.1, 1.87], [-.6, 1.905], [0, 1.915], [.5, 1.905], [.9, 1.86]],
    pb: [1.33, 1.33, .60, 1.89], lu: [-.93, 1.38, -.82, 1.89], hombro: .045, caida: .20,
    B: .20, C: -2, dlo: [-.80, 1.42, -.72, 1.84], bajaV: .075, puertas: [1.27, .20, -.80], arcoP: 2.5,
    faro: [[.70, 1.185], [1.20, 1.185], [1.22, 1.14], [1.16, .88], [.80, .88], [.70, .97]], corteFaro: 1, reflector: 1, led: 'borde', ambarF: [[.70, 1.055], [1.3, 1.055], [1.3, 1.015], [.70, 1.015]], proy: [[.86, 1.115], [.86, .945]],
    parrilla: [[-.56, 1.165], [.56, 1.165], [.62, 1.10], [.60, .97], [.52, .90], [-.52, .90], [-.60, .97], [-.62, 1.10]], corteP: 1, barras: 2, barraMat: 'negro', barraAn: .026, marco: 0,
    mascara: { p: [[-.70, 1.205], [.70, 1.205], [.735, 1.10], [.70, .93], [.60, .855], [-.60, .855], [-.70, .93], [-.735, 1.10]], m: 'negro' },
    toma: [[-.42, .60], [.42, .60], [.46, .50], [-.46, .50]], antin: [[.68, .70], [.92, .73], [.92, .62], [.70, .61]], bump: .845,
    piloto: [[.80, 1.345], [1.24, 1.345], [1.17, 1.08], [1.09, .935], [.80, .935]], corteR: 1, pilZ: [['blanco', [[.86, 1.10], [1.02, 1.10], [1.02, 1.00], [.86, 1.00]]], ['rojoLed', [[.84, 1.31], [1.10, 1.31], [1.06, 1.14], [.84, 1.14]]]],
    placaF: .74, placaR: .70, porton: [.785, .86, 1.6], caja: [-2.93, -1.03, .82, .91], rin: 6, estribo: 1, paragolpe: 'plastico', benc: [-2.45, 1.16],
    lateral: [{ m: 'negro', p: [[1.49, 1.215], [1.42, 1.215], [1.375, 1.04], [1.30, .985], [1.30, .955], [1.42, 1.01]] }], emb: { y: 1.035, yr: 1.15, w: .235, h: .095, m: 'azul' }, espM: 'plastico', manM: 'plastico', kEsp: 1.28, escape: -.62
  },
  // Nissan Terrano D22 doble cabina, como la vendida en Chile
  terrano: {
    W: .845, R: .362, an: .235, zF: 1.50, zR: -1.45, yb: .43,
    plan: [[-2.8, .815], [-1.6, .832], [-.6, .835], [.6, .835], [1.5, .83], [2.3, .79]],
    tapa: [[-2.9, 1.10], [-1.5, 1.10], [-.4, 1.10], [.5, 1.095], [1.0, 1.115], [1.5, 1.09], [1.95, 1.05], [2.3, .985]],
    frente: [[.42, 2.08], [.50, 2.21], [.60, 2.26], [.74, 2.265], [.82, 2.24], [.86, 2.19], [.96, 2.165], [1.06, 2.05]],
    cola: [[.45, -2.60], [.6, -2.64], [.8, -2.645], [1.05, -2.64], [1.2, -2.625]],
    curvF: .20, curvR: .025, kF: .10, kT: .10, kC: .085, kW: .11, dorso: .05, techo: [[-.95, 1.635], [-.5, 1.68], [0, 1.69], [.3, 1.68], [.6, 1.63]],
    pb: [1.06, 1.095, .37, 1.665], lu: [-.80, 1.10, -.66, 1.67], hombro: .055, caida: .20,
    B: .07, C: -2, dlo: [-.68, 1.13, -.59, 1.62], pilar: 1, puertas: [1.0, .07, -.70],
    faro: [[.47, .985], [.86, 1.005], [1.02, .99], [1.03, .865], [.94, .845], [.50, .835]], corteFaro: 1, reflector: 1, led: 0, ambarF: [[.86, 1.1], [1.2, 1.1], [1.2, .7], [.90, .7]], proy: [[.67, .915]], rProy: .052,
    parrilla: [[.105, .985], [.405, .985], [.385, .885], [.165, .885]], corteP: 1, barras: 0, marco: 0, mascara: { p: [[-.455, 1.012], [.455, 1.012], [.485, .84], [-.485, .84]], m: 'plasticoG' },
    toma: [[-.38, .665], [.38, .665], [.34, .565], [-.34, .565]], antin: [[.57, .70], [.69, .71], [.69, .59], [.58, .59]], bump: .835,
    piloto: [[.70, 1.03], [.90, 1.03], [.90, .72], [.70, .72]], corteR: 1, pilZ: [['blanco', [[.72, .81], [.86, .81], [.86, .74], [.72, .74]]], ['ambar', [[.72, .89], [.86, .89], [.86, .83], [.72, .83]]]],
    placaF: .765, placaR: .56, porton: [.69, .65, 1.3], caja: [-2.57, -.93, .68, .80], fila: .56, aleta: .105, rin: 7, paragolpe: 'cromo', benc: [-.93, .93], toma2: 1, faldones: 1, repet: [1.12, .955],
    emb: { y: .935, yr: .97, w: .10, h: .085, m: 'cromo' }, espM: 'plastico', manM: 'plastico', kEsp: 1.0, barra: 1
  },
  // Chevrolet Spark GT (M300): 3,64 × 1,60 × 1,52 m, entre ejes 2,375
  spark: {
    W: .80, R: .288, an: .175, zF: 1.19, zR: -1.185, yb: .17, chico: 1,
    plan: [[-1.8, .715], [-1.2, .785], [-.4, .797], [.5, .797], [1.2, .785], [1.9, .70]],
    tapa: [[-1.8, 1.15], [-1.2, 1.145], [-.6, 1.09], [0, 1.035], [.6, 1.0], [1.0, .985], [1.3, .925], [1.6, .84], [1.92, .71]],
    frente: [[.15, 1.77], [.27, 1.86], [.42, 1.90], [.58, 1.89], [.74, 1.83], [.88, 1.68]],
    cola: [[.17, -1.62], [.32, -1.71], [.5, -1.74], [.68, -1.72], [.9, -1.67], [1.16, -1.60]],
    curvF: .36, curvR: .22, techo: [[-1.8, 1.42], [-1.4, 1.475], [-.9, 1.512], [-.4, 1.522], [.05, 1.51], [.45, 1.45]],
    pb: [1.09, .975, .30, 1.485], lu: [-1.57, 1.12, -1.41, 1.475], hombro: .045, caida: .22,
    B: -.16, C: -.90, cNegro: 1, dlo: [-1.24, 1.19, -1.02, 1.40], sube: .03, puertas: [.90, -.16, -1.0],
    faro: [[.44, .625], [.52, .72], [.78, .87], [1.12, .995], [1.13, .92], [1.0, .76], [.80, .645], [.56, .60]], reflector: 1, led: 0, proy: [[.74, .735], [.94, .835]], rProy: .045,
    parrilla: [[-.375, .645], [.375, .645], [.35, .57], [.23, .475], [-.23, .475], [-.35, .57]], corteP: 1, barras: 0, marcoMat: 'cromo',
    extra: [{ m: 'rejilla', h: .02, marco: 'cromo', p: [[-.36, .715], [.36, .715], [.375, .68], [-.375, .68]] }],
    toma: [[-.46, .335], [.46, .335], [.40, .235], [-.40, .235]], tomaB: 3, antin: [[.60, .41], [.93, .47], [.90, .29], [.66, .27]],
    piloto: [[.545, 1.17], [.72, 1.20], [.84, 1.10], [.82, .92], [.72, .73], [.55, .71], [.52, .85]], pilM: 'negro', pilZ: [['rojo', 'c', .685, 1.055, .098], ['ambar', 'c', .685, 1.015, .040], ['blanco', 'c', .645, .825, .070]],
    placaF: .40, placaR: .77, porton: [.55, .60, 1.4], luneta: [[-.535, 1.4], [.535, 1.4], [.50, 1.0], [-.50, 1.0]], aleron: 1, rin: 5, rieles: [.0, -1.32, .020], benc: [-1.31, .83], emb: { y: .665, yr: .915, w: .135, h: .045, m: 'oro', rect: 1 }, manR: 1
  },
  // Hyundai Grand i10: 3,765 × 1,66 × 1,52 m, entre ejes 2,425
  i10: {
    W: .83, R: .290, an: .18, zF: 1.21, zR: -1.215, yb: .17, chico: 1,
    plan: [[-1.85, .75], [-1.2, .817], [-.4, .827], [.5, .827], [1.2, .815], [1.95, .74]],
    tapa: [[-1.85, 1.135], [-1.2, 1.125], [-.6, 1.085], [0, 1.045], [.5, 1.01], [.95, .985], [1.3, .915], [1.65, .81], [1.98, .69]],
    frente: [[.15, 1.80], [.27, 1.91], [.40, 1.955], [.54, 1.95], [.70, 1.885], [.84, 1.74]],
    cola: [[.17, -1.67], [.32, -1.78], [.5, -1.81], [.66, -1.795], [.84, -1.735], [1.12, -1.655]],
    curvF: .35, curvR: .23, techo: [[-1.8, 1.38], [-1.4, 1.445], [-.9, 1.495], [-.35, 1.52], [.1, 1.505], [.5, 1.435]],
    pb: [1.12, .975, .28, 1.48], lu: [-1.645, 1.12, -1.38, 1.43], hombro: .05, caida: .23,
    B: -.30, C: -1.0, dlo: [-1.33, 1.17, -1.06, 1.38], sube: .02, puertas: [.88, -.30, -1.06],
    faro: [[.47, .66], [.60, .745], [.86, .845], [1.17, .925], [1.15, .84], [.98, .71], [.80, .635], [.55, .615]], reflector: 1, led: 0, proy: [[.78, .745], [.95, .805]], rProy: .040,
    parrilla: [[-.40, .665], [-.20, .632], [.20, .632], [.40, .665], [.39, .640], [.20, .606], [-.20, .606], [-.39, .640]], barras: 0, marcoMat: 'cromo', marco: .010,
    toma: [[-.40, .545], [.40, .545], [.505, .44], [.40, .255], [-.40, .255], [-.505, .44]], tomaB: 2, antin: [[.62, .49], [.93, .37], [.88, .29], [.66, .30]],
    piloto: [[.50, .98], [.70, 1.0], [1.10, 1.09], [1.06, 1.0], [.90, .84], [.74, .78], [.52, .85]], pilZ: [['blanco', [[.55, .935], [.76, .945], [.72, .84], [.57, .86]]], ['rojoLed', [[.80, .98], [.98, 1.02], [.86, .88], [.79, .86]]]],
    placaF: .345, placaR: .465, porton: [.56, .60, 1.4], luneta: [[-.60, 1.4], [.60, 1.4], [.585, 1.06], [.40, 1.0], [-.40, 1.0], [-.585, 1.06]], aleron: 1, rin: 4, benc: [-1.32, .86], emb: { y: .70, yr: .93, w: .125, h: .062, m: 'cromo' },
    lateral: [{ m: 'plastico', p: [[.74, .295], [-.90, .295], [-.98, .375], [-.60, .40], [.10, .37]] }], manM: 'cromo'
  }
};

/* ---------- superficie de la carrocería: f(x,y,z) < 0 adentro ---------- */
function cjA(s) { return !!s.caja; }
function dRueda(s, y, z) { var a = abs(z - (z > 0 ? s.zF : s.zR)), b = y - s.R, p = s.arcoP; if (!p || b < 0) return sqrt(a * a + b * b); return Math.pow(Math.pow(a, p) + Math.pow(b, p), 1 / p); }
function superficie(s) {
  if (s._f) return s._f;
  var plan = curva(s.plan), tapa = curva(s.tapa), fr = curva(s.frente), co = curva(s.cola), te = curva(s.techo);
  // sección de la puerta: recogida abajo, pliegue de luz, vientre y hombro
  var sec = curva([[-.1, -.10], [0, -.065], [.12, -.03], [.24, -.022], [.42, -.002], [.6, 0], [.74, -.005], [.82, -.015], [.9, -.026], [1.02, -.055], [1.2, -.10]], 80);
  var pb = s.pb, lu = s.lu, pbm = (pb[2] - pb[0]) / (pb[3] - pb[1]), lum = (lu[2] - lu[0]) / (lu[3] - lu[1]);
  var pbn = 1 / sqrt(1 + pbm * pbm), lun = 1 / sqrt(1 + lum * lum), RA = s.R + (cjA(s) ? .065 : .05), W = s.W, cj = s.caja, ap = s.arcoP || 2;
  function cinta(z) { return tapa(z) - .05; }
  function bajo(x, y, z) {
    var u = x / W, u2 = u * u, tp = tapa(z), dF = 9, w, r, enC = cj ? paso(cj[1] + .45, cj[1], z) : 0;
    var t = (y - s.yb) / (tp - .05 - s.yb);
    w = plan(z) + sec(t);
    // aletas marcadas sobre las ruedas
    r = dRueda(s, y, z);
    w += (s.plastico ? .026 : .021) * paso(RA + .24, RA + .02, r);
    if (s.aleta) w += .042 * paso(RA + s.aleta - .004, RA + s.aleta - .055, r);
    var dS = (x - w) * .985;
    // capó: abombado al centro, con dos nervios
    var nervio = z > s.pb[0] - .1 ? .012 * paso(.10, 0, abs(x - (.40 + (s.frente[2][1] - z) * .11))) * paso(s.pb[0] - .1, s.pb[0] + .2, z) : 0;
    var dT = (y - (tp - (s.dorso || .05) * u2 * (1 - .93 * enC) - .03 * u2 * u2 + nervio + (s.domo && z > pb[0] - .2 ? s.domo * paso(.62, .50, abs(x)) * paso(pb[0] - .2, pb[0] + .1, z) - s.domo : 0))) * .97;
    var esq = u2 * (.35 + .65 * u2);
    if (z > 0) dF = (z - (fr(y) - s.curvF * esq)) * (1 - .22 * u2);
    else dF = (co(y) + s.curvR * esq - z) * (1 - .16 * u2);
    var d = smax(dS, dT, (s.kT || .11) - .06 * enC);
    d = smax(d, dF, z > 0 ? s.kF || .13 : cj ? .06 : .12);
    d = smax(d, s.yb - y + .02 * u2, .10);
    if (cj) { // caja de carga
      var bx = max(max(x - cj[2], cj[3] - y), max(cj[0] - z, z - cj[1]));
      d = smax(d, -bx, .018);
    }
    return d;
  }
  function dPB(x, y, z) { return (z + .20 * x * x - (pb[0] + pbm * (y - pb[1])) - .10 * (y - pb[1]) * (pb[3] - y)) * pbn; }
  function dLU(x, y, z) { y = max(y, lu[1] + .02); return ((lu[0] + lum * (y - lu[1])) + (cj ? .04 : .15) * x * x - z) * lun; }
  function anchoCab(y, z) { var h = max(0, y - cinta(z)); return plan(z) - .022 - s.hombro - s.caida * h - .16 * h * h; }
  function cabina(x, y, z) {
    var u = x / .62, tz = te(z), dS = (x - anchoCab(y, z)) * .96;
    var dT = (y - (tz - .034 * u * u)) * .985;
    var d = smax(dPB(x, y, z), dT, s.kW || .16);
    d = smax(d, dLU(x, y, z), cj ? .08 : .12);
    d = smax(d, dS, s.kC || .115);
    if (s.aleron) { // alerón integrado al techo
      var zc = s.lu[2] - .02, yc = te(zc) + .004, q = [abs(z - zc) - .13 + .12 * x * x, abs(y - (yc - (zc - z) * .12) + .045 * u * u + .010) - .024, x - .56];
      var e = smax(smax(q[0], q[1], .03), q[2], .05); d = smin(d, e, .035);
    }
    return max(d, cinta(z) - .12 - y);
  }
  function f(x, y, z) { x = abs(x); return smin(bajo(x, y, z), cabina(x, y, z), .06); }
  var o = { f: f, bajo: bajo, cabina: cabina, dPB: dPB, dLU: dLU, techo: te, cinta: cinta, tapa: tapa, anchoCab: anchoCab, fr: fr, co: co, pbm: pbm, RA: RA };
  // toca la superficie viniendo desde afuera
  o.lado = function (y, z) { var x = 1.25; for (var i = 0; i < 60; i++) { var d = f(x, y, z); if (d < .0004) break; x -= d * .8; } return x; };
  o.punta = function (x, y, dir) { var z = dir * 3; for (var i = 0; i < 90; i++) { var d = f(x, y, z); if (d < .0004) break; z -= dir * d * .8; } return z; };
  o.arriba = function (x, z) { var y = 2.2; for (var i = 0; i < 90; i++) { var d = f(x, y, z); if (d < .0004) break; y -= d * .8; } return y; };
  o.normal = function (x, y, z) { var e = .004, a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = sqrt(a * a + b * b + c * c) || 1; return new THREE.Vector3(a / l, b / l, c / l); };
  return s._f = o;
}

/* ---------- de superficie a malla (surface nets, solo la mitad derecha) ---------- */
function mallar(s) {
  var S = superficie(s), f = S.f, h = .021, x0 = -h, y0 = s.yb - .05, z0 = s.cola.reduce(function (a, p) { return min(a, p[1]); }, 0) - .07;
  var nx = Math.ceil((s.W + .10) / h) + 1, ny = Math.ceil((max.apply(0, s.techo.map(function (p) { return p[1]; })) + .06 - y0) / h), nz = Math.ceil((s.frente.reduce(function (a, p) { return max(a, p[1]); }, 0) + .06 - z0) / h);
  var V = new Float32Array(nx * ny * nz), i, j, k, sx = 1, sy = nx, sz = nx * ny;
  for (k = 0; k < nz; k++) for (j = 0; j < ny; j++) for (i = 0; i < nx; ) {
    var v = f(x0 + i * h, y0 + j * h, z0 + k * h), q = k * sz + j * sy + i; V[q] = v; i++;
    // lejos de la superficie no hace falta calcular celda por celda
    var salto = min(((abs(v) - .03) / (h * 1.6)) | 0, nx - i); while (salto-- > 0) { V[k * sz + j * sy + i] = v; i++; }
  }
  var id = new Int32Array(nx * ny * nz).fill(-1), P = [], N = [], I = [], C = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], g = new Float64Array(8);
  for (k = 0; k < nz - 1; k++) for (j = 0; j < ny - 1; j++) for (i = 0; i < nx - 1; i++) {
    var b = k * sz + j * sy + i, m = 0, c;
    for (c = 0; c < 8; c++) { g[c] = V[b + (c & 1) + (c & 2 ? sy : 0) + (c & 4 ? sz : 0)]; if (g[c] < 0) m |= 1 << c; }
    if (!m || m === 255) continue;
    var X = 0, Y = 0, Z = 0, n = 0;
    for (c = 0; c < 12; c++) { var a = C[c][0], e = C[c][1]; if ((g[a] < 0) === (g[e] < 0)) continue; var t = g[a] / (g[a] - g[e]);
      X += (a & 1) + t * ((e & 1) - (a & 1)); Y += ((a >> 1) & 1) + t * (((e >> 1) & 1) - ((a >> 1) & 1)); Z += (a >> 2) + t * ((e >> 2) - (a >> 2)); n++; }
    X = x0 + (i + X / n) * h; Y = y0 + (j + Y / n) * h; Z = z0 + (k + Z / n) * h;
    // pega el punto a la superficie exacta
    for (var r = 0; r < 3; r++) { var E = .003, d = f(X, Y, Z), gx = (f(X + E, Y, Z) - f(X - E, Y, Z)) / (2 * E), gy = (f(X, Y + E, Z) - f(X, Y - E, Z)) / (2 * E), gz = (f(X, Y, Z + E) - f(X, Y, Z - E)) / (2 * E), L = gx * gx + gy * gy + gz * gz + 1e-9;
      d = clamp(d / L, -.01, .01); X -= gx * d; Y -= gy * d; Z -= gz * d; }
    L = sqrt(L); id[b] = P.length / 3; P.push(X, Y, Z); N.push(gx / L, gy / L, gz / L);
  }
  function cara(a, b, c, d, inv) { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (inv) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c); }
  for (k = 1; k < nz - 1; k++) for (j = 1; j < ny - 1; j++) for (i = 0; i < nx - 1; i++) {
    b = k * sz + j * sy + i; var v0 = V[b] < 0;
    if (v0 !== (V[b + 1] < 0)) cara(id[b - sy - sz], id[b - sz], id[b - sy], id[b], !v0);
    if (i && v0 !== (V[b + sy] < 0)) cara(id[b - sx - sz], id[b - sz], id[b - sx], id[b], v0);
    if (i && v0 !== (V[b + sz] < 0)) cara(id[b - sx - sy], id[b - sy], id[b - sx], id[b], !v0);
  }
  return { p: P, n: N, i: I };
}

/* ---------- cortar piezas ---------- */
// Parte la malla por la línea g = 0. Devuelve lo de adentro, lo de afuera y el borde.
function cortar(M, g) {
  var n = M.p.length / 3, v = new Float64Array(n), k, a = { p: [], n: [], i: [] }, b = { p: [], n: [], i: [] }, borde = [], ma = new Int32Array(n).fill(-1), mb = new Int32Array(n).fill(-1), mp = new Map();
  for (k = 0; k < n; k++) { var q = k * 3, e = g(M.p[q], M.p[q + 1], M.p[q + 2], M.n[q], M.n[q + 1], M.n[q + 2]); v[k] = abs(e) < 1e-7 ? 1e-7 : e; }
  function pone(o, m, i) { if (m[i] < 0) { m[i] = o.p.length / 3; var q = i * 3; o.p.push(M.p[q], M.p[q + 1], M.p[q + 2]); o.n.push(M.n[q], M.n[q + 1], M.n[q + 2]); } return m[i]; }
  function medio(i, j) {
    if (i > j) { var t = i; i = j; j = t; } var key = i * n + j, r = mp.get(key); if (r) return r;
    var u = v[i] / (v[i] - v[j]), w = [], c, l; for (c = 0; c < 3; c++) w[c] = M.p[i * 3 + c] * (1 - u) + M.p[j * 3 + c] * u; for (c = 0; c < 3; c++) w[3 + c] = M.n[i * 3 + c] * (1 - u) + M.n[j * 3 + c] * u;
    l = sqrt(w[3] * w[3] + w[4] * w[4] + w[5] * w[5]) || 1; r = { w: w, a: a.p.length / 3, b: b.p.length / 3 };
    a.p.push(w[0], w[1], w[2]); b.p.push(w[0], w[1], w[2]); a.n.push(w[3] / l, w[4] / l, w[5] / l); b.n.push(w[3] / l, w[4] / l, w[5] / l); mp.set(key, r); return r;
  }
  for (k = 0; k < M.i.length; k += 3) {
    var t = [M.i[k], M.i[k + 1], M.i[k + 2]], s = (v[t[0]] < 0 ? 1 : 0) + (v[t[1]] < 0 ? 1 : 0) + (v[t[2]] < 0 ? 1 : 0);
    if (s === 3) { a.i.push(pone(a, ma, t[0]), pone(a, ma, t[1]), pone(a, ma, t[2])); continue; }
    if (s === 0) { b.i.push(pone(b, mb, t[0]), pone(b, mb, t[1]), pone(b, mb, t[2])); continue; }
    var sola = s === 1; while ((v[t[0]] < 0) !== sola) t.push(t.shift());
    var o = sola ? a : b, mo = sola ? ma : mb, O = sola ? b : a, mO = sola ? mb : ma, x = sola ? 'a' : 'b', y = sola ? 'b' : 'a', A = medio(t[0], t[1]), B = medio(t[0], t[2]);
    o.i.push(pone(o, mo, t[0]), A[x], B[x]); var p1 = pone(O, mO, t[1]), p2 = pone(O, mO, t[2]); O.i.push(A[y], p1, p2, A[y], p2, B[y]);
    if (sola) borde.push(A.w, B.w); else borde.push(B.w, A.w);
  }
  return { a: a, b: b, borde: borde };
}
function unir(L) { var o = { p: [], n: [], i: [] }; L.forEach(function (m) { var b = o.p.length / 3, k; for (k = 0; k < m.p.length; k++) { o.p.push(m.p[k]); o.n.push(m.n[k]); } for (k = 0; k < m.i.length; k++) o.i.push(m.i[k] + b); }); return o; }
function hundir(m, d) { var o = { p: m.p.slice(), n: m.n, i: m.i }; for (var k = 0; k < o.p.length; k++) o.p[k] -= m.n[k] * d; return o; }
// Pared que cierra el borde de un corte (da grosor a la lata)
function pared(borde, dir) {
  var o = { p: [], n: [], i: [] }, m = {}, k, c;
  function v(w) { var key = w[0].toFixed(5) + w[1].toFixed(5) + w[2].toFixed(5), q = m[key]; if (q == null) { q = m[key] = o.p.length / 3; var d = dir(w); o.p.push(w[0], w[1], w[2], w[0] + d[0], w[1] + d[1], w[2] + d[2]); o.n.push(0, 0, 0, 0, 0, 0); } return q; }
  for (k = 0; k < borde.length; k += 2) { var a = borde[k], b = borde[k + 1], d = dir(a), A = v(a), B = v(b), ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], n = [uy * d[2] - uz * d[1], uz * d[0] - ux * d[2], ux * d[1] - uy * d[0]];
    [A, A + 1, B, B + 1].forEach(function (q) { for (c = 0; c < 3; c++) o.n[q * 3 + c] += n[c]; }); o.i.push(A, B, A + 1, B, B + 1, A + 1); }
  for (k = 0; k < o.n.length; k += 3) { var l = sqrt(o.n[k] * o.n[k] + o.n[k + 1] * o.n[k + 1] + o.n[k + 2] * o.n[k + 2]) || 1; for (c = 0; c < 3; c++) o.n[k + c] /= l; }
  return o;
}
function espejar(m) { var o = unir([m]), n = m.p.length / 3, k; for (k = 0; k < n; k++) { o.p.push(-m.p[k * 3], m.p[k * 3 + 1], m.p[k * 3 + 2]); o.n.push(-m.n[k * 3], m.n[k * 3 + 1], m.n[k * 3 + 2]); } for (k = 0; k < m.i.length; k += 3) o.i.push(m.i[k] + n, m.i[k + 2] + n, m.i[k + 1] + n); return o; }
function geo(m) { var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(m.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(m.n, 3)); g.setIndex(m.i); return g; }

/* ---------- materiales ---------- */
function Est(c, r, m, x) { return new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: r, metalness: m }, x || {})); }
var D = THREE.DoubleSide, col = function (h) { return new THREE.Color(h).convertSRGBToLinear(); };
var mat = {
  pintura: new THREE.MeshPhysicalMaterial({ color: col('#f4f6f9'), metalness: .0, roughness: .38, clearcoat: 1, clearcoatRoughness: .035 }),
  dentro: new THREE.MeshBasicMaterial({ color: 0x07090c, side: THREE.BackSide }),
  vidrio: new THREE.MeshPhysicalMaterial({ color: 0x06090c, metalness: 0, roughness: .03, clearcoat: 1, clearcoatRoughness: .02, transparent: true, opacity: .84, depthWrite: false, envMapIntensity: .36 }),
  lente: new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: .03, clearcoat: 1, clearcoatRoughness: .02, transparent: true, opacity: .16, depthWrite: false }),
  negro: Est(0x07080a, .22, .1, { side: D }), plastico: Est(0x101214, .72, .05, { side: D }), junta: Est(0x020203, .9, 0, { side: D }), goma: Est(0x0c0d0f, .86, 0),
  cromo: Est(0xdfe3e8, .13, 1), llanta: Est(0x9aa0a8, .28, .92), llantaCanto: Est(0x3b4047, .4, .85, { side: D }), llantaOsc: Est(0x15171a, .35, .75, { side: D }), acero: Est(0x7d848c, .38, .95), pinza: Est(0x7a0d0d, .45, .3),
  foco: Est(0x2a2f36, .25, .85, { side: D }), proyector: Est(0xeaf4ff, .05, .6, { emissive: 0xbcd4ea, emissiveIntensity: .35 }), led: Est(0xffffff, .3, 0, { emissive: 0xf2f8ff, emissiveIntensity: 1.15 }),
  rojo: new THREE.MeshPhysicalMaterial({ color: col('#8a0710'), roughness: .16, clearcoat: 1, clearcoatRoughness: .03, emissive: 0x3a0004, emissiveIntensity: .7 }),
  rojoLed: Est(0x8a0008, .3, 0, { envMapIntensity: .5, emissive: 0xff0a10, emissiveIntensity: .38 }), blanco: Est(0xe6e8ea, .2, .1), ambar: Est(0xc65a05, .25, 0, { emissive: 0x7a3000, emissiveIntensity: .6 }),
  reflector: Est(0x7f8790, .14, .92, { side: D }), plasticoG: Est(0x111315, .5, .25, { side: D }), azul: Est(0x0b2a66, .25, .3), oro: Est(0xb58a35, .28, .85),
  tela: Est(0x24282e, .92, 0, { envMapIntensity: .22 }), tablero: Est(0x15181c, .8, 0, { envMapIntensity: .22 }), espejo: Est(0xa9b6c2, .03, 1), aluminio: Est(0x9ba1a8, .38, .8)
};
mat.dentroOsc = Est(0x040506, 1, 0, { side: D });

/* ---------- piezas sueltas ---------- */
function malla(g, m, x, y, z, rx, ry, rz) { var o = new THREE.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); o.castShadow = true; o.receiveShadow = true; return o; }
// Caja con todos los cantos redondeados
function caja(w, h, d, r, n) {
  n = n || 4; var g = new THREE.BoxGeometry(1, 1, 1, n * 2 + 1, n * 2 + 1, n * 2 + 1), p = g.attributes.position, N = g.attributes.normal, H = [w / 2, h / 2, d / 2]; r = min(r, H[0], H[1], H[2]);
  for (var i = 0; i < p.count; i++) { var v = [p.getX(i), p.getY(i), p.getZ(i)], c = [], e = [], l = 0, a;
    for (a = 0; a < 3; a++) { var s = v[a] < 0 ? -1 : 1, k = Math.round((abs(v[a]) * (2 * n + 1) - .5)) / n; var ang = Math.tan(k * Math.PI / 4); c[a] = s * (H[a] - r); e[a] = s * ang; l += ang * ang; }
    l = sqrt(l); p.setXYZ(i, c[0] + e[0] / l * r, c[1] + e[1] / l * r, c[2] + e[2] / l * r); N.setXYZ(i, e[0] / l, e[1] / l, e[2] / l); }
  return g;
}
function rueda(s) {
  var g = new THREE.Group(), R = s.R, w = s.an / 2, A = s.rin, ri = R * ([.705, .705, .70, .655, .70, .70, .64, .60][A]), i, j;
  // neumático: flanco curvo, hombro redondeado, ranuras
  var pf = [[ri - .004, -w * .80], [ri + .012, -w * .93], [ri + (R - ri) * .40, -w * 1.03], [ri + (R - ri) * .72, -w * 1.0], [R - .014, -w * .88], [R - .004, -w * .74]];
  [-.46, 0, .46].forEach(function (c) { pf.push([R, w * (c - .055)], [R - .009, w * (c - .045)], [R - .009, w * (c + .045)], [R, w * (c + .055)]); });
  pf = pf.concat(pf.slice(0, 6).reverse().map(function (p) { return [p[0], -p[1]]; }));
  var tg = new THREE.LatheGeometry(pf.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 72); tg.rotateZ(-Math.PI / 2); g.add(malla(tg, mat.goma));
  // tacos del hombro
  var tn = 60, tb = new THREE.InstancedMesh(new THREE.BoxGeometry(w * .40, .006, .012), mat.junta, tn * 2), M = new THREE.Object3D();
  for (i = 0; i < tn; i++) for (j = 0; j < 2; j++) { var a = (i + j * .5) / tn * Math.PI * 2; M.position.set((j ? 1 : -1) * w * .74, Math.cos(a) * (R - (A > 5 || A === 2 ? .0025 : .0052)), Math.sin(a) * (R - (A > 5 || A === 2 ? .0025 : .0052))); M.rotation.set(a, 0, 0); M.updateMatrix(); tb.setMatrixAt(i * 2 + j, M.matrix); } g.add(tb);
  // aro: labio, tambor
  var lp = [[ri - .035, -w * .85], [ri - .03, w * .30], [ri - .022, w * .72], [ri - .010, w * .90], [ri + .008, w * .955], [ri + .010, w * .90]];
  var lg = new THREE.LatheGeometry(lp.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 72); lg.rotateZ(-Math.PI / 2); var la = malla(lg, A === 3 || A === 0 ? mat.llantaOsc : mat.llanta); la.material = la.material.clone(); la.material.side = D; g.add(la);
  // disco y pinza
  var dg = new THREE.CylinderGeometry(ri * .74, ri * .74, .022, 48); dg.rotateZ(Math.PI / 2); g.add(malla(dg, mat.acero, -.005));
  g.add(malla(caja(.06, ri * .62, ri * .30, .02), mat.pinza, .012, ri * .10, -ri * .62));
  var fd = new THREE.CircleGeometry(ri - .03, 40); fd.rotateY(Math.PI / 2); g.add(malla(fd, mat.dentroOsc, -w * .5));
  // cara de la llanta: superficie cóncava calada, con los rayos recortados
  var N = [5, 5, 5, 6, 8, 7, 8, 8][A], ro = ri - .014, rc = ri * .27, NR = 22, NA = 160, X0 = w * .80, conc = A > 5 ? .075 : A === 3 ? .055 : .036, m = { p: [], n: [], i: [] }, r, a;
  for (i = 0; i <= NR; i++) for (j = 0; j <= NA; j++) { r = ro * (.02 + .98 * i / NR); a = j / NA * Math.PI * 2; var q = r / ro, sl = -2 * conc * q / ro, l = sqrt(1 + sl * sl); m.p.push(X0 + (q * q - 1) * conc, Math.cos(a) * r, Math.sin(a) * r); m.n.push(1 / l, Math.cos(a) * sl / l, Math.sin(a) * sl / l); }
  for (i = 0; i < NR; i++) for (j = 0; j < NA; j++) { a = i * (NA + 1) + j; m.i.push(a, a + NA + 1, a + 1, a + 1, a + NA + 1, a + NA + 2); }
  var P = Math.PI / N, cr = cortar(m, function (x, y, z) {
    var r = sqrt(y * y + z * z), a = Math.atan2(z, y), t = a - Math.round(a / (2 * P)) * 2 * P, u = abs(r * Math.sin(t)), q = r / ro, d;
    if (A > 5) { var ta = a - (Math.floor(a / (2 * P)) + .5) * 2 * P, rr = r * Math.cos(ta), tt = r * Math.sin(ta), hx = (rr - ro * (A === 6 ? .70 : .68)) / (ro * (A === 6 ? .125 : .13)), hy = tt / (ro * (A === 6 ? .155 : .15)); return (1 - Math.pow(Math.pow(abs(hx), 2.6) + Math.pow(abs(hy), 2.6), 1 / 2.6)) * ro * .13; } // llanta de acero con ventanas
    if (A === 5) { var t3 = a - Math.round(a / (2 * P)) * 2 * P; d = abs(r * Math.sin(t3)) - (.012 + .021 * q); }
    else if (A === 0) d = abs(u - (.012 + .030 * q)) - (.0125 + .004 * q);            // rayo doble en Y
    else if (A === 1) { var t2 = a - Math.round(a / P) * P; d = abs(r * Math.sin(t2)) - (.0125 + .005 * q); }  // diez rayos finos
    else if (A === 2) d = max(u - (.020 + .022 * q), .0045 - u + (q < .5 ? .01 : 0) * -1);      // rayo ancho con nervio
    else if (A === 3) d = u - (.030 + .010 * q);
    else d = u - (.017 + .008 * q);
    d = smin(d, r - rc, .025); return smin(d, ro * .94 - r, .022);
  });
  var mr = A === 3 ? mat.llantaOsc : mat.llanta, bi = cr.borde, gp = pared(bi, function () { return [-.022, 0, 0]; }); g.add(malla(geo(cr.a), mr)); var pg = malla(geo(gp), A === 3 ? mat.llantaOsc : mat.llantaCanto); g.add(pg);
  var cx = X0 - conc + .002; var cg = new THREE.CylinderGeometry(rc * .46, rc * .52, .022, 28); cg.rotateZ(-Math.PI / 2); g.add(malla(cg, mat.negro, cx + .012));
  if (A > 5) { var tz = new THREE.CylinderGeometry(rc * .62, rc * .95, .045, 28); tz.rotateZ(-Math.PI / 2); g.add(malla(tz, A === 6 ? mat.llanta : mat.negro, cx + .02)); }
  var tu = new THREE.CylinderGeometry(.009, .009, .016, 6); tu.rotateZ(Math.PI / 2); for (i = 0; i < 5; i++) { var tq = i / 5 * Math.PI * 2; g.add(malla(tu, mat.acero, cx + .004, Math.cos(tq) * rc * .78, Math.sin(tq) * rc * .78)); }
  return g;
}

/* ---------- armar el auto ---------- */
var memo = {};
function crear(tipo) {
  if (memo[tipo]) return memo[tipo];
  var s = T[tipo], S = superficie(s), RA = S.RA, G = new THREE.Group(), out = {}, zN = max.apply(0, s.frente.map(function (p) { return p[1]; })), zT = min.apply(0, s.cola.map(function (p) { return p[1]; }));
  function pon(k, m) { if (m.i.length) (out[k] = out[k] || []).push(m); }
  var M = cortar(mallar(s), function (x) { return -x; }).a, c;
  function rA(y, z) { return dRueda(s, y, z); }
  var tr = !!s.caja; function po2(p, corte) { return corte ? redondo(p, .025) : suave(p); }
  // pasos de rueda
  c = cortar(M, function (x, y, z) { return max(rA(y, z) - RA, .45 - x); }); M = c.b;
  var bA = []; for (var k = 0; k < c.borde.length; k += 2) if (c.borde[k][0] > .5 && c.borde[k + 1][0] > .5) bA.push(c.borde[k], c.borde[k + 1]);
  pon(s.plastico || s.aleta ? 'plastico' : 'canto', pared(bA, function () { return [-.055, 0, 0]; }));
  // caja de la camioneta
  if (s.caja) { var B = s.caja; c = cortar(M, function (x, y, z, nx, ny) { return max(max(x - B[2] - .012, B[0] - .012 - z), max(z - B[1] - .012, y - S.tapa(z) + .012)); });
    // solo lo que mira hacia adentro de la caja
    pon('plastico', c.a); M = c.b; }
  // piso oscuro
  c = cortar(M, function (x, y) { return y - s.yb - .035; }); pon('plastico', c.a); M = c.b;
  // plástico protector de SUV y camioneta
  if (s.plastico) { c = cortar(M, function (x, y, z) { return y - s.plastico - (abs(z) > 1.9 ? paso(1.9, 2.15, abs(z)) * .02 : 0); }); pon('plastico', c.a); M = c.b;
    }
  if (s.plastico || s.aleta) { c = cortar(M, function (x, y, z, nx) { return max(rA(y, z) - RA - (s.aleta || .048), (s.aleta ? .05 : .4) - nx); }); pon('plastico', c.a); M = c.b; }

  // --- separa cabina y carrocería
  c = cortar(M, function (x, y, z) { return s.caja && z < s.caja[1] ? .1 : S.cabina(x, y, z) - S.bajo(x, y, z); }); var cab = c.a; M = c.b;
  // vidrios laterales
  var dl = s.dlo, dm = (dl[2] - dl[0]) / (dl[3] - dl[1]), dn = 1 / sqrt(1 + dm * dm);
  function dDLO(x, y, z) { var a = max(S.cinta(z) + .038 + (s.sube || 0) - (s.bajaV ? s.bajaV * paso(s.B + .28, s.B + .52, z) : 0) - y, y - S.techo(z) + .088), zp = s.pb[0] + S.pbm * (y - s.pb[1]) - .20 * .5 - .085; a = smax(a, (z - zp) * .55, .03); return smax(a, ((dl[0] + dm * (y - dl[1])) - z) * dn, .05); }
  c = cortar(cab, function (x, y, z, nx) { return max(dDLO(x, y, z), .42 - nx); }); cab = c.b; var lat = c.a;
  c = cortar(lat, function (x, y, z) { var a = max(dDLO(x, y, z) + .013, .032 - abs(z - s.B - (y - S.cinta(z)) * (tr ? .03 : .06))); if (s.C > -1.9) a = max(a, .016 - abs(z - s.C + (y - S.cinta(z)) * .10)); return a; });
  pon('vidrio', s.cNegro ? (function () { var q = cortar(c.a, function (x, y, z) { return z - s.C; }); pon('negro', q.a); return q.b; })() : c.a);
  if (s.pilar) { var pi = cortar(c.b, function (x, y, z) { return abs(z - s.B - (y - S.cinta(z)) * .03) - .034 - .012; }); c.b = pi.b; pi = cortar(pi.a, function (x, y, z) { return abs(z - s.B - (y - S.cinta(z)) * .03) - .022; }); pon('pintura', pi.a); pon('negro', pi.b); }
  pon('negro', c.b);
  if (s.rin === 1 || s.rin === 2) { /* moldura cromada inferior de ventanas */ c = cortar(cab, function (x, y, z, nx) { return max(max(dDLO(x, y, z) - .012, .42 - nx), y - S.cinta(z) - .05); }); pon('cromo', c.a); cab = c.b; }
  // parabrisas y luneta
  c = cortar(cab, function (x, y, z, nx, ny, nz) { return max(max(x - S.anchoCab(y, z) + .062, y - s.pb[3] + .03 - .02 * (1 - x * x)), .30 - nz); }); cab = c.b;
  var pbr = cortar(c.a, function (x, y, z) { return max(max(x - S.anchoCab(y, z) + .080, y - s.pb[3] + .055 - .02 * (1 - x * x)), .03 - S.bajo(x, y, z)); }); pon('vidrio', pbr.a); pon('negro', pbr.b);
  var yl = s.aleron ? s.lu[3] - .105 : s.lu[3] - .035, yl0 = s.lu[1] + (s.caja ? .09 : s.luneta ? -.09 : .04);
  c = cortar(cab, function (x, y, z, nx, ny, nz) { return max(max(max(x - S.anchoCab(y, z) + (s.caja ? .10 : .075), y - yl), yl0 - .012 - y), .22 + nz); }); cab = c.b;
  var lun = cortar(c.a, function (x, y, z) { return max(max(x - S.anchoCab(y, z) + (s.caja ? .13 : .098), y - yl + .022), yl0 + .012 - y); }); pon('vidrio', lun.a); pon('negro', lun.b);

  if (s.luneta) { var lp0 = redondo(s.luneta, .05); c = cortar(M, function (x, y, z, nx, ny, nz) { return z > zT + .5 ? 1 : max(dPoli(lp0, x, y), .15 + nz); }); M = c.b; c = cortar(c.a, function (x, y) { return dPoli(lp0, x, y) + .022; }); pon('vidrio', c.a); pon('negro', c.b); }
  // --- frente: focos, parrilla, tomas
  function uF(x, z) { return x + max(0, zN - z) * .85; } function uR(x, z) { return x + max(0, z - zT) * .85; }
  var fp = po2(s.faro, s.corteFaro), pp = po2(s.parrilla, s.corteP), tp = suave(s.toma), ap = suave(s.antin), rp = po2(s.piloto, s.corteR);
  function dentro(b, d) { return pared(b, function (w) { return [-w[3] * d, -w[4] * d, -w[5] * d]; }); }
  function sacar(poli, u, hz, lim) { return cortar(M, function (x, y, z, nx, ny, nz) { return hz * z < 1 ? 1 : max(dPoli(poli, u(x, z), y), lim == null ? -1 : lim - hz * nz); }); }
  c = sacar(fp, uF, 1); M = c.b; pon('lente', c.a); var fm = s.reflector ? 'reflector' : 'foco'; pon(fm, dentro(c.borde, .045));
  var hs = hundir(c.a, .045), g0 = function (x, y, z) { return dPoli(fp, uF(x, z), y); };
  // la firma LED sigue el borde inferior del foco
  var cy = fp.reduce(function (a, p) { return a + p[1]; }, 0) / fp.length;
  if (s.ambarF) { var af = redondo(s.ambarF, .02), am = cortar(hs, function (x, y, z, nx, ny, nz) { return dPoli(af, uF(x + nx * .045, z + nz * .045), y); }); pon('ambar', am.a); hs = am.b; }
  if (s.led === 0) pon(fm, hs);
  else { var a1 = cortar(hs, function (x, y, z, nx) { return g0(x + nx * .045, y, z + .03) + .016; }), a2 = cortar(a1.a, function (x, y, z, nx) { return g0(x + nx * .045, y, z + .03) + .031; }), a3 = cortar(a2.b, function (x, y, z) { return s.led === 'borde' ? uF(x, z) - .86 : y - cy - (uF(x, z) - .8) * .16; });
    pon(fm, a1.b); pon(fm, a2.a); pon('led', a3.a); pon(fm, a3.b); }
  c = sacar(pp, function (x) { return x; }, 1, .2); M = c.b; pon('negro', dentro(c.borde, .035));
  // marco de parrilla
  var mk = cortar(M, function (x, y, z, nx, ny, nz) { return z < 1 || nz < .2 ? 1 : dPoli(pp, x, y) - (s.marco == null ? .013 : s.marco); }); pon(s.marcoMat || (s.rin === 0 ? 'negro' : 'cromo'), mk.a); M = mk.b;
  var gr = hundir(c.a, .032); pon('rejilla', gr);
  if (s.barras) { var y1 = min.apply(0, s.parrilla.map(function (p) { return p[1]; })), y2 = max.apply(0, s.parrilla.map(function (p) { return p[1]; })), sl = hundir(c.a, .012), st = (y2 - y1) / (s.barras + .5);
    for (k = 0; k < s.barras; k++) { var yy = y1 + st * (k + .75), an = s.barraAn || .0085, b1 = cortar(sl, function (x, y) { return y - yy - an; }).a; pon(s.barraMat || 'cromo', cortar(b1, function (x, y) { return yy - an - y; }).a); } }
  (s.extra || []).forEach(function (e) { var q = redondo(e.p, .012), c = sacar(q, function (x) { return x; }, 1, .1); M = c.b; pon(e.m, hundir(c.a, e.h)); pon('negro', dentro(c.borde, e.h)); if (e.marco) { c = sacar(q.map(function (v) { return v; }), function (x) { return x; }, 1, .1); c = cortar(M, function (x, y, z, nx, ny, nz) { return z < 1 || nz < .1 ? 1 : dPoli(q, x, y) - .009; }); pon(e.marco, c.a); M = c.b; } });
  if (s.mascara) { var mp = redondo(s.mascara.p, .04); c = sacar(mp, function (x) { return x; }, 1, .1); M = c.b; pon(s.mascara.m, c.a); }
  c = sacar(tp, function (x) { return x; }, 1, .2); M = c.b;
  if (s.tomaB) { var tY = s.toma.map(function (p) { return p[1]; }), t0 = min.apply(0, tY), t1 = max.apply(0, tY), ts = hundir(c.a, .012); for (k = 1; k <= s.tomaB; k++) { var ty = t0 + (t1 - t0) * k / (s.tomaB + 1), tb = cortar(ts, function (x, y) { return abs(y - ty) - .0001 < 0 ? -1 : y - ty - .006; }).a; pon(s.emb && s.emb.rect ? 'pintura' : 'negro', cortar(tb, function (x, y) { return ty - .006 - y; }).a); } }
  pon('rejilla', hundir(c.a, .03)); pon('negro', dentro(c.borde, .03));
  c = sacar(ap, uF, 1); M = c.b; pon('negro', hundir(c.a, .012)); pon('negro', dentro(c.borde, .012));
  // --- atrás: luces
  c = sacar(rp, uR, -1); M = c.b; var r1 = cortar(c.a, function (x, y, z) { return dPoli(rp, uR(x, z), y) + .012; }); pon(s.pilM || 'rojo', r1.b);
  if (s.pilZ) { var rr = r1.a; s.pilZ.slice().sort(function (a, b) { return (a[4] || 0) - (b[4] || 0); }).forEach(function (q) { var pl = q[1] === 'c' ? null : redondo(q[1], .02), k = cortar(rr, function (x, y, z) { var u = uR(x, z); return pl ? dPoli(pl, u, y) : Math.hypot(u - q[2], y - q[3]) - q[4]; }); pon(q[0], k.a); rr = k.b; if (!pl) { k = cortar(rr, function (x, y, z) { return Math.hypot(uR(x, z) - q[2], y - q[3]) - q[4] - .008; }); pon('cromo', k.a); rr = k.b; } }); pon(s.pilM || 'rojo', rr); }
  else { var r2 = cortar(r1.a, function (x, y, z) { return dPoli(rp, uR(x, z), y) + .027; }); pon('rojoLed', r2.b);
    var ry = rp.reduce(function (a, p) { return a + p[1]; }, 0) / rp.length, r3 = cortar(r2.a, function (x, y, z) { return max(max(abs(y - ry + .01) - .016, s.piloto[0][0] + .06 - uR(x, z)), uR(x, z) - s.piloto[0][0] - .22); }); pon('blanco', r3.a); pon('rojo', r3.b); }
  // hueco de la patente trasera
  if (!s.caja) { var hp = suave([[-.30, s.placaR + .085], [.30, s.placaR + .085], [.27, s.placaR - .085], [-.27, s.placaR - .085]], 2);
    c = sacar(hp, function (x) { return x; }, -1, .2); M = c.b; pon('pintura', hundir(c.a, .022)); pon('canto', dentro(c.borde, .022)); }
  // difusor inferior
  if (!s.plastico && !tr) { c = cortar(M, function (x, y, z, nx, ny, nz) { return z > zT + .5 ? 1 : max(dPoli(suave([[-.66, .345], [.66, .345], [.60, .1], [-.60, .1]], 2), x, y), .1 + nz); }); pon('plastico', c.a); M = c.b; }

  if (s.bump) { c = cortar(M, function (x, y, z, nx, ny) { return max(y - s.bump, s.zF + .02 - z); }); pon('plastico', c.a); M = c.b; }
  (s.lateral || []).forEach(function (q) { var pl = redondo(q.p, .03); c = cortar(M, function (x, y, z, nx) { return nx < .4 ? 1 : dPoli(pl, z, y); }); pon(q.m, c.a); M = c.b; });
  // --- líneas de corte de las piezas (puertas, capó, portalón, parachoques)
  function linea(m, g, a, k) { a = a || .0032; var q = cortar(m, function (x, y, z, nx, ny, nz) { return g(x, y, z, nx, ny, nz) - a; }), r = cortar(q.a, function (x, y, z, nx, ny, nz) { return g(x, y, z, nx, ny, nz) + a; }); pon(k || 'junta', r.b); return unir([q.b, r.a]); }
  function zona(m, g, h) { var q = cortar(m, g); return unir([h(q.a), q.b]); }
  var P = s.puertas, yB = s.yb + (s.plastico ? .11 : tr ? .05 : .075);
  M = zona(M, function (x, y, z, nx) { return max(.30 - nx, abs(z) - (s.caja ? 2.2 : 1.75)); }, function (m) {
    var top = 1.5, pA = redondo([[P[0], top], [P[0] - .01, .75], [P[0] - .06, yB + .10], [P[0] - .13, yB], [P[1], yB], [P[1], top]], .07);
    // la puerta de atrás rodea la rueda
    var q = [[P[1], top], [P[1], yB]], zz = s.zR + RA + .09, a, i; if (s.caja) q.push([P[2] + .06, yB], [P[2], yB + .06], [P[2], top]);
    else { q.push([zz + .02, yB]); for (i = 0; i <= 6; i++) { a = -.25 + i * .19; var ax = s.zR + Math.cos(a) * (RA + .085), ay = s.R + Math.sin(a) * (RA + .085); if (ay > yB + .05 && ax > P[2]) q.push([ax, ay]); } q.push([P[2], s.R + RA + .16], [P[2], top]); }
    var pB = redondo(q, .07);
    m = linea(m, function (x, y, z) { return dPoli(pA, z, y); }); m = linea(m, function (x, y, z) { return dPoli(pB, z, y); });
    if (s.caja) m = linea(m, function (x, y, z) { return z - s.caja[1] - .10; }, .007);
    var ft = s.benc || (0) || [s.zR + .02, s.R + RA + (s.plastico ? .17 : .135)], tq = redondo([[ft[0] - .08, ft[1] - .068], [ft[0] + .08, ft[1] - .068], [ft[0] + .08, ft[1] + .068], [ft[0] - .08, ft[1] + .068]], .035);
    return linea(m, function (x, y, z) { return dPoli(tq, z, y); }, .002);
  });
  // capó
  var zc = s.pb[0], capo = redondo([[-(s.W - .15), zc - .25], [-(s.W - .16), zc + .25], [-(s.W - .27), zN - .30], [-.40, zN - .125], [.40, zN - .125], [s.W - .27, zN - .30], [s.W - .16, zc + .25], [s.W - .15, zc - .25]], .16);
  M = zona(M, function (x, y, z, nx, ny) { return max(.25 - ny, s.pb[0] - .22 - z); }, function (m) { return linea(m, function (x, y, z) { return dPoli(capo, x, z); }, .0035); });
  // parachoques: del paso de rueda al foco / piloto
  M = zona(M, function (x, y, z, nx, ny, nz) { return max(s.zF + .1 - z, (s.bump ? 2 : .25) - nx); }, function (m) { var y0 = s.R + RA * .62; return linea(m, function (x, y, z) { return y - y0 - (z - s.zF - RA) * .45; }, .0028); });
  M = zona(M, function (x, y, z, nx, ny, nz) { return max(z - s.zR + .1, (s.caja ? 2 : .25) - nx); }, function (m) { var y0 = s.R + RA * .68; return linea(m, function (x, y, z) { return y - y0 - (s.zR - RA - z) * .30; }, .0028); });
  // portalón o maleta
  var po = s.porton, pt = redondo([[-po[0], 2], [-po[0] - .02, po[2] - .1], [-po[0], po[1] + .04], [-po[0] + .06, po[1]], [po[0] - .06, po[1]], [po[0], po[1] + .04], [po[0] + .02, po[2] - .1], [po[0], 2]], .07);
  M = zona(M, function (x, y, z, nx, ny, nz) { return max(z - zT - (tr ? .15 : .42), s.cajuela ? .2 + min(nz, -ny) : .3 + nz); }, function (m) { return linea(m, function (x, y) { return dPoli(pt, x, y); }, .0035); });
  // marco de puertas en la cabina: unión techo / pilar
  pon('pintura', cab); pon('pintura', M);

  /* mallas finales */
  var toca = [];
  Object.keys(out).forEach(function (k) {
    var g = geo(espejar(unir(out[k]))), m;
    if (k === 'canto') { m = new THREE.Mesh(g, mat.canto); } else if (k === 'rejilla') { // malla de la parrilla
      var p = g.attributes.position, uv = new Float32Array(p.count * 2); for (var i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) * 18; uv[i * 2 + 1] = p.getY(i) * 18; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); m = new THREE.Mesh(g, mat.rejilla);
    } else m = new THREE.Mesh(g, mat[k]);
    m.name = k; m.castShadow = k !== 'vidrio' && k !== 'lente'; m.receiveShadow = m.castShadow; if (k === 'vidrio') m.renderOrder = 2; if (k === 'lente') m.renderOrder = 3; G.add(m); toca.push(m);
    if (k === 'pintura') { var gi = new THREE.Mesh(geo(espejar(hundir(unir(out[k]), .012))), mat.dentro); gi.raycast = function () {}; G.add(gi); }
  });
  G.userData.toca = toca;

  /* ruedas y guardafangos interiores */
  var via = s.W - s.an / 2 - .012; [[s.zF, 1], [s.zF, -1], [s.zR, 1], [s.zR, -1]].forEach(function (q) {
    var w = rueda(s); w.position.set(q[1] * via, s.R, q[0]); if (q[1] < 0) w.rotation.y = Math.PI; G.add(w);
    var lg = new THREE.CylinderGeometry(RA + .012, RA + .012, .42, 40, 1, true, -Math.PI * .06, Math.PI * 1.12); lg.rotateZ(Math.PI / 2); var li = malla(lg, mat.dentroOsc, q[1] * (s.W - .28), s.R, q[0]); li.castShadow = false; G.add(li);
    var cs = new THREE.Shape(), ca = Math.asin((s.R - s.yb - .03) / (RA + .01)); cs.absarc(0, 0, RA + .01, -ca, Math.PI + ca, false); var ci = new THREE.ShapeGeometry(cs, 32); ci.rotateY(Math.PI / 2); var cm = malla(ci, mat.dentroOsc, q[1] * (s.W - .47), s.R, q[0]); cm.castShadow = false; G.add(cm); });

  /* focos: proyectores */
  [1, -1].forEach(function (d) {
    var us = s.faro.map(function (p) { return p[0]; }), u0 = min.apply(0, us), u1 = max.apply(0, us);
    (s.proy || [.36, .56].map(function (t) { var u = u0 + (u1 - u0) * t; return [u, cy + (u - .8) * .16 + .010]; })).forEach(function (pq) { var u = pq[0], y = pq[1], x = u, z, n; for (n = 0; n < 30; n++) { z = S.punta(x, y, 1); x += (u - uF(x, z)) * .5; }
      var r = s.rProy || .027, e = malla(new THREE.SphereGeometry(r, 24, 16), mat.proyector, d * (x - .006), y, z - .036); e.scale.z = .6; G.add(e); var an = malla(new THREE.TorusGeometry(r + .004, .004, 10, 28), mat.cromo, d * (x - .006), y, z - .032); G.add(an); });
    // neblinero
    var ac = s.antin.reduce(function (a, p) { return [a[0] + p[0] / 4, a[1] + p[1] / 4]; }, [0, 0]), x = ac[0], z, n; for (n = 0; n < 30; n++) { z = S.punta(x, ac[1], 1); x += (ac[0] - uF(x, z)) * .5; }
    var nr = S.normal(x, ac[1], z), nb = new THREE.Group(); nb.position.set(d * x, ac[1], z - .008); nb.add(malla(new THREE.SphereGeometry(.03, 20, 12), mat.proyector), malla(new THREE.TorusGeometry(.033, .005, 10, 28), mat.cromo)); nb.children[0].scale.z = .3; nb.lookAt(d * (x + nr.x), ac[1], z + nr.z); G.add(nb);

    /* espejos */
    var ez = s.pb[0] - .30, ey = S.cinta(ez) + .075, ex = S.lado(ey, ez), k = s.kEsp || (tipo === 'suv' ? 1.12 : s.chico ? .92 : 1);
    var cg = new THREE.SphereGeometry(1, 40, 28), cp = cg.attributes.position; for (var i = 0; i < cp.count; i++) { var vx = cp.getX(i), vy = cp.getY(i), vz = cp.getZ(i), pw = function (v) { return Math.sign(v) * Math.pow(abs(v), tr ? .5 : .72); }; vx = pw(vx); vy = pw(vy); vz = vz < 0 ? max(vz, -.28) : pw(vz); cp.setXYZ(i, vx * .108 * k, vy * (.068 - .012 * vx) * k * (s.caja ? 1.2 : 1), vz * .085 * k); } cg.computeVertexNormals();
    var esp = new THREE.Group(); esp.position.set(d * (ex + .125 * k), ey + .05, ez); esp.rotation.y = d * -.10; esp.add(malla(cg, mat[s.espM || 'pintura'])); esp.children[0].scale.x = d; if (d < 0 && !s.espM) { esp.children[0].material = mat.pinturaD; }
    esp.add(malla(caja(.165 * k, .088 * k * (s.caja ? 1.2 : 1), .004, .002), mat.espejo, 0, 0, -.0255 * k)); esp.children[0].userData.zona = d > 0 ? 'esi' : 'esd'; toca.push(esp.children[0]); G.add(esp);
    G.add(malla(caja(.12, .026, .055, .012), mat.negro, d * (ex + .035), ey - .008, ez, 0, 0, d * .25));
    var iv = malla(caja(.07 * k, .010, .008, .004), mat.ambar, d * (ex + .125 * k), ey + .05, ez + .0835 * k); if (!tr) G.add(iv);

    /* manillas */
    [s.puertas[1] + .13, s.puertas[2] + (s.caja ? .13 : .16)].slice(0, s.manR ? 1 : 2).forEach(function (hz) { var hy = S.cinta(hz) - .115, hx = S.lado(hy, hz); G.add(malla(caja(.022, .027, .185, .011), mat[s.manM || (s.rin === 2 || s.rin === 1 ? 'cromo' : 'pintura')], d * (hx + .020), hy, hz));
      var hu = malla(new THREE.SphereGeometry(.036, 20, 12), mat.negro, d * (hx - .001), hy - .004, hz + .015); hu.scale.set(.12, .75, 1.5); G.add(hu); });
    /* plumillas */
    var wz = function (x, y) { return s.pb[0] + S.pbm * (y - s.pb[1]) - .20 * x * x + .10 * (y - s.pb[1]) * (s.pb[3] - y) + .014; };
    if (d) { var x1 = d > 0 ? .56 : -.06, x2 = d > 0 ? .02 : -.60, ya = s.pb[1] + .075, yb = ya + .035, A = new THREE.Vector3(x1, ya, wz(x1, ya)), Bq = new THREE.Vector3(x2, yb, wz(x2, yb)), mid = new THREE.Vector3((x1 + x2) / 2, (ya + yb) / 2, 0); mid.z = wz(mid.x, mid.y);
      G.add(malla(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(A, mid.multiplyScalar(2).sub(A.clone().add(Bq).multiplyScalar(.5)), Bq), 16, .0065, 6), mat.plastico)); }
    /* rieles de techo */
    if (s.rieles) { var pts = [], q, rl = s.rieles.length ? s.rieles : [.02, -1.60, .0125]; for (q = 0; q <= 14; q++) { var rz = rl[0] + (rl[1] - rl[0]) * q / 14, rx = (s.chico ? .50 : .585) - .03 * Math.pow(q / 14, 2), e = q === 0 || q === 14 ? -.004 : .038; pts.push(new THREE.Vector3(d * rx, S.arriba(rx, rz) + e, rz)); } G.add(malla(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, rl[2], 10), mat.aluminio)); }
    /* estribos de camioneta */
    if (s.estribo) G.add(malla(caja(.15, .05, 2.15, .02), mat.plastico, d * (s.W - .02), s.yb - .05, .24));
  });

  /* interior: asientos, tablero, volante */
  var pis = s.yb + .12, az = s.B + .10, fil = [az, az - (s.fila || s.caja && .72 || 0 ? s.fila || .72 : s.chico ? .70 : .82)], hc = S.techo(0) - .30;
  fil.forEach(function (zz, r) { [.34, -.34].forEach(function (x) { var an = r ? .56 : .46; if (s.chico) an -= .06;
    G.add(malla(caja(an, .16, .48, .06), mat.tela, x, pis + .22, zz + .22)); var re = malla(caja(an, hc - pis - .24, .14, .06), mat.tela, x, (hc + pis + .16) / 2, zz - .10, -.24); G.add(re); G.add(malla(caja(.24, .15, .09, .04), mat.tela, x, hc + .035, zz - .20, -.12)); }); });
  var tz = s.pb[0] - .40; G.add(malla(caja(s.W * 1.62, .30, .42, .10), mat.tablero, 0, S.cinta(tz) - .13, tz));
  var vo = malla(new THREE.TorusGeometry(.175, .014, 10, 36), mat.negro, .36, S.cinta(tz) - .02, tz - .29, .40); G.add(vo, malla(caja(.12, .09, .04, .02), mat.negro, .36, S.cinta(tz) - .02, tz - .28, .40), malla(caja(.32, .025, .02, .008), mat.negro, .36, S.cinta(tz) - .02, tz - .285, .40));
  G.add(malla(caja(.21, .06, .03, .015), mat.negro, 0, s.pb[3] - .10, s.pb[2] - .02));

  /* emblema neutro, patentes, antena, escape */
  var E = s.emb || { y: s.parrilla[0][1] + .036, yr: s.placaR + .15, w: .072, h: .072, m: 'cromo' };
  [[E.y, 1], [E.yr, -1]].forEach(function (q) { var z = S.punta(0, q[0], q[1]), n = S.normal(0, q[0], z), g = new THREE.Group(), cy = function (w, h, t, m) { var c = E.rect ? caja(w, t, h, .008) : new THREE.CylinderGeometry(.5, .5, 1, 48), o = malla(c, m); if (!E.rect) o.scale.set(w, t, h); return o; };
    g.add(cy(E.w, E.h, .014, mat.cromo)); var f = cy(E.w * .86, E.h * .76, .018, mat[E.m === 'cromo' ? 'acero' : E.m]); g.add(f); g.position.set(0, q[0], z + n.z * .004); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); G.add(g); });
  function placa(y, dir, hund) { var z = S.punta(.12, y, dir) - dir * (hund || 0), b = new THREE.Group(), n = S.normal(0, y, S.punta(0, y, dir)); b.add(malla(caja(.385, .142, .012, .006), mat.negro)); var fr = malla(new THREE.PlaneGeometry(.36, .13), mat.patente, 0, 0, .0068); b.add(fr); b.position.set(0, y, z + dir * .016); b.rotation.set(dir > 0 ? -Math.atan2(n.y, n.z) * .6 : Math.atan2(n.y, -n.z) * .6, dir > 0 ? 0 : Math.PI, 0, 'YXZ'); if (dir < 0) b.rotation.x = -Math.atan2(n.y, -n.z) * .8; G.add(b); }
  placa(s.placaF, 1, -.004); if (tr) { placa(s.placaR, -1, 0); var pr = G.children[G.children.length - 1]; pr.position.z = zT - .165; pr.rotation.x = 0; } else placa(s.placaR, -1, .02);
  if (!s.caja) { var fz = s.lu[2] + .32, fg = new THREE.SphereGeometry(1, 20, 14), fv = fg.attributes.position; for (k = 0; k < fv.count; k++) { var vy = max(0, fv.getY(k)); fv.setXYZ(k, fv.getX(k) * .022 * (1 - vy * .6), vy * .05, fv.getZ(k) * .075 - vy * .05); } fg.computeVertexNormals(); G.add(malla(fg, mat.pintura, 0, S.arriba(0, fz) - .003, fz)); }
  if (s.paragolpe) { var pz = zT - .07, pm = mat[s.paragolpe]; G.add(malla(caja(s.W * 1.90, .19, .17, .045), pm, 0, s.yb + .17, pz), malla(caja(s.W * 1.2, .02, .15, .008), mat.plastico, 0, s.yb + .268, pz)); [1, -1].forEach(function (d) { G.add(malla(caja(.10, .17, .40, .04), pm, d * (s.W * .935), s.yb + .175, zT + .10)); }); }
  if (s.toma2) { var tz2 = 1.40, ty2 = S.arriba(0, tz2); G.add(malla(caja(.50, .055, .40, .026), mat.pintura, 0, ty2 + .006, tz2 - .06, .07), malla(caja(.42, .028, .02, .008), mat.junta, 0, ty2 + .010, tz2 + .135)); }
  if (s.faldones) [[1, s.zF], [-1, s.zF], [1, s.zR], [-1, s.zR]].forEach(function (q) { G.add(malla(caja(.24, .30, .014, .006), mat.goma, q[0] * (s.W - .11), s.R + .02, q[1] - RA - .012)); });
  if (s.repet) [1, -1].forEach(function (d) { var x = S.lado(s.repet[1], s.repet[0]), o = malla(new THREE.SphereGeometry(.5, 20, 14), mat.ambar, d * x, s.repet[1], s.repet[0]); o.scale.set(.022, .038, .075); G.add(o); });
  if (s.barra) { var bt = [], bq; [[-.62, .60], [-.61, 1.30], [-.50, 1.60], [.50, 1.60], [.61, 1.30], [.62, .60]].forEach(function (v) { bt.push(new THREE.Vector3(v[0], v[1], s.caja[1] - .10)); }); G.add(malla(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bt, false, 'catmullrom', .25), 60, .028, 12), mat.plastico)); [1, -1].forEach(function (d) { bq = new THREE.CatmullRomCurve3([new THREE.Vector3(d * .60, 1.38, s.caja[1] - .10), new THREE.Vector3(d * .62, 1.06, s.caja[1] - .60)]); G.add(malla(new THREE.TubeGeometry(bq, 8, .024, 10), mat.plastico)); }); }
  if (s.escape) (s.escape < 0 ? [s.escape] : s.escape > 1 ? [-.46, .46] : [-.46]).forEach(function (x) { var t = new THREE.CylinderGeometry(.034, .034, .12, 28, 1, true); t.rotateX(Math.PI / 2); var o = malla(t, mat.cromoD, x, s.yb + .075, S.punta(abs(x), s.yb + .09, -1) + .035); G.add(o); });
  if (s.defensa) { [1, -1].forEach(function (d) { var y = s.yb + .055, z = S.punta(.3, y + .03, d); G.add(malla(caja(.86, .055, .05, .02), mat.aluminio, 0, y, z - d * .012)); }); }
  if (s.aleron) { var za = s.lu[2] - .13; G.add(malla(caja(.26, .010, .012, .004), mat.rojoLed, 0, S.techo(za) - .032, S.punta(.1, S.techo(za) - .02, -1) + .004)); }
  if (s.caja) { var hy2 = s.tapa[0][1] - .13, hz2 = S.punta(0, hy2, -1); G.add(malla(caja(.27, .075, .02, .01), mat.negro, 0, hy2, hz2)); }

  G.userData.tipo = tipo; G.userData.medidas = { largo: zN - zT, ancho: s.W * 2, alto: S.techo(-.2), centro: (zN + zT) / 2, frente: zN, cola: zT, ruedas: [s.zF, s.zR], R: s.R };
  G.position.z = -(zN + zT) / 2;
  return memo[tipo] = G;
}

/* ---------- zonas: los mismos códigos del dibujo 2D de la app ---------- */
function zona(tipo, p, n, nombre) {
  var s = T[tipo], S = superficie(s), z = p.z, y = p.y, x = p.x, l = x > 0 ? 'i' : 'd', zN = G(s.frente, max), zT = G(s.cola, min);
  function G(a, f) { return f.apply(0, a.map(function (q) { return q[1]; })); }
  if (nombre === 'lente') return 'pd'; if (/^rojo|^blanco/.test(nombre)) return 'pt';
  var r = Math.hypot(z - (z > 0 ? s.zF : s.zR), y - s.R); if (abs(x) > s.W - .36 && r < s.R + .03) return (z > 0 ? 'rd' : 'rt') + l;
  var cab = S.cabina(abs(x), y, z) < S.bajo(abs(x), y, z);
  if (cab) { if (n.z > .3 && z > s.pb[2] - .1 && y < s.pb[3] - .02) return 'pb'; if (n.z < -.25 && z < s.lu[2] + .1) return 'lu'; if (abs(n.x) < .6) return 'te'; }
  if (!cab && z > s.pb[0] - .1 && n.y > .55) return 'ca';
  if (!cab && n.y > .55 && z < s.puertas[2]) return 'ma';
  if (abs(n.x) < .62) { if (z > 0) return 'pd'; return y > s.porton[1] ? 'ma' : 'pt'; }
  if (z > s.zF + s.R * .9 && y < s.R + S.RA * .75) return 'pd'; if (z < s.zR - s.R * .9 && y < s.R + S.RA * .8) return 'pt';
  if (z > s.puertas[0] - .02) return 'td' + l; if (z > s.puertas[1]) return 'dd' + l; if (z > s.puertas[2] + .02 && r > S.RA + .03) return 'dt' + l; return 'tt' + l;
}

mat.canto = mat.pintura.clone(); mat.canto.side = D; mat.pinturaD = mat.pintura.clone(); mat.pinturaD.side = D; mat.cromoD = mat.cromo.clone(); mat.cromoD.side = D;
(function () { // rejilla de panal
  var c = document.createElement('canvas'); c.width = c.height = 128; var x = c.getContext('2d'); x.fillStyle = '#050607'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#3a3f45'; x.lineWidth = 9; x.beginPath();
  for (var i = -1; i < 3; i++) { x.moveTo(-10, i * 64 - 5); x.lineTo(138, i * 64 + 69); x.moveTo(-10, i * 64 + 69); x.lineTo(138, i * 64 - 5); } x.stroke();
  var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; mat.rejilla = Est(0xffffff, .45, .3, { map: t, side: D });
})();
/* patente chilena */
var pc = document.createElement('canvas'); pc.width = 720; pc.height = 260; var pt = new THREE.CanvasTexture(pc); pt.encoding = THREE.sRGBEncoding; pt.anisotropy = 8; mat.patente = Est(0xffffff, .42, 0, { map: pt });
function patente(txt) {
  var x = pc.getContext('2d'), t = String(txt || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); x.fillStyle = '#fbfbf9'; x.fillRect(0, 0, 720, 260); x.strokeStyle = '#111'; x.lineWidth = 9; x.strokeRect(13, 13, 694, 234); x.fillStyle = '#111'; x.textAlign = 'center'; x.textBaseline = 'middle';
  t = t.length === 6 ? t.slice(0, 2) + '·' + t.slice(2, 4) + '·' + t.slice(4) : t || 'SIN PATENTE'; x.font = '800 ' + (t.length > 9 ? 92 : 142) + 'px "Barlow Condensed",Inter,Arial Narrow,Arial,sans-serif'; x.fillText(t, 360, 118, 650); x.font = '700 34px Inter,Arial,sans-serif'; x.fillText('CHILE', 360, 218); pt.needsUpdate = true;
}
patente('');
function color(hex) { // metálico solo donde se nota: los blancos y negros sólidos quedan limpios
  var c = new THREE.Color(hex), h = {}; c.getHSL(h); var met = h.l > .88 ? 0 : h.l < .13 ? .25 : .42; [mat.pintura, mat.canto, mat.pinturaD].forEach(function (m) { m.color.copy(c).convertSRGBToLinear(); m.metalness = met; m.roughness = h.l > .88 ? .42 : .34; });
}
/* estudio con luces para los reflejos */
function estudio(renderer) {
  var e = new THREE.Scene(), g = new THREE.BoxGeometry(1, 1, 1);
  function luz(x, y, z, a, b, c, i, t) { var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(t || 0xffffff).multiplyScalar(i) })); m.position.set(x, y, z); m.scale.set(a, b, c); e.add(m); }
  var cg = new THREE.SphereGeometry(20, 48, 48), cp = cg.attributes.position, cc = new Float32Array(cp.count * 3);
  for (var i = 0; i < cp.count; i++) { var y = cp.getY(i) / 20, t = paso(0, .55, y), k = paso(.015, -.05, y); [[.46, .16, .11], [.49, .18, .118], [.54, .22, .13]].forEach(function (v, j) { var q = v[0] + (v[1] - v[0]) * t; cc[i * 3 + j] = q + (v[2] - q) * k; }); }
  cg.setAttribute('color', new THREE.BufferAttribute(cc, 3)); var cie = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })); e.add(cie);
  luz(0, 9, 0, 2.6, .1, 13, 4.6); luz(-6.5, 7.5, 0, 1.1, .1, 12, 3.8); luz(6.5, 7.5, 0, 1.1, .1, 12, 3.8);
  luz(13, 4.2, 1, .1, 2.6, 15, 1.9); luz(-13, 4.2, -1, .1, 2.6, 15, 1.6, 0xeaf2ff); luz(2, 4.5, 14, 11, 2.4, .1, 1.9); luz(-2, 4.5, -14, 11, 2.4, .1, 1.6);
  var pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(e, .012).texture; pm.dispose(); return t;
}
// sigue un rayo hasta la carrocería (rápido: no recorre triángulos). Coordenadas del auto.
function rayo(tipo, o, d, lejos) { var f = superficie(T[tipo]).f, t = 0, L = lejos || 14; for (var i = 0; i < 160 && t < L; i++) { var v = f(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t); if (v < .0006) { var p = new THREE.Vector3(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t); return { p: p, n: superficie(T[tipo]).normal(p.x, p.y, p.z) }; } t += max(v * .7, .0008); } return null; }
return { crear: crear, rayo: rayo, zona: zona, color: color, patente: patente, estudio: estudio, materiales: mat, tipos: Object.keys(T) };
};
})(typeof window !== 'undefined' ? window : this);
