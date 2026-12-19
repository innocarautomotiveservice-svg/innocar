# Sticker QR: lo que falta en el Google Script

La app ya envía, junto con la página del cliente, un campo `qr` cuando el auto tiene un sticker vinculado:

```json
"qr": {
  "codigo": "LLQ6LVY8",
  "cel4": "4321",
  "pub": { "auto": {...}, "trabajos": [...], "proxima": "...", "garantia": {...}, "taller": {...} }
}
```

`pub` es la versión pública: no lleva nombre, teléfono ni precios.

La página `qr.html` le pide al script:

| Petición | Respuesta |
|---|---|
| `?formato=qr&q=CODIGO` | `{ok:true, pub:{...}}` o `{ok:false, error:'sin_vincular'}` |
| `?formato=qr&q=CODIGO&d=1234` | `{ok:true, tok:'...'}`, `{ok:false, error:'no_coincide'}` o `{ok:false, error:'bloqueado'}` (después de 5 intentos fallidos, espera 15 minutos) |

## Código para agregar

Estas dos funciones van al final del script:

```javascript
/* ===== Sticker QR ===== */
function innocarQrGuardar(datos) {
  var o = typeof datos === 'string' ? JSON.parse(datos) : datos;
  if (!o || !o.qr || !/^[A-Z0-9]{8}$/.test(o.qr.codigo || '') || !o.tok) return;
  PropertiesService.getScriptProperties().setProperty('qr_' + o.qr.codigo,
    JSON.stringify({ tok: o.tok, cel4: String(o.qr.cel4 || ''), pub: o.qr.pub }));
}

function innocarQrResponder(e) {
  var c = String(e.parameter.q || '').toUpperCase(), out;
  var raw = /^[A-Z0-9]{8}$/.test(c) && PropertiesService.getScriptProperties().getProperty('qr_' + c);
  if (!raw) out = { ok: false, error: 'sin_vincular' };
  else {
    var r = JSON.parse(raw), d = String(e.parameter.d || '');
    if (!d) out = { ok: true, pub: r.pub };
    else {
      var cache = CacheService.getScriptCache(), k = 'qrint_' + c, n = +(cache.get(k) || 0);
      if (n >= 5) out = { ok: false, error: 'bloqueado' };
      else if (r.cel4.length === 4 && d === r.cel4) { cache.remove(k); out = { ok: true, tok: r.tok }; }
      else { cache.put(k, String(n + 1), 900); out = { ok: false, error: 'no_coincide' }; }
    }
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
```

Además hay que agregar dos líneas en el script existente:

1. **Al inicio de `doGet(e)`:**
   `if (e.parameter.formato === 'qr') return innocarQrResponder(e);`
2. **Donde se guarda una página de cliente (`tipo: 'portal'`)**, justo después de guardarla:
   `innocarQrGuardar(datos);`

   Ahí `datos` es el JSON de la orden que llega desde la app.

El lugar exacto de cada línea depende de tu script. Con el código a la vista, se ubican en un minuto.
