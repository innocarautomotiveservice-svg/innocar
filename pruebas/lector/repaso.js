/* Repasa lecturas ya grabadas (GRABA=1 node fotos.js …) con la lógica actual. Uso: node repaso.js archivo.jsonl [ver] */
const fs = require('fs'), G = require('./generador.js'), K = require('./nucleo.js'); globalThis.norm = K.norm; globalThis.GEN = G; const M = {}, ver = process.argv[3];
const comparar = require('./evaluar.js');
for (const linea of fs.readFileSync(process.argv[2], 'utf8').trim().split('\n')) {
  const r = JSON.parse(linea), D = G.datos(r.seed); if (r.plant === 'web' || r.plant === 'simple') D.it.forEach(i => { i.q = 1; i.tot = i.pu; });
  const L = (r.crudo || []).filter(q => q).map(q => { const l = K.cotParse(JSON.parse(JSON.stringify(q))); l.motor = q.motor; return l; });
  let o = L.length ? K.LECTOR.fundir(L.filter((l, i) => i === 0 || l.motor === 1).slice(0, 2)) : []; if (L.length && !K.LECTOR.listo(o)) o = K.LECTOR.fundir(L);
  const R = comparar(D, o, r.nivel);
  const nb = globalThis.NB = globalThis.NB || [0, 0], cd = globalThis.CD = globalThis.CD || [0, 0, 0]; if (r.nivel < 4) { R.nombres.forEach(v => { if (v) { nb[1]++; if (v >= .9) nb[0]++; else if (ver === 'nombres') console.log(r.seed, r.nivel, v, r.plant); } }); R.cods.forEach(v => { if (v >= 0) { cd[1]++; if (v === 1) cd[0]++; if (v === 0) cd[2]++; } }); }
  for (const k of ['TODO', 'nivel ' + r.nivel, 'p:' + r.plant]) { const m = M[k] = M[k] || { fotos: 0, perfectas: 0, lineas: 0, bien: 0, mal_avisado: 0, MAL_SIN_AVISO: 0, falta_avisada: 0, FALTA_SIN_AVISO: 0, sobra: 0, SOBRA_SIN_AVISO: 0, seguras: 0, comprobadas: 0, MAL_COMPROBADO: 0 }; m.fotos++; for (const c in R) if (c in m && c !== 'fotos') m[c] += +R[c]; }
  if (ver && R.det.some(d => new RegExp(ver).test(d))) { console.log('\n#' + r.seed, r.nivel, r.plant, 'aviso:', o.aviso, o.cuadra); R.det.forEach(d => console.log('  ', d)); if (process.argv[4]) L.forEach(l => console.log(l.texto.replace(/^/gm, '      | ') + '\n      ---', JSON.stringify(l.pie))); }
}
const nb = globalThis.NB, cd = globalThis.CD; console.log('nombre igual o casi (≥90%): ' + nb[0] + '/' + nb[1] + ' · código exacto: ' + cd[0] + '/' + cd[1] + ' · código malo sin aviso: ' + cd[2]);
console.table(Object.fromEntries(Object.entries(M).sort()));
