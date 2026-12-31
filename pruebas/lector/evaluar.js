/* Compara lo leído con la respuesta correcta. Usa el lector nuevo (cotLeerFoto) y si no existe, el antiguo. */
var EVAL_foto = async function (seed, nivel) {
  var D = GEN.datos(seed), c = GEN.dibuja(D), e = GEN.estropea(c, nivel, seed), url = e.url || e.toDataURL('image/png'), t0 = performance.now(), l;
  var im = new Image(); await new Promise(function (k) { im.onload = k; im.src = url; });
  if (window.cotLeerFoto) l = await cotLeerFoto(im);
  else { var k = Math.min(1, 2000 / Math.max(im.width, im.height)), q = document.createElement('canvas'); q.width = Math.round(im.width * k); q.height = Math.round(im.height * k); q.getContext('2d').drawImage(im, 0, 0, q.width, q.height); l = cotParse(await new Promise(function (ok) { ocrLeer(q.toDataURL('image/jpeg', .9), ok); })); }
  l = l || []; var R = comparar(D, l, nivel); R.ms = Math.round(performance.now() - t0); if (window.GRABA) R.crudo = (l.lecturas || []).map(function (q) { return q.r; }); return R;
};
function comparar(D, l, nivel) {
   var R = { seed: D.seed, nivel: nivel, plant: D.plant, lineas: D.it.length, bien: 0, mal_avisado: 0, MAL_SIN_AVISO: 0, falta_avisada: 0, FALTA_SIN_AVISO: 0, sobra: 0, SOBRA_SIN_AVISO: 0, seguras: 0, comprobadas: 0, MAL_COMPROBADO: 0, rechazadas: l.length ? 0 : 1, det: [] };
  var sim = function (a, b) { a = norm(a); b = norm(b); var s = {}, i, n = 0; for (i = 0; i < a.length - 1; i++)s[a.substr(i, 2)] = (s[a.substr(i, 2)] || 0) + 1; for (i = 0; i < b.length - 1; i++)if (s[b.substr(i, 2)]-- > 0) n++; return 2 * n / Math.max(1, a.length + b.length - 2); };
  /* costo real por unidad: con descuento es total/cantidad */
  var libre = l.map(function (x, i) { return i; }), par = []; D.it.forEach(function (t, a) { l.forEach(function (x, b) { var pu = Math.round(t.tot / t.q); par.push({ a: a, b: b, s: sim(t.n, x.n) + (Math.abs(x.pu - pu) <= 1 ? .7 : 0) + (t.cod && x.cod === t.cod ? .7 : 0) }); }); });
  par.sort(function (x, y) { return y.s - x.s; }); var A = {}, B = {}; par.forEach(function (p) { if (p.s < .45 || p.a in A || p.b in B) return; A[p.a] = p.b; B[p.b] = p.a; });
  var falta = !l.length || !!l.aviso;
  D.it.forEach(function (t, a) { var pu = Math.round(t.tot / t.q); if (!(a in A)) { R[falta ? 'falta_avisada' : 'FALTA_SIN_AVISO']++; R.det.push('FALTA ' + t.n + ' ' + pu); return; } var x = l[A[a]], ok = Math.abs(x.pu - pu) <= 1 && +x.q === t.q, seg = l.nuevo ? !!x.seg : true, com = l.nuevo && x.seg === 2; if (com) { R.comprobadas++; if (!ok) R.MAL_COMPROBADO++; } if (seg) R.seguras++; if (ok) { R.bien++; if (!seg) R.det.push('ok-dudosa ' + t.n + ' ' + pu + (x.por ? ' [' + x.por + ']' : '')); } else { R[seg ? 'MAL_SIN_AVISO' : 'mal_avisado']++; R.det.push((com ? 'MAL2 ' : seg ? 'MAL ' : 'mal ') + t.n + ' ' + t.q + 'x' + pu + ' -> ' + x.q + 'x' + x.pu + ' «' + x.n + '»'); } });
  l.forEach(function (x, b) { if (!(b in B)) { R.sobra++; if (l.nuevo ? x.seg : 1) R.SOBRA_SIN_AVISO++; R.det.push('SOBRA ' + x.n + ' ' + x.q + 'x' + x.pu + (x.seg ? ' SEG' : '')); } });
  R.perfectas = R.bien === D.it.length && !R.sobra; R.leido = l.length ? l.texto || '' : ''; R.nombres = D.it.map(function (t, a) { return a in A ? +sim(t.n, l[A[a]].n).toFixed(2) : 0; }); R.cods = /tabla|descuento|web/.test(D.plant) ? D.it.map(function (t, a) { return a in A ? l[A[a]].cod === t.cod ? 1 : l[A[a]].dcod ? 2 : 0 : -1; }) : []; return R;
}
if (typeof module !== 'undefined') module.exports = comparar; else window.EVAL = EVAL_foto;
