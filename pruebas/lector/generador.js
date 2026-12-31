/* Genera cotizaciones de proveedor inventadas (con su respuesta correcta) y las estropea como una foto real.
   Todo sale de una semilla: el caso N siempre es la misma imagen. */
(function (G) {
  function azar(seed) { var a = (seed * 2654435761) >>> 0 || 1; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  var REP = ['Pastilla freno delantera', 'Pastilla freno trasera', 'Disco freno delantero', 'Disco freno trasero', 'Filtro de aceite', 'Filtro de aire', 'Filtro polen', 'Filtro combustible', 'Amortiguador delantero derecho', 'Amortiguador delantero izquierdo', 'Amortiguador trasero', 'Bujia iridium', 'Kit distribucion', 'Correa accesorios', 'Bomba de agua', 'Termostato', 'Empaquetadura culata', 'Reten cigueñal', 'Rotula inferior', 'Terminal direccion', 'Bieleta estabilizadora', 'Rodamiento rueda delantera', 'Kit embrague', 'Sensor oxigeno', 'Sensor ABS', 'Radiador', 'Aceite 5W30 4 litros', 'Refrigerante rojo', 'Liquido de frenos DOT4', 'Bandeja suspension', 'Soporte motor', 'Bateria 60AH', 'Bobina encendido', 'Homocinetica', 'Balata trasera', 'Cilindro de rueda', 'Tensor correa', 'Plumilla', 'Ampolleta H7', 'Cazoleta amortiguador'];
  var MAR = ['Bosch', 'Monroe', 'KYB', 'Gates', 'NGK', 'Mann', 'SKF', 'Brembo', 'Valeo', 'Denso', 'TRW', 'Hanzo', 'Mobis', 'Frasle', 'Original', 'Alternativo', '', '', ''];
  var PROV = ['Repuestos Bío Bío', 'Autopartes del Sur', 'Comercial Los Ángeles', 'Importadora Pacífico', 'Repuestos Talcahuano', 'Casa del Repuesto'];
  function $(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function datos(seed) {
    var r = azar(seed), ent = function (a, b) { return a + Math.floor(r() * (b - a + 1)); }, de = function (l) { return l[Math.floor(r() * l.length)]; };
    var plant = de(['tabla', 'tabla', 'cantprimero', 'chat', 'chat', 'chatoscuro', 'web', 'boleta', 'simple', 'descuento']);
    var n = ent(1, plant === 'web' ? 4 : 9), it = [], usados = {};
    while (it.length < n) {
      var nom = de(REP); if (usados[nom]) continue; usados[nom] = 1; var m = de(MAR); if (m) nom += ' ' + m;
      var L = 'ABCDEFGHJKLMNPRSTUVWXYZ', cod = de([function () { return L[ent(0, 22)] + L[ent(0, 22)] + ent(1000, 99999); }, function () { return ent(10000, 99999) + '-' + L[ent(0, 22)] + ent(100, 999); }, function () { return String(ent(1000000, 99999999)); }])();
      var pu = de([function () { return ent(2, 99) * 1000 + 990; }, function () { return ent(20, 3000) * 100 + de([0, 50, 90]); }, function () { return ent(2500, 280000); }])();
      it.push({ n: nom, cod: cod, q: r() < .6 ? 1 : ent(2, 8), pu: pu, d: plant === 'descuento' ? de([0, 5, 10, 15, 20]) : 0 });
    }
    it.forEach(function (x) { x.tot = Math.round(x.q * x.pu * (1 - x.d / 100)); });
    var suma = it.reduce(function (s, x) { return s + x.tot; }, 0), conIva = r() < .4;
    return { seed: seed, plant: plant, it: it, prov: de(PROV), suma: suma, conIva: conIva, iva: Math.round(suma * .19), r: r, ent: ent, de: de, peso: r() < .6 ? '$' : r() < .5 ? '$ ' : '' };
  }
  function dibuja(D) {
    var c = document.createElement('canvas'), x, W, y = 0, r = D.r, de = D.de, P = function (n) { return D.peso + $(n); }, fam = de(['Liberation Sans', 'DejaVu Sans', 'Liberation Serif', 'Liberation Sans Narrow', 'Open Sans', 'Roboto', 'DejaVu Sans Condensed']);
    var ini = function (w, h, bg) { c.width = W = w; c.height = h; x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, w, h); x.textBaseline = 'alphabetic'; };
    var T = function (t, px, py, f, col, al) { x.font = f; x.fillStyle = col || '#111'; x.textAlign = al || 'left'; x.fillText(t, px, py); };
    var n = D.it.length, F = function (s, b) { return (b ? 'bold ' : '') + s + 'px "' + fam + '"'; };
    if (/tabla|cantprimero|simple|descuento/.test(D.plant)) {
      ini(1240, 420 + n * 46 + 260, '#fff'); T(D.prov, 60, 80, F(38, 1)); T('RUT: 76.' + D.ent(100, 999) + '.' + D.ent(100, 999) + '-' + D.ent(0, 9), 60, 118, F(22)); T('COTIZACION N° ' + D.ent(1000, 99999), 1180, 80, F(28, 1), '#111', 'right'); T('Fecha: 14/11/2026', 1180, 118, F(22), '#111', 'right'); T('Cliente: Taller de prueba', 60, 175, F(22)); T('Vehiculo: Mazda CX-5 2018', 60, 208, F(22));
      var cols = D.plant === 'tabla' ? [['Código', 60, 'l', 'cod'], ['Descripción', 270, 'l', 'n'], ['Cant.', 800, 'r', 'q'], ['P. Unit.', 980, 'r', 'pu'], ['Total', 1180, 'r', 'tot']]
        : D.plant === 'cantprimero' ? [['Cant', 110, 'r', 'q'], ['Detalle', 160, 'l', 'n'], ['Valor unitario', 940, 'r', 'pu'], ['Total', 1180, 'r', 'tot']]
          : D.plant === 'descuento' ? [['Código', 60, 'l', 'cod'], ['Descripción', 240, 'l', 'n'], ['Cant', 740, 'r', 'q'], ['Precio', 890, 'r', 'pu'], ['Dcto', 1000, 'r', 'd'], ['Total', 1180, 'r', 'tot']]
            : [['Descripción', 60, 'l', 'n'], ['Precio', 1180, 'r', 'tot']];
      if (D.plant === 'simple') D.it.forEach(function (i) { i.q = 1; i.tot = i.pu; }), D.suma = D.it.reduce(function (s, i) { return s + i.pu; }, 0), D.iva = Math.round(D.suma * .19);
      y = 280; var cab = r() < .5, reja = r() < .5, unis = r() < .3; if (cab) { x.fillStyle = de(['#1d3b72', '#333', '#8a1515']); x.fillRect(50, y - 32, 1140, 46); }
      cols.forEach(function (k) { T(k[0], k[1], y, F(22, 1), cab ? '#fff' : '#111', k[2] === 'r' ? 'right' : 'left'); }); y += 50;
      D.it.forEach(function (i, j) { if (!reja && j % 2 && cab) { x.fillStyle = '#eef1f7'; x.fillRect(50, y - 32, 1140, 46); } cols.forEach(function (k) { var v = i[k[3]]; v = k[3] === 'pu' || k[3] === 'tot' ? P(v) : k[3] === 'd' ? v + '%' : k[3] === 'q' && unis ? v + ',00' : String(v); T(v, k[1], y, F(23), '#111', k[2] === 'r' ? 'right' : 'left'); }); if (reja) { x.strokeStyle = '#888'; x.strokeRect(50, y - 32, 1140, 46); } y += 46; });
      y += 24; var pie = D.plant === 'simple' && r() < .5 ? [] : D.conIva ? [['Neto', D.suma], ['IVA 19%', D.iva], ['Total', D.suma + D.iva]] : [['TOTAL', D.suma]]; D.pie = pie.length > 0; pie.forEach(function (p) { T(p[0], 960, y, F(24, 1), '#111', 'right'); T(P(p[1]), 1180, y, F(24, 1), '#111', 'right'); y += 40; });
      T('Validez de la oferta: 5 días. Precios sujetos a stock.', 60, y + 40, F(18), '#444');
    } else if (/chat/.test(D.plant)) {
      var os = D.plant === 'chatoscuro', unidad = r() < .5; ini(1080, 330 + n * 62 + 220, os ? '#0b141a' : '#efe7dd'); x.fillStyle = os ? '#202c33' : '#075e54'; x.fillRect(0, 0, W, 130); T(D.prov, 150, 62, F(36, 1), '#fff'); T('en línea', 150, 104, F(26), '#d5e5e2');
      x.fillStyle = os ? '#202c33' : '#fff'; x.beginPath(); x.roundRect(30, 170, 1000, n * 62 + 170, 20); x.fill(); y = 230; var tc = os ? '#e9edef' : '#111b21'; T(de(['Hola, te cotizo:', 'Buenas tardes', 'Estimado, precios:']), 60, y, F(34), tc); y += 62;
      D.it.forEach(function (i) { var t = i.n + (i.q > 1 ? unidad ? ' x' + i.q : ' x ' + i.q : '') + ' ' + (D.peso || '$') + $(i.pu); if (i.q > 1) t += ' c/u'; T(t, 60, y, F(33), tc); y += 62; }); T('14:32', 1000, y, F(22), '#8696a0', 'right'); D.pie = false;
    } else if (D.plant === 'web') {
      ini(1080, 200 + n * 230, '#fff'); T(D.prov, 50, 80, F(40, 1), '#b3261e'); y = 180;
      D.it.forEach(function (i) { i.q = 1; i.tot = i.pu; x.fillStyle = '#ddd'; x.fillRect(50, y - 20, 160, 160); T(i.n, 240, y + 15, F(32, 1)); T('SKU: ' + i.cod, 240, y + 60, F(25), '#666'); T('$' + $(i.pu), 240, y + 115, F(38, 1), '#b3261e'); y += 230; }); D.pie = false;
    } else {
      fam = de(['Liberation Mono', 'DejaVu Sans Mono']); ini(620, 280 + n * 78 + 220, '#fbfaf6'); T(D.prov.toUpperCase(), 310, 60, F(28, 1), '#222', 'center'); T('COTIZACION ' + D.ent(1000, 9999), 310, 100, F(24), '#222', 'center'); y = 170;
      D.it.forEach(function (i) { T(i.n.toUpperCase().slice(0, 38), 30, y, F(22), '#222'); T(i.q + ' x ' + $(i.pu), 60, y + 32, F(24), '#222'); T($(i.tot), 590, y + 32, F(24), '#222', 'right'); y += 78; }); y += 20; T('TOTAL', 30, y, F(28, 1), '#222'); T('$' + $(D.suma), 590, y, F(28, 1), '#222', 'right'); D.pie = true; D.conIva = false;
    }
    return c;
  }
  /* niveles: 0 pantallazo limpio · 1 foto buena · 2 foto regular · 3 foto mala · 4 foto pésima */
  function estropea(c, nivel, seed) {
    var r = azar(seed * 31 + 7), u = function (a, b) { return a + r() * (b - a); }; if (!nivel) return c;
    var esc = [1, u(.9, 1.1), u(.7, .95), u(.55, .8), u(.38, .6)][nivel], ang = u(-1, 1) * [0, .8, 2, 3.5, 5][nivel], bl = [0, u(0, .5), u(.3, .9), u(.6, 1.2), u(.8, 1.7)][nivel], con = [1, u(.85, 1), u(.6, .85), u(.35, .6), u(.18, .4)][nivel], som = [0, .1, .3, .5, .6][nivel] * r(), rui = [0, 4, 9, 15, 22][nivel] * r(), jq = [1, .92, .8, .65, .45][nivel];
    var W = Math.round(c.width * esc + 60), H = Math.round(c.height * esc + 60), d = document.createElement('canvas'); d.width = W; d.height = H; var x = d.getContext('2d', { willReadFrequently: true }); var fondo = Math.round(u(70, 200)); x.fillStyle = 'rgb(' + fondo + ',' + (fondo - 10) + ',' + (fondo - 25) + ')'; x.fillRect(0, 0, W, H);
    x.save(); x.translate(W / 2, H / 2); x.rotate(ang * Math.PI / 180); if (nivel > 1) x.transform(1, u(-.012, .012) * nivel / 2, u(-.02, .02) * nivel / 2, 1, 0, 0); x.filter = 'blur(' + bl.toFixed(2) + 'px)'; x.imageSmoothingQuality = 'high'; x.drawImage(c, -c.width * esc / 2, -c.height * esc / 2, c.width * esc, c.height * esc); x.restore();
    var I = x.getImageData(0, 0, W, H), p = I.data, sa = u(0, 6.28), cx = Math.cos(sa), cy = Math.sin(sa), base = u(60, 200) * (1 - con), i, j, k = 0, ruido, g;
    for (j = 0; j < H; j++)for (i = 0; i < W; i++, k += 4) { g = 1 - som * (.5 + .5 * Math.tanh(4 * ((i / W - .5) * cx + (j / H - .5) * cy))); ruido = (r() + r() + r() - 1.5) * rui * 1.4; p[k] = (p[k] * con + base) * g + ruido; p[k + 1] = (p[k + 1] * con + base) * g + ruido; p[k + 2] = (p[k + 2] * con + base) * g * .97 + ruido; }
    x.putImageData(I, 0, 0); return { url: d.toDataURL('image/jpeg', jq) };
  }
  G.GEN = { datos: datos, dibuja: dibuja, estropea: estropea, azar: azar, REP: REP, MAR: MAR };
  if (typeof module !== 'undefined') module.exports = G.GEN;
})(typeof window !== 'undefined' ? window : globalThis);
