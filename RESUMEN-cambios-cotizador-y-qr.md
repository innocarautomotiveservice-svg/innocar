# INNOCAR: resumen de cambios (cotizador, sticker QR, Google Script)

Resumen para ponerse al día en otra conversación. Fecha: 19 de diciembre de 2026.

## Dónde está todo

- Repositorio: `innocarautomotiveservice-svg/innocar`
- **Todo está publicado en `main`** (commit `1f94176`, app versión 3.10.0) y GitHub Pages lo publicó sin errores. Para mejoras nuevas, partir siempre desde el `main` actual.
- **El sitio ahora es GitHub Pages:** `https://innocarautomotiveservice-svg.github.io/innocar/`. Netlify (`innocar-talcahuano.netlify.app`) dejó de usarse porque se acabaron los créditos. Todo lo nuevo apunta a GitHub.
- **Pendiente en la app:** en Ajustes → Guardar en Google Drive → "Tu página web (para el link del cliente)" debe ir la dirección de GitHub de arriba. Si todavía dice Netlify, los links que reciben los clientes no abren.

## 1. Cotizador para clientes (`cotizador.html`)

Página aparte, pensada para iPad y celular. El cliente elige marca → modelo/motor (o tipo de vehículo) → servicios, y ve un rango de precio con IVA y desglose. Termina con un botón de WhatsApp al +56 9 9494 7575.

Reglas de precio que dio el dueño:
- **Mantención:** mano de obra citycar/sedán $35.000 y SUV $45.000 (camioneta $45.000, por confirmar), más $15.000 de insumos, cobrados una sola vez por cotización.
- **"Mantención por kilometraje":** incluye aceite y filtros de aceite, aire y polen. La mano de obra es la misma aunque no cambien aire y polen.
- **Aceite 5W30:** $10.000 el litro, cobrado en litros enteros (si el auto usa 4,2 L se cobran 5). Otras viscosidades: costo de referencia con 10 % de margen.
- **Filtros:** 30 % de margen (precio = costo ÷ 0,70). El de aceite es original (si no hay, alternativo de buena calidad). Aire y polen son alternativos de buena calidad.
- **Filtro de combustible:** +$15.000 a $30.000 de mano de obra, hasta $45.000 si va en la bomba.
- **Bujías:** +$15.000 de mano de obra más el juego. Iridium Mazda: costo $120.000 con 10 % de margen ($133.000). Iridium de otras marcas: $60.000 a $100.000. Normales: $20.000 a $40.000. Estos dos últimos rangos son estimaciones.
- **Frenos:**
  - Delantero $30.000. Trasero con disco $30.000, mixto/tambor $45.000, freno eléctrico $75.000 a $80.000.
  - Más $15.000 de insumos y pastillas de $45.000 a $60.000 por eje.
  - Cambio de discos: +$5.000 por lado sobre la mantención de frenos, más discos de $70.000 a $160.000 el par.
  - Balatas: $60.000 a $75.000 de mano de obra más las balatas.
  - Líquido de frenos: $75.000 a $90.000 en total.
- **Diagnóstico:** escáner $25.000, visita $35.000, revisión del sistema eléctrico a domicilio desde $45.000, pre-compra $45.000.
- **Marcas de lujo** (criterio de Claude):
  - BMW, Mercedes, Audi, Volvo, Land Rover, Porsche y Jaguar: mano de obra +35 %, repuestos +50 %, aceite +25 %.
  - Lexus, Infiniti, Mini, Alfa Romeo, DS, Cupra, Tesla y Acura: +20 %, +25 % y +10 %.
- **Volvo, BMW y Mercedes:** aviso de "cotizar con 4 días de anticipación (repuestos desde Santiago)".
- Suspensión, motor, batería y A/C siguen con rangos inventados, que están pendientes de confirmar.
- Los litros y el tipo de freno de cada modelo son referencias generales, todavía no comparadas con órdenes reales.

Pendiente: calibrar con órdenes reales (respaldo de la app o presupuestos), sacando solo precios y datos de vehículos.

## 2. Sticker QR en el auto (dentro de `index.html`)

- **Recepción:** tarjeta "Sticker QR del auto". Se escribe el N° del sticker (o su código de 8 letras) y queda guardado en el vehículo (`v.qr`). Si ese sticker estaba en otro auto, pregunta antes de moverlo.
- **Datos para el QR:** al subir la página del cliente (`pxDatos`), la app agrega `qr` con el código, los últimos 4 dígitos del celular y una versión **pública** del auto: marca, modelo, año, patente, trabajos con fecha y km, próxima mantención y garantía (3 meses o 3.000 km). No lleva nombre, teléfono ni precios.
- **Página `qr.html`:** es lo que ve quien escanea. Con los últimos 4 dígitos del celular abre la orden completa (`o/<tok>`). Después de 5 intentos fallidos se bloquea 15 minutos.
- **Dirección del QR:** `https://innocarautomotiveservice-svg.github.io/innocar/qr.html?c=CODIGO`.
- **Redirección vieja:** `404.html` y `cliente.html` también redirigen `.../q/CODIGO` a `qr.html`, y funcionan dentro de la carpeta `/innocar/`.
- **Lote 1:** 20 stickers, N° 01 a N° 20. PDF en `stickers/stickers-qr-lote1.pdf` (A4, 12 por hoja, 6,2 cm).
- **Generar más desde la app:** Ajustes → "Stickers QR" → "Crear e imprimir" (12, 24 o 36). Los códigos nuevos (N° 21 en adelante) se guardan en `S.cfg.qrExtra` y se sincronizan. "Volver a imprimir" sirve para un rango de N°. Usa `vendor/qrcode.min.js` (qrcode-generator, MIT) y jsPDF.
- **Caché de la app (`sw.js`):** versión `innocar-web-3.10.0`, con `vendor/qrcode.min.js` incluido.

## 3. Google Script "INNOCAR Drive"

- `stickers/Code.gs` (y la copia `stickers/Code.txt`) es el **Code.gs completo** del dueño, con 3 agregados:
  1. En `doPost`, rama `portal`: `try { innocarQrGuardar(d.tok, d.datos); } catch (x) {}`.
  2. En `doGet`: `if (p.formato === 'qr') return innocarQrResponder(p);`.
  3. Al final: las funciones `innocarQrGuardar` (guarda en Script Properties `QR_<código>`) e `innocarQrResponder` (bloqueo con CacheService `QRINT_<código>`).
- `pagina.html` no cambia.
- **Ya está implementado** (19-12-2026). Prueba: `…/exec?formato=qr&q=AAAAAAAA` responde `{"ok":false,"error":"sin_vincular"}`, que es lo correcto.
- Si se cambia el script de nuevo: partir de `stickers/Code.gs`, reemplazar, guardar y luego Implementar → Gestionar implementaciones → editar → Nueva versión. El enlace no cambia.

## Qué falta

Hecho: Code.gs nuevo implementado y todo publicado en `main`.

1. Revisar que en la app "Tu página web" diga la dirección de GitHub.
2. Probar un sticker real con un auto antes de imprimir el lote completo. El lote 1 que vale es el PDF con la dirección de GitHub; la hoja anterior, que apuntaba a Netlify, nunca se imprimió.
3. Calibrar el cotizador con órdenes reales y confirmar los valores pendientes.

## Reglas para no cometer errores

- Todas las funciones de `index.html` están dentro de una función grande `(function(){ ... })()`, así que no son globales. Para extender algo, hay que envolver la función dentro de ese mismo bloque (como `var _rCfg = rCfg; rCfg = function(){...}`). Un archivo `.js` aparte no ve `S`, `rCfg`, etc.
- Cada vez que cambie la app, subir la versión del caché en `sw.js` (`const C='innocar-web-…'`) para que los equipos se actualicen.
- El sitio vive en la carpeta `/innocar/` de GitHub Pages. Las direcciones deben ser relativas (`qr.html`, `o/…`), nunca con `/` al inicio.
- Los stickers impresos llevan la dirección escrita en el QR, así que no hay que cambiar ni mover `qr.html` sin dejar una redirección.
- No usar Netlify: se acabaron los créditos.
