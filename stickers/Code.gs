/**
 * INNOCAR · Puente con Google Drive
 * Recibe los PDF y respaldos que envía la app INNOCAR y los guarda en tu Drive:
 *   INNOCAR/Órdenes finalizadas/MARCA/MODELO/AÑO/…pdf
 *   INNOCAR/Respaldos/respaldo_INNOCAR_AAAA-MM-DD.json  (guarda los últimos 30, sin fotos)
 *   INNOCAR/Respaldos/Fotos/  (cada foto se sube una sola vez)
 *   INNOCAR/Página clientes/<código>.json  -> lo que ve el cliente al abrir su link (…/exec?o=<código>)
 *   INNOCAR/Página clientes/<código>.resp.json -> si el cliente vio, aprobó o rechazó su presupuesto
 *   INNOCAR/Sincronización/datos.sync -> la "central" que comparten todos los equipos del taller
 * Cuando un cliente aprueba o rechaza, te llega un correo a esta cuenta de Gmail.
 * Este proyecto tiene DOS archivos: Codigo.gs y pagina.html.
 * La primera vez que la app se conecta, el script guarda su clave: después solo acepta esa app.
 */
var RESPALDOS_A_GUARDAR = 30;

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var d = JSON.parse(e.postData.contents);
    var props = PropertiesService.getScriptProperties();
    var clave = props.getProperty('CLAVE');
    if (!d.clave) return respuesta({ ok: false, error: 'falta la clave' });
    if (!clave) { props.setProperty('CLAVE', d.clave); clave = d.clave; }
    if (d.clave !== clave) return respuesta({ ok: false, error: 'clave incorrecta (otra app ya está conectada a este script)' });

    var raiz = carpeta(DriveApp.getRootFolder(), 'INNOCAR');
    if (d.tipo === 'ping') return respuesta({ ok: true, carpeta: raiz.getUrl() });
    // Sincronización entre equipos (Android, iPhone, iPad): órdenes, clientes, autos, proveedores…
    if (d.tipo === 'sync') return respuesta(sincronizar(d, raiz));

    // Modo administrador: borra la respuesta del cliente para que pueda responder de nuevo
    if (d.tipo === 'reabrir') {
      if (!/^[A-Za-z0-9]{16,40}$/.test(d.tok || '')) return respuesta({ ok: false, error: 'código de página inválido' });
      var pcr = carpetaClientes(false), rr = pcr && leerJson(pcr, d.tok + '.resp.json');
      if (rr) { delete rr.decision; delete rr.nota; delete rr.fecha; rr.reabierta = new Date().toISOString(); grabarJson(pcr, d.tok + '.resp.json', rr); }
      return respuesta({ ok: true });
    }

    if (d.tipo === 'portal') {
      if (!/^[A-Za-z0-9]{16,40}$/.test(d.tok || '')) return respuesta({ ok: false, error: 'código de página inválido' });
      var pc = carpeta(raiz, 'Página clientes'), viejos = pc.getFilesByName(d.tok + '.json');
      while (viejos.hasNext()) viejos.next().setTrashed(true);
      pc.createFile(d.tok + '.json', d.datos, 'application/json');
      try { anotarHistorial(pc, d.tok, JSON.parse(d.datos)); } catch (x) {}
      try { innocarQrGuardar(d.tok, d.datos); } catch (x) {} // Sticker QR del auto
      return respuesta({ ok: true });
    }

    var destino = raiz;
    (d.carpetas || []).forEach(function (n) { destino = carpeta(destino, String(n).slice(0, 100)); });

    var blob;
    if (d.tipo === 'html') {
      // Plan B: el celular no pudo crear el PDF, lo arma Google
      blob = Utilities.newBlob(d.html, 'text/html', 'doc.html').getAs('application/pdf').setName(d.nombre);
    } else {
      blob = Utilities.newBlob(Utilities.base64Decode(d.base64), d.mime || 'application/octet-stream', d.nombre);
    }

    // Si la orden ya se había subido (y luego se editó), se reemplaza el archivo anterior
    if (d.uid) {
      var anterior = props.getProperty('DOC_' + d.uid);
      if (anterior) { try { DriveApp.getFileById(anterior).setTrashed(true); } catch (x) {} }
    }
    var mismos = destino.getFilesByName(d.nombre);
    while (mismos.hasNext()) mismos.next().setTrashed(true);

    var archivo = destino.createFile(blob);
    if (d.uid) {
      props.setProperty('DOC_' + d.uid, archivo.getId());
      // El PDF de la orden se puede abrir desde la página del cliente (solo con el link)
      try { archivo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (x) {}
    }
    if (d.tipo === 'respaldo') limpiarRespaldos(destino);
    return respuesta({ ok: true, url: archivo.getUrl() });
  } catch (err) {
    return respuesta({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  var p = (e && e.parameter) || {}, tok = p.o;
  // Sticker QR del auto: lo que ve quien escanea (sin datos personales)
  if (p.formato === 'qr') return innocarQrResponder(p);
  // La app pregunta si hay respuestas nuevas de clientes (solo con la clave de la app)
  if (p.accion === 'novedades') return respuesta(novedades(p.clave, p.desde));
  // Tema de la página del cliente (Clásico o Taller), elegido en la app
  if (p.accion === 'tema') {
    if (!claveOk(p.clave)) return respuesta({ ok: false, error: 'clave incorrecta' });
    PropertiesService.getScriptProperties().setProperty('TEMA_CLI', p.tema === 'taller' ? 'taller' : 'clasico');
    return respuesta({ ok: true });
  }
  // Aviso por WhatsApp (CallMeBot): la app guarda aquí los números y claves de quienes reciben el aviso
  if (p.accion === 'avisowa') {
    if (!claveOk(p.clave)) return respuesta({ ok: false, error: 'clave incorrecta' });
    var lista = [];
    try { lista = JSON.parse(p.lista || '[]'); } catch (x) {}
    lista = (lista || []).filter(function (x) { return x && /^\+?\d{8,15}$/.test(String(x.tel || '').replace(/\s/g, '')) && /^[A-Za-z0-9]{3,40}$/.test(String(x.key || '')); }).slice(0, 3)
      .map(function (x) { return { n: String(x.n || '').slice(0, 30), tel: String(x.tel).replace(/\s/g, ''), key: String(x.key) }; });
    PropertiesService.getScriptProperties().setProperty('AVISO_WA', JSON.stringify(lista));
    return respuesta({ ok: true, n: lista.length, prueba: p.prueba === '1' ? avisoWA('✅ INNOCAR: los avisos por WhatsApp quedaron activados. Te llegará un mensaje cuando un cliente apruebe o rechace un presupuesto.') : null });
  }
  // Aviso por Telegram (gratis): la app guarda el bot; el script busca a quienes le escribieron
  if (p.accion === 'avisotg') {
    if (!claveOk(p.clave)) return respuesta({ ok: false, error: 'clave incorrecta' });
    return respuesta(configTG(p.token, p.reset === '1'));
  }
  // La app pregunta cuánto espacio queda en tu Drive (solo con la clave de la app)
  if (p.accion === 'espacio') return respuesta(espacio(p.clave));
  // Cambio de celular: la app recupera una foto del respaldo
  if (p.accion === 'foto') return respuesta(foto(p.clave, p.id));
  // Diseño de la página del cliente: tu sitio lo pide aquí, así no tienes que volver a subirlo a Netlify
  if (p.accion === 'pagina') return respuesta({ ok: true, html: HtmlService.createHtmlOutputFromFile('pagina').getContent() });
  if (!tok) return respuesta({ ok: true, app: 'INNOCAR Drive', conectado: !!PropertiesService.getScriptProperties().getProperty('CLAVE') });
  // El cliente aprueba o rechaza su presupuesto desde la página
  if (p.accion === 'responder') return respuesta(p.a ? responderAdicional(tok, p.a, p.r, p.nota) : responder(tok, p.r, p.nota));
  var datos = cargarDatos(tok, p.yo !== '1');
  // Para la página del cliente en tu sitio web: entrega solo los datos (sin franja de Google)
  if (p.formato === 'json') return respuesta(datos || { ok: false, error: 'no encontrada' });
  // Respaldo: página servida por Google (muestra la franja gris de Apps Script)
  var t = HtmlService.createTemplateFromFile('pagina');
  t.datosJson = datos ? JSON.stringify(datos).replace(/</g, '\\u003c') : 'null';
  return t.evaluate().setTitle('INNOCAR · Tu orden').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function carpetaClientes(crear) {
  var r = DriveApp.getRootFolder().getFoldersByName('INNOCAR');
  if (!r.hasNext()) return null;
  var raiz = r.next(), pc = raiz.getFoldersByName('Página clientes');
  return pc.hasNext() ? pc.next() : (crear ? raiz.createFolder('Página clientes') : null);
}

function leerJson(pc, nombre) {
  var f = pc.getFilesByName(nombre);
  return f.hasNext() ? JSON.parse(f.next().getBlob().getDataAsString('UTF-8')) : null;
}

function grabarJson(pc, nombre, obj) {
  var f = pc.getFilesByName(nombre);
  if (f.hasNext()) f.next().setContent(JSON.stringify(obj));
  else pc.createFile(nombre, JSON.stringify(obj), 'application/json');
}

// ---- Historial de servicios de cada cliente (para la página del cliente) ----
// Un índice liviano: clave del cliente -> { tok: resumen }. La clave es el celular (últimos 8 dígitos) o el nombre.
function claveCliente(o) {
  var c = (o && o.cliente) || {}, cel = String(c.cel || '').replace(/\D/g, '');
  if (cel.length >= 8) return 'c' + cel.slice(-8);
  var n = String(c.nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  return n.length >= 3 ? 'n' + n : '';
}
function resumenHist(o) {
  var a = o.auto || {}, t = o.totales || {};
  var tit = (o.motivos || []).map(function (m) { return m.t; }).filter(String).join(' · ');
  if (!tit) tit = (o.items || []).filter(function (x) { return x.c === 'mo' || x.mo; }).map(function (x) { return x.n; }).join(' · ');
  return { num: o.num || '', doc: o.doc || '', estado: o.estado || '', fecha: o.fecha || '', t: String(tit).slice(0, 160),
    auto: [a.marca, a.modelo].filter(Boolean).join(' '), pat: String(a.patente || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase(),
    total: Number(t.total) || 0, uid: o.uid || '', m: o.actualizado || '',
    // Breve resumen para verlo sin abrir la orden
    mo: (o.items || []).filter(function (x) { return x.c === 'mo' || x.mo; }).map(function (x) { return String(x.n).slice(0, 70); }).slice(0, 6),
    rep: (o.items || []).filter(function (x) { return !(x.c === 'mo' || x.mo) && x.c !== 'ins'; }).map(function (x) { return String(x.n).slice(0, 60); }).slice(0, 8),
    km: (o.recepcion && o.recepcion.km) || (o.auto && o.auto.km) || '', pago: (o.pago && o.pago.est) || '', prox: String(o.proxima || '').slice(0, 80) };
}
function leerHistorial(pc) {
  var h = leerJson(pc, '_historial.json');
  if (h && h.v === 2) return h;
  // Primera vez: se arma con todas las órdenes ya publicadas
  h = { v: 2, k: {} };
  var it = pc.getFiles();
  while (it.hasNext()) {
    var f = it.next(), nm = f.getName(), mm = /^([A-Za-z0-9]{16,40})\.json$/.exec(nm);
    if (!mm) continue;
    try { var o = JSON.parse(f.getBlob().getDataAsString('UTF-8')), k = claveCliente(o); if (k) { (h.k[k] = h.k[k] || {})[mm[1]] = resumenHist(o); } } catch (x) {}
  }
  grabarJson(pc, '_historial.json', h);
  return h;
}
function anotarHistorial(pc, tok, o) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = leerHistorial(pc), k = claveCliente(o);
    Object.keys(h.k).forEach(function (kk) { if (h.k[kk][tok] && kk !== k) { delete h.k[kk][tok]; if (!Object.keys(h.k[kk]).length) delete h.k[kk]; } });
    if (k) {
      var g = h.k[k] = h.k[k] || {}, r = resumenHist(o);
      // Un mismo documento (uid) re-publicado con otro link reemplaza al anterior
      Object.keys(g).forEach(function (t) { if (t !== tok && r.uid && g[t].uid === r.uid) delete g[t]; });
      g[tok] = r;
    }
    grabarJson(pc, '_historial.json', h);
  } finally { lock.releaseLock(); }
}
function fechaOrden(f) { var m = /^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/.exec(f || ''); return m ? m[3] + (m[2].length < 2 ? '0' : '') + m[2] + (m[1].length < 2 ? '0' : '') + m[1] : String(f || ''); }
function historialDe(pc, tok, datos) {
  var k = claveCliente(datos); if (!k) return [];
  var g = (leerHistorial(pc).k[k]) || {};
  if (!g[tok]) g[tok] = resumenHist(datos);
  var l = Object.keys(g).map(function (t) { var x = g[t]; return { tok: t, num: x.num, doc: x.doc, estado: x.estado, fecha: x.fecha, t: x.t, auto: x.auto, pat: x.pat, total: x.total, mo: x.mo || [], rep: x.rep || [], km: x.km, pago: x.pago, prox: x.prox, actual: t === tok, _o: fechaOrden(x.fecha) + '|' + (x.m || '') }; });
  l.sort(function (a, b) { return a._o < b._o ? 1 : a._o > b._o ? -1 : 0; });
  l.forEach(function (x) { delete x._o; });
  return l.length > 1 ? l.slice(0, 40) : [];
}

function cargarDatos(tok, marcarVisto) {
  if (!/^[A-Za-z0-9]{16,40}$/.test(tok || '')) return null;
  var pc = carpetaClientes(false);
  if (!pc) return null;
  var datos = leerJson(pc, tok + '.json');
  if (!datos) return null;
  datos.tok = tok;
  var pdf = datos.uid && PropertiesService.getScriptProperties().getProperty('DOC_' + datos.uid);
  if (pdf) datos.pdf = 'https://drive.google.com/file/d/' + pdf + '/view';
  var r = leerJson(pc, tok + '.resp.json');
  // La primera vez que el cliente abre su link queda anotado (para que veas en la app que lo vio)
  if (marcarVisto && (!r || !r.visto)) {
    try { r = r || {}; r.visto = new Date().toISOString(); grabarJson(pc, tok + '.resp.json', r); anotarNovedad(tok); } catch (x) {}
  }
  if (r && r.decision) datos.respuesta = { decision: r.decision, nota: r.nota || '', fecha: r.fecha };
  if (r && r.adic) datos.respAdic = r.adic;
  try { datos.historial = historialDe(pc, tok, datos); } catch (x) {}
  datos.tema = PropertiesService.getScriptProperties().getProperty('TEMA_CLI') || 'clasico';
  return datos;
}

function responder(tok, r, nota) {
  if (!/^[A-Za-z0-9]{16,40}$/.test(tok || '') || (r !== 'aprobar' && r !== 'rechazar')) return { ok: false, error: 'datos inválidos' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var pc = carpetaClientes(false), datos = pc && leerJson(pc, tok + '.json');
    if (!datos) return { ok: false, error: 'no encontrada' };
    if (datos.doc !== 'Presupuesto') return { ok: false, error: 'este documento ya no es un presupuesto' };
    var resp = leerJson(pc, tok + '.resp.json') || {};
    // Aprobar no se puede deshacer desde la página. Rechazar sí: el cliente puede cambiar de opinión y aprobar.
    var cambio = resp.decision === 'rechazado' && r === 'aprobar';
    if (resp.decision && !cambio) return { ok: true, respuesta: { decision: resp.decision, nota: resp.nota || '', fecha: resp.fecha }, repetida: true };
    if (cambio) resp.antes = { decision: resp.decision, nota: resp.nota || '', fecha: resp.fecha };
    resp.decision = r === 'aprobar' ? 'aprobado' : 'rechazado';
    resp.nota = String(nota || (cambio ? resp.nota : '') || '').slice(0, 500);
    resp.fecha = new Date().toISOString();
    if (!resp.visto) resp.visto = resp.fecha;
    grabarJson(pc, tok + '.resp.json', resp);
    anotarNovedad(tok);
    avisarPorCorreo(datos, resp);
    return { ok: true, respuesta: { decision: resp.decision, nota: resp.nota, fecha: resp.fecha } };
  } finally {
    lock.releaseLock();
  }
}

function avisarPorCorreo(datos, resp) {
  try {
    var a = datos.auto || {}, c = datos.cliente || {}, t = datos.totales || {};
    var auto = [a.marca, a.modelo, a.anio].filter(String).join(' ') + (a.patente ? ' (' + a.patente + ')' : '');
    var ok = resp.decision === 'aprobado';
    var cambio = ok && resp.antes && resp.antes.decision === 'rechazado';
    var asunto = (ok ? (cambio ? '✅ Cambió de opinión: presupuesto APROBADO' : '✅ Presupuesto APROBADO') : '❌ Presupuesto rechazado') + ' · #' + datos.num + ' · ' + (c.nombre || 'cliente');
    var cuerpo = (c.nombre || 'El cliente') + (ok ? (cambio ? ' lo había rechazado, pero cambió de opinión y APROBÓ' : ' APROBÓ') : ' RECHAZÓ') + ' el presupuesto #' + datos.num + '.\n\n'
      + 'Vehículo: ' + (auto || '—') + '\n'
      + 'Total: $' + Math.round(t.total || 0).toLocaleString('es-CL') + '\n'
      + (resp.nota ? 'Comentario del cliente: ' + resp.nota + '\n' : '')
      + '\nAbre la app INNOCAR: el presupuesto ya aparece como ' + (ok ? 'Aprobado' : 'Rechazado') + '.';
    try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), asunto, cuerpo); } catch (x) {}
    avisar((ok ? (cambio ? '✅ Cambió de opinión: APROBÓ' : '✅ Presupuesto APROBADO') : '❌ Presupuesto RECHAZADO') + '\n#' + datos.num + ' · ' + (c.nombre || 'cliente')
      + '\n' + (auto || '') + '\nTotal: $' + Math.round(t.total || 0).toLocaleString('es-CL') + (resp.nota ? '\nComentario: ' + resp.nota : ''));
  } catch (x) {}
}

/* Aviso por Telegram: guarda el bot, suma a las personas que le escribieron y manda una prueba. */
function configTG(token, reset) {
  var props = PropertiesService.getScriptProperties(), tg = {};
  try { tg = JSON.parse(props.getProperty('AVISO_TG') || '{}'); } catch (x) {}
  token = String(token || '').trim();
  if (token && !/^\d{5,15}:[A-Za-z0-9_-]{30,60}$/.test(token)) return { ok: false, error: 'La clave del bot no tiene el formato correcto. Cópiala completa desde BotFather.' };
  if (token && token !== tg.token) { tg = { token: token, chats: [] }; }
  if (!tg.token) return { ok: false, error: 'Falta la clave del bot' };
  if (reset) tg.chats = [];
  tg.chats = tg.chats || [];
  try {
    var r = UrlFetchApp.fetch('https://api.telegram.org/bot' + tg.token + '/getUpdates?limit=100', { muteHttpExceptions: true }), d = JSON.parse(r.getContentText());
    if (!d.ok) return { ok: false, error: d.description === 'Unauthorized' ? 'Telegram no reconoce esa clave del bot. Revisa que esté completa.' : 'Telegram: ' + (d.description || 'error') };
    (d.result || []).forEach(function (u) {
      var m = u.message || u.edited_message; if (!m || !m.chat || m.chat.type !== 'private') return;
      if (!tg.chats.some(function (c) { return c.id === m.chat.id; })) tg.chats.push({ id: m.chat.id, n: [m.chat.first_name, m.chat.last_name].filter(Boolean).join(' ') || m.chat.username || 'Sin nombre' });
    });
  } catch (e) { return { ok: false, error: /permis|authoriz|autoriz/i.test(String(e)) ? 'falta permiso' : String(e).slice(0, 140) }; }
  tg.chats = tg.chats.slice(0, 5);
  props.setProperty('AVISO_TG', JSON.stringify(tg));
  return { ok: true, personas: tg.chats.map(function (c) { return c.n; }), prueba: tg.chats.length ? avisoTG('✅ INNOCAR: los avisos quedaron activados. Te llegará un mensaje aquí cuando un cliente apruebe o rechace un presupuesto.') : [] };
}
function avisoTG(texto) {
  var tg = {};
  try { tg = JSON.parse(PropertiesService.getScriptProperties().getProperty('AVISO_TG') || '{}'); } catch (x) {}
  if (!tg.token) return [];
  return (tg.chats || []).map(function (c) {
    try {
      var r = UrlFetchApp.fetch('https://api.telegram.org/bot' + tg.token + '/sendMessage', { method: 'post', payload: { chat_id: String(c.id), text: texto }, muteHttpExceptions: true });
      var d = JSON.parse(r.getContentText());
      return { n: c.n, ok: !!d.ok, msg: d.ok ? '' : String(d.description || '').slice(0, 140) };
    } catch (e) { return { n: c.n, ok: false, msg: String(e).slice(0, 140) }; }
  });
}
/* Manda el aviso por todos los medios configurados (Telegram y/o WhatsApp). */
function avisar(texto) { try { avisoTG(texto); } catch (x) {} try { avisoWA(texto); } catch (x) {} }

/* Aviso por WhatsApp con CallMeBot (gratis): manda el mensaje a cada número configurado en la app. */
function avisoWA(texto) {
  var l = [];
  try { l = JSON.parse(PropertiesService.getScriptProperties().getProperty('AVISO_WA') || '[]'); } catch (x) {}
  return l.map(function (x) {
    try {
      var r = UrlFetchApp.fetch('https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(x.tel) + '&text=' + encodeURIComponent(texto) + '&apikey=' + encodeURIComponent(x.key), { muteHttpExceptions: true });
      var cuerpo = r.getContentText().slice(0, 300), bien = r.getResponseCode() === 200 && !/error|invalid|not (been )?activ/i.test(cuerpo);
      return { n: x.n || x.tel, ok: bien, msg: bien ? '' : cuerpo.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140) };
    } catch (e) {
      return { n: x.n || x.tel, ok: false, msg: /permis|authoriz|autoriz/i.test(String(e)) ? 'falta permiso' : String(e).slice(0, 140) };
    }
  });
}

function novedades(claveApp, desde) {
  var clave = PropertiesService.getScriptProperties().getProperty('CLAVE');
  if (!clave || claveApp !== clave) return { ok: false, error: 'clave incorrecta' };
  var ahora = new Date().toISOString(), lista = [], d0 = desde ? new Date(desde) : new Date(0);
  var pc = carpetaClientes(false);
  // Camino rápido: lista corta de las últimas respuestas (no recorre toda la carpeta)
  var props = PropertiesService.getScriptProperties(), inicio = props.getProperty('NOV_INICIO');
  var log = JSON.parse(props.getProperty('NOV') || '[]');
  var completo = log.length < 80 || new Date(log[log.length - 1].m) <= d0;
  if (pc && inicio && desde && new Date(desde) >= new Date(inicio) && completo) {
    var vistos = {};
    log.forEach(function (e) {
      if (new Date(e.m) < d0 || vistos[e.tok]) return; vistos[e.tok] = 1;
      var r = leerJson(pc, e.tok + '.resp.json'); if (!r) return; r.tok = e.tok;
      if (r.decision || r.adic) agregarInfo(pc, r);
      lista.push(r);
    });
    return { ok: true, ahora: ahora, lista: lista, rapido: true };
  }
  if (pc) {
    var it = pc.getFiles();
    while (it.hasNext()) {
      var f = it.next(), n = f.getName();
      if (!/\.resp\.json$/.test(n) || f.getLastUpdated() < d0) continue;
      try {
        var r = JSON.parse(f.getBlob().getDataAsString('UTF-8')); r.tok = n.replace('.resp.json', '');
        // Para el aviso en tu celular: número, cliente y auto
        if (r.decision || r.adic) agregarInfo(pc, r);
        lista.push(r);
      } catch (x) {}
    }
  }
  return { ok: true, ahora: ahora, lista: lista };
}

// Para el aviso en tu celular: número, cliente y auto
function agregarInfo(pc, r) {
  var dd = leerJson(pc, r.tok + '.json');
  if (dd) { var au = dd.auto || {}; r.num = dd.num || ''; r.cliente = (dd.cliente || {}).nombre || ''; r.auto = [au.marca, au.modelo, au.patente].filter(String).join(' '); r.adicTit = {}; (dd.adicionales || []).forEach(function (x) { r.adicTit[x.id] = x.tit; }); }
}
// Anota que un link tuvo novedad (lo vio, aprobó o rechazó). Guarda las últimas 80.
function anotarNovedad(tok) {
  try {
    var props = PropertiesService.getScriptProperties();
    if (!props.getProperty('NOV_INICIO')) props.setProperty('NOV_INICIO', new Date().toISOString());
    var log = JSON.parse(props.getProperty('NOV') || '[]');
    log.unshift({ tok: tok, m: new Date().toISOString() });
    props.setProperty('NOV', JSON.stringify(log.slice(0, 80)));
  } catch (x) {}
}

function claveOk(claveApp) {
  var clave = PropertiesService.getScriptProperties().getProperty('CLAVE');
  return !!clave && claveApp === clave;
}

function espacio(claveApp) {
  if (!claveOk(claveApp)) return { ok: false, error: 'clave incorrecta' };
  return { ok: true, usado: DriveApp.getStorageUsed(), limite: DriveApp.getStorageLimit() };
}

function foto(claveApp, id) {
  if (!claveOk(claveApp)) return { ok: false, error: 'clave incorrecta' };
  if (!/^p[0-9a-z]{8,16}$/.test(id || '')) return { ok: false, error: 'foto inválida' };
  var r = DriveApp.getRootFolder().getFoldersByName('INNOCAR');
  if (!r.hasNext()) return { ok: false };
  var rs = r.next().getFoldersByName('Respaldos');
  if (!rs.hasNext()) return { ok: false };
  var fs = rs.next().getFoldersByName('Fotos');
  if (!fs.hasNext()) return { ok: false };
  var f = fs.next().getFilesByName(id + '.jpg');
  if (!f.hasNext()) return { ok: false, error: 'no está en Drive' };
  return { ok: true, b64: Utilities.base64Encode(f.next().getBlob().getBytes()) };
}

/** Desde la página que entrega Google (respaldo, sin sitio propio) */
function responderPagina(tok, r, nota, a) { return a ? responderAdicional(tok, a, r, nota) : responder(tok, r, nota); }

/** Trabajo adicional encontrado durante la reparación: el cliente lo aprueba o no desde su link. */
function responderAdicional(tok, a, r, nota) {
  if (!/^[A-Za-z0-9]{16,40}$/.test(tok || '') || !/^a[0-9a-z]{4,20}$/.test(a || '') || (r !== 'aprobar' && r !== 'rechazar')) return { ok: false, error: 'datos inválidos' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var pc = carpetaClientes(false), datos = pc && leerJson(pc, tok + '.json');
    if (!datos) return { ok: false, error: 'no encontrada' };
    var ad = (datos.adicionales || []).filter(function (x) { return x.id === a; })[0];
    if (!ad) return { ok: false, error: 'adicional no encontrado' };
    var resp = leerJson(pc, tok + '.resp.json') || {};
    resp.adic = resp.adic || {};
    var prev = resp.adic[a], cambio = prev && prev.decision === 'rechazado' && r === 'aprobar';
    // Aprobar no se puede deshacer desde la página. "No por ahora" sí: puede cambiar de opinión.
    if (prev && prev.decision && !cambio && !(ad.est === 'enviado' && prev.fecha && ad.env && ad.env > prev.fecha)) return { ok: true, respuesta: prev, repetida: true };
    var nueva = { decision: r === 'aprobar' ? 'aprobado' : 'rechazado', nota: String(nota || '').slice(0, 500), fecha: new Date().toISOString() };
    if (cambio) nueva.antes = 'rechazado';
    resp.adic[a] = nueva;
    if (!resp.visto) resp.visto = nueva.fecha;
    grabarJson(pc, tok + '.resp.json', resp);
    anotarNovedad(tok);
    try {
      var c = datos.cliente || {}, ok = nueva.decision === 'aprobado';
      MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
        (ok ? (cambio ? '✅ Cambió de opinión: ADICIONAL APROBADO' : '✅ Adicional APROBADO') : '⏸ Adicional no aprobado') + ' · #' + datos.num + ' · ' + (c.nombre || 'cliente'),
        (c.nombre || 'El cliente') + (ok ? ' APROBÓ' : ' no aprobó por ahora') + ' el adicional: ' + ad.tit + '\nValor: $' + Math.round(ad.total || 0).toLocaleString('es-CL') + '\n' + (nueva.nota ? 'Comentario: ' + nueva.nota + '\n' : '') + '\nAbre la app INNOCAR para verlo.');
    } catch (x) {}
    try { var c2 = datos.cliente || {}; avisar((nueva.decision === 'aprobado' ? '✅ Adicional APROBADO' : '⏸ Adicional no aprobado') + '\n#' + datos.num + ' · ' + (c2.nombre || 'cliente') + '\n' + ad.tit + '\nValor: $' + Math.round(ad.total || 0).toLocaleString('es-CL') + (nueva.nota ? '\nComentario: ' + nueva.nota : '')); } catch (x) {}
    return { ok: true, respuesta: nueva };
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Sincronización ----------
 * Cada registro (orden, cliente, auto, proveedor, ítem, factura, ajustes) se guarda con la hora
 * en que se modificó. Gana el cambio más nuevo. Cada cambio aumenta un número de revisión: los equipos
 * piden "lo que cambió desde la revisión N". El archivo va comprimido para ocupar poco espacio.
 */
function archivoSync(raiz) {
  var c = carpeta(raiz, 'Sincronización'), it = c.getFilesByName('datos.sync');
  return it.hasNext() ? it.next() : c.createFile('datos.sync', '', 'text/plain');
}
function leerSync(f) {
  var t = f.getBlob().getDataAsString();
  if (!t) return { rev: 0, r: {} };
  var j = Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(t), 'application/x-gzip')).getDataAsString('UTF-8');
  return JSON.parse(j);
}
function grabarSync(f, db) {
  f.setContent(Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(db), 'application/json')).getBytes()));
}
function sincronizar(d, raiz) {
  var props = PropertiesService.getScriptProperties();
  var rev = +(props.getProperty('SYNC_REV') || 0), desde = +d.desde || 0, cambios = d.cambios || [];
  if (!cambios.length && desde === rev && rev > 0) return { ok: true, rev: rev, cambios: [] };
  var f = archivoSync(raiz), db = leerSync(f);
  rev = Math.max(rev, db.rev || 0);
  var reinicio = desde > rev; // la central se borró o es otra: el equipo debe partir de cero
  if (reinicio) desde = 0;
  var aceptados = 0;
  cambios.forEach(function (c) {
    if (!c || !c.c || c.k == null) return;
    var k = c.c + '|' + c.k, x = db.r[k], m = +c.m || 0;
    if (x && m < x.m) return; // ya hay una versión más nueva
    rev++;
    db.r[k] = { c: c.c, k: String(c.k), m: m, rev: rev, v: c.del ? null : c.v, del: c.del ? 1 : 0, dev: String(d.dev || '').slice(0, 40) };
    aceptados++;
  });
  if (aceptados) { db.rev = rev; grabarSync(f, db); props.setProperty('SYNC_REV', String(rev)); }
  else if (!props.getProperty('SYNC_REV')) props.setProperty('SYNC_REV', String(rev));
  var out = [];
  for (var k in db.r) if (db.r[k].rev > desde) out.push(db.r[k]);
  return { ok: true, rev: rev, cambios: out, reinicio: reinicio };
}

function carpeta(padre, nombre) {
  var it = padre.getFoldersByName(nombre);
  return it.hasNext() ? it.next() : padre.createFolder(nombre);
}

function limpiarRespaldos(f) {
  var lista = [], it = f.getFiles();
  while (it.hasNext()) lista.push(it.next());
  lista.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  lista.slice(RESPALDOS_A_GUARDAR).forEach(function (x) { x.setTrashed(true); });
}

function respuesta(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** Ejecuta esta función a mano solo si reinstalaste la app y perdiste la clave. */
function reiniciarClave() {
  PropertiesService.getScriptProperties().deleteProperty('CLAVE');
}

/** Ejecuta esta función una vez al instalar: pide el permiso de Drive. */
function autorizar() {
  carpeta(DriveApp.getRootFolder(), 'INNOCAR');
  MailApp.getRemainingDailyQuota(); // permiso para avisarte por correo cuando un cliente responde
  UrlFetchApp.fetch('https://api.callmebot.com/', { muteHttpExceptions: true }); // permiso para el aviso por WhatsApp
}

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
