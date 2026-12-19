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

## Cambios en el script (proyecto "INNOCAR Drive")

1. Archivo nuevo **QR.gs** con el contenido de `stickers/QR.gs`.
2. En **Code.gs**:
   - Dentro de `doGet`, después de la línea 84 (`var p = (e && e.parameter) || {}, tok = p.o;`):
     `if (p.formato === 'qr') return innocarQrResponder(p);`
   - Dentro de `doPost`, rama `portal`, después de la línea 45 (`try { anotarHistorial(...) } catch (x) {}`):
     `try { innocarQrGuardar(d.tok, d.datos); } catch (x) {}`
3. Implementar → Gestionar implementaciones → editar → Nueva versión → Implementar (mismo enlace).
