/* ===== INNOCAR · Sticker QR =====
   Guarda, por cada sticker, la versión pública del auto (sin nombre, teléfono ni precios)
   y entrega la orden completa solo si el cliente escribe los últimos 4 dígitos de su celular. */

/* Se llama al recibir una página de cliente (tipo 'portal') */
function innocarQrGuardar(tok, datosTexto) {
  var o = typeof datosTexto === 'string' ? JSON.parse(datosTexto) : datosTexto;
  if (!o || !o.qr || !/^[A-Z0-9]{8}$/.test(o.qr.codigo || '')) return;
  if (!/^[A-Za-z0-9]{16,40}$/.test(tok || '')) return;
  var pub = o.qr.pub || {};
  var reg = { tok: tok, cel4: String(o.qr.cel4 || ''), pub: pub };
  var txt = JSON.stringify(reg);
  while (txt.length > 8500 && pub.trabajos && pub.trabajos.length > 1) {
    pub.trabajos.pop();
    txt = JSON.stringify(reg);
  }
  PropertiesService.getScriptProperties().setProperty('QR_' + o.qr.codigo, txt);
}

/* Responde a la página del sticker: ?formato=qr&q=CODIGO (y &d=1234 para ver todo) */
function innocarQrResponder(p) {
  var c = String(p.q || '').toUpperCase();
  var raw = /^[A-Z0-9]{8}$/.test(c) ? PropertiesService.getScriptProperties().getProperty('QR_' + c) : null;
  if (!raw) return respuesta({ ok: false, error: 'sin_vincular' });
  var r = JSON.parse(raw), d = String(p.d || '');
  if (!d) return respuesta({ ok: true, pub: r.pub });
  var cache = CacheService.getScriptCache(), k = 'QRINT_' + c, n = +(cache.get(k) || 0);
  if (n >= 5) return respuesta({ ok: false, error: 'bloqueado' });
  if (r.cel4.length === 4 && d === r.cel4) {
    cache.remove(k);
    return respuesta({ ok: true, tok: r.tok });
  }
  cache.put(k, String(n + 1), 900);
  return respuesta({ ok: false, error: 'no_coincide' });
}
