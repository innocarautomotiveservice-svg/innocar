/* INNOCAR en el navegador (iPhone, iPad o computador).
   Dentro del APK de Android no hace nada: allá manda Android.
   Aquí se arman en el mismo equipo: el PDF tamaño carta, el envío por WhatsApp
   (con el menú Compartir), la cola de subidas a Google Drive y el modo sin internet. */
(function () {
  if (window.InnocarAndroid) return;
  var esIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  window.INNOCAR_WEB = true;

  // ---------- Avisos cortos ----------
  function avisar(t) {
    var d = document.getElementById('web-toast');
    if (!d) {
      d = document.createElement('div'); d.id = 'web-toast';
      d.style.cssText = 'position:fixed;left:50%;bottom:calc(84px + env(safe-area-inset-bottom));transform:translateX(-50%);max-width:86%;background:rgba(10,35,80,.94);color:#fff;padding:11px 16px;border-radius:14px;font:600 14px -apple-system,system-ui,sans-serif;z-index:99999;text-align:center;transition:opacity .25s;pointer-events:none';
      document.body.appendChild(d);
    }
    d.textContent = t; d.style.opacity = '1'; clearTimeout(d._t); d._t = setTimeout(function () { d.style.opacity = '0'; }, 2600);
  }

  // ---------- Librerías de PDF (se cargan solo cuando se necesitan) ----------
  // ---------- Lector de texto en fotos (facturas y cotizaciones), en el mismo equipo ----------
  var ocrW = null;
  function ocrWorker() {
    if (ocrW) return ocrW;
    ocrW = new Promise(function (ok, mal) {
      if (window.Tesseract) return ok();
      var s = document.createElement('script'); s.src = 'vendor/ocr/tesseract.min.js'; s.onload = ok; s.onerror = function () { mal(new Error('sin lector')); }; document.head.appendChild(s);
    }).then(function () {
      var base = new URL('vendor/ocr/', location.href).href;
      return window.Tesseract.createWorker('spa', 1, { workerPath: base + 'worker.min.js', corePath: base, langPath: base, gzip: true, cacheMethod: 'write' });
    });
    ocrW.catch(function () { ocrW = null; });
    return ocrW;
  }
  function leerTexto(id, img) {
    var fin = function (r) { try { if (window.INNOCAR_OCR) window.INNOCAR_OCR(id, r); } catch (e) {} };
    var src = /^data:/.test(img) ? img : 'data:image/jpeg;base64,' + img;
    var im = new Image();
    im.onload = function () {
      ocrWorker().then(function (w) {
        // El chasis se lee solo con letras y números; al terminar el lector vuelve a como estaba
        var o = window.INNOCAR_OCR_OPC;
        if (!o) return w.recognize(im);
        var normal = function () { return w.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '6' }); };
        return w.setParameters({ tessedit_char_whitelist: o.lista || '', tessedit_pageseg_mode: o.psm || '6' }).then(function () { return w.recognize(im); })
          .then(function (r) { return normal().then(function () { return r; }); }, function (e) { return normal().then(function () { throw e; }); });
      }).then(function (r) {
        var d = r && r.data, lineas = [];
        ((d && d.lines) || []).forEach(function (l) { var t = String(l.text || '').replace(/\s+$/, ''); if (!t.trim()) return; var b = l.bbox; lineas.push({ t: t, x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 }); });
        fin({ lineas: lineas, ancho: im.naturalWidth, alto: im.naturalHeight });
      }).catch(function () { fin(null); });
    };
    im.onerror = function () { fin(null); };
    im.src = src;
  }
  window.INNOCAR_OCR_WEB = leerTexto;

  var libs = null;
  function cargarLibs() {
    if (libs) return libs;
    function js(src) { return new Promise(function (ok, mal) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { mal(new Error('No se pudo cargar ' + src)); }; document.head.appendChild(s); }); }
    libs = js('vendor/html2canvas.min.js').then(function () { return js('vendor/jspdf.umd.min.js'); });
    libs.catch(function () { libs = null; });
    return libs;
  }

  // ---------- PDF tamaño carta hecho en el equipo ----------
  var MARGEN = 12, CARTA_W = 215.9, CARTA_H = 279.4, ANCHO_PX = 726;
  function crearPdf(html, nombre) {
    var pieTxt = '';
    return cargarLibs().then(function () {
      return new Promise(function (ok, mal) {
        var f = document.createElement('iframe');
        f.setAttribute('aria-hidden', 'true');
        f.style.cssText = 'position:fixed;left:-10000px;top:0;width:' + ANCHO_PX + 'px;height:1200px;border:0;visibility:hidden';
        document.body.appendChild(f);
        // En el PDF valen las reglas de impresión de la app
        html = String(html).replace(/@media\s+print/g, '@media all').replace(/@media\s+screen/g, '@media not all')
          .replace('</head>', '<style>html,body{margin:0!important;padding:0!important;width:' + ANCHO_PX + 'px;background:#fff!important}</style></head>');
        var d = f.contentDocument; d.open(); d.write(html); d.close();
        var listo = function () {
          var imgs = Array.prototype.slice.call(d.images);
          Promise.all(imgs.map(function (im) { return im.complete ? 0 : new Promise(function (r) { im.onload = im.onerror = r; }); })).then(function () {
            pieTxt = (function () { var e = d.querySelector('.sx-pie'); return e ? e.textContent.trim() : ''; })();
            return window.html2canvas(d.body, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, windowWidth: ANCHO_PX, width: ANCHO_PX });
          }).then(function (cv) {
            f.remove();
            var J = window.jspdf.jsPDF, pdf = new J({ unit: 'mm', format: 'letter', orientation: 'portrait', compress: true });
            var anchoMm = CARTA_W - 2 * MARGEN, altoMm = CARTA_H - 2 * MARGEN, pxPorMm = cv.width / anchoMm, altoPag = Math.floor(altoMm * pxPorMm);
            var cortes = cortarPaginas(cv, altoPag), y = 0;
            var nPag = 0;
            cortes.forEach(function (fin) {
              var h = fin - y; if (h <= 0) return;
              if (vacia(cv, y, fin)) { y = fin; return; } // no agrega hojas en blanco
              var p = document.createElement('canvas'); p.width = cv.width; p.height = h;
              var cx = p.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, p.width, h); cx.drawImage(cv, 0, y, cv.width, h, 0, 0, cv.width, h);
              if (nPag++ > 0) pdf.addPage('letter', 'portrait');
              pdf.addImage(p.toDataURL('image/jpeg', 0.9), 'JPEG', MARGEN, MARGEN, anchoMm, h / pxPorMm, undefined, 'FAST');
              y = fin;
            });
            try { var nt = pdf.getNumberOfPages(); for (var ip = 1; ip <= nt; ip++) { pdf.setPage(ip); pdf.setFontSize(8); pdf.setTextColor(107, 119, 133); pdf.text('Página ' + ip + ' de ' + nt, CARTA_W - MARGEN, CARTA_H - 5, { align: 'right' }); if (pieTxt) pdf.text(pieTxt, MARGEN, CARTA_H - 5); } } catch (e) {}
            var blob = pdf.output('blob');
            ok(new File([blob], nombreSeguro(nombre), { type: 'application/pdf' }));
          }).catch(function (e) { try { f.remove(); } catch (x) {} mal(e); });
        };
        if (d.readyState === 'complete') setTimeout(listo, 120); else f.onload = function () { setTimeout(listo, 120); };
      });
    });
  }
  // Corta en una fila blanca para no partir una línea de texto por la mitad
  function cortarPaginas(cv, altoPag) {
    var cx = cv.getContext('2d'), W = cv.width, H = cv.height, out = [], y = 0;
    function blanca(fila) {
      var d = cx.getImageData(0, fila, W, 1).data;
      for (var i = 0; i < d.length; i += 16) if (d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235) return false;
      return true;
    }
    while (H - y > altoPag) {
      var obj = y + altoPag, c = obj, lim = Math.max(y + altoPag * 0.6, obj - 400);
      while (c > lim && !blanca(c)) c -= 2;
      out.push(c > lim ? c : obj); y = out[out.length - 1];
    }
    out.push(H);
    return out;
  }
  function vacia(cv, y0, y1) {
    var cx = cv.getContext('2d'), W = cv.width;
    for (var y = y0; y < y1; y += 6) { var d = cx.getImageData(0, y, W, 1).data; for (var i = 0; i < d.length; i += 24) if (d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235) return false; }
    return true;
  }
  function nombreSeguro(n) { n = String(n || 'INNOCAR').replace(/[\\/:*?"<>|]/g, '-').slice(0, 120); return /\.pdf$/i.test(n) ? n : n + '.pdf'; }

  // ---------- Entregar un archivo: Compartir (iPhone) o descargar ----------
  // Compartir necesita un toque del usuario: cuando el PDF está listo se muestra un botón.
  function ofrecer(file, titulo, boton, despues) {
    var tt = document.getElementById('web-toast'); if (tt) tt.style.opacity = '0';
    var puede = navigator.share && navigator.canShare && navigator.canShare({ files: [file] });
    var o = document.createElement('div');
    o.style.cssText = 'position:fixed;inset:0;z-index:99998;background:rgba(10,20,40,.45);display:flex;align-items:flex-end;justify-content:center;font-family:-apple-system,system-ui,sans-serif';
    o.innerHTML = '<div style="background:#f3f5f8;width:100%;max-width:520px;border-radius:22px 22px 0 0;padding:20px 18px calc(18px + env(safe-area-inset-bottom));box-shadow:0 -8px 30px rgba(0,0,0,.25)">'
      + '<div style="font-weight:800;font-size:18px;color:#0a2350;margin-bottom:4px">' + titulo + '</div>'
      + '<div style="font-size:13px;color:#5b6b85;margin-bottom:14px;word-break:break-word">📄 ' + file.name + '</div>'
      + '<button type="button" data-ok style="width:100%;border:0;border-radius:14px;padding:15px;font-weight:800;font-size:16px;font-family:inherit;color:#fff;background:' + (/WhatsApp/.test(boton) ? '#15803d' : '#003781') + '">' + (puede ? boton : 'Descargar PDF') + '</button>'
      + '<button type="button" data-no style="width:100%;border:0;background:none;padding:12px;font-weight:600;font-size:15px;font-family:inherit;color:#5b6b85">Cancelar</button></div>';
    document.body.appendChild(o);
    var cerrar = function () { o.remove(); };
    o.querySelector('[data-no]').onclick = cerrar;
    o.onclick = function (e) { if (e.target === o) cerrar(); };
    o.querySelector('[data-ok]').onclick = function () {
      cerrar();
      if (puede) navigator.share({ files: [file], title: file.name }).then(function () { despues && despues(); }).catch(function () {});
      else { descargar(file); despues && despues(); }
    };
  }
  function descargar(blob, nombre) {
    var u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u; a.download = nombre || blob.name || 'archivo'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 30000);
  }
  function copiar(t) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).catch(copiarViejo.bind(null, t)); } catch (e) {}
    copiarViejo(t);
  }
  function copiarViejo(t) { var x = document.createElement('textarea'); x.value = t; x.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(x); x.select(); try { document.execCommand('copy'); } catch (e) {} x.remove(); }
  function abrir(u) {
    if (/^(whatsapp|tel|mailto|sms):/i.test(u)) { location.href = u; return; }
    var w = abrir0.call(window, u, '_blank'); if (!w) location.href = u;
  }
  var abrir0 = window.open;

  // ---------- Cola de subidas a Google Drive (guardada en el equipo) ----------
  var CFG = 'innocar_drive_web', ULT = 'innocar_drive_ultimo', trabajando = false, ultimoError = '';
  function cfg() { try { return JSON.parse(localStorage.getItem(CFG) || '{}'); } catch (e) { return {}; } }
  var dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (ok, mal) { var r = indexedDB.open('innocar_drive', 1); r.onupgradeneeded = function () { r.result.createObjectStore('cola'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { mal(r.error); }; });
    return dbp;
  }
  function tx(modo, fn) { return db().then(function (d) { return new Promise(function (ok, mal) { var t = d.transaction('cola', modo), s = t.objectStore('cola'), r = fn(s); t.oncomplete = function () { ok(r && r.result); }; t.onerror = function () { mal(t.error); }; }); }); }
  function claves() { return tx('readonly', function (s) { return s.getAllKeys(); }).then(function (k) { return (k || []).sort(); }); }
  function encolar(json) {
    var o = JSON.parse(json), cola = String(o.cola || '').replace(/[^A-Za-z0-9_]/g, '');
    var pri = o.tipo === 'foto' ? 9 : (o.tipo === 'portal' || o.tipo === 'reabrir') ? 0 : 5;
    var id = pri + '_' + Date.now() + '_' + (cola || Math.floor(Math.random() * 1000));
    return claves().then(function (k) {
      return tx('readwrite', function (s) { if (cola) k.forEach(function (x) { if (x.slice(-cola.length - 1) === '_' + cola) s.delete(x); }); s.put(json, id); });
    }).then(subir);
  }
  function enviar(cuerpo) {
    var c = cfg();
    if (!/^https:\/\//.test(c.url || '')) return Promise.reject(new Error('link inválido'));
    cuerpo.clave = c.clave || '';
    return fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(cuerpo), redirect: 'follow' })
      .then(function (r) { return r.text().then(function (t) { try { return JSON.parse(t); } catch (e) { throw new Error(r.ok ? 'el link no es del script INNOCAR o no tiene acceso para "Cualquier usuario"' : 'error ' + r.status); } }); });
  }
  function subir() {
    if (trabajando || !cfg().url) return informar();
    if (!navigator.onLine) { ultimoError = 'Sin internet: se subirá al volver la señal'; return informar(); }
    trabajando = true;
    return claves().then(function (k) {
      if (!k.length) { trabajando = false; return informar(); }
      var id = k[0];
      return tx('readonly', function (s) { return s.get(id); }).then(function (json) {
        var o = JSON.parse(json), m = { uid: o.uid || '', carpetas: o.carpetas || [], nombre: o.nombre || '' };
        if (o.tipo === 'portal') { m.tipo = 'portal'; m.tok = o.tok; m.datos = o.datos; }
        else if (o.tipo === 'foto') { m.tipo = 'archivo'; m.mime = 'image/jpeg'; m.base64 = o.base64; }
        else if (o.tipo === 'reabrir') { m.tipo = 'reabrir'; m.tok = o.tok; }
        else if (o.tipo === 'respaldo') { m.tipo = 'respaldo'; m.mime = 'application/json'; m.base64 = btoa(unescape(encodeURIComponent(o.texto || ''))); }
        else { m.tipo = 'html'; m.html = o.html; } // Google arma el PDF desde la página
        return enviar(m).then(function (r) {
          if (!r.ok) { ultimoError = 'Drive respondió: ' + (r.error || 'error desconocido'); return false; }
          ultimoError = '';
          var d = new Date(), p = function (n) { return ('0' + n).slice(-2); };
          localStorage.setItem(ULT, (o.nombre || '') + ' · ' + p(d.getDate()) + '-' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()));
          return tx('readwrite', function (s) { s.delete(id); }).then(function () { return true; });
        });
      }).catch(function (e) {
        if (e instanceof SyntaxError) return tx('readwrite', function (s) { s.delete(id); }).then(function () { return true; });
        ultimoError = 'Sin conexión con Drive, se reintentará (' + e.message + ')'; return false;
      });
    }).then(function (seguir) { trabajando = false; informar(); if (seguir) setTimeout(subir, 300); }, function () { trabajando = false; informar(); });
  }
  function informar() {
    return claves().then(function (k) {
      try { window.INNOCAR_DRIVE_ESTADO && window.INNOCAR_DRIVE_ESTADO({ pendientes: k.length, ultimo: localStorage.getItem(ULT) || '', error: ultimoError }); } catch (e) {}
    }, function () {});
  }
  window.addEventListener('online', function () { ultimoError = ''; subir(); });
  setInterval(function () { if (!document.hidden) subir(); }, 60000);

  // ---------- El "puente" que usa la app (mismo nombre que en Android) ----------
  window.InnocarAndroid = { __web: true,
    openExternal: abrir,
    leerTexto: function (id, img) { leerTexto(id, img); },
    ocrOk: function () { return true; },
    toast: function (t) { avisar(String(t)); },
    copiar: function (t) { copiar(String(t)); },
    vibrar: function (p) { try { var v = JSON.parse(p); if (navigator.vibrate) navigator.vibrate(v); else if (window.INNOCAR_HAPTIC) window.INNOCAR_HAPTIC(v); } catch (e) {} },
    listo: function () {},
    print: function () { window.print(); },
    share: function (ti, tx2) { if (navigator.share) navigator.share({ title: ti, text: tx2 }).catch(function () {}); else { copiar(tx2); avisar('Texto copiado'); } },
    saveFile: function (n, mime, b64) {
      var bin = atob(b64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      var f = new File([u], n, { type: mime });
      if (esIOS && navigator.canShare && navigator.canShare({ files: [f] })) ofrecer(f, 'Archivo listo', 'Guardar o compartir');
      else descargar(f, n);
    },
    whatsapps: function () { return 'web'; },
    pdfWhatsapp: function (j) {
      var d = JSON.parse(j);
      if (d.texto) copiar(d.texto); // se copia ahora (con el toque) para pegarlo en WhatsApp
      avisar('Creando PDF…');
      crearPdf(d.html, d.nombre).then(function (f) {
        if (navigator.canShare && navigator.canShare({ files: [f] })) ofrecer(f, 'PDF listo', 'Enviar por WhatsApp', function () { avisar('El mensaje está copiado: pégalo en WhatsApp'); });
        else { descargar(f); abrir((d.tel ? 'https://wa.me/' + String(d.tel).replace(/\D/g, '') : 'https://api.whatsapp.com/send') + '?text=' + encodeURIComponent(d.texto || '')); avisar('PDF descargado: adjúntalo en WhatsApp'); }
      }).catch(function (e) { avisar('No se pudo crear el PDF: ' + e.message); });
    },
    waTexto: function (tel, txt) { abrir((tel ? 'https://wa.me/' + String(tel).replace(/\D/g, '') : 'https://api.whatsapp.com/send') + '?text=' + encodeURIComponent(txt || '')); },
    pdfGuardar: function (j) {
      var d = JSON.parse(j); avisar('Creando PDF…');
      crearPdf(d.html, d.nombre).then(function (f) {
        if (esIOS && navigator.canShare && navigator.canShare({ files: [f] })) ofrecer(f, 'PDF listo', 'Guardar o compartir');
        else { descargar(f); avisar('PDF descargado'); }
      }).catch(function (e) { avisar('No se pudo crear el PDF: ' + e.message); });
    },
    recordatorios: function (j) { try { localStorage.setItem('innocar_mant_avisos', j); } catch (e) {} },
    widget: function () {},
    accionPendiente: function () { var m = location.search.match(/[?&]accion=([a-z]+)/); return m ? m[1] : ''; },
    fotoFactura: function () { return ''; },
    driveEncolar: function (j) { encolar(j).catch(function () { avisar('No se pudo guardar en la cola de Drive'); }); return true; },
    driveConfig: function (u, c) { localStorage.setItem(CFG, JSON.stringify({ url: String(u || '').trim(), clave: String(c || '') })); subir(); },
    drivePrueba: function () {
      enviar({ tipo: 'ping' }).then(function (r) { if (r.ok) { ultimoError = ''; avisar('✓ Conectado con tu Google Drive'); } else { ultimoError = 'Error: ' + (r.error || ''); avisar(ultimoError); } informar(); })
        .catch(function (e) { ultimoError = 'No se pudo conectar: ' + e.message; avisar(ultimoError); informar(); });
    },
    driveSubirPendientes: function () { subir(); }
  };
  window.INNOCAR_WEB_PDF = crearPdf; // para pruebas

  // ---------- Funciona sin internet (guarda la app en el equipo) ----------
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    var t0 = Date.now(), recargado = false;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
        /* el iPad deja la app "dormida": al volver a abrirla, busca si hay versión nueva */
        document.addEventListener('visibilitychange', function () { if (!document.hidden) reg.update().catch(function () {}); });
      }).catch(function () {});
    });
    /* llegó una versión nueva: se recarga sola si recién abriste la app o estás en el inicio */
    /* Nunca se recarga mientras trabajas: espera a que estés en el inicio, sin ventanas abiertas y sin escribir */
    function puede() { try { return window.INNOCAR_PUEDE_RECARGAR ? window.INNOCAR_PUEDE_RECARGAR() : false; } catch (e) { return false; } }
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (recargado) return;
      var intento = function () { if (recargado) return true; if (puede()) { recargado = true; location.reload(); return true; } return false; };
      if (!intento()) { var iv = setInterval(function () { if (intento()) clearInterval(iv); }, 4000); }
    });
  }
  // Pide al navegador que no borre los datos del taller
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
  setTimeout(subir, 4000);
})();

/* Vibración en iPhone (iOS 18 o más nuevo): Safari no tiene navigator.vibrate, pero el interruptor
   nativo (input type=checkbox switch) da un toque háptico al cambiar. Se crea oculto al cargar y se
   activa dentro del mismo toque del dedo. */
(function () {
  if (window.InnocarAndroid && !window.InnocarAndroid.__web) return;
  var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!ios || navigator.vibrate) return;
  var lab = null;
  function crear() {
    if (lab || !document.body) return;
    lab = document.createElement('label'); lab.setAttribute('aria-hidden', 'true');
    lab.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
    var i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1;
    lab.appendChild(i); document.body.appendChild(lab);
    lab.addEventListener('click', function (e) { e.stopPropagation(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', crear); else crear();
  window.INNOCAR_HAPTIC = function (p) {
    crear(); if (!lab) return;
    var n = Array.isArray(p) ? Math.ceil(p.length / 2) : 1;
    lab.click();
    for (var k = 1; k < Math.min(n, 3); k++) setTimeout(function () { try { lab.click(); } catch (e) {} }, 110 * k);
  };
})();

