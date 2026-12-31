/* ===== INNOCAR · Guardado automático en Google Drive (solo en la app Android) =====
   - Órdenes finalizadas (y opcionalmente presupuestos aprobados y revisiones) -> PDF en
     INNOCAR/<tipo>/<MARCA>/<MODELO>/<AÑO>/
   - Respaldo diario -> INNOCAR/Respaldos (el script guarda los últimos 30)
   Android genera el PDF y lo sube; si no hay internet queda en espera y se sube después. */
(function () {
  var A = window.InnocarAndroid, API = window.INNOCAR_API;
  if (!A || !A.driveEncolar || !API) return;

  var KC = 'innocar_drive_cfg', KS = 'innocar_drive_subidos', KR = 'innocar_drive_ultimo_respaldo';
  function leer(k, def) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? def : v; } catch (e) { return def; } }
  function grabar(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function claveNueva() { var a = new Uint8Array(18); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }

  var cfg = leer(KC, null) || {};
  /* Netlify ya no se usa: los links de clientes ahora van por GitHub */
  if (/netlify\.app/i.test(String(cfg.sitio || ''))) { cfg.sitio = 'https://innocarautomotiveservice-svg.github.io/innocar'; grabar(KC, cfg); }
  if (!cfg.clave) cfg.clave = claveNueva();
  if (cfg.ordenes == null) cfg.ordenes = true;
  if (cfg.presupuestos == null) cfg.presupuestos = false;
  if (cfg.revisiones == null) cfg.revisiones = false;
  if (cfg.respaldo == null) cfg.respaldo = true;
  grabar(KC, cfg);
  function enviarCfg() { A.driveConfig(cfg.url || '', cfg.clave); }
  enviarCfg();

  function hoy() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function limpio(t) { return String(t || '').replace(/[\\\/:*?"<>|#%]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function mayus(t) { return limpio(t).toUpperCase(); }

  // Qué documentos se suben
  function tipoDe(a) {
    if (a.revision) return cfg.revisiones && a.estado === 'Finalizada' ? { base: 'Revisiones pre-compra', corto: 'REV' } : null;
    if (a.doc === 'Orden de Trabajo') return cfg.ordenes && a.estado === 'Finalizada' ? { base: 'Órdenes finalizadas', corto: 'OT' } : null;
    if (a.doc === 'Presupuesto') return cfg.presupuestos && a.estado === 'Aprobado' ? { base: 'Presupuestos aprobados', corto: 'PPT' } : null;
    return null;
  }
  // Carpetas: tipo / MARCA / MODELO (nombre corto) / AÑO
  function carpetas(a, t) {
    var marca = mayus(a.marca), modelo = mayus(a.modelo), anio = (String(a.anio).match(/(19|20)\d\d/) || [''])[0];
    if (!marca) return [t.base, 'Sin datos del vehículo'];
    if (modelo.indexOf(marca + ' ') === 0) modelo = modelo.slice(marca.length + 1);
    var corto = (modelo.split(' ')[0] || 'Sin modelo') + (a.cil ? ' ' + a.cil : '');
    return [t.base, marca, corto, anio || 'Sin año'];
  }
  function nombre(a, t) {
    return [t.corto + ' ' + limpio(a.num), limpio(a.fecha), limpio(a.cliente) || 'Sin cliente', mayus(a.patente) || 'Sin patente'].join(' - ') + '.pdf';
  }

  var ultFirma = '', ultCambio = 0;
  function escribiendo() { var e = document.activeElement; return e && /INPUT|TEXTAREA|SELECT/.test(e.tagName); }

  function revisar(forzar) {
    if (!cfg.url) return;
    var a; try { a = API.actual(); } catch (e) { return; }
    var t = tipoDe(a);
    if (!t || !a.uid) return;
    if (a.firma !== ultFirma) { ultFirma = a.firma; ultCambio = Date.now(); if (!forzar) return; }
    var subidos = leer(KS, {});
    if (!forzar && subidos[a.uid] === a.firma) return;
    // Espera a que termines de editar: 6 s sin cambios y sin un campo abierto
    if (!forzar && (Date.now() - ultCambio < 4000 || escribiendo())) return;
    var html = API.prepararPdf();
    var ok = A.driveEncolar(JSON.stringify({ tipo: 'pdf', uid: a.uid, carpetas: carpetas(a, t), nombre: nombre(a, t), html: html }));
    if (ok) {
      subidos[a.uid] = a.firma; grabar(KS, subidos);
    }
  }

  // ---------- Página del cliente: se sube al enviar el link y se actualiza sola ----------
  var KP = 'innocar_portal_subidos', pFirma = '', pCambio = 0;
  function sitio() { var si = String(cfg.sitio || '').trim().replace(/\/+$/, ''); if (si && !/^https?:\/\//.test(si)) si = 'https://' + si; return si; }
  // Con sitio propio: tu página, sin franja de Google. Sin sitio: la página que entrega Google.
  function link(tok) { var si = sitio(); return si ? si + '/o/' + tok : cfg.url + '?o=' + tok; }
  function encolarPortal(a) {
    var ok = A.driveEncolar(JSON.stringify({ tipo: 'portal', cola: 'portal_' + a.uid, uid: a.uid, tok: a.tok, datos: API.portalDatos() }));
    if (ok) { var s = leer(KP, {}); s[a.uid] = a.firma; grabar(KP, s); }
    return ok;
  }
  function revisarPortal() {
    if (!cfg.url) return;
    var a; try { a = API.actual(); } catch (e) { return; }
    if (!a.tok) return;
    // Con varios equipos: no publica una copia que todavía no se pone al día
    var sy = window.INNOCAR_SYNC ? window.INNOCAR_SYNC() : null;
    if (sy && sy.on && !sy.err && Date.now() - sy.tOk > 90000) return;
    if (a.firma !== pFirma) { pFirma = a.firma; pCambio = Date.now(); return; }
    if (leer(KP, {})[a.uid] === a.firma) return;
    if (Date.now() - pCambio < 3000 || escribiendo()) return;
    encolarPortal(a);
  }
  function prepararLink() {
    if (!cfg.url) { A.toast('Primero conecta Google Drive en Ajustes'); return ''; }
    var tok = API.portalToken();
    if (!tok) return '';
    encolarPortal(API.actual());
    var e = document.getElementById('pxl-estado'); if (e) e.textContent = 'Link activo para esta orden. Se actualiza solo cuando cambias algo.';
    return link(tok);
  }

  // Botón Guardar: sube ya, sin esperar
  window.INNOCAR_DRIVE_AHORA = function () {
    if (!cfg.url) return false;
    var a; try { a = API.actual(); } catch (e) { return false; }
    if (tipoDe(a)) revisar(true);
    if (a.tok) { pFirma = a.firma; encolarPortal(a); }
    A.driveSubirPendientes();
    return true;
  };

  window.INNOCAR_DRIVE_LINK = prepararLink;

  function respaldoDiario(forzar) {
    if (!cfg.url || (!forzar && (!cfg.respaldo || leer(KR, '') === hoy()))) return;
    var ok = A.driveEncolar(JSON.stringify({ tipo: 'respaldo', carpetas: ['Respaldos'], nombre: 'respaldo_INNOCAR_' + hoy() + '.json', texto: (API.respaldoLiviano || API.respaldo)() }));
    if (ok) grabar(KR, hoy());
  }

  // Fotos: cada una se sube una sola vez a INNOCAR/Respaldos/Fotos (el respaldo diario ya no las repite)
  var KF = 'innocar_fotos_hasta';
  function respaldarFotos() {
    if (!cfg.url || !cfg.respaldo || !API.fotosNuevas) return;
    var l = API.fotosNuevas(leer(KF, ''), 40), hasta = '';
    for (var i = 0; i < l.length; i++) {
      if (!A.driveEncolar(JSON.stringify({ tipo: 'foto', carpetas: ['Respaldos', 'Fotos'], nombre: l[i].id + '.jpg', base64: l[i].b64 }))) break;
      hasta = l[i].id;
    }
    if (hasta) grabar(KF, hasta);
  }
  window.INNOCAR_FOTOS_SUBIR = respaldarFotos; // la sincronización sube las fotos nuevas al tiro
  setTimeout(respaldarFotos, 20000);
  setInterval(respaldarFotos, 10 * 60 * 1000);
  setInterval(function () { revisar(false); revisarPortal(); }, 3000);
  setTimeout(function () { respaldoDiario(false); }, 8000);
  setInterval(function () { respaldoDiario(false); }, 30 * 60 * 1000);
  document.addEventListener('visibilitychange', function () { if (document.hidden) { revisar(false); revisarPortal(); } else { respaldoDiario(false); A.driveSubirPendientes(); } });

  // Estado que informa Android (pendientes, último envío, errores)
  var estado = { pendientes: 0, ultimo: '', error: '' };
  window.INNOCAR_DRIVE_ESTADO = function (e) { estado = e || estado; pintarEstado(); };

  // ---------- Tarjeta en Más > Ajustes y respaldo ----------
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function chk(k, txt) { return '<label class="prov-chk"><input type="checkbox" data-dv="' + k + '"' + (cfg[k] ? ' checked' : '') + '><span>' + txt + '</span></label>'; }
  function pintarEstado() {
    var el = document.getElementById('dv-estado');
    if (!el) return;
    var p = [];
    if (!cfg.url) p.push('Sin conectar. Pega el link del script para activar.');
    else {
      p.push(estado.pendientes ? '⏳ ' + estado.pendientes + ' archivo(s) esperando internet' : '✓ Todo subido');
      if (estado.ultimo) p.push('Último: ' + estado.ultimo);
      if (estado.error) p.push('<span style="color:var(--er)">' + esc(estado.error) + '</span>');
    }
    el.innerHTML = p.join('<br>');
  }
  function tarjeta() {
    var v = document.getElementById('v-cfg');
    if (!v || !v.firstChild || v.querySelector('#dv-card')) return;
    var c = document.createElement('div');
    c.className = 'card'; c.id = 'dv-card';
    c.innerHTML = '<h3>Guardar en Google Drive</h3><p class="h">Las órdenes finalizadas se guardan solas en PDF en tu Drive, en <b>INNOCAR › Órdenes finalizadas › Marca › Modelo › Año</b>. Si no hay internet, se suben después.</p>'
      + '<label>Link del script de Google</label><input id="dv-url" inputmode="url" autocomplete="off" autocapitalize="off" placeholder="https://script.google.com/macros/s/…/exec" value="' + esc(cfg.url || '') + '">'
      + chk('ordenes', 'Órdenes de trabajo finalizadas') + chk('presupuestos', 'Presupuestos aprobados') + chk('revisiones', 'Revisiones pre-compra finalizadas') + chk('respaldo', 'Respaldo automático diario (guarda los últimos 30)')
      + '<label>Tu página web (para el link del cliente)</label><input id="dv-sitio" inputmode="url" autocomplete="off" autocapitalize="off" placeholder="Ej.: innocarautomotiveservice-svg.github.io/innocar" value="' + esc(cfg.sitio || '') + '">'
      + '<p class="h">Sube a tu página el archivo cliente.html (botón de abajo) junto con _redirects. Así el cliente ve tu página, sin la franja de Google.</p><button type="button" class="b2" id="dv-cliente">Descargar cliente.html</button>'
      + '<p class="h" id="dv-estado" style="margin:8px 0"></p>'
      + '<div style="display:flex;flex-wrap:wrap;gap:6px"><button type="button" class="b" id="dv-probar">Probar conexión</button><button type="button" class="b2" id="dv-ahora">Subir documento abierto</button><button type="button" class="b2" id="dv-resp">Subir respaldo ahora</button></div>'
      + '<details style="margin-top:8px"><summary class="h">Clave de seguridad</summary><p class="h">Solo esta app puede subir archivos a tu script. Si reinstalas la app, pega aquí la clave anterior (o reinicia la clave en el script).</p><input id="dv-clave" autocomplete="off" autocapitalize="off" value="' + esc(cfg.clave) + '"></details>';
    v.insertBefore(c, v.firstChild);
    pintarEstado();
  }
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.getAttribute && t.getAttribute('data-dv')) { cfg[t.getAttribute('data-dv')] = t.checked; grabar(KC, cfg); }
    else if (t.id === 'dv-url') { cfg.url = t.value.trim(); grabar(KC, cfg); enviarCfg(); pintarEstado(); }
    else if (t.id === 'dv-sitio') { cfg.sitio = t.value.trim(); grabar(KC, cfg); }
    else if (t.id === 'dv-clave' && t.value.trim()) { cfg.clave = t.value.trim(); grabar(KC, cfg); enviarCfg(); }
  }, true);
  document.addEventListener('click', function (e) {
    var id = e.target && e.target.id;
    if (id === 'dv-probar') {
      var u = document.getElementById('dv-url'); if (u) { cfg.url = u.value.trim(); grabar(KC, cfg); enviarCfg(); }
      if (!cfg.url) { A.toast('Primero pega el link del script'); return; }
      A.toast('Probando conexión…'); A.drivePrueba();
    } else if (id === 'dv-ahora') {
      var a = API.actual(), t = tipoDe(a) || { base: 'Otros documentos', corto: a.revision ? 'REV' : a.doc === 'Presupuesto' ? 'PPT' : 'OT' };
      if (!cfg.url) { A.toast('Primero pega el link del script'); return; }
      if (A.driveEncolar(JSON.stringify({ tipo: 'pdf', uid: a.uid, carpetas: carpetas(a, t), nombre: nombre(a, t), html: API.prepararPdf() }))) A.toast('Subiendo ' + nombre(a, t));
    } else if (id === 'pxl-wa') {
      var u1 = prepararLink(); if (!u1) return;
      var w = API.portalWa(), doc = w.doc === 'Presupuesto' ? 'presupuesto' : /pre-compra/i.test(w.doc || '') ? 'informe de la revisión pre-compra' : 'orden de trabajo';
      var msg = 'Hola' + (w.nombre ? ' ' + w.nombre : '') + ' 👋\nAquí puedes ver el detalle de tu ' + doc + ' #' + w.num + (w.marca ? ' de tu ' + w.marca : '') + ', con todas las fotos' + (w.doc === 'Presupuesto' ? '. Al final de la página puedes aprobarlo' : '') + ':\n' + u1 + '\n\nINNOCAR · Servicios y Mantenimiento Automotriz';
      A.openExternal((w.tel ? 'https://wa.me/' + w.tel + '?text=' : 'https://api.whatsapp.com/send?text=') + encodeURIComponent(msg));
      if (API.marcarEnviado) API.marcarEnviado();
    } else if (id === 'pxl-copy') {
      var u2 = prepararLink(); if (!u2) return;
      try { navigator.clipboard.writeText(u2).then(function () { A.toast('Link copiado'); }, function () { A.toast(u2); }); } catch (x) { A.toast(u2); }
    } else if (id === 'pxl-ver') {
      // Vista del taller: sube lo último y abre el link sin que cuente como visto
      var u3 = prepararLink(); if (!u3) return;
      // En el navegador, el iPhone y el iPad se abre dentro de la app, con botón para volver
      if (sitio() && window.INNOCAR_VISTA && window.INNOCAR_VISTA(u3 + '?yo=1')) return;
      A.openExternal(u3 + (sitio() ? '?yo=1' : '&yo=1'));
    } else if (id === 'dv-cliente') {
      var uu = document.getElementById('dv-url'); if (uu) { cfg.url = uu.value.trim(); grabar(KC, cfg); enviarCfg(); }
      if (!/^https:\/\/script\.google\.com\//.test(cfg.url || '')) { A.toast('Primero pega el link del script de Google'); return; }
      fetch('cliente.html').then(function (r) { return r.text(); }).then(function (h) {
        h = h.replace('__SCRIPT_URL__', cfg.url);
        A.saveFile('cliente.html', 'text/html', btoa(unescape(encodeURIComponent(h))));
      }).catch(function () { A.toast('No se pudo preparar cliente.html'); });
    } else if (id === 'dv-resp') {
      if (!cfg.url) { A.toast('Primero pega el link del script'); return; }
      respaldoDiario(true); A.toast('Subiendo respaldo…');
    }
  });
  // ---------- Respuestas de clientes (vio / aprobó / rechazó) ----------
  var KN = 'innocar_novedades_desde', nTrabajando = false, nFallas = 0;
  // Una sola vez: confirma con Google lo que aprobó cada cliente
  function repasoUnaVez() {
    if (!cfg.url || !API.repasarSel || leer('innocar_repaso_sel', 0)) return;
    fetch(cfg.url + '?accion=novedades&clave=' + encodeURIComponent(cfg.clave)).then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.ok) return;
      return (window.INNOCAR_SYNC_PREVIA ? window.INNOCAR_SYNC_PREVIA() : Promise.resolve(true)).then(function (ok) { if (!ok) return; API.repasarSel(d.lista || []); grabar('innocar_repaso_sel', 1); });
    }).catch(function () {});
  }
  setTimeout(repasoUnaVez, 9000);
  setInterval(repasoUnaVez, 120000);
  function revisarNovedades() {
    if (!cfg.url || nTrabajando || document.hidden || !API.aplicarNovedades) return;
    nTrabajando = true;
    var desde = leer(KN, '');
    fetch(cfg.url + '?accion=novedades&clave=' + encodeURIComponent(cfg.clave) + (desde ? '&desde=' + encodeURIComponent(desde) : ''))
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.ok) return;
        if (!d.lista || !d.lista.length) { grabar(KN, d.ahora); return; }
        // Primero este equipo se pone al día con los otros; si no, anotaría la respuesta en una copia vieja
        return (window.INNOCAR_SYNC_PREVIA ? window.INNOCAR_SYNC_PREVIA() : Promise.resolve(true)).then(function (ok) {
          if (!ok && ++nFallas < 3) return;
          nFallas = 0; API.aplicarNovedades(d.lista); grabar(KN, d.ahora);
        });
      })
      .catch(function () {}).then(function () { nTrabajando = false; });
  }
  setTimeout(revisarNovedades, 2500);
  setInterval(revisarNovedades, 15000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(revisarNovedades, 800); });
  // ---------- Avisos al instante (solo Android): permitir que revise con la app cerrada ----------
  function tarjetaAvisos() {
    var v = document.getElementById('v-cfg'), A2 = window.InnocarAndroid;
    if (!v || !v.firstChild || !A2 || typeof A2.segundoPlanoOk !== 'function') return;
    var ok = false; try { ok = A2.segundoPlanoOk(); } catch (x) {}
    var c = v.querySelector('#av-card');
    if (c && c.getAttribute('data-ok') === String(ok)) return;
    if (!c) { c = document.createElement('div'); c.className = 'card'; c.id = 'av-card'; var dv = v.querySelector('#dv-card'); if (dv) dv.after(c); else v.appendChild(c); }
    c.setAttribute('data-ok', String(ok));
    c.innerHTML = '<h3>🔔 Avisos cuando el cliente responde</h3>'
      + (ok ? '<p class="h">✓ Activado. INNOCAR revisa cada 5 minutos, aunque la app esté cerrada, y te avisa con una notificación cuando un cliente aprueba o rechaza.</p>'
        : '<p class="h">Para que te llegue la notificación con la app cerrada, el celular tiene que dejar a INNOCAR revisar en segundo plano. Toca el botón y elige <b>Permitir</b>.</p><button type="button" class="b" id="av-perm">Permitir avisos en segundo plano</button>');
  }
  document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('#av-perm'); if (t) { try { window.InnocarAndroid.segundoPlano(); } catch (x) {} } });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(tarjetaAvisos, 500); });
  // ---------- Aviso por WhatsApp (CallMeBot, gratis): te llega un WhatsApp cuando el cliente responde ----------
  function tarjetaWa() {
    var v = document.getElementById('v-cfg');
    if (!v || !v.firstChild || v.querySelector('#wa-card')) return;
    var c = document.createElement('div'); c.className = 'card'; c.id = 'wa-card';
    var l = cfg.wa || [], fila = function (i) { var x = l[i] || {}; return '<div class="wa-f" style="display:grid;grid-template-columns:1fr;gap:4px;margin:8px 0;padding:10px;border-radius:12px;background:rgba(0,55,129,.06)">'
      + '<b style="font-size:13px">Persona ' + (i + 1) + (i === 2 ? ' (opcional)' : '') + '</b>'
      + '<input data-wa="' + i + ':n" placeholder="Nombre (ej.: Matías)" autocomplete="off" value="' + esc(x.n || '') + '">'
      + '<input data-wa="' + i + ':tel" inputmode="tel" placeholder="Número con +56 (ej.: +56912345678)" autocomplete="off" value="' + esc(x.tel || '') + '">'
      + '<input data-wa="' + i + ':key" inputmode="numeric" placeholder="Clave que te mandó CallMeBot" autocomplete="off" autocapitalize="off" value="' + esc(x.key || '') + '"></div>'; };
    c.innerHTML = '<details><summary><b>📲 Aviso por WhatsApp (CallMeBot)</b> <span class="h">· cuando haya cupo</span></summary><p class="h">Cuando un cliente aprueba o rechaza, les llega un WhatsApp a cada persona de esta lista. Cada uno activa CallMeBot desde <b>su propio WhatsApp</b> y pega aquí la clave que le llega.</p>'
      + '<button type="button" class="b2" id="wa-como">¿Cómo saco mi clave?</button>' + fila(0) + fila(1) + fila(2)
      + '<p class="h" id="wa-est" style="margin:6px 0"></p><button type="button" class="b" id="wa-ok">Guardar y mandar mensaje de prueba</button></details>';
    var av = v.querySelector('#tg-card') || v.querySelector('#av-card') || v.querySelector('#dv-card'); if (av) av.after(c); else v.appendChild(c);
  }
  function waLista() {
    var l = [0, 1, 2].map(function (i) { var g = function (k) { var e = document.querySelector('[data-wa="' + i + ':' + k + '"]'); return e ? e.value.trim() : ''; };
      var tel = g('tel').replace(/[^\d+]/g, ''); if (/^9\d{8}$/.test(tel)) tel = '+56' + tel; else if (/^569\d{8}$/.test(tel)) tel = '+' + tel;
      return { n: g('n'), tel: tel, key: g('key').replace(/\s/g, '') }; });
    return l;
  }
  document.addEventListener('click', function (e) {
    var id = e.target && e.target.id;
    if (id === 'wa-como') {
      A.openExternal('https://www.callmebot.com/blog/free-api-whatsapp-messages/');
    } else if (id === 'wa-ok') {
      var l = waLista(), est = document.getElementById('wa-est'), usar = l.filter(function (x) { return x.tel && x.key; });
      cfg.wa = l; grabar(KC, cfg);
      if (!cfg.url) { A.toast('Primero conecta el script de Google (arriba)'); return; }
      if (l.some(function (x) { return (x.tel || x.key) && !(x.tel && x.key); })) { if (est) est.textContent = '⚠️ A una persona le falta el número o la clave.'; return; }
      if (est) est.textContent = 'Guardando y mandando la prueba…';
      fetch(cfg.url + '?accion=avisowa&prueba=1&clave=' + encodeURIComponent(cfg.clave) + '&lista=' + encodeURIComponent(JSON.stringify(usar)))
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (!d || !d.ok) { if (est) est.textContent = '❌ ' + ((d && d.error) || 'No se pudo guardar'); return; }
          if (!d.n) { if (est) est.textContent = '✓ Guardado. No hay nadie en la lista: los avisos por WhatsApp quedan apagados.'; return; }
          var r = d.prueba || [];
          if (est) est.innerHTML = r.map(function (x) { return (x.ok ? '✅ ' : '❌ ') + esc(x.n) + (x.ok ? ': revisa tu WhatsApp, debería llegarte la prueba.' : ': ' + esc(x.msg === 'falta permiso' ? 'falta dar permiso en el script (ver pasos)' : x.msg || 'no llegó')); }).join('<br>');
        })
        .catch(function () { if (est) est.textContent = '❌ Sin conexión con el script. Revisa tu internet.'; });
    }
  });
  // ---------- Aviso por Telegram (gratis y oficial) ----------
  function tarjetaTg() {
    var v = document.getElementById('v-cfg');
    if (!v || !v.firstChild || v.querySelector('#tg-card')) return;
    var c = document.createElement('div'); c.className = 'card'; c.id = 'tg-card';
    c.innerHTML = '<h3>✈️ Aviso por Telegram</h3><p class="h">Cuando un cliente aprueba o rechaza, les llega un mensaje por Telegram a ti y a tu equipo. Es gratis.</p>'
      + '<details' + (cfg.tg ? '' : ' open') + ' style="margin:6px 0"><summary class="h"><b>Pasos (una sola vez)</b></summary><ol class="h" style="padding-left:18px;margin:6px 0">'
      + '<li>Instala <b>Telegram</b> y crea tu cuenta.</li>'
      + '<li>Toca <b>Abrir BotFather</b> (abajo) y luego <b>Iniciar</b>.</li>'
      + '<li>Escríbele <b>/newbot</b>. Te pide un nombre: escribe <b>Avisos INNOCAR</b>.</li>'
      + '<li>Te pide un usuario que termine en "bot": escribe por ejemplo <b>innocar_avisos_bot</b> (si está ocupado, agrégale números).</li>'
      + '<li>Te responde con una <b>clave larga</b> (números, dos puntos y letras). Cópiala y pégala aquí abajo.</li>'
      + '<li>En ese mismo mensaje viene el link de tu bot (t.me/…). Ábrelo y escríbele <b>hola</b>. Tu socio hace lo mismo desde su Telegram.</li>'
      + '<li>Toca <b>Buscar personas y mandar prueba</b>.</li></ol>'
      + '<button type="button" class="b2" id="tg-father">Abrir BotFather</button></details>'
      + '<label>Clave del bot (de BotFather)</label><input id="tg-token" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Ej.: 123456789:AAH…" value="' + esc(cfg.tg || '') + '">'
      + '<p class="h" id="tg-est" style="margin:6px 0"></p>'
      + '<div style="display:flex;flex-wrap:wrap;gap:6px"><button type="button" class="b" id="tg-ok">Buscar personas y mandar prueba</button><button type="button" class="b2" id="tg-reset">Empezar de nuevo</button></div>';
    var dv = v.querySelector('#av-card') || v.querySelector('#dv-card'); if (dv) dv.after(c); else v.appendChild(c);
  }
  function tgPedir(reset) {
    var inp = document.getElementById('tg-token'), est = document.getElementById('tg-est'), tok = inp ? inp.value.replace(/\s/g, '') : '';
    if (!cfg.url) { A.toast('Primero conecta el script de Google (arriba)'); return; }
    if (!tok) { if (est) est.textContent = '⚠️ Primero pega la clave del bot.'; return; }
    cfg.tg = tok; grabar(KC, cfg);
    if (est) est.textContent = 'Buscando y mandando la prueba…';
    fetch(cfg.url + '?accion=avisotg&clave=' + encodeURIComponent(cfg.clave) + '&token=' + encodeURIComponent(tok) + (reset ? '&reset=1' : ''))
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!est) return;
        if (!d || !d.ok) { est.textContent = '❌ ' + ((d && d.error) === 'falta permiso' ? 'falta dar permiso en el script' : (d && d.error) || 'No se pudo'); return; }
        if (!d.personas.length) { est.innerHTML = '✓ Bot conectado. Todavía nadie le ha escrito: abre tu bot en Telegram, escríbele <b>hola</b> y vuelve a tocar el botón.'; return; }
        est.innerHTML = '<b>Reciben avisos:</b><br>' + (d.prueba || []).map(function (x) { return (x.ok ? '✅ ' : '❌ ') + esc(x.n) + (x.ok ? ' (revisa Telegram: le llegó la prueba)' : ': ' + esc(x.msg)); }).join('<br>') + '<br><span style="opacity:.8">¿Falta alguien? Que le escriba hola al bot y vuelve a tocar el botón.</span>';
      })
      .catch(function () { if (est) est.textContent = '❌ Sin conexión con el script. Revisa tu internet.'; });
  }
  document.addEventListener('click', function (e) {
    var id = e.target && e.target.id;
    if (id === 'tg-father') A.openExternal('https://t.me/BotFather');
    else if (id === 'tg-ok') tgPedir(false);
    else if (id === 'tg-reset') { if (confirm('¿Borrar la lista de personas que reciben avisos? Después cada uno vuelve a escribirle hola al bot.')) tgPedir(true); }
  });
  new MutationObserver(function () { tarjeta(); tarjetaAvisos(); tarjetaTg(); tarjetaWa(); }).observe(document.body, { childList: true, subtree: true });
  tarjeta();
})();
