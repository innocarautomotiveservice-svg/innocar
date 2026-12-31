/* Saca de index.html las funciones que entienden la cotización, para probarlas sin navegador (miles por segundo). */
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '../..'), h = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
const corte = (a, b) => { const i = h.indexOf(a), j = h.indexOf(b, i); if (i < 0 || j < 0) throw Error('no encuentro ' + a); return h.slice(i, j); };
const src = corte('function norm(s)', 'function rutN(') + corte('/* --- lectura de cotizaciones --- */', 'function cotMoLista()') + corte('/* nombres del proveedor en MAYÚSCULAS', '/* qué repuesto de la orden');
module.exports = Object.assign(new Function(src + ';return{cotParse:cotParse,norm:norm}')(), { LECTOR: require(path.join(R, 'lector.js')) });
